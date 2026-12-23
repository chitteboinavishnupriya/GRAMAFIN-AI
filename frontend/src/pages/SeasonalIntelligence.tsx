import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getAnalysis, getErrorMessage } from '../api';
import { PageHeader, money } from '../components/ui';
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { Sun, TrendingUp, AlertCircle, Calendar } from 'lucide-react';

export default function SeasonalIntelligence() {
  const { selectedBorrowerId } = useAuth();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { getAnalysis(selectedBorrowerId).then(setData).catch(e => setErr(getErrorMessage(e))); }, [selectedBorrowerId]);

  const monthly = (data?.cashflow?.monthly || []).map((m: any) => ({ name: m.period, Inflow: m.inflow, Outflow: m.outflow, Net: m.net_observed, Unknown: m.unknown }));
  const spikes = data?.story?.seasonal_spikes || [];
  const recurring = data?.story?.recurring_patterns || [];
  const missing = data?.story?.missing_months || [];

  return (
    <div>
      <PageHeader title="Seasonal Reality Simulator" subtitle={`Observed seasonal and livelihood patterns for ${selectedBorrowerId}. Patterns are evidence-based observations, not guaranteed future income.`} />
      {err && <div style={{ color: '#A65F5F', marginBottom: 12 }}>{err}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 16, marginBottom: 20 }}>
        <div className="stat-card"><div style={{display:'flex',gap:10,alignItems:'center',color:'#C9A46A',marginBottom:8}}><Sun size={18}/><span style={{fontSize:12,color:'#6B716D',fontWeight:600}}>SEASONAL SPIKES</span></div><div style={{fontSize:28,fontWeight:800}}>{spikes.length}</div><div style={{fontSize:12,color:'#6B716D',marginTop:6}}>Months above normal observed range</div></div>
        <div className="stat-card"><div style={{display:'flex',gap:10,alignItems:'center',color:'#6F8F72',marginBottom:8}}><TrendingUp size={18}/><span style={{fontSize:12,color:'#6B716D',fontWeight:600}}>RECURRING PATTERNS</span></div><div style={{fontSize:28,fontWeight:800}}>{recurring.length}</div><div style={{fontSize:12,color:'#6B716D',marginTop:6}}>Repeated receipt/description patterns</div></div>
        <div className="stat-card"><div style={{display:'flex',gap:10,alignItems:'center',color:'#C97C7C',marginBottom:8}}><Calendar size={18}/><span style={{fontSize:12,color:'#6B716D',fontWeight:600}}>MISSING MONTHS</span></div><div style={{fontSize:28,fontWeight:800}}>{missing.length}</div><div style={{fontSize:12,color:'#6B716D',marginTop:6}}>No records found (not estimated)</div></div>
        <div className="stat-card"><div style={{display:'flex',gap:10,alignItems:'center',color:'#829783',marginBottom:8}}><AlertCircle size={18}/><span style={{fontSize:12,color:'#6B716D',fontWeight:600}}>NET OBSERVED</span></div><div style={{fontSize:24,fontWeight:800,color:'#829783'}}>{money(data?.cashflow?.totals?.net_observed_cash_movement || 0)}</div><div style={{fontSize:12,color:'#6B716D',marginTop:6}}>Inflow minus outflow (confirmed only)</div></div>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Monthly Activity (Observed)</h3>
        <p style={{ color: '#6B716D', fontSize: 12, marginTop: 4 }}>Inflows, outflows, net movement and unknown amounts by month.</p>
        <div style={{ width: '100%', height: 340, marginTop: 10 }}>
          <ResponsiveContainer>
            <ComposedChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E4" />
              <XAxis dataKey="name" stroke="#6B716D" fontSize={12} />
              <YAxis stroke="#6B716D" fontSize={12} />
              <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #D9DDD8', borderRadius: 10 }} formatter={(v: any) => money(v)} />
              <Legend />
              <Bar dataKey="Inflow" fill="#829783" radius={[6,6,0,0]} />
              <Bar dataKey="Outflow" fill="#7C8B8A" radius={[6,6,0,0]} />
              <Bar dataKey="Unknown" fill="#C9A46A" radius={[6,6,0,0]} />
              <Line type="monotone" dataKey="Net" stroke="#7A8C82" strokeWidth={2} dot={{ fill: '#7A8C82' }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Seasonal Spikes / Exceptional Inflows</h3>
          {spikes.length === 0 ? <div style={{ color: '#6B716D', fontSize: 13 }}>No spike detected above the observed threshold.</div> :
            spikes.map((s: any, i: number) => (
              <div key={i} style={{ padding: 12, background: '#F3F3F0', borderRadius: 10, border: '1px solid #EADFCA', marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontWeight: 700, color: '#C9A46A' }}>{s.period}</span><span style={{ fontWeight: 700 }}>{money(s.inflow)}</span></div>
                <div style={{ fontSize: 12, color: '#6B716D', marginTop: 6 }}>Observed high inflow month. Verify source (harvest/crop sale/asset sale/other) with evidence.</div>
              </div>
            ))}
        </div>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Recurring Livelihood Patterns</h3>
          {recurring.length === 0 ? <div style={{ color: '#6B716D', fontSize: 13 }}>No recurring pattern detected yet.</div> :
            recurring.map((r: any, i: number) => (
              <div key={i} style={{ padding: 12, background: '#F3F3F0', borderRadius: 10, border: '1px solid #DCE6DD', marginBottom: 10 }}>
                <div style={{ fontWeight: 600, color: '#3E4541' }}>{r.description}</div>
                <div style={{ fontSize: 12, color: '#6F8F72', marginTop: 4 }}>Observed {r.count} times</div>
              </div>
            ))}
        </div>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Missing Months / Gaps</h3>
          {missing.length === 0 ? <div style={{ color: '#6B716D', fontSize: 13 }}>No missing months detected in the observed range.</div> :
            missing.map((m: string) => (
              <div key={m} style={{ padding: 12, background: '#F3F3F0', borderRadius: 10, border: '1px solid rgba(239,68,68,0.2)', marginBottom: 10 }}>
                <div style={{ fontWeight: 700, color: '#C97C7C' }}>{m}</div>
                <div style={{ fontSize: 12, color: '#6B716D', marginTop: 4 }}>No records found. No values were estimated or filled.</div>
              </div>
            ))}
          <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: '#F3F4F2', border: '1px solid rgba(124,58,237,0.2)', fontSize: 12, color: '#6D28D9', lineHeight: 1.7 }}>
            <strong>Note:</strong> Seasonal activity is shown as observed evidence only. The system does not predict or guarantee future income.
          </div>
        </div>
      </div>
    </div>
  );
}


