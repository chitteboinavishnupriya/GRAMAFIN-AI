from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
import os, uuid, json, shutil
from datetime import datetime
from decimal import Decimal

from ..database import get_db
from ..auth import hash_password, verify_password
from ..llm import llm_chat
from ..models import User, Borrower, Document, Transaction, EvidenceRelationship, OfficerQuery, Scenario, AuditLog, KnowledgeBase
from ..schemas import (LoginRequest, UserOut, BorrowerCreate, BorrowerOut, DocumentOut, TransactionOut, TransactionUpdate,
                       RelationshipOut, RelationshipUpdate, QueryOut, QueryUpdate, QueryRemark, QueryRegenerate, ScenarioCreate, ScenarioOut, AuditOut, KnowledgeOut)
from ..services.extraction import extract_document
from ..services.classification import classify_transaction
from ..services.reconciliation import detect_relationships
from ..services.cashflow import compute_cashflow
from ..services.story import build_story

router = APIRouter()
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "..", "uploads")
UPLOAD_DIR = os.path.abspath(UPLOAD_DIR)
os.makedirs(UPLOAD_DIR, exist_ok=True)


def audit(db: Session, user_id: str, borrower_id: str, action_type: str, source_reference: str = "", previous_value: str = "", updated_value: str = "", details: str = ""):
    db.add(AuditLog(
        audit_id=f"AUD-{uuid.uuid4().hex[:8].upper()}",
        user_id=user_id or "system",
        borrower_id=borrower_id or "",
        action_type=action_type,
        source_reference=source_reference,
        previous_value=previous_value[:1000],
        updated_value=updated_value[:1000],
        details=details[:2000],
        timestamp=datetime.utcnow(),
    ))


# ---------- AUTH ----------
@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == payload.username).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    # Upgrade legacy plaintext password_hash to a salted hash on next successful login.
    if not (user.password_hash or "").startswith("pbkdf2_sha256$"):
        user.password_hash = hash_password(payload.password)
        db.add(user)
        db.commit()
    return {"user_id": user.user_id, "username": user.username, "role": user.role, "token": f"demo-token-{user.user_id}-{user.role}"}


# ---------- DASHBOARD ----------
@router.get("/dashboard/stats")
def dashboard_stats(borrower_id: Optional[str] = None, db: Session = Depends(get_db)):
    borrower_q = db.query(Borrower)
    doc_q = db.query(Document)
    txn_q = db.query(Transaction)
    dup_q = db.query(EvidenceRelationship).filter(
        EvidenceRelationship.relationship_type == "POSSIBLE_DUPLICATE",
        EvidenceRelationship.verification_status != "Rejected",
    )
    unresolved_q = db.query(Transaction).filter(
        (Transaction.review_status == "Unresolved") | (Transaction.transaction_category == "UNKNOWN")
    )
    open_q = db.query(OfficerQuery).filter(OfficerQuery.query_status == "Open")
    recent_q = db.query(AuditLog)

    if borrower_id:
        borrower_q = borrower_q.filter(Borrower.borrower_id == borrower_id)
        doc_q = doc_q.filter(Document.borrower_id == borrower_id)
        txn_q = txn_q.filter(Transaction.borrower_id == borrower_id)
        dup_q = dup_q.filter(EvidenceRelationship.borrower_id == borrower_id)
        unresolved_q = unresolved_q.filter(Transaction.borrower_id == borrower_id)
        open_q = open_q.filter(OfficerQuery.borrower_id == borrower_id)
        recent_q = recent_q.filter(AuditLog.borrower_id == borrower_id)

    borrowers = borrower_q.count()
    docs = doc_q.count()
    txns = txn_q.count()
    duplicates = dup_q.count()
    unresolved = unresolved_q.count()
    open_queries = open_q.count()
    recent = recent_q.order_by(AuditLog.timestamp.desc()).limit(8).all()
    return {
        "borrower_id": borrower_id,
        "total_borrowers": borrowers,
        "documents_processed": docs,
        "transactions_classified": txns,
        "duplicate_alerts": duplicates,
        "unresolved_evidence_gaps": unresolved,
        "open_queries": open_queries,
        "recent_activity": [AuditOut.model_validate(a).model_dump() for a in recent],
    }


# ---------- BORROWERS ----------
@router.get("/borrowers", response_model=List[BorrowerOut])
def list_borrowers(db: Session = Depends(get_db)):
    return db.query(Borrower).order_by(Borrower.borrower_id).all()


@router.post("/borrowers", response_model=BorrowerOut)
def create_borrower(payload: BorrowerCreate, db: Session = Depends(get_db)):
    if db.query(Borrower).filter(Borrower.borrower_id == payload.borrower_id).first():
        raise HTTPException(status_code=400, detail="Borrower ID already exists")
    b = Borrower(**payload.model_dump())
    db.add(b)
    audit(db, "officer", b.borrower_id, "BORROWER_CREATED", b.borrower_id, "", b.borrower_name, "Borrower case created.")
    db.commit()
    db.refresh(b)
    return b


@router.get("/borrowers/{borrower_id}", response_model=BorrowerOut)
def get_borrower(borrower_id: str, db: Session = Depends(get_db)):
    b = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found")
    return b


@router.put("/borrowers/{borrower_id}", response_model=BorrowerOut)
def update_borrower(borrower_id: str, payload: BorrowerCreate, db: Session = Depends(get_db)):
    b = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found")
    old = b.case_status
    for k, v in payload.model_dump().items():
        setattr(b, k, v)
    audit(db, "officer", borrower_id, "BORROWER_UPDATED", borrower_id, old, b.case_status, "Borrower case updated.")
    db.commit()
    db.refresh(b)
    return b


# ---------- DOCUMENTS ----------
@router.get("/documents/{borrower_id}", response_model=List[DocumentOut])
def list_documents(borrower_id: str, db: Session = Depends(get_db)):
    return db.query(Document).filter(Document.borrower_id == borrower_id).order_by(Document.upload_timestamp.desc()).all()


@router.post("/documents/upload")
async def upload_document(borrower_id: str = Form(...), doc_type: str = Form("Other"), language: str = Form("English"), file: UploadFile = File(...), db: Session = Depends(get_db)):
    borrower = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")
    ext = os.path.splitext(file.filename or "")[1].lower()
    allowed = {".pdf", ".jpg", ".jpeg", ".png", ".csv", ".txt"}
    if ext not in allowed:
        raise HTTPException(status_code=400, detail=f"Unsupported file format: {ext}")
    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 10MB)")
    doc_id = f"DOC-{uuid.uuid4().hex[:8].upper()}"
    safe_name = f"{doc_id}_{os.path.basename(file.filename or 'upload')}"
    dest = os.path.join(UPLOAD_DIR, safe_name)
    with open(dest, "wb") as f:
        f.write(content)
    doc = Document(document_id=doc_id, borrower_id=borrower_id, document_name=file.filename or safe_name,
                   document_type=doc_type, file_path=dest, language=language, processing_status="Uploaded", extracted_text="")
    db.add(doc)
    audit(db, "officer", borrower_id, "DOCUMENT_UPLOADED", doc_id, "", file.filename or "", f"Document uploaded ({doc_type}).")
    db.commit()

    # auto-extract
    return process_document(doc_id, db)


