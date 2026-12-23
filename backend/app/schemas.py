from pydantic import BaseModel
from typing import Optional, List, Any
from datetime import datetime


class LoginRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    user_id: int
    username: str
    role: str

    class Config:
        from_attributes = True


class BorrowerCreate(BaseModel):
    borrower_id: str
    borrower_name: str
    occupation: str
    business_type: str
    review_period_start: str
    review_period_end: str
    case_status: str = "Open"
    notes: str = ""


class BorrowerOut(BorrowerCreate):
    class Config:
        from_attributes = True


class DocumentOut(BaseModel):
    document_id: str
    borrower_id: str
    document_name: str
    document_type: str
    file_path: str
    language: str
    upload_timestamp: Optional[datetime] = None
    processing_status: str
    extracted_text: str = ""

    class Config:
        from_attributes = True


class TransactionOut(BaseModel):
    transaction_id: str
    borrower_id: str
    document_id: str
    transaction_date: str
    amount: float
    description: str
    transaction_reference: str = ""
    transaction_category: str
    confidence: str
    review_status: str
    classification_rationale: str = ""
    source_snippet: str = ""
    is_duplicate_candidate: bool = False
    duplicate_of: str = ""

    class Config:
        from_attributes = True


class TransactionUpdate(BaseModel):
    transaction_category: Optional[str] = None
    review_status: Optional[str] = None
    classification_rationale: Optional[str] = None
    description: Optional[str] = None
    amount: Optional[float] = None
    transaction_date: Optional[str] = None


class RelationshipOut(BaseModel):
    relationship_id: str
    borrower_id: str
    source_transaction_id: str
    related_transaction_id: str
    relationship_type: str
    matching_rationale: str
    confidence: str
    verification_status: str

    class Config:
        from_attributes = True


class RelationshipUpdate(BaseModel):
    verification_status: str


class QueryOut(BaseModel):
    query_id: str
    borrower_id: str
    transaction_id: str = ""
    query_category: str = "OTHER"
    question: str
    reason: str
    source_document: str = ""
    missing_or_conflicting: str = ""
    source_summary: str = ""
    generation_timestamp: Optional[datetime] = None
    query_status: str
    officer_remarks: str = ""
    officer_response: str = ""
    responded_at: Optional[datetime] = None
    responded_by: str = ""

    class Config:
        from_attributes = True


class QueryUpdate(BaseModel):
    query_status: Optional[str] = None
    question: Optional[str] = None
    reason: Optional[str] = None
    query_category: Optional[str] = None
    officer_remarks: Optional[str] = None
    officer_response: Optional[str] = None


class QueryRemark(BaseModel):
    officer_remarks: Optional[str] = None
    officer_response: Optional[str] = None


class QueryRegenerate(BaseModel):
    query_id: str


class ScenarioCreate(BaseModel):
    borrower_id: str
    scenario_name: str
    included_transaction_ids: List[str] = []
    excluded_transaction_ids: List[str] = []


class ScenarioOut(BaseModel):
    scenario_id: str
    borrower_id: str
    scenario_name: str
    included_transaction_ids: str
    excluded_transaction_ids: str
    calculated_totals: str
    verification_status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AuditOut(BaseModel):
    audit_id: str
    user_id: str
    borrower_id: str
    action_type: str
    source_reference: str
    previous_value: str
    updated_value: str
    timestamp: Optional[datetime] = None
    details: str = ""

    class Config:
        from_attributes = True


class KnowledgeOut(BaseModel):
    knowledge_id: str
    document_name: str
    version: str
    rule_id: str
    content: str
    effective_status: str

    class Config:
        from_attributes = True
