import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { QrCode, Printer, ArrowLeft, MapPin } from 'lucide-react'
import QRCode from 'qrcode'
import { useBranding } from '../utils/branding'
import { appAssetUrl, appRouteUrl } from '../utils/appPath'
import { branchesApi, invitesApi } from '../api/client'

export default function QrStandee() {
  const navigate = useNavigate()
  const { companyName, companyLogo } = useBranding()
  const role = localStorage.getItem('vms_role') || 'reception'
  const isAdmin = role === 'admin'

  const [qrUrl, setQrUrl] = useState('')
  const [branches, setBranches] = useState([])
  const [selectedBranchId, setSelectedBranchId] = useState(() => {
    if (!isAdmin) {
      return localStorage.getItem('vms_branch_id') || ''
    }
    return ''
  })
  const [branchName, setBranchName] = useState(() => (!isAdmin ? (localStorage.getItem('vms_branch_name') || '') : ''))

  useEffect(() => {
    if (isAdmin) {
      branchesApi.getAll()
        .then(r => {
          const active = (r.data || []).filter(b => b.isActive !== false)
          setBranches(active)
          if (active.length > 0) {
            const def = active.find(b => (b.name || '').trim().toLowerCase() === 'ho common') || active[0]
            setSelectedBranchId(String(def.id))
            setBranchName(def.name || '')
          }
        })
        .catch(() => setBranches([]))
    }
  }, [isAdmin])

  useEffect(() => {
    if (isAdmin && branches.length > 0) {
      const match = branches.find(b => String(b.id) === String(selectedBranchId))
      setBranchName(match?.name || '')
    }

    let cancelled = false
    const buildQr = async () => {
      let targetUrl = `${window.location.origin}${appRouteUrl('/scan')}`
      try {
        const res = await invitesApi.getBranchCode(selectedBranchId || undefined)
        const scanCode = res.data?.scanCode
        if (scanCode) {
          targetUrl = `${window.location.origin}${appRouteUrl(`/scan/${scanCode}`)}`
        }
      } catch {
        // Fallback to /scan without branch code if branch token endpoint unavailable
      }

      try {
        const dataUrl = await QRCode.toDataURL(targetUrl, {
          width: 240,
          margin: 2,
          color: {
            dark: '#0f172a',
            light: '#ffffff'
          }
        })
        if (!cancelled) setQrUrl(dataUrl)
      } catch {}
    }

    buildQr()
    return () => { cancelled = true }
  }, [selectedBranchId, isAdmin, branches])

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="standee-standalone-page animate-in">
      
      {/* Non-print Top Action Bar */}
      <div className="standee-toolbar no-print">
        <div className="standee-toolbar-top">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate(isAdmin ? '/admin/dashboard' : '/appointment')}
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </button>

          <div className="standee-actions-group" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {isAdmin && branches.length > 0 && (
              <select
                className="erp-select-sm"
                value={selectedBranchId}
                onChange={e => setSelectedBranchId(e.target.value)}
                title="Select Branch for QR Standee"
              >
                {branches.map(b => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name} {b.code ? `(${b.code})` : ''}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint}>
              <Printer size={14} /> Print QR
            </button>
          </div>
        </div>

      </div>

      {/* Main Standee Printable Poster Card */}
      <div className="standee-poster-wrapper">
        <div className="standee-poster-card" id="printable-standee">
          
          {/* Header */}
          <div className="standee-header">
            <img
              src={companyLogo}
              alt={companyName}
              style={{ height: 42, width: 'auto', maxWidth: 190, objectFit: 'contain', margin: '0 auto 8px', display: 'block' }}
              onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
            />
            <h1 className="standee-company-title">{companyName}</h1>
            {branchName && (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                marginTop: 6,
                padding: '3px 12px',
                borderRadius: 999,
                background: '#eef2ff',
                color: '#3730a3',
                border: '1px solid #c7d2fe',
                fontSize: '0.78rem',
                fontWeight: 800
              }}>
                <MapPin size={12} /> {branchName}
              </div>
            )}
          </div>

          {/* QR Display */}
          <div className="standee-qr-frame">
            {qrUrl ? (
              <img src={qrUrl} alt="Touchless Check-In QR" className="standee-qr-image" width={240} height={240} />
            ) : (
              <div style={{ width: 260, height: 260, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <QrCode size={48} color="#94a3b8" />
              </div>
            )}
            <div className="standee-scan-caption">
              <span>SCAN WITH PHONE CAMERA</span>
            </div>
          </div>

          {/* 3 Steps Guide */}
          <div className="standee-steps-row">
            <div className="standee-step">
              <div className="s-step-num">1</div>
              <div className="s-step-text">
                <strong>Scan QR Code</strong>
                <span>Open your camera or QR app</span>
              </div>
            </div>

            <div className="standee-step">
              <div className="s-step-num">2</div>
              <div className="s-step-text">
                <strong>Enter Mobile No</strong>
                <span>Auto-fills returning visitors</span>
              </div>
            </div>

            <div className="standee-step">
              <div className="s-step-num">3</div>
              <div className="s-step-text">
                <strong>Get Digital Pass</strong>
                <span>Show pass at desk to enter</span>
              </div>
            </div>
          </div>

        </div>
      </div>

    </div>
  )
}
