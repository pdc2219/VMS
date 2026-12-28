import { useState, useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import {
  Printer, User, CheckCircle,
  Building2, Clock, Loader2, AlertCircle, Check, Phone, Shield, Camera
} from 'lucide-react'
import { visitorsApi } from '../api/client.js'
import { useToast } from '../components/Toast'
import VisitorCategoryBadge from '../components/VisitorCategoryBadge'
import { useBranding } from '../utils/branding'
import { appAssetUrl } from '../utils/appPath'

const fmtDateTime = (iso) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  })
}

const fmtTimeOnly = (iso) => {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
  } catch {
    return ''
  }
}

export default function Badge() {
  const { id, code } = useParams()
  const toast = useToast()
  const { companyName, companyLogo } = useBranding()

  const [visitor, setVisitor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let activeCode = code
    if (activeCode) {
      try { sessionStorage.setItem('vms_active_badge_code', activeCode) } catch {}
      window.history.replaceState({}, '', '/visitor-badge')
    } else {
      try { activeCode = sessionStorage.getItem('vms_active_badge_code') } catch {}
    }

    if (!activeCode) {
      setError('Access Blocked: Only encrypted visitor badge links are permitted.')
      setLoading(false)
      return
    }

    let cancelled = false

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const badgeRes = await visitorsApi.resolveBadge(activeCode)

        if (cancelled) return

        const v = badgeRes.data?.visitor || badgeRes.data
        const hostName = v?.employeeName || v?.employee_name || v?.employee?.name
        if (!hostName && !v?.employeeId && !v?.employee_id) {
          setError('Visitor Pass Invalid: Host / Employee is missing. Pass cannot be generated without an assigned host.')
          setVisitor(null)
          return
        }
        setVisitor(v)
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.response?.data?.message ||
            err.message ||
            'Visitor not found or badge data unavailable.'
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [code])

  const handlePrint = () => window.print()

  if (loading) {
    return (
      <div className="badge-print-wrapper" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
        <div style={{ textAlign: 'center', color: '#64748b' }}>
          <Loader2 size={36} className="spin" style={{ margin: '0 auto 12px' }} />
          <div>Generating official visitor ID card…</div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="badge-print-wrapper" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: 20 }}>
        <div style={{ maxWidth: 440, background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 32, textAlign: 'center', boxShadow: '0 4px 16px rgba(0,0,0,0.06)' }}>
          <AlertCircle size={44} style={{ color: '#ef4444', margin: '0 auto 14px' }} />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 8px', color: '#0f172a' }}>Badge Unavailable</h2>
          <p style={{ color: '#64748b', fontSize: '0.88rem', margin: 0 }}>{error}</p>
        </div>
      </div>
    )
  }

  const isCheckedOut = (visitor?.status || '').toLowerCase() === 'out' || !!visitor?.checkOut
  const isCheckedIn = !isCheckedOut && ((visitor?.status || '').toLowerCase() === 'in' || !!visitor?.checkIn)

  const displayPhoto = visitor?.photoBase64 ||
    visitor?.photoUrl ||
    visitor?.photo_url ||
    (visitor?.mobile ? localStorage.getItem(`vms_visitor_photo_${visitor.mobile}`) : null) ||
    null

  return (
    <div className="badge-print-wrapper" style={{ minHeight: '100vh', background: '#f1f5f9', padding: '24px 16px 48px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>

      {/* ── REALISTIC CORPORATE ID CARD ── */}
      <div className="visitor-badge" style={{
        width: '100%',
        maxWidth: 350,
        background: '#ffffff',
        borderRadius: 18,
        border: '1px solid #cbd5e1',
        boxShadow: '0 20px 35px -8px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.02)',
        overflow: 'hidden',
        position: 'relative',
        margin: '0 auto',
        textAlign: 'center'
      }}>

        {/* Lanyard Punch Hole Slot */}
        <div style={{
          width: 48,
          height: 8,
          background: '#e2e8f0',
          borderRadius: 999,
          margin: '12px auto 8px',
          boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.25)',
          border: '1px solid #cbd5e1'
        }} />

        {/* Top Header Strip with logo.jpg and Company Name */}
        <div style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          color: '#ffffff',
          padding: '12px 18px 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '2px solid #2563eb'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}>
            <div style={{ background: '#ffffff', borderRadius: 6, padding: '4px 8px', display: 'flex', alignItems: 'center' }}>
              <img
                src={companyLogo}
                alt={companyName}
                style={{
                  height: 18,
                  width: 'auto',
                  maxWidth: 90,
                  objectFit: 'contain'
                }}
                onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
              />
            </div>
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#f8fafc', letterSpacing: '0.02em', lineHeight: 1.2 }}>
                {companyName}
              </div>
              <div style={{ fontSize: '0.66rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Official Security Gate Pass
              </div>
            </div>
          </div>
          <span style={{
            background: isCheckedOut ? '#dc2626' : isCheckedIn ? '#059669' : '#2563eb',
            color: '#ffffff',
            fontSize: '0.65rem',
            fontWeight: 800,
            padding: '3px 8px',
            borderRadius: 999,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            boxShadow: isCheckedOut ? '0 2px 6px rgba(220,38,38,0.3)' : '0 2px 6px rgba(5,150,105,0.3)'
          }}>
            {isCheckedOut ? 'CHECKED OUT' : isCheckedIn ? 'CHECKED IN' : 'VISITOR'}
          </span>
        </div>

        {/* Portrait Photo Frame (Standard Passport Size) + Side Verification Stamp */}
        <div style={{
          padding: '16px 18px 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: (isCheckedIn || isCheckedOut) ? 'space-between' : 'center',
          gap: 10
        }}>
          <div style={{ display: 'inline-block', position: 'relative', flexShrink: 0 }}>
            {displayPhoto ? (
              <img
                src={displayPhoto}
                alt={visitor?.name || 'Visitor'}
                style={{
                  width: 110,
                  height: 135,
                  objectFit: 'cover',
                  borderRadius: 10,
                  border: '3px solid #ffffff',
                  boxShadow: '0 6px 16px rgba(0,0,0,0.18), 0 0 0 1px #cbd5e1',
                  background: '#f1f5f9',
                  display: 'block'
                }}
              />
            ) : (
              <div style={{ position: 'relative' }}>
                <img
                  src={appAssetUrl('visitor-avatar.png')}
                  alt="Visitor"
                  style={{
                    width: 110,
                    height: 135,
                    objectFit: 'contain',
                    borderRadius: 10,
                    border: '3px solid #ffffff',
                    boxShadow: '0 6px 16px rgba(0,0,0,0.18), 0 0 0 1px #cbd5e1',
                    background: '#f8fafc',
                    display: 'block',
                    padding: 8
                  }}
                />
              </div>
            )}
            
            {/* Verified Entry Badge Tag */}
            <div style={{
              position: 'absolute',
              bottom: -6,
              left: '50%',
              transform: 'translateX(-50%)',
              background: isCheckedOut ? '#dc2626' : '#059669',
              color: '#ffffff',
              fontSize: '0.62rem',
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: 999,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: 3
            }}>
              <CheckCircle size={10} /> {isCheckedOut ? 'Visit Closed' : 'Verified Entry'}
            </div>
          </div>

          {/* Security Rubber Stamp Mark (Placed cleanly beside photo) */}
          {isCheckedOut ? (
            <div style={{
              flex: 1,
              display: 'flex',
              justifyContent: 'center'
            }}>
              <div style={{
                transform: 'rotate(-8deg)',
                border: '3px double #dc2626',
                borderRadius: 8,
                padding: '7px 10px',
                color: '#dc2626',
                fontWeight: 900,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontSize: '0.72rem',
                backgroundColor: 'rgba(254, 242, 242, 0.96)',
                boxShadow: '0 4px 12px rgba(220, 38, 38, 0.18)',
                textAlign: 'center',
                lineHeight: 1.3,
                whiteSpace: 'nowrap'
              }}>
                <div>★ EXIT LOGGED ★</div>
                <div style={{ fontSize: '0.6rem', fontWeight: 800, letterSpacing: '0.05em', marginTop: 2 }}>
                  CHECKED OUT {visitor?.checkOut ? `• ${fmtTimeOnly(visitor.checkOut)}` : ''}
                </div>
                <div style={{ fontSize: '0.52rem', fontWeight: 700, color: '#991b1b', letterSpacing: '0.04em' }}>
                  VISIT COMPLETED
                </div>
              </div>
            </div>
          ) : isCheckedIn ? (
            <div style={{
              flex: 1,
              display: 'flex',
              justifyContent: 'center'
            }}>
              <div style={{
                transform: 'rotate(-8deg)',
                border: '3px double #059669',
                borderRadius: 8,
                padding: '7px 10px',
                color: '#059669',
                fontWeight: 900,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontSize: '0.72rem',
                backgroundColor: 'rgba(240, 253, 244, 0.96)',
                boxShadow: '0 4px 12px rgba(5, 150, 105, 0.18)',
                textAlign: 'center',
                lineHeight: 1.3,
                whiteSpace: 'nowrap'
              }}>
                <div>★ ENTRY VERIFIED ★</div>
                <div style={{ fontSize: '0.6rem', fontWeight: 800, letterSpacing: '0.05em', marginTop: 2 }}>
                  CHECKED IN {visitor?.checkIn ? `• ${fmtTimeOnly(visitor.checkIn)}` : ''}
                </div>
                <div style={{ fontSize: '0.52rem', fontWeight: 700, color: '#047857', letterSpacing: '0.04em' }}>
                  INSIDE PREMISE
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Visitor Name & Identity Block */}
        <div style={{ padding: '8px 20px 10px' }}>
          <h2 style={{
            fontSize: '1.25rem',
            fontWeight: 800,
            color: '#0f172a',
            margin: '0 0 2px',
            textTransform: 'uppercase',
            letterSpacing: '0.02em'
          }}>
            {visitor?.name || '—'}
          </h2>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
            <Building2 size={13} />
            {visitor?.company || 'Visitor / Guest'}
          </div>
          <div style={{ marginTop: 6, display: 'flex', justifyContent: 'center' }}>
            <VisitorCategoryBadge category={visitor?.visitorCategory} size="xs" />
          </div>
          <div style={{ marginTop: 6 }}>
            <span style={{
              display: 'inline-block',
              background: '#eff6ff',
              color: '#1d4ed8',
              fontFamily: 'monospace',
              fontWeight: 800,
              fontSize: '0.82rem',
              padding: '3px 12px',
              borderRadius: 6,
              border: '1px solid #bfdbfe',
              letterSpacing: '0.04em'
            }}>
              {visitor?.badgeId || visitor?.badge_id || `VMS-${visitor?.id}`}
            </span>
          </div>
        </div>

        {/* Detailed Card Table */}
        <div style={{ padding: '4px 20px 12px', textAlign: 'left' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <tbody>
              {visitor?.mobile && (
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600, width: 100 }}>Mobile No:</td>
                  <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 700, textAlign: 'right' }}>
                    +91 {visitor.mobile}
                  </td>
                </tr>
              )}
              <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600, width: 100 }}>Check-In Time:</td>
                <td style={{ padding: '5px 0', color: '#059669', fontWeight: 800, textAlign: 'right' }}>
                  <Clock size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                  {fmtDateTime(visitor?.checkIn || visitor?.check_in_time)}
                </td>
              </tr>
              {visitor?.checkOut && (
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Check-Out Time:</td>
                  <td style={{ padding: '5px 0', color: '#dc2626', fontWeight: 800, textAlign: 'right' }}>
                    <Clock size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                    {fmtDateTime(visitor.checkOut)}
                  </td>
                </tr>
              )}
              {(visitor?.durationText || visitor?.durationMinutes) && (
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Stay Duration:</td>
                  <td style={{ padding: '5px 0', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>
                    {visitor.durationText || `${visitor.durationMinutes} mins`}
                  </td>
                </tr>
              )}
              <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Host / Staff:</td>
                <td style={{ padding: '5px 0', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>
                  {visitor?.employeeName || visitor?.employee_name || visitor?.employee?.name || '—'}
                </td>
              </tr>
              {visitor?.branchName && (
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Branch / Gate:</td>
                  <td style={{ padding: '5px 0', color: '#3730a3', fontWeight: 700, textAlign: 'right' }}>
                    {visitor.branchName}
                  </td>
                </tr>
              )}
              <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Purpose:</td>
                <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 600, textAlign: 'right' }}>
                  {visitor?.purpose || 'Meeting'}
                </td>
              </tr>
              {visitor?.totalCount > 1 && (
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Group Size:</td>
                  <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 600, textAlign: 'right' }}>
                    {visitor.totalCount} Visitors
                  </td>
                </tr>
              )}
              <tr>
                <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Pass Status:</td>
                <td style={{ padding: '5px 0', textAlign: 'right' }}>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: isCheckedOut ? '#fef2f2' : isCheckedIn ? '#ecfdf5' : '#eff6ff',
                    color: isCheckedOut ? '#dc2626' : isCheckedIn ? '#059669' : '#1d4ed8',
                    border: `1px solid ${isCheckedOut ? '#fecaca' : isCheckedIn ? '#a7f3d0' : '#bfdbfe'}`
                  }}>
                    {isCheckedOut ? '● CHECKED OUT (Visit Completed)' : isCheckedIn ? '● ACTIVE (Inside Premise)' : '● PRE-APPROVED'}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Holographic / Security Strip Line */}
        <div style={{
          height: 4,
          background: 'linear-gradient(90deg, #2563eb, #10b981, #f59e0b, #6366f1, #ec4899)'
        }} />

        {/* Footer Disclaimer Bar */}
        <div style={{
          background: '#f8fafc',
          padding: '10px 14px',
          fontSize: '0.7rem',
          color: '#475569',
          fontWeight: 700,
          borderTop: '1px solid #e2e8f0'
        }}>
          Take a screenshot or print this Gate Pass to present at the security checkpoint.
        </div>

      </div>

      {/* ── Bottom Action Buttons (Non-Printable) ── */}
      <div className="no-print" style={{ display: 'flex', gap: 12, marginTop: 22 }}>
        <button
          className="btn btn-primary"
          onClick={handlePrint}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 24px', fontWeight: 700, borderRadius: 8, background: '#059669', borderColor: '#059669' }}
        >
          <Printer size={16} /> Print Badge
        </button>
      </div>

    </div>
  )
}
