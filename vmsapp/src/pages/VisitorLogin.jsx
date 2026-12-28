import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Phone, ArrowLeft, ArrowRight, RefreshCw, AlertCircle, QrCode } from 'lucide-react'
import { authApi } from '../api/client'
import { useToast } from '../components/Toast'
import { appAssetUrl } from '../utils/appPath'

export default function VisitorLogin() {
  const navigate = useNavigate()
  const toast = useToast()

  const [mobile, setMobile] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [serverOtp, setServerOtp] = useState('')

  // 1. Send OTP
  const handleSendOtp = async (e) => {
    e.preventDefault()
    const clean = mobile.trim().replace(/\D/g, '')
    if (clean.length !== 10) {
      setError('Please enter a valid 10-digit mobile number')
      return
    }

    setError('')
    setLoading(true)
    try {
      const res = await authApi.sendOtp(clean)
      setOtpSent(true)
      const genOtp = res.data?.otp || ''
      setServerOtp(genOtp)
      if (genOtp) setOtp(genOtp)
      toast(`Verification code: ${genOtp || 'sent to mobile'}`, 'success')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP code. Please check connection.')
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

    const clean = mobile.trim().replace(/\D/g, '')
    setError('')
    setLoading(true)
    try {
      await authApi.verifyOtp(clean, otp.trim())
      localStorage.setItem('vms_visitor_session', JSON.stringify({ mobile: clean }))
      localStorage.setItem('vms_login_time', Date.now().toString())

      toast('Verified! Welcome to your Visitor Portal.', 'success')
      navigate('/visitor/portal')
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired OTP code.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-login-wrapper" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: '16px 12px' }}>
      <div className="admin-login-box animate-in" style={{ width: '100%', maxWidth: 410, background: '#ffffff', borderRadius: 14, border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)', padding: '20px 20px' }}>
        
        {/* VMS Graphic Banner */}
        <div style={{ overflow: 'hidden', borderRadius: 10, marginBottom: 14, border: '1px solid #fee2e2', background: '#fff', boxShadow: '0 2px 8px rgba(220,38,38,0.06)' }}>
          <img
            src={appAssetUrl('vms-banner.jpg')}
            alt="VMS Banner"
            style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }}
          />
        </div>

        {/* Brand Header (Compact) */}
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 6 }}>
            <img
              src={appAssetUrl('fujifilm-logo.png')}
              alt="FUJIFILM"
              style={{ height: 22, width: 'auto', objectFit: 'contain' }}
            />
            <span style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Guest / Visitor
            </span>
          </div>
          <h1 style={{ fontSize: '1.18rem', fontWeight: 800, color: '#0f172a', margin: '0 0 2px' }}>
            Visitor Pass Portal
          </h1>
          <p style={{ fontSize: '0.78rem', color: '#64748b', margin: 0 }}>
            Enter registered mobile number to open digital gate pass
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
                10-Digit Mobile Number <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <div className="admin-input-wrap" style={{ position: 'relative' }}>
                <Phone size={15} className="admin-input-icon" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  className="admin-input-field"
                  style={{ width: '100%', paddingLeft: 38, height: 42, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  type="tel"
                  maxLength={10}
                  placeholder="Enter your 10-digit mobile"
                  value={mobile}
                  onChange={e => setMobile(e.target.value.replace(/\D/g, ''))}
                  disabled={loading}
                  required
                  autoFocus
                />
              </div>
            </div>

            <button
              className="btn btn-primary btn-full btn-lg"
              type="submit"
              disabled={loading || mobile.length !== 10}
              style={{ width: '100%', height: 44, borderRadius: 8, background: '#2563eb', color: '#fff', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', cursor: 'pointer' }}
            >
              {loading ? (
                <>
                  <RefreshCw size={15} className="spin" /> Sending OTP...
                </>
              ) : (
                <>
                  Send Verification OTP <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 14px', marginBottom: 14 }}>
              <div style={{ fontSize: '0.82rem', color: '#166534', fontWeight: 700 }}>
                ✓ Verification Code Sent to +91 {mobile}
              </div>
            </div>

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
              {loading ? 'Verifying...' : 'Verify & View Passes'}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-full btn-sm"
              style={{ width: '100%', height: 34, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, color: '#64748b', fontSize: '0.78rem', cursor: 'pointer' }}
              onClick={() => { setOtpSent(false); setOtp(''); }}
            >
              Change Mobile Number
            </button>
          </form>
        )}

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link to="/login" style={{ fontSize: '0.8rem', color: '#64748b', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ArrowLeft size={13} /> Portals
          </Link>
          <Link to="/self-checkin" style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <QrCode size={13} /> Self Check-In Kiosk
          </Link>
        </div>

      </div>
    </div>
  )
}
