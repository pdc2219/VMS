import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Lock, User, Eye, EyeOff, AlertCircle, ArrowLeft, UserCheck } from 'lucide-react'
import { authApi } from '../api/client'
import { useToast } from '../components/Toast'
import { useBranding } from '../utils/branding'
import { appAssetUrl } from '../utils/appPath'

export default function ReceptionLogin() {
  const navigate = useNavigate()
  const toast = useToast()
  const { companyName, companyLogo } = useBranding()
  const [form, setForm] = useState({ username: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async e => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await authApi.login({ ...form, portal: 'reception' })
      const data = res.data
      const role = data.role?.toLowerCase() || (data.username?.toLowerCase() === 'admin' ? 'admin' : 'reception')

      if (role !== 'reception') {
        setError('Access denied: Administrator accounts cannot sign in on the Reception Desk portal. Please use Administrator Login.')
        setLoading(false)
        return
      }

      localStorage.setItem('vms_token', data.token)
      localStorage.setItem('vms_role', role)
      localStorage.setItem('vms_username', data.username)
      if (data.branchId) {
        localStorage.setItem('vms_branch_id', String(data.branchId))
        localStorage.setItem('vms_branch_name', data.branchName || '')
        localStorage.setItem('vms_branch_code', data.branchCode || '')
      } else {
        localStorage.removeItem('vms_branch_id')
        localStorage.removeItem('vms_branch_name')
        localStorage.removeItem('vms_branch_code')
      }
      localStorage.setItem('vms_login_time', Date.now().toString())

      toast(`Welcome, Front Desk Operator (${data.username})${data.branchName ? ` — ${data.branchName}` : ''}!`, 'success')
      navigate('/checkin')
    } catch (err) {
      if (!err.response) {
        setError(`Cannot connect to API server (${err.message || 'Network Error'}). Ensure backend API is running / deployed.`)
      } else if (err.response.status >= 500 || err.response.status === 404) {
        setError(`Server error (HTTP ${err.response.status}): ${err.response.data?.message || 'Backend API unavailable.'}`)
      } else {
        setError(err.response?.data?.message || 'Invalid front desk operator username or password.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-login-wrapper" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: '24px 16px' }}>
      <div className="admin-login-box animate-in" style={{ width: '100%', maxWidth: 420, background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)', padding: '34px 28px' }}>
        
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: 26 }}>
          <img
            src={companyLogo}
            alt={companyName}
            style={{ height: 34, width: 'auto', maxWidth: 200, objectFit: 'contain', margin: '0 auto 12px', display: 'block' }}
            onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
          />
          <span style={{ display: 'inline-block', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', fontSize: '0.72rem', fontWeight: 800, padding: '3px 12px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
            <UserCheck size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} /> Front Desk
          </span>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
            Reception Desk Sign In
          </h1>
          <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0 }}>
            {companyName} &bull; Gate Pass Express Check-In &amp; Badges
          </p>
        </div>

        {error && (
          <div className="admin-login-error" style={{ marginBottom: 16, padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#dc2626', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: 18 }}>
            <label className="form-label" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
              Operator Username <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div className="admin-input-wrap" style={{ position: 'relative' }}>
              <User size={15} className="admin-input-icon" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                className="admin-input-field"
                style={{ width: '100%', paddingLeft: 38, height: 42, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                placeholder="Enter receptionist username"
                value={form.username}
                onChange={e => setForm(p => ({ ...p, username: e.target.value }))}
                required
                autoFocus
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 22 }}>
            <label className="form-label" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
              Password <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div className="admin-input-wrap" style={{ position: 'relative' }}>
              <Lock size={15} className="admin-input-icon" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                className="admin-input-field"
                style={{ width: '100%', paddingLeft: 38, paddingRight: 38, height: 42, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                type={showPass ? 'text' : 'password'}
                placeholder="••••••••"
                value={form.password}
                onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                required
              />
              <button
                type="button"
                className="admin-eye-toggle"
                onClick={() => setShowPass(p => !p)}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                title={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <button
            className="btn btn-primary btn-full btn-lg"
            type="submit"
            disabled={loading}
            style={{ width: '100%', height: 44, borderRadius: 8, background: '#059669', color: '#fff', fontWeight: 700, fontSize: '0.92rem', border: 'none', cursor: 'pointer', boxShadow: '0 4px 12px rgba(5,150,105,0.25)' }}
          >
            {loading ? 'Authenticating...' : 'Sign In to Front Desk Counter'}
          </button>

          {/* Quick Credential Hint & Auto-Fill */}
          <div style={{
            marginTop: 16,
            padding: '10px 12px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: 8,
            fontSize: '0.78rem',
            color: '#166534',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <span>Default: <strong>reception / Reception@123</strong></span>
            <button
              type="button"
              onClick={() => setForm({ username: 'reception', password: 'Reception@123' })}
              style={{
                background: '#059669',
                color: '#fff',
                border: 'none',
                borderRadius: 4,
                padding: '3px 9px',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Auto-Fill
            </button>
          </div>
        </form>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #f1f5f9', textAlign: 'center' }}>
          <Link to="/login" style={{ fontSize: '0.8rem', color: '#64748b', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ArrowLeft size={13} /> Back to Portal Selection
          </Link>
        </div>

      </div>
    </div>
  )
}
