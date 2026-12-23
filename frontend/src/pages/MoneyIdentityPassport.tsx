import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getTransactions, updateTransaction, getErrorMessage } from '../api';
import { PageHeader, StatusBadge, CategoryBadge, money, Empty } from '../components/ui';
import { Search, Filter, Save, X } from 'lucide-react';

const CATEGORIES = ["BUSINESS_REVENUE","AGRICULTURE_OR_LIVELIHOOD_RECEIPT","FAMILY_OR_OWN_TRANSFER","SUBSIDY_OR_BENEFIT","LOAN_OR_ADVANCE","ASSET_SALE","EXPENSE","UNKNOWN"];

export default function MoneyIdentityPassport() {
  const { selectedBorrowerId } = useAuth();
  const [txns, setTxns] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [status, setStatus] = useState('All');
  const [selected, setSelected] = useState<any>(null);
  const [edit, setEdit] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => getTransactions(selectedBorrowerId).then(setTxns).catch(e => setErr(getErrorMessage(e)));
  useEffect(() => { load(); setSelected(null); }, [selectedBorrowerId]);

  const filtered = txns.filter(t => {
    const hay = [t.transaction_id, t.description, t.transaction_reference, t.document_id, t.transaction_category].join(' ').toLowerCase();
    if (q && !hay.includes(q.toLowerCase())) return false;
    if (cat !== 'All' && t.transaction_category !== cat) return false;
    if (status !== 'All' && t.review_status !== status) return false;
    return true;
  });

  const save = async () => {
    if (!edit) return;
    setErr(''); setMsg('');
    try {
      await updateTransaction(edit.transaction_id, { transaction_category: edit.transaction_category, review_status: edit.review_status, classification_rationale: edit.classification_rationale });
      setMsg(`Updated ${edit.transaction_id}. Audit logged.`);
      setSelected(null); setEdit(null); load();
    } catch (e: any) { setErr(getErrorMessage(e)); }
  };

  return (
    <div>
      <PageHeader title="Money Identity Passport" subtitle={`Transaction-level identity, evidence, classification rationale, and review status for ${selectedBorrowerId}.`} />
      {msg && <div style={{ marginBottom: 12, padding: 10, borderRadius: 10, background: '#F2F5F2', border: '1px solid #D2DDD3', color: '#5F7A64', fontSize: 12 }}>{msg}</div>}
      {err && <div style={{ marginBottom: 12, color: '#A65F5F', fontSize: 13 }}>{err}</div>}

      <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <Search size={15} color="#6B716D" style={{ position: 'absolute', left: 12, top: 12 }} />
          <input className="input" style={{ paddingLeft: 34 }} placeholder="Search ID, description, reference..." value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Filter size={14} color="#6B716D" />
          <select className="input" style={{ width: 240 }} value={cat} onChange={e => setCat(e.target.value)}>
            <option value="All">All Categories</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <select className="input" style={{ width: 180 }} value={status} onChange={e => setStatus(e.target.value)}>
          <option value="All">All Statuses</option>
          {['Supported','Needs Review','Unresolved'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <div style={{ color: '#6B716D', fontSize: 12 }}>{filtered.length} / {txns.length} transactions</div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Txn ID</th><th>Date</th><th>Amount</th><th>Description</th><th>Category</th><th>Confidence</th><th>Status</th><th>Source</th><th></th></tr></thead>
            <tbody>
              {filtered.map(t => (
                <tr key={t.transaction_id} style={{ cursor: 'pointer' }} onClick={() => { setSelected(t); setEdit({...t}); }}>
                  <td style={{ color: '#829783', fontWeight: 600, whiteSpace: 'nowrap' }}>{t.transaction_id}</td>
                  <td style={{ whiteSpace: 'nowrap', color: '#5F6763' }}>{t.transaction_date || '—'}</td>
                  <td style={{ fontWeight: 700, color: t.transaction_category === 'EXPENSE' ? '#C97C7C' : t.transaction_category === 'UNKNOWN' ? '#C9A46A' : '#6F8F72', whiteSpace: 'nowrap' }}>{money(t.amount)}</td>
                  <td style={{ color: '#3E4541', minWidth: 220 }}>
                    <div>{t.description}</div>
                    {t.transaction_reference && <div style={{ fontSize: 11, color: '#6B716D', marginTop: 3 }}>Ref: {t.transaction_reference}</div>}
                    {t.is_duplicate_candidate && <div style={{ fontSize: 11, color: '#C9A46A', marginTop: 3 }}>⚠ Possible duplicate candidate</div>}
                  </td>
                  <td><CategoryBadge category={t.transaction_category} /></td>
                  <td><span style={{ color: t.confidence === 'High' ? '#6F8F72' : t.confidence === 'Medium' ? '#C9A46A' : '#C97C7C', fontSize: 12, fontWeight: 600 }}>{t.confidence}</span></td>
                  <td><StatusBadge status={t.review_status} /></td>
                  <td style={{ color: '#6B716D', fontSize: 12 }}>{t.document_id}</td>
                  <td><button className="btn-secondary" style={{ padding: '5px 10px', fontSize: 11 }} onClick={(e) => { e.stopPropagation(); setSelected(t); setEdit({...t}); }}>View</button></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={9}><Empty text="No transactions match the current filters." /></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {selected && edit && (
        <div className="modal-overlay" onClick={() => { setSelected(null); setEdit(null); }}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 860 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <div style={{ color: '#829783', fontSize: 13, fontWeight: 700 }}>{selected.transaction_id}</div>
                <h2 style={{ margin: '4px 0 0', fontSize: 22, fontWeight: 800 }}>{money(selected.amount)}</h2>
                <div style={{ color: '#6B716D', fontSize: 13, marginTop: 4 }}>{selected.transaction_date} • {selected.document_id}</div>
              </div>
              <button onClick={() => { setSelected(null); setEdit(null); }} style={{ background: 'none', border: 'none', color: '#6B716D', cursor: 'pointer' }}><X size={20}/></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 20 }}>
              <div style={{ gridColumn: 'span 2', padding: 14, background: '#F3F3F0', borderRadius: 12, border: '1px solid #E8E8E4' }}>
                <div className="label">Description / Source Snippet</div>
                <div style={{ color: '#3E4541', fontSize: 14 }}>{selected.description}</div>
                <div style={{ color: '#6B716D', fontSize: 12, marginTop: 8 }}>Source: {selected.source_snippet || selected.document_id}</div>
                {selected.transaction_reference && <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4 }}>Reference: {selected.transaction_reference}</div>}
              </div>

              <div>
                <label className="label">Category (officer can correct)</label>
                <select className="input" value={edit.transaction_category} onChange={e => setEdit({ ...edit, transaction_category: e.target.value })}>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Review Status</label>
                <select className="input" value={edit.review_status} onChange={e => setEdit({ ...edit, review_status: e.target.value })}>
                  {['Supported','Needs Review','Unresolved'].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <label className="label">Classification Rationale (evidence-based)</label>
                <textarea className="input" rows={4} value={edit.classification_rationale} onChange={e => setEdit({ ...edit, classification_rationale: e.target.value })} />
              </div>
            </div>

            <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: '#FAF6EF', border: '1px solid #EADFCA', color: '#8A6A3D', fontSize: 12, lineHeight: 1.7 }}>
              <strong>Guardrail:</strong> Amount alone must not determine purpose. Unknown/uncertain items remain visible and are never silently removed.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button className="btn-secondary" onClick={() => { setSelected(null); setEdit(null); }}>Cancel</button>
              <button className="btn-primary" onClick={save}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><Save size={15}/>Save Correction (Audit Logged)</span></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

