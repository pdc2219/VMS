import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { APP_BASE } from './utils/appPath'
import { ToastProvider } from './components/Toast'
import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import SubHeader from './components/SubHeader'
import Home from './pages/Home'
import CheckIn from './pages/CheckIn'
import CheckOut from './pages/CheckOut'
import DailyLog from './pages/DailyLog'
import PreAppointment from './pages/PreAppointment'
import BadgePage from './pages/Badge'
import Dashboard from './pages/admin/Dashboard'
import Employees from './pages/admin/Employees'
import AllVisitors from './pages/admin/AllVisitors'
import AdminSettings from './pages/admin/AdminSettings'
import Branches from './pages/admin/Branches'
import Department from './pages/admin/Department'
import UsersPage from './pages/admin/Users'
import AdminLogin from './pages/admin/AdminLogin'
import ReceptionLogin from './pages/ReceptionLogin'
import EmployeeLogin from './pages/EmployeeLogin'
import VisitorLogin from './pages/VisitorLogin'
import PortalSelect from './pages/PortalSelect'
import VisitorPortal from './pages/VisitorPortal'
import EmployeePortal from './pages/EmployeePortal'
import SelfCheckIn from './pages/SelfCheckIn'
import QuickApprove from './pages/QuickApprove'
import MeetingAction from './pages/MeetingAction'
import QrStandee from './pages/QrStandee'
import ScanEntry from './pages/ScanEntry'
import { visitorsApi } from './api/client'
import './index.css'

function isSessionValid() {
  const token = localStorage.getItem('vms_token')
  if (!token) return false
  const loginTime = localStorage.getItem('vms_login_time')
  if (loginTime) {
    const elapsed = Date.now() - parseInt(loginTime, 10)
    // 24-hour session expiry
    if (elapsed > 24 * 60 * 60 * 1000) {
      localStorage.clear()
      return false
    }
  }
  return true
}

function RequireAdmin({ children }) {
  if (!isSessionValid()) {
    return <Navigate to="/login" replace />
  }
  const role = localStorage.getItem('vms_role')
  if (role !== 'admin') {
    return <Navigate to="/appointment" replace />
  }
  return children
}

function RequireReception({ children }) {
  if (!isSessionValid()) {
    return <Navigate to="/login" replace />
  }
  const role = localStorage.getItem('vms_role')
  if (role === 'admin') {
    return <Navigate to="/admin/dashboard" replace />
  }
  if (role !== 'reception') {
    return <Navigate to="/login" replace />
  }
  return children
}

function RequireReceptionOrAdmin({ children }) {
  if (!isSessionValid()) {
    return <Navigate to="/login" replace />
  }
  const role = localStorage.getItem('vms_role')
  if (role !== 'reception' && role !== 'admin') {
    return <Navigate to="/login" replace />
  }
  return children
}

function RequireEmployee({ children }) {
  const emp = localStorage.getItem('vms_employee_session')
  if (!emp) {
    return <Navigate to="/login" replace />
  }
  return children
}

function RootRedirect() {
  if (!isSessionValid()) {
    return <Navigate to="/login" replace />
  }
  const role = localStorage.getItem('vms_role')
  if (role === 'admin') {
    return <Navigate to="/admin/dashboard" replace />
  }
  return <Navigate to="/appointment" replace />
}

