import { Link } from 'react-router-dom';
import { Network, LineChart, Radar, Mic, ArrowRight, CheckCircle2, Fingerprint, Bot, Leaf, BarChart3, FileSearch } from 'lucide-react';

const features = [
  { icon: <Fingerprint size={22} />, title: 'Money identity passport', desc: 'Every transaction gets a clear identity, source, reason, confidence level, and review status.' },
  { icon: <Network size={22} />, title: 'Financial relationship view', desc: 'See how transactions, documents, and accounts connect so duplicates and transfers are easier to spot.' },
  { icon: <LineChart size={22} />, title: 'Seasonal patterns', desc: 'Understand recurring income patterns and unusual spikes as observed evidence, not guarantees.' },
  { icon: <Radar size={22} />, title: 'Evidence conflict checks', desc: 'Find duplicates, conflicting amounts, missing months, and unexplained receipts before review.' },
  { icon: <Bot size={22} />, title: 'Officer question assistant', desc: 'Prepare neutral, evidence-linked clarification questions with transaction references.' },
  { icon: <Mic size={22} />, title: 'Telugu voice to evidence', desc: 'Capture borrower clarifications in Telugu or English as applicant statements, never auto-verified.' },
];

export default function Landing() {
  return (
    <div style={{ minHeight: '100vh', background: '#F8F8F5', color: '#292D2A' }}>
      {/* Nav */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 32px', borderBottom: '1px solid #E8E8E4', position: 'sticky', top: 0, background: 'rgba(248,248,245,0.96)', zIndex: 20 }}>
        <div>
          <span style={{ fontWeight: 700, fontSize: 22, color: '#292D2A', letterSpacing: -0.2 }}>GramaFin-AI</span>
          <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, letterSpacing: 0.4, marginTop: 4 }}>RURAL FINANCIAL EVIDENCE REVIEW</div>
        </div>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
          <a href="#features" style={{ color: '#5F6763', fontSize: 14, fontWeight: 500 }}>Features</a>
          <Link to="/login" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}>Open workspace <ArrowRight size={16} /></Link>
        </div>
      </div>

      {/* Hero */}
      <section style={{ padding: '72px 32px 56px', background: '#F8F8F5' }}>
        <div style={{ maxWidth: 1180, margin: '0 auto', display: 'grid', gridTemplateColumns: '1.05fr 0.95fr', gap: 48, alignItems: 'start' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: '#EEF3EE', border: '1px solid #DCE6DD', color: '#556A5A', fontSize: 12, fontWeight: 600, marginBottom: 24 }}>
              <Leaf size={14} /> Evidence-first support for rural lending teams
            </div>
            <h1 style={{ fontSize: 48, lineHeight: 1.15, fontWeight: 700, margin: 0, letterSpacing: -0.8, color: '#292D2A', maxWidth: 700 }}>
              Understand every rupee with clarity and care.
            </h1>
            <p style={{ color: '#6B716D', fontSize: 17, lineHeight: 1.85, marginTop: 22, maxWidth: 640 }}>
              GramaFin-AI helps financial teams review rural borrower records in a clear, traceable way. It organizes evidence, highlights gaps, and supports thoughtful human decisions.
            </p>
            <div style={{ display: 'flex', gap: 12, marginTop: 30, flexWrap: 'wrap' }}>
              <Link to="/login" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '13px 24px', fontSize: 15 }}>
                Open workspace <ArrowRight size={18} />
              </Link>
              <a href="#features" className="btn-secondary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '13px 24px', fontSize: 15 }}>
                See how it helps
              </a>
            </div>
            <div style={{ display: 'flex', gap: 20, marginTop: 28, flexWrap: 'wrap' }}>
              {['Telugu and English', 'Clear calculations', 'Cited rules', 'Audit trail'].map(t => (
                <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#5F6763', fontSize: 13 }}>
                  <CheckCircle2 size={15} color="#829783" /> {t}
                </span>
              ))}
            </div>
          </div>

          <div>
            <div className="card" style={{ borderRadius: 20, padding: 24, background: '#FFFFFF' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 12 }}>
                <div>
                  <div style={{ color: '#6B716D', fontSize: 12, fontWeight: 600, letterSpacing: 0.3 }}>Case snapshot</div>
                  <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6, color: '#292D2A' }}>Ravi Kumar <span style={{ color: '#6B716D', fontWeight: 500, fontSize: 15 }}>· Dairy and farming</span></div>
                </div>
                <span className="badge" style={{ background: '#F7F2E8', color: '#8A6A3D', border: '1px solid #E9DFC9' }}>In review</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 18 }}>
                {[
                  { l: 'Observed inflow', v: '?3.88L', note: 'Based on records' },
                  { l: 'Needs clarification', v: '?5,000', note: '1 entry' },
                  { l: 'Possible duplicates', v: '2', note: 'Review suggested' },
                ].map(s => (
                  <div key={s.l} style={{ background: '#FAFAF7', borderRadius: 14, padding: 14, border: '1px solid #ECECEA' }}>
                    <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600 }}>{s.l}</div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: '#292D2A', marginTop: 6 }}>{s.v}</div>
                    <div style={{ fontSize: 11, color: '#7A817D', marginTop: 4 }}>{s.note}</div>
                  </div>
                ))}
              </div>

              <div style={{ padding: 16, borderRadius: 14, background: '#F7F8F6', border: '1px solid #E8E8E4', fontSize: 13, color: '#5F6763', lineHeight: 1.75 }}>
                <strong style={{ color: '#3F5A46', fontWeight: 600 }}>Review note:</strong> October income spike matches a documented paddy harvest receipt. A ?5,000 handwritten entry is still marked as unknown and needs clarification.
              </div>

              <div style={{ display: 'flex', gap: 16, marginTop: 18, flexWrap: 'wrap', color: '#6B716D', fontSize: 12 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><BarChart3 size={15} color="#829783" /> Clear summaries</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><FileSearch size={15} color="#829783" /> Linked to evidence</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" style={{ padding: '64px 32px', maxWidth: 1180, margin: '0 auto' }}>
        <div style={{ maxWidth: 680, marginBottom: 36 }}>
          <div style={{ color: '#6B716D', fontWeight: 600, fontSize: 12, letterSpacing: 0.8, marginBottom: 10, textTransform: 'uppercase' }}>What the platform offers</div>
          <h2 style={{ fontSize: 36, fontWeight: 700, margin: 0, color: '#292D2A', letterSpacing: -0.5, lineHeight: 1.2 }}>Built for evidence, not assumptions.</h2>
          <p style={{ color: '#6B716D', marginTop: 14, lineHeight: 1.8, fontSize: 16 }}>
            A calm workspace that keeps records organized, preserves uncertainty, and helps officers make informed decisions.
          </p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 20 }}>
          {features.map((f) => (
            <div key={f.title} className="card" style={{ padding: 24 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: '#F2F5F2', border: '1px solid #E3E8E3', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6F8A74', marginBottom: 16 }}>
                {f.icon}
              </div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: '#292D2A' }}>{f.title}</h3>
              <p style={{ color: '#6B716D', fontSize: 14, lineHeight: 1.75, marginTop: 10, marginBottom: 0 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Trust strip */}
      <section style={{ padding: '0 32px 72px', maxWidth: 1180, margin: '0 auto' }}>
        <div className="card" style={{ borderRadius: 20, padding: 28, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20, background: '#FBFBF8' }}>
          {[
            { v: '8', l: 'Transaction categories' },
            { v: '100%', l: 'Clear calculations' },
            { v: '0', l: 'Automatic credit decisions' },
            { v: 'Full', l: 'Audit traceability' },
          ].map(s => (
            <div key={s.l} style={{ textAlign: 'center', padding: '8px 6px' }}>
              <div style={{ fontSize: 32, fontWeight: 700, color: '#556A5A' }}>{s.v}</div>
              <div style={{ color: '#6B716D', fontSize: 13, marginTop: 6 }}>{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      <footer style={{ borderTop: '1px solid #E8E8E4', padding: '28px 32px', color: '#6B716D', fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', background: '#F8F8F5' }}>
        <div>� 2026 GramaFin-AI. Fictional and sample data only.</div>
        <div style={{ color: '#6B716D' }}>This is a decision-support tool. Final lending decisions stay with authorized bank officers.</div>
      </footer>
    </div>
  );
}
