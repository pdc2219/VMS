import { NavLink, useNavigate } from 'react-router-dom'
import {
  Home as HomeIcon, LogIn, LogOut, ClipboardList,
  CalendarClock, LayoutDashboard, Users, Settings, History,
  Power, UserCheck, ShieldCheck, FileText, Building2, QrCode, MapPin
} from 'lucide-react'

export default function Sidebar({ visitorsInside = 0, role }) {
  const navigate = useNavigate()
  const currentRole = role || localStorage.getItem('vms_role') || 'reception'
  const isReception = currentRole === 'reception'
  const currentUsername = localStorage.getItem('vms_username') || ''
  const isMasterAdmin = currentUsername.toLowerCase() === 'admin'

  const handleLogout = () => {
    localStorage.removeItem('vms_token')
    localStorage.removeItem('vms_role')
    localStorage.removeItem('vms_username')
    navigate('/login')
  }

  return (
    <aside className="erp-dual-sidebar">
      <div className="erp-sub-sidebar">

        {/* ── 1. HEADER: RECEPTION (GREEN) OR ADMIN (BLACK) ── */}
        <div className="sub-sidebar-header">
          {isReception ? (
            <>
              <UserCheck size={16} color="#059669" />
              <span>Reception Desk</span>
            </>
          ) : (
            <>
              <ShieldCheck size={16} color="#38bdf8" />
              <span>Admin Console</span>
            </>
          )}
        </div>

        {/* ── 2. SEPARATE MENUS FOR RECEPTION VS ADMIN ── */}
        <nav className="sub-sidebar-nav">
          {isReception ? (
            /* ── RECEPTION DESK OPERATIONS (GREEN THEME) ── */
            <>
              <NavLink to="/appointment" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <CalendarClock size={15} />
                <span>Appointments</span>
              </NavLink>

              <NavLink to="/checkin" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <LogIn size={15} />
                <span>Check in</span>
              </NavLink>

              <NavLink to="/checkout" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <LogOut size={15} />
                <span>Check out</span>
              </NavLink>

              <NavLink to="/log" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <ClipboardList size={15} />
                <span>Daily Log</span>
              </NavLink>

              <NavLink to="/qr-standee" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <QrCode size={15} />
                <span>QR Standee</span>
              </NavLink>

              {/* If master admin is on reception desk, can switch back to admin console */}
              {isMasterAdmin && (
                <NavLink to="/admin/dashboard" className="sub-nav-item" title="Switch to Admin Console">
                  <ShieldCheck size={15} />
                  <span>Admin Console</span>
                </NavLink>
              )}
            </>
          ) : (
            /* ── ADMIN CONSOLE OPERATIONS (BLACK THEME) ── */
            <>
              <NavLink to="/admin/dashboard" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <LayoutDashboard size={15} />
                <span>Dashboard</span>
              </NavLink>

              <NavLink to="/admin/branches" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <MapPin size={15} />
                <span>Branches</span>
              </NavLink>

              <NavLink to="/admin/department" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <Building2 size={15} />
                <span>Department</span>
              </NavLink>

              <NavLink to="/admin/employees" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <Users size={15} />
                <span>Employee</span>
              </NavLink>

              <NavLink to="/admin/visitors" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <History size={15} />
                <span>Visitor</span>
              </NavLink>

              <NavLink to="/qr-standee" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <QrCode size={15} />
                <span>QR Standee</span>
              </NavLink>

              <NavLink to="/admin/settings" className={({ isActive }) => `sub-nav-item ${isActive ? 'active' : ''}`}>
                <Settings size={15} />
                <span>Settings</span>
              </NavLink>
            </>
          )}

          <div className="sub-nav-divider" />

          <button className="sub-nav-item logout-btn" onClick={handleLogout}>
            <Power size={15} />
            <span>Logout</span>
          </button>
        </nav>
      </div>
    </aside>
  )
}
