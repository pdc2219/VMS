import { useEffect, useState, useRef, useCallback } from 'react';
import {
  Calendar, Users, TrendingUp, BarChart2, Clock, RefreshCw,
  UserCheck, UserMinus, ArrowUpRight
} from 'lucide-react';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  Title, Tooltip, Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { visitorsApi, branchesApi } from '../../api/client.js';
import { useToast } from '../../components/Toast';
import { formatDurationMinutes } from '../../utils/duration';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

function formatDuration(minutes) {
  return formatDurationMinutes(minutes);
}
function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

const CHART_OPTIONS = {
  responsive: true, maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: { backgroundColor: '#0f172a', titleColor: '#fff', bodyColor: '#94a3b8', padding: 10, cornerRadius: 6 },
  },
  scales: {
    x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11 } } },
    y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { color: '#94a3b8', font: { size: 11 }, stepSize: 1 } },
  },
};

function MetricCard({ icon: Icon, label, value, sub, accent }) {
  const colors = {
    blue: { bg: '#eff6ff', iconColor: '#3b82f6', border: '#bfdbfe' },
    green: { bg: '#ecfdf5', iconColor: '#10b981', border: '#a7f3d0' },
    orange: { bg: '#fffbeb', iconColor: '#f59e0b', border: '#fde68a' },
    purple: { bg: '#f5f3ff', iconColor: '#6366f1', border: '#c4b5fd' },
  };
  const c = colors[accent] || colors.blue;
  return (
    <div className="erp-metric-card" style={{ background: 'white', border: `1px solid ${c.border}`, borderTop: `3px solid ${c.iconColor}` }}>
      <div className="metric-icon-box" style={{ background: c.bg, color: c.iconColor }}>
        <Icon size={20} />
      </div>
      <div className="metric-details">
        <span className="metric-label">{label}</span>
        <div className="metric-value">{value ?? '—'}</div>
        {sub && <span className="metric-subtext">{sub}</span>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [branches, setBranches] = useState([]);
  const [branchFilter, setBranchFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    branchesApi.getAll().then(r => setBranches(r.data || [])).catch(() => setBranches([]));
  }, []);

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await visitorsApi.dashboard(branchFilter ? { branchId: branchFilter } : undefined);
      setData(res.data || res);
      setLastRefreshed(new Date());
    } catch (err) {
      if (!silent) showToast('Failed to load dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, branchFilter]);

  useEffect(() => {
    fetchDashboard();
    intervalRef.current = setInterval(() => fetchDashboard(true), 60_000);
    return () => clearInterval(intervalRef.current);
  }, [fetchDashboard]);

  const chartData = {
    labels: (data?.last7Days ?? []).map(d => formatDate(d.date)),
    datasets: [{
      label: 'Visitors',
      data: (data?.last7Days ?? []).map(d => d.count),
      backgroundColor: '#6366f1',
      borderRadius: 5,
      borderSkipped: false,
    }],
  };

  return (
    <div className="erp-page-container animate-in">
      {/* Header */}
      <div className="home-welcome-bar">
        <div>
          <h1 className="home-welcome-title">Admin Dashboard</h1>
          {lastRefreshed && (
            <p className="home-welcome-sub">Last updated: {lastRefreshed.toLocaleTimeString()}</p>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {branches.length > 0 && (
            <select
              className="erp-select-sm"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              title="Filter Dashboard by Branch"
            >
              <option value="">All Branches</option>
              {branches.filter(b => b.isActive !== false).map(b => (
                <option key={b.id} value={String(b.id)}>{b.name}</option>
              ))}
            </select>
          )}
          <button className="btn btn-secondary" onClick={() => fetchDashboard()} disabled={loading}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <RefreshCw size={14} className={loading ? 'spinner' : ''} /> Refresh
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="erp-empty-placeholder" style={{ minHeight: 300 }}>
          <RefreshCw size={28} className="spinner" />
        </div>
      ) : (
        <>
          {/* Stats Grid */}
          <div className="erp-metrics-grid" style={{ marginBottom: 20 }}>
            <MetricCard icon={Calendar} label="TOTAL TODAY" accent="blue"
              value={data?.totalToday ?? 0}
              sub={`${data?.checkedOutToday ?? 0} checked out today`} />
            <MetricCard icon={UserCheck} label="CURRENTLY INSIDE" accent="green"
              value={data?.currentlyInside ?? 0}
              sub="Active on premises" />
            <MetricCard icon={TrendingUp} label="THIS MONTH" accent="purple"
              value={data?.totalThisMonth ?? 0}
              sub="Total monthly visitors" />
            <MetricCard icon={BarChart2} label="ALL TIME" accent="orange"
              value={data?.totalAllTime ?? 0}
              sub={data?.avgDurationMinutes != null ? `Avg: ${formatDuration(data.avgDurationMinutes)}` : 'Total records'} />
          </div>

          {/* Chart + Recent Visitors in a grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start', marginBottom: 20 }}>
            {/* Bar Chart */}
            <div className="erp-card">
              <div className="erp-card-header">
                <div className="erp-card-title">
                  <BarChart2 size={17} color="#6366f1" />
                  <span>Visitors – Last 7 Days</span>
                </div>
              </div>
              <div style={{ height: 220 }}>
                <Bar data={chartData} options={CHART_OPTIONS} />
              </div>
            </div>

            {/* Avg Duration + Quick Stats */}
            <div className="erp-card">
              <div className="erp-card-header">
                <div className="erp-card-title">
                  <Clock size={17} color="#f59e0b" />
                  <span>Visit Analytics</span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {[
                  { label: 'Average Visit Duration', val: formatDuration(data?.avgDurationMinutes), color: '#f59e0b' },
                  { label: 'Visitors Today', val: data?.totalToday ?? 0, color: '#3b82f6' },
                  { label: 'Checked Out Today', val: data?.checkedOutToday ?? 0, color: '#10b981' },
                  { label: 'Currently Inside', val: data?.currentlyInside ?? 0, color: '#6366f1' },
                  { label: 'Total All Time', val: data?.totalAllTime ?? 0, color: '#0f172a' },
                ].map(item => (
                  <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ fontSize: '0.82rem', color: '#475569', fontWeight: 500 }}>{item.label}</span>
                    <span style={{ fontSize: '1rem', fontWeight: 800, color: item.color }}>{item.val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Visitors Table */}
          <div className="erp-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="erp-card-header" style={{ padding: '14px 16px', marginBottom: 0 }}>
              <div className="erp-card-title">
                <Users size={17} color="#3b82f6" />
                <span>Recent Visitors</span>
              </div>
              <span className="erp-count-badge">{data?.recentVisitors?.length ?? 0} Records</span>
            </div>
            {(!data?.recentVisitors || data.recentVisitors.length === 0) ? (
              <div className="erp-empty-placeholder" style={{ minHeight: 100 }}>
                <span>No visitor records yet.</span>
              </div>
            ) : (
              <div className="table-wrapper" style={{ border: 'none' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Badge ID</th>
                      <th>Name</th>
                      <th>Branch</th>
                      <th>Company</th>
                      <th>Mobile</th>
                      <th>Purpose</th>
                      <th>Status</th>
                      <th>Check In</th>
                      <th>Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentVisitors.slice(0, 10).map((v) => (
                      <tr key={v.id ?? v.badgeId}>
                        <td><span className="badge badge-default" style={{ fontFamily: 'monospace' }}>{v.badgeId ?? '—'}</span></td>
                        <td style={{ fontWeight: 600 }}>{v.name}</td>
                        <td className="text-muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>{v.branchName || '—'}</td>
                        <td className="text-muted" style={{ fontSize: '0.8rem' }}>{v.company || '—'}</td>
                        <td className="text-muted">{v.mobile ?? '—'}</td>
                        <td className="text-muted">{v.purpose ?? '—'}</td>
                        <td>
                          <span className={(v.status || '').toLowerCase() === 'in'
                            ? 'badge badge-success' : 'badge badge-default'}>
                            {(v.status || '').toLowerCase() === 'in' ? 'Inside' : 'Checked Out'}
                          </span>
                        </td>
                        <td className="text-muted">{formatTime(v.checkIn)}</td>
                        <td className="text-muted">
                          {v.durationMinutes != null
                            ? formatDuration(v.durationMinutes)
                            : (v.status?.toLowerCase() === 'in' ? 'Ongoing' : '—')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
