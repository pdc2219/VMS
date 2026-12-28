import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams, useParams } from 'react-router-dom'
import {
  Phone, User, Building2, Calendar, Clock, CheckCircle2,
  Sparkles, ArrowRight, ArrowLeft, RefreshCw, QrCode, Mail,
  AlertCircle, ShieldCheck, Camera, Check, X,
  Clock4, CalendarClock, Printer, Share2, Power, Plus, MapPin
} from 'lucide-react'
import QRCode from 'qrcode'
import { visitorsApi, employeesApi, appointmentsApi, settingsApi, authApi, invitesApi, branchesApi } from '../api/client'
import { useToast } from '../components/Toast'
import VisitorCategoryBadge from '../components/VisitorCategoryBadge'
import { useBranding } from '../utils/branding'
import { appAssetUrl, getAppPathname } from '../utils/appPath'
import { validateHumanPhoto } from '../utils/humanPhotoValidator'
import { createBlinkLivenessSession } from '../utils/blinkLivenessDetector'

const PURPOSES = [
  'Business Meeting',
  'Interview',
  'Delivery',
  'Maintenance',
  'Personal Visit',
  'Audit / Official',
  'Other'
]

export default function SelfCheckIn({ mode = 'external' }) {
  const toast = useToast()
  const [searchParams] = useSearchParams()
  const { code } = useParams()

  // Persistent Visitor Session from localStorage (only if OTP-verified and not opening a fresh invite link)
  const [visitorSession, setVisitorSession] = useState(() => {
    try {
      const p = getAppPathname()
      const hasInvite = !!code || !!new URLSearchParams(window.location.search).get('invite') ||
        p === '/visitor-access' || p === '/internal-visitor'
      if (hasInvite) return null
      const verified = localStorage.getItem('vms_visitor_otp_verified') === 'true'
      const savedMobile = localStorage.getItem('vms_visitor_session_mobile')
      const savedProfile = localStorage.getItem('vms_visitor_session_profile')
      if (savedMobile && verified) {
        return savedProfile ? JSON.parse(savedProfile) : { mobile: savedMobile }
      }
    } catch {}
    return null
  })

  // steps: 'invite_checking' | 'mobile' (1) | 'invite_invalid' | 'visits' | 'form' (2) | 'pass' | 'pending'
  const [step, setStep] = useState(() => {
    try {
      const p = getAppPathname()
      const hasInvite = !!code || !!new URLSearchParams(window.location.search).get('invite') ||
        p === '/visitor-access' || p === '/internal-visitor'
      if (hasInvite) return 'invite_checking'
      const verified = localStorage.getItem('vms_visitor_otp_verified') === 'true'
      const savedMobile = localStorage.getItem('vms_visitor_session_mobile')
      return (savedMobile && verified) ? 'visits' : 'mobile'
    } catch {
      return 'mobile'
    }
  })

  const [mobile, setMobile] = useState(() => {
    try {
      const p = getAppPathname()
      const hasInvite = !!code || !!new URLSearchParams(window.location.search).get('invite') ||
        p === '/visitor-access' || p === '/internal-visitor'
      if (hasInvite) return ''
      const verified = localStorage.getItem('vms_visitor_otp_verified') === 'true'
      return verified ? (localStorage.getItem('vms_visitor_session_mobile') || '') : ''
    } catch {
      return ''
    }
  })

  // Compulsory 3-Minute Email OTP State
  const [loginEmail, setLoginEmail] = useState(() => {
    try {
      const raw = localStorage.getItem('vms_visitor_session_profile')
      return raw ? (JSON.parse(raw).email || '') : ''
    } catch {
      return ''
    }
  })
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [otpLoading, setOtpLoading] = useState(false)
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0)
  const [otpTotalSeconds, setOtpTotalSeconds] = useState(180)
  const [configuredOtpMins, setConfiguredOtpMins] = useState(3)

  // Host Share Invite Link State (30-Min Expiry)
  const [inviteToken, setInviteToken] = useState(null)
  const [inviteData, setInviteData] = useState(null)
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteError, setInviteError] = useState(null)
  const [inviteSecondsLeft, setInviteSecondsLeft] = useState(0)

  const [searching, setSearching] = useState(false)
  const [isReturning, setIsReturning] = useState(false)
  const { companyName, companyLogo } = useBranding()

  // Staff & Employees list + Branches list
  const [branches, setBranches] = useState([])
  const [employees, setEmployees] = useState([])
  const [loadingEmployees, setLoadingEmployees] = useState(false)
  const [employeeError, setEmployeeError] = useState('')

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

  // User's existing visits / appointments for their mobile
  const [userVisits, setUserVisits] = useState([])
  const [selectedVisit, setSelectedVisit] = useState(null)
  const [refreshingStatus, setRefreshingStatus] = useState(false)

  // Visitor Form State
  const todayIsoLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const defaultFutureTime = new Date(Date.now() + 30 * 60 * 1000).toTimeString().slice(0, 5)
  const [accompanying, setAccompanying] = useState([])
  const [form, setForm] = useState(() => {
    try {
      const raw = localStorage.getItem('vms_visitor_session_profile')
      if (raw) {
        const p = JSON.parse(raw)
        return {
          visitorName: p.name || '',
          visitorEmail: p.email || '',
          company: p.company || '',
          branchId: '',
          employeeId: '',
          purpose: 'Business Meeting',
          customPurpose: '',
          expectedDurationMinutes: 60,
          customDurationMinutes: '90',
          totalVisitors: 1,
          visitType: mode === 'internal' ? 'later' : 'now',
          scheduledDate: todayIsoLocal,
          scheduledTime: defaultFutureTime,
          tripFromDate: todayIsoLocal,
          tripToDate: todayIsoLocal,
          tripTiming: '09:30 AM - 06:00 PM',
          notes: ''
        }
      }
    } catch {}
    return {
      visitorName: '',
      visitorEmail: '',
      company: '',
      employeeId: '',
      purpose: 'Business Meeting',
      customPurpose: '',
      expectedDurationMinutes: 60,
      customDurationMinutes: '90',
      totalVisitors: 1,
      visitType: mode === 'internal' ? 'later' : 'now',
      scheduledDate: todayIsoLocal,
      scheduledTime: defaultFutureTime,
      tripFromDate: todayIsoLocal,
      tripToDate: todayIsoLocal,
      tripTiming: '09:30 AM - 06:00 PM',
      notes: ''
    }
  })

  const handleTotalVisitorsChange = (val) => {
    const count = Math.max(1, parseInt(val, 10) || 1)
    setForm(p => ({ ...p, totalVisitors: count }))
    const extraCount = Math.max(0, count - 1)
    setAccompanying(prev => {
      const next = [...prev]
      if (next.length < extraCount) {
        while (next.length < extraCount) next.push({ name: '' })
      } else {
        next.splice(extraCount)
      }
      return next
    })
  }

  // Photo capture state
  const [photo, setPhoto] = useState(() => {
    const savedMob = localStorage.getItem('vms_visitor_session_mobile')
    if (savedMob) {
      return localStorage.getItem(`vms_visitor_photo_${savedMob}`) || null
    }
    return null
  })

  const [cameraActive, setCameraActive] = useState(false)
  const [blinkStatus, setBlinkStatus] = useState({ status: 'idle', blinkCount: 0, requiredBlinks: 2, verified: false, message: '' })
  const blinkSessionRef = useRef(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const mobileCameraInputRef = useRef(null)

  const [submitting, setSubmitting] = useState(false)
  const [passQr, setPassQr] = useState('')

  // Helper to extract email from appointment notes
  const extractEmailFromNotes = (notes) => {
    if (!notes) return ''
    const match = notes.match(/\[Email:\s*([^\]]+)\]/i)
    return match ? match[1].trim() : ''
  }

  // Load organization branding & all active employees across all branches (ordered by branch)
  const loadEmployees = () => {
    setLoadingEmployees(true)
    setEmployeeError('')
    employeesApi.getAll()
      .then(r => {
        const list = r.data?.employees || r.data || []
        setEmployees(list.filter(e => e.isActive !== false))
      })
      .catch(err => {
        console.error("Failed to load employees:", err)
        setEmployeeError(err.message || 'Network / SSL error')
      })
      .finally(() => setLoadingEmployees(false))
  }

  const formatCountdown = (sec) => {
    const s = Math.max(0, Number(sec) || 0)
    const m = Math.floor(s / 60)
    const rem = s % 60
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
  }

  // OTP 3-minute countdown timer
  useEffect(() => {
    if (!otpSent || otpSecondsLeft <= 0) return
    const t = setInterval(() => {
      setOtpSecondsLeft(prev => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(t)
  }, [otpSent, otpSecondsLeft])

  // Invite link 30-minute countdown timer
  useEffect(() => {
    if (!inviteData || inviteSecondsLeft <= 0) return
    const t = setInterval(() => {
      setInviteSecondsLeft(prev => {
        if (prev <= 1) {
          const wasKiosk = !!inviteData?.isKioskScan
          try { sessionStorage.removeItem('vms_active_invite_code') } catch {}
          setInviteData(null)
          setInviteError({
            reason: 'expired',
            isKioskScan: wasKiosk,
            message: wasKiosk
              ? 'This QR check-in session has expired. Please scan the Reception Standee QR code again to start a new session.'
              : 'This 3-minute invitation link has expired. Please ask your host to send a fresh invite link.'
          })
          setStep('invite_invalid')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [inviteData, inviteSecondsLeft])

  const loadInviteToken = async (token) => {
    setInviteLoading(true)
    setInviteError(null)
    try {
      const res = await invitesApi.getByToken(token)
      const data = res.data
      const isInternal = String(data?.visitorCategory || '').toLowerCase() === 'internal' || mode === 'internal'

      // Hide/mask encrypted code from address bar while keeping sessionStorage backup for refresh
      try {
        sessionStorage.setItem('vms_active_invite_code', token)
        window.history.replaceState({}, '', isInternal ? '/internal-visitor' : '/visitor-access')
      } catch {}

      if (!data?.valid) {
        try { sessionStorage.removeItem('vms_active_invite_code') } catch {}
        const wasKiosk = !!data?.isKioskScan
        setInviteError({
          reason: data?.reason || 'expired',
          isKioskScan: wasKiosk,
          message: wasKiosk
            ? 'Either this link is expired or already used. Please scan the Reception Standee QR code again.'
            : 'Either this link is expired or already used. Please ask your host to send a fresh invite link.'
        })
        setStep('invite_invalid')
        return
      }

      if (data?.isKioskScan) {
        loadEmployees()
      }

      setInviteToken(data.token || token)
      setInviteData(data)
      setInviteSecondsLeft(data.remainingSeconds || 180)
      setLoginEmail(data.visitorEmail || '')
      setMobile(data.visitorMobile || '')
      setOtpSent(false)
      setOtp('')
      setVisitorSession(null)
      setForm(p => ({
        ...p,
        visitorName: data.visitorName || '',
        visitorEmail: data.visitorEmail || '',
        branchId: data.branchId ? String(data.branchId) : p.branchId,
        employeeId: data.employeeId ? String(data.employeeId) : '',
        visitType: isInternal ? 'later' : (data.isKioskScan ? 'now' : 'later')
      }))
      setStep('mobile')
    } catch (err) {
      try { sessionStorage.removeItem('vms_active_invite_code') } catch {}
      const errData = err.response?.data
      setInviteError({
        reason: errData?.reason || 'invalid',
        message: 'Either this link is expired or already used. Please contact your host for a fresh invitation link.'
      })
      setStep('invite_invalid')
    } finally {
      setInviteLoading(false)
    }
  }

  const loadEncryptedPass = async (passCode) => {
    try {
      try {
        sessionStorage.setItem('vms_active_pass_code', passCode)
        window.history.replaceState({}, '', '/visitor-pass')
      } catch {}

      const res = await appointmentsApi.resolvePass(passCode)
      const data = res.data
      const list = data?.visits || (data?.appointment ? [data.appointment] : [])
      const cleanMob = String(data?.mobile || '').replace(/\D/g, '').slice(-10)
      if (data?.mobile) setMobile(data.mobile)

      if (cleanMob) {
        try {
          const vRes = await visitorsApi.search(cleanMob)
          const vList = Array.isArray(vRes.data) ? vRes.data : (vRes.data?.visitors || [])
          if (vList.length > 0) {
            list.forEach(v => {
              const st = (v.status || '').toLowerCase()
              if (st === 'done' || st === 'arrived' || st === 'completed' || st === 'out') {
                const matched = vList.find(b =>
                  String(b.mobile || '').replace(/\D/g, '').slice(-10) === cleanMob &&
                  (!v.scheduledAt || !b.checkIn || Math.abs(new Date(b.checkIn) - new Date(v.scheduledAt)) < 86400000)
                ) || vList.find(b => String(b.mobile || '').replace(/\D/g, '').slice(-10) === cleanMob)
                if (matched) {
                  v.badgeId = matched.badgeId || matched.badge_id
                  v.visitorStatus = matched.status
                  v.checkInTime = matched.checkIn
                  v.checkOutTime = matched.checkOut
                  v.durationText = matched.durationText
                  if (matched.photoBase64) v.photoUrl = matched.photoBase64
                }
              }
            })
          }
        } catch {}
      }

      setUserVisits(list)
      const found = list.find(v => String(v.id) === String(data?.appointmentId)) || data?.appointment || list[0]
      if (found) {
        handleSelectVisit(found)
      }
    } catch {
      try { sessionStorage.removeItem('vms_active_pass_code') } catch {}
      toast('Invalid or expired pass link.', 'error')
      setInviteError({
        reason: 'invalid',
        message: 'This gate pass link is invalid or has expired. Please open the latest link from your confirmation email.'
      })
      setStep('invite_invalid')
    }
  }

  // Session restoration on mount or reload
  useEffect(() => {
    const appPath = getAppPathname()
    // 1. Check Encrypted Gate Pass route: /pass/:code or masked /visitor-pass
    const isPassPath = mode === 'pass' || appPath.startsWith('/pass/') || appPath === '/visitor-pass'
    if (isPassPath) {
      let activePassCode = code
      if (!activePassCode) {
        try { activePassCode = sessionStorage.getItem('vms_active_pass_code') } catch {}
      }
      if (activePassCode) {
        loadEncryptedPass(activePassCode)
        loadEmployees()
        return
      }
      setInviteError({
        reason: 'invalid',
        message: 'Either this gate pass link is expired or invalid. Please open the link from your approval email.'
      })
      setStep('invite_invalid')
      return
    }

    // 2. Check Encrypted Invite / Dedicated Internal / Standee Scan route: /v/:code, /iv/:code, ?invite=
    // Validate invite token FIRST without blocking on employees list
    let activeInvite = code || searchParams.get('invite')
    const isInvitePath = appPath === '/visitor-access' || appPath === '/internal-visitor' ||
      appPath.startsWith('/v/') || appPath.startsWith('/iv/')
    if (!activeInvite && isInvitePath) {
      try { activeInvite = sessionStorage.getItem('vms_active_invite_code') } catch {}
    }
    if (activeInvite) {
      loadInviteToken(activeInvite)
      return
    }
    if (isInvitePath) {
      setInviteError({
        reason: 'expired',
        message: 'Either this link is expired or already used. Please ask your host for a new link or scan the Reception QR again.'
      })
      setStep('invite_invalid')
      return
    }

    loadEmployees()

    // 3. Check for active OTP-verified persistent visitor session in localStorage
    const isOtpVerified = localStorage.getItem('vms_visitor_otp_verified') === 'true'
    const savedMobile = localStorage.getItem('vms_visitor_session_mobile')
    if (savedMobile && isOtpVerified) {
      const cleanMobile = savedMobile.trim()
      setMobile(cleanMobile)

      let parsedProfile = null
      try {
        const raw = localStorage.getItem('vms_visitor_session_profile')
        if (raw) parsedProfile = JSON.parse(raw)
      } catch {}

      const savedPhoto = localStorage.getItem(`vms_visitor_photo_${cleanMobile}`) || parsedProfile?.photo || ''
      if (savedPhoto && !photo) setPhoto(savedPhoto)

      if (parsedProfile) {
        setVisitorSession(parsedProfile)
        if (parsedProfile.email) setLoginEmail(parsedProfile.email)
        setForm(p => ({
          ...p,
          visitorName: parsedProfile.name || p.visitorName,
          visitorEmail: parsedProfile.email || p.visitorEmail,
          company: parsedProfile.company || p.company
        }))
      }

      restoreSession(cleanMobile, parsedProfile, savedPhoto)
    } else if (savedMobile && !isOtpVerified) {
      // Require compulsory OTP verification for older unverified sessions
      localStorage.removeItem('vms_visitor_session_mobile')
      localStorage.removeItem('vms_visitor_session_profile')
      setVisitorSession(null)
      setStep('mobile')
    }
  }, [])

  const restoreSession = async (cleanMobile, existingProfile, existingPhoto) => {
    try {
      const apptRes = await appointmentsApi.getByMobile(cleanMobile)
      const visits = apptRes.data || []

      // Also enrich with actual issued badge if already checked in or checked out
      try {
        const vRes = await visitorsApi.search(cleanMobile)
        const vList = vRes.data || []
        if (vList.length > 0) {
          visits.forEach(v => {
            const st = (v.status || '').toLowerCase()
            // ONLY check-in/out if the appointment was actually checked in by reception (done/arrived/completed/out)
            if (st === 'done' || st === 'arrived' || st === 'completed' || st === 'out') {
              const matched = vList.find(b => 
                b.mobile === cleanMobile &&
                (!v.scheduledAt || !b.checkIn || Math.abs(new Date(b.checkIn) - new Date(v.scheduledAt)) < 86400000)
              ) || vList.find(b => b.mobile === cleanMobile)
              if (matched) {
                v.badgeId = matched.badgeId || matched.badge_id
                v.visitorStatus = matched.status // 'in' or 'out'
                v.checkInTime = matched.checkIn
                v.checkOutTime = matched.checkOut
                v.durationText = matched.durationText
                if (matched.photoBase64) v.photoUrl = matched.photoBase64
              }
            } else {
              // FOR PENDING, APPROVED, OR REJECTED APPOINTMENTS:
              // They have NOT checked in or out! Never assign old visitor checkout status!
              v.visitorStatus = null
              v.checkInTime = null
              v.checkOutTime = null
              v.durationText = null
            }
            if (v.photoBase64 && !v.photoUrl) v.photoUrl = v.photoBase64
            if (!v.photoUrl && cleanMobile) {
              const saved = localStorage.getItem(`vms_visitor_photo_${cleanMobile}`)
              if (saved) v.photoUrl = saved
            }
          })
          vList.forEach(vis => {
            const alreadyIn = visits.some(a => 
              (vis.badgeId && a.badgeId === vis.badgeId) || 
              (a.visitorStatus && Math.abs(new Date(vis.checkIn) - new Date(a.scheduledAt || a.createdAt)) < 86400000)
            )
            if (!alreadyIn) {
              visits.push({
                id: vis.id,
                visitorName: vis.name,
                visitorMobile: vis.mobile,
                visitorCompany: vis.company,
                employeeName: vis.employeeName,
                branchId: vis.branchId,
                branchName: vis.branchName,
                purpose: vis.purpose,
                scheduledAt: vis.checkIn || vis.createdAt,
                status: vis.status === 'out' ? 'out' : 'done',
                visitorStatus: vis.status,
                checkInTime: vis.checkIn,
                checkOutTime: vis.checkOut,
                durationText: vis.durationText,
                badgeId: vis.badgeId,
                photoUrl: vis.photoBase64,
                isWalkIn: true
              })
            }
          })
        }
      } catch {}

      // Sort visits descending by date (newest first)
      visits.sort((a, b) => new Date(b.scheduledAt || b.checkInTime || b.createdAt || 0) - new Date(a.scheduledAt || a.checkInTime || a.createdAt || 0))

      setUserVisits(visits)

      let name = existingProfile?.name || ''
      let company = existingProfile?.company || ''
      let email = existingProfile?.email || ''
      let photoVal = existingPhoto || existingProfile?.photo || ''

      // If missing info, enrich from visits or search
      if (!name || !email || !photoVal) {
        if (visits.length > 0) {
          name = name || visits[0].visitorName || ''
          company = company || visits[0].visitorCompany || ''
          email = email || extractEmailFromNotes(visits[0].notes) || ''
        }
        try {
          const vRes = await visitorsApi.search(cleanMobile)
          const list = vRes.data || []
          if (list.length > 0) {
            name = name || list[0].name || ''
            company = company || list[0].company || ''
            if (list[0].photoUrl && !photoVal) photoVal = list[0].photoUrl
          }
        } catch {}

        const enriched = {
          name,
          mobile: cleanMobile,
          email,
          company,
          photo: photoVal
        }
        setVisitorSession(enriched)
        try { localStorage.setItem('vms_visitor_session_profile', JSON.stringify(enriched)) } catch {}
        if (photoVal) setPhoto(photoVal)
        setForm(p => ({
          ...p,
          visitorName: name || p.visitorName,
          visitorEmail: email || p.visitorEmail,
          company: company || p.company
        }))
      }

      // Check if user was viewing a specific visit before refresh
      let activeVisitId = null
      let activeIsWalkIn = false
      try {
        activeVisitId = sessionStorage.getItem('vms_active_visit_id')
        activeIsWalkIn = sessionStorage.getItem('vms_active_visit_is_walkin') === 'true'
      } catch {}

      if (activeVisitId && visits.length > 0) {
        const found = visits.find(v => String(v.id) === String(activeVisitId) && !!v.isWalkIn === activeIsWalkIn)
        if (found) {
          handleSelectVisit(found)
          return
        }
      }

      if (visits.length > 0) {
        setStep('visits')
      } else {
        setStep('form')
      }
    } catch {
      setStep('form')
    }
  }

  const fetchVisitsAndOpen = async (mob, targetPassId) => {
    try {
      const res = await appointmentsApi.getByMobile(mob)
      const list = res.data || []
      setUserVisits(list)
      const found = list.find(v => v.id === targetPassId) || list[0]
      if (found) {
        handleSelectVisit(found)
      }
    } catch {}
  }

  // ── CAMERA / PHOTO CAPTURE FUNCTIONS ──
  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Live camera API not supported in this browser context')
      }
      setCameraActive(true)
      let stream = null
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
        })
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true })
      }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play().catch(() => {})
      }
    } catch {
      // Fallback ONLY to device front selfie camera if WebRTC webcam is unavailable (e.g. non-HTTPS HTTP)
      setCameraActive(false)
      toast('Live camera access needed — opening selfie camera…', 'info')
      mobileCameraInputRef.current?.click()
    }
  }

  // Ensure stream attaches when cameraActive changes
  useEffect(() => {
    if (cameraActive && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current
        videoRef.current.play().catch(() => {})
      }
    }
  }, [cameraActive])

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    setCameraActive(false)
    setBlinkStatus({ status: 'idle', blinkCount: 0, requiredBlinks: 2, verified: false, message: '' })
  }

  const captureWebcamPhoto = async (fromBlinkVerified = false) => {
    if (!videoRef.current || !canvasRef.current) return
    if (!fromBlinkVerified && !blinkSessionRef.current?.verifiedFlag) {
      toast('Please blink your eyes or gently move your face in front of the live camera to verify liveness.', 'warning')
      return
    }
    const video = videoRef.current
    const canvas = canvasRef.current
    const vw = video.videoWidth || video.clientWidth || 400
    const vh = video.videoHeight || video.clientHeight || 400
    if (vw <= 0 || vh <= 0) return

    canvas.width = 400
    canvas.height = 400
    const ctx = canvas.getContext('2d')
    const size = Math.min(vw, vh)
    const sx = Math.max(0, (vw - size) / 2)
    const sy = Math.max(0, (vh - size) / 2)
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 400, 400)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
    const check = await validateHumanPhoto(dataUrl)
    if (!check.valid) {
      toast(check.reason, 'error')
      if (blinkSessionRef.current) {
        blinkSessionRef.current.reset()
        blinkSessionRef.current.verifiedFlag = false
      }
      setBlinkStatus({ status: 'no_face', blinkCount: 0, requiredBlinks: 2, verified: false, message: check.reason })
      return
    }
    setPhoto(dataUrl)
    if (mobile.trim()) {
      try { localStorage.setItem(`vms_visitor_photo_${mobile.trim()}`, dataUrl) } catch {}
    }
    stopCamera()
    toast('Liveness verified & selfie captured!', 'success')
  }

  // Real-time eye-blink liveness detection loop while selfie camera is active
  useEffect(() => {
    if (!cameraActive) {
      setBlinkStatus({ status: 'idle', blinkCount: 0, requiredBlinks: 2, verified: false, message: '' })
      return
    }
    const session = createBlinkLivenessSession({ requiredBlinks: 2 })
    session.verifiedFlag = false
    blinkSessionRef.current = session
    let autoCaptured = false

    const interval = setInterval(() => {
      if (!videoRef.current || autoCaptured) return
      const res = session.processFrame(videoRef.current)
      setBlinkStatus(res)
      if (res.verified && !autoCaptured) {
        autoCaptured = true
        session.verifiedFlag = true
        captureWebcamPhoto(true)
      }
    }, 70)

    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive])

  const handleMobileSelfieFallback = (e) => {
    const inputEl = e.target
    const file = inputEl.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const img = new Image()
      img.onload = async () => {
        const canvas = document.createElement('canvas')
        const size = Math.min(img.width, img.height)
        canvas.width = 400
        canvas.height = 400
        const ctx = canvas.getContext('2d')
        const sx = (img.width - size) / 2
        const sy = (img.height - size) / 2
        ctx.drawImage(img, sx, sy, size, size, 0, 0, 400, 400)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
        const check = await validateHumanPhoto(dataUrl)
        if (!check.valid) {
          toast(check.reason, 'error')
          inputEl.value = ''
          return
        }
        setPhoto(dataUrl)
        if (mobile.trim()) {
          try { localStorage.setItem(`vms_visitor_photo_${mobile.trim()}`, dataUrl) } catch {}
        }
        toast('Live selfie verified & captured!', 'success')
      }
      img.src = event.target?.result
    }
    reader.readAsDataURL(file)
  }

  // ── STEP 1A: SEND COMPULSORY 3-MIN EMAIL OTP ──
  const handleSendVisitorOtp = async (e) => {
    e?.preventDefault()
    const cleanMobile = mobile.trim().replace(/\D/g, '')
    const cleanEmail = (inviteData?.visitorEmail || loginEmail).trim()

    if (!cleanMobile || !/^\d{10}$/.test(cleanMobile)) {
      toast('Please enter a valid 10-digit mobile number', 'warning')
      return
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast('Please enter a valid Email Address to receive your OTP', 'warning')
      return
    }

    setOtpLoading(true)
    try {
      const res = await authApi.sendOtp(cleanMobile, cleanEmail, true)
      const secs = res.data?.expiresInSeconds || 180
      const mins = Math.max(1, Math.round(secs / 60))
      setMobile(cleanMobile)
      setLoginEmail(cleanEmail)
      setOtp('')
      setOtpSent(true)
      setOtpTotalSeconds(secs)
      setOtpSecondsLeft(secs)
      setConfiguredOtpMins(mins)
      toast(`${mins}-minute verification OTP sent to ${cleanEmail}! Check your email inbox.`, 'success')
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to send OTP to your email. Please check the email address.', 'error')
    } finally {
      setOtpLoading(false)
    }
  }

  // ── STEP 1B: VERIFY OTP & COMPLETE VISITOR LOGIN ──
  const handleVerifyVisitorOtp = async (e) => {
    e?.preventDefault()
    const cleanMobile = mobile.trim().replace(/\D/g, '')
    const cleanEmail = (inviteData?.visitorEmail || loginEmail).trim()
    const cleanOtp = otp.trim()

    if (!cleanOtp || cleanOtp.length < 4) {
      toast('Please enter the 4-digit OTP sent to your email', 'warning')
      return
    }

    setOtpLoading(true)
    setSearching(true)
    try {
      await authApi.verifyOtp(cleanMobile, cleanOtp)
      localStorage.setItem('vms_visitor_otp_verified', 'true')
      toast('Email OTP verified successfully!', 'success')
      await completeLoginAfterOtp(cleanMobile, cleanEmail)
    } catch (err) {
      toast(err.response?.data?.message || 'Invalid or expired OTP. Please try again or resend OTP.', 'error')
    } finally {
      setOtpLoading(false)
      setSearching(false)
    }
  }

  // ── COMPLETE SESSION LOAD AFTER COMPULSORY OTP VERIFICATION ──
  const completeLoginAfterOtp = async (cleanMobile, cleanEmail) => {
    try {
      // 1. Establish persistent OTP-verified session in localStorage
      localStorage.setItem('vms_visitor_session_mobile', cleanMobile)
      localStorage.setItem('vms_visitor_otp_verified', 'true')
      try {
        sessionStorage.removeItem('vms_active_visit_id')
        sessionStorage.removeItem('vms_active_visit_is_walkin')
      } catch {}

      const savedPhoto = localStorage.getItem(`vms_visitor_photo_${cleanMobile}`) || ''
      if (savedPhoto) setPhoto(savedPhoto)

      // 2. Fetch existing visit requests for this mobile
      let visits = []
      try {
        const apptRes = await appointmentsApi.getByMobile(cleanMobile)
        visits = apptRes.data || []
      } catch (err) {
        console.warn('Failed to fetch visits by mobile:', err)
      }

      // Also enrich with actual issued badge if already checked in or checked out
      try {
        const vRes = await visitorsApi.search(cleanMobile)
        const prevVisitors = vRes.data || []
        if (prevVisitors.length > 0) {
          visits.forEach(v => {
            const st = (v.status || '').toLowerCase()
            // ONLY check-in/out if the appointment was actually checked in by reception (done/arrived/completed/out)
            if (st === 'done' || st === 'arrived' || st === 'completed' || st === 'out') {
              const matched = prevVisitors.find(b => 
                b.mobile === cleanMobile &&
                (!v.scheduledAt || !b.checkIn || Math.abs(new Date(b.checkIn) - new Date(v.scheduledAt)) < 86400000)
              ) || prevVisitors.find(b => b.mobile === cleanMobile)
              if (matched) {
                v.badgeId = matched.badgeId || matched.badge_id
                v.visitorStatus = matched.status
                v.checkInTime = matched.checkIn
                v.checkOutTime = matched.checkOut
                v.durationText = matched.durationText
                if (matched.photoBase64) v.photoUrl = matched.photoBase64
              }
            } else {
              // Pending, Approved, or Rejected appointments MUST NOT inherit old visitor checkout status!
              v.visitorStatus = null
              v.checkInTime = null
              v.checkOutTime = null
              v.durationText = null
            }
            if (v.photoBase64 && !v.photoUrl) v.photoUrl = v.photoBase64
            if (!v.photoUrl && cleanMobile) {
              const saved = localStorage.getItem(`vms_visitor_photo_${cleanMobile}`)
              if (saved) v.photoUrl = saved
            }
          })
          prevVisitors.forEach(vis => {
            const alreadyIn = visits.some(a => 
              (vis.badgeId && a.badgeId === vis.badgeId) || 
              (a.visitorStatus && Math.abs(new Date(vis.checkIn) - new Date(a.scheduledAt || a.createdAt)) < 86400000)
            )
            if (!alreadyIn) {
              visits.push({
                id: vis.id,
                visitorName: vis.name,
                visitorMobile: vis.mobile,
                visitorCompany: vis.company,
                employeeName: vis.employeeName,
                branchId: vis.branchId,
                branchName: vis.branchName,
                purpose: vis.purpose,
                scheduledAt: vis.checkIn || vis.createdAt,
                status: vis.status === 'out' ? 'out' : 'done',
                visitorStatus: vis.status,
                checkInTime: vis.checkIn,
                checkOutTime: vis.checkOut,
                durationText: vis.durationText,
                badgeId: vis.badgeId,
                photoUrl: vis.photoBase64,
                isWalkIn: true
              })
            }
          })
        }
      } catch {}

      // Sort visits descending by date (newest first)
      visits.sort((a, b) => new Date(b.scheduledAt || b.checkInTime || b.createdAt || 0) - new Date(a.scheduledAt || a.checkInTime || a.createdAt || 0))

      setUserVisits(visits)

      // 3. Pre-fill name, company, email if previous records exist
      let visitorName = inviteData?.visitorName || ''
      let visitorCompany = ''
      let visitorEmail = cleanEmail || inviteData?.visitorEmail || ''
      let visitorPhoto = savedPhoto

      try {
        const vRes = await visitorsApi.search(cleanMobile)
        const prevVisitors = vRes.data || []
        if (prevVisitors.length > 0) {
          const prev = prevVisitors[0]
          if (!inviteData) setIsReturning(true)
          visitorName = visitorName || prev.name || ''
          visitorCompany = prev.company || ''
          if (prev.photoUrl) visitorPhoto = prev.photoUrl
        }
      } catch {}

      if (!visitorName && visits.length > 0) {
        if (!inviteData) setIsReturning(true)
        visitorName = visits[0].visitorName || ''
        visitorCompany = visitorCompany || visits[0].visitorCompany || ''
        visitorEmail = visitorEmail || extractEmailFromNotes(visits[0].notes) || ''
      }

      const profile = {
        name: visitorName,
        mobile: cleanMobile,
        email: visitorEmail,
        company: visitorCompany,
        photo: visitorPhoto
      }
      setVisitorSession(profile)
      localStorage.setItem('vms_visitor_session_profile', JSON.stringify(profile))
      if (visitorPhoto && !photo) setPhoto(visitorPhoto)

      setForm(p => ({
        ...p,
        visitorName: visitorName || p.visitorName,
        company: visitorCompany || p.company,
        visitorEmail: visitorEmail || p.visitorEmail,
        employeeId: inviteData?.employeeId ? String(inviteData.employeeId) : p.employeeId
      }))

      // If arriving from a Host Share Invite Link, go straight to the Visit Details Form!
      if (inviteData) {
        setStep('form')
        return
      }

      // Check if user was viewing a specific visit before refresh
      let activeVisitId = null
      let activeIsWalkIn = false
      try {
        activeVisitId = sessionStorage.getItem('vms_active_visit_id')
        activeIsWalkIn = sessionStorage.getItem('vms_active_visit_is_walkin') === 'true'
      } catch {}

      if (activeVisitId && visits.length > 0) {
        const found = visits.find(v => String(v.id) === String(activeVisitId) && !!v.isWalkIn === activeIsWalkIn)
        if (found) {
          handleSelectVisit(found)
          return
        }
      }

      if (visits.length > 0) {
        setStep('visits')
      } else {
        setStep('form')
      }
    } catch {}
  }

  // ── SELECT A VISIT FROM THE LIST ──
  const handleSelectVisit = async (visit) => {
    setSelectedVisit(visit)
    try {
      sessionStorage.setItem('vms_active_visit_id', String(visit.id))
      sessionStorage.setItem('vms_active_visit_is_walkin', visit.isWalkIn ? 'true' : 'false')
    } catch {}

    const st = (visit.status || 'pending').toLowerCase()
    const visSt = (visit.visitorStatus || '').toLowerCase()

    // Pass is ONLY ready if approved, or completed/checked in (done/arrived/completed/out/walk-in)
    // NEVER ready if pending or rejected!
    const isPassReady = (st === 'approved' || st === 'done' || st === 'arrived' || st === 'completed' || st === 'out' || visit.isWalkIn) && st !== 'pending' && st !== 'rejected' && st !== 'declined' && st !== 'cancelled'

    if (isPassReady) {
      // Generate Gate Pass QR code
      const isCheckedOut = (visSt === 'out' || st === 'out' || !!visit.checkOutTime) && st !== 'approved'
      const isCheckedIn = (visSt === 'in' || st === 'done' || st === 'arrived' || st === 'completed') && !isCheckedOut && st !== 'approved'
      const passId = visit.badgeId || visit.badge_id || `VMS-PASS-${String(visit.id).padStart(5, '0')}`
      const passExpiryDt = visit.scheduledAt
        ? new Date(new Date(visit.scheduledAt).getTime() + 12 * 3600000).toISOString()
        : new Date(Date.now() + 12 * 3600000).toISOString()
      const qrPayload = JSON.stringify({
        passId: passId,
        appointmentId: visit.id,
        category: visit.visitorCategory || 'External',
        visitorName: visit.visitorName,
        mobile: visit.visitorMobile,
        host: visit.employeeName || 'Staff Member',
        time: visit.checkInTime || visit.scheduledAt,
        validUntil: passExpiryDt,
        status: isCheckedOut ? 'CHECKED OUT' : isCheckedIn ? 'CHECKED IN' : 'APPROVED'
      })
      try {
        const url = await QRCode.toDataURL(qrPayload, {
          width: 180,
          margin: 2,
          color: { dark: isCheckedOut ? '#475569' : '#064e3b', light: '#ffffff' }
        })
        setPassQr(url)
      } catch {}
      setStep('pass')
    } else if (st === 'rejected' || st === 'declined' || st === 'cancelled') {
      toast('Your visit request was declined by the host.', 'error')
      setStep('visits')
    } else {
      // Pending
      setStep('pending')
    }
  }

  // ── REFRESH STATUS FOR PENDING VISIT ──
  const handleRefreshVisitStatus = async () => {
    if (!selectedVisit) return
    setRefreshingStatus(true)
    try {
      const res = await appointmentsApi.getByMobile(mobile.trim())
      const list = res.data || []
      setUserVisits(list)
      const updated = list.find(v => v.id === selectedVisit.id)
      if (updated) {
        setSelectedVisit(updated)
        const updatedSt = (updated.status || '').toLowerCase()
        if (updatedSt === 'approved' || updatedSt === 'done' || updatedSt === 'arrived' || updatedSt === 'completed') {
          toast(updatedSt === 'done' || updatedSt === 'arrived' ? 'You are checked in! Gate Pass & Badge is Active.' : 'Great news! Your visit request has been APPROVED!', 'success')
          handleSelectVisit(updated)
        } else if (updatedSt === 'rejected' || updatedSt === 'declined') {
          toast('Your visit request was declined by the host.', 'error')
        } else {
          toast('Request is still pending approval from host.', 'info')
        }
      }
    } catch {
      toast('Could not refresh status. Please try again.', 'error')
    } finally {
      setRefreshingStatus(false)
    }
  }

  // ── STEP 2: SUBMIT NEW VISIT REQUEST ──
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.visitorName.trim()) {
      toast('Please enter your full name', 'warning')
      return
    }
    if (!isInternalTheme && (!form.employeeId || parseInt(form.employeeId) <= 0)) {
      toast('Host Person (Employee) is required. Visitor pass cannot be generated without selecting a host.', 'error')
      return
    }
    if (!form.purpose) {
      toast('Please select meeting purpose', 'warning')
      return
    }
    if (form.purpose === 'Other' && !form.customPurpose.trim()) {
      toast('Please enter your purpose of visit', 'warning')
      return
    }

    const currentPhoto = photo || visitorSession?.photo || (mobile ? localStorage.getItem(`vms_visitor_photo_${mobile.trim()}`) : null)
    if (!currentPhoto) {
      toast('Live eye-blink selfie is mandatory! Please take a live selfie.', 'error')
      return
    }

    if (form.totalVisitors > 1) {
      const extraCount = form.totalVisitors - 1
      for (let i = 0; i < extraCount; i++) {
        if (!((accompanying[i]?.name || '').trim())) {
          toast(`Please enter name for Accompanying Visitor #${i + 2}`, 'warning')
          return
        }
      }
    }

    let scheduledAt = new Date()
    if (isInternalTheme) {
      if (!form.tripFromDate || !form.tripToDate) {
        toast('Please specify Trip From Date and To Date', 'warning')
        return
      }
      if (form.tripToDate < form.tripFromDate) {
        toast('Trip To Date cannot be before From Date', 'warning')
        return
      }
      if (!form.tripTiming?.trim()) {
        toast('Please specify Trip Timing', 'warning')
        return
      }
      scheduledAt = new Date(`${form.tripFromDate}T09:30`)
    } else if (form.visitType === 'later') {
      if (!form.scheduledDate || !form.scheduledTime) {
        toast('Please specify date and time for scheduled appointment', 'warning')
        return
      }
      scheduledAt = new Date(`${form.scheduledDate}T${form.scheduledTime}`)
    }

    const resolvedPurpose = form.purpose === 'Other'
      ? (form.customPurpose.trim() || 'Other')
      : form.purpose
    const resolvedDuration = form.expectedDurationMinutes === 'custom'
      ? Math.max(10, Math.min(720, parseInt(form.customDurationMinutes, 10) || 60))
      : (parseInt(form.expectedDurationMinutes, 10) || 60)

    const extraMembers = accompanying
      .slice(0, Math.max(0, (form.totalVisitors || 1) - 1))
      .map(a => (a.name || '').trim())
      .filter(Boolean)
    let computedNotes = isInternalTheme
      ? 'Self-CheckIn: Fujifilm Overseas Trip'
      : (form.visitType === 'now' ? 'Self-CheckIn: Arrived at Gate / Now' : 'Self-CheckIn: Scheduled')
    if (extraMembers.length > 0) {
      computedNotes = `${computedNotes} | Accompanying: ${extraMembers.join(', ')}`
    }
    if ((form.totalVisitors || 1) > 1) {
      computedNotes = `${computedNotes} [Total Visitors: ${form.totalVisitors}]`
    }

    setSubmitting(true)
    try {
      const cleanMobile = mobile.trim()
      const payload = {
        visitorName: form.visitorName.trim(),
        visitorMobile: cleanMobile,
        visitorCompany: isInternalTheme ? '' : form.company.trim(),
        employeeId: (form.employeeId || inviteData?.employeeId) ? parseInt(form.employeeId || inviteData.employeeId, 10) : null,
        purpose: resolvedPurpose,
        scheduledAt: scheduledAt.toISOString(),
        notes: computedNotes,
        visitorEmail: form.visitorEmail.trim() || undefined,
        photoBase64: currentPhoto,
        inviteToken: inviteToken || undefined,
        visitorCategory: inviteData?.visitorCategory || (mode === 'internal' ? 'Internal' : 'External'),
        branchId: form.branchId ? parseInt(form.branchId, 10) : (inviteData?.branchId || undefined),
        expectedDurationMinutes: resolvedDuration,
        ...(isInternalTheme ? {
          tripFromDate: new Date(`${form.tripFromDate}T00:00:00`).toISOString(),
          tripToDate: new Date(`${form.tripToDate}T23:59:59`).toISOString(),
          tripTiming: form.tripTiming.trim()
        } : {})
      }

      const res = await appointmentsApi.create(payload)
      const apt = res.data

      if (inviteToken) {
        try { sessionStorage.removeItem('vms_active_invite_code') } catch {}
        setInviteToken(null)
        setInviteData(null)
        setInviteSecondsLeft(0)
      }

      // Save photo locally for this visitor
      if (photo) {
        try { localStorage.setItem(`vms_visitor_photo_${cleanMobile}`, photo) } catch {}
      }

      // Persist complete visitor profile in session
      const updatedProfile = {
        name: form.visitorName.trim(),
        mobile: cleanMobile,
        email: form.visitorEmail.trim(),
        company: form.company.trim(),
        photo: photo || localStorage.getItem(`vms_visitor_photo_${cleanMobile}`) || ''
      }
      localStorage.setItem('vms_visitor_session_mobile', cleanMobile)
      localStorage.setItem('vms_visitor_session_profile', JSON.stringify(updatedProfile))
      setVisitorSession(updatedProfile)

      // Add to user visits list and select newly submitted appointment
      setUserVisits(prev => [apt, ...prev])
      setSelectedVisit(apt)
      try {
        sessionStorage.setItem('vms_active_visit_id', String(apt.id))
        sessionStorage.setItem('vms_active_visit_is_walkin', 'false')
      } catch {}

      toast('Visit request submitted! Awaiting host approval.', 'success')
      setStep('pending')
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to submit visit request. Please try again.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  // ── NAVIGATE TO VISITS LIST ──
  const goToVisitsList = () => {
    try {
      sessionStorage.removeItem('vms_active_visit_id')
      sessionStorage.removeItem('vms_active_visit_is_walkin')
      sessionStorage.removeItem('vms_active_invite_code')
      sessionStorage.removeItem('vms_active_pass_code')
    } catch {}
    setSelectedVisit(null)
    setStep('visits')
  }

  // ── LOGOUT / EXIT SESSION ──
  const handleLogout = () => {
    stopCamera()
    localStorage.removeItem('vms_visitor_session_mobile')
    localStorage.removeItem('vms_visitor_session_profile')
    localStorage.removeItem('vms_visitor_otp_verified')
    try {
      sessionStorage.removeItem('vms_active_visit_id')
      sessionStorage.removeItem('vms_active_visit_is_walkin')
      sessionStorage.removeItem('vms_active_invite_code')
      sessionStorage.removeItem('vms_active_pass_code')
    } catch {}
    setVisitorSession(null)
    setMobile('')
    setLoginEmail('')
    setOtpSent(false)
    setOtp('')
    setOtpSecondsLeft(0)
    setInviteData(null)
    setInviteToken(null)
    setInviteSecondsLeft(0)
    setSelectedVisit(null)
    setUserVisits([])
    setPhoto(null)
    setPassQr('')
    setIsReturning(false)
    setForm({
      visitorName: '',
      visitorEmail: '',
      company: '',
      employeeId: '',
      purpose: 'Business Meeting',
      visitType: 'now',
      scheduledDate: '',
      scheduledTime: '',
      notes: ''
    })
    setStep('mobile')
    toast('Logged out successfully.', 'info')
  }

  const formatVisitDate = (dt) => {
    if (!dt) return ''
    try {
      const d = new Date(dt)
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    } catch {
      return dt
    }
  }

  const activePhoto = photo || visitorSession?.photo || (mobile ? localStorage.getItem(`vms_visitor_photo_${mobile.trim()}`) : null)

  const currentAppPath = getAppPathname()
  const isInternalTheme =
    mode === 'internal' ||
    String(inviteData?.visitorCategory || '').toLowerCase() === 'internal' ||
    String(selectedVisit?.visitorCategory || '').toLowerCase() === 'internal' ||
    currentAppPath === '/internal-visitor' ||
    currentAppPath.startsWith('/iv/')

  return (
    <div
      className="self-kiosk-page animate-in"
      style={{
        background: isInternalTheme
          ? 'linear-gradient(155deg, #eef2ff 0%, #f8fafc 48%, #e0e7ff 100%)'
          : 'linear-gradient(155deg, #f0fdfa 0%, #f8fafc 48%, #e0f2fe 100%)'
      }}
    >
      {/* Hidden canvas & fallback native front-selfie camera input */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
      <input
        type="file"
        ref={mobileCameraInputRef}
        accept="image/*"
        capture="user"
        onChange={handleMobileSelfieFallback}
        style={{ display: 'none' }}
      />

      {/* Unified 500px Responsive Container for Perfect Alignment */}
      <div style={{ width: '100%', maxWidth: 500, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
        
        {/* Brand Header: Big Logo */}
        <div className="no-print" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          marginBottom: 16,
          flexDirection: 'row',
          flexWrap: 'nowrap'
        }}>
          <img
            src={companyLogo}
            alt={companyName}
            style={{
              height: 'clamp(36px, 5vw, 48px)',
              width: 'auto',
              maxWidth: 200,
              objectFit: 'contain',
              flexShrink: 0,
              display: 'block'
            }}
            onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
          />
        </div>

      {/* ────────────────────────────────────────────────────────────
          PERSISTENT VISITOR SESSION BAR (Shows whenever visitor is logged in)
          Left: Photo + Name + Mobile + Email | Right: Logout Button
         ──────────────────────────────────────────────────────────── */}
      {visitorSession && step !== 'mobile' && (
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #e4e4e7',
            borderLeft: '5px solid #e60012',
            borderRadius: 12,
            padding: '12px 16px',
            marginBottom: 14,
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.05)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap'
          }}
        >
          {/* Left Side: Photo + Name + Mobile + Email */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 220 }}>
            {/* Photo Avatar */}
            <div style={{ position: 'relative', flexShrink: 0, marginTop: 2 }}>
              {activePhoto ? (
                <img
                  src={activePhoto}
                  alt="Visitor"
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2.5px solid #09090b',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.15)'
                  }}
                />
              ) : (
                <img
                  src={appAssetUrl('visitor-avatar.png')}
                  alt="Visitor"
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    background: '#f4f4f5',
                    border: '2.5px solid #09090b',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.12)'
                  }}
                />
              )}
              <span
                style={{
                  position: 'absolute',
                  bottom: -1,
                  right: -1,
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: '#10b981',
                  border: '2px solid #ffffff'
                }}
                title="Active Session"
              />
            </div>

            {/* Details */}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.98rem', fontWeight: 800, color: '#09090b' }}>
                  {visitorSession.name || form.visitorName || 'Visitor'}
                </span>
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 800,
                    background: '#14a71b',
                    color: '#ffffff',
                    padding: '2px 7px',
                    borderRadius: 999,
                    letterSpacing: '0.04em'
                  }}
                >
                  ACTIVE
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 5, fontSize: '0.78rem', color: '#52525b' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#09090b' }}>
                  <Phone size={12} color="#e60012" style={{ flexShrink: 0 }} />
                  <span>{visitorSession.mobile || mobile}</span>
                </div>
                {(visitorSession.email || form.visitorEmail) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#52525b' }}>
                    <Mail size={12} color="#ea580c" style={{ flexShrink: 0 }} />
                    <span style={{ wordBreak: 'break-all' }}>{visitorSession.email || form.visitorEmail}</span>
                  </div>
                )}
                {(visitorSession.company || form.company) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#71717a' }}>
                    <Building2 size={12} color="#71717a" style={{ flexShrink: 0 }} />
                    <span>{visitorSession.company || form.company}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Side: Logout Option (Valign Top, Light Red Transparent) */}
          <div style={{ alignSelf: 'flex-start', marginTop: 2 }}>
            <button
              type="button"
              onClick={handleLogout}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: 'rgba(239, 68, 68, 0.08)',
                color: '#dc2626',
                border: '1.5px solid #fecaca',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Logout from device"
            >
              <Power size={13} color="#dc2626" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}

      {/* ── Quick Navigation Tabs when Logged In ── */}
      {visitorSession && step !== 'mobile' && step !== 'invite_invalid' && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            onClick={goToVisitsList}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 8,
              border: (step === 'visits' || step === 'pass' || step === 'pending') ? '2px solid #10b981' : '1.5px solid #e4e4e7',
              background: (step === 'visits' || step === 'pass' || step === 'pending') ? '#ecfdf5' : '#ffffff',
              color: (step === 'visits' || step === 'pass' || step === 'pending') ? '#047857' : '#52525b',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: (step === 'visits' || step === 'pass' || step === 'pending') ? '0 2px 8px rgba(16, 185, 129, 0.15)' : 'none',
              transition: 'all 0.15s ease'
            }}
          >
            <ShieldCheck size={14} color={(step === 'visits' || step === 'pass' || step === 'pending') ? '#059669' : '#71717a'} />
            <span>My Passes &amp; Visits ({userVisits.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setStep('form')}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 8,
              border: step === 'form' ? '2px solid #e60012' : '1.5px solid #e4e4e7',
              background: step === 'form' ? 'linear-gradient(135deg, #e60012, #ea580c)' : '#ffffff',
              color: step === 'form' ? '#ffffff' : '#52525b',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: step === 'form' ? '0 4px 10px rgba(230,0,18,0.25)' : 'none',
              transition: 'all 0.15s ease'
            }}
          >
            <Plus size={14} color={step === 'form' ? '#ffffff' : '#e60012'} />
            <span>Request New Visit</span>
          </button>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────
          VIEW -1: FAST LINK VALIDATION LOADER (PREVENTS OTP FLASH)
         ──────────────────────────────────────────────────────────── */}
      {step === 'invite_checking' && (
        <div
          className="self-kiosk-card animate-in"
          style={{
            textAlign: 'center',
            border: `2px solid ${isInternalTheme ? '#a5b4fc' : '#99f6e4'}`,
            borderTop: `6px solid ${isInternalTheme ? '#4338ca' : '#0f766e'}`,
            padding: '36px 24px'
          }}
        >
          <RefreshCw
            size={30}
            className="spin"
            color={isInternalTheme ? '#4338ca' : '#0f766e'}
            style={{ margin: '0 auto 12px' }}
          />
          <h2 className="self-kiosk-h2" style={{ textAlign: 'center', marginBottom: 6 }}>
            Verifying Secure Link...
          </h2>
          <p className="self-kiosk-desc" style={{ textAlign: 'center', margin: 0 }}>
            Checking link validity and expiry status.
          </p>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────
          VIEW 0: EXPIRED / USED / INVALID INVITE LINK
         ──────────────────────────────────────────────────────────── */}
      {step === 'invite_invalid' && (
        <div className="self-kiosk-card animate-in" style={{ textAlign: 'center' }}>
          <div style={{
            width: 60,
            height: 60,
            borderRadius: '50%',
            background: '#fef2f2',
            color: '#dc2626',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 14px',
            border: '2px solid #fecaca'
          }}>
            <AlertCircle size={32} />
          </div>
          <h2 className="self-kiosk-h2" style={{ color: '#991b1b', textAlign: 'center' }}>
            Either Link Is Expired or Already Used
          </h2>
          <p className="self-kiosk-desc" style={{ textAlign: 'center', marginBottom: 16 }}>
            {inviteError?.message || 'Either this link is expired or already used. Please ask your host to send a fresh invite link.'}
          </p>
          <div style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 10,
            padding: '12px 14px',
            fontSize: '0.78rem',
            color: '#7f1d1d',
            fontWeight: 600,
            lineHeight: 1.5
          }}>
            Access Blocked: Either this link is expired or already used. Registration is only permitted with a valid, active invitation link or a fresh Reception QR scan.
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────
          VIEW 1: COMPULSORY EMAIL OTP VERIFICATION (3-MIN EXPIRY)
         ──────────────────────────────────────────────────────────── */}
      {step === 'mobile' && (
        <div
          className="self-kiosk-card"
          style={{
            border: `2px solid ${isInternalTheme ? '#a5b4fc' : '#99f6e4'}`,
            borderTop: `6px solid ${isInternalTheme ? '#4338ca' : '#0f766e'}`,
            boxShadow: isInternalTheme
              ? '0 12px 32px rgba(67, 56, 202, 0.12)'
              : '0 12px 32px rgba(15, 118, 110, 0.10)',
            overflow: 'hidden'
          }}
        >
          {inviteLoading && (
            <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: '0.8rem', color: '#1d4ed8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <RefreshCw size={14} className="spin" /> Validating your invitation link...
            </div>
          )}

          {inviteData && (
            <div style={{
              background: isInternalTheme
                ? 'linear-gradient(135deg, #312e81 0%, #4338ca 100%)'
                : 'linear-gradient(135deg, #0f766e 0%, #0284c7 100%)',
              color: '#ffffff',
              borderRadius: 12,
              padding: '14px 16px',
              marginBottom: 16,
              boxShadow: '0 4px 14px rgba(15, 23, 42, 0.14)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: 'rgba(255,255,255,0.18)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {isInternalTheme ? <ShieldCheck size={16} /> : <Building2 size={16} />}
                  </span>
                  <div>
                    <div style={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.06em', opacity: 0.9, textTransform: 'uppercase' }}>
                      {isInternalTheme ? 'Fujifilm Overseas Visitor Pass' : inviteData.isKioskScan ? 'Reception Standee QR' : 'External Guest Pass'}
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                      {inviteData.isKioskScan
                        ? 'QR Check-In Session'
                        : `Invited by ${inviteData.employeeName}`}
                    </div>
                  </div>
                </div>
                <span style={{
                  background: inviteSecondsLeft <= 60 ? '#fee2e2' : '#ffffff',
                  color: inviteSecondsLeft <= 60 ? '#dc2626' : (isInternalTheme ? '#312e81' : '#0f766e'),
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: 999,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}>
                  <Clock size={11} /> Expires in {formatCountdown(inviteSecondsLeft)}
                </span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.92)', marginTop: 8, borderTop: '1px solid rgba(255,255,255,0.18)', paddingTop: 7 }}>
                {inviteData.isKioskScan
                  ? 'Verify your Mobile & Email OTP to continue registration.'
                  : <>Welcome <strong>{inviteData.visitorName}</strong> &bull; Verify Email OTP to open your {isInternalTheme ? 'Fujifilm Overseas' : 'External'} registration form.</>}
              </div>
              {inviteData.branchName && (
                <div style={{
                  marginTop: 8,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.2)',
                  color: '#ffffff',
                  fontSize: '0.72rem',
                  fontWeight: 700
                }}>
                  <MapPin size={11} /> Branch: {inviteData.branchName}
                </div>
              )}
            </div>
          )}

          <div className="self-kiosk-step-indicator">
            <span
              className="self-step-badge"
              style={{
                background: isInternalTheme ? '#eef2ff' : '#f0fdfa',
                color: isInternalTheme ? '#4338ca' : '#0f766e',
                border: `1px solid ${isInternalTheme ? '#c7d2fe' : '#99f6e4'}`
              }}
            >
              {inviteData
                ? `Step 1: ${isInternalTheme ? 'Fujifilm Overseas' : 'External'} Email OTP`
                : 'Visitor OTP Login'}
            </span>
            <span className="self-step-info">{configuredOtpMins}-Min Email OTP Required</span>
          </div>

          <h2 className="self-kiosk-h2">
            {otpSent ? 'Enter 4-Digit Email OTP' : 'Verify Mobile & Email'}
          </h2>
          <p className="self-kiosk-desc">
            {otpSent
              ? `We have sent a 4-digit OTP to ${inviteData?.visitorEmail || loginEmail}. Please check your email and enter it below within ${configuredOtpMins} minutes.`
              : 'Enter your 10-digit mobile number and email address to receive a mandatory verification OTP on your email.'}
          </p>

          {!otpSent ? (
            <form onSubmit={handleSendVisitorOtp}>
              <div className="form-group">
                <label className="form-label">10-Digit Mobile Number <span className="required">*</span></label>
                <div className="admin-input-wrap">
                  <Phone size={15} className="admin-input-icon" />
                  <input
                    className="admin-input-field"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="e.g. 9876543210"
                    value={mobile}
                    onChange={e => setMobile(e.target.value.replace(/\D/g, ''))}
                    autoFocus={!mobile}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  Email Address <span className="required">*</span> <span className="text-muted">(OTP will be emailed here)</span>
                </label>
                <div className="admin-input-wrap">
                  <Mail size={15} className="admin-input-icon" />
                  <input
                    type="email"
                    className="admin-input-field"
                    placeholder="you@example.com"
                    value={inviteData?.visitorEmail || loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    readOnly={!!inviteData?.visitorEmail}
                    style={inviteData?.visitorEmail ? { background: '#f1f5f9', color: '#334155', fontWeight: 600 } : undefined}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full btn-lg self-kiosk-action-btn"
                disabled={otpLoading || mobile.length !== 10 || !(inviteData?.visitorEmail || loginEmail).trim().includes('@')}
                style={{
                  background: isInternalTheme
                    ? 'linear-gradient(135deg, #4338ca, #4f46e5)'
                    : 'linear-gradient(135deg, #0f766e, #0284c7)',
                  borderColor: 'transparent'
                }}
              >
                {otpLoading ? (
                  <>Sending OTP to Email...</>
                ) : (
                  <>Send Verification OTP <ArrowRight size={15} /></>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyVisitorOtp}>
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: 10,
                padding: '10px 14px',
                marginBottom: 14,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 6
              }}>
                <span style={{ fontSize: '0.78rem', color: '#166534', fontWeight: 700 }}>
                  ✓ OTP sent to {inviteData?.visitorEmail || loginEmail}
                </span>
                <span style={{
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  color: otpSecondsLeft > 0 ? '#ea580c' : '#dc2626',
                  background: '#ffffff',
                  padding: '2px 8px',
                  borderRadius: 999,
                  border: '1px solid #fed7aa'
                }}>
                  {otpSecondsLeft > 0 ? `Valid: ${formatCountdown(otpSecondsLeft)}` : 'OTP Expired'}
                </span>
              </div>

              <div className="form-group">
                <label className="form-label">Enter 4-Digit Verification OTP <span className="required">*</span></label>
                <input
                  className="admin-input-field"
                  style={{
                    width: '100%',
                    paddingLeft: 12,
                    height: 48,
                    textAlign: 'center',
                    fontSize: '1.45rem',
                    fontWeight: 800,
                    letterSpacing: '0.35em',
                    fontFamily: 'monospace'
                  }}
                  type="tel"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="••••"
                  value={otp}
                  onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                  autoFocus
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full btn-lg self-kiosk-action-btn"
                disabled={otpLoading || searching || otp.length < 4 || otpSecondsLeft <= 0}
                style={{
                  background: isInternalTheme
                    ? 'linear-gradient(135deg, #4338ca, #4f46e5)'
                    : 'linear-gradient(135deg, #0f766e, #0284c7)',
                  borderColor: 'transparent'
                }}
              >
                {otpLoading || searching ? (
                  <>Verifying OTP &amp; Loading...</>
                ) : (
                  <>Verify OTP &amp; Continue <ArrowRight size={15} /></>
                )}
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => { setOtpSent(false); setOtp(''); setOtpSecondsLeft(0); }}
                  style={{ color: '#64748b' }}
                >
                  <ArrowLeft size={12} /> Change Mobile / Email
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  disabled={otpLoading || otpSecondsLeft > Math.max(0, otpTotalSeconds - 30)}
                  onClick={handleSendVisitorOtp}
                  style={{ color: '#2563eb', fontWeight: 700 }}
                >
                  <RefreshCw size={12} /> {otpSecondsLeft > Math.max(0, otpTotalSeconds - 30) ? `Resend in ${otpSecondsLeft - Math.max(0, otpTotalSeconds - 30)}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          <div className="self-kiosk-feature-pills">
            <div className="self-pill">
              <ShieldCheck size={13} color="#10b981" /> Mandatory {configuredOtpMins}-Min Email OTP Verification
            </div>
            <div className="self-pill">
              <QrCode size={13} color="#2563eb" /> Host approval required for Gate Pass
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────
          VIEW 2: UPCOMING VISITS LIST (SIMPLE ROWS)
         ──────────────────────────────────────────────────────────── */}
      {step === 'visits' && (
        <div className="self-kiosk-card">
          <div className="self-kiosk-card-top-nav">
            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a' }}>
              My Visit Requests ({userVisits.length})
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => restoreSession(mobile.trim(), visitorSession, photo)}
              style={{ display: 'flex', alignItems: 'center', gap: 4 }}
            >
              <RefreshCw size={12} /> Refresh List
            </button>
          </div>

          <p className="self-kiosk-desc" style={{ marginTop: 6, marginBottom: 12 }}>
            Tap any visit row below to view your <strong>Gate Pass</strong> or check host approval:
          </p>

          {userVisits.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '28px 16px',
                background: '#f8fafc',
                borderRadius: 12,
                border: '1px dashed #cbd5e1',
                margin: '12px 0'
              }}
            >
              <CalendarClock size={36} color="#94a3b8" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                No Visit Requests Found
              </div>
              <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 14px' }}>
                You have not booked any visit yet. Tap below to request your first visit.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setStep('form')}
              >
                + Request New Visit
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '14px 0' }}>
              {userVisits.map(visit => {
                const st = (visit.status || 'pending').toLowerCase()
                const visSt = (visit.visitorStatus || '').toLowerCase()
                const isPending = st === 'pending'
                const isRejected = st === 'rejected' || st === 'declined' || st === 'cancelled'
                const isApproved = st === 'approved'
                const isCheckedOut = !isPending && !isRejected && !isApproved && (visSt === 'out' || st === 'out' || !!visit.checkOutTime)
                const isCheckedIn = !isPending && !isRejected && !isApproved && !isCheckedOut && (visSt === 'in' || st === 'done' || st === 'arrived' || st === 'completed')

                return (
                  <div
                    key={visit.id || visit.badgeId}
                    onClick={() => handleSelectVisit(visit)}
                    style={{
                      border: '1.5px solid #e4e4e7',
                      borderLeft: `5px solid ${
                        isPending ? '#ea580c' :
                        isApproved ? '#2563eb' :
                        isCheckedIn ? '#059669' :
                        isCheckedOut ? '#dc2626' :
                        isRejected ? '#e60012' : '#ea580c'
                      }`,
                      background: '#ffffff',
                      borderRadius: 10,
                      padding: '14px 16px',
                      cursor: 'pointer',
                      transition: 'transform 0.15s, box-shadow 0.15s',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#71717a', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={12} color={isPending ? '#ea580c' : isApproved ? '#2563eb' : isCheckedIn ? '#059669' : '#71717a'} /> {formatVisitDate(visit.checkInTime || visit.scheduledAt)}
                      </span>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: 6,
                          textTransform: 'uppercase',
                          background: isPending ? '#fff7ed' : isApproved ? '#eff6ff' : isCheckedIn ? '#ecfdf5' : isCheckedOut ? '#fef2f2' : isRejected ? '#fef2f2' : '#fff7ed',
                          color: isPending ? '#c2410c' : isApproved ? '#2563eb' : isCheckedIn ? '#059669' : isCheckedOut ? '#dc2626' : isRejected ? '#b91c1c' : '#c2410c',
                          border: `1px solid ${isPending ? '#fed7aa' : isApproved ? '#bfdbfe' : isCheckedIn ? '#a7f3d0' : isCheckedOut ? '#fecaca' : isRejected ? '#fecaca' : '#fed7aa'}`
                        }}
                      >
                        {isPending ? '⏳ Pending Approval' : isApproved ? '✅ Approved' : isCheckedIn ? '🟢 Checked In' : isCheckedOut ? '🔴 Checked Out' : isRejected ? '❌ Declined' : '⏳ Pending'}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#09090b', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>Host: {visit.employeeName || 'Staff Member'}</span>
                      <VisitorCategoryBadge category={visit.visitorCategory} size="xs" />
                    </div>

                    <div style={{ fontSize: '0.78rem', color: '#52525b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Purpose: {visit.purpose || 'Meeting'}</span>
                      <span style={{ color: isPending ? '#ea580c' : isApproved ? '#2563eb' : isCheckedIn ? '#059669' : isCheckedOut ? '#dc2626' : '#ea580c', fontWeight: 700 }}>
                        {isPending ? 'Check Approval Status →' : isApproved ? 'View Gate Pass →' : isCheckedIn ? 'View Active Badge →' : isCheckedOut ? 'View Pass (Closed) →' : isRejected ? 'Declined →' : 'View Status →'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────
          VIEW 3: VISITOR REGISTRATION FORM + PHOTO CAPTURE
          Distinct theme & field labels for Internal vs External Visitors
         ──────────────────────────────────────────────────────────── */}
      {step === 'form' && (
        <div
          className="self-kiosk-card"
          style={{
            border: `2px solid ${isInternalTheme ? '#a5b4fc' : '#99f6e4'}`,
            borderTop: `6px solid ${isInternalTheme ? '#4338ca' : '#0f766e'}`,
            boxShadow: isInternalTheme
              ? '0 12px 32px rgba(67, 56, 202, 0.12)'
              : '0 12px 32px rgba(15, 118, 110, 0.10)'
          }}
        >
          {inviteData ? (
            <div style={{
              background: isInternalTheme
                ? 'linear-gradient(135deg, #312e81 0%, #4338ca 100%)'
                : 'linear-gradient(135deg, #0f766e 0%, #0284c7 100%)',
              color: '#ffffff',
              borderRadius: 12,
              padding: '14px 16px',
              marginBottom: 16,
              boxShadow: '0 4px 14px rgba(15, 23, 42, 0.14)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: 'rgba(255,255,255,0.18)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {isInternalTheme ? <ShieldCheck size={16} /> : <Building2 size={16} />}
                  </span>
                  <div>
                    <div style={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.06em', opacity: 0.9, textTransform: 'uppercase' }}>
                      {isInternalTheme ? 'Fujifilm Overseas Visitor Form' : inviteData.isKioskScan ? 'External QR Check-In' : 'External Guest Form'}
                    </div>
                    <strong style={{ fontSize: '0.88rem' }}>
                      {inviteData.isKioskScan ? 'Reception QR Check-In' : `Host: ${inviteData.employeeName}`}
                    </strong>
                  </div>
                </div>
                <span style={{
                  background: inviteSecondsLeft <= 60 ? '#fee2e2' : '#ffffff',
                  color: inviteSecondsLeft <= 60 ? '#dc2626' : (isInternalTheme ? '#312e81' : '#0f766e'),
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: 999,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}>
                  <Clock size={11} /> Expires in {formatCountdown(inviteSecondsLeft)}
                </span>
              </div>
              <p style={{ margin: '8px 0 0', fontSize: '0.77rem', color: 'rgba(255,255,255,0.92)', borderTop: '1px solid rgba(255,255,255,0.18)', paddingTop: 7 }}>
                {inviteData.isKioskScan
                  ? 'Fill in your guest meeting details and select your host employee below.'
                  : isInternalTheme
                    ? `Complete your details & selfie. ${inviteData.employeeName} will approve your Fujifilm Overseas Pass.`
                    : `Complete your guest details & selfie. ${inviteData.employeeName} will approve your External Gate Pass.`}
              </p>
            </div>
          ) : isReturning ? (
            <div className="self-returning-banner">
              <Sparkles size={16} className="text-warning" />
              <div>
                <strong>Welcome Back!</strong>
                <p>Your details have been auto-filled. Please select your host and snap a photo.</p>
              </div>
            </div>
          ) : (
            <div className="self-new-banner">
              <User size={16} color="#2563eb" />
              <div>
                <strong>New Visit Request</strong>
                <p>Fill in meeting details. Host approval is required to issue your Gate Pass.</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {branches.length > 0 && (
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span><MapPin size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4, color: '#4338ca' }} />Visiting Branch</span>
                  <span style={{ fontSize: '0.66rem', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', padding: '1px 7px', borderRadius: 999, fontWeight: 700 }}>
                    {inviteData?.branchName ? `Default: ${inviteData.branchName}` : 'AUTO'}
                  </span>
                </label>
                <div className="admin-input-wrap">
                  <MapPin size={15} className="admin-input-icon" />
                  <select
                    className="admin-input-field"
                    value={form.branchId || (inviteData?.branchId ? String(inviteData.branchId) : '')}
                    onChange={e => setForm(p => ({ ...p, branchId: e.target.value }))}
                    style={{ background: '#ffffff', fontWeight: 600 }}
                  >
                    {branches.map(b => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} {b.code ? `(${b.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* External Visitor Form: Date & Time at TOP */}
            {!isInternalTheme && (
              <>
                <div className="form-group">
                  <label className="form-label">When are you visiting?</label>
                  <div className="self-timing-toggle">
                    <button
                      type="button"
                      className={`self-timing-btn ${form.visitType === 'now' ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, visitType: 'now' })}
                    >
                      <Clock size={15} /> Arrived Now (At Gate)
                    </button>
                    <button
                      type="button"
                      className={`self-timing-btn ${form.visitType === 'later' ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, visitType: 'later' })}
                    >
                      <Calendar size={15} /> Schedule Later
                    </button>
                  </div>
                </div>

                {form.visitType === 'later' && (
                  <div className="form-row-2" style={{ marginBottom: 14 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Date <span className="required">*</span></label>
                      <input
                        type="date"
                        className="form-input"
                        value={form.scheduledDate}
                        onChange={e => setForm({ ...form, scheduledDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Time <span className="required">*</span></label>
                      <input
                        type="time"
                        className="form-input"
                        value={form.scheduledTime}
                        onChange={e => setForm({ ...form, scheduledTime: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                )}

                {/* External Order: Mobile No -> Email -> Name of Visitor */}
                <div className="form-group">
                  <label className="form-label">Mobile Number <span className="required">*</span></label>
                  <div className="admin-input-wrap">
                    <Phone size={15} className="admin-input-icon" />
                    <input
                      type="tel"
                      className="admin-input-field"
                      value={mobile}
                      onChange={e => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number"
                      readOnly={Boolean(mobile && mobile.length === 10)}
                      style={mobile && mobile.length === 10 ? { background: '#f1f5f9', color: '#334155', fontWeight: 700 } : undefined}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Email Address <span className="text-muted">(Gate pass will be emailed here)</span>
                  </label>
                  <div className="admin-input-wrap">
                    <Mail size={15} className="admin-input-icon" />
                    <input
                      type="email"
                      className="admin-input-field"
                      placeholder="guest@company.com (Optional)"
                      value={form.visitorEmail}
                      onChange={e => setForm({ ...form, visitorEmail: e.target.value })}
                      readOnly={!!inviteData?.visitorEmail}
                      style={inviteData?.visitorEmail ? { background: '#f1f5f9', color: '#334155', fontWeight: 600 } : undefined}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Name of Visitor <span className="required">*</span></label>
                  <div className="admin-input-wrap">
                    <User size={15} className="admin-input-icon" />
                    <input
                      className="admin-input-field"
                      placeholder="Enter your full name"
                      value={form.visitorName}
                      onChange={e => setForm({ ...form, visitorName: e.target.value })}
                      required
                    />
                  </div>
                </div>
              </>
            )}

            {/* Internal Visitor Order: Mobile No -> Email -> Name */}
            {isInternalTheme && (
              <>
                <div className="form-group">
                  <label className="form-label">Mobile Number <span className="required">*</span></label>
                  <div className="admin-input-wrap">
                    <Phone size={15} className="admin-input-icon" />
                    <input
                      type="tel"
                      className="admin-input-field"
                      value={mobile}
                      onChange={e => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number"
                      readOnly={Boolean(mobile && mobile.length === 10)}
                      style={mobile && mobile.length === 10 ? { background: '#f1f5f9', color: '#334155', fontWeight: 700 } : undefined}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Official / Work Email <span className="text-muted">(Gate pass will be emailed here)</span>
                  </label>
                  <div className="admin-input-wrap">
                    <Mail size={15} className="admin-input-icon" />
                    <input
                      type="email"
                      className="admin-input-field"
                      placeholder="colleague@company.com"
                      value={form.visitorEmail}
                      onChange={e => setForm({ ...form, visitorEmail: e.target.value })}
                      readOnly={!!inviteData?.visitorEmail}
                      style={inviteData?.visitorEmail ? { background: '#f1f5f9', color: '#334155', fontWeight: 600 } : undefined}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Fujifilm Overseas Visitor Full Name <span className="required">*</span>
                  </label>
                  <div className="admin-input-wrap">
                    <User size={15} className="admin-input-icon" />
                    <input
                      className="admin-input-field"
                      placeholder="Enter employee / internal visitor full name"
                      value={form.visitorName}
                      onChange={e => setForm({ ...form, visitorName: e.target.value })}
                      required
                    />
                  </div>
                </div>
              </>
            )}

            {/* Company (External Only; Department/Branch/Unit hidden on Internal) */}
            {!isInternalTheme && (
              <div className="form-group">
                <label className="form-label">
                  Company / Organization <span className="text-muted">(Optional)</span>
                </label>
                <div className="admin-input-wrap">
                  <Building2 size={15} className="admin-input-icon" />
                  <input
                    className="admin-input-field"
                    placeholder="e.g. ABC Technologies or Self"
                    value={form.company}
                    onChange={e => setForm({ ...form, company: e.target.value })}
                  />
                </div>
              </div>
            )}

            <div className="divider" />

            {/* Host Person Dropdown (Hidden on Internal Visitor & non-kiosk Invite Links; defaults from backend/invite) */}
            {!(inviteData && !inviteData.isKioskScan) && !isInternalTheme && (
              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label className="form-label" style={{ margin: 0 }}>
                    Person to Meet (Host Staff) <span style={{ color: '#ef4444' }}>* (Required)</span>
                  </label>
                  {(employees.length === 0 || employeeError) && (
                    <button
                      type="button"
                      onClick={() => loadEmployees()}
                      disabled={loadingEmployees}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#2563eb',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <RefreshCw size={12} className={loadingEmployees ? 'spin' : ''} />
                      {loadingEmployees ? 'Loading...' : 'Retry Load'}
                    </button>
                  )}
                </div>
                <select
                  className="form-select"
                  value={form.employeeId}
                  onChange={e => setForm({ ...form, employeeId: e.target.value })}
                  disabled={loadingEmployees || (!!inviteData && !inviteData.isKioskScan)}
                  style={inviteData && !inviteData.isKioskScan ? { background: '#f1f5f9', fontWeight: 700, color: '#0f172a' } : undefined}
                  required
                >
                  {inviteData && !inviteData.isKioskScan ? (
                    <option value={inviteData.employeeId}>
                      {inviteData.branchName ? `[${inviteData.branchName}] ` : ''}{inviteData.employeeName} {inviteData.employeeDepartment ? `(${inviteData.employeeDepartment})` : ''}
                    </option>
                  ) : loadingEmployees ? (
                    <option value="">⏳ Loading Staff List...</option>
                  ) : employees.length === 0 ? (
                    <option value="">⚠️ Staff list not loaded (Tap Retry Load above)</option>
                  ) : (
                    <>
                      <option value="">-- Select Staff or Front Desk --</option>
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.id}>
                          {emp.branchName ? `[${emp.branchName}] ` : ''}{emp.name} {emp.department ? `(${emp.department})` : ''}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                {employeeError && (
                  <div style={{ fontSize: '0.78rem', color: '#ef4444', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <AlertCircle size={13} />
                    <span>Could not load staff: {employeeError}. Check API domain SSL.</span>
                  </div>
                )}
              </div>
            )}

            {/* Purpose */}
            <div className="form-group">
              <label className="form-label">Purpose of Visit <span className="required">*</span></label>
              <select
                className="form-select"
                value={form.purpose}
                onChange={e => setForm({ ...form, purpose: e.target.value })}
              >
                {PURPOSES.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              {form.purpose === 'Other' && (
                <input
                  type="text"
                  className="form-input"
                  style={{ marginTop: 8 }}
                  placeholder="Please specify purpose of visit *"
                  value={form.customPurpose}
                  onChange={e => setForm({ ...form, customPurpose: e.target.value })}
                  required
                />
              )}
            </div>

            {/* Expected Meeting Duration */}
            <div className="form-group">
              <label className="form-label">Expected Meeting Duration</label>
              <select
                className="form-select"
                value={form.expectedDurationMinutes}
                onChange={e => setForm({ ...form, expectedDurationMinutes: e.target.value === 'custom' ? 'custom' : Number(e.target.value) })}
              >
                <option value={30}>30 Minutes</option>
                <option value={60}>1 Hour (60 Mins)</option>
                <option value={120}>2 Hours (120 Mins)</option>
                <option value="custom">Custom Duration (Minutes)</option>
              </select>
              {form.expectedDurationMinutes === 'custom' && (
                <input
                  type="number"
                  min="10"
                  max="720"
                  className="form-input"
                  style={{ marginTop: 8 }}
                  placeholder="Enter minutes (e.g. 90)"
                  value={form.customDurationMinutes}
                  onChange={e => setForm({ ...form, customDurationMinutes: e.target.value })}
                />
              )}
            </div>

            {/* Group Size + Accompanying Visitors (Name Compulsory) */}
            <div className="form-group">
              <label className="form-label">Group Size / Total Visitors</label>
              <input
                type="number"
                min="1"
                max="50"
                className="form-input"
                value={form.totalVisitors || 1}
                onChange={e => handleTotalVisitorsChange(e.target.value)}
              />
            </div>

            {(form.totalVisitors || 1) > 1 && (
              <div style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 14
              }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>
                  Accompanying Visitors ({(form.totalVisitors || 1) - 1}) — Name Compulsory
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {Array.from({ length: Math.max(0, (form.totalVisitors || 1) - 1) }).map((_, idx) => (
                    <input
                      key={idx}
                      type="text"
                      className="form-input"
                      placeholder={`Visitor #${idx + 2} Full Name *`}
                      value={accompanying[idx]?.name || ''}
                      onChange={e => {
                        const next = [...accompanying]
                        next[idx] = { name: e.target.value }
                        setAccompanying(next)
                      }}
                      required
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Trip Details ALWAYS visible for Fujifilm Overseas Visitor (matches Host Internal form) */}
            {isInternalTheme && (
              <div style={{
                background: '#eef2ff',
                border: '1.5px solid #c7d2fe',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 14
              }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#312e81', marginBottom: 10 }}>
                  Trip Period (From Date, To Date &amp; Timing)
                </div>
                <div className="form-row-2" style={{ marginBottom: 10 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">From Date <span className="required">*</span></label>
                    <input
                      type="date"
                      className="form-input"
                      value={form.tripFromDate}
                      min={todayIsoLocal}
                      onChange={e => {
                        const val = e.target.value
                        setForm(p => ({ ...p, tripFromDate: val, tripToDate: p.tripToDate < val ? val : p.tripToDate }))
                      }}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">To Date <span className="required">*</span></label>
                    <input
                      type="date"
                      className="form-input"
                      value={form.tripToDate}
                      min={form.tripFromDate || todayIsoLocal}
                      onChange={e => setForm({ ...form, tripToDate: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Timing <span className="required">*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. 09:30 AM - 06:00 PM"
                    value={form.tripTiming}
                    onChange={e => setForm({ ...form, tripTiming: e.target.value })}
                    required
                  />
                </div>
              </div>
            )}

            {/* ── LIVE SELFIE CAPTURE SECTION (NO UPLOAD — EYE BLINK REQUIRED) ── */}
            <div className="form-group" style={{ marginTop: 16 }}>
              <label className="form-label">
                <Camera size={14} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                Live Visitor Selfie <span className="required">* (Mandatory — Blink Eyes 2 Times to Verify)</span>
              </label>

              <div
                style={{
                  border: '1.5px dashed #cbd5e1',
                  borderRadius: 12,
                  padding: 14,
                  textAlign: 'center',
                  background: '#f8fafc'
                }}
              >
                {cameraActive ? (
                  <div>
                    <div style={{ position: 'relative' }}>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        onLoadedMetadata={() => {
                          if (videoRef.current) {
                            videoRef.current.play().catch(() => {})
                          }
                        }}
                        style={{ width: '100%', maxHeight: 240, borderRadius: 8, objectFit: 'cover', background: '#000' }}
                      />
                      <div style={{
                        position: 'absolute',
                        bottom: 8,
                        left: 8,
                        right: 8,
                        background: blinkStatus.verified ? 'rgba(5, 150, 105, 0.92)' : 'rgba(15, 23, 42, 0.85)',
                        color: '#ffffff',
                        borderRadius: 8,
                        padding: '7px 10px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8
                      }}>
                        <span style={{ textAlign: 'left' }}>
                          {blinkStatus.message || 'Blink eyes or gently move face…'}
                        </span>
                        <span style={{
                          background: (blinkStatus.blinkCount > 0 || (blinkStatus.movementProgress || 0) >= 60) ? '#10b981' : '#334155',
                          color: '#ffffff',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: '0.7rem',
                          whiteSpace: 'nowrap'
                        }}>
                          Move: {blinkStatus.movementProgress || 0}% • Blinks: {blinkStatus.blinkCount}/{blinkStatus.requiredBlinks}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
                      <div style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: 8,
                        background: '#fffbeb',
                        border: '1px solid #fde68a',
                        color: '#92400e',
                        fontSize: '0.76rem',
                        fontWeight: 700
                      }}>
                        Blink 2 times slowly — auto-captures on verification
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={stopCamera}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : activePhoto ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <div style={{ position: 'relative' }}>
                      <img
                        src={activePhoto}
                        alt="Visitor"
                        style={{ width: 100, height: 100, borderRadius: '50%', objectFit: 'cover', border: '3px solid #10b981' }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          right: 0,
                          background: '#10b981',
                          color: '#fff',
                          borderRadius: '50%',
                          width: 24,
                          height: 24,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Check size={14} />
                      </span>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 700 }}>
                      Liveness &amp; Selfie Verified
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        setPhoto(null)
                        if (mobile.trim()) {
                          try { localStorage.removeItem(`vms_visitor_photo_${mobile.trim()}`) } catch {}
                        }
                        startCamera()
                      }}
                      style={{ color: '#ef4444' }}
                    >
                      <X size={12} /> Retake Live Selfie
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: '50%',
                        background: '#e2e8f0',
                        color: '#64748b',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <Camera size={26} />
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => startCamera()}
                    >
                      <Camera size={14} /> Take Live Selfie
                    </button>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                      Live camera selfie only &bull; Blink eyes 2 times to verify
                    </span>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-full btn-lg self-kiosk-action-btn"
              disabled={submitting}
              style={{
                background: isInternalTheme
                  ? 'linear-gradient(135deg, #4338ca, #4f46e5)'
                  : 'linear-gradient(135deg, #0f766e, #0284c7)',
                borderColor: 'transparent'
              }}
            >
              {submitting
                ? 'Submitting Request...'
                : isInternalTheme
                  ? 'Submit Internal Visit for Approval'
                  : 'Submit External Visit for Approval'}
            </button>
          </form>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────
          VIEW 4: PENDING APPROVAL SCREEN (WITHOUT APPROVAL NO GATE PASS)
         ──────────────────────────────────────────────────────────── */}
      {step === 'pending' && selectedVisit && (
        <div className="self-kiosk-card animate-in">
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              background: '#fef3c7',
              color: '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px'
            }}
          >
            <Clock4 size={36} />
          </div>

          <h2 className="self-kiosk-h2" style={{ textAlign: 'center', color: '#b45309' }}>
            Approval Pending
          </h2>
          <p className="self-kiosk-desc" style={{ textAlign: 'center' }}>
            Your request to meet <strong>{selectedVisit.employeeName || 'your host'}</strong> has been submitted.
          </p>

          {/* Photo Preview in Pending View */}
          {activePhoto && (
            <div style={{ textAlign: 'center', margin: '10px 0' }}>
              <img
                src={activePhoto}
                alt="Visitor"
                style={{ width: 68, height: 68, borderRadius: '50%', objectFit: 'cover', border: '2px solid #d97706' }}
              />
            </div>
          )}

          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fcd34d',
              borderRadius: 10,
              padding: 16,
              margin: '16px 0',
              fontSize: '0.82rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#92400e', marginBottom: 6 }}>
              <AlertCircle size={15} />
              Gate Pass will be generated once approved
            </div>
            <p style={{ margin: '0 0 10px', color: '#78350f', lineHeight: 1.4 }}>
              An instant notification email has been dispatched to the host. As soon as the host approves your request, your active QR Gate Pass will appear right here and will also be emailed to you.
            </p>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', color: '#451a03' }}>
              <tbody>
                <tr><td style={{ padding: '3px 0', fontWeight: 600 }}>Request ID:</td><td style={{ fontFamily: 'monospace' }}>#{selectedVisit.id}</td></tr>
                <tr><td style={{ padding: '3px 0', fontWeight: 600 }}>Visitor:</td><td>{selectedVisit.visitorName}</td></tr>
                <tr><td style={{ padding: '3px 0', fontWeight: 600 }}>Host Person:</td><td>{selectedVisit.employeeName || 'Staff Member'}</td></tr>
                <tr><td style={{ padding: '3px 0', fontWeight: 600 }}>Time:</td><td>{formatVisitDate(selectedVisit.scheduledAt)}</td></tr>
                <tr><td style={{ padding: '3px 0', fontWeight: 600 }}>Status:</td><td><span style={{ background: '#fef3c7', color: '#b45309', fontWeight: 800, padding: '2px 6px', borderRadius: 4 }}>PENDING APPROVAL</span></td></tr>
              </tbody>
            </table>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-full btn-lg"
            onClick={handleRefreshVisitStatus}
            disabled={refreshingStatus}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <RefreshCw size={15} className={refreshingStatus ? 'spin' : ''} />
            {refreshingStatus ? 'Checking Status...' : 'Check Approval Status'}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-full"
            style={{ marginTop: 8 }}
            onClick={goToVisitsList}
          >
            <ArrowLeft size={14} /> Back to My Visits
          </button>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────
          VIEW 5: ACTIVE APPROVED DIGITAL GATE PASS (WITH QR)
         ──────────────────────────────────────────────────────────── */}
      {step === 'pass' && selectedVisit && (() => {
        const st = (selectedVisit.status || '').toLowerCase()
        const visSt = (selectedVisit.visitorStatus || '').toLowerCase()
        const isPending = st === 'pending'
        const isApproved = st === 'approved'
        const isCheckedOut = !isPending && !isApproved && (visSt === 'out' || st === 'out' || !!selectedVisit.checkOutTime)
        const isCheckedIn = !isPending && !isApproved && !isCheckedOut && (visSt === 'in' || st === 'done' || st === 'arrived' || st === 'completed')
        const badgeCode = selectedVisit.badgeId || selectedVisit.badge_id || `#VMS-PASS-${String(selectedVisit.id).padStart(5, '0')}`
        const passPhoto = selectedVisit.photoUrl ||
          selectedVisit.photoBase64 ||
          activePhoto ||
          (selectedVisit.visitorMobile && localStorage.getItem(`vms_visitor_photo_${selectedVisit.visitorMobile}`)) ||
          (mobile && localStorage.getItem(`vms_visitor_photo_${mobile.trim()}`)) ||
          null

        const fmtTime = (dt) => {
          if (!dt) return ''
          try {
            return new Date(dt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
          } catch {
            return ''
          }
        }

        return (
          <div className="badge-print-wrapper animate-in" style={{ padding: '4px 0 24px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>

            {/* ── REALISTIC CORPORATE ID CARD (MATCHES /visitor-badge LAYOUT) ── */}
            <div
              id="printable-gate-pass"
              className="visitor-badge"
              style={{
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
              }}
            >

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

              {/* Top Header Strip with Company Logo and Name */}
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
                  boxShadow: isCheckedOut ? '0 2px 6px rgba(220,38,38,0.3)' : '0 2px 6px rgba(5,150,105,0.3)',
                  whiteSpace: 'nowrap'
                }}>
                  {isCheckedOut ? 'CHECKED OUT' : isCheckedIn ? 'CHECKED IN' : 'APPROVED'}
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
                  {passPhoto ? (
                    <img
                      src={passPhoto}
                      alt={selectedVisit.visitorName || 'Visitor'}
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
                    <CheckCircle2 size={10} /> {isCheckedOut ? 'Visit Closed' : 'Verified Entry'}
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
                        CHECKED OUT {selectedVisit.checkOutTime ? `• ${fmtTime(selectedVisit.checkOutTime)}` : ''}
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
                        CHECKED IN {selectedVisit.checkInTime ? `• ${fmtTime(selectedVisit.checkInTime)}` : ''}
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
                  {selectedVisit.visitorName || '—'}
                </h2>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                  <Building2 size={13} />
                  {selectedVisit.visitorCompany || 'Visitor / Guest'}
                </div>
                <div style={{ marginTop: 6, display: 'flex', justifyContent: 'center' }}>
                  <VisitorCategoryBadge category={selectedVisit.visitorCategory} size="xs" />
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
                    {badgeCode}
                  </span>
                </div>
              </div>

              {/* Detailed Card Table */}
              <div style={{ padding: '4px 20px 12px', textAlign: 'left' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <tbody>
                    {(selectedVisit.visitorMobile || mobile) && (
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600, width: 105 }}>Mobile No:</td>
                        <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 700, textAlign: 'right' }}>
                          +91 {selectedVisit.visitorMobile || mobile}
                        </td>
                      </tr>
                    )}
                    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600, width: 105 }}>
                        {selectedVisit.checkInTime ? 'Check-In Time:' : 'Scheduled Time:'}
                      </td>
                      <td style={{ padding: '5px 0', color: '#059669', fontWeight: 800, textAlign: 'right' }}>
                        <Clock size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                        {formatVisitDate(selectedVisit.checkInTime || selectedVisit.scheduledAt)}
                      </td>
                    </tr>
                    {selectedVisit.checkOutTime && (
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Check-Out Time:</td>
                        <td style={{ padding: '5px 0', color: '#dc2626', fontWeight: 800, textAlign: 'right' }}>
                          <Clock size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                          {formatVisitDate(selectedVisit.checkOutTime)}
                        </td>
                      </tr>
                    )}
                    {selectedVisit.durationText && (
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Stay Duration:</td>
                        <td style={{ padding: '5px 0', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>
                          {selectedVisit.durationText}
                        </td>
                      </tr>
                    )}
                    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Host / Staff:</td>
                      <td style={{ padding: '5px 0', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>
                        {selectedVisit.employeeName || '—'}
                      </td>
                    </tr>
                    {selectedVisit.branchName && (
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Branch / Gate:</td>
                        <td style={{ padding: '5px 0', color: '#3730a3', fontWeight: 700, textAlign: 'right' }}>
                          {selectedVisit.branchName}
                        </td>
                      </tr>
                    )}
                    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Purpose:</td>
                      <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 600, textAlign: 'right' }}>
                        {selectedVisit.purpose || 'Meeting'}
                      </td>
                    </tr>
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
            <div className="no-print" style={{ display: 'flex', gap: 10, marginTop: 22, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.print()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 24px', fontWeight: 700, borderRadius: 8, background: '#059669', borderColor: '#059669' }}
              >
                <Printer size={16} /> Print Gate Pass
              </button>
              {visitorSession && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={goToVisitsList}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px', fontWeight: 700, borderRadius: 8 }}
                >
                  Back to My Visits
                </button>
              )}
            </div>
          </div>
        )
      })()}

        {/* Footer copyright */}
        <div className="self-kiosk-footer">
          Powered by {companyName}
        </div>
      </div>
    </div>
  )
}