@router.post("/documents/{document_id}/extract")
def process_document(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.document_id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    borrower = db.query(Borrower).filter(Borrower.borrower_id == doc.borrower_id).first()
    doc.processing_status = "Processing"
    db.commit()
    try:
        result = extract_document(doc.file_path, doc.document_name)
        doc.extracted_text = (result.get("text") or "")[:10000]
        if result.get("language") and result.get("language") != "Unknown":
            doc.language = result["language"]
        rows = result.get("rows") or []
        created = 0
        for i, row in enumerate(rows):
            txn_id = f"TXN-{uuid.uuid4().hex[:8].upper()}"
            desc = row.get("description") or ""
            amt = float(row.get("amount") or 0)
            direction = row.get("direction") or ("outflow" if amt < 0 else "inflow")
            amt = abs(amt)
            cls = classify_transaction(desc, amt, borrower.occupation if borrower else "", borrower.business_type if borrower else "", direction)
            t = Transaction(
                transaction_id=txn_id, borrower_id=doc.borrower_id, document_id=doc.document_id,
                transaction_date=row.get("transaction_date") or "",
                amount=amt, description=desc, transaction_reference=row.get("transaction_reference") or "",
                transaction_category=cls["category"], confidence=cls["confidence"],
                review_status="Needs Review" if cls["category"] == "UNKNOWN" or cls["confidence"] != "High" else "Supported",
                classification_rationale=cls["rationale"],
                source_snippet=row.get("source_snippet") or f"{doc.document_name}: {desc}"
            )
            db.add(t)
            created += 1
        doc.processing_status = "Extracted" if created > 0 else "Needs Review"
        audit(db, "system", doc.borrower_id, "DOCUMENT_EXTRACTED", doc.document_id, "", f"{created} transactions",
              f"Extraction note: {result.get('note','')}")
        db.commit()

        # run reconciliation for borrower
        _reconcile_borrower(db, doc.borrower_id)

        db.refresh(doc)
        return {"document": DocumentOut.model_validate(doc).model_dump(), "transactions_created": created, "note": result.get("note", "")}
    except Exception as e:
        doc.processing_status = "Failed"
        doc.extracted_text = f"Extraction failed: {e}"
        db.commit()
        raise HTTPException(status_code=500, detail=f"Extraction failed: {e}")


def _reconcile_borrower(db: Session, borrower_id: str):
    txns = db.query(Transaction).filter(Transaction.borrower_id == borrower_id).all()
    txn_dicts = [dict(transaction_id=t.transaction_id, borrower_id=t.borrower_id, document_id=t.document_id,
                      transaction_date=t.transaction_date, amount=t.amount, description=t.description,
                      transaction_reference=t.transaction_reference) for t in txns]
    rels = detect_relationships(txn_dicts)
    existing = db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == borrower_id).all()
    existing_keys = {tuple(sorted([r.source_transaction_id, r.related_transaction_id]) + [r.relationship_type]) for r in existing}
    created = 0
    for r in rels:
        key = tuple(sorted([r["source_transaction_id"], r["related_transaction_id"]]) + [r["relationship_type"]])
        if key in existing_keys:
            continue
        db.add(EvidenceRelationship(
            relationship_id=f"REL-{uuid.uuid4().hex[:8].upper()}",
            borrower_id=borrower_id,
            source_transaction_id=r["source_transaction_id"],
            related_transaction_id=r["related_transaction_id"],
            relationship_type=r["relationship_type"],
            matching_rationale=r["matching_rationale"],
            confidence=r["confidence"],
            verification_status=r["verification_status"],
        ))
        for tid in [r["source_transaction_id"], r["related_transaction_id"]]:
            tx = db.query(Transaction).filter(Transaction.transaction_id == tid).first()
            if tx and r["relationship_type"] == "POSSIBLE_DUPLICATE":
                tx.is_duplicate_candidate = True
                if tx.review_status == "Supported":
                    tx.review_status = "Needs Review"
        created += 1
    if created:
        audit(db, "system", borrower_id, "RECONCILIATION_UPDATED", borrower_id, "", f"{created} new relationship(s)", "Deterministic reconciliation; no auto-removal.")
    db.commit()


# ---------- TRANSACTIONS ----------
@router.get("/transactions/{borrower_id}", response_model=List[TransactionOut])
def list_transactions(borrower_id: str, db: Session = Depends(get_db)):
    return db.query(Transaction).filter(Transaction.borrower_id == borrower_id).order_by(Transaction.transaction_date, Transaction.transaction_id).all()


@router.patch("/transactions/{transaction_id}", response_model=TransactionOut)
def update_transaction(transaction_id: str, payload: TransactionUpdate, db: Session = Depends(get_db)):
    t = db.query(Transaction).filter(Transaction.transaction_id == transaction_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Transaction not found")
    old = f"{t.transaction_category}|{t.review_status}|{t.amount}|{t.description}"
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(t, k, v)
    audit(db, "officer", t.borrower_id, "TRANSACTION_UPDATED", t.transaction_id, old,
          f"{t.transaction_category}|{t.review_status}|{t.amount}|{t.description}", "Officer correction/update.")
    db.commit()
    db.refresh(t)
    return t


# ---------- RELATIONSHIPS ----------
@router.get("/relationships/{borrower_id}", response_model=List[RelationshipOut])
def list_relationships(borrower_id: str, db: Session = Depends(get_db)):
    return db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == borrower_id).all()


