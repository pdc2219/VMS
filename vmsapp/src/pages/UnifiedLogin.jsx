import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Building2, Lock, User, Eye, EyeOff, AlertCircle,
  Phone, ArrowRight, QrCode, Smartphone, ShieldCheck, UserCheck, CheckCircle,
  Briefcase
} from 'lucide-react'
import { authApi, settingsApi, employeesApi } from '../api/client'
import { useToast } from '../components/Toast'

export default function UnifiedLogin() {
  const navigate = useNavigate()
  const toast = useToast()

  // Organization settings
  const [companyName, setCompanyName] = useState('Visitor Management System')
  const [companyLogo, setCompanyLogo] = useState('')

  // Employees directory for auto-identification
  const [employees, setEmployees] = useState([])

  // Single Identifier: Username or Mobile
  const [identifier, setIdentifier] = useState('')
  const [manualMode, setManualMode] = useState(null) // null (auto-detect) | 'password' | 'otp'

  // Password field state
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)

  // OTP field state
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [simulatedOtp, setSimulatedOtp] = useState('')

  const [error, setError] = useState('')

  useEffect(() => {
    settingsApi.getAll()
      .then(res => {
        const map = {}
        res.data?.forEach(s => map[s.key] = s.value || '')
        if (map.company_name) setCompanyName(map.company_name)
        if (map.company_logo) setCompanyLogo(map.company_logo)
      })
      .catch(() => {})

    employeesApi.getAll()
      .then(r => setEmployees(r.data?.employees || r.data || []))
      .catch(() => {})
  }, [])

  // ── AUTO-DETECT IDENTIFIER TYPE ──
  const cleanId = identifier.trim().toLowerCase()
  const is10DigitMobile = /^\d{10}$/.test(identifier.trim())

  // Check if identifier belongs to an Employee
  const matchedEmployee = employees.find(e => 
    e.mobile === identifier.trim() || 
    (e.email && e.email.toLowerCase() === cleanId) ||
    (e.name && e.name.toLowerCase() === cleanId)
  )

  const activeMode = manualMode !== null 
    ? manualMode 
    : (is10DigitMobile || matchedEmployee ? 'otp' : 'password')

  // Detected account hint: 'admin' | 'reception' | 'employee' | 'visitor'
  const detectedRole = cleanId === 'admin' 
    ? 'admin' 
    : (cleanId === 'reception' 
      ? 'reception' 
      : (matchedEmployee ? 'employee' : (is10DigitMobile ? 'visitor' : null)))

  // ── 1. PASSWORD SIGN IN (ADMIN / RECEPTION) ──
  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    if (!identifier.trim()) {
      setError('Please enter your User ID or Username')
      return
    }
    if (!password) {
      setError('Please enter your password')
      return
    }

    setError('')
    setLoading(true)
    try {
      const res = await authApi.login({
        username: identifier.trim(),
        password: password
      })
      const data = res.data
      const role = data.role || (data.username?.toLowerCase() === 'admin' ? 'admin' : 'reception')

      localStorage.setItem('vms_token', data.token)
      localStorage.setItem('vms_role', role)
      localStorage.setItem('vms_username', data.username)
      localStorage.setItem('vms_login_time', Date.now().toString())

      if (role === 'admin') {
        toast(`Welcome Administrator (${data.username})!`, 'success')
        navigate('/admin/dashboard')
      } else {
        toast(`Welcome Receptionist (${data.username})!`, 'success')
        navigate('/checkin')
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid User ID or Password')
    } finally {
      setLoading(false)
    }
  }

  // ── 2. MOBILE OTP SEND (VISITOR / EMPLOYEE) ──
  const handleSendOtp = async (e) => {
    e.preventDefault()
    const targetMobile = matchedEmployee ? matchedEmployee.mobile : identifier.trim()
    if (!/^\d{10}$/.test(targetMobile)) {
      setError('Please enter a valid 10-digit mobile number')
      return
    }

    setError('')
    setLoading(true)
    try {
      const res = await authApi.sendOtp(targetMobile)
      const otpCode = res.data?.otp || ''
      setSimulatedOtp(otpCode)
      setOtpSent(true)
      toast(otpCode ? `OTP Sent: ${otpCode}` : 'OTP sent to mobile', 'success')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP')
    } finally {
      setLoading(false)
    }
  }

  // ── 3. MOBILE OTP VERIFY (VISITOR / EMPLOYEE) ──
  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    if (!otp.trim()) {
      setError('Please enter verification OTP')
      return
    }

    const targetMobile = matchedEmployee ? matchedEmployee.mobile : identifier.trim()

    setError('')
    setLoading(true)
    try {
      await authApi.verifyOtp(targetMobile, otp.trim())
      
      // If it's an employee:
      if (matchedEmployee) {
        localStorage.setItem('vms_employee_session', JSON.stringify(matchedEmployee))
        localStorage.setItem('vms_role', 'employee')
        localStorage.setItem('vms_username', matchedEmployee.name)
        localStorage.setItem('vms_login_time', Date.now().toString())
        toast(`Welcome ${matchedEmployee.name}! Employee Portal loaded.`, 'success')
        navigate('/employee/portal')
      } else {
        // Otherwise, it's a visitor:
        localStorage.setItem('vms_visitor_session', JSON.stringify({ mobile: targetMobile }))
        localStorage.setItem('vms_login_time', Date.now().toString())
        toast('OTP Verified! Welcome to Visitor Pass.', 'success')
        navigate('/visitor/portal')
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired OTP')
    } finally {
      setLoading(false)
    }
  }

  // Quick autofill helper
  const fillCred = (u, p = null) => {
    setIdentifier(u)
    if (p) {
      setPassword(p)
      setManualMode('password')
    } else {
      setManualMode('otp')
    }
    setError('')
  }

  return (
    <div className="admin-login-wrapper">
      <div className={`admin-login-box ${detectedRole ? `theme-${detectedRole}` : ''} animate-in`}>
        
        {/* Brand Header with strict 94px Logo */}
        <div className="admin-login-brand">
          <div className="admin-login-icon">
            {companyLogo ? (
              <img src={companyLogo} alt="Logo" style={{ width: 94, height: 94, objectFit: 'contain' }} />
            ) : detectedRole === 'admin' ? (
              <ShieldCheck size={46} color="#0f172a" />
            ) : detectedRole === 'reception' ? (
              <UserCheck size={46} color="#059669" />
            ) : detectedRole === 'employee' ? (
              <Briefcase size={46} color="#2563eb" />
            ) : detectedRole === 'visitor' ? (
              <Smartphone size={46} color="#2563eb" />
            ) : (
              <Building2 size={46} />
            )}
          </div>
          <h1 className="admin-login-title">{companyName}</h1>
          <p className="admin-login-sub">Unified Access &amp; Sign-In System</p>
        </div>

        {/* Real-time System Detection Pill */}
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          {detectedRole === 'admin' && (
            <span className="theme-tag" style={{ background: '#0f172a', color: '#fff', border: '1px solid #334155' }}>
              <ShieldCheck size={12} /> Detected: Administrator Console
            </span>
          )}
          {detectedRole === 'reception' && (
            <span className="theme-tag" style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
              <UserCheck size={12} /> Detected: Reception Operator Account
            </span>
          )}
          {detectedRole === 'employee' && (
            <span className="theme-tag" style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>
              <Briefcase size={12} /> Detected: Employee ({matchedEmployee.name} · {matchedEmployee.department || 'Staff'})
            </span>
          )}
          {detectedRole === 'visitor' && (
            <span className="theme-tag" style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>
              <Smartphone size={12} /> Detected: Visitor 10-Digit Mobile Pass
            </span>
          )}
          {!detectedRole && (
            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
              Enter User ID, Employee Mobile, or Visitor Mobile:
            </span>
          )}
        </div>

        {error && (
          <div className="admin-login-error">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        {/* ── SINGLE UNIFIED FORM ── */}
        <div>
          {/* IDENTIFIER FIELD */}
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>User ID / Mobile Number</span>
              {activeMode === 'otp' ? (
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.75rem', cursor: 'pointer', padding: 0 }}
                  onClick={() => { setManualMode('password'); setOtpSent(false); }}
                >
                  Use Password
                </button>
              ) : (
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.75rem', cursor: 'pointer', padding: 0 }}
                  onClick={() => { setManualMode('otp'); }}
                >
                  Use Mobile OTP
                </button>
              )}
            </label>
            <div className="admin-input-wrap">
              {activeMode === 'otp' ? (
                <Phone size={15} className="admin-input-icon" />
              ) : (
                <User size={15} className="admin-input-icon" />
              )}
              <input
                className="admin-input-field"
                placeholder="admin, reception, or 9876543210"
                value={identifier}
                onChange={e => {
                  setIdentifier(e.target.value)
                  setError('')
                  if (manualMode !== null && e.target.value === '') {
                    setManualMode(null)
                  }
                }}
                disabled={loading || otpSent}
                autoFocus
                required
              />
            </div>
          </div>

          {/* MODE A: PASSWORD AUTHENTICATION (STAFF / ADMIN / RECEPTION) */}
          {activeMode === 'password' && (
            <form onSubmit={handlePasswordSubmit}>
              <div className="form-group">
                <label className="form-label">Password</label>
                <div className="admin-input-wrap">
                  <Lock size={15} className="admin-input-icon" />
                  <input
                    className="admin-input-field"
                    type={showPass ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    disabled={loading}
                    required
                  />
                  <button
                    type="button"
                    className="admin-eye-toggle"
                    onClick={() => setShowPass(p => !p)}
                    title={showPass ? 'Hide password' : 'Show password'}
                  >
                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                className="btn btn-primary btn-full btn-lg"
                style={{
                  background: detectedRole === 'admin' ? '#0f172a' : detectedRole === 'reception' ? '#059669' : '#2563eb',
                  borderColor: detectedRole === 'admin' ? '#0f172a' : detectedRole === 'reception' ? '#059669' : '#2563eb'
                }}
                type="submit"
                disabled={loading}
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>
            </form>
          )}

          {/* MODE B: MOBILE OTP AUTHENTICATION (EMPLOYEE & VISITOR) */}
          {activeMode === 'otp' && (
            <div>
              {!otpSent ? (
                <form onSubmit={handleSendOtp}>
                  <button
                    className="btn btn-primary btn-full btn-lg"
                    style={{ background: '#2563eb', borderColor: '#2563eb' }}
                    type="submit"
                    disabled={loading || !identifier.trim()}
                  >
                    {loading ? 'Sending OTP...' : <>Send Verification OTP <ArrowRight size={14} /></>}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp}>
                  <div style={{ marginBottom: 12, fontSize: '0.8rem', color: '#475569' }}>
                    OTP sent to <strong>+91 {matchedEmployee ? matchedEmployee.mobile : identifier}</strong>
                    {simulatedOtp && (
                      <span style={{ display: 'block', color: '#b45309', fontWeight: 600, marginTop: 4 }}>
                        Demo OTP: {simulatedOtp}
                      </span>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="form-label">Enter 6-Digit OTP</label>
                    <input
                      className="form-input text-center font-mono"
                      style={{ fontSize: '1.25rem', letterSpacing: '0.25em' }}
                      maxLength={6}
                      placeholder="••••••"
                      value={otp}
                      onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                      disabled={loading}
                      required
                      autoFocus
                    />
                  </div>

                  <button
                    className="btn btn-primary btn-full btn-lg"
                    type="submit"
                    disabled={loading || otp.length < 4}
                  >
                    {loading ? 'Verifying...' : (matchedEmployee ? 'Enter Employee Portal' : 'Verify & Enter Pass')}
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary btn-full btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => { setOtpSent(false); setOtp(''); }}
                  >
                    Change Number
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Quick Credential Helpers */}
          <div className="admin-default-cred" style={{ marginTop: 14, textAlign: 'left', lineHeight: 1.6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: '#0f172a', fontWeight: 700 }}>⚫ Admin:</span>
              <button
                type="button"
                onClick={() => fillCred('admin', 'Admin@123')}
                style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '1px 7px', borderRadius: 4, fontSize: '0.72rem', cursor: 'pointer', fontFamily: 'monospace' }}
              >
                admin / Admin@123
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: '#059669', fontWeight: 700 }}>🟢 Reception:</span>
              <button
                type="button"
                onClick={() => fillCred('reception', 'Reception@123')}
                style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '1px 7px', borderRadius: 4, fontSize: '0.72rem', cursor: 'pointer', fontFamily: 'monospace' }}
              >
                reception / Reception@123
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: '#2563eb', fontWeight: 700 }}>👤 Employee:</span>
              <button
                type="button"
                onClick={() => fillCred('9810001234')}
                style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '1px 7px', borderRadius: 4, fontSize: '0.72rem', cursor: 'pointer', fontFamily: 'monospace' }}
              >
                9810001234 (Rajesh Kumar - IT)
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ color: '#64748b', fontWeight: 700 }}>📱 Visitor:</span>
              <button
                type="button"
                onClick={() => fillCred('9999988888')}
                style={{ background: '#f8fafc', color: '#475569', border: '1px solid #e2e8f0', padding: '1px 7px', borderRadius: 4, fontSize: '0.72rem', cursor: 'pointer', fontFamily: 'monospace' }}
              >
                9999988888 (Mobile Pass)
              </button>
            </div>
          </div>

        </div>

        {/* ── TOUCHLESS QR STAND-ALONE LINK ── */}
        <div className="admin-login-footer" style={{ marginTop: 18, paddingTop: 14 }}>
          <div className="login-quick-banner" style={{ marginTop: 0 }}>
            <span className="login-quick-banner-text">
              <QrCode size={14} color="#2563eb" /> Touchless Pass:
            </span>
            <Link to="/qr-standee" className="login-quick-btn" title="Open QR Code Standee">
              <QrCode size={12} /> QR Standee
            </Link>
          </div>
        </div>

      </div>
    </div>
  )
}
