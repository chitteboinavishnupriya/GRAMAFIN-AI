import React from 'react';

export function money(n: number | string) {
  const num = typeof n === 'string' ? parseFloat(n) : n;
  if (isNaN(num)) return '?0.00';
  return '?' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function StatusBadge({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  let bg = '#F5F5F2', color = '#5F6763', border = '#E3E3DF';
  if (s.includes('support') || s === 'active' || s === 'answered' || s === 'confirmed' || s === 'extracted' || s === 'closed') {
    bg = '#EEF3EE'; color = '#5F7A64'; border = '#D7E3D8';
  } else if (s.includes('needs') || s.includes('review') || s === 'open' || s === 'uploaded' || s === 'processing' || s === 'in review') {
    bg = '#F8F3E8'; color = '#8A6A3D'; border = '#EADFCA';
  } else if (s.includes('unresolved') || s.includes('fail') || s.includes('reject') || s === 'superseded') {
    bg = '#FBF3F3'; color = '#9A5F5F'; border = '#EDDCDC';
  } else if (s.includes('hypothetical')) {
    bg = '#F3F4F2'; color = '#6A746F'; border = '#E2E5E1';
  }
  return <span className="badge" style={{ background: bg, color, border: `1px solid ${border}` }}>{status}</span>;
}

export function CategoryBadge({ category }: { category: string }) {
  const map: Record<string, string> = {
    BUSINESS_REVENUE: '#7A7F72',
    AGRICULTURE_OR_LIVELIHOOD_RECEIPT: '#6F8A74',
    FAMILY_OR_OWN_TRANSFER: '#7C8B8A',
    SUBSIDY_OR_BENEFIT: '#6E8A86',
    LOAN_OR_ADVANCE: '#A68A64',
    ASSET_SALE: '#A07C6A',
    EXPENSE: '#A46F6F',
    UNKNOWN: '#7A817D',
  };
  const color = map[category] || '#7A817D';
  return <span className="badge" style={{ background: `${color}14`, color, border: `1px solid ${color}30` }}>{category}</span>;
}

export function StatCard({ icon, label, value, sub, color = '#829783' }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string; color?: string }) {
  return (
    <div className="stat-card card-hover">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ color: '#6B716D', fontSize: 12, fontWeight: 600, marginBottom: 8, letterSpacing: 0.2 }}>{label}</div>
          <div style={{ color: '#292D2A', fontSize: 30, fontWeight: 700, lineHeight: 1.1 }}>{value}</div>
          {sub && <div style={{ color: '#7A817D', fontSize: 12, marginTop: 8, lineHeight: 1.6 }}>{sub}</div>}
        </div>
        <div style={{ width: 42, height: 42, borderRadius: 12, background: '#F2F5F2', border: '1px solid #E3E8E3', display: 'flex', alignItems: 'center', justifyContent: 'center', color, flexShrink: 0 }}>
          {icon}
        </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, gap: 16, flexWrap: 'wrap' }}>
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {right && <div>{right}</div>}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div style={{ padding: 28, textAlign: 'center', color: '#6B716D', background: '#FAFAF7', border: '1px dashed #DCDDD8', borderRadius: 14, fontSize: 14, lineHeight: 1.7 }}>{text}</div>;
}
