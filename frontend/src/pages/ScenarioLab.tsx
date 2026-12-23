import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getTransactions, getScenarios, createScenario, getErrorMessage } from '../api';
import { PageHeader, money, StatusBadge, CategoryBadge, Empty } from '../components/ui';
import { Save } from 'lucide-react';

function compute(txns: any[], excluded: Set<string>) {
  let inflow=0,outflow=0,unknown=0, count=0;
  for (const t of txns) {
    if (excluded.has(t.transaction_id)) continue;
    const amt = Number(t.amount)||0;
    count++;
    if (t.transaction_category === 'UNKNOWN') unknown += amt;
    else if (t.transaction_category === 'EXPENSE') outflow += amt;
    else inflow += amt;
  }
  return { total_inflow: inflow, total_outflow: outflow, total_unknown_amounts: unknown, net_observed_cash_movement: inflow-outflow, transaction_count: count };
}

export default function ScenarioLab() {
  const { selectedBorrowerId } = useAuth();
  const [txns, setTxns] = useState<any[]>([]);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [name, setName] = useState('Scenario A - Exclude uncertain items');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => {
    getTransactions(selectedBorrowerId).then(setTxns).catch(e=>setErr(getErrorMessage(e)));
    getScenarios(selectedBorrowerId).then(setScenarios).catch(()=>{});
  };
  useEffect(() => { load(); setExcluded(new Set()); }, [selectedBorrowerId]);

  const baseline = useMemo(() => compute(txns, new Set()), [txns]);
  const scenario = useMemo(() => compute(txns, excluded), [txns, excluded]);

  const toggle = (id: string) => {
    setExcluded(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  const save = async () => {
    setErr(''); setMsg('');
    try {
      await createScenario({ borrower_id: selectedBorrowerId, scenario_name: name, included_transaction_ids: txns.filter(t=>!excluded.has(t.transaction_id)).map(t=>t.transaction_id), excluded_transaction_ids: Array.from(excluded) });
      setMsg('Scenario saved as hypothetical/unverified.');
      getScenarios(selectedBorrowerId).then(setScenarios);
    } catch(e:any){ setErr(getErrorMessage(e)); }
  };

  const diff = {
    inflow: scenario.total_inflow - baseline.total_inflow,
    outflow: scenario.total_outflow - baseline.total_outflow,
    unknown: scenario.total_unknown_amounts - baseline.total_unknown_amounts,
    net: scenario.net_observed_cash_movement - baseline.net_observed_cash_movement,
  };
  const fmtDiff = (v:number) => (v > 0 ? '+' : '') + money(v);

  return (
    <div>
      <PageHeader title="What-If Scenario Laboratory" subtitle={`Compare hypothetical interpretations for ${selectedBorrowerId}. Original extracted data is never modified.`} />
      {msg && <div style={{ marginBottom: 12, color: '#5F7A64', fontSize: 13 }}>{msg}</div>}
      {err && <div style={{ marginBottom: 12, color: '#A65F5F', fontSize: 13 }}>{err}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Select Transactions to Exclude (Hypothetical)</h3>
            <div style={{ color: '#6B716D', fontSize: 12 }}>{excluded.size} excluded</div>
          </div>
          <div className="table-wrap" style={{ maxHeight: 420, overflow: 'auto' }}>
            <table>
              <thead><tr><th>Use</th><th>Txn</th><th>Date</th><th>Amount</th><th>Category</th><th>Status</th></tr></thead>
              <tbody>
                {txns.map(t => {
                  const inc = !excluded.has(t.transaction_id);
                  return (
                    <tr key={t.transaction_id} style={{ opacity: inc ? 1 : 0.5 }}>
                      <td><input type="checkbox" checked={inc} onChange={() => toggle(t.transaction_id)} style={{accentColor:'#829783'}} /></td>
                      <td style={{ color: '#829783', fontSize: 12 }}>{t.transaction_id}</td>
                      <td style={{ fontSize: 12, color: '#6B716D' }}>{t.transaction_date}</td>
                      <td style={{ fontWeight: 600 }}>{money(t.amount)}</td>
                      <td><CategoryBadge category={t.transaction_category} /></td>
                      <td><StatusBadge status={t.review_status} /></td>
                    </tr>
                  );
                })}
                {txns.length === 0 && <tr><td colSpan={6}><Empty text="No transactions available." /></td></tr>}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 14, display: 'flex', gap: 10 }}>
            <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Scenario name" />
            <button className="btn-primary" onClick={save} style={{ whiteSpace: 'nowrap' }}><span style={{display:'inline-flex',alignItems:'center',gap:8}}><Save size={15}/>Save Scenario</span></button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Side-by-Side Comparison</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Metric</th><th>Baseline (All)</th><th>Scenario</th><th>Difference</th></tr></thead>
                <tbody>
                  {[
                    ['Total Inflow', baseline.total_inflow, scenario.total_inflow, diff.inflow, '#6F8F72'],
                    ['Total Outflow', baseline.total_outflow, scenario.total_outflow, diff.outflow, '#7C8B8A'],
                    ['Unknown (separate)', baseline.total_unknown_amounts, scenario.total_unknown_amounts, diff.unknown, '#C9A46A'],
                    ['Net Observed', baseline.net_observed_cash_movement, scenario.net_observed_cash_movement, diff.net, '#7A8C82'],
                    ['Txn Count', baseline.transaction_count, scenario.transaction_count, scenario.transaction_count - baseline.transaction_count, '#6B716D'],
                  ].map((r: any) => (
                    <tr key={r[0]}>
                      <td style={{ color: '#5F6763' }}>{r[0]}</td>
                      <td style={{ fontWeight: 600 }}>{typeof r[1] === 'number' && r[0] !== 'Txn Count' ? money(r[1]) : r[1]}</td>
                      <td style={{ fontWeight: 600 }}>{typeof r[2] === 'number' && r[0] !== 'Txn Count' ? money(r[2]) : r[2]}</td>
                      <td style={{ color: r[3] === 0 ? '#6B716D' : r[4], fontWeight: 700 }}>{typeof r[3] === 'number' && r[0] !== 'Txn Count' ? fmtDiff(r[3]) : (r[3] > 0 ? `+${r[3]}` : r[3])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: '#F3F4F2', border: '1px solid rgba(124,58,237,0.25)', color: '#6D28D9', fontSize: 12, lineHeight: 1.7 }}>
              <strong>Hypothetical & unverified.</strong> This comparison does not modify original extracted records. Officer review is required before using any interpretation.
            </div>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Saved Scenarios</h3>
            {scenarios.length === 0 ? <div style={{ color: '#6B716D', fontSize: 13 }}>No saved scenarios yet.</div> :
              scenarios.map((s: any) => {
                let totals: any = {};
                try { totals = JSON.parse(s.calculated_totals || '{}'); } catch {}
                return (
                  <div key={s.scenario_id} style={{ padding: 10, background: '#F3F3F0', borderRadius: 10, border: '1px solid #E8E8E4', marginBottom: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ fontWeight: 600, fontSize: 13 }}>{s.scenario_name}</span><StatusBadge status={s.verification_status} /></div>
                    <div style={{ color: '#6B716D', fontSize: 11, marginTop: 4 }}>Net: {money(totals.net_observed_cash_movement || 0)} • Unknown: {money(totals.total_unknown_amounts || 0)} • Excluded: {(s.excluded_transaction_ids||'').split(',').filter(Boolean).length}</div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
}


