import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Phone, ArrowLeft, ArrowRight, ShieldCheck, RefreshCw, AlertCircle, CheckCircle, Mail, User } from 'lucide-react'
import { authApi, employeesApi } from '../api/client'
import { useToast } from '../components/Toast'
import { useBranding } from '../utils/branding'
import { appAssetUrl } from '../utils/appPath'

export default function EmployeeLogin() {
  const navigate = useNavigate()
  const toast = useToast()
  const { companyName, companyLogo } = useBranding()

  const [identifier, setIdentifier] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [matchedEmp, setMatchedEmp] = useState(null)
  const [serverOtp, setServerOtp] = useState('')
  const [sentEmail, setSentEmail] = useState('')

  // 1. Send OTP
  const handleSendOtp = async (e) => {
    e.preventDefault()
    const clean = identifier.trim()
    if (!clean) {
      setError('Please enter your 10-digit mobile number or employee email')
      return
    }

    setError('')
    setLoading(true)
    try {
      // Find employee by mobile or email
      const empRes = await employeesApi.getAll()
      const list = empRes.data?.employees || empRes.data || []
      const found = list.find(emp => 
        (emp.mobile && emp.mobile.replace(/\D/g, '') === clean.replace(/\D/g, '')) ||
        (emp.email && emp.email.toLowerCase() === clean.toLowerCase())
      )

      if (!found) {
        setError('No employee account found with this mobile or email. Please contact Admin.')
        setLoading(false)
        return
      }

      setMatchedEmp(found)
      const targetMobile = found.mobile?.replace(/\D/g, '') || clean
      const res = await authApi.sendOtp(targetMobile, found.email)
      setOtpSent(true)
      const genOtp = res.data?.otp || ''
      const emailRecipient = res.data?.sentToEmail || found.email || ''
      setServerOtp(genOtp)
      setSentEmail(emailRecipient)
      if (genOtp) {
        setOtp(genOtp)
      }
      if (emailRecipient) {
        toast(`Code sent to email: ${emailRecipient}`, 'success')
      } else {
        toast('Verification code generated', 'success')
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send verification code. Please check connection.')
    } finally {
      setLoading(false)
    }
  }

  // 2. Verify OTP
  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    if (!otp.trim() || otp.trim().length < 4) {
      setError('Please enter the 4-digit verification code')
      return
    }

    setError('')
    setLoading(true)
    try {
      const targetMobile = matchedEmp?.mobile?.replace(/\D/g, '') || identifier.replace(/\D/g, '')
      await authApi.verifyOtp(targetMobile, otp.trim())

      localStorage.setItem('vms_employee_session', JSON.stringify(matchedEmp))
      localStorage.setItem('vms_role', 'employee')
      localStorage.setItem('vms_username', matchedEmp.name)
      localStorage.setItem('vms_login_time', Date.now().toString())

      toast(`Welcome ${matchedEmp.name}! Employee Workspace loaded.`, 'success')
      navigate('/employee/portal')
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-login-wrapper" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: '24px 16px' }}>
      <div className="admin-login-box animate-in" style={{ width: '100%', maxWidth: 420, background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)', padding: '32px 28px' }}>
        
        {/* Brand Logo & Header */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <img
            src={companyLogo}
            alt={companyName}
            style={{ height: 34, width: 'auto', maxWidth: 200, objectFit: 'contain', margin: '0 auto 12px', display: 'block' }}
            onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
          />
          <span style={{ display: 'inline-block', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.72rem', fontWeight: 800, padding: '3px 10px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
            Host Employee
          </span>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
            Host Employee Portal
          </h1>
          <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0 }}>
            {companyName} &bull; Approve visitor requests &amp; schedules
          </p>
        </div>

        {error && (
          <div className="admin-login-error" style={{ marginBottom: 16, padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#dc2626', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {!otpSent ? (
          <form onSubmit={handleSendOtp}>
            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                Registered Mobile or Email <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <div className="admin-input-wrap" style={{ position: 'relative' }}>
                <Phone size={15} className="admin-input-icon" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  className="admin-input-field"
                  style={{ width: '100%', paddingLeft: 38, height: 42, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  placeholder="e.g. 9810001234 or email"
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  disabled={loading}
                  required
                  autoFocus
                />
              </div>
            </div>

            <button
              className="btn btn-primary btn-full btn-lg"
              type="submit"
              disabled={loading || !identifier.trim()}
              style={{ width: '100%', height: 44, borderRadius: 8, background: '#2563eb', color: '#fff', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', cursor: 'pointer' }}
            >
              {loading ? (
                <>
                  <RefreshCw size={15} className="spin" /> Sending Code...
                </>
              ) : (
                <>
                  Get Verification Code <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
              <div style={{ fontSize: '0.85rem', color: '#166534', fontWeight: 800 }}>
                ✓ Verification Code Sent
              </div>
              <div style={{ fontSize: '0.78rem', color: '#374151', marginTop: 4 }}>
                Host: <strong>{matchedEmp?.name || identifier}</strong>
              </div>
              {sentEmail && (
                <div style={{ fontSize: '0.74rem', color: '#059669', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Mail size={12} /> Emailed to: <strong>{sentEmail}</strong>
                </div>
              )}
            </div>

            {/* Quick Login Badge */}
            {serverOtp && (
              <div style={{ background: '#fff7ed', border: '1px dashed #fdba74', borderRadius: 8, padding: '8px 12px', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.76rem', color: '#9a3412' }}>
                  Your Code: <strong style={{ letterSpacing: '2px', fontSize: '0.98rem', color: '#ea580c' }}>{serverOtp}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setOtp(serverOtp)}
                  style={{ background: '#ea580c', color: '#fff', border: 'none', borderRadius: 4, padding: '3px 8px', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Auto-Fill
                </button>
              </div>
            )}

            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                Enter 4-Digit Verification Code
              </label>
              <input
                className="form-input text-center font-mono"
                style={{ width: '100%', height: 46, borderRadius: 8, border: '1.5px solid #cbd5e1', fontSize: '1.4rem', letterSpacing: '0.3em', textAlign: 'center', fontWeight: 700 }}
                maxLength={6}
                placeholder="••••"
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
              style={{ width: '100%', height: 44, borderRadius: 8, background: '#16a34a', color: '#fff', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', cursor: 'pointer', marginBottom: 8 }}
            >
              {loading ? 'Verifying...' : 'Verify & Open Portal'}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-full btn-sm"
              style={{ width: '100%', height: 34, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, color: '#64748b', fontSize: '0.78rem', cursor: 'pointer' }}
              onClick={() => { setOtpSent(false); setOtp(''); }}
            >
              Change Mobile / Email
            </button>
          </form>
        )}

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #f1f5f9', textAlign: 'center' }}>
          <Link to="/login" style={{ fontSize: '0.8rem', color: '#64748b', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ArrowLeft size={13} /> Back to Portal Selection
          </Link>
        </div>

      </div>
    </div>
  )
}
