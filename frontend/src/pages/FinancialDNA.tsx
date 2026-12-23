import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getTransactions, getRelationships, getDocuments, getErrorMessage } from '../api';
import { PageHeader, StatusBadge, CategoryBadge, money, Empty } from '../components/ui';
import { ReactFlow, Background, Controls, MiniMap, type Node, type Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

const catColor: Record<string,string> = {
  BUSINESS_REVENUE:'#7A8C82', AGRICULTURE_OR_LIVELIHOOD_RECEIPT:'#6F8F72', FAMILY_OR_OWN_TRANSFER:'#6F8F72',
  SUBSIDY_OR_BENEFIT:'#829783', LOAN_OR_ADVANCE:'#C9A46A', ASSET_SALE:'#C9A46A', EXPENSE:'#C97C7C', UNKNOWN:'#6B716D'
};

export default function FinancialDNA() {
  const { selectedBorrowerId } = useAuth();
  const [txns, setTxns] = useState<any[]>([]);
  const [rels, setRels] = useState<any[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([getTransactions(selectedBorrowerId), getRelationships(selectedBorrowerId), getDocuments(selectedBorrowerId)])
      .then(([t, r, d]) => { setTxns(t); setRels(r); setDocs(d); })
      .catch(e => setErr(getErrorMessage(e)));
  }, [selectedBorrowerId]);

  const { nodes, edges } = useMemo(() => {
    // Build nodes: documents on left, transactions in middle-right
    const docNodes: Node[] = docs.map((d: any, i: number) => ({
      id: `doc-${d.document_id}`,
      position: { x: 40, y: i * 130 + 40 },
      data: { label: (<div style={{fontSize:11}}><div style={{fontWeight:700,color:'#829783'}}>{d.document_id}</div><div style={{color:'#5F6763'}}>{d.document_name.slice(0,22)}</div><div style={{color:'#6B716D'}}>{d.document_type}</div></div>) },
      style: { background: '#F3F3F0', border: '1px solid #829783', color: '#292D2A', borderRadius: 12, padding: 10, width: 190 },
    }));

    const txnNodes: Node[] = txns.map((t: any, i: number) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const color = catColor[t.transaction_category] || '#6B716D';
      return {
        id: t.transaction_id,
        position: { x: 320 + col * 260, y: 30 + row * 140 },
        data: { label: (
          <div style={{fontSize:11}}>
            <div style={{display:'flex',justifyContent:'space-between',gap:8}}><span style={{fontWeight:700,color}}>{t.transaction_id}</span><span style={{color:'#6B716D'}}>{t.transaction_date?.slice(5)}</span></div>
            <div style={{fontWeight:700,color:'#292D2A',marginTop:2}}>₹{Number(t.amount).toLocaleString('en-IN')}</div>
            <div style={{color:'#5F6763',marginTop:2}}>{(t.description||'').slice(0,28)}</div>
            <div style={{color,marginTop:4,fontSize:10}}>{t.transaction_category}</div>
          </div>
        )},
        style: { background: '#FFFFFF', border: `1px solid ${color}88`, color: '#292D2A', borderRadius: 12, padding: 10, width: 220, boxShadow: selected?.transaction_id === t.transaction_id ? `0 0 0 2px ${color}` : 'none' },
      };
    });

    const docEdges: Edge[] = txns.map((t: any) => ({
      id: `e-doc-${t.transaction_id}`,
      source: `doc-${t.document_id}`,
      target: t.transaction_id,
      style: { stroke: '#3E4541' },
      animated: false,
      type: 'smoothstep',
    })).filter(e => docs.some((d:any) => `doc-${d.document_id}` === e.source));

    const relEdges: Edge[] = rels.map((r: any, i: number) => {
      const color = r.relationship_type === 'POSSIBLE_DUPLICATE' ? '#C9A46A' : r.relationship_type === 'OWN_ACCOUNT_TRANSFER' ? '#7C8B8A' : r.relationship_type === 'SPLIT_INSTALMENT' ? '#C97C7C' : '#6F8F72';
      return {
        id: `rel-${i}-${r.relationship_id}`,
        source: r.source_transaction_id,
        target: r.related_transaction_id,
        label: r.relationship_type.replace(/_/g, ' '),
        animated: r.verification_status === 'Needs Review',
        style: { stroke: color, strokeWidth: 2 },
        labelStyle: { fill: color, fontSize: 10, fontWeight: 600 },
        labelBgStyle: { fill: '#FFFFFF', fillOpacity: 0.9 },
        labelBgPadding: [4, 2] as [number, number],
      };
    });

    return { nodes: [...docNodes, ...txnNodes], edges: [...docEdges, ...relEdges] };
  }, [txns, rels, docs, selected]);

  return (
    <div>
      <PageHeader title="Financial DNA" subtitle={`Interactive relationship graph for ${selectedBorrowerId}. Connects documents, transactions, duplicates and transfers.`} />
      {err && <div style={{ marginBottom: 12, color: '#A65F5F' }}>{err}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr', gap: 20 }}>
        <div className="card" style={{ padding: 10, height: 620 }}>
          {txns.length === 0 ? <Empty text="No transactions to visualize yet. Upload and extract documents first." /> : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              onNodeClick={(_, node) => {
                const t = txns.find((x:any) => x.transaction_id === node.id);
                setSelected(t || null);
              }}
              style={{ background: '#F8F8F5', borderRadius: 12 }}
            >
              <Background color="#E8E8E4" gap={22} />
              <MiniMap nodeColor={(n) => {
                const t = txns.find((x:any) => x.transaction_id === n.id);
                return t ? (catColor[t.transaction_category] || '#6B716D') : '#829783';
              }} maskColor="rgba(248,250,252,0.85)" />
              <Controls />
            </ReactFlow>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ padding: 16 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Selected Node</h3>
            {selected ? (
              <div style={{ fontSize: 13 }}>
                <div style={{ color: '#829783', fontWeight: 700 }}>{selected.transaction_id}</div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{money(selected.amount)}</div>
                <div style={{ color: '#6B716D', marginTop: 4 }}>{selected.transaction_date} • {selected.document_id}</div>
                <div style={{ marginTop: 10, color: '#3E4541' }}>{selected.description}</div>
                <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <CategoryBadge category={selected.transaction_category} />
                  <StatusBadge status={selected.review_status} />
                </div>
                <div style={{ marginTop: 10, color: '#6B716D', fontSize: 12, lineHeight: 1.6 }}><strong style={{color:'#5F6763'}}>Rationale:</strong> {selected.classification_rationale}</div>
                <div style={{ marginTop: 8, color: '#6B716D', fontSize: 11 }}><strong>Source:</strong> {selected.source_snippet}</div>
              </div>
            ) : <div style={{ color: '#6B716D', fontSize: 13 }}>Click a transaction node to inspect evidence.</div>}
          </div>

          <div className="card" style={{ padding: 16, flex: 1, overflow: 'auto' }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Relationships ({rels.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {rels.map((r: any) => (
                <div key={r.relationship_id} style={{ padding: 10, background: '#F3F3F0', borderRadius: 10, border: '1px solid #E8E8E4' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: r.relationship_type === 'POSSIBLE_DUPLICATE' ? '#C9A46A' : '#7C8B8A' }}>{r.relationship_type}</span>
                    <StatusBadge status={r.verification_status} />
                  </div>
                  <div style={{ fontSize: 12, color: '#5F6763', marginTop: 6 }}>{r.source_transaction_id} ↔ {r.related_transaction_id}</div>
                  <div style={{ fontSize: 11, color: '#6B716D', marginTop: 4, lineHeight: 1.5 }}>{r.matching_rationale}</div>
                </div>
              ))}
              {rels.length === 0 && <div style={{ color: '#6B716D', fontSize: 13 }}>No relationships detected.</div>}
            </div>
          </div>
        </div>
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: '#6B716D' }}>
        <span><span style={{color:'#C9A46A'}}>●</span> Possible duplicate</span>
        <span><span style={{color:'#7C8B8A'}}>●</span> Own-account transfer</span>
        <span><span style={{color:'#6F8F72'}}>●</span> Supporting evidence</span>
        <span><span style={{color:'#C97C7C'}}>●</span> Split instalment</span>
        <span style={{marginLeft:'auto'}}>Dashed/animated edges = Needs Review</span>
      </div>
    </div>
  );
}


