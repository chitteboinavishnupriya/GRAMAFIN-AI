import { useEffect, useState } from 'react';
import { getDashboard, getAnalysis, getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, StatCard, money } from '../components/ui';
import { Users, FileText, ArrowLeftRight, AlertTriangle, HelpCircle, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import { Link } from 'react-router-dom';

const COLORS = ['#6F8F72','#829783','#7A8C82','#C9A46A','#829783','#9AAE9B','#C9A46A','#C97C7C'];

export default function Dashboard() {
  const { selectedBorrowerId } = useAuth();
  const [stats, setStats] = useState<any>(null);
  const [analysis, setAnalysis] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let cancelled = false;
    setErr('');
    setStats(null);
    setAnalysis(null);
    getDashboard(selectedBorrowerId).then(d => { if (!cancelled) setStats(d); }).catch(e => { if (!cancelled) setErr(getErrorMessage(e)); });
    getAnalysis(selectedBorrowerId).then(d => { if (!cancelled) setAnalysis(d); }).catch(e => { if (!cancelled) setErr(getErrorMessage(e)); });
    return () => { cancelled = true; };
  }, [selectedBorrowerId]);

  const monthly = (analysis?.cashflow?.monthly || []).map((m: any) => ({ name: m.period === 'Unknown' ? 'Unknown' : (m.period.slice(5) || m.period), Inflow: m.inflow, Outflow: m.outflow, Unknown: m.unknown }));
  const cats = (analysis?.cashflow?.category_totals || []).filter((c: any) => c.inflow > 0 || c.outflow > 0).map((c: any) => ({ name: c.category.replace(/_/g,' '), value: c.inflow + c.outflow }));
  const borrowerName = analysis?.borrower?.borrower_name || selectedBorrowerId;
  const caseLabel = analysis?.borrower?.case_status || '—';

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={`Case overview for ${borrowerName} (${selectedBorrowerId}). Stats, graph, and activity below are scoped to this borrower case.`} right={<div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><Link to="/app/trace-chat" className="btn-secondary" style={{textDecoration:'none'}}>Trace Chat</Link><Link to="/app/evidence" className="btn-primary" style={{textDecoration:'none'}}>Upload Evidence</Link></div>} />
      {err && <div style={{ marginBottom: 16, padding: 12, borderRadius: 10, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#A65F5F' }}>{err}. Make sure the backend is running on port 8000.</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: 16, marginBottom: 22 }}>
        <StatCard icon={<Users size={20}/>} label="Case Status" value={caseLabel} color="#829783" />
        <StatCard icon={<FileText size={20}/>} label="Documents" value={stats?.documents_processed ?? '—'} color="#7C8B8A" />
        <StatCard icon={<ArrowLeftRight size={20}/>} label="Transactions" value={stats?.transactions_classified ?? '—'} color="#7A8C82" />
        <StatCard icon={<AlertTriangle size={20}/>} label="Duplicate Alerts" value={stats?.duplicate_alerts ?? '—'} color="#C9A46A" />
        <StatCard icon={<HelpCircle size={20}/>} label="Evidence Gaps" value={stats?.unresolved_evidence_gaps ?? '—'} color="#C97C7C" />
        <StatCard icon={<Activity size={20}/>} label="Open Queries" value={stats?.open_queries ?? '—'} color="#6F8F72" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.7fr 1fr', gap: 20, marginBottom: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Monthly Cash Movement (Observed)</h3>
              <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4 }}>Case: {selectedBorrowerId} • Unknown amounts shown separately</div>
            </div>
            <span className="badge" style={{ background: '#EEF3EE', color: '#829783', border: '1px solid #D2DDD3' }}>Deterministic</span>
          </div>
          <div style={{ width: '100%', height: 300 }}>
            {monthly.length > 0 ? (
              <ResponsiveContainer>
                <BarChart data={monthly} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E4" />
                  <XAxis dataKey="name" stroke="#6B716D" fontSize={12} />
                  <YAxis stroke="#6B716D" fontSize={12} />
                  <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #D9DDD8', borderRadius: 10, color: '#292D2A' }} />
                  <Legend />
                  <Bar dataKey="Inflow" fill="#829783" radius={[6,6,0,0]} />
                  <Bar dataKey="Outflow" fill="#7C8B8A" radius={[6,6,0,0]} />
                  <Bar dataKey="Unknown" fill="#C9A46A" radius={[6,6,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B716D', fontSize: 13, textAlign: 'center', padding: 20, border: '1px dashed #D9DDD8', borderRadius: 12 }}>
                No transactions found for this borrower case yet. Upload and extract evidence to see monthly cash movement.
              </div>
            )}
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Category Mix</h3>
          <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4, marginBottom: 10 }}>By total amount (inflow + outflow) for this case</div>
          <div style={{ width: '100%', height: 280 }}>
            {cats.length > 0 ? (
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={cats} dataKey="value" nameKey="name" innerRadius={65} outerRadius={95} paddingAngle={3}>
                    {cats.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #D9DDD8', borderRadius: 10, color: '#292D2A' }} formatter={(v: any) => money(v)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B716D', fontSize: 13, textAlign: 'center', padding: 20, border: '1px dashed #D9DDD8', borderRadius: 12 }}>
                No categorized transaction data for this case yet.
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Recent Activity (This Case)</h3>
            <Link to="/app/audit" style={{ color: '#829783', fontSize: 13 }}>View audit</Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Time</th><th>Action</th><th>Borrower</th><th>Details</th></tr></thead>
              <tbody>
                {(stats?.recent_activity || []).map((a: any) => (
                  <tr key={a.audit_id}>
                    <td style={{ color: '#6B716D', whiteSpace: 'nowrap' }}>{a.timestamp ? new Date(a.timestamp).toLocaleString() : ''}</td>
                    <td><span style={{ color: '#3E4541', fontWeight: 500 }}>{a.action_type}</span></td>
                    <td style={{ color: '#7C8B8A' }}>{a.borrower_id || '—'}</td>
                    <td style={{ color: '#6B716D' }}>{a.details || a.updated_value}</td>
                  </tr>
                ))}
                {(!stats?.recent_activity || stats.recent_activity.length === 0) && <tr><td colSpan={4} style={{ color: '#6B716D', padding: 20 }}>No activity yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Active Case Summary</h3>
          {analysis ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ padding: 14, background: '#F3F3F0', borderRadius: 12, border: '1px solid #E8E8E4' }}>
                <div style={{ fontSize: 12, color: '#6B716D' }}>Borrower</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>{analysis.borrower.borrower_name}</div>
                <div style={{ color: '#6B716D', fontSize: 12, marginTop: 2 }}>{analysis.borrower.occupation} • {analysis.borrower.business_type}</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ padding: 12, background: '#F3F3F0', borderRadius: 10 }}>
                  <div style={{ fontSize: 11, color: '#6B716D' }}>Confirmed Inflow</div>
                  <div style={{ color: '#6F8F72', fontWeight: 800, fontSize: 20, marginTop: 4 }}>{money(analysis.cashflow.totals.total_inflow)}</div>
                </div>
                <div style={{ padding: 12, background: '#F3F3F0', borderRadius: 10 }}>
                  <div style={{ fontSize: 11, color: '#6B716D' }}>Unknown (Separate)</div>
                  <div style={{ color: '#C9A46A', fontWeight: 800, fontSize: 20, marginTop: 4 }}>{money(analysis.cashflow.totals.total_unknown_amounts)}</div>
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: '#F3F4F2', border: '1px solid rgba(124,58,237,0.2)', color: '#6D28D9', fontSize: 12, lineHeight: 1.7 }}>
                <strong>Story signal:</strong> {analysis.story.summary.split('. ').slice(1,3).join('. ')}.
              </div>
              <Link to="/app/passport" className="btn-secondary" style={{ textAlign: 'center', textDecoration: 'none' }}>Open Money Identity Passport</Link>
            </div>
          ) : <div style={{ color: '#6B716D' }}>Loading case summary...</div>}
        </div>
      </div>
    </div>
  );
}







