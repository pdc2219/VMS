import { useState, useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import {
  Menu, Settings, Clock, LayoutDashboard, LogIn, LogOut,
  ClipboardList, CalendarClock, Building2, Users, History, MapPin
} from 'lucide-react'

function formatTime(date) {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

export default function SubHeader({ role }) {
  const [now, setNow] = useState(new Date())
  const currentRole = role || localStorage.getItem('vms_role') || 'reception'
  const isReception = currentRole === 'reception'

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="erp-sub-header">
      <div className="sub-header-left">
        <button className="erp-menu-toggle" title="Toggle Sidebar">
          <Menu size={16} />
        </button>

        <nav className="erp-tabs">
          {isReception ? (
            <>
              <NavLink to="/appointment" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <CalendarClock size={13} />
                <span>Appointments</span>
              </NavLink>
              <NavLink to="/checkin" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <LogIn size={13} />
                <span>Check in</span>
              </NavLink>
              <NavLink to="/checkout" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <LogOut size={13} />
                <span>Check out</span>
              </NavLink>
              <NavLink to="/log" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <ClipboardList size={13} />
                <span>Daily Log</span>
              </NavLink>
            </>
          ) : (
            <>
              <NavLink to="/admin/dashboard" end className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <LayoutDashboard size={13} />
                <span>Dashboard</span>
              </NavLink>
              <NavLink to="/admin/branches" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <MapPin size={13} />
                <span>Branches</span>
              </NavLink>
              <NavLink to="/admin/department" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <Building2 size={13} />
                <span>Department</span>
              </NavLink>
              <NavLink to="/admin/employees" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <Users size={13} />
                <span>Employee</span>
              </NavLink>
              <NavLink to="/admin/visitors" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <History size={13} />
                <span>Visitor</span>
              </NavLink>
              <NavLink to="/admin/settings" className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`}>
                <Settings size={13} />
                <span>Settings</span>
              </NavLink>
            </>
          )}
        </nav>
      </div>

      <div className="sub-header-right">
        {/* Live Clock Pill */}
        <div className="live-clock-badge">
          <Clock size={13} />
          <span>{formatTime(now)}</span>
        </div>


      </div>
    </div>
  )
}
