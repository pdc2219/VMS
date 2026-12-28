import { useEffect, useState, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Loader2, QrCode, AlertCircle, RefreshCw } from 'lucide-react'
import { invitesApi } from '../api/client'

/**
 * Standee QR Scan Gateway (/scan or /scan/:branchCode)
 * Generates a fresh single-use encrypted session link upon scan
 * and immediately redirects to /v/{encryptedCode}.
 */
export default function ScanEntry() {
  const navigate = useNavigate()
  const { branchCode } = useParams()
  const [searchParams] = useSearchParams()
  const [error, setError] = useState('')
  const [errorDetail, setErrorDetail] = useState('')
  const startedRef = useRef(false)

  const resolvedBranchCode = branchCode || searchParams.get('b') || ''

  const initScan = () => {
    setError('')
    setErrorDetail('')
    invitesApi.kioskScan(resolvedBranchCode)
      .then(res => {
        const code = res.data?.encryptedCode
        if (code) {
          try {
            sessionStorage.setItem('vms_active_invite_code', code)
          } catch {}
          navigate(`/v/${code}`, { replace: true })
        } else {
          setError('Could not initialize secure check-in session.')
        }
      })
      .catch(err => {
        const status = err.response?.status
        const serverMsg = err.response?.data?.message || err.message || ''
        if (status === 404) {
          setError('Check-in API endpoint not found (404). Please upload the latest backend build to the API server.')
        } else if (status >= 500) {
          setError('Check-in server encountered an error while starting your QR session.')
        } else {
          setError('Unable to reach check-in server. Please try scanning again or contact Reception.')
        }
        if (serverMsg) {
          setErrorDetail(`${status ? `HTTP ${status}: ` : ''}${serverMsg}`)
        }
      })
  }

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    initScan()
  }, [])

  return (
    <div style={{
      minHeight: '100vh',
      background: '#f8fafc',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20
    }}>
      <div style={{
        maxWidth: 420,
        width: '100%',
        background: '#ffffff',
        border: '1.5px solid #e2e8f0',
        borderRadius: 16,
        padding: '32px 24px',
        textAlign: 'center',
        boxShadow: '0 10px 25px rgba(0,0,0,0.06)'
      }}>
        {error ? (
          <>
            <AlertCircle size={40} color="#dc2626" style={{ margin: '0 auto 12px' }} />
            <h2 style={{ margin: '0 0 8px', fontSize: '1.1rem', fontWeight: 800, color: '#991b1b' }}>
              QR Session Error
            </h2>
            <p style={{ margin: '0 0 10px', fontSize: '0.84rem', color: '#475569' }}>{error}</p>
            {errorDetail && (
              <div style={{
                margin: '0 0 16px',
                padding: '8px 10px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 8,
                fontSize: '0.72rem',
                color: '#991b1b',
                fontFamily: 'monospace',
                wordBreak: 'break-word'
              }}>
                {errorDetail}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={initScan}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <RefreshCw size={14} /> Retry Scan
            </button>
          </>
        ) : (
          <>
            <div style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: '#eff6ff',
              color: '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px'
            }}>
              <QrCode size={28} />
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
              Starting Secure Check-In...
            </h2>
            <p style={{ margin: '0 0 16px', fontSize: '0.82rem', color: '#64748b' }}>
              Generating your encrypted secure visitor session.
            </p>
            <Loader2 size={24} className="spin" color="#2563eb" style={{ margin: '0 auto' }} />
          </>
        )}
      </div>
    </div>
  )
}
