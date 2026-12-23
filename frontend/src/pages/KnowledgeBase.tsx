import { useEffect, useState } from 'react';
import { getKnowledge, getErrorMessage } from '../api';
import { PageHeader, StatusBadge, Empty } from '../components/ui';
import { BookOpen, Shield } from 'lucide-react';

export default function KnowledgeBasePage() {
  const [rows, setRows] = useState<any[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => { getKnowledge().then(setRows).catch(e => setErr(getErrorMessage(e))); }, []);

  return (
    <div>
      <PageHeader title="Knowledge Base (RAG)" subtitle="Versioned rules used for evidence-based explanations. Every rule explanation must cite document name, version, and rule ID." />
      {err && <div style={{ color: '#A65F5F', marginBottom: 12 }}>{err}</div>}

      <div style={{ marginBottom: 16, padding: 14, borderRadius: 12, background: '#F2F5F2', border: '1px solid #D2DDD3', color: '#4F6A56', fontSize: 13, lineHeight: 1.7 }}>
        <Shield size={15} style={{ display:'inline', verticalAlign:'middle', marginRight:8 }}/>
        This prototype uses a versioned local knowledge base for transparent rule citations. Active rules are used for guidance; superseded rules are retained for audit history.
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Rule ID</th><th>Document</th><th>Version</th><th>Status</th><th>Content</th></tr></thead>
            <tbody>
              {rows.map((r: any) => (
                <tr key={r.knowledge_id}>
                  <td style={{ color: '#7A8C82', fontWeight: 700 }}>{r.rule_id}</td>
                  <td style={{ color: '#292D2A' }}><div style={{display:'flex',gap:8,alignItems:'center'}}><BookOpen size={14} color="#829783"/>{r.document_name}</div></td>
                  <td style={{ color: '#7C8B8A' }}>v{r.version}</td>
                  <td><StatusBadge status={r.effective_status} /></td>
                  <td style={{ color: '#5F6763', fontSize: 12, lineHeight: 1.7, minWidth: 320 }}>{r.content}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5}><Empty text="No knowledge base entries found." /></td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}


