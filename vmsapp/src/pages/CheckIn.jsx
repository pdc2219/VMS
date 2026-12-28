import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  User, Phone, Briefcase, Building2, Users,
  Camera, RotateCcw, CheckCircle, Send,
  Loader2, X, Search, ChevronDown, VideoOff, Upload,
  CalendarClock, Clock, Sparkles, UserPlus, UserCheck, Plus, RefreshCw, AlertCircle,
  Lock, Ticket, Printer, Share2, Mail, Check, MapPin
} from 'lucide-react'
import { visitorsApi, employeesApi, authApi, appointmentsApi, branchesApi } from '../api/client'
import { useToast } from '../components/Toast'
import NewAppointmentModal from '../components/NewAppointmentModal'
import VisitorCategoryBadge from '../components/VisitorCategoryBadge'
import VisitorAvatar, { buildPhotoMapByMobile } from '../components/VisitorAvatar'
import { validateHumanPhoto } from '../utils/humanPhotoValidator'
import { createBlinkLivenessSession } from '../utils/blinkLivenessDetector'
import { lookupVisitorByMobile } from '../utils/visitorLookup'

// ── Searchable Employee Select (All branches ordered by branch) ──
function EmployeeSelect({ value, onChange }) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(null)
  const wrapperRef = useRef(null)
  const debounceRef = useRef(null)

  useEffect(() => {
    if (!value) setSelected(null)
  }, [value])

  const fetchEmployees = useCallback((q) => {
    setLoading(true)
    employeesApi.getAll(q)
      .then(r => setOptions(r.data?.employees || r.data || []))
      .catch(() => setOptions([]))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (open) fetchEmployees('')
  }, [open, fetchEmployees])

  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      if (open) fetchEmployees(query)
    }, 300)
    return () => clearTimeout(debounceRef.current)
  }, [query, open, fetchEmployees])

  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const select = (emp) => {
    setSelected(emp)
    onChange(emp._id || emp.id)
    setQuery('')
    setOpen(false)
  }

  const clear = (e) => {
    e.stopPropagation()
    setSelected(null)
    onChange('')
    setQuery('')
  }

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <div
        className="form-input"
        style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setOpen(o => !o)}
      >
        {selected ? (
          <>
            <span style={{ flex: 1, fontSize: '0.875rem' }}>
              {selected.branchName ? `[${selected.branchName}] ` : ''}{selected.name} {selected.department ? `— ${selected.department}` : ''}
            </span>
            <button type="button" onClick={clear} style={{ background: 'none', border: 'none', padding: 0, display: 'flex', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={14} />
            </button>
          </>
        ) : (
          <>
            <span style={{ flex: 1, color: 'var(--text-muted)', fontSize: '0.875rem' }}>Search employee…</span>
            <ChevronDown size={14} color="var(--text-muted)" />
          </>
        )}
      </div>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
          background: 'var(--bg)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-md)',
          zIndex: 50, maxHeight: 240, display: 'flex', flexDirection: 'column'
        }}>
          <div style={{ padding: '8px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Search size={14} color="var(--text-muted)" />
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Type to search…"
              style={{ border: 'none', outline: 'none', flex: 1, fontSize: '0.875rem', background: 'transparent', color: 'var(--text-primary)' }}
            />
            {loading && <Loader2 size={14} className="spinner" color="var(--text-muted)" />}
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {options.length === 0 && !loading ? (
              <div style={{ padding: '12px 16px', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                No employees found
              </div>
            ) : (
              options.map(emp => {
                const empId = emp._id || emp.id
                const empStatus = localStorage.getItem(`vms_emp_status_${empId}`) || 'available'
                const statusLabel = empStatus === 'in_meeting' ? '🟡 In Meeting' : empStatus === 'busy' ? '🔴 Busy' : empStatus === 'out_of_office' ? '⚪ Out of Office' : '🟢 Available'
                const statusColor = empStatus === 'in_meeting' ? '#b45309' : empStatus === 'busy' ? '#dc2626' : empStatus === 'out_of_office' ? '#64748b' : '#059669'

                return (
                  <div
                    key={empId}
                    onClick={() => select(emp)}
                    style={{
                      padding: '9px 14px', cursor: 'pointer', fontSize: '0.875rem',
                      borderBottom: '1px solid var(--border)',
                      transition: 'background 150ms',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      background: (value === empId) ? 'var(--bg-tertiary)' : 'transparent'
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-secondary)'}
                    onMouseLeave={e => e.currentTarget.style.background = (value === empId) ? 'var(--bg-tertiary)' : 'transparent'}
                  >
                    <div>
                      {emp.branchName && (
                        <span style={{
                          display: 'inline-block',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          color: '#3730a3',
                          background: '#eef2ff',
                          padding: '1px 6px',
                          borderRadius: 999,
                          marginRight: 6
                        }}>
                          {emp.branchName}
                        </span>
                      )}
                      <span style={{ fontWeight: 600 }}>{emp.name}</span>
                      {emp.department && (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginLeft: 8 }}>{emp.department}</span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.7rem', fontWeight: 600, color: statusColor }}>
                      {statusLabel}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── OTP Modal ─────────────────────────────────────────────────
function OtpModal({ mobile, simulatedOtp, onVerify, onClose }) {
  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const toast = useToast()

  const handleVerify = async () => {
    if (!otp.trim()) { setError('Please enter the OTP'); return }
    setLoading(true)
    setError('')
    try {
      await authApi.verifyOtp(mobile, otp)
      toast('Mobile verified successfully!', 'success')
      onVerify()
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid OTP. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal animate-in">
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Phone size={18} /> Verify Mobile
          </h2>
          <button onClick={onClose} className="btn btn-ghost btn-icon">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
            An OTP has been sent to <strong>{mobile}</strong>.
          </p>

          {simulatedOtp && (
            <div style={{
              background: '#fef9c3', border: '1px solid #fde68a', borderRadius: 'var(--radius)',
              padding: '10px 14px', marginBottom: 16, fontSize: '0.875rem', color: '#78350f',
              display: 'flex', alignItems: 'center', gap: 8
            }}>
              <span>🔐</span>
              <span><strong>Simulation OTP:</strong> {simulatedOtp}</span>
            </div>
          )}

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Enter OTP</label>
            <input
              className="form-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="e.g. 1234"
              value={otp}
              onChange={e => { setOtp(e.target.value.replace(/\D/g, '')); setError('') }}
              onKeyDown={e => e.key === 'Enter' && handleVerify()}
              style={{ letterSpacing: '0.3em', fontSize: '1.2rem', textAlign: 'center' }}
              autoFocus
            />
            {error && <p className="form-error">{error}</p>}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={handleVerify}
            disabled={loading || !otp}
          >
            {loading ? <Loader2 size={15} className="spinner" /> : <CheckCircle size={15} />}
            Verify OTP
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Webcam Panel ──────────────────────────────────────────────
function WebcamPanel({ title = "Visitor Photo", description = "Capture a photo of the visitor", onCapture, initialPhoto = null, requireFaceValidation = true }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const fileInputRef = useRef(null)
  const [streaming, setStreaming] = useState(false)
  const [photo, setPhoto] = useState(initialPhoto)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [blinkState, setBlinkState] = useState({ status: 'idle', blinkCount: 0, requiredBlinks: 2, verified: false, message: '' })
  const blinkSessionRef = useRef(null)
  const toast = useToast()

  useEffect(() => {
    if (initialPhoto && !photo) {
      setPhoto(initialPhoto)
    }
  }, [initialPhoto])

  const handleFileChange = (e) => {
    if (requireFaceValidation) return
    const inputEl = e.target
    const file = inputEl.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onloadend = () => {
      const dataUrl = reader.result
      setError('')
      setPhoto(dataUrl)
      onCapture(dataUrl)
      stopCamera()
    }
    reader.readAsDataURL(file)
  }

  const startCamera = async () => {
    setStarting(true)
    setError('')

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Camera not supported or blocked by browser. Please enable webcam/camera access.')
      setStarting(false)
      return
    }

    try {
      let stream = null
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
        })
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true })
      }

      streamRef.current = stream
      setStreaming(true)

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play().catch(() => {})
      }
    } catch (err) {
      console.error('Camera error:', err)
      setError('Camera permission denied or camera is in use. Please allow camera permission and retry.')
    } finally {
      setStarting(false)
    }
  }

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    setStreaming(false)
  }, [])

  // Sync stream to video element whenever streaming or streamRef updates
  useEffect(() => {
    if (streaming && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current
        videoRef.current.play().catch(() => {})
      }
    }
  }, [streaming])

  const capturePhoto = useCallback(async (fromBlinkVerified = false) => {
    if (!videoRef.current || !canvasRef.current) return
    if (requireFaceValidation && !fromBlinkVerified && !blinkSessionRef.current?.verifiedFlag) {
      const msg = 'Please blink your eyes or gently move your face in front of the live camera to verify liveness.'
      toast(msg, 'warning')
      setError(msg)
      return
    }
    const video = videoRef.current
    const canvas = canvasRef.current

    const vw = video.videoWidth || video.clientWidth || 640
    const vh = video.videoHeight || video.clientHeight || 480
    if (vw <= 0 || vh <= 0) return

    canvas.width = vw
    canvas.height = vh
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, vw, vh)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    if (requireFaceValidation) {
      const check = await validateHumanPhoto(dataUrl)
      if (!check.valid) {
        toast(check.reason, 'error')
        setError(check.reason)
        if (blinkSessionRef.current) {
          blinkSessionRef.current.reset()
          blinkSessionRef.current.verifiedFlag = false
        }
        setBlinkState({ status: 'no_face', blinkCount: 0, requiredBlinks: 2, verified: false, message: check.reason })
        return
      }
    }
    setError('')
    setPhoto(dataUrl)
    onCapture(dataUrl)
    stopCamera()
  }, [requireFaceValidation, onCapture, stopCamera, toast])

  // Real-time eye-blink liveness monitor when capturing visitor selfie
  useEffect(() => {
    if (!requireFaceValidation || !streaming || photo) {
      setBlinkState({ status: 'idle', blinkCount: 0, requiredBlinks: 2, verified: false, message: '' })
      return
    }
    const session = createBlinkLivenessSession({ requiredBlinks: 2 })
    session.verifiedFlag = false
    blinkSessionRef.current = session
    let autoCaptured = false

    const interval = setInterval(() => {
      if (!videoRef.current || autoCaptured) return
      const res = session.processFrame(videoRef.current)
      setBlinkState(res)
      if (res.verified && !autoCaptured) {
        autoCaptured = true
        session.verifiedFlag = true
        capturePhoto(true)
      }
    }, 70)

    return () => clearInterval(interval)
  }, [requireFaceValidation, streaming, photo, capturePhoto])

  const retake = () => {
    setPhoto(null)
    onCapture(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setBlinkState({ status: 'idle', blinkCount: 0, requiredBlinks: 2, verified: false, message: '' })
    setTimeout(() => {
      startCamera()
    }, 100)
  }

  useEffect(() => {
    if (!initialPhoto) {
      startCamera()
    }
    return () => stopCamera()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="card sticky-webcam-card" style={{ marginBottom: 10 }}>
      <div className="card-header" style={{ padding: '8px 12px' }}>
        <h3 className="card-title d-flex-align-center" style={{ fontSize: '0.85rem', margin: 0 }}>
          <Camera size={15} color="#059669" /> {title}
        </h3>
        {description && <p className="card-description" style={{ fontSize: '0.72rem', margin: '2px 0 0' }}>{description}</p>}
      </div>

      <div className="webcam-box" style={{ position: 'relative', minHeight: 180, background: '#000000', borderRadius: 8, overflow: 'hidden' }}>
        {/* Video element is ALWAYS in DOM so videoRef.current is never null */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: (streaming && !photo) ? 'block' : 'none'
          }}
          onLoadedMetadata={() => {
            if (videoRef.current) {
              videoRef.current.play().catch(() => {})
            }
          }}
        />

        {/* Live Eye-Blink Liveness HUD Overlay */}
        {requireFaceValidation && streaming && !photo && (
          <div style={{
            position: 'absolute',
            bottom: 8,
            left: 8,
            right: 8,
            background: blinkState.verified ? 'rgba(5, 150, 105, 0.92)' : 'rgba(15, 23, 42, 0.84)',
            color: '#ffffff',
            borderRadius: 8,
            padding: '7px 10px',
            fontSize: '0.74rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            backdropFilter: 'blur(4px)'
          }}>
            <span>{blinkState.message || 'Blink eyes or gently move face…'}</span>
            <span style={{
              background: (blinkState.blinkCount > 0 || (blinkState.movementProgress || 0) >= 60) ? '#10b981' : '#334155',
              color: '#fff',
              padding: '2px 8px',
              borderRadius: 999,
              fontSize: '0.7rem',
              whiteSpace: 'nowrap'
            }}>
              Move: {blinkState.movementProgress || 0}% • Blinks: {blinkState.blinkCount}/{blinkState.requiredBlinks}
            </span>
          </div>
        )}

        {/* Photo preview after capture */}
        {photo && (
          <img src={photo} alt={title} className="w-100-h-100-cover" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        )}

        {/* Placeholder when not streaming and no photo */}
        {!streaming && !photo && (
          <div className="webcam-placeholder" style={{ padding: 16, textAlign: 'center' }}>
            {starting ? (
              <Loader2 size={28} className="spinner d-block-margin-auto-8" />
            ) : (
              <VideoOff size={28} className="d-block-margin-auto-8" />
            )}
            <p className="camera-status-text" style={{ fontSize: '0.78rem', color: '#94a3b8', margin: '6px 0' }}>
              {starting ? 'Starting camera…' : 'Camera inactive'}
            </p>
            {error && (
              <p className="error-text-sm" style={{ color: '#ef4444', fontSize: '0.74rem', margin: '4px 0' }}>
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      <canvas ref={canvasRef} style={{ display: 'none' }} />
      {!requireFaceValidation && (
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          style={{ display: 'none' }}
          accept="image/*"
          capture="environment"
        />
      )}

      <div className="webcam-controls" style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        {photo ? (
          <>
            <button type="button" className="btn btn-secondary btn-sm flex-1" onClick={retake} style={{ fontSize: '0.78rem', padding: '6px 12px' }}>
              <RotateCcw size={13} /> Retake Live Selfie
            </button>
            <div className="otp-badge flex-1-justify-center" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#dcfce7', color: '#15803d', fontWeight: 700, padding: '4px 10px', borderRadius: 6, fontSize: '0.78rem' }}>
              <CheckCircle size={14} /> {requireFaceValidation ? 'Blink Verified Selfie' : 'Photo Captured'}
            </div>
          </>
        ) : (
          <>
            {!streaming && !starting && (
              <>
                <button type="button" className="btn btn-primary btn-sm flex-1" onClick={startCamera} style={{ fontSize: '0.78rem', padding: '7px 12px', background: '#059669', borderColor: '#059669' }}>
                  <Camera size={13} /> {requireFaceValidation ? 'Start Selfie Camera' : 'Start Camera'}
                </button>
                {!requireFaceValidation && (
                  <button type="button" className="btn btn-secondary btn-sm flex-1" onClick={() => fileInputRef.current?.click()} style={{ fontSize: '0.78rem', padding: '6px 12px' }}>
                    <Upload size={13} /> Upload ID
                  </button>
                )}
              </>
            )}
            {streaming && (
              <>
                {requireFaceValidation ? (
                  <div style={{
                    flex: 1,
                    textAlign: 'center',
                    padding: '7px 10px',
                    borderRadius: 6,
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#92400e',
                    fontSize: '0.76rem',
                    fontWeight: 700
                  }}>
                    Auto-captures after 2 eye blinks ({blinkState.blinkCount}/2)
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm flex-1"
                      onClick={() => capturePhoto(true)}
                      style={{
                        background: '#059669',
                        borderColor: '#059669',
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        padding: '8px 14px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer'
                      }}
                    >
                      <Camera size={15} /> Capture ID Photo
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                      title="Upload ID card image"
                      style={{ fontSize: '0.78rem', padding: '6px 10px' }}
                    >
                      <Upload size={13} />
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
      <div style={{ marginTop: 12, padding: '8px 0', borderTop: '1px solid var(--border)' }}>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          {requireFaceValidation
            ? 'Live selfie only (no photo upload). Visitor must blink eyes 2 times to verify.'
            : 'Capture clear ID card photo (optional).'}
        </p>
      </div>
    </div>
  )
}

// ── Accompanying Visitors Fields (Name Only) ─────
function AccompanyingVisitorsFields({ count, list, onChange }) {
  if (count <= 1) return null
  const extraCount = count - 1

  const updateItem = (index, field, value) => {
    const next = [...list]
    while (next.length <= index) next.push({ name: '' })
    next[index] = { ...next[index], [field]: value }
    onChange(next)
  }

  return (
    <div style={{
      gridColumn: 'span 2',
      background: '#f8fafc',
      border: '1px solid #e2e8f0',
      borderRadius: 8,
      padding: '12px 14px',
      marginTop: 4,
      marginBottom: 6
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
        flexWrap: 'wrap',
        gap: 6
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
          <Users size={14} color="#059669" />
          <span>Accompanying Visitors ({extraCount} {extraCount === 1 ? 'Person' : 'Persons'})</span>
        </div>
        <span style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700, background: '#fef2f2', border: '1px solid #fecaca', padding: '2px 8px', borderRadius: 4 }}>
          Name Compulsory *
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Array.from({ length: extraCount }).map((_, idx) => {
          const item = list[idx] || { name: '' }
          return (
            <div key={idx} style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
              padding: '8px 10px'
            }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', marginBottom: 5 }}>
                Visitor #{idx + 2} Name <span style={{ color: '#ef4444' }}>*</span>
              </div>
              <input
                type="text"
                className="form-input"
                style={{ height: 32, fontSize: '0.8rem', padding: '4px 8px', width: '100%' }}
                placeholder={`Enter Visitor #${idx + 2} Full Name *`}
                value={item.name || ''}
                onChange={e => updateItem(idx, 'name', e.target.value)}
                required
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}

const fmtDateTime = (iso) => {
  if (!iso) return new Date().toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  })
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  })
}

function isAppointmentVisitExpired(apt) {
  if (!apt) return false
  const now = Date.now()
  const isInternal = String(apt.visitorCategory || '').trim().toLowerCase() === 'internal'
  if (isInternal && apt.tripToDate) {
    const endMs = new Date(apt.tripToDate).getTime()
    if (!Number.isNaN(endMs)) return now > endMs
  }
  if (!apt.scheduledAt) return false
  const startMs = new Date(apt.scheduledAt).getTime()
  if (Number.isNaN(startMs)) return false
  const durMins = apt.expectedDurationMinutes > 0 ? Number(apt.expectedDurationMinutes) : 60
  return now > startMs + durMins * 60 * 1000
}

function extractEmailFromNotes(notes) {
  if (!notes) return ''
  const m = notes.match(/\[Email:\s*([^\]]+)\]/i)
  return m ? m[1].trim() : ''
}

function extractAccompanyingFromNotes(notes) {
  if (!notes) return { count: 1, list: [] }
  let count = 1
  const countMatch = notes.match(/\[Total(?: Visitors)?:\s*(\d+)\]/i)
  if (countMatch) {
    count = parseInt(countMatch[1]) || 1
  }

  const list = []
  const accMatch = notes.match(/Accompanying:\s*([^|\[\]]+)/i)
  if (accMatch) {
    const rawItems = accMatch[1].split(',')
    rawItems.forEach(item => {
      const trimmed = item.trim()
      if (!trimmed) return
      const mMatch = trimmed.match(/^([^(]+)(?:\(([^)]+)\))?$/)
      if (mMatch) {
        list.push({
          name: (mMatch[1] || '').trim(),
          mobile: (mMatch[2] || '').trim().replace(/\D/g, '')
        })
      } else {
        list.push({ name: trimmed, mobile: '' })
      }
    })
  }

  if (list.length > 0 && count <= list.length) {
    count = list.length + 1
  }

  return { count, list }
}

// ── Check-In Success Modal (Live Photo & Exact Check-In Time) ──
function CheckInSuccessModal({ visitor, onClose }) {
  const navigate = useNavigate()
  const photo = visitor?.photoBase64 || visitor?.photo_url || null
  const badgeId = visitor?.badgeId || visitor?.badge_id || `VMS-${visitor?.id}`
  const checkInTime = visitor?.checkIn || visitor?.check_in_time || new Date()

  const badgeTarget = visitor?.badgeCode ? `/b/${visitor.badgeCode}` : null

  const handlePrint = () => {
    if (badgeTarget) window.open(badgeTarget, '_blank')
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal animate-in"
        style={{ maxWidth: 640, width: '95%', borderRadius: 12, overflow: 'hidden' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)', color: '#fff', padding: '20px 24px', textAlign: 'center' }}>
          <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
            <CheckCircle size={30} color="#ffffff" />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Check-In Completed!</h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#ecfdf5' }}>
            Gate Pass Active • Badge ID: <strong style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }}>{badgeId}</strong>
          </p>
        </div>

        <div className="modal-body" style={{ padding: '22px 24px' }}>
          {/* Top Highlight: Exact Check-in Time */}
          <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#065f46', fontWeight: 700, fontSize: '0.9rem' }}>
              <Clock size={16} /> Check-In Time:
            </div>
            <div style={{ color: '#047857', fontWeight: 800, fontSize: '0.95rem' }}>
              {fmtDateTime(checkInTime)}
            </div>
          </div>

          {/* Details Row: Photo on Left, Information on Right */}
          <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: 20, alignItems: 'start' }}>
            {/* Captured Photo */}
            <div style={{ textAlign: 'center' }}>
              {photo ? (
                <img
                  src={photo}
                  alt={visitor?.name || 'Visitor'}
                  style={{
                    width: 120,
                    height: 145,
                    objectFit: 'cover',
                    borderRadius: 10,
                    border: '3px solid #059669',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.12)',
                    display: 'block',
                    margin: '0 auto',
                    background: '#f1f5f9'
                  }}
                />
              ) : (
                <div style={{
                  width: 120,
                  height: 145,
                  borderRadius: 10,
                  border: '2px dashed #cbd5e1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'column',
                  gap: 6,
                  color: '#94a3b8',
                  background: '#f8fafc',
                  margin: '0 auto'
                }}>
                  <User size={36} />
                  <span style={{ fontSize: '0.7rem' }}>No Photo</span>
                </div>
              )}
              <div style={{ marginTop: 6, fontSize: '0.72rem', fontWeight: 700, color: '#059669' }}>
                ✓ Live Counter Photo
              </div>
            </div>

            {/* Details Table */}
            <div style={{ fontSize: '0.85rem' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 0', color: '#64748b', fontWeight: 600, width: 105 }}>Visitor Name:</td>
                    <td style={{ padding: '6px 0', color: '#0f172a', fontWeight: 800, fontSize: '0.95rem' }}>{visitor?.name}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 0', color: '#64748b', fontWeight: 600 }}>Mobile:</td>
                    <td style={{ padding: '6px 0', color: '#1e293b', fontWeight: 600 }}>{visitor?.mobile}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 0', color: '#64748b', fontWeight: 600 }}>Host / Staff:</td>
                    <td style={{ padding: '6px 0', color: '#1e293b', fontWeight: 700 }}>
                      {visitor?.employeeName || visitor?.employee?.name || 'Assigned Host'}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 0', color: '#64748b', fontWeight: 600 }}>Company:</td>
                    <td style={{ padding: '6px 0', color: '#1e293b' }}>{visitor?.company || 'N/A'}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '6px 0', color: '#64748b', fontWeight: 600 }}>Purpose:</td>
                    <td style={{ padding: '6px 0', color: '#1e293b' }}>{visitor?.purpose || 'Visit'}</td>
                  </tr>
                  {visitor?.totalCount > 1 && (
                    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '6px 0', color: '#64748b', fontWeight: 600 }}>Total Group:</td>
                      <td style={{ padding: '6px 0', color: '#1e293b', fontWeight: 600 }}>{visitor?.totalCount} Persons</td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div style={{ marginTop: 12, padding: '6px 10px', background: '#f8fafc', borderRadius: 6, fontSize: '0.74rem', color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Check size={13} color="#059669" /> Confirmation email with Digital Badge link dispatched.
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ padding: '14px 24px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            className="btn btn-secondary"
            onClick={onClose}
            style={{ fontWeight: 600 }}
          >
            Close / Next Visitor
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {badgeTarget && (
              <button
                className="btn btn-secondary"
                onClick={() => navigate(badgeTarget)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Share2 size={14} /> Open Digital Pass
              </button>
            )}
            <button
              className="btn btn-primary"
              onClick={handlePrint}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#059669', borderColor: '#059669', fontWeight: 700 }}
            >
              <Printer size={15} /> Print Badge
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Appointment Check-In Popup Modal ─────────────────────────
const CHECKIN_PURPOSES = [
  'Business Meeting',
  'Meeting',
  'Interview',
  'Delivery',
  'Vendor / Supplier',
  'Audit & Compliance',
  'Maintenance',
  'Personal Visit',
  'Other'
]

function AppointmentCheckInModal({ appointment, onClose, onSuccess }) {
  const [branches, setBranches] = useState([])
  const rawPurpose = appointment.purpose || 'Business Meeting'
  const isPresetPurpose = CHECKIN_PURPOSES.includes(rawPurpose)
  const [form, setForm] = useState({
    visitorName: appointment.visitorName || '',
    mobile: appointment.visitorMobile || '',
    email: appointment.visitorEmail || extractEmailFromNotes(appointment.notes) || '',
    company: appointment.visitorCompany || '',
    employeeId: appointment.employeeId || '',
    branchId: appointment.branchId
      ? String(appointment.branchId)
      : (localStorage.getItem('vms_branch_id') || ''),
    purpose: isPresetPurpose ? rawPurpose : 'Other',
    customPurpose: isPresetPurpose ? '' : rawPurpose,
    expectedDurationMinutes: appointment.expectedDurationMinutes || 60,
    customDurationMinutes: '90',
    totalVisitors: 1,
    samanDetails: '',
  })
  const existingPhoto = appointment.photoBase64 ||
    appointment.photoUrl ||
    (appointment.visitorMobile ? localStorage.getItem(`vms_visitor_photo_${appointment.visitorMobile}`) : null) ||
    null
  const [photo, setPhoto] = useState(existingPhoto)
  const [accompanying, setAccompanying] = useState([])
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    branchesApi.getAll()
      .then(r => {
        const active = (r.data || []).filter(b => b.isActive !== false)
        setBranches(active)
        if (active.length > 0) {
          const def = active.find(b => (b.name || '').trim().toLowerCase() === 'ho common') || active[0]
          setForm(p => (p.branchId ? p : { ...p, branchId: String(def.id) }))
        }
      })
      .catch(() => setBranches([]))
  }, [])
  const toast = useToast()

  const handleTotalChange = (val) => {
    const count = Math.max(1, parseInt(val) || 1)
    setForm(p => ({ ...p, totalVisitors: count }))
    const extraCount = Math.max(0, count - 1)
    setAccompanying(prev => {
      const next = [...prev]
      if (next.length < extraCount) {
        while (next.length < extraCount) next.push({ name: '', mobile: '' })
      } else {
        next.splice(extraCount)
      }
      return next
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isAppointmentVisitExpired(appointment)) {
      toast('Visit Time Expire', 'error')
      return
    }
    if (!form.visitorName.trim()) {
      toast('Visitor name is required', 'error')
      return
    }
    const empId = appointment.employeeId || form.employeeId
    if (!empId || parseInt(empId) <= 0) {
      toast('Host Person (Employee) is required. Visitor pass cannot be generated without a host.', 'error')
      return
    }
    if (form.purpose === 'Other' && !form.customPurpose.trim()) {
      toast('Please specify the custom meeting purpose.', 'warning')
      return
    }
    if (form.totalVisitors > 1) {
      for (let i = 0; i < form.totalVisitors - 1; i++) {
        if (!((accompanying[i]?.name || '').trim())) {
          toast(`Please enter full name for Accompanying Visitor #${i + 2} (compulsory).`, 'warning')
          return
        }
      }
    }
    if (!photo) {
      toast('A live human face photo of the visitor is mandatory for check-in.', 'error')
      return
    }

    setSubmitting(true)
    try {
      const extraMembers = accompanying
        .filter(a => (a.name || '').trim())
        .map(a => (a.name || '').trim())

      let finalAdditional = extraMembers.length > 0 ? extraMembers.join(', ') : ''
      if (form.samanDetails?.trim()) {
        finalAdditional = finalAdditional 
          ? `${finalAdditional} | Remarks: ${form.samanDetails.trim()}`
          : `Remarks: ${form.samanDetails.trim()}`
      }

      const resolvedPurpose = form.purpose === 'Other'
        ? (form.customPurpose.trim() || 'Other')
        : form.purpose
      const resolvedDuration = form.expectedDurationMinutes === 'custom'
        ? Math.max(10, Math.min(720, parseInt(form.customDurationMinutes, 10) || 60))
        : (parseInt(form.expectedDurationMinutes, 10) || 60)

      const payload = {
        name: form.visitorName.trim(),
        mobile: form.mobile.trim(),
        email: form.email?.trim() || null,
        purpose: resolvedPurpose,
        employeeId: parseInt(empId),
        company: form.company.trim(),
        totalCount: parseInt(form.totalVisitors) || 1,
        additionalNames: finalAdditional || null,
        photoBase64: photo,
        visitorCategory: appointment.visitorCategory || 'External',
        branchId: form.branchId ? parseInt(form.branchId, 10) : (appointment.branchId || undefined),
        expectedDurationMinutes: resolvedDuration,
        appointmentId: appointment.id || undefined,
      }
      const res = await visitorsApi.checkIn(payload)
      const visitorData = res.data?.visitor || res.data || {}
      visitorData.id = res.data?.id || visitorData.id
      visitorData.badgeId = res.data?.badgeId || visitorData.badgeId || `VMS-${visitorData.id}`
      visitorData.checkIn = res.data?.checkIn || new Date()
      visitorData.photoBase64 = photo || visitorData.photoBase64
      visitorData.name = form.visitorName.trim()
      visitorData.mobile = form.mobile.trim()
      visitorData.company = form.company.trim()
      visitorData.purpose = form.purpose
      visitorData.employeeName = appointment.employeeName || form.employeeName || 'Assigned Host'

      if (photo && form.mobile.trim()) {
        try { localStorage.setItem(`vms_visitor_photo_${form.mobile.trim()}`, photo) } catch {}
      }

      if (appointment.id) {
        await appointmentsApi.updateStatus(appointment.id, 'done').catch(() => {})
        if (photo && !appointment.photoBase64) {
          await appointmentsApi.updatePhoto(appointment.id, photo).catch(() => {})
        }
      }

      toast(`Check-in complete for ${form.visitorName}! Badge issued.`, 'success')
      onSuccess(visitorData)
    } catch (err) {
      toast(err.response?.data?.message || 'Check-in failed. Please try again.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const passIdDisplay = `VMS-PASS-${String(appointment.id || '').padStart(5, '0')}`

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ maxWidth: 680, width: '95%', maxHeight: '92vh', overflowY: 'auto', borderRadius: 10 }}
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header" style={{ padding: '14px 20px', borderBottom: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Ticket size={20} />
            </div>
            <div>
              <h3 className="modal-title" style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Express Check-In via Gate Pass
              </h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                Token: <strong style={{ color: '#059669' }}>#{passIdDisplay}</strong> · Pre-Approved Meeting
              </p>
            </div>
          </div>
          <button onClick={onClose} style={{ color: '#94a3b8', padding: 4, cursor: 'pointer', display: 'flex', background: 'none', border: 'none' }} title="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ padding: '18px 22px' }}>
            {/* Auto-filled & verified banner */}
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 14px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="#16a34a" />
                <div style={{ fontSize: '0.82rem', color: '#166534' }}>
                  <strong>Gate Pass Verified:</strong> Meeting pre-approved by <strong>{appointment.employeeName || 'Host'}</strong>.
                </div>
              </div>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '2px 8px', borderRadius: 999 }}>
                #{passIdDisplay}
              </span>
            </div>

            <div className="form-grid form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {/* Host Person (Pre-Filled & Locked from Token) */}
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>Host Employee to Meet <span style={{ color: '#ef4444' }}>*</span></span>
                  <span style={{ fontSize: '0.7rem', color: '#15803d', fontWeight: 700, background: '#dcfce7', padding: '2px 8px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Lock size={11} /> Locked from Token
                  </span>
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  background: '#f8fafc',
                  border: '1.5px solid #86efac',
                  borderRadius: 8,
                  padding: '9px 14px'
                }}>
                  <div style={{ width: 34, height: 34, borderRadius: 8, background: '#10b981', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.92rem' }}>
                    {(appointment.employeeName || 'H').charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0f172a' }}>
                      {appointment.employeeName || 'Staff Member'}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#166534', fontWeight: 500 }}>
                      Host Employee · Pre-approved visit request
                    </div>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: '#047857', fontWeight: 700, background: '#dcfce7', border: '1px solid #bbf7d0', padding: '3px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle size={12} /> Approved
                  </span>
                </div>
              </div>

              {branches.length > 0 && (
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span><MapPin size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4, color: '#4338ca' }} />Branch / Gate</span>
                    <span style={{ fontSize: '0.66rem', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', padding: '1px 7px', borderRadius: 999, fontWeight: 700 }}>
                      DEFAULT SELECTED
                    </span>
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.branchId}
                    onChange={e => setForm(p => ({ ...p, branchId: e.target.value }))}
                  >
                    {branches.map(b => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} {b.code ? `(${b.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Visitor Details */}
              <div className="form-group">
                <label className="form-label">Visitor Full Name <span className="required">*</span></label>
                <div className="input-icon-wrap">
                  <User size={14} className="input-icon" />
                  <input
                    className="form-input"
                    value={form.visitorName}
                    onChange={e => setForm(p => ({ ...p, visitorName: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Mobile Number <span className="required">*</span></label>
                <div className="input-icon-wrap">
                  <Phone size={14} className="input-icon" />
                  <input
                    className="form-input"
                    value={form.mobile}
                    onChange={e => setForm(p => ({ ...p, mobile: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Email Address (Optional — To receive digital pass link)</label>
                <div className="input-icon-wrap">
                  <Mail size={14} className="input-icon" />
                  <input
                    type="email"
                    className="form-input"
                    placeholder="visitor@example.com"
                    value={form.email}
                    onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Company / Organization</label>
                <div className="input-icon-wrap">
                  <Building2 size={14} className="input-icon" />
                  <input
                    className="form-input"
                    placeholder="e.g. Acme Corp"
                    value={form.company}
                    onChange={e => setForm(p => ({ ...p, company: e.target.value }))}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Meeting Purpose <span className="required">*</span></label>
                <select
                  className="form-input form-select"
                  value={form.purpose}
                  onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))}
                >
                  {CHECKIN_PURPOSES.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                {form.purpose === 'Other' && (
                  <input
                    type="text"
                    className="form-input"
                    style={{ marginTop: 8 }}
                    placeholder="Specify custom purpose of visit *"
                    value={form.customPurpose}
                    onChange={e => setForm(p => ({ ...p, customPurpose: e.target.value }))}
                    required
                  />
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Expected Meeting Duration</label>
                <select
                  className="form-input form-select"
                  value={form.expectedDurationMinutes}
                  onChange={e => setForm(p => ({ ...p, expectedDurationMinutes: e.target.value === 'custom' ? 'custom' : Number(e.target.value) }))}
                >
                  <option value={30}>30 Minutes</option>
                  <option value={60}>1 Hour (60 Mins)</option>
                  <option value={120}>2 Hours (120 Mins)</option>
                  <option value="custom">Custom Duration (Mins)</option>
                </select>
                {form.expectedDurationMinutes === 'custom' && (
                  <input
                    type="number"
                    min="10"
                    max="720"
                    className="form-input"
                    style={{ marginTop: 8 }}
                    placeholder="Duration in minutes (e.g. 90)"
                    value={form.customDurationMinutes}
                    onChange={e => setForm(p => ({ ...p, customDurationMinutes: e.target.value }))}
                  />
                )}
              </div>

              {/* Other Person Details (Accompanying Visitors) */}
              <div className="form-group">
                <label className="form-label">Total Visitors / Group Count</label>
                <div className="input-icon-wrap">
                  <Users size={14} className="input-icon" />
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    value={form.totalVisitors}
                    onChange={e => handleTotalChange(e.target.value)}
                  />
                </div>
              </div>

              {/* Accompanying Visitors Fields (if totalVisitors > 1) */}
              <AccompanyingVisitorsFields
                count={form.totalVisitors}
                list={accompanying}
                onChange={setAccompanying}
              />

              {/* Live Photo Capture Section (MANDATORY) */}
              <div style={{ marginTop: 6, paddingTop: 12, borderTop: '1px solid #e2e8f0', gridColumn: 'span 2' }}>
                <label className="form-label" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#0f172a' }}>
                    <Camera size={15} color="#059669" />
                    <span>Capture Visitor Photo (Mandatory Live Human Face) <span className="required">*</span></span>
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700 }}>
                    Required &bull; Face Verified
                  </span>
                </label>
                <WebcamPanel
                  title="Visitor Live Counter Photo"
                  description="Capture clear facial photo of the visitor standing at counter"
                  onCapture={setPhoto}
                  initialPhoto={photo}
                  requireFaceValidation={true}
                />
              </div>
            </div>
          </div>

          <div className="modal-footer" style={{ padding: '14px 22px', borderTop: '1px solid #f1f5f9' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{
                background: '#059669',
                borderColor: '#059669',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '9px 20px',
                fontWeight: 700,
                fontSize: '0.88rem'
              }}
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="spinner" /> Checking In…
                </>
              ) : (
                <>
                  <CheckCircle size={15} /> Complete Check-In &amp; Issue Badge
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Walk-In Check-In Popup Modal ──────────────────────────────
function WalkInCheckInModal({ expectedAppointments, onClose, onSelectAppointment, onSuccess }) {
  const [step, setStep] = useState('verify') // 'verify' | 'form'
  const [mobile, setMobile] = useState('')
  const [otp, setOtp] = useState('')
  const [simulatedOtp, setSimulatedOtp] = useState('')
  const [sendingOtp, setSendingOtp] = useState(false)
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [otpError, setOtpError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const toast = useToast()

  const [branches, setBranches] = useState([])
  const [form, setForm] = useState({
    visitorName: '',
    email: '',
    company: '',
    branchId: localStorage.getItem('vms_branch_id') || '',
    employeeId: '',
    purpose: 'Meeting',
    customPurpose: '',
    expectedDurationMinutes: 60,
    customDurationMinutes: '90',
    totalVisitors: 1,
  })
  const [accompanying, setAccompanying] = useState([])
  const [photo, setPhoto] = useState(null)
  const [formErrors, setFormErrors] = useState({})

  useEffect(() => {
    branchesApi.getAll()
      .then(r => {
        const active = (r.data || []).filter(b => b.isActive !== false)
        setBranches(active)
        if (active.length > 0) {
          const def = active.find(b => (b.name || '').trim().toLowerCase() === 'ho common') || active[0]
          setForm(p => (p.branchId ? p : { ...p, branchId: String(def.id) }))
        }
      })
      .catch(() => setBranches([]))
  }, [])

  const matchedAppointment = mobile.length === 10
    ? (expectedAppointments || []).find(a => (a.visitorMobile || '').replace(/\D/g, '') === mobile)
    : null

  const handleSendOtp = async () => {
    if (!/^\d{10}$/.test(mobile)) {
      setOtpError('Please enter a valid 10-digit mobile number')
      return
    }
    setSendingOtp(true)
    setOtpError('')
    try {
      const res = await authApi.sendOtp(mobile)
      const otpVal = res.data?.otp || ''
      setSimulatedOtp(otpVal)
      setOtpSent(true)
      if (otpVal) toast(`OTP Sent! Verification code: ${otpVal}`, 'info', 8000)
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Failed to send OTP')
    } finally {
      setSendingOtp(false)
    }
  }

  const prefillReturningVisitor = async (mobDigits) => {
    try {
      const match = await lookupVisitorByMobile(mobDigits)
      if (match?.found) {
        setForm(p => ({
          ...p,
          visitorName: match.visitorName || p.visitorName,
          email: match.visitorEmail || p.email,
          company: match.visitorCompany || p.company,
          branchId: p.branchId || (match.branchId ? String(match.branchId) : p.branchId),
        }))
        if (match.visitorName) {
          toast(`Registered visitor "${match.visitorName}" details loaded!`, 'success')
        }
      }
    } catch {}
  }

  const handleVerifyOtp = async () => {
    if (!otp.trim()) {
      setOtpError('Please enter the OTP code')
      return
    }
    setVerifyingOtp(true)
    setOtpError('')
    try {
      await authApi.verifyOtp(mobile, otp)
      await prefillReturningVisitor(mobile)
      setStep('form')
      toast('Mobile verified successfully!', 'success')
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Invalid OTP code')
    } finally {
      setVerifyingOtp(false)
    }
  }

  const handleBypassOtp = async () => {
    if (!/^\d{10}$/.test(mobile)) {
      setOtpError('Please enter a valid 10-digit mobile number')
      return
    }
    await prefillReturningVisitor(mobile)
    setStep('form')
  }

  const handleTotalChange = (val) => {
    const count = Math.max(1, parseInt(val) || 1)
    setForm(p => ({ ...p, totalVisitors: count }))
    const extraCount = Math.max(0, count - 1)
    setAccompanying(prev => {
      const next = [...prev]
      if (next.length < extraCount) {
        while (next.length < extraCount) next.push({ name: '', mobile: '' })
      } else {
        next.splice(extraCount)
      }
      return next
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.visitorName.trim()) errs.visitorName = 'Visitor name is required'
    if (!form.purpose) errs.purpose = 'Purpose is required'
    if (form.purpose === 'Other' && !form.customPurpose.trim()) {
      errs.customPurpose = 'Please specify purpose of visit'
    }
    if (!form.employeeId || parseInt(form.employeeId) <= 0) {
      errs.employeeId = 'Host Person (Employee) is required to generate visitor pass'
    }
    if (form.totalVisitors > 1) {
      for (let i = 0; i < form.totalVisitors - 1; i++) {
        if (!((accompanying[i]?.name || '').trim())) {
          errs.accompanying = `Please enter full name for Accompanying Visitor #${i + 2} (compulsory)`
          break
        }
      }
    }
    if (!photo) {
      errs.photo = 'Visitor live human face photo is mandatory for check-in'
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs)
      toast(errs.photo || errs.accompanying || errs.employeeId || errs.customPurpose || 'Please fill in required fields', 'error')
      return
    }

    setSubmitting(true)
    try {
      const extraText = accompanying
        .filter(a => (a.name || '').trim())
        .map(a => (a.name || '').trim())
        .join(', ')

      const resolvedPurpose = form.purpose === 'Other'
        ? (form.customPurpose.trim() || 'Other')
        : form.purpose
      const resolvedDuration = form.expectedDurationMinutes === 'custom'
        ? Math.max(10, Math.min(720, parseInt(form.customDurationMinutes, 10) || 60))
        : (parseInt(form.expectedDurationMinutes, 10) || 60)

      const payload = {
        name: form.visitorName.trim(),
        mobile: mobile.trim(),
        email: form.email?.trim() || null,
        purpose: resolvedPurpose,
        employeeId: form.employeeId ? parseInt(form.employeeId) : null,
        company: form.company.trim(),
        totalCount: parseInt(form.totalVisitors) || 1,
        additionalNames: extraText || null,
        photoBase64: photo,
        branchId: form.branchId ? parseInt(form.branchId, 10) : (localStorage.getItem('vms_branch_id') ? parseInt(localStorage.getItem('vms_branch_id'), 10) : undefined),
        expectedDurationMinutes: resolvedDuration,
      }
      const res = await visitorsApi.checkIn(payload)
      const visitorData = res.data?.visitor || res.data || {}
      visitorData.id = res.data?.id || visitorData.id
      visitorData.badgeId = res.data?.badgeId || visitorData.badgeId || `VMS-${visitorData.id}`
      visitorData.checkIn = res.data?.checkIn || new Date()
      visitorData.photoBase64 = photo || visitorData.photoBase64
      visitorData.name = form.visitorName.trim()
      visitorData.mobile = mobile.trim()
      visitorData.company = form.company.trim()
      visitorData.purpose = form.purpose
      const chosenHost = employees.find(e => String(e.id) === String(form.employeeId))
      visitorData.employeeName = chosenHost?.name || 'Assigned Host'

      if (photo && mobile.trim()) {
        try { localStorage.setItem(`vms_visitor_photo_${mobile.trim()}`, photo) } catch {}
      }

      toast(`Walk-In Check-In completed for ${form.visitorName}!`, 'success')
      onSuccess(visitorData)
    } catch (err) {
      toast(err.response?.data?.message || 'Check-in failed. Please try again.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ maxWidth: 760, width: '95%', maxHeight: '92vh', overflowY: 'auto', borderRadius: 10 }}
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <UserPlus size={18} />
            </div>
            <div>
              <h3 className="modal-title">Walk-In Visitor Check-In</h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                {step === 'verify' ? 'Step 1: Verify visitor mobile number' : 'Step 2: Enter visitor details and issue pass'}
              </p>
            </div>
          </div>
          <button onClick={onClose} style={{ color: '#94a3b8', padding: 4, cursor: 'pointer', display: 'flex' }} title="Close">
            <X size={18} />
          </button>
        </div>

        {/* ── STEP 1: VERIFY MOBILE ── */}
        {step === 'verify' && (
          <div className="modal-body" style={{ padding: '24px 24px 20px' }}>
            <div style={{ maxWidth: 460, margin: '0 auto' }}>
              <div style={{ textAlign: 'center', marginBottom: 20 }}>
                <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#ecfdf5', color: '#059669', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                  <Phone size={22} />
                </div>
                <h4 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                  Visitor Mobile Verification
                </h4>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                  Enter the visitor's 10-digit mobile number to verify and check for existing bookings.
                </p>
              </div>

              <div className="form-group" style={{ marginBottom: 14 }}>
                <label className="form-label">Mobile Number <span className="required">*</span></label>
                <div className="otp-row" style={{ display: 'flex', gap: 8 }}>
                  <div style={{ flex: 1, position: 'relative' }}>
                    <input
                      className="form-input"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="Enter 10-digit mobile"
                      value={mobile}
                      onChange={e => {
                        setMobile(e.target.value.replace(/\D/g, ''))
                        setOtpError('')
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          if (mobile.length === 10) handleSendOtp()
                        }
                      }}
                      autoFocus
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-black"
                    onClick={handleSendOtp}
                    disabled={sendingOtp || mobile.length !== 10}
                    style={{ whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    {sendingOtp ? <Loader2 size={14} className="spinner" /> : <Send size={14} />} Send OTP
                  </button>
                </div>
                {otpError && <p className="form-error" style={{ marginTop: 6 }}>{otpError}</p>}
              </div>

              {/* Matched appointment alert */}
              {matchedAppointment && (
                <div style={{
                  background: '#f0fdf4',
                  border: '1px solid #86efac',
                  borderRadius: 8,
                  padding: '12px 14px',
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={16} color="#16a34a" />
                    <span style={{ fontSize: '0.8rem', color: '#15803d' }}>
                      Pre-booked appointment found for <strong>{matchedAppointment.visitorName}</strong>!
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onSelectAppointment(matchedAppointment)}
                    style={{
                      background: '#059669',
                      color: '#ffffff',
                      borderRadius: 6,
                      padding: '5px 12px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Switch to Express Check-In →
                  </button>
                </div>
              )}

              {/* OTP Input section if sent */}
              {otpSent && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '16px', marginTop: 14 }}>
                  {simulatedOtp && (
                    <div style={{
                      background: '#fef9c3',
                      border: '1px solid #fde68a',
                      borderRadius: 6,
                      padding: '8px 12px',
                      marginBottom: 12,
                      fontSize: '0.8rem',
                      color: '#854d0e',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}>
                      <span>🔐</span>
                      <span><strong>Simulation OTP:</strong> {simulatedOtp}</span>
                    </div>
                  )}

                  <label className="form-label" style={{ marginBottom: 6 }}>Enter 6-Digit OTP</label>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                    <input
                      className="form-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="e.g. 1234"
                      value={otp}
                      onChange={e => {
                        setOtp(e.target.value.replace(/\D/g, ''))
                        setOtpError('')
                      }}
                      onKeyDown={e => e.key === 'Enter' && handleVerifyOtp()}
                      style={{ letterSpacing: '0.25em', fontSize: '1.1rem', textAlign: 'center', fontWeight: 700 }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleVerifyOtp}
                      disabled={verifyingOtp || !otp}
                      style={{ background: '#059669', borderColor: '#059669', minWidth: 120 }}
                    >
                      {verifyingOtp ? <Loader2 size={14} className="spinner" /> : <CheckCircle size={14} />} Verify
                    </button>
                  </div>
                </div>
              )}

              {/* Admin quick bypass */}
              <div style={{ marginTop: 16, textAlign: 'center', paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
                <button
                  type="button"
                  onClick={handleBypassOtp}
                  disabled={mobile.length !== 10}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#64748b',
                    fontSize: '0.78rem',
                    textDecoration: 'underline',
                    cursor: mobile.length === 10 ? 'pointer' : 'not-allowed',
                    opacity: mobile.length === 10 ? 1 : 0.6
                  }}
                >
                  Direct Walk-In Entry (Skip OTP verification)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 2: VISITOR DETAILS FORM ── */}
        {step === 'form' && (
          <form onSubmit={handleSubmit}>
            <div className="modal-body" style={{ padding: '18px 24px' }}>
              {/* Verified Mobile Banner */}
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: 8,
                padding: '10px 14px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Phone size={14} color="#16a34a" />
                  <span style={{ fontSize: '0.825rem', color: '#166534', fontWeight: 600 }}>
                    Mobile: <strong>{mobile}</strong>
                  </span>
                  <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontSize: '0.7rem', fontWeight: 700 }}>
                    Verified ✓
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('verify')}
                  style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.75rem', textDecoration: 'underline', cursor: 'pointer' }}
                >
                  Change Number
                </button>
              </div>

              {branches.length > 0 && (
                <div className="form-group" style={{ marginBottom: 14 }}>
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span><MapPin size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4, color: '#4338ca' }} />Visiting Branch</span>
                    <span style={{ fontSize: '0.66rem', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', padding: '1px 7px', borderRadius: 999, fontWeight: 700 }}>
                      DEFAULT SELECTED
                    </span>
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.branchId}
                    onChange={e => setForm(p => ({ ...p, branchId: e.target.value }))}
                  >
                    {branches.map(b => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} {b.code ? `(${b.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Form Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">
                    <User size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                    Visitor Full Name <span className="required">*</span>
                  </label>
                  <input
                    className={`form-input ${formErrors.visitorName ? 'input-error' : ''}`}
                    placeholder="Enter visitor's full name"
                    value={form.visitorName}
                    onChange={e => {
                      setForm(p => ({ ...p, visitorName: e.target.value }))
                      setFormErrors(e => ({ ...e, visitorName: '' }))
                    }}
                    autoFocus
                  />
                  {formErrors.visitorName && <p className="form-error">{formErrors.visitorName}</p>}
                </div>

                <div className="form-group">
                  <label className="form-label">
                    <Building2 size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                    Company / Organization
                  </label>
                  <input
                    className="form-input"
                    placeholder="e.g. Infosys, TCS, or Freelance"
                    value={form.company}
                    onChange={e => setForm(p => ({ ...p, company: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">
                    <Mail size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                    Email (Optional — for digital pass)
                  </label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="visitor@example.com"
                    value={form.email}
                    onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">
                    <User size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                    Employee to Meet <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <EmployeeSelect
                    value={form.employeeId}
                    onChange={val => setForm(p => ({ ...p, employeeId: val }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">
                    <Briefcase size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                    Meeting Purpose <span className="required">*</span>
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.purpose}
                    onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))}
                  >
                    <option value="Meeting">Meeting</option>
                    <option value="Delivery">Delivery</option>
                    <option value="Interview">Interview</option>
                    <option value="Vendor / Supplier">Vendor / Supplier</option>
                    <option value="Audit & Compliance">Audit &amp; Compliance</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Other">Other</option>
                  </select>
                  {form.purpose === 'Other' && (
                    <input
                      type="text"
                      className={`form-input ${formErrors.customPurpose ? 'input-error' : ''}`}
                      style={{ marginTop: 8 }}
                      placeholder="Specify custom purpose of visit *"
                      value={form.customPurpose}
                      onChange={e => {
                        setForm(p => ({ ...p, customPurpose: e.target.value }))
                        setFormErrors(er => ({ ...er, customPurpose: '' }))
                      }}
                      required
                    />
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">
                    <Clock size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                    Expected Meeting Duration
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.expectedDurationMinutes}
                    onChange={e => setForm(p => ({ ...p, expectedDurationMinutes: e.target.value === 'custom' ? 'custom' : Number(e.target.value) }))}
                  >
                    <option value={30}>30 Minutes</option>
                    <option value={60}>1 Hour (60 Mins)</option>
                    <option value={120}>2 Hours (120 Mins)</option>
                    <option value="custom">Custom Duration (Mins)</option>
                  </select>
                  {form.expectedDurationMinutes === 'custom' && (
                    <input
                      type="number"
                      min="10"
                      max="720"
                      className="form-input"
                      style={{ marginTop: 8 }}
                      placeholder="Duration in minutes (e.g. 90)"
                      value={form.customDurationMinutes}
                      onChange={e => setForm(p => ({ ...p, customDurationMinutes: e.target.value }))}
                    />
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">
                    <Users size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                    Total Visitors
                  </label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    value={form.totalVisitors}
                    onChange={e => handleTotalChange(e.target.value)}
                  />
                </div>

                {/* Accompanying Visitors (Optional Name & Mobile) */}
                <AccompanyingVisitorsFields
                  count={form.totalVisitors}
                  list={accompanying}
                  onChange={setAccompanying}
                />
              </div>

              {/* Webcams / Capture section */}
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
                <label className="form-label" style={{ marginBottom: 10 }}>
                  Visitor Face Photo <span className="required">* (Mandatory — Live Human Face Verified)</span> &amp; ID Proof (Optional)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <WebcamPanel
                    title="Visitor Photo *"
                    description="Mandatory facial photo"
                    onCapture={setPhoto}
                    requireFaceValidation={true}
                  />
                  <WebcamPanel
                    title="ID Card Photo (Optional)"
                    description="Capture physical ID card"
                    onCapture={setIdPhoto}
                    requireFaceValidation={false}
                  />
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ padding: '14px 24px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
                style={{
                  background: '#059669',
                  borderColor: '#059669',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                {submitting ? (
                  <>
                    <Loader2 size={14} className="spinner" /> Completing Check-In…
                  </>
                ) : (
                  <>
                    <CheckCircle size={14} /> Complete Check-In &amp; Print Badge
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

// ── Main CheckIn Page ─────────────────────────────────────────
export default function CheckIn({ onCheckin }) {
  const navigate = useNavigate()
  const toast = useToast()

  const [checkInSuccessData, setCheckInSuccessData] = useState(null)
  const [showWalkInModal, setShowWalkInModal] = useState(false)
  const [selectedAppointment, setSelectedAppointment] = useState(null)
  const [expectedAppointments, setExpectedAppointments] = useState([])
  const [visitorPhotoMap, setVisitorPhotoMap] = useState({})
  const [loadingAppointments, setLoadingAppointments] = useState(false)
  const [stats, setStats] = useState({ expectedCount: 0, todayCount: 0, activeCount: 0 })

  // ── Gate Pass / Token Search State ──
  const [tokenInput, setTokenInput] = useState('')
  const [searchingPass, setSearchingPass] = useState(false)
  const [passSearchResult, setPassSearchResult] = useState(null)

  const fetchExpected = useCallback(async () => {
    setLoadingAppointments(true)
    try {
      const appRes = await appointmentsApi.getAll()
      const rawList = appRes.data?.appointments || appRes.data || []
      const list = Array.isArray(rawList) ? rawList : []
      const pending = list.filter(a => {
        const st = (a.status || 'pending').toLowerCase()
        return st !== 'done' && st !== 'cancelled' && st !== 'rejected'
      })
      setExpectedAppointments(pending)

      try {
        const [todayRes, recentRes] = await Promise.allSettled([
          visitorsApi.today ? visitorsApi.today() : visitorsApi.getAll(),
          visitorsApi.getAll({ page: 1, pageSize: 200 })
        ])
        const visitorsList = todayRes.status === 'fulfilled'
          ? (Array.isArray(todayRes.value.data) ? todayRes.value.data : (todayRes.value.data?.visitors || []))
          : []
        const recentList = recentRes.status === 'fulfilled'
          ? (Array.isArray(recentRes.value.data) ? recentRes.value.data : (recentRes.value.data?.visitors || []))
          : []
        setVisitorPhotoMap(buildPhotoMapByMobile(visitorsList, recentList, list))
        const active = visitorsList.filter(v => v.status === 'in')
        setStats({
          expectedCount: pending.length,
          todayCount: visitorsList.length,
          activeCount: active.length
        })
      } catch (e) {
        setVisitorPhotoMap(buildPhotoMapByMobile(list))
        setStats(prev => ({ ...prev, expectedCount: pending.length }))
      }
    } catch (err) {
      console.error('Failed to load appointments:', err)
      toast.error('Failed to refresh expected visitors list.')
    } finally {
      setLoadingAppointments(false)
    }
  }, [])

  useEffect(() => {
    fetchExpected()
  }, [fetchExpected])

  // ── Token / Gate Pass Search Handler ──
  const handleTokenSearchSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    const query = (tokenInput || '').trim()
    if (!query) {
      toast('Please enter a Gate Pass Token #, ID, or Mobile number', 'warning')
      return
    }

    setSearchingPass(true)
    setPassSearchResult(null)

    try {
      let searchId = null
      let searchMobile = null

      // Check if QR JSON
      if (query.startsWith('{') && query.endsWith('}')) {
        try {
          const parsed = JSON.parse(query)
          if (parsed.id) searchId = Number(parsed.id)
          if (parsed.passId) {
            const m = String(parsed.passId).match(/\d+/)
            if (m) searchId = Number(m[0])
          }
          if (parsed.mobile) searchMobile = String(parsed.mobile).replace(/\D/g, '')
        } catch {}
      }

      // Check for VMS-PASS-00017 or PASS-17
      const passMatch = query.match(/PASS[^\d]*(\d+)/i)
      if (passMatch) {
        searchId = Number(passMatch[1])
      }

      // Check URL parameters
      if (!searchId) {
        const urlMatch = query.match(/[?&]id=(\d+)/i) || (query.includes('/') && query.match(/\/(\d+)\/?$/))
        if (urlMatch) searchId = Number(urlMatch[1])
      }

      // Check digits
      const digitsOnly = query.replace(/\D/g, '')
      if (!searchId && digitsOnly.length > 0 && digitsOnly.length <= 6) {
        searchId = Number(digitsOnly)
      } else if (!searchMobile && digitsOnly.length === 10) {
        searchMobile = digitsOnly
      }

      let foundAppt = null

      // 1. Try getById
      if (searchId) {
        try {
          const res = await appointmentsApi.getById(searchId)
          foundAppt = res.data?.appointment || res.data
        } catch {}
      }

      // 2. Try getByMobile
      if (!foundAppt && (searchMobile || digitsOnly.length === 10)) {
        const mob = searchMobile || digitsOnly
        try {
          const res = await appointmentsApi.getByMobile(mob)
          const list = res.data?.appointments || res.data || []
          if (Array.isArray(list) && list.length > 0) {
            foundAppt = list.find(a => (a.status || '').toLowerCase() === 'approved') || list[0]
          }
        } catch {}
      }

      // 3. Fallback: Search all appointments
      if (!foundAppt) {
        const allRes = await appointmentsApi.getAll()
        const allList = allRes.data?.appointments || allRes.data || []
        foundAppt = allList.find(a => 
          (searchId && Number(a.id) === searchId) ||
          (digitsOnly.length >= 4 && a.visitorMobile && a.visitorMobile.replace(/\D/g, '').includes(digitsOnly)) ||
          (a.visitorName && a.visitorName.toLowerCase().includes(query.toLowerCase()))
        )
      }

      if (!foundAppt) {
        setPassSearchResult({
          status: 'not_found',
          message: `No gate pass found matching "${query}". Please verify the token number or mobile.`
        })
        toast('Gate Pass not found', 'error')
        return
      }

      const st = (foundAppt.status || 'pending').toLowerCase()

      if (st === 'approved') {
        if (isAppointmentVisitExpired(foundAppt)) {
          setPassSearchResult({
            status: 'rejected',
            appointment: foundAppt,
            message: 'Visit Time Expire — Scheduled visit time has passed. Check-in is not allowed.'
          })
          toast('Visit Time Expire', 'error')
          return
        }
        setPassSearchResult({
          status: 'approved',
          appointment: foundAppt,
          message: `Gate Pass Verified! Meeting with ${foundAppt.employeeName || 'Host'}`
        })
        toast(`Gate Pass Verified! Host: ${foundAppt.employeeName || 'Staff'}`, 'success')
        setSelectedAppointment(foundAppt)
      } else if (st === 'pending') {
        setPassSearchResult({
          status: 'pending',
          appointment: foundAppt,
          message: `Host Approval Pending: Host (${foundAppt.employeeName || 'Assigned Host'}) has not approved this visit yet. Gate Pass cannot be checked in without host approval.`
        })
        toast('Host approval pending — cannot issue pass yet', 'warning')
      } else if (st === 'done' || st === 'arrived') {
        setPassSearchResult({
          status: 'done',
          appointment: foundAppt,
          message: `Visitor has already checked in with this pass.`
        })
        toast('This pass has already been used for check-in', 'info')
      } else if (st === 'rejected' || st === 'cancelled') {
        setPassSearchResult({
          status: 'rejected',
          appointment: foundAppt,
          message: `Visit request was ${st.toUpperCase()} by host (${foundAppt.employeeName || 'Staff'}). Gate pass is not valid.`
        })
        toast(`Visit was ${st}`, 'error')
      } else {
        setSelectedAppointment(foundAppt)
      }
    } catch (err) {
      console.error('Error finding gate pass:', err)
      toast('Failed to verify token. Please try again.', 'error')
    } finally {
      setSearchingPass(false)
    }
  }

  const handleCardClick = (apt) => {
    const st = (apt.status || 'pending').toLowerCase()
    if (st === 'approved') {
      if (isAppointmentVisitExpired(apt)) {
        toast('Visit Time Expire', 'error')
        return
      }
      setSelectedAppointment(apt)
    } else {
      toast(`⚠️ Host (${apt.employeeName || 'Staff'}) has not approved this visit yet (Status: ${st.toUpperCase()}). Gate Pass requires host approval.`, 'warning')
    }
  }

  const fmtAppTime = (iso) => {
    if (!iso) return '—'
    const d = new Date(iso)
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
  }

  return (
    <div className="erp-page-container" style={{ maxWidth: 1120, margin: '0 auto', padding: '16px 20px' }}>
      
      {/* ── HEADER WITH TOP RIGHT WALK-IN BUTTON ── */}
      <div className="erp-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="erp-title" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
            Visitor Check-In
          </h1>
          <p className="erp-subtitle" style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Check in pre-approved gate passes or request host approval for walk-in arrivals
          </p>
        </div>

        {/* Top Right Walk-In Button */}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowWalkInModal(true)}
          style={{
            background: '#059669',
            borderColor: '#059669',
            color: '#ffffff',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            height: 38,
            padding: '0 16px',
            fontWeight: 700,
            fontSize: '0.85rem',
            borderRadius: 6,
            boxShadow: '0 2px 6px rgba(5,150,105,0.25)',
            cursor: 'pointer'
          }}
        >
          <UserPlus size={16} /> Register Walk-In Visitor
        </button>
      </div>

      {/* ── GATE PASS / TOKEN VERIFICATION CARD ── */}
      <div style={{
        marginBottom: 20,
        background: 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 100%)',
        border: '2px solid #86efac',
        borderRadius: 10,
        padding: '16px 20px',
        boxShadow: '0 2px 8px rgba(16, 185, 129, 0.08)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: '#10b981', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Ticket size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#065f46' }}>
                Find Visitor by Gate Pass Token
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#166534' }}>
                When visitor shows Gate Pass at reception, enter Token # (e.g. <strong>VMS-PASS-00017</strong>), ID, or Mobile number:
              </p>
            </div>
          </div>
          <span style={{ background: '#dcfce7', border: '1px solid #bbf7d0', color: '#15803d', fontSize: '0.72rem', fontWeight: 700, padding: '3px 10px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <CheckCircle size={12} /> Host Locked from Token
          </span>
        </div>

        <form onSubmit={handleTokenSearchSubmit} style={{ display: 'flex', gap: 10, alignItems: 'stretch', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260, position: 'relative' }}>
            <input
              type="text"
              className="form-input"
              style={{
                height: 42,
                fontSize: '0.92rem',
                paddingLeft: 38,
                background: '#ffffff',
                border: '1.5px solid #10b981',
                borderRadius: 8
              }}
              placeholder="Enter Gate Pass Token (e.g. VMS-PASS-00017, 17, or 9876543210)..."
              value={tokenInput}
              onChange={e => setTokenInput(e.target.value)}
            />
            <Search size={16} color="#059669" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
            {tokenInput && (
              <button
                type="button"
                onClick={() => { setTokenInput(''); setPassSearchResult(null) }}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={searchingPass || !tokenInput.trim()}
            className="btn btn-primary"
            style={{
              background: '#059669',
              borderColor: '#059669',
              color: '#ffffff',
              height: 42,
              padding: '0 20px',
              fontWeight: 700,
              fontSize: '0.88rem',
              borderRadius: 8,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              cursor: (searchingPass || !tokenInput.trim()) ? 'not-allowed' : 'pointer'
            }}
          >
            {searchingPass ? (
              <>
                <Loader2 size={15} className="spinner" /> Verifying…
              </>
            ) : (
              <>
                <Search size={15} /> Find &amp; Verify Gate Pass
              </>
            )}
          </button>
        </form>

        {/* Search Result Feedback Banner */}
        {passSearchResult && (
          <div style={{
            marginTop: 12,
            padding: '10px 14px',
            borderRadius: 8,
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            background: passSearchResult.status === 'approved' ? '#f0fdf4' :
                        passSearchResult.status === 'pending' ? '#fffbeb' :
                        passSearchResult.status === 'done' ? '#eff6ff' : '#fef2f2',
            border: passSearchResult.status === 'approved' ? '1px solid #86efac' :
                    passSearchResult.status === 'pending' ? '1px solid #fde68a' :
                    passSearchResult.status === 'done' ? '1px solid #bfdbfe' : '1px solid #fecaca',
            color: passSearchResult.status === 'approved' ? '#166534' :
                   passSearchResult.status === 'pending' ? '#92400e' :
                   passSearchResult.status === 'done' ? '#1e40af' : '#991b1b'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {passSearchResult.status === 'approved' && <CheckCircle size={16} color="#16a34a" />}
              {passSearchResult.status === 'pending' && <AlertCircle size={16} color="#d97706" />}
              {passSearchResult.status === 'done' && <Clock size={16} color="#2563eb" />}
              {passSearchResult.status === 'not_found' && <X size={16} color="#dc2626" />}
              {passSearchResult.status === 'rejected' && <X size={16} color="#dc2626" />}
              <span>{passSearchResult.message}</span>
            </div>

            {passSearchResult.status === 'approved' && passSearchResult.appointment && (
              <button
                type="button"
                onClick={() => setSelectedAppointment(passSearchResult.appointment)}
                style={{
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 6,
                  padding: '4px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5
                }}
              >
                Proceed to Check-In →
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── KPI METRICS CARDS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 8, background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CalendarClock size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Scheduled Appointments
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>
              {expectedAppointments.length}
            </div>
          </div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 8, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CheckCircle size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Total Check-Ins Today
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>
              {stats.todayCount}
            </div>
          </div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: 8, background: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Users size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Currently Inside Premises
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>
              {stats.activeCount}
            </div>
          </div>
        </div>
      </div>

      {/* ── EXPECTED VISITORS / PRE-BOOKED APPOINTMENTS SECTION ── */}
      <div className="card" style={{ marginBottom: 20, background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div className="card-header" style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 6, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CalendarClock size={17} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Today's Pre-Booked Appointments (Expected Visitors)
              </h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                Visitors with booked meetings. Click on any approved visitor to open express check-in popup.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="badge" style={{ background: '#ecfdf5', color: '#059669', fontWeight: 700, border: '1px solid #a7f3d0' }}>
              {expectedAppointments.length} Scheduled
            </span>
            <button
              type="button"
              onClick={fetchExpected}
              title="Refresh Appointments"
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 4, display: 'flex' }}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        <div style={{ padding: '14px 18px' }}>
          {loadingAppointments ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Loader2 size={16} className="spinner" /> Loading expected appointments…
            </div>
          ) : expectedAppointments.length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
              <CalendarClock size={32} style={{ color: '#cbd5e1', margin: '0 auto 8px' }} />
              <p style={{ margin: 0, fontWeight: 600, color: '#475569' }}>No pending appointments found.</p>
              <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>For walk-in visitors arriving without prior booking, click "Register Walk-In Visitor" at top right.</p>
            </div>
          ) : (
            <div className="erp-table-wrap" style={{ overflowX: 'auto' }}>
              <table className="erp-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ width: 50 }}>Photo</th>
                    <th>Name / Company</th>
                    <th>Category / Mobile / Purpose</th>
                    <th>Host / Location</th>
                    <th>Scheduled At</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {expectedAppointments.map(apt => {
                    const isApproved = (apt.status || '').toLowerCase() === 'approved'
                    const isExpired = isApproved && isAppointmentVisitExpired(apt)
                    return (
                      <tr
                        key={apt.id}
                        onClick={() => handleCardClick(apt)}
                        style={{
                          cursor: 'pointer',
                          background: isExpired ? '#fef2f2' : isApproved ? '#f0fdf4' : '#ffffff'
                        }}
                      >
                        <td style={{ width: 50 }}>
                          <VisitorAvatar
                            src={apt.photoBase64 || apt.photoUrl}
                            mobile={apt.visitorMobile}
                            photoMap={visitorPhotoMap}
                            name={apt.visitorName}
                            size={34}
                          />
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#0f172a' }}>
                            {apt.visitorName}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            {apt.visitorCompany || 'Individual'}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start' }}>
                            <VisitorCategoryBadge category={apt.visitorCategory} size="xs" />
                            <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#1e293b', fontVariantNumeric: 'tabular-nums' }}>
                              {apt.visitorMobile || '—'}
                            </span>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {apt.purpose || 'Meeting'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a' }}>
                            {apt.employeeName || 'Staff Member'}
                          </div>
                          <div style={{ fontSize: '0.71rem', color: '#3730a3', fontWeight: 600, marginTop: 1 }}>
                            {apt.branchName || 'HO Common'}
                          </div>
                        </td>
                        <td style={{ fontSize: '0.78rem', color: '#475569' }}>
                          <div>{fmtAppTime(apt.scheduledAt)}</div>
                          <div style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: '#059669', fontWeight: 700, marginTop: 1 }}>
                            #VMS-PASS-{String(apt.id).padStart(5, '0')}
                          </div>
                        </td>
                        <td>
                          <span style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            background: isApproved ? '#dcfce7' : '#fef3c7',
                            color: isApproved ? '#15803d' : '#b45309',
                            padding: '3px 8px',
                            borderRadius: 999,
                            border: isApproved ? '1px solid #bbf7d0' : '1px solid #fde68a',
                            whiteSpace: 'nowrap'
                          }}>
                            {isApproved ? '✅ Approved' : '⏳ Pending'}
                          </span>
                        </td>
                        <td>
                          {isApproved ? (
                            isExpired ? (
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={e => { e.stopPropagation(); toast('Visit Time Expire', 'error') }}
                                style={{
                                  background: '#fee2e2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  borderRadius: 6,
                                  padding: '6px 10px',
                                  fontSize: '0.74rem',
                                  fontWeight: 800,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                <Clock size={12} /> Visit Time Expire
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={e => { e.stopPropagation(); setSelectedAppointment(apt) }}
                                style={{
                                  background: '#059669',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: 6,
                                  padding: '6px 12px',
                                  fontSize: '0.76rem',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                <CheckCircle size={13} /> Check In
                              </button>
                            )
                          ) : (
                            <span style={{ fontSize: '0.74rem', color: '#b45309', fontWeight: 600, whiteSpace: 'nowrap' }}>
                              Awaiting Host
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ── Express Check-In Modal for Appointment ── */}
      {selectedAppointment && (
        <AppointmentCheckInModal
          appointment={selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          onSuccess={(visitorData) => {
            setSelectedAppointment(null)
            fetchExpected()
            if (onCheckin) onCheckin()
            setCheckInSuccessData(visitorData)
          }}
        />
      )}


      {/* ── External Visitor Form Fillup Modal (Opened from Register Walk-In Visitor button) ── */}
      <NewAppointmentModal
        isOpen={showWalkInModal}
        onClose={() => setShowWalkInModal(false)}
        scheduleOnly={true}
        lockedCategory="External"
        title="External Visitor — Form Fillup"
        onSuccess={(createdAppt) => {
          setShowWalkInModal(false)
          fetchExpected()
        }}
      />

      {/* ── Check-In Success Modal (Live Photo & Exact Check-In Time) ── */}
      {checkInSuccessData && (
        <CheckInSuccessModal
          visitor={checkInSuccessData}
          onClose={() => {
            setCheckInSuccessData(null)
            setPassQuery('')
            setPassSearchResult(null)
          }}
        />
      )}
    </div>
  )
}
