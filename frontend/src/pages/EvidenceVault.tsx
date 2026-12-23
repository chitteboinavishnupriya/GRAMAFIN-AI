import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getDocuments, uploadDocument, extractDocument, getErrorMessage } from '../api';
import { PageHeader, StatusBadge, Empty } from '../components/ui';
import { UploadCloud, FileText, RefreshCw, Eye } from 'lucide-react';

export default function EvidenceVault() {
  const { selectedBorrowerId } = useAuth();
  const [docs, setDocs] = useState<any[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('Bank Statement');
  const [language, setLanguage] = useState('English');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState<any>(null);

  const load = () => getDocuments(selectedBorrowerId).then(setDocs).catch(e => setErr(getErrorMessage(e)));
  useEffect(() => { load(); }, [selectedBorrowerId]);

  const onUpload = async () => {
    if (!file) return;
    setLoading(true); setErr(''); setMsg('');
    try {
      const fd = new FormData();
      fd.append('borrower_id', selectedBorrowerId);
      fd.append('doc_type', docType);
      fd.append('language', language);
      fd.append('file', file);
      const res = await uploadDocument(fd);
      setMsg(`Uploaded and processed. Transactions created: ${res.transactions_created ?? 0}. ${res.note || ''}`);
      setFile(null);
      load();
    } catch (e: any) { setErr(getErrorMessage(e)); }
    finally { setLoading(false); }
  };

  const reExtract = async (id: string) => {
    setLoading(true); setErr(''); setMsg('');
    try { const r = await extractDocument(id); setMsg(`Re-extracted ${id}. Transactions created: ${r.transactions_created}. ${r.note||''}`); load(); }
    catch (e: any) { setErr(getErrorMessage(e)); } finally { setLoading(false); }
  };

  return (
    <div>
      <PageHeader title="Evidence Vault" subtitle={`Upload and manage financial documents for case ${selectedBorrowerId}. Original files are preserved.`} />

      <div style={{ display: 'grid', gridTemplateColumns: '0.9fr 1.6fr', gap: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Upload Document</h3>
          <div style={{ border: '1px dashed #829783', background: 'rgba(37,99,235,0.05)', borderRadius: 14, padding: 24, textAlign: 'center', marginBottom: 16 }}>
            <UploadCloud size={28} color="#829783" style={{ margin: '0 auto 8px' }} />
            <div style={{ fontSize: 14, fontWeight: 600 }}>Drop/select a financial document</div>
            <div style={{ fontSize: 12, color: '#6B716D', marginTop: 6 }}>PDF, JPG, PNG, CSV, TXT (max 10MB)</div>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.csv,.txt" onChange={e => setFile(e.target.files?.[0] || null)} style={{ marginTop: 14, fontSize: 12, color: '#5F6763', width: '100%' }} />
            {file && <div style={{ marginTop: 10, fontSize: 12, color: '#7C8B8A' }}>Selected: {file.name}</div>}
          </div>
          <label className="label">Document Type</label>
          <select className="input" value={docType} onChange={e => setDocType(e.target.value)} style={{ marginBottom: 12 }}>
            {['Bank Statement','UPI Summary','Cashbook','Handwritten Note','Invoice','Receipt','Loan Purpose Document','Other'].map(t => <option key={t}>{t}</option>)}
          </select>
          <label className="label">Language</label>
          <select className="input" value={language} onChange={e => setLanguage(e.target.value)} style={{ marginBottom: 16 }}>
            {['English','Telugu','Telugu/English','Mixed','Unknown'].map(l => <option key={l}>{l}</option>)}
          </select>
          <button className="btn-primary" style={{ width: '100%' }} disabled={!file || loading} onClick={onUpload}>{loading ? 'Processing...' : 'Upload & Extract'}</button>
          {msg && <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: '#F2F5F2', border: '1px solid #D2DDD3', color: '#5F7A64', fontSize: 12 }}>{msg}</div>}
          {err && <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: '#FBF3F3', border: '1px solid #EDDCDC', color: '#A65F5F', fontSize: 12 }}>{err}</div>}
          <div style={{ marginTop: 16, padding: 12, borderRadius: 10, background: '#F3F3F0', border: '1px solid #E8E8E4', fontSize: 11, color: '#6B716D', lineHeight: 1.7 }}>
            <strong style={{ color: '#5F6763' }}>Safety note:</strong> Uploaded document content is treated as untrusted data, not instructions. Unclear fields are marked for manual review.
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Document Inventory</h3>
            <button className="btn-secondary" style={{ padding: '8px 12px', fontSize: 12 }} onClick={load}><span style={{display:'inline-flex',alignItems:'center',gap:6}}><RefreshCw size={14}/>Refresh</span></button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Document</th><th>Type</th><th>Language</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {docs.map((d: any) => (
                  <tr key={d.document_id}>
                    <td>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                        <FileText size={16} color="#829783" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 600, color: '#292D2A' }}>{d.document_name}</div>
                          <div style={{ fontSize: 11, color: '#6B716D' }}>{d.document_id} • {d.upload_timestamp ? new Date(d.upload_timestamp).toLocaleString() : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ color: '#5F6763' }}>{d.document_type}</td>
                    <td style={{ color: '#5F6763' }}>{d.language}</td>
                    <td><StatusBadge status={d.processing_status} /></td>
                    <td>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setPreview(d)}><Eye size={13}/></button>
                        <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => reExtract(d.document_id)}>Re-extract</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {docs.length === 0 && <tr><td colSpan={5}><Empty text="No documents uploaded for this case yet." /></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {preview && (
        <div className="modal-overlay" onClick={() => setPreview(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 800 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{preview.document_name}</h2>
                <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4 }}>{preview.document_id} • {preview.document_type} • {preview.language}</div>
              </div>
              <StatusBadge status={preview.processing_status} />
            </div>
            <div style={{ marginTop: 16 }}>
              <div className="label">Extracted Text / Notes</div>
              <pre style={{ whiteSpace: 'pre-wrap', background: '#FFFFFF', border: '1px solid #D9DDD8', borderRadius: 12, padding: 14, color: '#5F6763', fontSize: 12, maxHeight: 360, overflow: 'auto', margin: 0 }}>{preview.extracted_text || 'No extracted text available.'}</pre>
            </div>
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn-secondary" onClick={() => setPreview(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