function AppLayout({ children, visitorsInside }) {
  if (!isSessionValid()) {
    return <Navigate to="/login" replace />
  }
  const role = localStorage.getItem('vms_role') || 'reception'
  const isReception = role === 'reception'

  return (
    <div className={`erp-layout-wrapper ${isReception ? 'panel-reception' : 'panel-admin'}`}>
      {/* Top Navbar */}
      <Navbar role={role} />

      <div className="erp-body-layout">
        {/* Left Sidebar with role-specific menu */}
        <Sidebar visitorsInside={visitorsInside} role={role} />

        {/* Main Content Area */}
        <div className="erp-main-content">
          <SubHeader role={role} />

          {/* Page Body */}
          <div className="erp-page-body">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [visitorsInside, setVisitorsInside] = useState(0)

  useEffect(() => {
    if (!isSessionValid()) return
    visitorsApi.dashboard().then(r => setVisitorsInside(r.data?.currentlyInside || 0)).catch(() => {})
  }, [])

  return (
    <BrowserRouter basename={APP_BASE || undefined}>
      <ToastProvider>
        <Routes>
          {/* ── ROOT REDIRECT (STRICT AUTHENTICATION REQUIRED) ── */}
          <Route path="/" element={<RootRedirect />} />

          {/* ── CENTRAL PORTAL SELECTOR ── */}
          <Route path="/login" element={<PortalSelect />} />

          {/* ── 1. DEDICATED ADMIN SUITE ── */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/dashboard" element={<RequireAdmin><AppLayout visitorsInside={visitorsInside}><Dashboard /></AppLayout></RequireAdmin>} />
          <Route path="/admin/department" element={<RequireAdmin><AppLayout visitorsInside={visitorsInside}><Department /></AppLayout></RequireAdmin>} />
          <Route path="/admin/departments" element={<RequireAdmin><AppLayout visitorsInside={visitorsInside}><Department /></AppLayout></RequireAdmin>} />
          <Route path="/admin/employees" element={<RequireAdmin><AppLayout visitorsInside={visitorsInside}><Employees /></AppLayout></RequireAdmin>} />
          <Route path="/admin/visitors" element={<RequireAdmin><AppLayout visitorsInside={visitorsInside}><AllVisitors /></AppLayout></RequireAdmin>} />
          <Route path="/admin/settings" element={<RequireAdmin><AppLayout visitorsInside={visitorsInside}><AdminSettings /></AppLayout></RequireAdmin>} />
          <Route path="/admin/users" element={<Navigate to="/admin/settings?tab=users" replace />} />
          <Route path="/admin/branches" element={<RequireAdmin><AppLayout visitorsInside={visitorsInside}><Branches /></AppLayout></RequireAdmin>} />

          {/* ── 2. DEDICATED RECEPTION SUITE ── */}
          <Route path="/reception/login" element={<ReceptionLogin />} />
          <Route path="/reception" element={<Navigate to="/appointment" replace />} />
          <Route path="/reception/checkin" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><CheckIn onCheckin={() => setVisitorsInside(p => p + 1)} /></AppLayout></RequireReception>} />
          <Route path="/reception/checkout" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><CheckOut onCheckout={() => setVisitorsInside(p => Math.max(0, p - 1))} /></AppLayout></RequireReception>} />
          <Route path="/reception/log" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><DailyLog /></AppLayout></RequireReception>} />
          <Route path="/reception/appointment" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><PreAppointment /></AppLayout></RequireReception>} />

          {/* Direct Reception Aliases */}
          <Route path="/checkin" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><CheckIn onCheckin={() => setVisitorsInside(p => p + 1)} /></AppLayout></RequireReception>} />
          <Route path="/checkout" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><CheckOut onCheckout={() => setVisitorsInside(p => Math.max(0, p - 1))} /></AppLayout></RequireReception>} />
          <Route path="/log" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><DailyLog /></AppLayout></RequireReception>} />
          <Route path="/appointment" element={<RequireReception><AppLayout visitorsInside={visitorsInside}><PreAppointment /></AppLayout></RequireReception>} />

          {/* ── 3. DEDICATED HOST EMPLOYEE SUITE ── */}
          <Route path="/employee/login" element={<EmployeeLogin />} />
          <Route path="/employee" element={<Navigate to="/employee/portal" replace />} />
          <Route path="/employee/portal" element={<RequireEmployee><EmployeePortal /></RequireEmployee>} />

          {/* ── 4. STRICTLY LOCKED VISITOR & ENCRYPTED TOKEN ROUTES ONLY ── */}
          {/* Direct public visitor routes are blocked -> redirect to Portal Login */}
          <Route path="/visitor/login" element={<Navigate to="/login" replace />} />
          <Route path="/visitor" element={<Navigate to="/login" replace />} />
          <Route path="/visitor/portal" element={<Navigate to="/login" replace />} />
          <Route path="/self-checkin" element={<Navigate to="/login" replace />} />
          <Route path="/quick-approve" element={<Navigate to="/login" replace />} />

          {/* Active Encrypted / Single-Use Token Routes Only */}
          <Route path="/v/:code" element={<SelfCheckIn mode="external" />} />
          <Route path="/iv/:code" element={<SelfCheckIn mode="internal" />} />
          <Route path="/pass/:code" element={<SelfCheckIn mode="pass" />} />
          <Route path="/visitor-access" element={<SelfCheckIn mode="external" />} />
          <Route path="/internal-visitor" element={<SelfCheckIn mode="internal" />} />
          <Route path="/visitor-pass" element={<SelfCheckIn mode="pass" />} />
          <Route path="/scan/:branchCode" element={<ScanEntry />} />
          <Route path="/scan" element={<ScanEntry />} />
          <Route path="/qa/:code" element={<QuickApprove />} />
          <Route path="/approval-review" element={<QuickApprove />} />
          <Route path="/ma/:code" element={<MeetingAction />} />
          <Route path="/meeting-action" element={<MeetingAction />} />

          {/* Reception & Admin QR Standee */}
          <Route path="/qr-standee" element={<RequireReceptionOrAdmin><QrStandee /></RequireReceptionOrAdmin>} />

          {/* ── 5. VISITOR ID CARD (DIRECT /badge/:id BLOCKED; ENCRYPTED /b/:code ONLY) ── */}
          <Route path="/badge/:id" element={<Navigate to="/login" replace />} />
          <Route path="/b/:code" element={<BadgePage />} />
          <Route path="/visitor-badge" element={<BadgePage />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  )
}
