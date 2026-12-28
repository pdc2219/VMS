import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Settings, Save, Building2, Lock, Eye, EyeOff,
  UserCheck, Upload, Mail, Send, CheckCircle2, Trash2, Clock, AlertTriangle, X
} from 'lucide-react'
import { settingsApi, authApi, usersApi } from '../../api/client'
import { useToast } from '../../components/Toast'
import { broadcastBrandingUpdate } from '../../utils/branding'
import { appAssetUrl } from '../../utils/appPath'
import UsersPage from './Users'

export default function AdminSettings() {
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'users' ? 'users' : 'settings'
  const logoFileRef = useRef(null)

  const setActiveTab = (tab) => {
    setSearchParams(tab === 'users' ? { tab: 'users' } : {})
  }

  const [settings, setSettings] = useState({ company_name: '', company_logo: '' })
  const [pwForm, setPwForm] = useState({ username: 'admin', currentPassword: '', newPassword: '', confirmPassword: '' })
  const [smtpForm, setSmtpForm] = useState({
    enabled: true,
    host: 'smtp.gmail.com',
    port: 587,
    enableSsl: true,
    senderEmail: '',
    senderName: 'Visitor Management System',
    username: '',
    password: ''
  })
  const [expiryForm, setExpiryForm] = useState({
    inviteExpiryMinutes: 3,
    kioskScanExpiryMinutes: 2,
    otpExpiryMinutes: 3
  })
  const [loading, setLoading] = useState(false)
  const [logoUploading, setLogoUploading] = useState(false)
  const [pwLoading, setPwLoading] = useState(false)
  const [smtpLoading, setSmtpLoading] = useState(false)
  const [expiryLoading, setExpiryLoading] = useState(false)
  const [testingEmail, setTestingEmail] = useState(false)
  const [testEmailTo, setTestEmailTo] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [showSmtpPw, setShowSmtpPw] = useState(false)
  const [showCleanModal, setShowCleanModal] = useState(false)
  const [cleanConfirmText, setCleanConfirmText] = useState('')
  const [cleaningDb, setCleaningDb] = useState(false)

  useEffect(() => {
    settingsApi.getAll().then(r => {
      const map = {}
      ;(r.data || []).forEach(s => { map[s.key] = s.value || '' })
      setSettings({
        company_name: map.company_name || '',
        company_logo: map.company_logo || ''
      })
    }).catch(() => {})

    settingsApi.getEmailSettings().then(r => {
      if (r.data) {
        setSmtpForm(p => ({ ...p, ...r.data }))
      }
    }).catch(() => {})

    settingsApi.getExpirySettings().then(r => {
      if (r.data) {
        setExpiryForm({
          inviteExpiryMinutes: r.data.inviteExpiryMinutes ?? 3,
          kioskScanExpiryMinutes: r.data.kioskScanExpiryMinutes ?? 2,
          otpExpiryMinutes: r.data.otpExpiryMinutes ?? 3
        })
      }
    }).catch(() => {})
  }, [])

  const handleSave = async e => {
    e.preventDefault()
    setLoading(true)
    try {
      await settingsApi.bulkUpdate([
        { key: 'company_name', value: settings.company_name || '' },
        { key: 'company_logo', value: settings.company_logo || '' },
      ])
      broadcastBrandingUpdate(settings.company_name, settings.company_logo)
      toast('Company name & logo updated across all portals!', 'success')
    } catch {
      toast('Failed to save settings', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleLogoFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLogoUploading(true)

    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = async () => {
        try {
          const maxDim = 420
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
          const w = Math.max(1, Math.round(img.width * scale))
          const h = Math.max(1, Math.round(img.height * scale))
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          const ctx = canvas.getContext('2d')
          ctx.drawImage(img, 0, 0, w, h)
          const dataUrl = canvas.toDataURL('image/png')

          setSettings(p => ({ ...p, company_logo: dataUrl }))
          await settingsApi.update('company_logo', dataUrl)
          broadcastBrandingUpdate(settings.company_name, dataUrl)
          toast('Company logo updated in real time!', 'success')
        } catch {
          toast('Failed to upload logo image', 'error')
        } finally {
          setLogoUploading(false)
        }
      }
      img.onerror = () => {
        toast('Invalid image file selected', 'error')
        setLogoUploading(false)
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const handleClearLogo = async () => {
    setSettings(p => ({ ...p, company_logo: '' }))
    try {
      await settingsApi.update('company_logo', '')
      broadcastBrandingUpdate(settings.company_name, '')
      toast('Logo reset to default.', 'info')
    } catch {}
  }

  const handlePasswordChange = async e => {
    e.preventDefault()
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast('New passwords do not match', 'error')
      return
    }
    if (pwForm.newPassword.length < 6) {
      toast('Password must be at least 6 characters', 'error')
      return
    }
    setPwLoading(true)
    try {
      await authApi.changePassword({
        username: pwForm.username,
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword
      })
      toast('Password changed successfully!', 'success')
      setPwForm(p => ({ ...p, currentPassword: '', newPassword: '', confirmPassword: '' }))
    } catch {
      toast('Current password is incorrect', 'error')
    } finally {
      setPwLoading(false)
    }
  }

  const handleSaveSmtp = async e => {
    e.preventDefault()
    setSmtpLoading(true)
    try {
      const payload = {
        ...smtpForm,
        port: parseInt(smtpForm.port, 10) || 587
      }
      const res = await settingsApi.updateEmailSettings(payload)
      toast(res.data?.message || 'SMTP settings updated in appsettings.json!', 'success')
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update SMTP settings in appsettings.json', 'error')
    } finally {
      setSmtpLoading(false)
    }
  }

  const handleSaveExpiry = async e => {
    e.preventDefault()
    setExpiryLoading(true)
    try {
      const payload = {
        inviteExpiryMinutes: Math.max(1, parseInt(expiryForm.inviteExpiryMinutes, 10) || 3),
        kioskScanExpiryMinutes: Math.max(1, parseInt(expiryForm.kioskScanExpiryMinutes, 10) || 2),
        otpExpiryMinutes: Math.max(1, parseInt(expiryForm.otpExpiryMinutes, 10) || 3)
      }
      const res = await settingsApi.updateExpirySettings(payload)
      setExpiryForm(payload)
      toast(res.data?.message || 'Link & OTP expiry timings updated in appsettings.json!', 'success')
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update expiry settings in appsettings.json', 'error')
    } finally {
      setExpiryLoading(false)
    }
  }

  const handleTestEmail = async () => {
    if (!testEmailTo.trim() || !testEmailTo.includes('@')) {
      toast('Enter a valid recipient email to test SMTP', 'warning')
      return
    }
    setTestingEmail(true)
    try {
      const res = await settingsApi.testEmail(testEmailTo.trim())
      toast(res.data?.message || 'Test email sent!', 'success')
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to send test email', 'error')
    } finally {
      setTestingEmail(false)
    }
  }

  return (
    <div className="page-content animate-in">
      <div className="page-header" style={{ marginBottom: 16 }}>
        <h1 className="page-title">Settings &amp; Administration</h1>
        <p className="page-subtitle">Configure company branding, SMTP email relay, admin credentials, and reception users</p>
      </div>

      {/* 2 Tabs: Setting & User Management */}
      <div style={{ display: 'flex', gap: 12, borderBottom: '2px solid #e2e8f0', marginBottom: 24 }}>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 24px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'settings' ? '3px solid #0f172a' : '3px solid transparent',
            color: activeTab === 'settings' ? '#0f172a' : '#64748b',
            fontWeight: activeTab === 'settings' ? 700 : 500,
            fontSize: '0.92rem',
            cursor: 'pointer',
            marginBottom: -2,
            transition: 'all 0.15s ease'
          }}
        >
          <Settings size={16} />
          <span>Settings</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('users')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 24px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'users' ? '3px solid #0f172a' : '3px solid transparent',
            color: activeTab === 'users' ? '#0f172a' : '#64748b',
            fontWeight: activeTab === 'users' ? 700 : 500,
            fontSize: '0.92rem',
            cursor: 'pointer',
            marginBottom: -2,
            transition: 'all 0.15s ease'
          }}
        >
          <UserCheck size={16} />
          <span>User Management</span>
        </button>
      </div>

      {/* TAB 1: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24, alignItems: 'start' }}>
            {/* Company Settings */}
            <div className="card">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Building2 size={18} />
                  <span className="card-title">Company Settings (Real-Time)</span>
                </div>
                <p className="card-description">Updates company name &amp; logo live across navbar, logins, passes &amp; badges</p>
              </div>
              <form onSubmit={handleSave}>
                <div className="form-group">
                  <label className="form-label">Company Name <span className="required">*</span></label>
                  <input
                    className="form-input"
                    placeholder="e.g. Mtoria Technologies Pvt Ltd"
                    value={settings.company_name || ''}
                    onChange={e => {
                      const val = e.target.value
                      setSettings(p => ({ ...p, company_name: val }))
                      broadcastBrandingUpdate(val, settings.company_logo)
                    }}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Company Logo (Upload or URL)</label>
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    style={{ display: 'none' }}
                  />
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => logoFileRef.current?.click()}
                      disabled={logoUploading}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Upload size={14} /> {logoUploading ? 'Updating...' : 'Upload New Logo'}
                    </button>
                    {settings.company_logo && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={handleClearLogo}
                        style={{ color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <Trash2 size={13} /> Reset Logo
                      </button>
                    )}
                  </div>
                  <input
                    className="form-input"
                    placeholder="https://example.com/logo.png or uploaded image"
                    value={settings.company_logo || ''}
                    onChange={e => {
                      const val = e.target.value
                      setSettings(p => ({ ...p, company_logo: val }))
                      broadcastBrandingUpdate(settings.company_name, val)
                    }}
                  />
                  <div style={{
                    marginTop: 10,
                    padding: '10px 12px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12
                  }}>
                    <img
                      src={settings.company_logo || appAssetUrl('fujifilm-logo.png')}
                      alt="Logo preview"
                      style={{ height: 42, width: 'auto', maxWidth: 160, objectFit: 'contain', borderRadius: 4, background: '#fff', padding: 3, border: '1px solid #e2e8f0' }}
                      onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
                    />
                    <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{settings.company_name || 'Visitor Management System'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Live Header &amp; Badge Preview</div>
                    </div>
                  </div>
                </div>

                <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
                  <Save size={15} /> {loading ? 'Saving...' : 'Save Company Settings'}
                </button>
              </form>
            </div>

            {/* Change Password */}
            <div className="card">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Lock size={18} />
                  <span className="card-title">Change Password</span>
                </div>
                <p className="card-description">Update admin account password</p>
              </div>
              <form onSubmit={handlePasswordChange}>
                <div className="form-group">
                  <label className="form-label">Admin Username</label>
                  <input className="form-input" value={pwForm.username} onChange={e => setPwForm(p => ({ ...p, username: e.target.value }))} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Current Password <span className="required">*</span></label>
                  <div style={{ position: 'relative' }}>
                    <input
                      className="form-input"
                      type={showPw ? 'text' : 'password'}
                      style={{ paddingRight: 36 }}
                      placeholder="Current password"
                      value={pwForm.currentPassword}
                      onChange={e => setPwForm(p => ({ ...p, currentPassword: e.target.value }))}
                      required
                    />
                    <button type="button" onClick={() => setShowPw(p => !p)}
                      style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
                      {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">New Password <span className="required">*</span></label>
                  <input className="form-input" type="password" placeholder="Min 6 characters" value={pwForm.newPassword}
                    onChange={e => setPwForm(p => ({ ...p, newPassword: e.target.value }))} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Confirm New Password <span className="required">*</span></label>
                  <input className="form-input" type="password" placeholder="Re-enter new password" value={pwForm.confirmPassword}
                    onChange={e => setPwForm(p => ({ ...p, confirmPassword: e.target.value }))} required />
                  {pwForm.newPassword && pwForm.confirmPassword && pwForm.newPassword !== pwForm.confirmPassword && (
                    <span className="form-error">Passwords do not match</span>
                  )}
                </div>
                <button className="btn btn-primary btn-full" type="submit" disabled={pwLoading}>
                  <Lock size={15} /> {pwLoading ? 'Changing...' : 'Change Password'}
                </button>
              </form>
            </div>
          </div>

          {/* Email / SMTP Settings (Updates appsettings.json & appsettings.Production.json live) */}
          <div className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Mail size={18} />
                    <span className="card-title">Email / SMTP Settings (appsettings.json)</span>
                  </div>
                  <p className="card-description" style={{ marginTop: 4 }}>
                    Directly updates MailRelay SMTP details in <code>appsettings.json</code> and applies them immediately without server restart.
                  </p>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.84rem', fontWeight: 700, color: smtpForm.enabled ? '#059669' : '#64748b' }}>
                  <input
                    type="checkbox"
                    checked={!!smtpForm.enabled}
                    onChange={e => setSmtpForm(p => ({ ...p, enabled: e.target.checked }))}
                  />
                  <span>{smtpForm.enabled ? 'Email Relay Enabled' : 'Email Relay Disabled'}</span>
                </label>
              </div>
            </div>

            <form onSubmit={handleSaveSmtp}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">SMTP Host <span className="required">*</span></label>
                  <input
                    className="form-input"
                    placeholder="e.g. smtp.gmail.com"
                    value={smtpForm.host || ''}
                    onChange={e => setSmtpForm(p => ({ ...p, host: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">SMTP Port <span className="required">*</span></label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="587"
                    value={smtpForm.port ?? 587}
                    onChange={e => setSmtpForm(p => ({ ...p, port: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Sender Name</label>
                  <input
                    className="form-input"
                    placeholder="Visitor Management System"
                    value={smtpForm.senderName || ''}
                    onChange={e => setSmtpForm(p => ({ ...p, senderName: e.target.value }))}
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Sender Email <span className="required">*</span></label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="noreply@company.com"
                    value={smtpForm.senderEmail || ''}
                    onChange={e => setSmtpForm(p => ({ ...p, senderEmail: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">SMTP Username</label>
                  <input
                    className="form-input"
                    placeholder="SMTP login username"
                    value={smtpForm.username || ''}
                    onChange={e => setSmtpForm(p => ({ ...p, username: e.target.value }))}
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">SMTP Password / App Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      className="form-input"
                      type={showSmtpPw ? 'text' : 'password'}
                      style={{ paddingRight: 36 }}
                      placeholder="Enter SMTP password"
                      value={smtpForm.password || ''}
                      onChange={e => setSmtpForm(p => ({ ...p, password: e.target.value }))}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSmtpPw(p => !p)}
                      style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                    >
                      {showSmtpPw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
                  <input
                    type="checkbox"
                    checked={!!smtpForm.enableSsl}
                    onChange={e => setSmtpForm(p => ({ ...p, enableSsl: e.target.checked }))}
                  />
                  <span>Enable SSL / TLS Encryption (Recommended for Port 587 / 465)</span>
                </label>

                <button className="btn btn-primary" type="submit" disabled={smtpLoading} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Save size={15} /> {smtpLoading ? 'Updating appsettings.json...' : 'Save SMTP Settings'}
                </button>
              </div>
            </form>

            {/* Quick Test Email Row */}
            <div style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap'
            }}>
              <input
                type="email"
                className="form-input"
                style={{ maxWidth: 300, height: 36 }}
                placeholder="Enter test recipient email..."
                value={testEmailTo}
                onChange={e => setTestEmailTo(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleTestEmail}
                disabled={testingEmail}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 36 }}
              >
                <Send size={13} /> {testingEmail ? 'Sending...' : 'Send Test Email'}
              </button>
              <span style={{ fontSize: '0.76rem', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle2 size={13} color="#059669" /> Save SMTP first before sending test email
              </span>
            </div>
          </div>

          {/* Link & OTP Expiry Settings (Updates LinkExpiry in appsettings.json live) */}
          <div className="card">
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={18} />
                <span className="card-title">Link &amp; OTP Expiry Timing (appsettings.json)</span>
              </div>
              <p className="card-description" style={{ marginTop: 4 }}>
                Manage expiry durations stored in <code>LinkExpiry</code> inside <code>appsettings.json</code>. Changes apply immediately to new invite links, QR scans, and OTPs.
              </p>
            </div>

            <form onSubmit={handleSaveExpiry}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Host Share Invite Link (Minutes) <span className="required">*</span></label>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    className="form-input"
                    value={expiryForm.inviteExpiryMinutes}
                    onChange={e => setExpiryForm(p => ({ ...p, inviteExpiryMinutes: e.target.value }))}
                    required
                  />
                  <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                    Applies to External &amp; Internal shared links (e.g. 3 for testing, 30 for production)
                  </span>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">QR Standee Scan Session (Minutes) <span className="required">*</span></label>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    className="form-input"
                    value={expiryForm.kioskScanExpiryMinutes}
                    onChange={e => setExpiryForm(p => ({ ...p, kioskScanExpiryMinutes: e.target.value }))}
                    required
                  />
                  <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                    Applies when a visitor scans the Standee QR (e.g. 2 for testing, 15 for production)
                  </span>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Visitor Email OTP Validity (Minutes) <span className="required">*</span></label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    className="form-input"
                    value={expiryForm.otpExpiryMinutes}
                    onChange={e => setExpiryForm(p => ({ ...p, otpExpiryMinutes: e.target.value }))}
                    required
                  />
                  <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                    Applies to visitor 4-digit Email OTP verification
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                <button className="btn btn-primary" type="submit" disabled={expiryLoading} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Save size={15} /> {expiryLoading ? 'Saving Expiry Settings...' : 'Save Expiry Timing'}
                </button>
              </div>
            </form>
          </div>

          {/* Data Maintenance: Clean Visitor Records */}
          <div className="card" style={{ border: '1.5px solid #fecaca' }}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#991b1b' }}>
                    <Trash2 size={18} color="#dc2626" />
                    <span className="card-title" style={{ color: '#991b1b' }}>Clean Visitor Records (Data Reset)</span>
                  </div>
                  <p className="card-description" style={{ marginTop: 4 }}>
                    Deletes all visitor check-in/out logs, appointments, and invite links while preserving Admin, Reception users, Employees, Departments, and Settings.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => { setCleanConfirmText(''); setShowCleanModal(true); }}
                  style={{ background: '#dc2626', borderColor: '#dc2626', color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Trash2 size={14} /> Clean Visitor Records
                </button>
              </div>
            </div>
          </div>

          {showCleanModal && (
            <div className="modal-overlay" onClick={() => !cleaningDb && setShowCleanModal(false)} style={{ zIndex: 1100 }}>
              <div className="modal animate-in" style={{ maxWidth: 460, width: '95%', padding: 0, overflow: 'hidden' }} onClick={e => e.stopPropagation()}>
                <div className="modal-header" style={{ background: '#fef2f2', borderBottom: '1px solid #fecaca', padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#991b1b' }}>
                    <AlertTriangle size={18} color="#dc2626" />
                    <span className="modal-title" style={{ color: '#991b1b', fontWeight: 800 }}>Confirm Clean Visitor Records</span>
                  </div>
                  <button type="button" onClick={() => !cleaningDb && setShowCleanModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                    <X size={18} />
                  </button>
                </div>
                <div className="modal-body" style={{ padding: '18px 20px' }}>
                  <p style={{ margin: '0 0 10px', fontSize: '0.86rem', color: '#1e293b', lineHeight: 1.5 }}>
                    This action will delete all <strong>Visitors, Appointments, and Invite Links</strong>.
                  </p>
                  <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
                    Type <code>CLEAN</code> to confirm:
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Type CLEAN"
                    value={cleanConfirmText}
                    onChange={e => setCleanConfirmText(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="modal-footer" style={{ padding: '12px 18px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={cleaningDb} onClick={() => setShowCleanModal(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={cleaningDb || cleanConfirmText.trim().toUpperCase() !== 'CLEAN'}
                    onClick={async () => {
                      setCleaningDb(true)
                      try {
                        const res = await usersApi.cleanDatabase()
                        toast(res.data?.message || 'Visitor records cleaned successfully!', 'success')
                        setShowCleanModal(false)
                      } catch (err) {
                        toast(err.response?.data?.message || 'Failed to clean visitor records', 'error')
                      } finally {
                        setCleaningDb(false)
                      }
                    }}
                    style={{ background: '#dc2626', borderColor: '#dc2626', color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <Trash2 size={13} /> {cleaningDb ? 'Cleaning...' : 'Delete Visitor Records'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="animate-in">
          <UsersPage isEmbedded={true} />
        </div>
      )}
    </div>
  )
}
