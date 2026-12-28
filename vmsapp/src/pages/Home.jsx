import { useEffect, useState, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Building2, Users, UserCheck, UserMinus, CalendarClock,
  AlertCircle, Clock, CheckCircle2, ChevronRight,
  LogIn, LogOut, ClipboardList, Bell, ShieldAlert, Megaphone, TrendingUp
} from 'lucide-react'
import { visitorsApi, appointmentsApi } from '../api/client'

function formatTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// Static announcement data
const ANNOUNCEMENTS = [
  { id: 1, type: 'info', icon: Bell, color: '#3b82f6', bg: '#eff6ff', text: 'New visitor badge printing protocol effective from Aug 5, 2026.', time: '2 hrs ago' },
  { id: 2, type: 'warning', icon: ShieldAlert, color: '#f59e0b', bg: '#fffbeb', text: 'Security drill scheduled on Aug 7 – all visitors must re-badge at Gate 2.', time: 'Yesterday' },
  { id: 3, type: 'success', icon: CheckCircle2, color: '#10b981', bg: '#ecfdf5', text: 'Smart kiosk face recognition activated at Main Entrance.', time: '3 days ago' },
]

export default function Home() {
  const navigate = useNavigate()
  const username = localStorage.getItem('vms_username') || 'Reception'
  const displayUser = username.charAt(0).toUpperCase() + username.slice(1)

  const [stats, setStats] = useState({
    totalToday: 0,
    currentlyInside: 0,
    checkedOutToday: 0,
    recentVisitors: []
  })
  const [pendingAppointments, setPendingAppointments] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchStats = useCallback(async () => {
    setLoading(true)
    try {
      const [res, appRes] = await Promise.all([
        visitorsApi.dashboard().catch(() => ({ data: {} })),
        appointmentsApi.getAll().catch(() => ({ data: [] }))
      ])
      const data = res.data
      setStats({
        totalToday: data?.totalToday ?? 0,
        currentlyInside: data?.currentlyInside ?? 0,
        checkedOutToday: data?.checkedOutToday ?? 0,
        recentVisitors: data?.recentVisitors || []
      })

      const rawApps = appRes.data?.appointments || appRes.data || []
      const appList = Array.isArray(rawApps) ? rawApps : []
      const pending = appList.filter(a => (a.status || 'pending').toLowerCase() === 'pending')
      setPendingAppointments(pending)
    } catch {
      // fallback
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStats()
    const interval = setInterval(fetchStats, 30_000)
    return () => clearInterval(interval)
  }, [fetchStats])

  return (
    <div className="erp-page-container animate-in">
      {/* Welcome Banner Header */}
      <div className="home-welcome-bar">
        <div>
          <h2 className="home-welcome-title">Good morning, {displayUser} 👋</h2>
          <p className="home-welcome-sub">Reception Desk Dashboard · Live visitor activity and host approvals</p>
        </div>
        <div className="home-date-chip">
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
      </div>

      {/* Main 2-Column ERP Grid (68% / 32%) */}
      <div className="erp-dashboard-grid">
        {/* LEFT COLUMN */}
        <div className="erp-left-col">
          {/* Operational Metrics Summary */}
          <div className="erp-card">
            <div className="erp-card-header">
              <div className="erp-card-title">
                <TrendingUp size={18} color="#6366f1" />
                <span>Operational Metrics Summary</span>
              </div>
              <span className="home-live-dot">● LIVE</span>
            </div>

            <div className="erp-metrics-grid">
              <div className="erp-metric-card">
                <div className="metric-icon-box grey"><Users size={22} /></div>
                <div className="metric-details">
                  <span className="metric-label">TOTAL TODAY</span>
                  <div className="metric-value">{loading ? '—' : stats.totalToday} <span className="metric-unit">Visitors</span></div>
                </div>
              </div>

              <div className="erp-metric-card">
                <div className="metric-icon-box green"><UserCheck size={22} /></div>
                <div className="metric-details">
                  <span className="metric-label">CURRENTLY INSIDE</span>
                  <div className="metric-value">{loading ? '—' : stats.currentlyInside} <span className="metric-unit">Active</span></div>
                  <span className="metric-subtext">{stats.currentlyInside} Visitors Present</span>
                </div>
              </div>

              <div className="erp-metric-card">
                <div className="metric-icon-box orange"><UserMinus size={22} /></div>
                <div className="metric-details">
                  <span className="metric-label">CHECKED OUT TODAY</span>
                  <div className="metric-value">{loading ? '—' : stats.checkedOutToday} <span className="metric-unit">Departed</span></div>
                  <span className="metric-subtext">{stats.checkedOutToday} Exit Records</span>
                </div>
              </div>

              <div className="erp-metric-card">
                <div className="metric-icon-box red"><CalendarClock size={22} /></div>
                <div className="metric-details">
                  <span className="metric-label">PENDING APPROVALS</span>
                  <div className="metric-value">{loading ? '—' : pendingAppointments.length} <span className="metric-unit">Requests</span></div>
                  <span className="metric-subtext">Waiting for Host Action</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions Shortcuts Bar */}
          <div className="erp-actions-bar">
            <button className="btn btn-primary" onClick={() => navigate('/checkin')}>
              <LogIn size={15} /> Check In Visitor
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/checkout')}>
              <LogOut size={15} /> Check Out Visitor
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/log')}>
              <ClipboardList size={15} /> Daily Visitor Log
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/appointment')}>
              <CalendarClock size={15} /> Pre-Appointments
            </button>
          </div>

          {/* Live Visitor Tracker Table */}
          <div className="erp-card" style={{ marginTop: 20 }}>
            <div className="erp-card-header">
              <div className="erp-card-title">
                <Clock size={18} color="#3b82f6" />
                <span>Live Visitor Entry Tracker</span>
              </div>
              <Link to="/log" className="erp-card-link">
                View All <ChevronRight size={14} />
              </Link>
            </div>

            {stats.recentVisitors.length === 0 ? (
              <div className="erp-empty-placeholder" style={{ flexDirection: 'column', gap: 8 }}>
                <Users size={32} opacity={0.2} />
                <span>No visitors checked in today yet</span>
                <Link to="/checkin" className="btn btn-primary" style={{ marginTop: 4, fontSize: '0.8rem', padding: '6px 14px' }}>
                  <LogIn size={13} /> Check In First Visitor
                </Link>
              </div>
            ) : (
              <div className="table-wrapper" style={{ border: 'none' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Badge ID</th>
                      <th>Visitor Name</th>
                      <th>Company</th>
                      <th>Host</th>
                      <th>Check In</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recentVisitors.slice(0, 8).map((v) => (
                      <tr key={v.id || v.badgeId}>
                        <td>
                          <span className="badge badge-default" style={{ fontFamily: 'monospace' }}>
                            {v.badgeId || '—'}
                          </span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{v.name}</td>
                        <td className="text-muted" style={{ fontSize: '0.8rem' }}>{v.company || '—'}</td>
                        <td className="text-muted">{v.hostName || v.employee?.name || '—'}</td>
                        <td className="text-muted">{formatTime(v.checkIn)}</td>
                        <td>
                          {(v.status || '').toLowerCase() === 'in' ? (
                            <span className="badge badge-success">Inside</span>
                          ) : (
                            <span className="badge badge-default">Checked Out</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="erp-right-col">
          {/* Card 1: Pending Host Approvals */}
          <div className="erp-card">
            <div className="erp-card-header">
              <div className="erp-card-title">
                <AlertCircle size={17} color="#f59e0b" />
                <span>Pending Host Approvals</span>
              </div>
              <Link to="/appointment" className="erp-card-link">
                View All <ChevronRight size={14} />
              </Link>
            </div>
            {pendingAppointments.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontSize: '0.8rem' }}>
                <CheckCircle2 size={24} color="#10b981" style={{ margin: '0 auto 6px', display: 'block' }} />
                <span>All visit requests approved</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {pendingAppointments.slice(0, 4).map(u => (
                  <div key={u.id} className="home-alert-item" style={{ '--alert-color': '#f59e0b', cursor: 'pointer' }} onClick={() => navigate('/appointment')}>
                    <div className="home-alert-dot" style={{ background: '#f59e0b' }} />
                    <div className="home-alert-info">
                      <div className="home-alert-label">Host: {u.employeeName || 'Staff'}</div>
                      <div className="home-alert-name">{u.visitorName}</div>
                    </div>
                    <span className="home-alert-badge" style={{ background: '#fef3c7', color: '#b45309' }}>
                      PENDING
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card 2: Announcements & Notices */}
          <div className="erp-card" style={{ marginTop: 16 }}>
            <div className="erp-card-header">
              <div className="erp-card-title">
                <Megaphone size={17} color="#6366f1" />
                <span>Announcements</span>
              </div>
              <span className="erp-card-link">All</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {ANNOUNCEMENTS.map(a => {
                const Icon = a.icon
                return (
                  <div key={a.id} className="home-notice-item" style={{ '--n-bg': a.bg, '--n-color': a.color }}>
                    <span className="home-notice-icon"><Icon size={14} /></span>
                    <div className="home-notice-body">
                      <p className="home-notice-text">{a.text}</p>
                      <span className="home-notice-time">{a.time}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Card 3: Quick Stats Pills */}
          <div className="erp-card" style={{ marginTop: 16 }}>
            <div className="erp-card-header" style={{ marginBottom: 10 }}>
              <div className="erp-card-title">
                <Building2 size={16} color="#475569" />
                <span>System Overview</span>
              </div>
            </div>
            <div className="home-stat-pills">
              {[
                { label: 'Active Branches', value: '4', color: '#6366f1' },
                { label: 'Total Employees', value: '—', color: '#3b82f6' },
                { label: 'This Month', value: '—', color: '#10b981' },
                { label: 'Avg Visit Time', value: '—', color: '#f59e0b' },
              ].map(s => (
                <div key={s.label} className="home-stat-pill" style={{ '--sp-color': s.color }}>
                  <span className="hsp-val">{s.value}</span>
                  <span className="hsp-label">{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
