from typing import List, Dict
from decimal import Decimal


def detect_relationships(transactions: List[Dict]) -> List[Dict]:
    """Detect possible duplicates/transfers. Returns relationship dicts. Never auto-removes."""
    rels = []
    seen = set()
    n = len(transactions)
    for i in range(n):
        for j in range(i + 1, n):
            a = transactions[i]
            b = transactions[j]
            if a["transaction_id"] == b["transaction_id"]:
                continue
            key = tuple(sorted([a["transaction_id"], b["transaction_id"]]))
            if key in seen:
                continue

            amt_a = Decimal(str(a.get("amount", 0)))
            amt_b = Decimal(str(b.get("amount", 0)))
            same_amount = amt_a == amt_b
            same_date = (a.get("transaction_date") or "") == (b.get("transaction_date") or "") and a.get("transaction_date")
            ref_a = (a.get("transaction_reference") or "").strip().lower()
            ref_b = (b.get("transaction_reference") or "").strip().lower()
            same_ref = bool(ref_a) and ref_a == ref_b
            desc_a = (a.get("description") or "").lower()
            desc_b = (b.get("description") or "").lower()
            similar_desc = desc_a and desc_b and (desc_a == desc_b or any(w in desc_b for w in desc_a.split()[:3] if len(w) > 3))
            diff_doc = a.get("document_id") != b.get("document_id")

            # Own-account/self transfer
            transfer_kw = ["self transfer", "own account", "to self", "from self", "internal transfer"]
            if any(k in desc_a for k in transfer_kw) or any(k in desc_b for k in transfer_kw):
                if same_amount:
                    seen.add(key)
                    rels.append({
                        "source_transaction_id": a["transaction_id"],
                        "related_transaction_id": b["transaction_id"],
                        "relationship_type": "OWN_ACCOUNT_TRANSFER",
                        "matching_rationale": f"Same amount ({amt_a}) and transfer/self keyword detected. Possible own-account transfer; requires officer confirmation.",
                        "confidence": "Medium",
                        "verification_status": "Needs Review",
                    })
                    continue

            # Exact duplicate candidate
            if same_amount and same_date and (same_ref or (similar_desc and diff_doc)):
                seen.add(key)
                rels.append({
                    "source_transaction_id": a["transaction_id"],
                    "related_transaction_id": b["transaction_id"],
                    "relationship_type": "POSSIBLE_DUPLICATE",
                    "matching_rationale": f"Exact/strong match: same amount ({amt_a}), same date ({a.get('transaction_date')}), {'same reference ' + ref_a if same_ref else 'similar description across different documents'}. Possible duplicate - not auto-removed.",
                    "confidence": "High" if same_ref else "Medium",
                    "verification_status": "Needs Review",
                })
                continue

            # Probable duplicate
            if same_amount and same_date and diff_doc:
                seen.add(key)
                rels.append({
                    "source_transaction_id": a["transaction_id"],
                    "related_transaction_id": b["transaction_id"],
                    "relationship_type": "POSSIBLE_DUPLICATE",
                    "matching_rationale": f"Probable match: same amount ({amt_a}) and same date ({a.get('transaction_date')}) in different documents. Needs officer review; not auto-removed.",
                    "confidence": "Medium",
                    "verification_status": "Needs Review",
                })
                continue

            # Split instalment heuristic
            if same_date and similar_desc and not same_amount and diff_doc:
                # could be split; flag lightly
                seen.add(key)
                rels.append({
                    "source_transaction_id": a["transaction_id"],
                    "related_transaction_id": b["transaction_id"],
                    "relationship_type": "SPLIT_INSTALMENT",
                    "matching_rationale": f"Same date ({a.get('transaction_date')}) and similar description but different amounts ({amt_a} vs {amt_b}) across documents. Possible split instalment; needs review.",
                    "confidence": "Low",
                    "verification_status": "Needs Review",
                })
                continue

            # Supporting evidence (same ref/desc different doc, amount maybe same)
            if same_ref and diff_doc:
                seen.add(key)
                rels.append({
                    "source_transaction_id": a["transaction_id"],
                    "related_transaction_id": b["transaction_id"],
                    "relationship_type": "SUPPORTING_EVIDENCE",
                    "matching_rationale": f"Same reference ({ref_a}) appears across different documents. Supporting cross-document evidence.",
                    "confidence": "High",
                    "verification_status": "Needs Review",
                })

    return rels
