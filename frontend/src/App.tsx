import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import type { ReactElement } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Borrowers from './pages/Borrowers';
import EvidenceVault from './pages/EvidenceVault';
import MoneyIdentityPassport from './pages/MoneyIdentityPassport';
import FinancialDNA from './pages/FinancialDNA';
import SeasonalIntelligence from './pages/SeasonalIntelligence';
import ConflictRadar from './pages/ConflictRadar';
import ScenarioLab from './pages/ScenarioLab';
import OfficerQueries from './pages/OfficerQueries';
import VoiceAssistant from './pages/VoiceAssistant';
import KnowledgeBasePage from './pages/KnowledgeBase';
import AuditCentre from './pages/AuditCentre';
import SettingsPage from './pages/Settings';
import TraceChat from './pages/TraceChat';
import Reports from './pages/Reports';

function Protected({ children }: { children: ReactElement }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/app" element={<Protected><Layout /></Protected>}>
        <Route index element={<Navigate to="/app/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="reports" element={<Reports />} />
        <Route path="borrowers" element={<Borrowers />} />
        <Route path="evidence" element={<EvidenceVault />} />
        <Route path="passport" element={<MoneyIdentityPassport />} />
        <Route path="dna" element={<FinancialDNA />} />
        <Route path="seasonal" element={<SeasonalIntelligence />} />
        <Route path="conflicts" element={<ConflictRadar />} />
        <Route path="scenarios" element={<ScenarioLab />} />
        <Route path="queries" element={<OfficerQueries />} />
        <Route path="voice" element={<VoiceAssistant />} />
        <Route path="knowledge" element={<KnowledgeBasePage />} />
        <Route path="audit" element={<AuditCentre />} />
        <Route path="trace-chat" element={<TraceChat />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}


