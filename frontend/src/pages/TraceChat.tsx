import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getReport, traceChat, getErrorMessage } from '../api';
import { PageHeader } from '../components/ui';
import { Send, FileSearch, ShieldCheck, AlertCircle, Link2 } from 'lucide-react';

type Match = {
  transaction_id: string;
  amount_detected: number;
  amount_display: string;
  text_detected: string;
  source_snippet: string;
  transaction_date: string;
  transaction_reference: string;
  category: string;
  review_status: string;
  confidence: string;
  classification_rationale: string;
  document: { document_name: string; document_id: string; document_type?: string; reference: string; language?: string; processing_status?: string };
  matching_logic: string;
  doubts: string[];
  relationships: { relationship_type: string; confidence: string; verification_status: string; matching_rationale: string; other_transaction_id: string }[];
};

type ChatMsg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  verified?: boolean;
  fallback?: boolean;
  matches?: Match[];
};

const examples = [
  'Where did this ₹10,000 come from?',
  'Which document supports this number?',
  'Show evidence for TXN-',
  'Why is this transaction marked unknown?'
];

export default function TraceChat() {
  const { selectedBorrowerId } = useAuth();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [reportMeta, setReportMeta] = useState<{ docs: number; txns: number; name: string } | null>(null);
  const [err, setErr] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([{
    id: 'welcome',
    role: 'assistant',
    text: 'Ask about a specific amount, transaction, or document. I will answer only using extracted evidence from the uploaded records for this borrower.',
    verified: true,
    matches: []
  }]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setErr('');
    setReportMeta(null);
    setMessages([{ id: 'welcome', role: 'assistant', text: 'Ask about a specific amount, transaction, or document. I will answer only using extracted evidence from the uploaded records for this borrower.', verified: true, matches: [] }]);
    getReport(selectedBorrowerId)
      .then((r: any) => {
        if (cancelled) return;
        setReportMeta({
          docs: (r.documents || []).length,
          txns: (r.transactions || []).length,
          name: r.borrower?.borrower_name || selectedBorrowerId
        });
      })
      .catch((e: any) => { if (!cancelled) setErr(getErrorMessage(e)); });
    return () => { cancelled = true; };
  }, [selectedBorrowerId]);

  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, loading]);

  const ask = async (q?: string) => {
    const text = (q ?? question).trim();
    if (!text || loading) return;
    setQuestion('');
    setErr('');
    const userMsg: ChatMsg = { id: crypto.randomUUID(), role: 'user', text };
    setMessages(m => [...m, userMsg]);
    setLoading(true);
    try {
      const res = await traceChat(selectedBorrowerId, text);
      const msg: ChatMsg = {
        id: crypto.randomUUID(),
        role: 'assistant',
        text: res.answer || "I can't confirm this from the uploaded records.",
        verified: !!res.verified,
        fallback: !!res.fallback,
        matches: res.matches || []
      };
      setMessages(m => [...m, msg]);
    } catch (e: any) {
      setMessages(m => [...m, { id: crypto.randomUUID(), role: 'assistant', text: getErrorMessage(e), verified: false, fallback: true, matches: [] }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Traceability Chat"
        subtitle="Ask where an amount came from or which document supports a number. Answers are based only on extracted evidence for the selected borrower."
      />

      {err && <div style={{ marginBottom: 16, padding: 12, borderRadius: 10, background: '#FBF3F3', border: '1px solid #EDDCDC', color: '#8A5A5A', fontSize: 13 }}>{err}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: 20, alignItems: 'start' }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #E8E8E4', background: '#FAFAF7', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#5F6763', fontSize: 13 }}>
              <ShieldCheck size={16} color="#6F8A74" />
              <span>Evidence-only answers. No guessing.</span>
            </div>
            <div style={{ fontSize: 12, color: '#6B716D' }}>
              {reportMeta ? `${reportMeta.name} · ${reportMeta.docs} document(s) · ${reportMeta.txns} transaction(s)` : 'Loading case context...'}
            </div>
          </div>

          <div ref={listRef} style={{ padding: 18, minHeight: 360, maxHeight: 560, overflowY: 'auto', background: '#FFFFFF' }}>
            {messages.map((m) => (
              <div key={m.id} style={{ marginBottom: 16, display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                <div style={{ maxWidth: m.role === 'user' ? '78%' : '100%', width: m.role === 'assistant' ? '100%' : undefined }}>
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: m.role === 'user' ? '#EEF3EE' : '#FAFAF7',
                    border: '1px solid ' + (m.role === 'user' ? '#DCE6DD' : '#E8E8E4'),
                    color: '#292D2A',
                    fontSize: 14,
                    lineHeight: 1.75,
                    whiteSpace: 'pre-wrap'
                  }}>
                    {m.role === 'assistant' && m.fallback && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#8A6A3D', fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
                        <AlertCircle size={14} /> Could not confirm from records
                      </div>
                    )}
                    <div>{m.text}</div>
                  </div>

                  {m.role === 'assistant' && m.matches && m.matches.length > 0 && (
                    <div style={{ marginTop: 12, display: 'grid', gap: 12 }}>
                      {m.matches.map((match) => (
                        <div key={match.transaction_id} className="card" style={{ padding: 16, borderRadius: 14 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                            <div>
                              <div style={{ fontSize: 12, color: '#6B716D', fontWeight: 600 }}>Transaction {match.transaction_id}</div>
                              <div style={{ fontSize: 20, fontWeight: 700, color: '#292D2A', marginTop: 4 }}>{match.amount_display}</div>
                            </div>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                              <span className="badge" style={{ background: '#F5F5F2', color: '#5F6763', border: '1px solid #E3E3DF' }}>{match.category}</span>
                              <span className="badge" style={{ background: match.confidence === 'High' ? '#EEF3EE' : match.confidence === 'Medium' ? '#F8F3E8' : '#FBF3F3', color: match.confidence === 'High' ? '#5F7A64' : match.confidence === 'Medium' ? '#8A6A3D' : '#9A5F5F', border: '1px solid #E8E8E4' }}>Confidence: {match.confidence}</span>
                              <span className="badge" style={{ background: '#F5F5F2', color: '#5F6763', border: '1px solid #E3E3DF' }}>{match.review_status}</span>
                            </div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                            <div style={{ padding: 12, background: '#FAFAF7', borderRadius: 10, border: '1px solid #EFEFED' }}>
                              <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, marginBottom: 6 }}>Document name</div>
                              <div style={{ fontSize: 13, color: '#292D2A', lineHeight: 1.7 }}>{match.document?.document_name || '(not available)'}</div>
                              <div style={{ fontSize: 12, color: '#7A817D', marginTop: 4 }}>{match.document?.document_id || ''}</div>
                            </div>
                            <div style={{ padding: 12, background: '#FAFAF7', borderRadius: 10, border: '1px solid #EFEFED' }}>
                              <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, marginBottom: 6 }}>Page / image reference</div>
                              <div style={{ fontSize: 13, color: '#292D2A', lineHeight: 1.7 }}>{match.document?.reference || 'No reference available.'}</div>
                            </div>
                            <div style={{ padding: 12, background: '#FAFAF7', borderRadius: 10, border: '1px solid #EFEFED' }}>
                              <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, marginBottom: 6 }}>Text / amount detected</div>
                              <div style={{ fontSize: 13, color: '#292D2A', lineHeight: 1.7 }}><strong style={{ fontWeight: 600 }}>Amount:</strong> {match.amount_display}</div>
                              <div style={{ fontSize: 13, color: '#292D2A', lineHeight: 1.7, marginTop: 4 }}><strong style={{ fontWeight: 600 }}>Text:</strong> {match.text_detected || '(no description)'}</div>
                              {match.source_snippet && <div style={{ fontSize: 12, color: '#6B716D', lineHeight: 1.7, marginTop: 6 }}><strong style={{ fontWeight: 600 }}>Source snippet:</strong> {match.source_snippet}</div>}
                            </div>
                            <div style={{ padding: 12, background: '#FAFAF7', borderRadius: 10, border: '1px solid #EFEFED' }}>
                              <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, marginBottom: 6 }}>Matching logic</div>
                              <div style={{ fontSize: 13, color: '#292D2A', lineHeight: 1.7 }}>{match.matching_logic || 'Matched from extracted records.'}</div>
                              {match.transaction_date && <div style={{ fontSize: 12, color: '#6B716D', marginTop: 6 }}>Date: {match.transaction_date}{match.transaction_reference ? ` · Ref: ${match.transaction_reference}` : ''}</div>}
                            </div>
                          </div>

                          <div style={{ marginTop: 12, padding: 12, background: '#FBFBF8', borderRadius: 10, border: '1px solid #EFEFED' }}>
                            <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, marginBottom: 6 }}>Confidence / doubts</div>
                            {match.doubts && match.doubts.length > 0 ? (
                              <ul style={{ margin: 0, paddingLeft: 18, color: '#5F6763', fontSize: 13, lineHeight: 1.75 }}>
                                {match.doubts.map((d, i) => <li key={i}>{d}</li>)}
                              </ul>
                            ) : (
                              <div style={{ fontSize: 13, color: '#5F7A64' }}>No major doubts flagged. Record is marked as supported with high confidence.</div>
                            )}
                            {match.classification_rationale && <div style={{ fontSize: 12, color: '#7A817D', marginTop: 8, lineHeight: 1.7 }}><strong style={{ fontWeight: 600 }}>Classification rationale:</strong> {match.classification_rationale}</div>}
                          </div>

                          {match.relationships && match.relationships.length > 0 && (
                            <div style={{ marginTop: 12, padding: 12, background: '#FAFAF7', borderRadius: 10, border: '1px solid #EFEFED' }}>
                              <div style={{ fontSize: 11, color: '#6B716D', fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}><Link2 size={13} /> Related evidence links</div>
                              <div style={{ display: 'grid', gap: 6 }}>
                                {match.relationships.map((r, i) => (
                                  <div key={i} style={{ fontSize: 12, color: '#5F6763', lineHeight: 1.7 }}>
                                    {r.relationship_type} with {r.other_transaction_id} ({r.verification_status}, {r.confidence} confidence): {r.matching_rationale}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: 16 }}>
                <div style={{ padding: '12px 14px', borderRadius: 14, background: '#FAFAF7', border: '1px solid #E8E8E4', color: '#6B716D', fontSize: 14 }}>
                  Checking uploaded records...
                </div>
              </div>
            )}
          </div>

          <div style={{ padding: 16, borderTop: '1px solid #E8E8E4', background: '#FFFFFF' }}>
            <form onSubmit={(e) => { e.preventDefault(); ask(); }} style={{ display: 'flex', gap: 10 }}>
              <input
                className="input"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask: Where did this ₹10,000 come from?"
                aria-label="Ask a traceability question"
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn-primary" disabled={loading || !question.trim()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, opacity: loading || !question.trim() ? 0.7 : 1 }}>
                <Send size={15} /> Ask
              </button>
            </form>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card" style={{ padding: 18 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#292D2A', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}><FileSearch size={16} color="#6F8A74" /> How to ask</div>
            <div style={{ fontSize: 13, color: '#6B716D', lineHeight: 1.75 }}>
              Ask about a specific amount, transaction ID, or document. The answer will include the source document, detected text/amount, matching logic, and confidence or doubts.
            </div>
            <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
              {examples.map((ex) => (
                <button key={ex} type="button" onClick={() => ask(ex)} className="btn-secondary" style={{ textAlign: 'left', padding: '10px 12px', fontSize: 12, fontWeight: 500, lineHeight: 1.6 }}>
                  {ex}
                </button>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: 18 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#292D2A', marginBottom: 8 }}>Evidence rule</div>
            <div style={{ fontSize: 13, color: '#6B716D', lineHeight: 1.75 }}>
              This chat uses only extracted records already stored in the system. If a value cannot be verified from uploaded records, it will clearly say: <span style={{ color: '#5F6763' }}>"I can't confirm from the uploaded records."</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

