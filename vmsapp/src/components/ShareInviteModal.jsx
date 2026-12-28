import { useState, useEffect } from 'react'
import {
  User, Mail, Phone, Clock, Share2, Send, Copy, Link2, X, Building2, Globe, MapPin
} from 'lucide-react'
import { invitesApi, employeesApi, settingsApi, branchesApi } from '../api/client'
import { useToast } from './Toast'
import VisitorCategoryBadge from './VisitorCategoryBadge'

export default function ShareInviteModal({
  isOpen,
  onClose,
  employee = null,
  allowHostSelect = false,
  lockedCategory = null,
  defaultCategory = 'External',
  embedded = false
}) {
  const toast = useToast()
  const [visitorCategory, setVisitorCategory] = useState(
    String(lockedCategory || defaultCategory || '').toLowerCase() === 'internal' ? 'Internal' : 'External'
  )
  const [selectedHostId, setSelectedHostId] = useState(employee?.id ? String(employee.id) : '')
  const [hosts, setHosts] = useState([])
  const [branches, setBranches] = useState([])
  const [selectedBranchId, setSelectedBranchId] = useState(
    employee?.branchId ? String(employee.branchId) : (localStorage.getItem('vms_branch_id') || '')
  )
  const [shareForm, setShareForm] = useState({ visitorName: '', visitorEmail: '', visitorMobile: '' })
  const [sendingShare, setSendingShare] = useState(false)
  const [lastCreatedShare, setLastCreatedShare] = useState(null)
  const [sharedLinks, setSharedLinks] = useState([])
  const [loadingShares, setLoadingShares] = useState(false)
  const [expiryConfig, setExpiryConfig] = useState({ inviteExpiryMinutes: 3, otpExpiryMinutes: 3 })

  useEffect(() => {
    if (!isOpen) return
    setLastCreatedShare(null)
    if (lockedCategory) {
      setVisitorCategory(String(lockedCategory).toLowerCase() === 'internal' ? 'Internal' : 'External')
    } else if (defaultCategory) {
      setVisitorCategory(String(defaultCategory).toLowerCase() === 'internal' ? 'Internal' : 'External')
    }
    if (employee?.id) setSelectedHostId(String(employee.id))
    if (employee?.branchId) {
      setSelectedBranchId(String(employee.branchId))
    }

    branchesApi.getAll()
      .then(r => {
        const active = (r.data || []).filter(b => b.isActive !== false)
        setBranches(active)
        if (!employee?.branchId && !localStorage.getItem('vms_branch_id') && active.length > 0) {
          const def = active.find(b => (b.name || '').trim().toLowerCase() === 'ho common') || active[0]
          setSelectedBranchId(prev => prev || String(def.id))
        }
      })
      .catch(() => setBranches([]))

    settingsApi.getExpirySettings()
      .then(r => {
        if (r.data) {
          setExpiryConfig({
            inviteExpiryMinutes: r.data.inviteExpiryMinutes || 3,
            otpExpiryMinutes: r.data.otpExpiryMinutes || 3
          })
        }
      })
      .catch(() => {})

    if (allowHostSelect) {
      employeesApi.getAll()
        .then(r => {
          const list = r.data?.employees || r.data || []
          setHosts(list.filter(e => e.isActive !== false))
        })
        .catch(() => {})
    }
    loadSharedLinks()
  }, [isOpen, employee?.id, allowHostSelect, lockedCategory, defaultCategory])

  const loadSharedLinks = async () => {
    setLoadingShares(true)
    try {
      const res = employee?.id && !allowHostSelect
        ? await invitesApi.getByEmployee(employee.id)
        : await invitesApi.getRecent()
      setSharedLinks(res.data || [])
    } catch {
      // silent
    } finally {
      setLoadingShares(false)
    }
  }

  const handleSendShareLink = async (e) => {
    e.preventDefault()
    const hostId = allowHostSelect ? parseInt(selectedHostId, 10) : employee?.id
    const name = shareForm.visitorName.trim()
    const email = shareForm.visitorEmail.trim()
    const cleanMobile = shareForm.visitorMobile.trim().replace(/\D/g, '')

    if (!hostId) {
      toast('Please select a Host Employee', 'warning')
      return
    }
    if (!name) {
      toast('Please enter visitor name', 'warning')
      return
    }
    if (!email || !email.includes('@')) {
      toast('Please enter a valid visitor email address', 'warning')
      return
    }
    if (cleanMobile && cleanMobile.length !== 10) {
      toast('Mobile number must be 10 digits (or leave blank)', 'warning')
      return
    }

    setSendingShare(true)
    try {
      const res = await invitesApi.create({
        employeeId: hostId,
        visitorName: name,
        visitorEmail: email,
        visitorMobile: cleanMobile || undefined,
        visitorCategory,
        branchId: selectedBranchId ? parseInt(selectedBranchId, 10) : undefined
      })
      const created = res.data
      setLastCreatedShare(created)
      setShareForm({ visitorName: '', visitorEmail: '', visitorMobile: '' })
      loadSharedLinks()
      if (created?.emailSent) {
        toast(`Encrypted ${visitorCategory} link emailed to ${email} (valid ${expiryConfig.inviteExpiryMinutes} mins)!`, 'success')
      } else {
        toast('Encrypted link created! Copy & share the link manually below.', 'warning')
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to generate share link', 'error')
    } finally {
      setSendingShare(false)
    }
  }

  const copyShareUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(url)
      toast('Encrypted link copied to clipboard!', 'success')
    } catch {
      toast('Could not copy link automatically', 'warning')
    }
  }

  if (!isOpen) return null

  const shareContent = (
    <>
      {!embedded && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: visitorCategory === 'Internal' ? '#eef2ff' : '#fff7ed',
                color: visitorCategory === 'Internal' ? '#4338ca' : '#ea580c',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: `1px solid ${visitorCategory === 'Internal' ? '#c7d2fe' : '#fed7aa'}`
              }}>
                <Share2 size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                  Share Encrypted Visitor Link
                </h3>
                <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                  Non-reusable {expiryConfig.inviteExpiryMinutes}-min link &bull; {expiryConfig.otpExpiryMinutes}-min email OTP &bull; Same approval flow
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{ background: '#f1f5f9', border: 'none', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#475569' }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Category Toggle: External Visitor vs Dedicated FFIN Internal Visitor Link */}
          <div style={{ marginBottom: 14 }}>
            <label className="form-label" style={{ marginBottom: 6, display: 'block' }}>
              Visitor Category &amp; Link Type <span className="required">*</span>
            </label>
            {lockedCategory ? (
              <div style={{
                padding: '10px 14px',
                borderRadius: 10,
                border: visitorCategory === 'Internal' ? '2px solid #4338ca' : '2px solid #2563eb',
                background: visitorCategory === 'Internal' ? '#eef2ff' : '#eff6ff',
                color: visitorCategory === 'Internal' ? '#4338ca' : '#1d4ed8',
                fontWeight: 800,
                fontSize: '0.84rem',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                {visitorCategory === 'Internal' ? <Building2 size={16} /> : <Globe size={16} />}
                <span>{visitorCategory === 'Internal' ? 'Fujifilm Overseas Visitor — Share Registration Link' : 'External Visitor — Share Registration Link'}</span>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setVisitorCategory('External')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: visitorCategory === 'External' ? '2px solid #2563eb' : '1.5px solid #e2e8f0',
                    background: visitorCategory === 'External' ? '#eff6ff' : '#ffffff',
                    color: visitorCategory === 'External' ? '#1d4ed8' : '#475569',
                    fontWeight: 800,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6
                  }}
                >
                  <Globe size={14} /> External Visitor
                </button>
                <button
                  type="button"
                  onClick={() => setVisitorCategory('Internal')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: visitorCategory === 'Internal' ? '2px solid #4338ca' : '1.5px solid #e2e8f0',
                    background: visitorCategory === 'Internal' ? '#eef2ff' : '#ffffff',
                    color: visitorCategory === 'Internal' ? '#4338ca' : '#475569',
                    fontWeight: 800,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6
                  }}
                >
                  <Building2 size={14} /> Fujifilm Overseas Visitor
                </button>
              </div>
            )}
            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 5 }}>
              {visitorCategory === 'Internal'
                ? 'Generates a dedicated, single-use encrypted Fujifilm Overseas Visitor link (/iv/...) and tags record as Fujifilm Overseas Visitor.'
                : 'Generates a single-use encrypted External Visitor link (/v/...) and tags record as External Visitor.'}
            </div>
          </div>
        </>
      )}

        <form onSubmit={handleSendShareLink}>
          {allowHostSelect && (
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label">Host Employee <span className="required">*</span></label>
              <select
                className="form-select"
                value={selectedHostId}
                onChange={e => {
                  const hid = e.target.value
                  setSelectedHostId(hid)
                  const h = hosts.find(item => String(item.id) === String(hid))
                  if (h?.branchId) setSelectedBranchId(String(h.branchId))
                }}
                required
              >
                <option value="">-- Select Host Staff --</option>
                {hosts.map(h => (
                  <option key={h.id} value={h.id}>
                    {h.branchName ? `[${h.branchName}] ` : ''}{h.name} {h.department ? `(${h.department})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {branches.length > 0 && (
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span><MapPin size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4, color: '#4338ca' }} />Branch in Link</span>
                <span style={{ fontSize: '0.64rem', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', padding: '1px 7px', borderRadius: 999, fontWeight: 700 }}>DEFAULT SELECTED</span>
              </label>
              <select
                className="form-select"
                value={selectedBranchId}
                onChange={e => setSelectedBranchId(e.target.value)}
              >
                {branches.map(b => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name} {b.code ? `(${b.code})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group" style={{ marginBottom: 12 }}>
            <label className="form-label">Visitor Name <span className="required">*</span></label>
            <div className="admin-input-wrap">
              <User size={15} className="admin-input-icon" />
              <input
                className="admin-input-field"
                placeholder="Enter visitor full name"
                value={shareForm.visitorName}
                onChange={e => setShareForm(p => ({ ...p, visitorName: e.target.value }))}
                required
                autoFocus
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 12 }}>
            <label className="form-label">Visitor Email <span className="required">*</span></label>
            <div className="admin-input-wrap">
              <Mail size={15} className="admin-input-icon" />
              <input
                type="email"
                className="admin-input-field"
                placeholder={visitorCategory === 'Internal' ? 'colleague@company.com' : 'visitor@company.com'}
                value={shareForm.visitorEmail}
                onChange={e => setShareForm(p => ({ ...p, visitorEmail: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label">
              Mobile Number <span className="text-muted">(Optional)</span>
            </label>
            <div className="admin-input-wrap">
              <Phone size={15} className="admin-input-icon" />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                className="admin-input-field"
                placeholder="10-digit mobile (optional)"
                value={shareForm.visitorMobile}
                onChange={e => setShareForm(p => ({ ...p, visitorMobile: e.target.value.replace(/\D/g, '') }))}
              />
            </div>
          </div>

          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 12px', marginBottom: 16, fontSize: '0.76rem', color: '#92400e', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={15} style={{ flexShrink: 0, color: '#d97706' }} />
            <span>
              Encrypted single-use link expires in <strong>{expiryConfig.inviteExpiryMinutes} minutes</strong>. Submitted visits go to <strong>Pending Approval</strong>.
            </span>
          </div>

          <button
            type="submit"
            disabled={sendingShare}
            style={{
              width: '100%',
              height: 44,
              borderRadius: 10,
              border: 'none',
              background: visitorCategory === 'Internal'
                ? 'linear-gradient(135deg, #4338ca, #6366f1)'
                : 'linear-gradient(135deg, #ea580c, #dc2626)',
              color: '#ffffff',
              fontSize: '0.88rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              boxShadow: visitorCategory === 'Internal'
                ? '0 4px 12px rgba(67,56,202,0.28)'
                : '0 4px 12px rgba(234,88,12,0.25)'
            }}
          >
            <Send size={15} />
            {sendingShare
              ? 'Generating & Sending Link...'
              : `Send Encrypted ${visitorCategory} Link`}
          </button>
        </form>

        {lastCreatedShare && (
          <div style={{ marginTop: 16, background: '#ecfdf5', border: '1.5px solid #a7f3d0', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#065f46' }}>
                {lastCreatedShare.emailSent
                  ? `✓ Link Emailed to ${lastCreatedShare.visitorEmail}`
                  : '✓ Encrypted Link Generated (Copy below)'}
              </span>
              <VisitorCategoryBadge category={lastCreatedShare.visitorCategory} size="xs" />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                readOnly
                value={lastCreatedShare.shareUrl}
                style={{
                  flex: 1,
                  fontSize: '0.74rem',
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: '1px solid #6ee7b7',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontFamily: 'monospace'
                }}
              />
              <button
                type="button"
                onClick={() => copyShareUrl(lastCreatedShare.shareUrl)}
                style={{
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 6,
                  padding: '7px 12px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                <Copy size={13} /> Copy
              </button>
            </div>
          </div>
        )}

        {/* Recent Shared Links History */}
        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#334155', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Link2 size={13} color="#ea580c" /> Recent Shared Links
            </span>
            <button
              type="button"
              onClick={loadSharedLinks}
              style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
            >
              {loadingShares ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {sharedLinks.length === 0 ? (
            <div style={{ fontSize: '0.76rem', color: '#94a3b8', textAlign: 'center', padding: '10px 0' }}>
              No links shared yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 190, overflowY: 'auto' }}>
              {sharedLinks.slice(0, 6).map(item => {
                const minsLeft = Math.max(0, Math.ceil((item.remainingSeconds || 0) / 60))
                const badgeStyle = item.isUsed
                  ? { bg: '#ecfdf5', color: '#047857', label: 'Submitted' }
                  : item.isExpired
                  ? { bg: '#fef2f2', color: '#dc2626', label: 'Expired' }
                  : { bg: '#eff6ff', color: '#1d4ed8', label: `Active (${minsLeft}m)` }

                return (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                          {item.visitorName}
                        </span>
                        <VisitorCategoryBadge category={item.visitorCategory} size="xs" />
                      </div>
                      <div style={{ fontSize: '0.71rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                        {item.visitorEmail} {item.visitorMobile ? `• ${item.visitorMobile}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <span style={{ background: badgeStyle.bg, color: badgeStyle.color, fontSize: '0.68rem', fontWeight: 800, padding: '3px 7px', borderRadius: 6 }}>
                        {badgeStyle.label}
                      </span>
                      {item.valid && (
                        <button
                          type="button"
                          onClick={() => copyShareUrl(item.shareUrl)}
                          title="Copy Encrypted Link"
                          style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 6, padding: '4px 7px', cursor: 'pointer', color: '#334155' }}
                        >
                          <Copy size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
    </>
  )

  if (embedded) return shareContent

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(3px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
      onClick={onClose}
    >
      <div
        className="animate-in"
        style={{
          width: '100%',
          maxWidth: 540,
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#ffffff',
          borderRadius: 16,
          border: '1.5px solid #e2e8f0',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
          padding: '22px 24px',
          boxSizing: 'border-box'
        }}
        onClick={e => e.stopPropagation()}
      >
        {shareContent}
      </div>
    </div>
  )
}
