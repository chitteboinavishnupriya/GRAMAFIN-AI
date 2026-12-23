import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { postVoiceClarification, getTransactions, getErrorMessage } from '../api';
import { PageHeader } from '../components/ui';
import { Mic, MicOff, Save, Info } from 'lucide-react';

export default function VoiceAssistant() {
  const { selectedBorrowerId } = useAuth();
  const [txns, setTxns] = useState<any[]>([]);
  const [txnId, setTxnId] = useState('');
  const [language, setLanguage] = useState('te-IN');
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const recognitionRef = useRef<any>(null);

  useEffect(() => { getTransactions(selectedBorrowerId).then(setTxns).catch(()=>{}); }, [selectedBorrowerId]);
  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setSupported(false); return; }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event: any) => {
      let final = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) final += r[0].transcript + ' ';
      }
      if (final) setText(prev => (prev + ' ' + final).trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
  }, []);

  const toggle = () => {
    const rec = recognitionRef.current;
    if (!rec) return;
    if (listening) { rec.stop(); setListening(false); }
    else {
      try {
        rec.lang = language;
        rec.start();
        setListening(true);
        setErr('');
      } catch (e: any) { setErr('Could not start speech recognition. ' + (e?.message||'')); }
    }
  };

  const save = async () => {
    if (!text.trim()) { setErr('Please enter or record a clarification first.'); return; }
    setErr(''); setMsg('');
    try {
      const fd = new FormData();
      fd.append('borrower_id', selectedBorrowerId);
      fd.append('transaction_id', txnId);
      fd.append('text', text);
      fd.append('language', language === 'te-IN' ? 'Telugu' : 'English');
      const res = await postVoiceClarification(fd);
      setMsg(res.message);
      setText('');
    } catch(e:any) { setErr(getErrorMessage(e)); }
  };

  return (
    <div>
      <PageHeader title="Telugu Voice-to-Evidence" subtitle={`Capture borrower clarification for ${selectedBorrowerId}. Spoken explanations are stored as applicant declarations and are NOT auto-verified.`} />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div className="card" style={{ padding: 22 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Record / Enter Clarification</h3>

          {!supported && (
            <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, background: '#FAF6EF', border: '1px solid #EADFCA', color: '#8A6A3D', fontSize: 12 }}>
              Browser speech recognition is not available. You can still type the clarification manually below.
            </div>
          )}

          <label className="label">Language</label>
          <select className="input" value={language} onChange={e => setLanguage(e.target.value)} style={{ marginBottom: 14 }}>
            <option value="te-IN">Telugu (te-IN)</option>
            <option value="en-IN">English (en-IN)</option>
          </select>

          <label className="label">Link to Transaction (optional)</label>
          <select className="input" value={txnId} onChange={e => setTxnId(e.target.value)} style={{ marginBottom: 14 }}>
            <option value="">— No specific transaction —</option>
            {txns.map((t:any) => <option key={t.transaction_id} value={t.transaction_id}>{t.transaction_id} • {t.transaction_date} • ₹{t.amount} • {t.description.slice(0,30)}</option>)}
          </select>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
            <button onClick={toggle} disabled={!supported} className={listening ? 'btn-primary' : 'btn-secondary'} style={{ display:'inline-flex', alignItems:'center', gap:8, background: listening ? '#A65F5F' : '#829783', color: 'white', border: 'none', boxShadow: 'none' }}>
              {listening ? <><MicOff size={16}/>Stop Recording</> : <><Mic size={16}/>Start Recording</>}
            </button>
            {listening && <span style={{ color: '#A65F5F', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 99, background: '#C97C7C' }} /> Listening...</span>}
          </div>

          <label className="label">Transcript / Clarification Text (editable)</label>
          <textarea className="input" rows={7} value={text} onChange={e => setText(e.target.value)} placeholder="Record or type the borrower's explanation here..." style={{ marginBottom: 14, lineHeight: 1.8, fontSize: 15, background: '#FFFFFF' }} />

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-primary" onClick={save}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><Save size={15}/>Save as Applicant Declaration</span></button>
            <button className="btn-secondary" onClick={() => setText('')}>Clear</button>
          </div>

          {msg && <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: '#F2F5F2', border: '1px solid #D2DDD3', color: '#5F7A64', fontSize: 12 }}>{msg}</div>}
          {err && <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: '#FBF3F3', border: '1px solid #EDDCDC', color: '#A65F5F', fontSize: 12 }}>{err}</div>}
        </div>

        <div className="card" style={{ padding: 22 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, marginBottom: 14 }}>How this works (Safely)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { title: 'Speech-to-text capture', desc: 'Uses browser speech recognition when available. Telugu (te-IN) and English (en-IN) can be selected. Manual typing is always available.' },
              { title: 'Original statement preserved', desc: 'The transcript is saved as entered. Officers can edit transcription mistakes before saving.' },
              { title: 'Labeled as applicant declaration', desc: 'Saved clarifications are marked as unverified applicant declarations, not independently verified evidence.' },
              { title: 'Linked to a transaction', desc: 'Optionally link the clarification to a specific transaction ID so the officer can review context.' },
              { title: 'No automatic truth assumption', desc: 'The system never treats spoken explanations as confirmed proof. Supporting documents may still be required.' },
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, padding: 12, background: '#F3F3F0', borderRadius: 10, border: '1px solid #E8E8E4' }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: '#EEF3EE', color: '#829783', display:'flex', alignItems:'center', justifyContent:'center', fontWeight: 700, fontSize: 12, flexShrink: 0 }}>{i+1}</div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{item.title}</div>
                  <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4, lineHeight: 1.6 }}>{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 16, padding: 12, borderRadius: 10, background: '#FAF6EF', border: '1px solid #EADFCA', color: '#8A6A3D', fontSize: 12, lineHeight: 1.7 }}>
            <Info size={14} style={{ display:'inline', verticalAlign:'middle', marginRight:6 }}/>
            Example: Borrower says "ఈ ₹5000 పండిన పంట అమ్మగా వచ్చిన డబ్బు" (This ₹5000 is from crop sale). The officer can save it as a declaration linked to the unknown transaction and still request supporting evidence.
          </div>
        </div>
      </div>
    </div>
  );
}



