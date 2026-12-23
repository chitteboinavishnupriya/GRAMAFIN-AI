from decimal import Decimal, ROUND_HALF_UP
from collections import defaultdict
from typing import List, Dict


def _d(x):
    try:
        return Decimal(str(x))
    except Exception:
        return Decimal("0")


def compute_cashflow(transactions: List[Dict], exclude_ids=None) -> Dict:
    exclude_ids = set(exclude_ids or [])
    txns = [t for t in transactions if t["transaction_id"] not in exclude_ids]

    monthly = defaultdict(lambda: {"inflow": Decimal("0"), "outflow": Decimal("0"), "unknown": Decimal("0"), "count": 0})
    category_totals = defaultdict(lambda: {"inflow": Decimal("0"), "outflow": Decimal("0"), "count": 0})
    total_inflow = Decimal("0")
    total_outflow = Decimal("0")
    total_unknown = Decimal("0")
    confirmed_count = 0

    for t in txns:
        amt = _d(t.get("amount", 0))
        cat = t.get("category") or t.get("transaction_category") or "UNKNOWN"
        date = t.get("transaction_date") or ""
        month = date[:7] if len(date) >= 7 else "Unknown"
        is_expense = cat == "EXPENSE"
        is_unknown = cat == "UNKNOWN"

        monthly[month]["count"] += 1
        category_totals[cat]["count"] += 1

        if is_unknown:
            total_unknown += amt
            monthly[month]["unknown"] += amt
            # unknowns are tracked separately; do not add to confirmed inflow/outflow
        elif is_expense:
            total_outflow += amt
            monthly[month]["outflow"] += amt
            category_totals[cat]["outflow"] += amt
            confirmed_count += 1
        else:
            total_inflow += amt
            monthly[month]["inflow"] += amt
            category_totals[cat]["inflow"] += amt
            confirmed_count += 1

    # reconciliation: sum of all amounts should equal inflow+outflow+unknown
    all_sum = sum((_d(t.get("amount", 0)) for t in txns), Decimal("0"))
    accounted = total_inflow + total_outflow + total_unknown
    reconciliation_diff = all_sum - accounted

    # format
    def money(x):
        return float(x.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    monthly_rows = []
    for m in sorted(monthly.keys()):
        v = monthly[m]
        monthly_rows.append({
            "period": m,
            "inflow": money(v["inflow"]),
            "outflow": money(v["outflow"]),
            "unknown": money(v["unknown"]),
            "net_observed": money(v["inflow"] - v["outflow"]),
            "count": v["count"],
        })

    cat_rows = []
    for c, v in category_totals.items():
        cat_rows.append({
            "category": c,
            "inflow": money(v["inflow"]),
            "outflow": money(v["outflow"]),
            "count": v["count"],
        })
    # sort by total desc
    cat_rows.sort(key=lambda x: (x["inflow"] + x["outflow"]), reverse=True)

    return {
        "monthly": monthly_rows,
        "category_totals": cat_rows,
        "totals": {
            "total_inflow": money(total_inflow),
            "total_outflow": money(total_outflow),
            "total_unknown_amounts": money(total_unknown),
            "net_observed_cash_movement": money(total_inflow - total_outflow),
            "transaction_count": len(txns),
            "confirmed_transaction_count": confirmed_count,
            "unknown_transaction_count": len(txns) - confirmed_count,
            "all_amount_sum": money(all_sum),
            "reconciliation_difference": money(reconciliation_diff),
        },
    }
