from typing import List, Dict
from decimal import Decimal
from datetime import datetime


def _fmt_amount(v) -> str:
    try:
        return f"INR {float(v):,.2f}"
    except Exception:
        return "INR 0.00"


def _date(d: str) -> str:
    return d or "unknown date"


def build_story(borrower: Dict, transactions: List[Dict], relationships: List[Dict], cashflow: Dict) -> Dict:
    txns = transactions
    cats = {}
    for t in txns:
        c = t.get("transaction_category", "UNKNOWN")
        cats[c] = cats.get(c, 0) + 1

    # observed patterns
    recurring = []
    desc_counts = {}
    for t in txns:
        d = (t.get("description") or "").strip().lower()
        if d and d not in ["unclear", "unknown", "illegible", "???", "no description", "not clear"]:
            desc_counts[d] = desc_counts.get(d, 0) + 1
    for d, c in desc_counts.items():
        if c >= 2:
            recurring.append({"description": d, "count": c})

    monthly = cashflow.get("monthly", [])
    inflows = [m["inflow"] for m in monthly if m["period"] != "Unknown"]
    median = sorted(inflows)[len(inflows)//2] if inflows else 0
    spikes = [m for m in monthly if m["inflow"] > median * 2 and m["inflow"] > 0] if median > 0 else []

    unknowns = [t for t in txns if t.get("transaction_category") == "UNKNOWN"]
    duplicates = [r for r in relationships if r.get("relationship_type") == "POSSIBLE_DUPLICATE" and r.get("verification_status") != "Rejected"]
    unresolved = [r for r in relationships if r.get("verification_status") == "Needs Review"]

    # missing months
    months_present = sorted([m["period"] for m in monthly if m["period"] != "Unknown"])
    missing_months = []
    if len(months_present) >= 2:
        try:
            parsed = [datetime.strptime(m + "-01", "%Y-%m-%d") for m in months_present]
            cur = parsed[0]
            end = parsed[-1]
            present_set = set(months_present)
            while cur <= end:
                key = cur.strftime("%Y-%m")
                if key not in present_set:
                    missing_months.append(key)
                y = cur.year + (cur.month // 12)
                mo = (cur.month % 12) + 1
                cur = cur.replace(year=y, month=mo)
        except Exception:
            pass

    # large unexplained receipts
    threshold = (median * 2) if median > 0 else 50000
    large_unexplained = []
    for t in txns:
        if t.get("transaction_category") in ["UNKNOWN"] and float(t.get("amount", 0)) >= threshold:
            large_unexplained.append(t)
        if t.get("transaction_category") not in ["EXPENSE", "UNKNOWN"] and float(t.get("amount", 0)) >= max(threshold, 30000) and t.get("confidence") == "Low":
            large_unexplained.append(t)

    # ---------- build categorized questions ----------
    questions = []
    qid = 1

    def add_question(transaction_id, category, question, reason, source_document, missing):
        nonlocal qid
        questions.append({
            "query_id": f"Q-{category[:3].upper()}-{qid}",
            "transaction_id": transaction_id,
            "query_category": category,
            "question": question,
            "reason": reason,
            "source_document": source_document,
            "missing_or_conflicting": missing,
        })
        qid += 1

    # Category 1: Unknown Inflows
    for t in unknowns:
        amt = _fmt_amount(t.get("amount", 0))
        desc = t.get("description") or "(no description)"
        ref = t.get("transaction_reference") or "N/A"
        add_question(
            t["transaction_id"], "UNKNOWN_INFLOW",
            f"Could you clarify the source and purpose of the credit of {amt} received on {_date(t.get('transaction_date'))} (Ref: {ref})? The description reads: '{desc}'.",
            "Transaction purpose and sender identity are not established from available evidence.",
            t.get("document_id", ""),
            "Missing sender identity and transaction purpose.",
        )

    # Category 2: Cash Deposits (cash-related narration)
    cash_deposits = [t for t in txns if any(k in (t.get("description") or "").lower() for k in ["cash dep", "cash deposit", "cash deposited", "cash"]) and t.get("transaction_category") != "EXPENSE"]
    seen_cash = set()
    for t in cash_deposits:
        if t["transaction_id"] in seen_cash:
            continue
        seen_cash.add(t["transaction_id"])
        amt = _fmt_amount(t.get("amount", 0))
        desc = t.get("description") or "(no description)"
        add_question(
            t["transaction_id"], "CASH_DEPOSIT",
            f"Could you provide details regarding the source of funds deposited in cash on {_date(t.get('transaction_date'))} amounting to {amt}? Narration: '{desc}'.",
            "Supporting information about the source of cash is unavailable.",
            t.get("document_id", ""),
            "Source of cash funds not documented.",
        )

    # Category 3: Account Transfers (family/own transfers, loans)
    transfers = [t for t in txns if t.get("transaction_category") in ["FAMILY_OR_OWN_TRANSFER", "LOAN_OR_ADVANCE"]]
    seen_transfer = set()
    for t in transfers:
        if t["transaction_id"] in seen_transfer:
            continue
        seen_transfer.add(t["transaction_id"])
        amt = _fmt_amount(t.get("amount", 0))
        desc = t.get("description") or "(no description)"
        ref = t.get("transaction_reference") or "N/A"
        add_question(
            t["transaction_id"], "ACCOUNT_TRANSFER",
            f"Could you explain the purpose and relationship between the accounts involved in this transfer of {amt} on {_date(t.get('transaction_date'))} (Ref: {ref})? Description: '{desc}'.",
            "The relationship between the accounts involved is unclear.",
            t.get("document_id", ""),
            "Account relationship and transfer purpose not established.",
        )

    # Category 4: Business Continuity (missing months / business activity gaps)
    for m in missing_months[:2]:
        add_question(
            "", "BUSINESS_CONTINUITY",
            f"Could you provide supporting records demonstrating the continuation of business operations during {m}? No financial records were found for this month.",
            "Available records do not sufficiently establish business activity during the period.",
            "",
            f"Missing records for {m}.",
        )

    # Category 5: Missing Records (large unexplained needing docs, unknowns without docs)
    for t in large_unexplained:
        if t.get("transaction_category") == "UNKNOWN":
            continue  # already covered in Category 1
        amt = _fmt_amount(t.get("amount", 0))
        desc = t.get("description") or "(no description)"
        add_question(
            t["transaction_id"], "MISSING_RECORDS",
            f"Could you provide the supporting invoice or documentation relating to this transaction of {amt} on {_date(t.get('transaction_date'))}? Description: '{desc}'.",
            "Supporting documentation is not available in the uploaded records.",
            t.get("document_id", ""),
            "Missing invoice or supporting document reference.",
        )

    # If no evidence-based questions at all, add an honest insufficient-evidence placeholder (never fabricate)
    if not questions:
        add_question(
            "", "OTHER",
            "Insufficient source information – manual verification required. No transaction records with clarifiable evidence gaps were found for this borrower.",
            "No evidence-backed gaps detected in current records.",
            "",
            "No source transaction available.",
        )

    # de-dup questions by transaction+text
    seenq = set()
    uniq = []
    for q in questions:
        k = (q["transaction_id"], q["question"])
        if k in seenq:
            continue
        seenq.add(k)
        uniq.append(q)

    summary_lines = []
    name = borrower.get("borrower_name", "The borrower")
    occ = borrower.get("occupation", "borrower")
    biz = borrower.get("business_type", "business")
    summary_lines.append(f"{name} ({occ}, {biz}) has {len(txns)} recorded transaction(s) in the selected review period.")
    summary_lines.append(f"Observed totals: inflow {_fmt_amount(cashflow['totals']['total_inflow'])}, outflow {_fmt_amount(cashflow['totals']['total_outflow'])}, unknown amounts {_fmt_amount(cashflow['totals']['total_unknown_amounts'])} (kept separate).")
    if recurring:
        summary_lines.append("Recurring observed receipts/descriptions: " + ", ".join([f"{r['description']} ({r['count']} times)" for r in recurring[:4]]) + ".")
    if spikes:
        summary_lines.append("Seasonal/high-activity spikes observed in: " + ", ".join([f"{s['period']} ({_fmt_amount(s['inflow'])})" for s in spikes]) + ". These are observed patterns, not guaranteed future income.")
    if duplicates:
        summary_lines.append(f"{len(duplicates)} possible duplicate relationship(s) detected; originals preserved pending officer review.")
    if unknowns:
        summary_lines.append(f"{len(unknowns)} transaction(s) remain UNKNOWN due to missing/unclear purpose evidence.")
    if missing_months:
        summary_lines.append("Missing month(s) with no records: " + ", ".join(missing_months) + ". No values were estimated.")
    summary_lines.append("This is an evidence-linked decision-support summary, not a lending decision.")

    return {
        "summary": "\n".join(summary_lines),
        "recurring_patterns": recurring,
        "seasonal_spikes": spikes,
        "missing_months": missing_months,
        "unknown_count": len(unknowns),
        "duplicate_count": len(duplicates),
        "questions": uniq,
    }
