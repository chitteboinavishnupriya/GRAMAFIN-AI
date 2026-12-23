import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getAudit, getErrorMessage } from '../api';
import { PageHeader, Empty } from '../components/ui';
import { Download, ShieldCheck } from 'lucide-react';

export default function AuditCentre() {
  const { selectedBorrowerId } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [filterBorrower, setFilterBorrower] = useState(selectedBorrowerId);
  const [err, setErr] = useState('');

  const load = () => getAudit(filterBorrower || undefined).then(setRows).catch(e => setErr(getErrorMessage(e)));
  useEffect(() => { load(); }, [filterBorrower]);

  const downloadReport = () => {
    // Use direct browser download from backend
    window.open(`/api/report/${selectedBorrowerId}/pdf`, '_blank');
  };

  return (
    <div>
      <PageHeader title="Audit Centre" subtitle="Traceable log of system actions, officer corrections, and workflow events. No hidden chain-of-thought is stored."
        right={<button className="btn-primary" onClick={downloadReport}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><Download size={16}/>Download Case Report (PDF)</span></button>} />
      {err && <div style={{ color: '#A65F5F', marginBottom: 12 }}>{err}</div>}

      <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <label style={{ color: '#6B716D', fontSize: 13 }}>Filter by borrower:</label>
        <input className="input" style={{ maxWidth: 240 }} value={filterBorrower} onChange={e => setFilterBorrower(e.target.value)} placeholder="BOR-1001 (blank for all)" />
        <button className="btn-secondary" style={{ padding: '9px 14px' }} onClick={load}>Refresh</button>
        <div style={{ marginLeft: 'auto', color: '#6B716D', fontSize: 12 }}>{rows.length} event(s)</div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>User</th><th>Borrower</th><th>Action</th><th>Source Ref</th><th>Previous</th><th>Updated</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((a: any) => (
                <tr key={a.audit_id}>
                  <td style={{ color: '#6B716D', fontSize: 12, whiteSpace: 'nowrap' }}>{a.timestamp ? new Date(a.timestamp).toLocaleString() : ''}</td>
                  <td style={{ color: '#7A8C82', fontSize: 12 }}>{a.user_id}</td>
                  <td style={{ color: '#7C8B8A', fontSize: 12 }}>{a.borrower_id || '—'}</td>
                  <td><span style={{ color: '#292D2A', fontSize: 12, fontWeight: 600 }}>{a.action_type}</span></td>
                  <td style={{ color: '#6B716D', fontSize: 12 }}>{a.source_reference || '—'}</td>
                  <td style={{ color: '#6B716D', fontSize: 11, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.previous_value || '—'}</td>
                  <td style={{ color: '#5F6763', fontSize: 11, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.updated_value || '—'}</td>
                  <td style={{ color: '#6B716D', fontSize: 11, minWidth: 220, lineHeight: 1.5 }}>{a.details}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8}><Empty text="No audit events found for this filter." /></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: '#F3F3F0', border: '1px solid #E8E8E4', color: '#6B716D', fontSize: 12, display:'flex', gap:10, alignItems:'flex-start' }}>
        <ShieldCheck size={16} color="#6F8F72" style={{marginTop:2}} />
        <div>Audit records include action type, source reference, previous/updated values, and timestamps. The system stores workflow metadata for explainability but does not store private model hidden chain-of-thought.</div>
      </div>
    </div>
  );
}


