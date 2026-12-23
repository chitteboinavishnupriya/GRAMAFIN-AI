import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getBorrowers, createBorrower, updateBorrower, getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, StatusBadge, Empty } from '../components/ui';
import { Plus, Search, User } from 'lucide-react';

const emptyForm = { borrower_id: '', borrower_name: '', occupation: '', business_type: '', review_period_start: '2025-06-01', review_period_end: '2025-11-30', case_status: 'Open', notes: '' };

export default function Borrowers() {
  const { setSelectedBorrowerId } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [show, setShow] = useState(false);
  const [form, setForm] = useState<any>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const load = () => getBorrowers().then(setRows).catch(e => setErr(getErrorMessage(e)));
  useEffect(() => { load(); }, []);

  const filtered = rows.filter(r => [r.borrower_id, r.borrower_name, r.occupation, r.business_type].join(' ').toLowerCase().includes(q.toLowerCase()));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setErr('');
    try {
      if (editing) await updateBorrower(editing, form);
      else await createBorrower(form);
      setShow(false); setForm(emptyForm); setEditing(null); load();
    } catch (e: any) { setErr(getErrorMessage(e)); } finally { setLoading(false); }
  };

  const openEdit = (b: any) => { setForm({ ...b }); setEditing(b.borrower_id); setShow(true); };

  return (
    <div>
      <PageHeader title="Borrower Management" subtitle="Create and manage fictional borrower cases for evidence review." right={<button className="btn-primary" onClick={() => { setForm({ ...emptyForm, borrower_id: `BOR-${1000 + rows.length + 1}` }); setEditing(null); setShow(true); }}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><Plus size={16}/>New Borrower Case</span></button>} />
      {err && <div style={{ marginBottom: 12, color: '#A65F5F' }}>{err}</div>}

      <div className="card" style={{ padding: 16, marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={16} color="#6B716D" style={{ position: 'absolute', left: 12, top: 12 }} />
          <input className="input" style={{ paddingLeft: 36 }} placeholder="Search by borrower ID, name, occupation..." value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div style={{ color: '#6B716D', fontSize: 13 }}>{filtered.length} case(s)</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 16 }}>
        {filtered.map(b => (
          <div key={b.borrower_id} className="card card-hover" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ width: 44, height: 44, borderRadius: 14, background: '#EEF3EE', border: '1px solid #D2DDD3', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#829783' }}><User size={20} /></div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{b.borrower_name}</div>
                  <div style={{ color: '#7C8B8A', fontSize: 12, marginTop: 2 }}>{b.borrower_id}</div>
                </div>
              </div>
              <StatusBadge status={b.case_status} />
            </div>
            <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
              <div><span style={{ color: '#6B716D' }}>Occupation:</span> <span style={{ color: '#3E4541' }}>{b.occupation}</span></div>
              <div><span style={{ color: '#6B716D' }}>Business:</span> <span style={{ color: '#3E4541' }}>{b.business_type}</span></div>
              <div style={{ gridColumn: 'span 2' }}><span style={{ color: '#6B716D' }}>Review period:</span> <span style={{ color: '#3E4541' }}>{b.review_period_start} to {b.review_period_end}</span></div>
            </div>
            {b.notes && <div style={{ marginTop: 10, color: '#6B716D', fontSize: 12, lineHeight: 1.6 }}>{b.notes}</div>}
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button className="btn-primary" style={{ padding: '8px 14px', fontSize: 12 }} onClick={() => { setSelectedBorrowerId(b.borrower_id); navigate('/app/passport'); }}>Open Case</button>
              <button className="btn-secondary" style={{ padding: '8px 14px', fontSize: 12 }} onClick={() => openEdit(b)}>Edit</button>
            </div>
          </div>
        ))}
      </div>
      {filtered.length === 0 && <Empty text="No borrower cases found. Create one to begin." />}

      {show && (
        <div className="modal-overlay" onClick={() => setShow(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{editing ? 'Edit Borrower Case' : 'Create Borrower Case'}</h2>
            <p style={{ color: '#6B716D', fontSize: 13, marginTop: 6 }}>All data must be fictional/synthetic.</p>
            <form onSubmit={submit} style={{ marginTop: 18, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div><label className="label">Borrower ID</label><input className="input" value={form.borrower_id} onChange={e=>setForm({...form, borrower_id:e.target.value})} required disabled={!!editing} /></div>
              <div><label className="label">Name / Alias</label><input className="input" value={form.borrower_name} onChange={e=>setForm({...form, borrower_name:e.target.value})} required /></div>
              <div><label className="label">Occupation</label><input className="input" value={form.occupation} onChange={e=>setForm({...form, occupation:e.target.value})} required /></div>
              <div><label className="label">Business Type</label><input className="input" value={form.business_type} onChange={e=>setForm({...form, business_type:e.target.value})} required /></div>
              <div><label className="label">Review Period Start</label><input className="input" type="date" value={form.review_period_start} onChange={e=>setForm({...form, review_period_start:e.target.value})} required /></div>
              <div><label className="label">Review Period End</label><input className="input" type="date" value={form.review_period_end} onChange={e=>setForm({...form, review_period_end:e.target.value})} required /></div>
              <div><label className="label">Case Status</label>
                <select className="input" value={form.case_status} onChange={e=>setForm({...form, case_status:e.target.value})}>
                  {['Open','In Review','Needs Evidence','Ready for Officer Review','Closed'].map(s=><option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div style={{ gridColumn: 'span 2' }}><label className="label">Notes</label><textarea className="input" rows={3} value={form.notes} onChange={e=>setForm({...form, notes:e.target.value})} /></div>
              <div style={{ gridColumn: 'span 2', display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="btn-secondary" onClick={() => setShow(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={loading}>{loading ? 'Saving...' : (editing ? 'Save Changes' : 'Create Case')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

