# GramaFin-AI (JAI-2026-01)

**Evidence-First Rural Borrower Financial Intelligence & Evidence Review Assistant**

> Every Rupee Has a Story. Every Story Needs Evidence.

GramaFin-AI is a GenAI-powered full-stack prototype that helps bank officers review scattered rural financial evidence (bank statements, UPI summaries, cashbooks, handwritten notes, invoices) and reconstruct an explainable, traceable financial story. It is a **decision-support system only** — it does **not** provide credit scores, loan amounts, default prediction, or approval/rejection decisions.

## What this prototype includes

- Premium dark fintech UI (React + Vite + Tailwind + Recharts + React Flow + Framer Motion)
- FastAPI backend with SQLite persistence
- Role-based demo login (Officer / Administrator)
- Borrower case management
- Multi-format document upload (PDF/JPG/PNG/CSV/TXT)
- Document extraction pipeline (CSV/TXT/PDF text parsing; image/manual-review flow)
- Money Identity Passport (transaction-level identity, rationale, confidence, review status)
- Deterministic cash-flow reconstruction (Python Decimal)
- Duplicate/relationship detection (possible duplicates, own-account transfers, split instalments)
- Financial DNA graph (transaction/document relationship visualization)
- Seasonal Reality Simulator (observed patterns/spikes, missing months)
- Evidence Conflict Radar (gaps/conflicts + officer confirmation)
- What-If Scenario Laboratory (hypothetical exclude/include comparison, no original-data mutation)
- AI Officer Interview Assistant (evidence-gap questions with txn/source references)
- Telugu Voice-to-Evidence (browser speech capture/manual entry saved as unverified applicant declaration)
- Versioned Knowledge Base (rule IDs + versions, active/superseded)
- Audit Centre + PDF report export
- Guardrail endpoint/UI blocking credit-decision requests

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Flow (`@xyflow/react`), Recharts, Framer Motion, Axios
- **Backend:** Python, FastAPI, SQLAlchemy, SQLite, Pydantic, ReportLab, pypdf
- **AI/Logic:** Deterministic rule-based classification + reconciliation + cashflow engine (explainable, auditable). RAG-style versioned knowledge citations.

## Project structure

```text
GramaFin-AI/
  backend/
    main.py              # FastAPI app + PDF report endpoint
    app/
      database.py        # SQLite/SQLAlchemy setup
      models.py          # DB models
      schemas.py         # Pydantic schemas
      seed.py            # Synthetic demo data (includes dairy/farming scenario)
      routers/api.py     # REST API routes
      services/
        extraction.py    # CSV/TXT/PDF extraction
        classification.py# Evidence-based transaction classification
        reconciliation.py# Duplicate/transfer detection
        cashflow.py      # Deterministic cash-flow summaries
        story.py         # Financial story + evidence-gap questions
    uploads/             # Uploaded evidence files
  frontend/
    src/
      pages/             # All app pages
      components/        # Layout + UI components
      api.ts             # API client
  README.md
```

## Setup & run (Windows)

### 1) Backend

```powershell
cd backend
python -m pip install fastapi uvicorn sqlalchemy python-multipart pydantic pypdf reportlab httpx
python -m uvicorn main:app --reload --port 8000
```

Backend runs at: `http://localhost:8000` (API: `http://localhost:8000/api`)

### 2) Frontend

Open a new terminal:

```powershell
cd frontend
npm install
npm run dev
```

Frontend runs at: `http://localhost:5173`

> The Vite dev server proxies `/api` to `http://localhost:8000`.

## Demo credentials

- **Officer:** `officer1` / `demo123`
- **Admin:** `admin` / `admin123`

## Seeded demo case (PRD scenario)

**BOR-1001 — Ravi Kumar (Fictional, Dairy & Farming)**
- Recurring milk payments (dairy receipts)
- Harvest-season paddy crop sale spike
- PM-KISAN DBT subsidy (separated from business income)
- Family transfer from son (non-business)
- Tractor sale (asset sale / exceptional)
- Possible duplicate milk payment across bank/UPI/cashbook
- Unclear handwritten entry marked `UNKNOWN` (kept separate)

## Key safety / guardrails

- No credit score / no loan amount / no default prediction / no approval or rejection.
- Amount alone does not determine transaction purpose.
- Unknown amounts are kept separate from confirmed totals.
- Possible duplicates are **never auto-removed**.
- Scenario comparisons are hypothetical and do not mutate original records.
- Uploaded document content is treated as untrusted data.
- Audit log records actions and corrections (no hidden chain-of-thought).

## API highlights

- `POST /api/auth/login`
- `GET /api/dashboard/stats`
- `CRUD /api/borrowers`
- `POST /api/documents/upload` / `GET /api/documents/{borrower_id}`
- `GET/PATCH /api/transactions/{borrower_id}`
- `GET/PATCH /api/relationships/{borrower_id}`
- `GET /api/analysis/{borrower_id}` (cashflow + story + gaps)
- `GET/POST/PATCH /api/queries/{borrower_id}`
- `GET/POST /api/scenarios`
- `GET /api/knowledge`
- `GET /api/audit`
- `POST /api/guardrail/check`
- `GET /api/report/{borrower_id}/pdf`

## Notes

- This is a hackathon prototype using fictional/synthetic data only.
- For image OCR in a production build, integrate PaddleOCR/Tesseract and a Telugu OCR model; this prototype preserves image evidence and supports manual review + structured extraction for CSV/TXT/PDF text.
