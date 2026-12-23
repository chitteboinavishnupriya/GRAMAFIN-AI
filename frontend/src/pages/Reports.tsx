import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getBorrowers, getReportsAnalytics, downloadReport, getErrorMessage } from '../api';
import { PageHeader, StatCard, StatusBadge, CategoryBadge, money } from '../components/ui';
import { Download, FileSpreadsheet, FileText, Filter, Search, IndianRupee, ArrowLeftRight, BadgeCheck, Clock3, Copy } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, PieChart, Pie, Cell, LineChart, Line } from 'recharts';

const PALETTE = ['#829783', '#A8B8A3', '#C9A46A', '#8FA3A0', '#B28A57', '#A7B89E', '#D7C9A8', '#9A5F5F'];

const CATEGORIES = [
  'BUSINESS_REVENUE',
  'AGRICULTURE_OR_LIVELIHOOD_RECEIPT',
  'FAMILY_OR_OWN_TRANSFER',
  'SUBSIDY_OR_BENEFIT',
  'LOAN_OR_ADVANCE',
  'ASSET_SALE',
  'EXPENSE',
  'UNKNOWN'
];

type Txn = any;

export default function Reports() {
  const { selectedBorrowerId } = useAuth();
  const [borrowers, setBorrowers] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [downloading, setDownloading] = useState<string>('');

  // filters
  const [borrowerId, setBorrowerId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [category, setCategory] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');
  const [q, setQ] = useState('');
  const [trendMode, setTrendMode] = useState<'monthly' | 'yearly'>('monthly');

  // table
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // borrower report selection
  const [reportBorrower, setReportBorrower] = useState<string>(selectedBorrowerId || '');

  useEffect(() => { getBorrowers().then(setBorrowers).catch(() => {}); }, []);
  useEffect(() => { if (selectedBorrowerId && !reportBorrower) setReportBorrower(selectedBorrowerId); }, [selectedBorrowerId, reportBorrower]);

  const load = async (overrides?: any) => {
    setLoading(true); setErr('');
    try {
      const params: any = {};
      const b = overrides && 'borrowerId' in overrides ? overrides.borrowerId : borrowerId;
      const df = overrides && 'dateFrom' in overrides ? overrides.dateFrom : dateFrom;
      const dt = overrides && 'dateTo' in overrides ? overrides.dateTo : dateTo;
      const cat = overrides && 'category' in overrides ? overrides.category : category;
      const rs = overrides && 'reviewStatus' in overrides ? overrides.reviewStatus : reviewStatus;
      const qq = overrides && 'q' in overrides ? overrides.q : q;
      if (b) params.borrower_id = b;
      if (df) params.date_from = df;
      if (dt) params.date_to = dt;
      if (cat) params.category = cat;
      if (rs) params.review_status = rs;
      if ((qq || '').trim()) params.q = (qq || '').trim();
      const res = await getReportsAnalytics(params);
      setData(res);
      setPage(1);
    } catch (e: any) {
      setErr(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* initial */ }, []);

  const filteredTxns: Txn[] = data?.transactions || [];

  const sortedTxns = useMemo(() => {
    const arr = [...filteredTxns];
    arr.sort((a, b) => {
      let av: any; let bv: any;
      if (sortBy === 'amount') { av = Number(a.amount || 0); bv = Number(b.amount || 0); }
      else { av = a.transaction_date || ''; bv = b.transaction_date || ''; }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return arr;
  }, [filteredTxns, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedTxns.length / pageSize));
  const pageTxns = sortedTxns.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [totalPages, page]);

  const monthly = data?.monthly_trends || [];
  const yearly = useMemo(() => {
    const map: Record<string, any> = {};
    for (const m of monthly) {
      const y = (m.period || 'Unknown').slice(0, 4) || 'Unknown';
      if (!map[y]) map[y] = { period: y, income: 0, expenses: 0, count: 0 };
      map[y].income += Number(m.income || 0);
      map[y].expenses += Number(m.expenses || 0);
      map[y].count += Number(m.count || 0);
    }
    return Object.values(map).map((v: any) => ({ ...v, income: +v.income.toFixed(2), expenses: +v.expenses.toFixed(2), net: +(v.income - v.expenses).toFixed(2) })).sort((a: any,b: any) => a.period.localeCompare(b.period));
  }, [monthly]);
  const trendData = trendMode === 'monthly' ? monthly : yearly;

  const categoryData = (data?.category_breakdown || []).map((c: any) => ({ name: (c.category || '').replace(/_/g, ' '), value: Number(c.amount || 0), count: c.count }));

  const borrowerReport = (data?.borrower_reports || []).find((b: any) => b.borrower_id === reportBorrower) || null;

  const exportFile = async (format: 'csv' | 'excel' | 'pdf') => {
    setDownloading(format);
    try {
      const params: any = {};
      if (borrowerId) params.borrower_id = borrowerId;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (category) params.category = category;
      if (reviewStatus) params.review_status = reviewStatus;
      if (q.trim()) params.q = q.trim();
      await downloadReport(format, params);
    } catch (e: any) {
      setErr(getErrorMessage(e));
    } finally {
      setDownloading('');
    }
  };

  const resetFilters = () => { setBorrowerId(''); setDateFrom(''); setDateTo(''); setCategory(''); setReviewStatus(''); setQ(''); load({ borrowerId:'', dateFrom:'', dateTo:'', category:'', reviewStatus:'', q:'' }); };

  const s = data?.summary || {};
  const ev = data?.evidence_counts || {};

  return (
    <div>
      <PageHeader
        title="Reports & Analytics"
        subtitle="A complete overview of financial transactions from the database. Filter by borrower, date, category, and status, then export the exact records."
        right={
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn-secondary" onClick={() => exportFile('csv')} disabled={!!downloading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Download size={15} /> {downloading === 'csv' ? 'Exporting...' : 'CSV'}</button>
            <button className="btn-secondary" onClick={() => exportFile('excel')} disabled={!!downloading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><FileSpreadsheet size={15} /> {downloading === 'excel' ? 'Exporting...' : 'Excel'}</button>
            <button className="btn-primary" onClick={() => exportFile('pdf')} disabled={!!downloading} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><FileText size={15} /> {downloading === 'pdf' ? 'Exporting...' : 'PDF'}</button>
          </div>
        }
      />

      {err && <div style={{ marginBottom: 16, padding: 12, borderRadius: 10, background: '#FBF3F3', border: '1px solid #EDDCDC', color: '#8A5A5A', fontSize: 13 }}>{err}</div>}

      {/* Filters */}
      <div className="card" style={{ padding: 16, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, color: '#5F6763', fontSize: 13, fontWeight: 600 }}><Filter size={15} /> Filters</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 12 }}>
          <div>
            <label className="label">Borrower</label>
            <select className="input" value={borrowerId} onChange={e => setBorrowerId(e.target.value)}>
              <option value="">All borrowers</option>
              {borrowers.map((b: any) => <option key={b.borrower_id} value={b.borrower_id}>{b.borrower_id} - {b.borrower_name?.split('(')[0]}</option>)}
            </select>
          </div>
          <div>
            <label className="label">From date</label>
            <input className="input" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="label">To date</label>
            <input className="input" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="label">Category</label>
            <select className="input" value={category} onChange={e => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Verification status</label>
            <select className="input" value={reviewStatus} onChange={e => setReviewStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="Supported">Supported (Verified)</option>
              <option value="Needs Review">Needs Review</option>
              <option value="Unresolved">Unresolved</option>
            </select>
          </div>
          <div>
            <label className="label">Search</label>
            <div style={{ position: 'relative' }}>
              <Search size={15} color="#7A817D" style={{ position: 'absolute', left: 10, top: 12 }} />
              <input className="input" style={{ paddingLeft: 34 }} placeholder="ID, description..." value={q} onChange={e => setQ(e.target.value)} />
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <button className="btn-primary" onClick={load} disabled={loading} style={{ padding: '9px 16px' }}>{loading ? 'Loading...' : 'Apply filters'}</button>
          <button className="btn-secondary" onClick={resetFilters} style={{ padding: '9px 16px' }}>Reset</button>
          <div style={{ marginLeft: 'auto', fontSize: 12, color: '#7A817D', alignSelf: 'center' }}>Showing {filteredTxns.length} record(s) from database</div>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: 16, marginBottom: 20 }}>
        <StatCard icon={<ArrowLeftRight size={20} />} label="Total Transactions" value={s.total_transactions ?? '-'} color="#829783" />
        <StatCard icon={<IndianRupee size={20} />} label="Total Income" value={money(s.total_income ?? 0)} color="#6F8F72" />
        <StatCard icon={<IndianRupee size={20} />} label="Total Expenses" value={money(s.total_expenses ?? 0)} color="#A07C6A" />
        <StatCard icon={<BadgeCheck size={20} />} label="Verified Transactions" value={s.verified_transactions ?? '-'} sub="Review status: Supported" color="#6F8F72" />
        <StatCard icon={<Clock3 size={20} />} label="Pending Verification" value={s.pending_verification ?? '-'} sub="Needs review / unresolved" color="#C9A46A" />
        <StatCard icon={<Copy size={20} />} label="Potential Duplicates" value={s.duplicate_transactions ?? '-'} sub="Flagged for review" color="#A65F5F" />
      </div>
      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 20, marginBottom: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Income vs Expenses</h3>
              <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4 }}>Calculated from filtered transaction records</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className={trendMode === 'monthly' ? 'btn-primary' : 'btn-secondary'} style={{ padding: '7px 12px', fontSize: 12 }} onClick={() => setTrendMode('monthly')}>Monthly</button>
              <button className={trendMode === 'yearly' ? 'btn-primary' : 'btn-secondary'} style={{ padding: '7px 12px', fontSize: 12 }} onClick={() => setTrendMode('yearly')}>Yearly</button>
            </div>
          </div>
          <div style={{ width: '100%', height: 300 }}>
            {trendData.length > 0 ? (
              <ResponsiveContainer>
                <BarChart data={trendData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E4" />
                  <XAxis dataKey="period" stroke="#6B716D" fontSize={12} />
                  <YAxis stroke="#6B716D" fontSize={12} />
                  <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #D9DDD8', borderRadius: 10, color: '#292D2A' }} formatter={(v: any) => money(Number(v))} />
                  <Legend />
                  <Bar dataKey="income" name="Income" fill="#829783" radius={[6,6,0,0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#C9A46A" radius={[6,6,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B716D', border: '1px dashed #DCDDD8', borderRadius: 12 }}>No data for the selected filters.</div>}
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Transaction Category Breakdown</h3>
          <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4, marginBottom: 10 }}>Total amount by category (filtered records)</div>
          <div style={{ width: '100%', height: 300 }}>
            {categoryData.length > 0 ? (
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={70} outerRadius={100} paddingAngle={2}>
                    {categoryData.map((_: any, i: number) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #D9DDD8', borderRadius: 10, color: '#292D2A' }} formatter={(v: any) => money(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B716D', border: '1px dashed #DCDDD8', borderRadius: 12 }}>No category data for the selected filters.</div>}
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Monthly Transaction Trends</h3>
        <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4, marginBottom: 14 }}>Income and expenses over time (from filtered database records)</div>
        <div style={{ width: '100%', height: 300 }}>
          {monthly.length > 0 ? (
            <ResponsiveContainer>
              <LineChart data={monthly} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E4" />
                <XAxis dataKey="period" stroke="#6B716D" fontSize={12} />
                <YAxis stroke="#6B716D" fontSize={12} />
                <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #D9DDD8', borderRadius: 10, color: '#292D2A' }} formatter={(v: any) => money(Number(v))} />
                <Legend />
                <Line type="monotone" dataKey="income" name="Income" stroke="#6F8F72" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#C9A46A" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6B716D', border: '1px dashed #DCDDD8', borderRadius: 12 }}>No monthly trend data for the selected filters.</div>}
        </div>
      </div>

      {/* Evidence & Verification */}
      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Evidence & Verification Report</h3>
        <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4, marginBottom: 14 }}>Items are flagged for review based on stored verification, duplicate, and evidence signals. No automatic fraud classification.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 12 }}>
          {[
            { label: 'Verified', value: ev.verified ?? 0, note: 'Supported by review', color: '#5F7A64', bg: '#EEF3EE', border: '#D7E3D8' },
            { label: 'Awaiting verification', value: ev.awaiting_verification ?? 0, note: 'Needs review', color: '#8A6A3D', bg: '#F8F3E8', border: '#EADFCA' },
            { label: 'Potential duplicates', value: ev.duplicate_candidates ?? 0, note: 'Review before action', color: '#9A5F5F', bg: '#FBF3F3', border: '#EDDCDC' },
            { label: 'Missing evidence', value: ev.missing_evidence ?? 0, note: 'Document not available', color: '#8A6A3D', bg: '#F8F3E8', border: '#EADFCA' },
            { label: 'Manual review needed', value: ev.manual_review ?? 0, note: 'Needs officer attention', color: '#6B716D', bg: '#F5F5F2', border: '#E3E3DF' },
          ].map(item => (
            <div key={item.label} style={{ padding: 14, borderRadius: 12, background: item.bg, border: `1px solid ${item.border}` }}>
              <div style={{ fontSize: 12, color: '#6B716D', fontWeight: 600 }}>{item.label}</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: item.color, marginTop: 6 }}>{item.value}</div>
              <div style={{ fontSize: 12, color: '#7A817D', marginTop: 4 }}>{item.note}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Borrower-wise report */}
      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Borrower-wise Financial Report</h3>
            <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4 }}>Select a borrower to view their report based on the current filtered records.</div>
          </div>
          <div style={{ minWidth: 260 }}>
            <select className="input" value={reportBorrower} onChange={e => setReportBorrower(e.target.value)}>
              <option value="">Select borrower</option>
              {(data?.borrower_reports || []).map((b: any) => <option key={b.borrower_id} value={b.borrower_id}>{b.borrower_id} - {b.borrower_name}</option>)}
            </select>
          </div>
        </div>
        {borrowerReport ? (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 12, marginBottom: 14 }}>
              <div style={{ padding: 14, background: '#FAFAF7', border: '1px solid #EFEFED', borderRadius: 12 }}><div className="label">Borrower</div><div style={{ fontWeight: 600, color: '#292D2A' }}>{borrowerReport.borrower_name}</div><div style={{ fontSize: 12, color: '#7A817D', marginTop: 4 }}>{borrowerReport.borrower_id}</div></div>
              <div style={{ padding: 14, background: '#FAFAF7', border: '1px solid #EFEFED', borderRadius: 12 }}><div className="label">Transactions</div><div style={{ fontSize: 22, fontWeight: 700 }}>{borrowerReport.transaction_count}</div></div>
              <div style={{ padding: 14, background: '#FAFAF7', border: '1px solid #EFEFED', borderRadius: 12 }}><div className="label">Total income</div><div style={{ fontSize: 20, fontWeight: 700, color: '#5F7A64' }}>{money(borrowerReport.total_income)}</div></div>
              <div style={{ padding: 14, background: '#FAFAF7', border: '1px solid #EFEFED', borderRadius: 12 }}><div className="label">Total expenses</div><div style={{ fontSize: 20, fontWeight: 700, color: '#8A6A3D' }}>{money(borrowerReport.total_expenses)}</div></div>
              <div style={{ padding: 14, background: '#FAFAF7', border: '1px solid #EFEFED', borderRadius: 12 }}><div className="label">Net balance</div><div style={{ fontSize: 20, fontWeight: 700, color: '#292D2A' }}>{money(borrowerReport.net_balance)}</div></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={{ padding: 14, border: '1px solid #EFEFED', borderRadius: 12, background: '#FFFFFF' }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: '#292D2A' }}>Category breakdown</div>
                {(borrowerReport.category_breakdown || []).length > 0 ? (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {borrowerReport.category_breakdown.map((c: any) => (
                      <div key={c.category} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13, paddingBottom: 8, borderBottom: '1px solid #F0F0EE' }}>
                        <span style={{ color: '#5F6763' }}>{(c.category || '').replace(/_/g, ' ')}</span>
                        <span style={{ color: '#292D2A', fontWeight: 600 }}>{money(c.amount)}</span>
                      </div>
                    ))}
                  </div>
                ) : <div style={{ color: '#6B716D', fontSize: 13 }}>No category data.</div>}
              </div>
              <div style={{ padding: 14, border: '1px solid #EFEFED', borderRadius: 12, background: '#FFFFFF' }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: '#292D2A' }}>Verification summary</div>
                <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#5F6763' }}>Verified (Supported)</span><span style={{ fontWeight: 600 }}>{borrowerReport.verified}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#5F6763' }}>Pending / unresolved</span><span style={{ fontWeight: 600 }}>{borrowerReport.pending}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#5F6763' }}>Potential duplicates</span><span style={{ fontWeight: 600 }}>{borrowerReport.duplicates}</span></div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: 20, color: '#6B716D', background: '#FAFAF7', border: '1px dashed #DCDDD8', borderRadius: 12 }}>
            { (data?.borrower_reports || []).length === 0 ? 'No borrower data for the selected filters.' : 'Select a borrower to view their financial report.' }
          </div>
        )}
      </div>
      {/* Transaction history */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Transaction History Report</h3>
            <div style={{ color: '#6B716D', fontSize: 12, marginTop: 4 }}>Detailed transaction records from the database. Use filters above to narrow results.</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: 12, color: '#6B716D' }}>Sort by</label>
            <select className="input" style={{ width: 140, padding: '8px 10px' }} value={sortBy} onChange={e => setSortBy(e.target.value as any)}>
              <option value="date">Transaction date</option>
              <option value="amount">Amount</option>
            </select>
            <button className="btn-secondary" style={{ padding: '8px 12px' }} onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}>{sortDir === 'asc' ? 'Ascending' : 'Descending'}</button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Borrower ID</th>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Type</th>
                <th>Verification</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {pageTxns.map((t: any) => (
                <tr key={t.transaction_id}>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: '#5F6763' }}>{t.transaction_id}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{t.borrower_id}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{t.transaction_date || '-'}</td>
                  <td style={{ minWidth: 220 }}>
                    <div style={{ color: '#292D2A' }}>{t.description || '-'}</div>
                    <div style={{ color: '#7A817D', fontSize: 11, marginTop: 4 }}>{t.document_id || 'No document ID'}</div>
                  </td>
                  <td><CategoryBadge category={t.category} /></td>
                  <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{money(t.amount)}</td>
                  <td>
                    <span className="badge" style={{ background: t.transaction_type === 'Income' ? '#EEF3EE' : '#F8F3E8', color: t.transaction_type === 'Income' ? '#5F7A64' : '#8A6A3D', border: '1px solid #E8E8E4' }}>{t.transaction_type}</span>
                  </td>
                  <td><StatusBadge status={t.review_status || 'Needs Review'} /></td>
                  <td>
                    <span className="badge" style={{ background: t.evidence_availability === 'Available' ? '#EEF3EE' : '#F8F3E8', color: t.evidence_availability === 'Available' ? '#5F7A64' : '#8A6A3D', border: '1px solid #E8E8E4' }}>
                      {t.evidence_availability || 'Unknown'}
                    </span>
                    {t.is_duplicate_candidate && <div style={{ marginTop: 6 }}><span className="badge" style={{ background: '#FBF3F3', color: '#9A5F5F', border: '1px solid #EDDCDC' }}>Duplicate review</span></div>}
                  </td>
                </tr>
              ))}
              {pageTxns.length === 0 && (
                <tr><td colSpan={9} style={{ padding: 24, textAlign: 'center', color: '#6B716D' }}>No transactions found for the selected filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 12, color: '#7A817D' }}>Page {page} of {totalPages} · {sortedTxns.length} record(s)</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-secondary" style={{ padding: '8px 12px' }} disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</button>
            <button className="btn-secondary" style={{ padding: '8px 12px' }} disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}


