from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session
import os, io

from app.database import engine, Base, get_db
from app.routers.api import router
from app.seed import seed
from app.models import Borrower, Document, Transaction, EvidenceRelationship, OfficerQuery, AuditLog
from app.services.cashflow import compute_cashflow
from app.services.story import build_story
from app.schemas import BorrowerOut, TransactionOut, RelationshipOut

from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, ListFlowable, ListItem
from reportlab.lib.units import inch

Base.metadata.create_all(bind=engine)
seed()

app = FastAPI(title="GramaFin-AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/")
def root():
    return {"name": "GramaFin-AI API", "status": "running"}


@app.get("/api/files/{doc_id}")
def get_file(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.document_id == doc_id).first()
    if not doc or not os.path.exists(doc.file_path):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(doc.file_path, filename=doc.document_name)


@app.get("/api/report/{borrower_id}/pdf")
def report_pdf(borrower_id: str, db: Session = Depends(get_db)):
    borrower = db.query(Borrower).filter(Borrower.borrower_id == borrower_id).first()
    if not borrower:
        raise HTTPException(status_code=404, detail="Borrower not found")
    docs = db.query(Document).filter(Document.borrower_id == borrower_id).all()
    txns = db.query(Transaction).filter(Transaction.borrower_id == borrower_id).all()
    rels = db.query(EvidenceRelationship).filter(EvidenceRelationship.borrower_id == borrower_id).all()
    queries = db.query(OfficerQuery).filter(OfficerQuery.borrower_id == borrower_id).all()
    txn_dicts = [TransactionOut.model_validate(t).model_dump() for t in txns]
    rel_dicts = [RelationshipOut.model_validate(r).model_dump() for r in rels]
    cf = compute_cashflow(txn_dicts)
    story = build_story(BorrowerOut.model_validate(borrower).model_dump(), txn_dicts, rel_dicts, cf)

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    story_flow = []
    def P(txt, style="Normal"):
        return Paragraph(str(txt).replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\n","<br/>"), styles[style])

    story_flow.append(P("GRAMAFIN-AI - Evidence-Linked Financial Profile Report", "Title"))
    story_flow.append(P("Decision-support only. NOT a lending decision, credit score, default prediction, or approval/rejection.", "Italic"))
    story_flow.append(Spacer(1, 0.15*inch))
    story_flow.append(P(f"Borrower: {borrower.borrower_name} ({borrower.borrower_id})", "Heading2"))
    story_flow.append(P(f"Occupation: {borrower.occupation} | Business: {borrower.business_type}", "Normal"))
    story_flow.append(P(f"Review period: {borrower.review_period_start} to {borrower.review_period_end} | Status: {borrower.case_status}", "Normal"))
    story_flow.append(Spacer(1, 0.1*inch))

    story_flow.append(P("Financial Story Summary", "Heading2"))
    story_flow.append(P(story["summary"], "Normal"))
    story_flow.append(Spacer(1, 0.1*inch))

    story_flow.append(P("Cash-Flow Summary (Deterministic)", "Heading2"))
    t = cf["totals"]
    summary_data = [["Metric","Value"],
        ["Total Inflow (confirmed categories)", f"INR {t['total_inflow']:.2f}"],
        ["Total Outflow (expenses)", f"INR {t['total_outflow']:.2f}"],
        ["Unknown Amounts (separate)", f"INR {t['total_unknown_amounts']:.2f}"],
        ["Net Observed Cash Movement", f"INR {t['net_observed_cash_movement']:.2f}"],
        ["Reconciliation Difference", f"INR {t['reconciliation_difference']:.2f}"]]
    tbl = Table(summary_data, colWidths=[3.5*inch, 2.5*inch])
    tbl.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#1E293B')),('TEXTCOLOR',(0,0),(-1,0),colors.white),
        ('GRID',(0,0),(-1,-1),0.5,colors.grey),('FONTSIZE',(0,0),(-1,-1),8),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F1F5F9')])]))
    story_flow.append(tbl)
    story_flow.append(Spacer(1, 0.1*inch))

    story_flow.append(P("Document Inventory", "Heading2"))
    doc_data = [["Doc ID","Name","Type","Status","Language"]]
    for d in docs:
        doc_data.append([d.document_id, d.document_name[:28], d.document_type, d.processing_status, d.language])
    tbl = Table(doc_data, colWidths=[0.8*inch,2.0*inch,1.2*inch,0.9*inch,0.8*inch])
    tbl.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#1E293B')),('TEXTCOLOR',(0,0),(-1,0),colors.white),('GRID',(0,0),(-1,-1),0.5,colors.grey),('FONTSIZE',(0,0),(-1,-1),7)]))
    story_flow.append(tbl)
    story_flow.append(Spacer(1, 0.1*inch))

    story_flow.append(P("Transaction Classifications (evidence-linked)", "Heading2"))
    tx_data = [["ID","Date","Amount","Category","Conf.","Status","Source"]]
    for x in txn_dicts:
        tx_data.append([x["transaction_id"], x["transaction_date"], f"{x['amount']:.0f}", x["transaction_category"][:22], x["confidence"], x["review_status"][:10], x["document_id"]])
    tbl = Table(tx_data, colWidths=[0.7*inch,0.75*inch,0.6*inch,1.5*inch,0.45*inch,0.7*inch,0.8*inch])
    tbl.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#1E293B')),('TEXTCOLOR',(0,0),(-1,0),colors.white),('GRID',(0,0),(-1,-1),0.5,colors.grey),('FONTSIZE',(0,0),(-1,-1),6),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F8FAFC')])]))
    story_flow.append(tbl)
    story_flow.append(Spacer(1, 0.1*inch))

    story_flow.append(P("Duplicate/Reconciliation Findings", "Heading2"))
    if rels:
        for r in rel_dicts:
            story_flow.append(P(f"- [{r['verification_status']}] {r['relationship_type']}: {r['source_transaction_id']} <-> {r['related_transaction_id']}. {r['matching_rationale']}", "Normal"))
    else:
        story_flow.append(P("No relationship flags detected.", "Normal"))
    story_flow.append(Spacer(1, 0.1*inch))

    story_flow.append(P("Officer Clarification Questions", "Heading2"))
    for q in [q for q in story["questions"]]:
        story_flow.append(P(f"- ({q.get('transaction_id') or 'N/A'}) {q['question']} [Source: {q.get('source_document','N/A')}]", "Normal"))
    if not story["questions"]:
        story_flow.append(P("No open clarification questions generated.", "Normal"))

    story_flow.append(Spacer(1, 0.2*inch))
    story_flow.append(P("Disclaimer: This is an evidence-linked decision-support report. It does not provide credit scores, loan amounts, default predictions, or approval/rejection decisions. All lending decisions remain with authorized bank officers.", "Italic"))

    doc.build(story_flow)
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename=GramaFin_Report_{borrower_id}.pdf"})
