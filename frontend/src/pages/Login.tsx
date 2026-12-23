import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, User, ArrowRight, ShieldCheck, Leaf } from 'lucide-react';
import { login, getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [username, setUsername] = useState('officer1');
  const [password, setPassword] = useState('demo123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { loginUser } = useAuth();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const data = await login(username, password);
      loginUser(data);
      navigate('/app/dashboard');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const quick = (u: string, p: string) => { setUsername(u); setPassword(p); };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#F8F8F5' }}>
      <div style={{ width: '100%', maxWidth: 980, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, alignItems: 'start' }}>
        <div style={{ padding: '20px 8px' }}>
          <Link to="/" style={{ display: 'inline-block', marginBottom: 28, textDecoration: 'none' }}>
            <span style={{ fontWeight: 700, fontSize: 28, color: '#292D2A', display: 'block', letterSpacing: -0.3 }}>GramaFin-AI</span>
            <span style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, letterSpacing: 0.5, marginTop: 6, display: 'block' }}>EVIDENCE-FIRST INTELLIGENCE</span>
          </Link>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: '#EEF3EE', border: '1px solid #DCE6DD', color: '#556A5A', fontSize: 12, fontWeight: 600, marginBottom: 22 }}>
            <Leaf size={14} /> Built for rural financial inclusion
          </div>
          <h1 style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.2, margin: 0, color: '#292D2A', letterSpacing: -0.6 }}>
            A calm workspace for evidence review.
          </h1>
          <p style={{ color: '#6B716D', lineHeight: 1.85, marginTop: 20, fontSize: 16, maxWidth: 480 }}>
            Sign in to review borrower records, trace transactions, check for conflicts, and prepare clear clarification questions. Every action is recorded.
          </p>
          <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              'Role-based access for officers and administrators',
              'No automatic credit scoring or lending decisions',
              'Original evidence stays connected to every conclusion'
            ].map(t => (
              <div key={t} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', color: '#5F6763', fontSize: 14, lineHeight: 1.7 }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: '#EEF3EE', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
                  <ShieldCheck size={15} color="#6F8A74" />
                </div>
                <span>{t}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card" style={{ borderRadius: 20, padding: 32, background: '#FFFFFF' }}>
          <div style={{ marginBottom: 24 }}>
            <h2 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: '#292D2A' }}>Sign in</h2>
            <p style={{ color: '#6B716D', marginTop: 8, fontSize: 14, lineHeight: 1.7 }}>Use a demo account to explore the workspace.</p>
          </div>
          {error && <div role="alert" style={{ marginBottom: 16, padding: 12, borderRadius: 10, background: '#FBF3F3', border: '1px solid #EDDCDC', color: '#8A5A5A', fontSize: 13 }}>{error}</div>}
          <form onSubmit={submit}>
            <label className="label" htmlFor="username">Username</label>
            <div style={{ position: 'relative', marginBottom: 16 }}>
              <User size={16} color="#7A817D" style={{ position: 'absolute', left: 12, top: 13 }} />
              <input id="username" className="input" style={{ paddingLeft: 38 }} value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter username" autoComplete="username" />
            </div>
            <label className="label" htmlFor="password">Password</label>
            <div style={{ position: 'relative', marginBottom: 20 }}>
              <Lock size={16} color="#7A817D" style={{ position: 'absolute', left: 12, top: 13 }} />
              <input id="password" className="input" style={{ paddingLeft: 38 }} type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" autoComplete="current-password" />
            </div>
            <button type="submit" className="btn-primary" disabled={loading} style={{ width: '100%', padding: 13, fontSize: 15, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, opacity: loading ? 0.7 : 1 }}>
              {loading ? 'Signing in...' : 'Sign in to workspace'} <ArrowRight size={16} />
            </button>
          </form>
          <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid #E8E8E4' }}>
            <div style={{ fontSize: 12, color: '#6B716D', marginBottom: 10, fontWeight: 600 }}>Quick demo access</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn-secondary" style={{ flex: 1, padding: '10px 12px', fontSize: 13 }} onClick={() => quick('officer1', 'demo123')}>Officer demo</button>
              <button type="button" className="btn-secondary" style={{ flex: 1, padding: '10px 12px', fontSize: 13 }} onClick={() => quick('admin', 'admin123')}>Admin demo</button>
            </div>
            <div style={{ marginTop: 12, fontSize: 12, color: '#7A817D', lineHeight: 1.7 }}>Officer: officer1 / demo123 &nbsp;|&nbsp; Admin: admin / admin123</div>
          </div>
        </div>
      </div>
    </div>
  );
}
