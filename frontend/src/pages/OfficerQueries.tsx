import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { getQueries, generateQueries, updateQuery, addQueryRemarks, regenerateQuery, downloadQueries, getErrorMessage } from '../api';
import { PageHeader, StatusBadge, Empty } from '../components/ui';
import { MessageSquareText, RefreshCw, Check, Copy, Edit3, Eye, Filter, Download, Save, RotateCw, MessageCircle } from 'lucide-react';

const CATEGORIES = ['Unknown Inflow', 'Cash Deposit', 'Account Transfer', 'Business Continuity', 'Missing Records', 'OTHER'];

export default function OfficerQueries() {
  const { selectedBorrowerId } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'Open' | 'Answered' | 'Dismissed'>('all');
  const [catFilter, setCatFilter] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [remarkOpen, setRemarkOpen] = useState<string | null>(null);
  const [remarkText, setRemarkText] = useState('');
  const [responseText, setResponseText] = useState('');

  const load = () => getQueries(selectedBorrowerId).then(setRows).catch(e => setErr(getErrorMessage(e)));
  useEffect(() => { load(); }, [selectedBorrowerId]);

  const gen = async () => {
    setLoading(true); setErr(''); setMsg('');
    try { const r = await generateQueries(selectedBorrowerId); setMsg(`Generated ${r.created} new question(s).`); load(); }
    catch(e:any){ setErr(getErrorMessage(e)); } finally { setLoading(false); }
  };

  const setStatus = async (id: string, status: string) => {
    try { await updateQuery(id, { query_status: status }); load(); } catch(e:any){ setErr(getErrorMessage(e)); }
  };

  const saveEdit = async (id: string) => {
    try { await updateQuery(id, { question: editText }); setEditing(null); load(); } catch(e:any){ setErr(getErrorMessage(e)); }
  };

  const copy = (q: any) => { navigator.clipboard?.writeText(q.question); setMsg('Question copied.'); };

  const addRemark = async (id: string) => {
    try { await addQueryRemarks(id, { officer_remarks: remarkText || undefined, officer_response: responseText || undefined }); setRemarkOpen(null); setRemarkText(''); setResponseText(''); load(); }
    catch(e:any){ setErr(getErrorMessage(e)); }
  };

  const doRegenerate = async (id: string) => {
    setLoading(true);
    try { await regenerateQuery(id); setMsg('Question regenerated from source evidence.'); load(); }
    catch(e:any){ setErr(getErrorMessage(e)); } finally { setLoading(false); }
  };

  const toggleSel = (id: string) => {
    const s = new Set(selected);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelected(s);
  };

  const exportSelected = async (format: 'csv' | 'excel' | 'pdf') => {
    await downloadQueries(format, { borrower_id: selectedBorrowerId, status: '' });
    setMsg(`Exporting ${format.toUpperCase()}...`);
  };

  const filtered = useMemo(() => rows.filter(r => (filter === 'all' || r.query_status === filter) && (catFilter === 'all' || r.query_category === catFilter)), [rows, filter, catFilter]);
  const total = rows.length;
  const pending = rows.filter(r => r.query_status === 'Open').length;
  const resolved = rows.filter(r => r.query_status === 'Answered').length;
  const review = rows.filter(r => r.query_status === 'Dismissed').length;

  const parseSource = (q: any) => {
    const parts: Record<string,string> = {};
    (q.source_summary || '').split(' | ').forEach((p: string) => { const [k, ...v] = p.split(':'); if (k) parts[k.trim()] = v.join(':').trim(); });
    return parts;
  };

  return (
    <div>
      <PageHeader title="Officer Query Builder" subtitle="Evidence-based clarification questions generated from financial records."
        right={<button className="btn-primary" onClick={gen} disabled={loading}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><RefreshCw size={15}/>{loading?'Generating...':'Generate Questions'}</span></button>} />
      {msg && <div style={{ marginBottom: 12, color: '#5F7A64', fontSize: 13 }}>{msg}</div>}
      {err && <div style={{ marginBottom: 12, color: '#A65F5F', fontSize: 13 }}>{err}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 16 }}>
        {[
          ['Total Queries', total],
          ['Pending Queries', pending],
          ['Resolved Queries', resolved],
          ['Queries Requiring Review', review],
        ].map(([l,v]) => (
          <div key={l} className="card" style={{ padding: 14 }}>
            <div style={{ fontSize: 12, color: '#6B716D' }}>{l}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#292D2A' }}>{v}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Filter size={14} />
        <span style={{ fontSize: 12, color: '#6B716D' }}>Status:</span>
        {(['all','Open','Answered','Dismissed'] as const).map(f => (
          <button key={f} className={filter===f?'btn-primary':'btn-secondary'} style={{ padding:'6px 10px', fontSize:12 }} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'Open' ? 'Unresolved' : f === 'Answered' ? 'Resolved' : 'Review'}
          </button>
        ))}
        <span style={{ fontSize: 12, color: '#6B716D', marginLeft: 8 }}>Category:</span>
        {['all', ...CATEGORIES].map(c => (
          <button key={c} className={catFilter===c?'btn-primary':'btn-secondary'} style={{ padding:'6px 10px', fontSize:11 }} onClick={() => setCatFilter(c)}>
            {c === 'all' ? 'All' : c}
          </button>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {['csv','excel','pdf'].map(fmt => (
            <button key={fmt} className="btn-secondary" style={{ padding:'6px 10px', fontSize:11 }} onClick={() => exportSelected(fmt as any)}>
              <Download size={12}/> {fmt.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {filtered.map((q: any) => {
          const src = parseSource(q);
          const isSel = selected.has(q.query_id);
          return (
            <div key={q.query_id} className="card" style={{ padding: 16, background: '#FFFFFF', borderLeft: '4px solid #7A8C82', position: 'relative' }}>
              {isSel && <div style={{ position:'absolute',top:10,right:10,color:'#2563EB',fontWeight:700 }}>✓</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flex: 1 }}>
                  <input type="checkbox" checked={isSel} onChange={() => toggleSel(q.query_id)} />
                  <div style={{ width: 38, height: 38, borderRadius: 12, background: '#829783', border: '1px solid #DCE6DD', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', flexShrink: 0 }}>
                    <MessageSquareText size={18} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: '#6B716D', marginBottom: 4, display:'flex',gap:8,flexWrap:'wrap' }}>
                      <span style={{fontWeight:700,color:'#292D2A'}}>QUERY ID: {q.query_id}</span>
                      <span style={{background:'#EEF3EE',color:'#2F5D4E',borderRadius:4,padding:'1px 6px',fontSize:10}}>{q.query_category || 'OTHER'}</span>
                      <StatusBadge status={q.query_status} />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#292D2A', lineHeight: 1.6, marginBottom: 6 }}>
                      {editing === q.query_id ? (
                        <textarea value={editText} onChange={e => setEditText(e.target.value)} style={{ width: '100%', minHeight: 56 }} />
                      ) : q.question}
                    </div>
                    <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 8, fontSize: 12 }}>
                      <div><span style={{ color: '#6B716D' }}>Transaction ID:</span> <span style={{ color: '#829783', cursor: 'pointer', textDecoration: 'underline' }} onClick={() => q.transaction_id && (window.location.hash = `#/transaction/${q.transaction_id}`)}>{q.transaction_id || 'N/A'}</span></div>
                      <div><span style={{ color: '#6B716D' }}>Source Document:</span> <span style={{ color: '#5F6763' }}>{src.doc_name || q.source_document || 'N/A'}</span></div>
                      <div style={{ gridColumn: 'span 2' }}><span style={{ color: '#6B716D' }}>Date:</span> <span style={{ color: '#829783' }}>{src.date || '-'}</span> &nbsp;<span style={{ color: '#6B716D' }}>Amount:</span> <span style={{ color: '#829783' }}>{src.amount ? `₹${Number(src.amount).toLocaleString()}` : '-'}</span> &nbsp;<span style={{ color: '#6B716D' }}>Type:</span> <span style={{ color: '#829783' }}>{src.type || '-'}</span></div>
                      <div style={{ gridColumn: 'span 2' }}><span style={{ color: '#6B716D' }}>Narration:</span> <span style={{ color: '#5F6763' }}>{src.desc || q.description || '-'}</span></div>
                      <div style={{ gridColumn: 'span 2' }}><span style={{ color: '#6B716D' }}>Reason for Query:</span> <span style={{ color: '#5F6763' }}>{q.reason}</span></div>
                      <div style={{ gridColumn: 'span 2' }}><span style={{ color: '#6B716D' }}>Missing/Conflicting:</span> <span style={{ color: '#C9A46A' }}>{q.missing_or_conflicting || 'Insufficient source information – manual verification required.'}</span></div>
                      <div style={{ gridColumn: 'span 2' }}><span style={{ color: '#6B716D' }}>Generated:</span> <span style={{ color: '#829783' }}>{q.generation_timestamp ? new Date(q.generation_timestamp).toLocaleString() : '-'}</span></div>
                    </div>
                    {(q.officer_remarks || q.officer_response) && (
                      <div style={{ marginTop: 8, padding: 8, background: '#F4F7F5', borderRadius: 6, fontSize: 12, color: '#292D2A' }}>
                        {q.officer_remarks && <div><b>Remarks:</b> {q.officer_remarks}</div>}
                        {q.officer_response && <div><b>Response:</b> {q.officer_response}</div>}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11, width: '110px' }} onClick={() => setStatus(q.query_id, 'Answered')}><Check size={12}/> Mark Resolved</button>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11, width: '110px' }} onClick={() => { setEditing(q.query_id); setEditText(q.question); }}><Edit3 size={12}/> Edit</button>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11, width: '110px' }} onClick={() => copy(q)}><Copy size={12}/> Copy</button>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11, width: '110px' }} onClick={() => doRegenerate(q.query_id)} disabled={loading}><RotateCw size={12}/> Regenerate</button>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11, width: '110px' }} onClick={() => { setRemarkOpen(q.query_id); setRemarkText(q.officer_remarks||''); setResponseText(q.officer_response||''); }}><MessageCircle size={12}/> Remarks</button>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11, width: '110px' }} onClick={() => q.transaction_id && (window.location.hash = `#/transaction/${q.transaction_id}`)}><Eye size={12}/> View Source</button>
                </div>
              </div>
              {editing === q.query_id && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button className="btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => saveEdit(q.query_id)}><Save size={13}/> Save</button>
                  <button className="btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setEditing(null)}>Cancel</button>
                </div>
              )}
              {remarkOpen === q.query_id && (
                <div style={{ marginTop: 10, padding: 10, background: '#F4F7F5', borderRadius: 6, border: '1px solid #DCE6DD' }}>
                  <div style={{ fontSize: 12, color: '#6B716D', marginBottom: 6 }}>Officer Remarks / Response</div>
                  <textarea value={remarkText} onChange={e => setRemarkText(e.target.value)} placeholder="Remarks..." style={{ width: '100%', minHeight: 44, marginBottom: 6 }} />
                  <textarea value={responseText} onChange={e => setResponseText(e.target.value)} placeholder="Response..." style={{ width: '100%', minHeight: 44, marginBottom: 8 }} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => addRemark(q.query_id)}>Save</button>
                    <button className="btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setRemarkOpen(null)}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && <Empty text="No questions match the current filters. Click 'Generate Questions' to create evidence-linked clarification questions." />}
      </div>
    </div>
  );
}
