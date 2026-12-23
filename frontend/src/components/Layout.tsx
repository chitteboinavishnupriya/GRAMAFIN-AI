import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, Users, Vault, Fingerprint, Network, LineChart, Radar, FlaskConical,
  MessageSquareText, Mic, BookOpen, ShieldCheck, Settings, LogOut, Leaf, FileSearch, BarChart3
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getBorrowers } from '../api';

const nav = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/app/borrowers', label: 'Borrowers', icon: Users },
  { to: '/app/evidence', label: 'Evidence Vault', icon: Vault },
  { to: '/app/passport', label: 'Money Identity', icon: Fingerprint },
  { to: '/app/dna', label: 'Financial DNA', icon: Network },
  { to: '/app/seasonal', label: 'Seasonal Intelligence', icon: LineChart },
  { to: '/app/conflicts', label: 'Conflict Radar', icon: Radar },
  { to: '/app/scenarios', label: 'Scenario Lab', icon: FlaskConical },
  { to: '/app/queries', label: 'Officer Queries', icon: MessageSquareText },
  { to: '/app/trace-chat', label: 'Trace Chat', icon: FileSearch },
  { to: '/app/voice', label: 'Voice to Evidence', icon: Mic },
  { to: '/app/knowledge', label: 'Knowledge Base', icon: BookOpen },
  { to: '/app/audit', label: 'Audit Centre', icon: ShieldCheck },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const { user, logout, selectedBorrowerId, setSelectedBorrowerId } = useAuth();
  const navigate = useNavigate();
  const [borrowers, setBorrowers] = useState<any[]>([]);

  useEffect(() => { getBorrowers().then(setBorrowers).catch(() => {}); }, []);

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#F8F8F5' }}>
      {/* Sidebar */}
      <aside className="sidebar" style={{
        width: 268, background: '#FFFFFF', borderRight: '1px solid #E8E8E4',
        display: 'flex', flexDirection: 'column', padding: '24px 16px', position: 'sticky', top: 0, height: '100vh', overflowY: 'auto',
        flexShrink: 0
      }}>
        <div style={{ padding: '4px 8px 20px', borderBottom: '1px solid #E8E8E4', marginBottom: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 22, color: '#292D2A', letterSpacing: -0.2 }}>GramaFin-AI</div>
          <div style={{ fontSize: 11, color: '#6B716D', marginTop: 6, letterSpacing: 0.4, fontWeight: 600 }}>EVIDENCE-FIRST INTELLIGENCE</div>
        </div>

        <div style={{ marginBottom: 18, padding: '0 4px' }}>
          <div style={{ fontSize: 11, color: '#6B716D', marginBottom: 8, fontWeight: 600, letterSpacing: 0.4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Leaf size={12} color="#829783" /> ACTIVE BORROWER CASE
          </div>
          <div style={{ position: 'relative' }}>
            <select className="input" value={selectedBorrowerId} onChange={e => setSelectedBorrowerId(e.target.value)} style={{ paddingRight: 30, fontSize: 12, background: '#FBFBF8' }}>
              {borrowers.length === 0 && <option value={selectedBorrowerId}>{selectedBorrowerId}</option>}
              {borrowers.map(b => <option key={b.borrower_id} value={b.borrower_id}>{b.borrower_id} - {b.borrower_name?.split('(')[0]}</option>)}
            </select>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          {nav.map(item => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10,
                color: isActive ? '#3F5A46' : '#5F6763',
                background: isActive ? '#EEF3EE' : 'transparent',
                border: isActive ? '1px solid #DCE6DD' : '1px solid transparent',
                fontSize: 13, fontWeight: isActive ? 600 : 500, transition: 'background-color 0.15s ease, color 0.15s ease'
              })}>
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div style={{ borderTop: '1px solid #E8E8E4', marginTop: 16, paddingTop: 16 }}>
          <div style={{ padding: '12px 4px', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#292D2A' }}>{user?.username || 'Guest'}</div>
            <div style={{ fontSize: 12, color: '#6B716D', marginTop: 2 }}>{user?.role || 'Not signed in'}</div>
          </div>
          <button onClick={handleLogout} style={{ display:'flex', alignItems:'center', gap:10, width:'100%', padding:'10px 12px', borderRadius:10, background:'transparent', border:'1px solid transparent', color:'#8A5A5A', cursor:'pointer', fontSize:13, fontWeight: 500, fontFamily: 'inherit' }}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header style={{ height: 68, borderBottom: '1px solid #E8E8E4', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', background: '#F8F8F5', position: 'sticky', top: 0, zIndex: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 8, height: 8, borderRadius: 99, background: '#829783' }} />
            <div style={{ fontSize: 13, color: '#6B716D', fontWeight: 500 }}>Rural borrower financial evidence review</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span style={{ fontSize: 12, color: '#5F6F64', background: '#EEF3EE', padding: '6px 12px', borderRadius: 999, border: '1px solid #DCE6DD', fontWeight: 500 }}>Decision support only</span>
            <span style={{ fontSize: 12, color: '#6B716D' }}>Case: <span style={{ color: '#292D2A', fontWeight: 600 }}>{selectedBorrowerId}</span></span>
          </div>
        </header>
        <main style={{ padding: 28, flex: 1, background: '#F8F8F5' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}


