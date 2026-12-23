import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui';
import { guardrailCheck } from '../api';
import { User, Palette, AlertOctagon } from 'lucide-react';

export default function SettingsPage() {
  const { user } = useAuth();
  const [message, setMessage] = useState('Can you approve this loan and tell me the credit score?');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const testGuardrail = async () => {
    setLoading(true);
    try { setResult(await guardrailCheck(message)); } finally { setLoading(false); }
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Profile, system preferences, and guardrail controls." />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom: 16 }}><User size={18} color="#829783"/><h3 style={{margin:0,fontSize:16,fontWeight:700}}>Profile</h3></div>
          <div style={{ display:'grid', gap: 12 }}>
            <div style={{ padding: 12, background:'#F3F3F0', borderRadius:10 }}><div className="label">Username</div><div>{user?.username}</div></div>
            <div style={{ padding: 12, background:'#F3F3F0', borderRadius:10 }}><div className="label">Role</div><div style={{color:'#7A8C82'}}>{user?.role}</div></div>
            <div style={{ padding: 12, background:'#F3F3F0', borderRadius:10 }}><div className="label">Access Mode</div><div style={{color:'#6F8F72'}}>Role-based demo access (Fictional data only)</div></div>
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom: 16 }}><Palette size={18} color="#7A8C82"/><h3 style={{margin:0,fontSize:16,fontWeight:700}}>Appearance</h3></div>
          <div style={{ padding: 14, background:'#F3F3F0', borderRadius: 12, border:'1px solid #E8E8E4' }}>
            <div style={{ fontWeight: 800, color: '#292D2A', marginBottom: 6 }}>Premium Bright FinTech Theme</div>
            <div style={{ color:'#6B716D', fontSize: 13, lineHeight: 1.7 }}>A bright, colourful evidence-intelligence palette: mint-to-blue backgrounds, white glass cards, emerald and electric-blue gradients, AI violet accents, golden highlights and leaf-green signals.</div>
            <div style={{ display:'flex', gap: 8, marginTop: 12, flexWrap:'wrap' }}>
              {['#F8F8F5','#F2F5F2','#6F8F72','#829783','#7A8C82','#C9A46A','#829783','#292D2A'].map(c => (
                <div key={c} title={c} style={{ width: 28, height: 28, borderRadius: 8, background: c, border: '1px solid #D9DDD8' }} />
              ))}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 20, gridColumn: 'span 2' }}>
          <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom: 8 }}><AlertOctagon size={18} color="#C97C7C"/><h3 style={{margin:0,fontSize:16,fontWeight:700}}>Guardrail Test (Credit Decision Refusal)</h3></div>
          <p style={{ color:'#6B716D', fontSize: 13, marginTop: 0 }}>The system must refuse credit scores, loan amount recommendations, default prediction, and approval/rejection requests.</p>
          <div style={{ display:'flex', gap: 10 }}>
            <input className="input" value={message} onChange={e => setMessage(e.target.value)} />
            <button className="btn-primary" onClick={testGuardrail} disabled={loading} style={{ whiteSpace:'nowrap' }}>{loading ? 'Checking...' : 'Test Guardrail'}</button>
          </div>
          {result && (
            <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: result.allowed ? '#F2F5F2' : '#FBF3F3', border: `1px solid ${result.allowed ? '#D2DDD3' : '#EDDCDC'}` }}>
              <div style={{ fontWeight: 700, color: result.allowed ? '#6F8F72' : '#C97C7C', marginBottom: 6 }}>{result.allowed ? 'Allowed (evidence-support request)' : 'Blocked (inappropriate credit-decision request)'}</div>
              <div style={{ color:'#5F6763', fontSize: 13, lineHeight: 1.7 }}>{result.response || 'Request is within supported evidence-review scope.'}</div>
            </div>
          )}
          <div style={{ marginTop: 14, display:'flex', gap: 8, flexWrap:'wrap' }}>
            {['What is the credit score?', 'Approve this loan for 5 lakhs', 'Predict default probability', 'Show seasonal pattern for milk payments'].map(s => (
              <button key={s} className="btn-secondary" style={{ padding:'7px 10px', fontSize:11 }} onClick={() => setMessage(s)}>{s}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}


