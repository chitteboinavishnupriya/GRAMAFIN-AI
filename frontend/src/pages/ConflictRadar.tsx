import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getAnalysis, getRelationships, updateRelationship, getErrorMessage } from '../api';
import { PageHeader, StatusBadge, Empty } from '../components/ui';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';

export default function ConflictRadar() {
  const { selectedBorrowerId } = useAuth();
  const [analysis, setAnalysis] = useState<any>(null);
  const [rels, setRels] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    getAnalysis(selectedBorrowerId).then(setAnalysis).catch(e => setErr(getErrorMessage(e)));
    getRelationships(selectedBorrowerId).then(setRels).catch(() => {});
  };
  useEffect(() => { load(); }, [selectedBorrowerId]);

  const gaps = analysis?.gaps || [];
  const counts = {
    high: gaps.filter((g:any)=>g.severity==='High').length,
    medium: gaps.filter((g:any)=>g.severity==='Medium').length,
    unresolved: rels.filter((r:any)=>r.verification_status==='Needs Review').length,
  };

  const setRelStatus = async (id: string, status: string) => {
    try { await updateRelationship(id, { verification_status: status }); setMsg(`Updated ${id} to ${status}.`); load(); }
    catch(e:any){ setErr(getErrorMessage(e)); }
  };

  const sevColor = (s: string) => s === 'High' ? '#C97C7C' : s === 'Medium' ? '#C9A46A' : '#6B716D';

  return (
    <div>
      <PageHeader title="Evidence Conflict Radar" subtitle={`Detected discrepancies, duplicates, and missing evidence for ${selectedBorrowerId}. Nothing is auto-removed.`} />
      {msg && <div style={{ marginBottom: 12, color: '#5F7A64', fontSize: 13 }}>{msg}</div>}
      {err && <div style={{ marginBottom: 12, color: '#A65F5F', fontSize: 13 }}>{err}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 16, marginBottom: 20 }}>
        <div className="stat-card"><div style={{display:'flex',gap:8,alignItems:'center',color:'#C97C7C'}}><ShieldAlert size={18}/><span style={{color:'#6B716D',fontSize:12,fontWeight:600}}>HIGH SEVERITY</span></div><div style={{fontSize:30,fontWeight:800,marginTop:8}}>{counts.high}</div></div>
        <div className="stat-card"><div style={{display:'flex',gap:8,alignItems:'center',color:'#C9A46A'}}><AlertTriangle size={18}/><span style={{color:'#6B716D',fontSize:12,fontWeight:600}}>MEDIUM SEVERITY</span></div><div style={{fontSize:30,fontWeight:800,marginTop:8}}>{counts.medium}</div></div>
        <div className="stat-card"><div style={{display:'flex',gap:8,alignItems:'center',color:'#829783'}}><Clock size={18}/><span style={{color:'#6B716D',fontSize:12,fontWeight:600}}>RELATIONSHIPS TO REVIEW</span></div><div style={{fontSize:30,fontWeight:800,marginTop:8}}>{counts.unresolved}</div></div>
        <div className="stat-card"><div style={{display:'flex',gap:8,alignItems:'center',color:'#6F8F72'}}><CheckCircle2 size={18}/><span style={{color:'#6B716D',fontSize:12,fontWeight:600}}>TOTAL FLAGS</span></div><div style={{fontSize:30,fontWeight:800,marginTop:8}}>{gaps.length}</div></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Detected Gaps & Conflicts</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {gaps.map((g: any, i: number) => (
              <div key={i} style={{ padding: 14, background: '#F3F3F0', borderRadius: 12, border: `1px solid ${sevColor(g.severity)}33` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <AlertTriangle size={16} color={sevColor(g.severity)} style={{ marginTop: 2 }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, color: '#292D2A' }}>{g.type.replace(/_/g,' ')}</div>
                      <div style={{ color: '#5F6763', fontSize: 13, marginTop: 4, lineHeight: 1.6 }}>{g.detail}</div>
                      <div style={{ color: '#6B716D', fontSize: 11, marginTop: 6 }}>Evidence: {g.evidence || 'N/A'} {g.transaction_id ? `• Txn: ${g.transaction_id}` : ''}</div>
                    </div>
                  </div>
                  <span className="badge" style={{ background: `${sevColor(g.severity)}18`, color: sevColor(g.severity), border: `1px solid ${sevColor(g.severity)}40` }}>{g.severity}</span>
                </div>
              </div>
            ))}
            {gaps.length === 0 && <Empty text="No conflicts detected. Continue monitoring as new evidence is added." />}
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Duplicate / Relationship Review</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rels.map((r: any) => (
              <div key={r.relationship_id} style={{ padding: 14, background: '#F3F3F0', borderRadius: 12, border: '1px solid #E8E8E4' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: r.relationship_type === 'POSSIBLE_DUPLICATE' ? '#C9A46A' : '#7C8B8A' }}>{r.relationship_type}</div>
                  <StatusBadge status={r.verification_status} />
                </div>
                <div style={{ fontSize: 12, color: '#3E4541', marginTop: 6 }}>{r.source_transaction_id} ↔ {r.related_transaction_id}</div>
                <div style={{ fontSize: 11, color: '#6B716D', marginTop: 6, lineHeight: 1.6 }}>{r.matching_rationale}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setRelStatus(r.relationship_id, 'Confirmed')}>Confirm</button>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setRelStatus(r.relationship_id, 'Rejected')}>Reject</button>
                  <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setRelStatus(r.relationship_id, 'Needs Review')}>Needs Review</button>
                </div>
              </div>
            ))}
            {rels.length === 0 && <div style={{ color: '#6B716D', fontSize: 13 }}>No relationship candidates found.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

