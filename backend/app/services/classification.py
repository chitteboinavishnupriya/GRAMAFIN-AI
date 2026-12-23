from typing import Dict, Tuple

CATEGORIES = [
    "BUSINESS_REVENUE",
    "AGRICULTURE_OR_LIVELIHOOD_RECEIPT",
    "FAMILY_OR_OWN_TRANSFER",
    "SUBSIDY_OR_BENEFIT",
    "LOAN_OR_ADVANCE",
    "ASSET_SALE",
    "EXPENSE",
    "UNKNOWN",
]

# keyword groups (lowercase). Includes some Telugu/common transliterated terms.
SUBSIDY_KW = ["subsidy", "pm-kisan", "pm kisan", "dbt", "government benefit", "govt benefit", "rythu bandhu", "scholarship", "benefit"]
LOAN_KW = ["loan disbursement", "loan credit", "advance", "sanction", "disbursal", "kcc", "credit facility"]
FAMILY_KW = ["family", "relative", "son", "daughter", "wife", "husband", "brother", "sister", "self transfer", "own account", "to self", "from self", "friend transfer"]
ASSET_KW = ["tractor sale", "asset sale", "sold tractor", "sold land", "sold vehicle", "equipment sale", "bike sale"]
EXPENSE_KW = ["fertilizer", "feed", "rent", "electricity", "fuel", "diesel", "seed", "wages", "salary paid", "purchase", "medicine", "vet", "repairs", "store", "shop payment", "bill", "emi", "interest paid"]
DAIRY_KW = ["milk", "dairy", "curd", "palu", "paalu", "milk payment", "milk collection"]
AGRI_KW = ["crop", "harvest", "paddy", "panta", "cotton", "chilli", "maize", "groundnut", "vegetable sale", "mandi", "commission agent"]
REVENUE_KW = ["sales", "receipt", "payment received", "income", "customer", "service", "transport", "fare"]


def classify_transaction(desc: str, amount: float, occupation: str = "", business_type: str = "", direction: str = "inflow") -> Dict:
    """Deterministic rule-based classification. Amount alone is never used to decide purpose."""
    text = (desc or "").strip().lower()
    occ = (occupation or "").lower()
    biz = (business_type or "").lower()

    # Unknown / unclear
    if not text or any(x in text for x in ["unclear", "unknown", "illegible", "???", "no description", "not clear"]):
        return {
            "category": "UNKNOWN",
            "confidence": "Low",
            "rationale": "Description is missing, unclear, or illegible. No purpose inferred. Marked UNKNOWN for officer review.",
        }

    # Expense signals (direction can help but we don't rely on amount)
    if any(k in text for k in EXPENSE_KW) or direction == "outflow" and any(k in text for k in ["paid", "purchase", "debit"]):
        # But make sure it's not a transfer label conflict
        if not any(k in text for k in FAMILY_KW + SUBSIDY_KW + LOAN_KW):
            return {
                "category": "EXPENSE",
                "confidence": "High" if any(k in text for k in EXPENSE_KW) else "Medium",
                "rationale": f"Description contains expense-related indicator(s) in '{desc}'. Classified as EXPENSE based on documented purpose, not amount.",
            }

    if any(k in text for k in SUBSIDY_KW):
        return {
            "category": "SUBSIDY_OR_BENEFIT",
            "confidence": "High",
            "rationale": f"Description references a government benefit/subsidy keyword in '{desc}'. Classified as SUBSIDY_OR_BENEFIT; recurring nature not assumed without evidence.",
        }

    if any(k in text for k in LOAN_KW):
        return {
            "category": "LOAN_OR_ADVANCE",
            "confidence": "High",
            "rationale": f"Description indicates loan/advance/disbursement in '{desc}'. Classified as LOAN_OR_ADVANCE, not recurring business income.",
        }

    if any(k in text for k in FAMILY_KW):
        return {
            "category": "FAMILY_OR_OWN_TRANSFER",
            "confidence": "High",
            "rationale": f"Description indicates family/own-account transfer in '{desc}'. Classified as FAMILY_OR_OWN_TRANSFER, not business income.",
        }

    if any(k in text for k in ASSET_KW):
        return {
            "category": "ASSET_SALE",
            "confidence": "High",
            "rationale": f"Description indicates asset sale in '{desc}'. Classified as ASSET_SALE (one-time/exceptional) unless documents show otherwise.",
        }

    dairy_match = any(k in text for k in DAIRY_KW)
    agri_match = any(k in text for k in AGRI_KW)
    revenue_match = any(k in text for k in REVENUE_KW)

    if dairy_match:
        # Context: dairy/farm business -> can be business revenue; otherwise livelihood receipt
        if "dairy" in biz or "dairy" in occ or "milk" in biz:
            return {
                "category": "BUSINESS_REVENUE",
                "confidence": "High",
                "rationale": f"Milk/dairy receipt '{desc}' matches borrower's dairy business context ({business_type or occupation}). Classified as BUSINESS_REVENUE based on documented business context.",
            }
        return {
            "category": "AGRICULTURE_OR_LIVELIHOOD_RECEIPT",
            "confidence": "Medium",
            "rationale": f"Milk/dairy receipt '{desc}' identified. Classified as AGRICULTURE_OR_LIVELIHOOD_RECEIPT; would be BUSINESS_REVENUE if dairy business context is documented.",
        }

    if agri_match:
        return {
            "category": "AGRICULTURE_OR_LIVELIHOOD_RECEIPT",
            "confidence": "High",
            "rationale": f"Agriculture/crop-related receipt '{desc}' identified. Classified as AGRICULTURE_OR_LIVELIHOOD_RECEIPT based on keywords; seasonality treated as observed pattern only.",
        }

    if revenue_match:
        if biz or occ:
            return {
                "category": "BUSINESS_REVENUE",
                "confidence": "Medium",
                "rationale": f"Receipt/income indicator in '{desc}' with documented business context ({business_type or occupation}). Classified as BUSINESS_REVENUE; supporting evidence recommended.",
            }
        return {
            "category": "AGRICULTURE_OR_LIVELIHOOD_RECEIPT",
            "confidence": "Low",
            "rationale": f"Receipt indicator in '{desc}' but business context is limited. Tentatively AGRICULTURE_OR_LIVELIHOOD_RECEIPT; needs review.",
        }

    # Default uncertain
    return {
        "category": "UNKNOWN",
        "confidence": "Low",
        "rationale": f"No clear documented purpose found for '{desc}'. Amount was not used to infer purpose. Marked UNKNOWN for officer review.",
    }
