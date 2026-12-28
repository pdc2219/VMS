import { useState, useEffect } from 'react'
import { Building2, ShieldCheck, FileText, Share2, X } from 'lucide-react'
import NewAppointmentModal from './NewAppointmentModal'
import ShareInviteModal from './ShareInviteModal'

export default function VisitorModuleModal({
  isOpen,
  onClose,
  category = 'External',
  defaultEmployee = null,
  allowHostSelect = false,
  scheduleOnly = true,
  autoApprove = false,
  onAppointmentSuccess = null
}) {
  const [activeTab, setActiveTab] = useState('form') // 'form' | 'share'
  const isInternal = String(category || '').toLowerCase() === 'internal'
  const label = isInternal ? 'Fujifilm Overseas Visitor' : 'External Visitor'
  const accent = isInternal ? '#4338ca' : '#0f766e'

  useEffect(() => {
    if (isOpen) {
      setActiveTab('form')
    }
  }, [isOpen, category])

  if (!isOpen) return null

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal animate-in"
        style={{
          maxWidth: 640,
          width: '95%',
          maxHeight: '92vh',
          overflowY: 'auto',
          borderRadius: 14,
          padding: 0,
          border: `1.5px solid ${isInternal ? '#c7d2fe' : '#99f6e4'}`
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Clean Module Header */}
        <div
          style={{
            padding: '15px 20px',
            borderBottom: `1.5px solid ${isInternal ? '#c7d2fe' : '#99f6e4'}`,
            background: isInternal
              ? 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)'
              : 'linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: accent,
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              {isInternal ? <ShieldCheck size={19} /> : <Building2 size={19} />}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                {label}
              </h3>
              <p style={{ margin: 0, fontSize: '0.74rem', color: isInternal ? '#3730a3' : '#115e59' }}>
                {isInternal
                  ? 'Fujifilm overseas visitor scheduled visit & shareable link'
                  : 'External guest / client / vendor registration & shareable link'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              color: '#475569',
              background: 'rgba(255,255,255,0.8)',
              border: 'none',
              width: 32,
              height: 32,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 8
            }}
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* 2-Tab Bar: Tab 1 = Form, Tab 2 = Shareable Link */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          padding: '12px 20px',
          background: '#f8fafc',
          borderBottom: '1px solid #e2e8f0'
        }}>
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            style={{
              padding: '9px 14px',
              borderRadius: 9,
              border: activeTab === 'form' ? `2px solid ${accent}` : '1.5px solid #cbd5e1',
              background: activeTab === 'form' ? '#ffffff' : 'transparent',
              color: activeTab === 'form' ? accent : '#475569',
              fontSize: '0.84rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              boxShadow: activeTab === 'form' ? '0 2px 6px rgba(15,23,42,0.08)' : 'none'
            }}
          >
            <FileText size={15} /> Form
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('share')}
            style={{
              padding: '9px 14px',
              borderRadius: 9,
              border: activeTab === 'share' ? '2px solid #ea580c' : '1.5px solid #cbd5e1',
              background: activeTab === 'share' ? '#ffffff' : 'transparent',
              color: activeTab === 'share' ? '#c2410c' : '#475569',
              fontSize: '0.84rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              boxShadow: activeTab === 'share' ? '0 2px 6px rgba(234,88,12,0.12)' : 'none'
            }}
          >
            <Share2 size={15} /> Shareable Link
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'form' ? (
          <NewAppointmentModal
            embedded={true}
            isOpen={isOpen}
            onClose={onClose}
            defaultEmployee={defaultEmployee}
            scheduleOnly={scheduleOnly}
            lockedCategory={isInternal ? 'Internal' : 'External'}
            autoApprove={autoApprove}
            onSuccess={(apt) => {
              if (onAppointmentSuccess) onAppointmentSuccess(apt)
            }}
          />
        ) : (
          <div style={{ padding: '18px 20px' }}>
            <ShareInviteModal
              embedded={true}
              isOpen={isOpen}
              onClose={onClose}
              employee={defaultEmployee}
              allowHostSelect={allowHostSelect}
              lockedCategory={isInternal ? 'Internal' : 'External'}
            />
          </div>
        )}
      </div>
    </div>
  )
}
