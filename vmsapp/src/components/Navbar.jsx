import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Settings, User, Power, MapPin } from 'lucide-react'
import { useBranding } from '../utils/branding'
import { appAssetUrl } from '../utils/appPath'

export default function Navbar({ role }) {
  const navigate = useNavigate()
  const { companyName, companyLogo } = useBranding()
  const currentRole = role || localStorage.getItem('vms_role') || 'reception'
  const isReception = currentRole === 'reception'
  const currentUsername = localStorage.getItem('vms_username') || (isReception ? 'reception' : 'admin')
  const branchName = localStorage.getItem('vms_branch_name') || ''

  const handleLogout = () => {
    localStorage.clear()
    navigate('/login')
  }

  const [search, setSearch] = useState('')

  return (
    <header className="erp-navbar">
      {/* Left: Brand & Panel Indicator */}
      <div className="erp-navbar-left">
        <div style={{ background: '#ffffff', borderRadius: 6, padding: '3px 8px', display: 'flex', alignItems: 'center', marginRight: 10 }}>
          <img
            src={companyLogo}
            alt={companyName}
            style={{ height: 20, width: 'auto', maxWidth: 110, objectFit: 'contain' }}
            onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
          />
        </div>
        <span className="erp-navbar-title">{companyName}</span>
        <span className="erp-navbar-subtitle">VMS</span>
        {isReception ? (
          <>
            <span className="navbar-panel-badge badge-reception">🟢 Reception Panel</span>
            {branchName && (
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: 999,
                background: '#eef2ff',
                color: '#3730a3',
                border: '1px solid #c7d2fe',
                marginLeft: 6
              }}>
                <MapPin size={11} /> {branchName}
              </span>
            )}
          </>
        ) : (
          <span className="navbar-panel-badge badge-admin">⚫ Admin Panel</span>
        )}
      </div>

      {/* Center: Wide Search Input */}
      <div className="erp-navbar-search">
        <Search size={16} className="erp-search-icon" />
        <input
          type="text"
          placeholder="Search visitors, employees, appointments..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Right: Controls & Profile */}
      <div className="erp-navbar-right">
        {/* Settings */}
        <Link to="/admin/settings" className="erp-icon-btn" title="Settings">
          <Settings size={16} />
        </Link>

        {/* User Profile Avatar */}
        <div className="erp-user-avatar" title={`${currentUsername} (${isReception ? 'Receptionist' : 'Administrator'})`}>
          <span>{isReception ? 'RE' : 'AD'}</span>
        </div>

        {/* Quick Logout Button */}
        <button
          className="erp-icon-btn"
          title="Sign Out / Logout"
          onClick={handleLogout}
          style={{ color: '#ef4444', marginLeft: 4 }}
        >
          <Power size={16} />
        </button>
      </div>
    </header>
  )
}
