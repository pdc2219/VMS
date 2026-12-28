import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  Clock, CheckCircle2, AlertCircle, Loader2, LogOut, User, Building2, Calendar, PlusCircle
} from 'lucide-react'
import { visitorsApi } from '../api/client'
import { useBranding } from '../utils/branding'
import { formatDateTimeIST } from '../utils/date'

export default function MeetingAction() {
  const { code } = useParams()
  const { companyName, companyLogo } = useBranding()

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [visitor, setVisitor] = useState(null)
  const [requestedAction, setRequestedAction] = useState('extend')
  const [extendMinutes, setExtendMinutes] = useState(30)
  const [errorMessage, setErrorMessage] = useState('')
  const [doneMessage, setDoneMessage] = useState('')

  useEffect(() => {
    let activeCode = code
    if (activeCode) {
      try { sessionStorage.setItem('vms_active_ma_code', activeCode) } catch {}
    } else {
      try { activeCode = sessionStorage.getItem('vms_active_ma_code') } catch {}
    }

    if (!activeCode) {
      setLoading(false)
      setErrorMessage('Invalid request: Encrypted meeting action link is required.')
      return
    }

    window.history.replaceState({}, '', '/meeting-action')
    loadAction(activeCode)
  }, [code])

  const loadAction = async (encCode) => {
    setLoading(true)
    setErrorMessage('')
    try {
      const res = await visitorsApi.resolveMeetingAction(encCode)
      const data = res.data
      if (!data?.visitor) {
        setErrorMessage('Visitor meeting record not found.')
        return
      }
      setVisitor(data.visitor)
      setRequestedAction(data.action === 'checkout' ? 'checkout' : 'extend')
      if ((data.visitor.status || '').toLowerCase() === 'out') {
        setDoneMessage(`Visitor ${data.visitor.name} has already checked out.`)
      }
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Invalid or expired meeting action link.')
    } finally {
      setLoading(false)
    }
  }

  const handleExtend = async (mins) => {
    if (!visitor) return
    setSubmitting(true)
    setErrorMessage('')
    try {
      const res = await visitorsApi.extend(visitor.id, mins)
      setVisitor(res.data)
      setDoneMessage(`Meeting extended by ${mins} minutes. Updated expected check-out: ${formatDateTimeIST(res.data.expectedCheckOut)}.`)
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Could not extend meeting duration.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCheckOut = async () => {
    if (!visitor) return
    setSubmitting(true)
    setErrorMessage('')
    try {
      const res = await visitorsApi.checkOut(visitor.id)
      setVisitor(res.data)
      setDoneMessage(`Visitor ${visitor.name} has been checked out successfully.`)
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Could not check out visitor.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '24px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ maxWidth: 500, width: '100%', background: '#ffffff', borderRadius: 14, border: '1px solid #cbd5e1', boxShadow: '0 8px 28px rgba(15,23,42,0.08)', overflow: 'hidden' }}>
        <div style={{ background: 'linear-gradient(135deg, #b45309, #ea580c)', padding: '20px 24px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src={companyLogo} alt={companyName} style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover', background: '#fff', padding: 2 }} />
          <div>
            <h2 style={{ margin: 0, color: '#fff', fontSize: '1.05rem', fontWeight: 800 }}>Meeting Completion Action</h2>
            <p style={{ margin: '2px 0 0', color: '#ffedd5', fontSize: '0.78rem' }}>{companyName}</p>
          </div>
        </div>

        <div style={{ padding: 24 }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b' }}>
              <Loader2 size={28} className="spin" style={{ marginBottom: 10 }} />
              <div>Verifying encrypted meeting link...</div>
            </div>
          )}

          {!loading && errorMessage && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: 14, color: '#b91c1c', display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: '0.88rem' }}>
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>{errorMessage}</div>
            </div>
          )}

          {!loading && visitor && (
            <>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, marginBottom: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#1e3a8a', fontSize: '0.9rem' }}>{visitor.badgeId}</span>
                  <span style={{
                    padding: '3px 10px', borderRadius: 99, fontSize: '0.75rem', fontWeight: 700,
                    background: visitor.status === 'out' ? '#f1f5f9' : '#fef3c7',
                    color: visitor.status === 'out' ? '#475569' : '#b45309'
                  }}>
                    {visitor.status === 'out' ? 'CHECKED OUT' : 'ACTIVE / INSIDE'}
                  </span>
                </div>
                <div style={{ display: 'grid', gap: 6, fontSize: '0.85rem', color: '#334155' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><User size={14} color="#64748b" /> <strong>{visitor.name}</strong> ({visitor.mobile})</div>
                  {visitor.company && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Building2 size={14} color="#64748b" /> {visitor.company}</div>}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Calendar size={14} color="#64748b" /> Check-In: {formatDateTimeIST(visitor.checkIn)}</div>
                  {visitor.expectedCheckOut && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Clock size={14} color="#d97706" /> Expected Check-Out: <strong>{formatDateTimeIST(visitor.expectedCheckOut)}</strong></div>
                  )}
                </div>
              </div>

              {doneMessage && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: 14, color: '#15803d', display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: '0.88rem', marginBottom: 16 }}>
                  <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div><strong>Updated:</strong> {doneMessage}</div>
                </div>
              )}

              {visitor.status !== 'out' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ border: requestedAction === 'extend' ? '2px solid #2563eb' : '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: requestedAction === 'extend' ? '#eff6ff' : '#fff' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#1e293b', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <PlusCircle size={15} color="#2563eb" /> Extend Meeting Duration
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                      {[15, 30, 60].map(m => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setExtendMinutes(m)}
                          style={{
                            padding: '6px 12px', borderRadius: 6, fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                            border: extendMinutes === m ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                            background: extendMinutes === m ? '#2563eb' : '#fff',
                            color: extendMinutes === m ? '#fff' : '#334155'
                          }}
                        >
                          +{m} mins
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={submitting}
                      onClick={() => handleExtend(extendMinutes)}
                      style={{ width: '100%' }}
                    >
                      {submitting ? 'Updating...' : `Confirm Extend (+${extendMinutes} mins)`}
                    </button>
                  </div>

                  <div style={{ border: requestedAction === 'checkout' ? '2px solid #dc2626' : '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: requestedAction === 'checkout' ? '#fef2f2' : '#fff' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#1e293b', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <LogOut size={15} color="#dc2626" /> Complete Meeting &amp; Check Out Visitor
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleCheckOut}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {submitting ? 'Checking Out...' : 'Check Out Visitor Now'}
                    </button>
                  </div>
                </div>
              )}

              <div style={{ marginTop: 18, textAlign: 'center' }}>
                <Link to="/employee/portal" style={{ fontSize: '0.82rem', color: '#2563eb', fontWeight: 600 }}>
                  Open Host Employee Portal &rarr;
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
