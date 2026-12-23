from datetime import datetime
from .database import SessionLocal, engine, Base
from .auth import hash_password
from .models import User, Borrower, Document, Transaction, EvidenceRelationship, OfficerQuery, AuditLog, KnowledgeBase
from .services.classification import classify_transaction
from .services.reconciliation import detect_relationships
from .services.story import build_story
from .services.cashflow import compute_cashflow
import json


def _exists(db, model, **kwargs):
    return db.query(model).filter_by(**kwargs).first() is not None


def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # Idempotent: safe to re-run even if partially seeded.
        if not _exists(db, User, username="officer1"):
            db.add(User(username="officer1", password_hash=hash_password("demo123"), role="Officer"))
        if not _exists(db, User, username="admin"):
            db.add(User(username="admin", password_hash=hash_password("admin123"), role="Administrator"))
        db.commit()

        kb_items = [
            KnowledgeBase(knowledge_id="KB-001", document_name="Fictional Bank Evidence Guidelines", version="1.0", rule_id="R-01",
                          content="Business income should be supported by transaction records, invoices, receipts, or consistent account credits. Do not infer income from amount alone.", effective_status="Superseded"),
            KnowledgeBase(knowledge_id="KB-002", document_name="Fictional Bank Evidence Guidelines", version="2.0", rule_id="R-01",
                          content="Business income should be supported by transaction records, invoices, receipts, or consistent account credits. Do not infer income from amount alone. Cross-document matches must be cited.", effective_status="Active"),
            KnowledgeBase(knowledge_id="KB-003", document_name="Fictional Bank Evidence Guidelines", version="2.0", rule_id="R-02",
                          content="Government benefits/subsidies (e.g., PM-KISAN/DBT) must be classified as SUBSIDY_OR_BENEFIT and not as recurring business revenue.", effective_status="Active"),
            KnowledgeBase(knowledge_id="KB-004", document_name="Category Definitions", version="1.0", rule_id="C-01",
                          content="FAMILY_OR_OWN_TRANSFER includes money from relatives or self-account movements. These are not business income.", effective_status="Active"),
            KnowledgeBase(knowledge_id="KB-005", document_name="Category Definitions", version="1.0", rule_id="C-02",
                          content="ASSET_SALE is a one-time/exceptional inflow unless documents show regular asset-trading business.", effective_status="Active"),
            KnowledgeBase(knowledge_id="KB-006", document_name="Document Checklist", version="1.0", rule_id="D-01",
                          content="For cash deposits or large receipts, supporting evidence such as sale receipt, invoice, or written explanation should be requested. Missing evidence must be flagged.", effective_status="Active"),
            KnowledgeBase(knowledge_id="KB-007", document_name="Product-Neutral Process Notes", version="1.0", rule_id="P-01",
                          content="The system provides decision support only. It must not calculate credit scores, predict default, recommend loan amount, or approve/reject applications.", effective_status="Active"),
            KnowledgeBase(knowledge_id="KB-008", document_name="Category Definitions", version="1.0", rule_id="C-03",
                          content="UNKNOWN is used when purpose cannot be confirmed from evidence. Unknown amounts must remain separate from confirmed totals.", effective_status="Active"),
        ]
        for kb in kb_items:
            if not _exists(db, KnowledgeBase, knowledge_id=kb.knowledge_id):
                db.add(kb)
        db.commit()

        borrowers = [
            Borrower(borrower_id="BOR-1001", borrower_name="Ravi Kumar (Fictional)", occupation="Dairy Farmer", business_type="Dairy & Small Farming",
                     review_period_start="2025-06-01", review_period_end="2025-11-30", case_status="In Review",
                     notes="Dairy and farming household scenario. Mixed milk receipts, harvest spike, subsidy, family transfer, asset sale."),
            Borrower(borrower_id="BOR-1002", borrower_name="Lakshmi Devi (Fictional)", occupation="Tailor", business_type="Tailoring / Self-employed",
                     review_period_start="2025-07-01", review_period_end="2025-12-31", case_status="Open",
                     notes="Small tailoring business with cash receipts and UPI payments."),
            Borrower(borrower_id="BOR-1003", borrower_name="Suresh Yadav (Fictional)", occupation="Tenant Cultivator", business_type="Crop Cultivation",
                     review_period_start="2025-05-01", review_period_end="2025-10-31", case_status="Open",
                     notes="Seasonal crop income with input expenses."),
            Borrower(borrower_id="BOR-1004", borrower_name="Anitha (Fictional)", occupation="Kirana Shop Owner", business_type="Small Retail",
                     review_period_start="2025-08-01", review_period_end="2026-01-31", case_status="Needs Evidence",
                     notes="Retail cashbook with some unclear entries."),
        ]
        for b in borrowers:
            if not _exists(db, Borrower, borrower_id=b.borrower_id):
                db.add(b)
        db.commit()

        borrower_map = {b.borrower_id: b for b in db.query(Borrower).all()}

        docs = [
            Document(document_id="DOC-1001", borrower_id="BOR-1001", document_name="Bank_Statement_BOR1001.csv", document_type="Bank Statement",
                     file_path="seed/bank_statement_bor1001.csv", language="English", processing_status="Extracted",
                     extracted_text="Bank statement CSV with milk payments, harvest receipt, subsidy, family transfer, tractor sale."),
            Document(document_id="DOC-1002", borrower_id="BOR-1001", document_name="UPI_Summary_BOR1001.csv", document_type="UPI Summary",
                     file_path="seed/upi_summary_bor1001.csv", language="English", processing_status="Extracted",
                     extracted_text="UPI summary containing milk payment also seen in cashbook/bank records."),
            Document(document_id="DOC-1003", borrower_id="BOR-1001", document_name="Cashbook_BOR1001.txt", document_type="Cashbook",
                     file_path="seed/cashbook_bor1001.txt", language="English/Telugu", processing_status="Extracted",
                     extracted_text="Handwritten cashbook export with milk payment and unclear entry."),
            Document(document_id="DOC-1004", borrower_id="BOR-1001", document_name="Handwritten_Note_BOR1001.txt", document_type="Handwritten Note",
                     file_path="seed/note_bor1001.txt", language="Telugu/English", processing_status="Needs Review",
                     extracted_text="Note: 'Rs 5000 received - not clear' (handwritten, unclear purpose)."),
            Document(document_id="DOC-2001", borrower_id="BOR-1002", document_name="UPI_Tailor_BOR1002.csv", document_type="UPI Summary",
                     file_path="seed/upi_bor1002.csv", language="English", processing_status="Extracted",
                     extracted_text="UPI receipts for tailoring orders."),
        ]
        for d in docs:
            if not _exists(db, Document, document_id=d.document_id):
                db.add(d)
        db.commit()

        raw_txns = [
            dict(transaction_id="TXN-1001", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-06-05", amount=18000, description="Monthly milk payment - Dairy Co-op", transaction_reference="UPI-REF-9001", direction="inflow"),
            dict(transaction_id="TXN-1002", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-07-05", amount=18500, description="Monthly milk payment - Dairy Co-op", transaction_reference="UPI-REF-9002", direction="inflow"),
            dict(transaction_id="TXN-1003", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-08-05", amount=18200, description="Monthly milk payment - Dairy Co-op", transaction_reference="UPI-REF-9003", direction="inflow"),
            dict(transaction_id="TXN-1004", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-09-05", amount=19000, description="Monthly milk payment - Dairy Co-op", transaction_reference="UPI-REF-9004", direction="inflow"),
            dict(transaction_id="TXN-1005", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-10-15", amount=150000, description="Crop sale proceeds - paddy harvest mandi", transaction_reference="NEFT-HARV-221", direction="inflow"),
            dict(transaction_id="TXN-1006", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-08-20", amount=6000, description="PM-KISAN DBT government benefit", transaction_reference="DBT-PMK-555", direction="inflow"),
            dict(transaction_id="TXN-1007", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-09-12", amount=25000, description="Family transfer from son (support)", transaction_reference="IMPS-FAM-101", direction="inflow"),
            dict(transaction_id="TXN-1008", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-11-02", amount=80000, description="Tractor sale - asset sale", transaction_reference="CASHDEP-TR-01", direction="inflow"),
            dict(transaction_id="TXN-1009", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-07-20", amount=12500, description="Fertilizer and feed purchase", transaction_reference="UPI-EXP-771", direction="outflow"),
            dict(transaction_id="TXN-1010", borrower_id="BOR-1001", document_id="DOC-1001", transaction_date="2025-10-20", amount=8000, description="Diesel and farm expense", transaction_reference="UPI-EXP-772", direction="outflow"),
            dict(transaction_id="TXN-1011", borrower_id="BOR-1001", document_id="DOC-1002", transaction_date="2025-06-05", amount=18000, description="Milk payment Dairy Co-op", transaction_reference="UPI-REF-9001", direction="inflow"),
            dict(transaction_id="TXN-1012", borrower_id="BOR-1001", document_id="DOC-1002", transaction_date="2025-10-01", amount=17500, description="Monthly milk payment - Dairy Co-op", transaction_reference="UPI-REF-9005", direction="inflow"),
            dict(transaction_id="TXN-1013", borrower_id="BOR-1001", document_id="DOC-1003", transaction_date="2025-06-05", amount=18000, description="Milk payment received (palu amount)", transaction_reference="UPI-REF-9001", direction="inflow"),
            dict(transaction_id="TXN-1014", borrower_id="BOR-1001", document_id="DOC-1004", transaction_date="2025-09-18", amount=5000, description="Unclear handwritten entry - amount received, purpose not clear", transaction_reference="", direction="inflow"),
            dict(transaction_id="TXN-2001", borrower_id="BOR-1002", document_id="DOC-2001", transaction_date="2025-07-10", amount=3500, description="Tailoring order payment received", transaction_reference="UPI-TLR-01", direction="inflow"),
            dict(transaction_id="TXN-2002", borrower_id="BOR-1002", document_id="DOC-2001", transaction_date="2025-07-25", amount=2200, description="Tailoring order payment received", transaction_reference="UPI-TLR-02", direction="inflow"),
            dict(transaction_id="TXN-2003", borrower_id="BOR-1002", document_id="DOC-2001", transaction_date="2025-08-12", amount=4000, description="Tailoring order payment received", transaction_reference="UPI-TLR-03", direction="inflow"),
            dict(transaction_id="TXN-2004", borrower_id="BOR-1002", document_id="DOC-2001", transaction_date="2025-08-18", amount=1500, description="Electricity bill paid", transaction_reference="UPI-BILL-01", direction="outflow"),
        ]
        for rt in raw_txns:
            if _exists(db, Transaction, transaction_id=rt["transaction_id"]):
                continue
            b = borrower_map.get(rt["borrower_id"])
            cls = classify_transaction(rt["description"], rt["amount"], b.occupation if b else "", b.business_type if b else "", rt.get("direction", "inflow"))
            t = Transaction(
                transaction_id=rt["transaction_id"],
                borrower_id=rt["borrower_id"],
                document_id=rt["document_id"],
                transaction_date=rt["transaction_date"],
                amount=rt["amount"],
                description=rt["description"],
                transaction_reference=rt.get("transaction_reference", ""),
                transaction_category=cls["category"],
                confidence=cls["confidence"],
                review_status="Needs Review" if cls["category"] == "UNKNOWN" or cls["confidence"] != "High" else "Supported",
                classification_rationale=cls["rationale"],
                source_snippet=f"{rt['document_id']} | {rt['transaction_date']} | INR {rt['amount']} | {rt['description']}",
                is_duplicate_candidate=False,
            )
            db.add(t)
        db.commit()

        # Relationships for BOR-1001
        bor1_txns = db.query(Transaction).filter(Transaction.borrower_id == "BOR-1001").all()
        txn_dicts = [dict(transaction_id=t.transaction_id, borrower_id=t.borrower_id, document_id=t.document_id,
                          transaction_date=t.transaction_date, amount=t.amount, description=t.description,
                          transaction_reference=t.transaction_reference) for t in bor1_txns]
        rels = detect_relationships(txn_dicts)
        for i, r in enumerate(rels):
            rel_id = f"REL-1{i+1:03d}"
            if _exists(db, EvidenceRelationship, relationship_id=rel_id):
                continue
            db.add(EvidenceRelationship(
                relationship_id=rel_id,
                borrower_id="BOR-1001",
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
                    tx.review_status = "Needs Review"
        db.commit()

        # Generate officer queries for BOR-1001
        bor1 = db.query(Borrower).filter(Borrower.borrower_id == "BOR-1001").first()
        txns_full = [t.__dict__ for t in db.query(Transaction).filter(Transaction.borrower_id == "BOR-1001").all()]
        rels_full = [r.__dict__ for r in db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == "BOR-1001").all()]
        cf = compute_cashflow(txns_full)
        story = build_story(bor1.__dict__, txns_full, rels_full, cf)
        for i, q in enumerate(story["questions"]):
            qid = f"QRY-1{i+1:03d}"
            if _exists(db, OfficerQuery, query_id=qid):
                continue
            db.add(OfficerQuery(
                query_id=qid,
                borrower_id="BOR-1001",
                transaction_id=q.get("transaction_id", ""),
                question=q["question"],
                reason=q["reason"],
                source_document=q.get("source_document", ""),
                missing_or_conflicting=q.get("missing_or_conflicting", ""),
                query_status="Open",
            ))

        # Audit logs
        for a in [
            AuditLog(audit_id="AUD-0001", user_id="system", borrower_id="BOR-1001", action_type="CASE_SEEDED",
                     source_reference="seed.py", previous_value="", updated_value="BOR-1001 created",
                     details="Demo case seeded with dairy/farming scenario."),
            AuditLog(audit_id="AUD-0002", user_id="system", borrower_id="BOR-1001", action_type="DOCUMENTS_EXTRACTED",
                     source_reference="DOC-1001,DOC-1002,DOC-1003,DOC-1004", previous_value="", updated_value="14 transactions extracted",
                     details="Structured extraction completed; image/handwritten note marked for review."),
            AuditLog(audit_id="AUD-0003", user_id="system", borrower_id="BOR-1001", action_type="DUPLICATES_DETECTED",
                     source_reference="reconciliation.py", previous_value="", updated_value=f"{len(rels)} relationship(s) detected",
                     details="Deterministic duplicate/relationship detection; no auto-removal."),
            AuditLog(audit_id="AUD-0004", user_id="system", borrower_id="BOR-1001", action_type="QUERIES_GENERATED",
                     source_reference="story.py", previous_value="", updated_value=f"{len(story['questions'])} question(s)",
                     details="Evidence-gap questions generated with transaction references."),
        ]:
            if not _exists(db, AuditLog, audit_id=a.audit_id):
                db.add(a)

        db.commit()
    finally:
        db.close()