@router.patch("/relationships/{relationship_id}", response_model=RelationshipOut)
def update_relationship(relationship_id: str, payload: RelationshipUpdate, db: Session = Depends(get_db)):
    r = db.query(EvidenceRelationship).filter(EvidenceRelationship.relationship_id == relationship_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Relationship not found")
    old = r.verification_status
    r.verification_status = payload.verification_status
    audit(db, "officer", r.borrower_id, "RELATIONSHIP_REVIEWED", r.relationship_id, old, r.verification_status,
          f"{r.relationship_type} {r.source_transaction_id} <-> {r.related_transaction_id}")
    db.commit()
    db.refresh(r)
    return r


@router.post("/relationships/{borrower_id}/reconcile")
def reconcile(borrower_id: str, db: Session = Depends(get_db)):
    _reconcile_borrower(db, borrower_id)
    return {"status": "ok"}


# ---------- ANALYSIS / CASHFLOW / STORY ----------
@router.get("/analysis/{borrower_id}")
def get_analysis(borrower_id: str, db: Session = Depends(get_db)):
    borrower = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")
    txns = db.query(Transaction).filter(Transaction.borrower_id == borrower_id).all()
    rels = db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == borrower_id).all()
    docs = db.query(Document).filter(Document.borrower_id == borrower_id).all()
    txn_dicts = [TransactionOut.model_validate(t).model_dump() for t in txns]
    rel_dicts = [RelationshipOut.model_validate(r).model_dump() for r in rels]
    cf = compute_cashflow(txn_dicts)
    story = build_story(BorrowerOut.model_validate(borrower).model_dump(), txn_dicts, rel_dicts, cf)

    # evidence quality / gaps
    gaps = []
    unknowns = [t for t in txn_dicts if t["transaction_category"] == "UNKNOWN"]
    for t in unknowns:
        gaps.append({"type": "UNCLEAR_PURPOSE", "severity": "High", "transaction_id": t["transaction_id"], "detail": f"Unknown purpose: {t['description']}", "evidence": t["document_id"]})
    for r in rel_dicts:
        if r["relationship_type"] == "POSSIBLE_DUPLICATE" and r["verification_status"] != "Rejected":
            gaps.append({"type": "POSSIBLE_DUPLICATE", "severity": "Medium", "transaction_id": r["source_transaction_id"], "detail": r["matching_rationale"], "evidence": f"{r['source_transaction_id']}<->{r['related_transaction_id']}"})
    for m in story.get("missing_months", []):
        gaps.append({"type": "MISSING_MONTH", "severity": "Medium", "transaction_id": "", "detail": f"No records found for {m}", "evidence": ""})
    for d in [DocumentOut.model_validate(x).model_dump() for x in docs]:
        if d["processing_status"] in ["Needs Review", "Failed"]:
            gaps.append({"type": "DOCUMENT_REVIEW", "severity": "Medium", "transaction_id": "", "detail": f"Document {d['document_name']} needs review ({d['processing_status']})", "evidence": d["document_id"]})
    # large unexplained
    inflows = [m["inflow"] for m in cf["monthly"] if m["period"] != "Unknown"]
    median = sorted(inflows)[len(inflows)//2] if inflows else 0
    threshold = max(median * 2, 30000) if median else 30000
    for t in txn_dicts:
        if t["transaction_category"] not in ["UNKNOWN", "EXPENSE"] and float(t["amount"]) >= threshold and t["confidence"] == "Low":
            gaps.append({"type": "LARGE_UNEXPLAINED", "severity": "High", "transaction_id": t["transaction_id"], "detail": f"Large/low-confidence inflow INR {t['amount']}: {t['description']}", "evidence": t["document_id"]})

    return {
        "borrower": BorrowerOut.model_validate(borrower).model_dump(),
        "cashflow": cf,
        "story": story,
        "gaps": gaps,
        "documents_count": len(docs),
        "relationships": rel_dicts,
    }


# ---------- QUERIES ----------
@router.get("/queries/{borrower_id}", response_model=List[QueryOut])
def list_queries(borrower_id: str, db: Session = Depends(get_db)):
    return db.query(OfficerQuery).filter(OfficerQuery.borrower_id == borrower_id).order_by(OfficerQuery.query_id).all()


@router.get("/queries/detail/{query_id}", response_model=QueryOut)
def get_query(query_id: str, db: Session = Depends(get_db)):
    q = db.query(OfficerQuery).filter(OfficerQuery.query_id == query_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Query not found")
    return q


@router.post("/queries/{borrower_id}/generate")
def generate_queries(borrower_id: str, db: Session = Depends(get_db)):
    borrower = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")
    txns = db.query(Transaction).filter(Transaction.borrower_id == borrower_id).all()
    rels = db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == borrower_id).all()
    docs = db.query(Document).filter(Document.borrower_id == borrower_id).all()
    txn_dicts = [TransactionOut.model_validate(t).model_dump() for t in txns]
    rel_dicts = [RelationshipOut.model_validate(r).model_dump() for r in rels]
    doc_map = {d.document_id: d for d in docs}
    cf = compute_cashflow(txn_dicts)
    story = build_story(BorrowerOut.model_validate(borrower).model_dump(), txn_dicts, rel_dicts, cf)
    existing = db.query(OfficerQuery).filter(OfficerQuery.borrower_id == borrower_id).all()
    existing_q = {q.question for q in existing}
    created = 0
    for q in story["questions"]:
        if q["question"] in existing_q:
            continue
        src = _build_source_summary(q, txn_dicts, doc_map)
        db.add(OfficerQuery(
            query_id=f"QRY-{uuid.uuid4().hex[:8].upper()}",
            borrower_id=borrower_id,
            transaction_id=q.get("transaction_id", ""),
            query_category=q.get("query_category", "OTHER"),
            question=q["question"],
            reason=q["reason"],
            source_document=q.get("source_document", ""),
            missing_or_conflicting=q.get("missing_or_conflicting", ""),
            source_summary=src,
            query_status="Open",
        ))
        created += 1
    audit(db, "system", borrower_id, "QUERIES_GENERATED", borrower_id, "", f"{created} new", "Evidence-gap questions generated.")
    db.commit()
    return {"created": created}


@router.patch("/queries/{query_id}", response_model=QueryOut)
def update_query(query_id: str, payload: QueryUpdate, db: Session = Depends(get_db)):
    q = db.query(OfficerQuery).filter(OfficerQuery.query_id == query_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Query not found")
    data = payload.model_dump(exclude_unset=True)
    old_status = q.query_status
    old_question = q.question
    old_reason = q.reason
    changed = []
    if "query_status" in data and data["query_status"] != old_status:
        changed.append(f"status:{old_status}->{data['query_status']}")
        q.query_status = data["query_status"]
        if data["query_status"] in ("Resolved", "Answered", "Dismissed"):
            from datetime import datetime as _dt
            q.responded_at = _dt.utcnow()
    if "question" in data and data["question"] != old_question:
        changed.append("question edited")
        q.question = data["question"]
    if "reason" in data and data["reason"] != old_reason:
        changed.append("reason edited")
        q.reason = data["reason"]
    if "query_category" in data:
        q.query_category = data["query_category"]
        changed.append(f"category:{data['query_category']}")
    if "officer_remarks" in data:
        q.officer_remarks = data["officer_remarks"]
    if "officer_response" in data:
        q.officer_response = data["officer_response"]
        from datetime import datetime as _dt
        q.responded_at = _dt.utcnow()
    audit(db, "officer", q.borrower_id, "QUERY_UPDATED", q.query_id, f"{old_status}|{old_question[:60]}", f"{q.query_status}|{q.question[:60]}", "; ".join(changed))
    db.commit()
    db.refresh(q)
    return q


@router.post("/queries/{query_id}/remarks", response_model=QueryOut)
def add_query_remarks(query_id: str, payload: QueryRemark, db: Session = Depends(get_db)):
    q = db.query(OfficerQuery).filter(OfficerQuery.query_id == query_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Query not found")
    old = f"remarks:{q.officer_remarks}|response:{q.officer_response}"
    if payload.officer_remarks is not None:
        q.officer_remarks = payload.officer_remarks
    if payload.officer_response is not None:
        q.officer_response = payload.officer_response
        from datetime import datetime as _dt
        q.responded_at = _dt.utcnow()
        if q.query_status == "Open":
            q.query_status = "Answered"
    audit(db, "officer", q.borrower_id, "QUERY_REMARKS", q.query_id, old, f"remarks:{q.officer_remarks}|response:{q.officer_response}", "Officer remarks/response added.")
    db.commit()
    db.refresh(q)
    return q


@router.post("/queries/{query_id}/regenerate", response_model=QueryOut)
def regenerate_query(query_id: str, db: Session = Depends(get_db)):
    q = db.query(OfficerQuery).filter(OfficerQuery.query_id == query_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Query not found")
    txn = db.query(Transaction).filter(Transaction.transaction_id == q.transaction_id).first() if q.transaction_id else None
    doc = db.query(Document).filter(Document.document_id == q.source_document).first() if q.source_document else None
    borrower = db.query(Borrower).filter(Borrower.borrower_id == q.borrower_id).first()
    txns = db.query(Transaction).filter(Transaction.borrower_id == q.borrower_id).all()
    rels = db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == q.borrower_id).all()
    docs = db.query(Document).filter(Document.borrower_id == q.borrower_id).all()
    txn_dicts = [TransactionOut.model_validate(t).model_dump() for t in txns]
    rel_dicts = [RelationshipOut.model_validate(r).model_dump() for r in rels]
    doc_map = {d.document_id: d for d in docs}
    cf = compute_cashflow(txn_dicts)
    story = build_story(BorrowerOut.model_validate(borrower).model_dump(), txn_dicts, rel_dicts, cf)
    # find a matching replacement question for same transaction/category
    replacement = None
    for cand in story["questions"]:
        if cand.get("transaction_id") == q.transaction_id and cand.get("query_category") == q.query_category:
            replacement = cand
            break
    if not replacement:
        for cand in story["questions"]:
            if cand.get("transaction_id") == q.transaction_id:
                replacement = cand
                break
    if not replacement:
        raise HTTPException(status_code=400, detail="No replacement question could be generated from current evidence.")
    old_question = q.question
    old_reason = q.reason
    src = _build_source_summary(replacement, txn_dicts, doc_map)
    q.question = replacement["question"]
    q.reason = replacement["reason"]
    q.source_document = replacement.get("source_document", "")
    q.missing_or_conflicting = replacement.get("missing_or_conflicting", "")
    q.source_summary = src
    q.query_category = replacement.get("query_category", q.query_category)
    q.query_status = "Open"
    audit(db, "system", q.borrower_id, "QUERY_REGENERATED", q.query_id, old_question[:120], q.question[:120], "Question regenerated from evidence.")
    db.commit()
    db.refresh(q)
    return q


def _build_source_summary(q: dict, txn_dicts: list, doc_map: dict) -> str:
    """Build a compact source-evidence summary string for a generated question."""
    tid = q.get("transaction_id", "")
    t = next((x for x in txn_dicts if x["transaction_id"] == tid), None)
    parts = []
    if t:
        parts.append(f"txn:{t['transaction_id']}")
        parts.append(f"date:{t.get('transaction_date') or '-'}")
        parts.append(f"amount:{t.get('amount', 0):.2f}")
        parts.append(f"type:{t.get('transaction_category','UNKNOWN')}")
        parts.append(f"desc:{t.get('description','')}")
        parts.append(f"doc:{t.get('document_id','')}")
    doc_id = q.get("source_document", "")
    if doc_id and doc_id in doc_map:
        d = doc_map[doc_id]
        parts.append(f"doc_name:{d.document_name}")
    if not parts:
        parts.append("insufficient source information")
    return " | ".join(parts)


@router.get("/queries/export/{borrower_id}")
def export_queries(borrower_id: str, format: str = "csv", status: str = "", db: Session = Depends(get_db)):
    borrower = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")
    q_q = db.query(OfficerQuery).filter(OfficerQuery.borrower_id == borrower_id)
    if status:
        q_q = q_q.filter(OfficerQuery.query_status == status)
    queries = q_q.order_by(OfficerQuery.query_id).all()
    docs = db.query(Document).filter(Document.borrower_id == borrower_id).all()
    doc_map = {d.document_id: d for d in docs}
    txns = db.query(Transaction).filter(Transaction.borrower_id == borrower_id).all()
    txn_map = {t.transaction_id: t for t in txns}
    fmt = (format or "csv").lower()
    stamp = datetime.utcnow().strftime('%Y%m%d_%H%M%S')
    if fmt == "csv":
        import io, csv as _csv
        output = io.StringIO()
        cols = ['Query ID','Category','Status','Question','Reason','Transaction ID','Date','Amount','Type','Sender/Recipient','Narration','Source Document','Missing/Conflicting','Remarks','Response','Generated At']
        w = _csv.DictWriter(output, fieldnames=cols)
        w.writeheader()
        for q in queries:
            t = txn_map.get(q.transaction_id) if q.transaction_id else None
            w.writerow({
                'Query ID': q.query_id,
                'Category': q.query_category,
                'Status': q.query_status,
                'Question': q.question,
                'Reason': q.reason,
                'Transaction ID': q.transaction_id or '',
                'Date': (t.transaction_date if t else '') or '',
                'Amount': f"{float(t.amount):.2f}" if t and t.amount is not None else '',
                'Type': (t.transaction_category if t else '') or '',
                'Sender/Recipient': (t.description if t else '') or '',
                'Narration': (t.description if t else '') or '',
                'Source Document': (doc_map[q.source_document].document_name if q.source_document and q.source_document in doc_map else '') or '',
                'Missing/Conflicting': q.missing_or_conflicting or '',
                'Remarks': q.officer_remarks or '',
                'Response': q.officer_response or '',
                'Generated At': str(q.generation_timestamp) if q.generation_timestamp else '',
            })
        data = output.getvalue().encode('utf-8-sig')
        return StreamingResponse(io.BytesIO(data), media_type='text/csv', headers={'Content-Disposition': f'attachment; filename="queries_{borrower_id}_{stamp}.csv"'})
    if fmt in ('xlsx', 'excel'):
        return _export_queries_xlsx(queries, borrower_id, txn_map, doc_map, stamp)
    if fmt == 'pdf':
        return _export_queries_pdf(queries, borrower_id, txn_map, doc_map, stamp)
    raise HTTPException(status_code=400, detail='Unsupported format. Use csv, excel, or pdf.')


def _export_queries_xlsx(queries, borrower_id, txn_map, doc_map, stamp):
    import zipfile, io
    from datetime import datetime as _dt
    cols = ['Query ID','Category','Status','Question','Reason','Transaction ID','Date','Amount','Type','Sender/Recipient','Narration','Source Document','Missing/Conflicting','Remarks','Response','Generated At']
    keys = ['query_id','query_category','query_status','question','reason','transaction_id','transaction_date','amount','transaction_category','description','description','source_document','missing_or_conflicting','officer_remarks','officer_response','generation_timestamp']
    def esc(v):
        s = str(v if v is not None else '')
        return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace('"','&quot;').replace("'","&apos;")
    def cell(val, col, row, is_num=False):
        ref = f"{col}{row}"
        if is_num:
            return f'<c r="{ref}"><v>{esc(val)}</v></c>'
        return f'<c r="{ref}" t="inlineStr"><is><t>{esc(val)}</t></is></c>'
    letters = [chr(65+i) if i < 26 else 'A'+chr(65+i-26) for i in range(len(cols))]
    sheet_rows = []
    sheet_rows.append('<row r="1">' + cell('GramaFin-AI - Officer Query Builder Export', 'A', 1) + '</row>')
    sheet_rows.append('<row r="2">' + cell(f"Borrower: {borrower_id} | Generated: {_dt.utcnow().strftime('%Y-%m-%d %H:%M:%S')} UTC", 'A', 2) + '</row>')
    sheet_rows.append('<row r="3"></row>')
    header_cells = ''.join(cell(cols[i], letters[i], 5) for i in range(len(cols)))
    sheet_rows.append(f'<row r="5">{header_cells}</row>')
    rnum = 6
    for q in queries:
        t = txn_map.get(q.transaction_id) if q.transaction_id else None
        doc_name = (doc_map[q.source_document].document_name if q.source_document and q.source_document in doc_map else '')
        vals = [
            q.query_id, q.query_category, q.query_status, q.question, q.reason,
            q.transaction_id or '', (t.transaction_date if t else '') or '',
            f"{float(t.amount):.2f}" if t and t.amount is not None else '',
            (t.transaction_category if t else '') or '',
            (t.description if t else '') or '', (t.description if t else '') or '',
            doc_name, q.missing_or_conflicting or '', q.officer_remarks or '', q.officer_response or '',
            str(q.generation_timestamp) if q.generation_timestamp else '',
        ]
        cells = []
        for i, v in enumerate(vals):
            is_num = (i == 7 and isinstance(v, str) and v.replace('.','',1).isdigit())
            cells.append(cell(v, letters[i], rnum, is_num=is_num))
        sheet_rows.append(f'<row r="{rnum}">{"".join(cells)}</row>')
        rnum += 1
    sheet_xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' \
        f'<sheetData>{"".join(sheet_rows)}</sheetData></worksheet>'
    content_types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' \
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' \
        '<Default Extension="xml" ContentType="application/xml"/>' \
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' \
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' \
        '</Types>'
    rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' \
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' \
        '</Relationships>'
    wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' \
        '<sheets><sheet name="Queries" sheetId="1" r:id="rId1"/></sheets></workbook>'
    wb_rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' \
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' \
        '</Relationships>'
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', content_types)
        z.writestr('_rels/.rels', rels)
        z.writestr('xl/workbook.xml', wb)
        z.writestr('xl/_rels/workbook.xml.rels', wb_rels)
        z.writestr('xl/worksheets/sheet1.xml', sheet_xml)
    return StreamingResponse(io.BytesIO(buf.getvalue()), media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', headers={'Content-Disposition': f'attachment; filename="queries_{borrower_id}_{stamp}.xlsx"'})


def _export_queries_pdf(queries, borrower_id, txn_map, doc_map, stamp):
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.units import inch
    import io
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
    styles = getSampleStyleSheet()
    story = []
    story.append(Paragraph('GramaFin-AI - Officer Query Builder Export', styles['Title']))
    story.append(Paragraph(f"Borrower: {borrower_id} | Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')} UTC", styles['Normal']))
    story.append(Spacer(1, 8))
    def P(txt, style="Normal"):
        return Paragraph(str(txt).replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\n","<br/>"), styles[style])
    if not queries:
        story.append(P("No queries to export."))
        doc.build(story)
        buf.seek(0)
        return StreamingResponse(buf, media_type='application/pdf', headers={'Content-Disposition': f'attachment; filename="queries_{borrower_id}_{stamp}.pdf"'})
    for q in queries:
        t = txn_map.get(q.transaction_id) if q.transaction_id else None
        doc_name = (doc_map[q.source_document].document_name if q.source_document and q.source_document in doc_map else '')
        story.append(P(f"Query ID: {q.query_id}", "Heading3"))
        story.append(P(f"Category: {q.query_category} &nbsp;|&nbsp; Status: {q.query_status} &nbsp;|&nbsp; Generated: {q.generation_timestamp}", "Normal"))
        story.append(P(f"<b>Generated Question:</b> {q.question}", "Normal"))
        story.append(P(f"<b>Reason for Query:</b> {q.reason}", "Normal"))
        story.append(P("<b>Source Evidence:</b>", "Normal"))
        src_rows = [['Field','Value']]
        if t:
            src_rows.append(['Transaction ID', t.transaction_id])
            src_rows.append(['Date', t.transaction_date or '-'])
            src_rows.append(['Amount', f"INR {float(t.amount):.2f}" if t.amount is not None else '-'])
            src_rows.append(['Type', t.transaction_category or '-'])
            src_rows.append(['Sender/Recipient', t.description or '-'])
            src_rows.append(['Narration', t.description or '-'])
            src_rows.append(['Account Reference', (t.transaction_reference or '-')])
        else:
            src_rows.append(['Transaction ID', q.transaction_id or '-'])
            src_rows.append(['Date', '-'])
            src_rows.append(['Amount', '-'])
            src_rows.append(['Type', '-'])
            src_rows.append(['Sender/Recipient', '-'])
            src_rows.append(['Narration', '-'])
            src_rows.append(['Account Reference', '-'])
        src_rows.append(['Source Document', doc_name or '-'])
        src_rows.append(['Missing/Conflicting', q.missing_or_conflicting or '-'])
        tbl = Table(src_rows, colWidths=[1.6*inch, 4.6*inch])
        tbl.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#EEF3EE')),('GRID',(0,0),(-1,-1),0.25,colors.HexColor('#D9DDD8')),('FONTSIZE',(0,0),(-1,-1),7),('PADDING',(0,0),(-1,-1),3),('VALIGN',(0,0),(-1,-1),'TOP')]))
        story.append(tbl)
        if q.officer_remarks or q.officer_response:
            story.append(Spacer(1, 4))
            story.append(P(f"<b>Officer Remarks:</b> {q.officer_remarks or '-'} &nbsp;|&nbsp; <b>Response:</b> {q.officer_response or '-'}"))
        story.append(Spacer(1, 14))
    doc.build(story)
    buf.seek(0)
    return StreamingResponse(buf, media_type='application/pdf', headers={'Content-Disposition': f'attachment; filename="queries_{borrower_id}_{stamp}.pdf"'})


# ---------- SCENARIOS ----------
@router.get("/scenarios/{borrower_id}", response_model=List[ScenarioOut])
def list_scenarios(borrower_id: str, db: Session = Depends(get_db)):
    return db.query(Scenario).filter(Scenario.borrower_id == borrower_id).order_by(Scenario.created_at.desc()).all()


@router.post("/scenarios", response_model=ScenarioOut)
def create_scenario(payload: ScenarioCreate, db: Session = Depends(get_db)):
    txns = db.query(Transaction).filter(Transaction.borrower_id == payload.borrower_id).all()
    txn_dicts = [TransactionOut.model_validate(t).model_dump() for t in txns]
    excluded = payload.excluded_transaction_ids
    cf = compute_cashflow(txn_dicts, exclude_ids=excluded)
    sc = Scenario(
        scenario_id=f"SCN-{uuid.uuid4().hex[:8].upper()}",
        borrower_id=payload.borrower_id,
        scenario_name=payload.scenario_name,
        included_transaction_ids=",".join(payload.included_transaction_ids),
        excluded_transaction_ids=",".join(payload.excluded_transaction_ids),
        calculated_totals=json.dumps(cf["totals"]),
        verification_status="Hypothetical - Unverified",
    )
    db.add(sc)
    audit(db, "officer", payload.borrower_id, "SCENARIO_CREATED", sc.scenario_id, "", sc.scenario_name,
          f"Excluded {len(excluded)} transaction(s). Hypothetical only.")
    db.commit()
    db.refresh(sc)
    return sc


# ---------- AUDIT ----------
@router.get("/audit", response_model=List[AuditOut])
def list_audit(borrower_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(AuditLog)
    if borrower_id:
        q = q.filter(AuditLog.borrower_id == borrower_id)
    return q.order_by(AuditLog.timestamp.desc()).limit(200).all()


# ---------- KNOWLEDGE BASE ----------
@router.get("/knowledge", response_model=List[KnowledgeOut])
def list_knowledge(db: Session = Depends(get_db)):
    return db.query(KnowledgeBase).order_by(KnowledgeBase.document_name, KnowledgeBase.version.desc(), KnowledgeBase.rule_id).all()


# ---------- VOICE / CLARIFICATION ----------
@router.post("/voice/clarification")
def voice_clarification(borrower_id: str = Form(...), transaction_id: str = Form(""), text: str = Form(...), language: str = Form("Telugu"), db: Session = Depends(get_db)):
    # Store as an audit note / applicant declaration. Do NOT treat as verified evidence.
    borrower = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")
    entry = f"[Applicant declaration - unverified] ({language}) {text}"
    audit(db, "borrower", borrower_id, "VOICE_CLARIFICATION", transaction_id or borrower_id, "", entry[:500],
          "Spoken clarification captured. Not treated as independently verified evidence.")
    # Also create an officer query note as answered/context if linked? Better just store audit.
    db.commit()
    return {"status": "saved", "message": "Clarification saved as applicant declaration (unverified).", "entry": entry}


# ---------- GUARDRAIL ----------
@router.post("/guardrail/check")
def guardrail_check(message: str = Form(...)):
    text = (message or "").lower()
    blocked_patterns = [
        "credit score", "loan amount", "how much loan", "approve", "reject", "default probability",
        "predict default", "should we lend", "eligible for loan", "eligibility", "sanction amount"
    ]
    if any(p in text for p in blocked_patterns):
        return {
            "allowed": False,
            "response": "I can’t help with credit scores, loan amount recommendations, default prediction, or approval/rejection decisions. I can help you review evidence, classify transactions, reconcile duplicates, identify gaps, and generate neutral clarification questions for officer review."
        }
    return {"allowed": True, "response": None}


# ---------- REPORT ----------
@router.get("/report/{borrower_id}")
def report_data(borrower_id: str, db: Session = Depends(get_db)):
    borrower = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")
    docs = db.query(Document).filter(Document.borrower_id == borrower_id).all()
    txns = db.query(Transaction).filter(Transaction.borrower_id == borrower_id).all()
    rels = db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == borrower_id).all()
    queries = db.query(OfficerQuery).filter(OfficerQuery.borrower_id == borrower_id).all()
    audits = db.query(AuditLog).filter(AuditLog.borrower_id == borrower_id).order_by(AuditLog.timestamp.desc()).limit(50).all()
    txn_dicts = [TransactionOut.model_validate(t).model_dump() for t in txns]
    rel_dicts = [RelationshipOut.model_validate(r).model_dump() for r in rels]
    cf = compute_cashflow(txn_dicts)
    story = build_story(BorrowerOut.model_validate(borrower).model_dump(), txn_dicts, rel_dicts, cf)
    return {
        "borrower": BorrowerOut.model_validate(borrower).model_dump(),
        "documents": [DocumentOut.model_validate(d).model_dump() for d in docs],
        "transactions": txn_dicts,
        "relationships": rel_dicts,
        "cashflow": cf,
        "story": story,
        "queries": [QueryOut.model_validate(q).model_dump() for q in queries],
        "audit": [AuditOut.model_validate(a).model_dump() for a in audits],
        "disclaimer": "This report is an evidence-linked decision-support summary. It is NOT a lending decision, credit score, default prediction, or loan approval/rejection recommendation. Final decisions remain with authorized bank officers."
    }

# ---------- TRACEABILITY CHAT ----------
import re as _re
from pydantic import BaseModel as _BaseModel

class TraceChatRequest(_BaseModel):
    borrower_id: str
    question: str

def _extract_amounts(text: str):
    t = (text or "").replace(',', '')
    # handle 10k
    amounts = []
    for m in _re.finditer(r'(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(k)\b', t, _re.I):
        amounts.append(float(m.group(1)) * 1000)
    for m in _re.finditer(r'(?:rs\.?|inr|₹)\s*(\d+(?:\.\d+)?)\b', t, _re.I):
        amounts.append(float(m.group(1)))
    # plain numbers (avoid tiny numbers like 1)
    for m in _re.finditer(r'(?<![A-Za-z-])\b(\d{3,}(?:\.\d+)?)\b', t):
        amounts.append(float(m.group(1)))
    # de-dup preserve order
    seen = set(); out = []
    for a in amounts:
        if a in seen: continue
        seen.add(a); out.append(a)
    return out

def _doc_reference(doc):
    if not doc:
        return {"document_name": "(not available)", "document_id": "", "reference": "No linked document found."}
    name = doc.document_name or doc.document_id
    ext = os.path.splitext(doc.file_path or name or '')[1].lower()
    if ext in ['.jpg', '.jpeg', '.png']:
        ref = f"Image file: {name} (image reference; no page number)."
    elif ext == '.pdf':
        ref = f"PDF document: {name} (page reference not captured during extraction)."
    elif ext == '.csv':
        ref = f"CSV file: {name} (row-level source snippet shown when available)."
    else:
        ref = f"Document: {name}."
    return {"document_name": name, "document_id": doc.document_id, "document_type": doc.document_type, "reference": ref, "language": doc.language, "processing_status": doc.processing_status}

@router.post("/chat/trace")
def trace_chat(payload: TraceChatRequest, db: Session = Depends(get_db)):
    borrower = db.query(Borrower).filter(Borrower.borrower_id == payload.borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")

    question = (payload.question or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question is required.")

    # Guardrail: block decisioning questions
    ql = question.lower()
    blocked_patterns = ["credit score", "loan amount", "how much loan", "approve", "reject", "default probability", "predict default", "should we lend", "eligible for loan", "eligibility", "sanction amount"]
    if any(p in ql for p in blocked_patterns):
        audit(db, "officer", payload.borrower_id, "TRACE_CHAT_QUERY", payload.borrower_id, "", question[:500], "Blocked by guardrail.")
        db.commit()
        return {
            "answer": "I can't help with credit scores, loan amount recommendations, default prediction, or approval/rejection decisions. I can help you trace amounts and evidence from the uploaded records.",
            "verified": False,
            "matches": [],
            "fallback": False
        }

    txns = db.query(Transaction).filter(Transaction.borrower_id == payload.borrower_id).all()
    docs = db.query(Document).filter(Document.borrower_id == payload.borrower_id).all()
    rels = db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == payload.borrower_id).all()
    doc_map = {d.document_id: d for d in docs}

    amounts = _extract_amounts(question)
    txn_ids = [m.group(0).upper() for m in _re.finditer(r'\bTXN-[A-F0-9]{8}\b', question, _re.I)]
    doc_ids = [m.group(0).upper() for m in _re.finditer(r'\bDOC-[A-F0-9]{8}\b', question, _re.I)]

    # keyword tokens
    stop = {'where','did','this','come','from','which','document','supports','the','number','amount','is','are','was','for','that','show','me','of','a','an','to','in','and','or','can','you','please','find','trace','source','support','evidence','record','records','uploaded','verify','verified','about','tell'}
    tokens = [t for t in _re.findall(r'[a-zA-Z]{3,}', ql) if t not in stop]

    scored = []
    for t in txns:
        score = 0
        reasons = []
        # exact txn id
        if t.transaction_id.upper() in txn_ids:
            score += 100; reasons.append(f"Transaction ID mentioned in question ({t.transaction_id}).")
        # doc id mention
        if t.document_id and t.document_id.upper() in doc_ids:
            score += 40; reasons.append(f"Linked to mentioned document ({t.document_id}).")
        # amount match
        for a in amounts:
            if abs(float(t.amount) - float(a)) < 0.01:
                score += 60; reasons.append(f"Amount matches exactly (INR {float(t.amount):.2f}).")
            elif float(t.amount) > 0 and abs(float(t.amount) - float(a)) / max(float(a), 1) <= 0.02:
                score += 40; reasons.append(f"Amount is a close match (INR {float(t.amount):.2f} vs asked INR {float(a):.2f}).")
        # token match on description/snippet/category
        hay = f"{t.description or ''} {t.source_snippet or ''} {t.transaction_category or ''}".lower()
        token_hits = [tok for tok in tokens if tok in hay]
        if token_hits:
            score += min(20, 5 * len(token_hits)); reasons.append("Matched keywords: " + ", ".join(token_hits[:5]) + ".")
        # if user asked generally "unknown" / "duplicate"
        if 'unknown' in ql and t.transaction_category == 'UNKNOWN':
            score += 15; reasons.append("Transaction is marked UNKNOWN.")
        if 'duplicate' in ql and t.is_duplicate_candidate:
            score += 15; reasons.append("Transaction is flagged as a possible duplicate candidate.")
        # if no amounts/ids but asked for "latest" / "recent" - no guessing; don't boost

        if score > 0:
            scored.append((score, t, reasons))

    scored.sort(key=lambda x: (-x[0], str(x[1].transaction_date or ''), x[1].transaction_id))
    top = scored[:5]

    matches = []
    for score, t, reasons in top:
        doc = doc_map.get(t.document_id)
        # related relationships
        tx_rels = [r for r in rels if r.source_transaction_id == t.transaction_id or r.related_transaction_id == t.transaction_id]
        rel_notes = []
        for r in tx_rels[:3]:
            rel_notes.append({
                "relationship_type": r.relationship_type,
                "confidence": r.confidence,
                "verification_status": r.verification_status,
                "matching_rationale": r.matching_rationale,
                "other_transaction_id": r.related_transaction_id if r.source_transaction_id == t.transaction_id else r.source_transaction_id,
            })
        doubts = []
        if t.transaction_category == 'UNKNOWN':
            doubts.append("Purpose/category is unclear from available evidence.")
        if t.review_status != 'Supported':
            doubts.append(f"Review status is '{t.review_status}'.")
        if t.is_duplicate_candidate:
            doubts.append("Flagged as a possible duplicate candidate; original record preserved.")
        if t.confidence != 'High':
            doubts.append(f"Extraction/classification confidence is {t.confidence}.")
        if not t.source_snippet:
            doubts.append("No extracted source snippet was stored for this row.")
        if doc and doc.processing_status not in ['Extracted']:
            doubts.append(f"Source document processing status is '{doc.processing_status}'.")

        matches.append({
            "transaction_id": t.transaction_id,
            "amount_detected": float(t.amount),
            "amount_display": f"INR {float(t.amount):.2f}",
            "text_detected": t.description or "",
            "source_snippet": t.source_snippet or "",
            "transaction_date": t.transaction_date or "",
            "transaction_reference": t.transaction_reference or "",
            "category": t.transaction_category,
            "review_status": t.review_status,
            "confidence": t.confidence,
            "classification_rationale": t.classification_rationale or "",
            "document": _doc_reference(doc),
            "matching_logic": " ".join(reasons),
            "doubts": doubts,
            "relationships": rel_notes,
        })

    if not matches:
        # try a helpful but honest fallback. Also mention if amount was asked but not found.
        if amounts:
            amt_text = ", ".join([f"INR {a:,.2f}" for a in amounts])
            answer = f"I can't confirm {amt_text} from the uploaded records for this borrower. I checked the extracted transactions and could not find a matching evidence-backed amount."
        elif txn_ids or doc_ids:
            answer = "I can't confirm the requested transaction/document from the uploaded records for this borrower. The referenced ID was not found in extracted evidence."
        else:
            answer = "I can't confirm this from the uploaded records. Please ask about a specific amount, transaction ID, or document (for example: \"Where did INR 10,000 come from?\")."
        audit(db, "officer", payload.borrower_id, "TRACE_CHAT_QUERY", payload.borrower_id, "", question[:500], "No evidence match found.")
        db.commit()
        return {"answer": answer, "verified": False, "matches": [], "fallback": True}

    # Build an evidence-only answer summary (grounded). Optionally polish with LLM.
    rule_answer = (
        f"I found 1 evidence-backed match for your question. {matches[0]['amount_display']} is recorded in {matches[0]['document']['document_name']} ({matches[0]['document']['document_id']}) on {matches[0]['transaction_date'] or 'unknown date'}."
        if len(matches) == 1
        else f"I found {len(matches)} evidence-backed matches. Showing the best matches from uploaded records with document and confidence details."
    )

    answer = rule_answer
    if matches:
        evidence_lines = []
        for m in matches:
            d = m["document"]
            evidence_lines.append(
                f"- {m['amount_display']} on {m['transaction_date'] or 'unknown date'} | "
                f"category={m['category']} | confidence={m['confidence']} | review={m['review_status']} | "
                f"doc={d.get('document_name') or d.get('document_id')} ({d.get('document_id')}) | "
                f"description={m['text_detected'] or '(no description)'} | "
                f"rationale={m['classification_rationale'] or '(none)'} | "
                f"doubts={'; '.join(m['doubts']) or 'none'}"
            )
        evidence_ctx = "\n".join(evidence_lines)
        system = (
            "You are a careful evidence assistant for GramaFin-AI. Answer ONLY using the evidence below. "
            "Do not invent amounts, dates, documents, or decisions. Do not give credit scores, loan amounts, "
            "default predictions, or approval/rejection recommendations. Keep it concise. If the evidence does "
            "not support the question, say so plainly. Cite document names and amounts where helpful."
        )
        user = (
            f"Borrower question: {question}\n\nEvidence (extracted records only):\n{evidence_ctx}\n\n"
            "Write a short, grounded answer to the question using only the evidence above."
        )
        llm_text = llm_chat([{"role": "system", "content": system}, {"role": "user", "content": user}])
        if llm_text:
            answer = llm_text.strip()

    audit(db, "officer", payload.borrower_id, "TRACE_CHAT_QUERY", payload.borrower_id, "", question[:500], f"Returned {len(matches)} match(es).")
    db.commit()
    return {"answer": answer, "verified": True, "matches": matches, "fallback": False}

# ---------- REPORTS & ANALYTICS ----------
from fastapi.responses import StreamingResponse
import io, csv as _csv
from datetime import datetime as _dt

def _txn_type(cat: str):
    return 'Expense' if (cat or '') == 'EXPENSE' else 'Income'

def _evidence_status(t, doc_ids):
    has_doc = bool(t.document_id) and t.document_id in doc_ids
    if has_doc:
        return 'Available'
    if t.document_id:
        return 'Missing file'
    return 'Missing'

def _month_key(date_str: str):
    s = (date_str or '').strip()
    if len(s) >= 7:
        return s[:7]
    return 'Unknown'

def _in_date_range(date_str: str, date_from: str, date_to: str):
    s = (date_str or '').strip()
    if not s:
        # keep unknown dates unless a strict filter is set
        return not date_from and not date_to
    try:
        d = _dt.strptime(s[:10], '%Y-%m-%d').date()
    except Exception:
        return not date_from and not date_to
    if date_from:
        try:
            if d < _dt.strptime(date_from, '%Y-%m-%d').date():
                return False
        except Exception:
            pass
    if date_to:
        try:
            if d > _dt.strptime(date_to, '%Y-%m-%d').date():
                return False
        except Exception:
            pass
    return True

def _collect_report_rows(db: Session, borrower_id: str = '', date_from: str = '', date_to: str = '', category: str = '', review_status: str = '', q: str = ''):
    txn_q = db.query(Transaction)
    if borrower_id:
        txn_q = txn_q.filter(Transaction.borrower_id == borrower_id)
    txns = txn_q.order_by(Transaction.transaction_date.desc(), Transaction.transaction_id.desc()).all()

    docs = db.query(Document).all()
    doc_ids = {d.document_id for d in docs}
    rels = db.query(EvidenceRelationship).all()
    dup_txn_ids = set()
    for r in rels:
        if r.relationship_type == 'POSSIBLE_DUPLICATE' and r.verification_status != 'Rejected':
            dup_txn_ids.add(r.source_transaction_id)
            dup_txn_ids.add(r.related_transaction_id)

    rows = []
    ql = (q or '').strip().lower()
    for t in txns:
        if category and t.transaction_category != category:
            continue
        if review_status and t.review_status != review_status:
            continue
        if not _in_date_range(t.transaction_date or '', date_from, date_to):
            continue
        hay = f"{t.transaction_id} {t.borrower_id} {t.description or ''} {t.transaction_category or ''} {t.document_id or ''} {t.transaction_reference or ''}".lower()
        if ql and ql not in hay:
            continue
        is_dup = bool(t.is_duplicate_candidate) or (t.transaction_id in dup_txn_ids)
        evidence = _evidence_status(t, doc_ids)
        rows.append({
            'transaction_id': t.transaction_id,
            'borrower_id': t.borrower_id,
            'transaction_date': t.transaction_date or '',
            'description': t.description or '',
            'category': t.transaction_category or 'UNKNOWN',
            'amount': float(t.amount or 0),
            'transaction_type': _txn_type(t.transaction_category),
            'review_status': t.review_status or 'Needs Review',
            'evidence_availability': evidence,
            'document_id': t.document_id or '',
            'is_duplicate_candidate': is_dup,
            'confidence': t.confidence or '',
        })
    return rows

@router.get('/reports/analytics')
def reports_analytics(borrower_id: str = '', date_from: str = '', date_to: str = '', category: str = '', review_status: str = '', q: str = '', db: Session = Depends(get_db)):
    rows = _collect_report_rows(db, borrower_id, date_from, date_to, category, review_status, q)

    total_transactions = len(rows)
    total_income = sum(r['amount'] for r in rows if r['transaction_type'] == 'Income')
    total_expenses = sum(r['amount'] for r in rows if r['transaction_type'] == 'Expense')
    verified = sum(1 for r in rows if r['review_status'] == 'Supported')
    pending = sum(1 for r in rows if r['review_status'] != 'Supported')
    duplicates = sum(1 for r in rows if r['is_duplicate_candidate'])

    # monthly trend
    monthly_map = {}
    for r in rows:
        m = _month_key(r['transaction_date'])
        if m not in monthly_map:
            monthly_map[m] = {'period': m, 'income': 0.0, 'expenses': 0.0, 'count': 0}
        if r['transaction_type'] == 'Expense':
            monthly_map[m]['expenses'] += r['amount']
        else:
            monthly_map[m]['income'] += r['amount']
        monthly_map[m]['count'] += 1
    monthly = [monthly_map[k] for k in sorted(monthly_map.keys())]
    # round
    for m in monthly:
        m['income'] = round(m['income'], 2)
        m['expenses'] = round(m['expenses'], 2)
        m['net'] = round(m['income'] - m['expenses'], 2)

    # category breakdown
    cat_map = {}
    for r in rows:
        c = r['category']
        if c not in cat_map:
            cat_map[c] = {'category': c, 'amount': 0.0, 'count': 0}
        cat_map[c]['amount'] += r['amount']
        cat_map[c]['count'] += 1
    categories = sorted([{**v, 'amount': round(v['amount'], 2)} for v in cat_map.values()], key=lambda x: x['amount'], reverse=True)

    # evidence / verification report
    evidence_report = {
        'verified': [r for r in rows if r['review_status'] == 'Supported'],
        'awaiting_verification': [r for r in rows if r['review_status'] == 'Needs Review'],
        'unresolved': [r for r in rows if r['review_status'] == 'Unresolved'],
        'duplicate_candidates': [r for r in rows if r['is_duplicate_candidate']],
        'missing_evidence': [r for r in rows if r['evidence_availability'] != 'Available'],
        'manual_review': [r for r in rows if r['review_status'] != 'Supported' or r['is_duplicate_candidate'] or r['evidence_availability'] != 'Available' or r['category'] == 'UNKNOWN'],
    }
    evidence_counts = {k: len(v) for k, v in evidence_report.items()}

    # borrower-wise
    borrower_map = {}
    for r in rows:
        b = r['borrower_id']
        if b not in borrower_map:
            borrower_map[b] = {'borrower_id': b, 'transaction_count': 0, 'total_income': 0.0, 'total_expenses': 0.0, 'verified': 0, 'pending': 0, 'duplicates': 0, 'categories': {}}
        bm = borrower_map[b]
        bm['transaction_count'] += 1
        if r['transaction_type'] == 'Expense':
            bm['total_expenses'] += r['amount']
        else:
            bm['total_income'] += r['amount']
        if r['review_status'] == 'Supported':
            bm['verified'] += 1
        else:
            bm['pending'] += 1
        if r['is_duplicate_candidate']:
            bm['duplicates'] += 1
        bm['categories'][r['category']] = bm['categories'].get(r['category'], 0) + r['amount']
    borrowers_out = []
    # attach borrower names
    b_rows = db.query(Borrower).all()
    b_names = {b.borrower_id: b.borrower_name for b in b_rows}
    for b, v in borrower_map.items():
        cats = [{'category': k, 'amount': round(val, 2)} for k, val in sorted(v['categories'].items(), key=lambda x: x[1], reverse=True)]
        borrowers_out.append({
            'borrower_id': b,
            'borrower_name': b_names.get(b, b),
            'transaction_count': v['transaction_count'],
            'total_income': round(v['total_income'], 2),
            'total_expenses': round(v['total_expenses'], 2),
            'net_balance': round(v['total_income'] - v['total_expenses'], 2),
            'verified': v['verified'],
            'pending': v['pending'],
            'duplicates': v['duplicates'],
            'category_breakdown': cats,
        })
    borrowers_out.sort(key=lambda x: x['borrower_id'])

    return {
        'filters': {'borrower_id': borrower_id, 'date_from': date_from, 'date_to': date_to, 'category': category, 'review_status': review_status, 'q': q},
        'summary': {
            'total_transactions': total_transactions,
            'total_income': round(total_income, 2),
            'total_expenses': round(total_expenses, 2),
            'net_balance': round(total_income - total_expenses, 2),
            'verified_transactions': verified,
            'pending_verification': pending,
            'duplicate_transactions': duplicates,
        },
        'monthly_trends': monthly,
        'category_breakdown': categories,
        'evidence_counts': evidence_counts,
        'evidence_report': {k: v[:50] for k, v in evidence_report.items()},  # cap lists for payload
        'borrower_reports': borrowers_out,
        'transactions': rows,
    }


def _build_csv(rows):
    output = io.StringIO()
    cols = ['transaction_id','borrower_id','transaction_date','description','category','amount','transaction_type','review_status','evidence_availability','document_id','is_duplicate_candidate','confidence']
    w = _csv.DictWriter(output, fieldnames=cols)
    w.writeheader()
    for r in rows:
        w.writerow({k: r.get(k, '') for k in cols})
    return output.getvalue().encode('utf-8-sig')


def _build_xlsx(rows, summary):
    # Minimal real XLSX using stdlib zipfile + XML.
    import zipfile
    cols = ['Transaction ID','Borrower ID','Date','Description','Category','Amount','Type','Verification Status','Evidence Availability','Document ID','Duplicate Candidate','Confidence']
    keys = ['transaction_id','borrower_id','transaction_date','description','category','amount','transaction_type','review_status','evidence_availability','document_id','is_duplicate_candidate','confidence']
    def esc(v):
        s = str(v if v is not None else '')
        return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace('"','&quot;').replace("'","&apos;")
    def cell(val, col, row, is_num=False):
        ref = f"{col}{row}"
        if is_num:
            return f'<c r="{ref}"><v>{esc(val)}</v></c>'
        return f'<c r="{ref}" t="inlineStr"><is><t>{esc(val)}</t></is></c>'
    # column letters
    letters = []
    for i in range(len(cols)):
        letters.append(chr(65+i) if i < 26 else 'A'+chr(65+i-26))
    sheet_rows = []
    # summary rows
    sheet_rows.append('<row r="1">' + cell('GramaFin-AI Reports & Analytics Export', 'A', 1) + '</row>')
    sheet_rows.append('<row r="2">' + cell(f"Generated: {_dt.utcnow().strftime('%Y-%m-%d %H:%M:%S')} UTC", 'A', 2) + '</row>')
    sheet_rows.append('<row r="3">' + cell(f"Total transactions: {summary.get('total_transactions',0)} | Income: {summary.get('total_income',0)} | Expenses: {summary.get('total_expenses',0)} | Net: {summary.get('net_balance',0)}", 'A', 3) + '</row>')
    sheet_rows.append('<row r="4"></row>')
    # header
    header_cells = ''.join(cell(cols[i], letters[i], 5) for i in range(len(cols)))
    sheet_rows.append(f'<row r="5">{header_cells}</row>')
    # data
    rnum = 6
    for row in rows:
        cells = []
        for i, k in enumerate(keys):
            v = row.get(k, '')
            is_num = isinstance(v, (int, float)) and k == 'amount'
            if isinstance(v, bool):
                v = 'Yes' if v else 'No'
            cells.append(cell(v, letters[i], rnum, is_num=is_num))
        sheet_rows.append(f'<row r="{rnum}">{"".join(cells)}</row>')
        rnum += 1
    sheet_xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' \
        f'<sheetData>{"".join(sheet_rows)}</sheetData></worksheet>'
    content_types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' \
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' \
        '<Default Extension="xml" ContentType="application/xml"/>' \
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' \
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' \
        '</Types>'
    rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' \
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' \
        '</Relationships>'
    wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' \
        '<sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>'
    wb_rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' \
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' \
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' \
        '</Relationships>'
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', content_types)
        z.writestr('_rels/.rels', rels)
        z.writestr('xl/workbook.xml', wb)
        z.writestr('xl/_rels/workbook.xml.rels', wb_rels)
        z.writestr('xl/worksheets/sheet1.xml', sheet_xml)
    return buf.getvalue()


def _build_pdf(rows, summary, filters):
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
    styles = getSampleStyleSheet()
    story = []
    story.append(Paragraph('GramaFin-AI – Reports & Analytics', styles['Title']))
    story.append(Paragraph(f"Generated: {_dt.utcnow().strftime('%Y-%m-%d %H:%M:%S')} UTC", styles['Normal']))
    f = filters or {}
    filter_text = f"Filters: borrower={f.get('borrower_id') or 'All'}, from={f.get('date_from') or '-'}, to={f.get('date_to') or '-'}, category={f.get('category') or 'All'}, status={f.get('review_status') or 'All'}, search={f.get('q') or '-'}"
    story.append(Paragraph(filter_text, styles['Normal']))
    story.append(Spacer(1, 8))
    s = summary or {}
    summary_data = [
        ['Total transactions', str(s.get('total_transactions',0)), 'Total income', f"INR {s.get('total_income',0):,.2f}"],
        ['Total expenses', f"INR {s.get('total_expenses',0):,.2f}", 'Net balance', f"INR {s.get('net_balance',0):,.2f}"],
        ['Verified', str(s.get('verified_transactions',0)), 'Pending verification', str(s.get('pending_verification',0))],
        ['Potential duplicates', str(s.get('duplicate_transactions',0)), '', '']
    ]
    st = Table(summary_data, colWidths=[120,120,120,180])
    st.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#F2F5F2')),('GRID',(0,0),(-1,-1),0.5,colors.HexColor('#D9DDD8')),('FONTSIZE',(0,0),(-1,-1),8),('PADDING',(0,0),(-1,-1),4)]))
    story.append(st)
    story.append(Spacer(1, 10))
    story.append(Paragraph('Transaction records (filtered)', styles['Heading3']))
    cols = ['ID','Borrower','Date','Description','Category','Amount','Type','Status','Evidence']
    data = [cols]
    for r in rows[:500]:
        data.append([
            r.get('transaction_id',''),
            r.get('borrower_id',''),
            (r.get('transaction_date','') or '')[:10],
            (r.get('description','') or '')[:40],
            (r.get('category','') or '').replace('_',' ')[:22],
            f"{float(r.get('amount',0)):,.2f}",
            r.get('transaction_type',''),
            r.get('review_status',''),
            r.get('evidence_availability',''),
        ])
    t = Table(data, repeatRows=1, colWidths=[58,55,55,120,95,55,40,55,55])
    t.setStyle(TableStyle([
        ('BACKGROUND',(0,0),(-1,0),colors.HexColor('#EEF3EE')),
        ('TEXTCOLOR',(0,0),(-1,0),colors.HexColor('#292D2A')),
        ('FONTSIZE',(0,0),(-1,-1),6.5),
        ('GRID',(0,0),(-1,-1),0.25,colors.HexColor('#D9DDD8')),
        ('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white, colors.HexColor('#FAFAF7')]),
        ('PADDING',(0,0),(-1,-1),3),
        ('VALIGN',(0,0),(-1,-1),'TOP'),
    ]))
    story.append(t)
    if len(rows) > 500:
        story.append(Spacer(1, 6))
        story.append(Paragraph(f"Showing first 500 of {len(rows)} rows in PDF. Use CSV/Excel for full export.", styles['Normal']))
    doc.build(story)
    return buf.getvalue()


@router.get('/reports/export')
def reports_export(format: str = 'csv', borrower_id: str = '', date_from: str = '', date_to: str = '', category: str = '', review_status: str = '', q: str = '', db: Session = Depends(get_db)):
    rows = _collect_report_rows(db, borrower_id, date_from, date_to, category, review_status, q)
    # compute summary for export header
    total_income = sum(r['amount'] for r in rows if r['transaction_type'] == 'Income')
    total_expenses = sum(r['amount'] for r in rows if r['transaction_type'] == 'Expense')
    summary = {
        'total_transactions': len(rows),
        'total_income': round(total_income,2),
        'total_expenses': round(total_expenses,2),
        'net_balance': round(total_income-total_expenses,2),
        'verified_transactions': sum(1 for r in rows if r['review_status']=='Supported'),
        'pending_verification': sum(1 for r in rows if r['review_status']!='Supported'),
        'duplicate_transactions': sum(1 for r in rows if r['is_duplicate_candidate']),
    }
    filters = {'borrower_id':borrower_id,'date_from':date_from,'date_to':date_to,'category':category,'review_status':review_status,'q':q}
    fmt = (format or 'csv').lower()
    stamp = _dt.utcnow().strftime('%Y%m%d_%H%M%S')
    if fmt == 'csv':
        data = _build_csv(rows)
        return StreamingResponse(io.BytesIO(data), media_type='text/csv', headers={'Content-Disposition': f'attachment; filename="gramafin_report_{stamp}.csv"'})
    if fmt in ('xlsx','excel'):
        data = _build_xlsx(rows, summary)
        return StreamingResponse(io.BytesIO(data), media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', headers={'Content-Disposition': f'attachment; filename="gramafin_report_{stamp}.xlsx"'})
    if fmt == 'pdf':
        data = _build_pdf(rows, summary, filters)
        return StreamingResponse(io.BytesIO(data), media_type='application/pdf', headers={'Content-Disposition': f'attachment; filename="gramafin_report_{stamp}.pdf"'})
    raise HTTPException(status_code=400, detail='Unsupported format. Use csv, excel, or pdf.')
