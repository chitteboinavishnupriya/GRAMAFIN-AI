from sqlalchemy import Column, Integer, String, Float, Text, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base


class User(Base):
    __tablename__ = "users"
    user_id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    password_hash = Column(String)
    role = Column(String)  # Officer, Administrator
    created_at = Column(DateTime, default=datetime.utcnow)


class Borrower(Base):
    __tablename__ = "borrowers"
    borrower_id = Column(String, primary_key=True, index=True)
    borrower_name = Column(String)
    occupation = Column(String)
    business_type = Column(String)
    review_period_start = Column(String)
    review_period_end = Column(String)
    case_status = Column(String, default="Open")
    notes = Column(Text, default="")


class Document(Base):
    __tablename__ = "documents"
    document_id = Column(String, primary_key=True, index=True)
    borrower_id = Column(String, ForeignKey("borrowers.borrower_id"))
    document_name = Column(String)
    document_type = Column(String)
    file_path = Column(String)
    language = Column(String, default="English")
    upload_timestamp = Column(DateTime, default=datetime.utcnow)
    processing_status = Column(String, default="Uploaded")  # Uploaded, Processing, Extracted, Needs Review, Failed
    extracted_text = Column(Text, default="")


class Transaction(Base):
    __tablename__ = "transactions"
    transaction_id = Column(String, primary_key=True, index=True)
    borrower_id = Column(String, ForeignKey("borrowers.borrower_id"))
    document_id = Column(String, ForeignKey("documents.document_id"))
    transaction_date = Column(String)
    amount = Column(Float)
    description = Column(Text)
    transaction_reference = Column(String, default="")
    transaction_category = Column(String, default="UNKNOWN")
    confidence = Column(String, default="Low")  # High, Medium, Low
    review_status = Column(String, default="Needs Review")  # Supported, Needs Review, Unresolved
    classification_rationale = Column(Text, default="")
    source_snippet = Column(Text, default="")
    is_duplicate_candidate = Column(Boolean, default=False)
    duplicate_of = Column(String, default="")


class EvidenceRelationship(Base):
    __tablename__ = "evidence_relationships"
    relationship_id = Column(String, primary_key=True, index=True)
    borrower_id = Column(String, ForeignKey("borrowers.borrower_id"))
    source_transaction_id = Column(String)
    related_transaction_id = Column(String)
    relationship_type = Column(String)  # POSSIBLE_DUPLICATE, OWN_ACCOUNT_TRANSFER, SUPPORTING_EVIDENCE, SPLIT_INSTALMENT
    matching_rationale = Column(Text)
    confidence = Column(String, default="Medium")
    verification_status = Column(String, default="Needs Review")  # Confirmed, Needs Review, Rejected


class CashFlowSummary(Base):
    __tablename__ = "cashflow_summaries"
    summary_id = Column(String, primary_key=True, index=True)
    borrower_id = Column(String)
    period = Column(String)
    category = Column(String)
    total_inflow = Column(Float, default=0.0)
    total_outflow = Column(Float, default=0.0)
    unknown_amounts = Column(Float, default=0.0)
    notes = Column(Text, default="")


class OfficerQuery(Base):
    __tablename__ = "officer_queries"
    query_id = Column(String, primary_key=True, index=True)
    borrower_id = Column(String)
    transaction_id = Column(String, default="")
    query_category = Column(String, default="OTHER")
    question = Column(Text)
    reason = Column(Text)
    source_document = Column(String, default="")
    missing_or_conflicting = Column(Text, default="")
    source_summary = Column(Text, default="")  # JSON-ish summary of source transaction fields
    generation_timestamp = Column(DateTime, default=datetime.utcnow)
    query_status = Column(String, default="Open")  # Open, Answered, Dismissed, Resolved, Pending
    officer_remarks = Column(Text, default="")
    officer_response = Column(Text, default="")
    responded_at = Column(DateTime, default=None)
    responded_by = Column(String, default="")


class Scenario(Base):
    __tablename__ = "scenarios"
    scenario_id = Column(String, primary_key=True, index=True)
    borrower_id = Column(String)
    scenario_name = Column(String)
    included_transaction_ids = Column(Text, default="")  # comma separated
    excluded_transaction_ids = Column(Text, default="")
    calculated_totals = Column(Text, default="{}")  # JSON
    verification_status = Column(String, default="Hypothetical - Unverified")
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    audit_id = Column(String, primary_key=True, index=True)
    user_id = Column(String, default="system")
    borrower_id = Column(String, default="")
    action_type = Column(String)
    source_reference = Column(String, default="")
    previous_value = Column(Text, default="")
    updated_value = Column(Text, default="")
    timestamp = Column(DateTime, default=datetime.utcnow)
    details = Column(Text, default="")


class KnowledgeBase(Base):
    __tablename__ = "knowledge_base"
    knowledge_id = Column(String, primary_key=True, index=True)
    document_name = Column(String)
    version = Column(String)
    rule_id = Column(String)
    content = Column(Text)
    effective_status = Column(String, default="Active")  # Active, Superseded
