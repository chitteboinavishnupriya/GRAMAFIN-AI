import csv
import io
import os
import re
from typing import List, Dict
from datetime import datetime

try:
    from pypdf import PdfReader
except Exception:
    PdfReader = None


def _norm_date(s: str) -> str:
    s = (s or "").strip()
    if not s:
        return ""
    # try common formats
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y", "%d.%m.%Y", "%Y/%m/%d", "%d %b %Y", "%d %B %Y"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except Exception:
            pass
    # try to pick yyyy-mm-dd inside
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return m.group(0)
    m = re.search(r"(\d{2})[/-](\d{2})[/-](\d{4})", s)
    if m:
        d, mo, y = m.groups()
        return f"{y}-{mo}-{d}"
    return s  # leave as-is for review


def _norm_amount(s: str) -> float:
    if s is None:
        return 0.0
    if isinstance(s, (int, float)):
        return float(s)
    s = str(s).strip()
    s = s.replace(",", "")
    s = s.replace("₹", "").replace("INR", "").replace("Rs.", "").replace("Rs", "")
    s = s.strip()
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    if m:
        try:
            return float(m.group(0))
        except Exception:
            return 0.0
    return 0.0


def extract_from_csv(file_path: str) -> List[Dict]:
    rows = []
    with open(file_path, "r", encoding="utf-8-sig", errors="ignore") as f:
        content = f.read()
    # try detect delimiter
    dialect = None
    try:
        dialect = csv.Sniffer().sniff(content[:2000], delimiters=",\t;|")
    except Exception:
        pass
    reader = csv.DictReader(io.StringIO(content), dialect=dialect) if dialect else csv.DictReader(io.StringIO(content))
    for i, row in enumerate(reader):
        # normalize keys
        norm = { (k or "").strip().lower().replace(" ", "_"): (v or "").strip() for k, v in row.items() }
        date = norm.get("date") or norm.get("transaction_date") or norm.get("txn_date") or norm.get("value_date") or ""
        amount_raw = norm.get("amount") or norm.get("txn_amount") or norm.get("credit") or norm.get("debit") or norm.get("inflow") or norm.get("outflow") or "0"
        desc = norm.get("description") or norm.get("narration") or norm.get("details") or norm.get("remarks") or norm.get("particulars") or ""
        ref = norm.get("reference") or norm.get("transaction_reference") or norm.get("ref") or norm.get("utr") or norm.get("upi_ref") or ""
        direction = ""
        if norm.get("debit") and _norm_amount(norm.get("debit")) > 0 and not norm.get("credit"):
            direction = "outflow"
        elif norm.get("credit") and _norm_amount(norm.get("credit")) > 0:
            direction = "inflow"
        # if both credit/debit columns exist
        if norm.get("credit") and norm.get("debit"):
            c = _norm_amount(norm.get("credit"))
            d = _norm_amount(norm.get("debit"))
            if c > 0:
                amount_raw = str(c); direction = "inflow"
            elif d > 0:
                amount_raw = str(d); direction = "outflow"
        rows.append({
            "transaction_date": _norm_date(date),
            "amount": _norm_amount(amount_raw),
            "description": desc,
            "transaction_reference": ref,
            "direction": direction,
            "source_snippet": f"CSV row {i+2}: date={date}, amount={amount_raw}, desc={desc}",
        })
    return rows


def extract_from_txt(file_path: str) -> List[Dict]:
    rows = []
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        lines = [l.strip() for l in f.readlines() if l.strip()]
    # expect lines like: YYYY-MM-DD | amount | description | reference
    for i, line in enumerate(lines):
        # skip headers
        if i == 0 and ("date" in line.lower() and "amount" in line.lower()):
            continue
        parts = [p.strip() for p in re.split(r"\||\t|,", line)]
        if len(parts) >= 3:
            date = parts[0]
            amount = parts[1]
            desc = parts[2]
            ref = parts[3] if len(parts) > 3 else ""
            rows.append({
                "transaction_date": _norm_date(date),
                "amount": _norm_amount(amount),
                "description": desc,
                "transaction_reference": ref,
                "direction": "outflow" if any(k in desc.lower() for k in ["paid", "purchase", "expense", "debit"]) else "inflow",
                "source_snippet": f"TXT line {i+1}: {line}",
            })
        else:
            # try to parse freeform
            m = re.search(r"(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})", line)
            am = re.search(r"(?:INR|Rs\.?|₹)?\s*([0-9,]+(?:\.\d{1,2})?)", line)
            if m and am:
                rows.append({
                    "transaction_date": _norm_date(m.group(1)),
                    "amount": _norm_amount(am.group(1)),
                    "description": line,
                    "transaction_reference": "",
                    "direction": "inflow",
                    "source_snippet": f"TXT line {i+1}: {line}",
                })
    return rows


def extract_from_pdf(file_path: str) -> Dict:
    text = ""
    if PdfReader is None:
        return {"text": "", "rows": [], "note": "PDF parser not available. Manual review required."}
    try:
        reader = PdfReader(file_path)
        for page in reader.pages[:10]:
            text += (page.extract_text() or "") + "\n"
    except Exception as e:
        return {"text": "", "rows": [], "note": f"PDF extraction error: {e}. Manual review required."}
    # try line-based extraction
    rows = []
    for line in text.splitlines():
        line = line.strip()
        m = re.search(r"(\d{2}[/-]\d{2}[/-]\d{4}|\d{4}-\d{2}-\d{2})", line)
        amts = re.findall(r"([0-9]{1,3}(?:,[0-9]{3})*(?:\.\d{1,2})|[0-9]+(?:\.\d{1,2}))", line)
        if m and amts:
            # take last amount-like as amount (heuristic)
            amount = _norm_amount(amts[-1])
            if amount > 0:
                desc = line
                rows.append({
                    "transaction_date": _norm_date(m.group(1)),
                    "amount": amount,
                    "description": desc[:200],
                    "transaction_reference": "",
                    "direction": "inflow",
                    "source_snippet": f"PDF: {line[:200]}",
                })
    note = "PDF text extracted. Please verify extracted rows." if text.strip() else "No selectable text found in PDF. Scanned/handwritten PDF needs manual review."
    return {"text": text[:10000], "rows": rows, "note": note}


def extract_document(file_path: str, filename: str) -> Dict:
    ext = os.path.splitext(filename.lower())[1]
    if ext == ".csv":
        rows = extract_from_csv(file_path)
        return {"text": f"CSV parsed: {len(rows)} row(s).", "rows": rows, "note": "Structured CSV extraction completed.", "language": "English"}
    if ext == ".txt":
        rows = extract_from_txt(file_path)
        return {"text": f"TXT parsed: {len(rows)} row(s).", "rows": rows, "note": "Text extraction completed.", "language": "English"}
    if ext == ".pdf":
        res = extract_from_pdf(file_path)
        res["language"] = "English"
        return res
    if ext in [".jpg", ".jpeg", ".png"]:
        # No OCR engine bundled; mark for manual review but keep file.
        # Provide a safe placeholder.
        return {
            "text": "[Image uploaded. OCR engine not bundled in this prototype build. Use manual entry/review or upload CSV/TXT for auto-extraction. Original image preserved as evidence.]",
            "rows": [],
            "note": "Image stored. Automatic OCR not available in this offline prototype; manual review required. (For demo, seeded cases include pre-extracted image-sourced transactions.)",
            "language": "Unknown"
        }
    return {"text": "", "rows": [], "note": "Unsupported format.", "language": "Unknown"}
