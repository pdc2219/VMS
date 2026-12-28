import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Lock, User, Eye, EyeOff, AlertCircle, ArrowLeft, Shield } from 'lucide-react'
import { authApi } from '../../api/client'
import { useToast } from '../../components/Toast'
import { useBranding } from '../../utils/branding'
import { appAssetUrl } from '../../utils/appPath'

export default function AdminLogin() {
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
      const res = await authApi.login({ ...form, portal: 'admin' })
      const data = res.data
      const role = data.role?.toLowerCase() || (data.username?.toLowerCase() === 'admin' ? 'admin' : 'reception')
      
      if (role !== 'admin') {
        setError('Access denied: This portal is reserved for System Administrators. Please use Reception Login.')
        setLoading(false)
        return
      }

      localStorage.setItem('vms_token', data.token)
      localStorage.setItem('vms_role', 'admin')
      localStorage.setItem('vms_username', data.username)
      localStorage.removeItem('vms_branch_id')
      localStorage.removeItem('vms_branch_name')
      localStorage.removeItem('vms_branch_code')
      localStorage.setItem('vms_login_time', Date.now().toString())

      toast(`Welcome Administrator (${data.username})!`, 'success')
      navigate('/admin/dashboard')
    } catch (err) {
      if (!err.response) {
        setError(`Cannot connect to API server (${err.message || 'Network Error'}). Ensure backend API is running / deployed.`)
      } else if (err.response.status >= 500 || err.response.status === 404) {
        setError(`Server error (HTTP ${err.response.status}): ${err.response.data?.message || 'Backend API unavailable.'}`)
      } else {
        setError(err.response?.data?.message || 'Invalid administrator username or password.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-login-wrapper" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', padding: '24px 16px' }}>
      <div className="admin-login-box animate-in" style={{ width: '100%', maxWidth: 420, background: '#1e293b', borderRadius: 16, border: '1px solid #334155', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.4)', padding: '34px 28px' }}>
        
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: 26 }}>
          <div style={{ background: '#ffffff', borderRadius: 8, padding: '6px 12px', display: 'inline-block', margin: '0 auto 12px' }}>
            <img
              src={companyLogo}
              alt={companyName}
              style={{ height: 26, width: 'auto', maxWidth: 180, objectFit: 'contain', display: 'block' }}
              onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
            />
          </div>
          <br />
          <span style={{ display: 'inline-block', background: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)', fontSize: '0.72rem', fontWeight: 800, padding: '3px 12px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
            <Shield size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} /> Admin Suite
          </span>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#f8fafc', margin: '0 0 4px' }}>
            Administrator Sign In
          </h1>
          <p style={{ fontSize: '0.82rem', color: '#94a3b8', margin: 0 }}>
            {companyName} &bull; Master controls &amp; settings
          </p>
        </div>

        {error && (
          <div className="admin-login-error" style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', borderRadius: 8, color: '#fca5a5', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: 18 }}>
            <label className="form-label" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
              Admin Username <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div className="admin-input-wrap" style={{ position: 'relative' }}>
              <User size={15} className="admin-input-icon" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
              <input
                className="admin-input-field"
                style={{ width: '100%', paddingLeft: 38, height: 42, borderRadius: 8, border: '1px solid #475569', background: '#0f172a', color: '#f8fafc', fontSize: '0.9rem' }}
                placeholder="Enter admin username"
                value={form.username}
                onChange={e => setForm(p => ({ ...p, username: e.target.value }))}
                required
                autoFocus
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 22 }}>
            <label className="form-label" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
              Admin Password <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div className="admin-input-wrap" style={{ position: 'relative' }}>
              <Lock size={15} className="admin-input-icon" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
              <input
                className="admin-input-field"
                style={{ width: '100%', paddingLeft: 38, paddingRight: 38, height: 42, borderRadius: 8, border: '1px solid #475569', background: '#0f172a', color: '#f8fafc', fontSize: '0.9rem' }}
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
            style={{ width: '100%', height: 44, borderRadius: 8, background: '#2563eb', color: '#fff', fontWeight: 700, fontSize: '0.92rem', border: 'none', cursor: 'pointer', boxShadow: '0 4px 12px rgba(37,99,235,0.3)' }}
          >
            {loading ? 'Authenticating...' : 'Sign In as Administrator'}
          </button>
        </form>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #334155', textAlign: 'center' }}>
          <Link to="/login" style={{ fontSize: '0.8rem', color: '#94a3b8', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ArrowLeft size={13} /> Back to Portal Selection
          </Link>
        </div>

      </div>
    </div>
  )
}
