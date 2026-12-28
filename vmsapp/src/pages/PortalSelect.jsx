import { Link } from 'react-router-dom'
import {
  UserCheck, ArrowRight,
  CheckCircle, Briefcase
} from 'lucide-react'
import { useBranding } from '../utils/branding'
import { appAssetUrl } from '../utils/appPath'

export default function PortalSelect() {
  const { companyName, companyLogo } = useBranding()

  return (
    <div className="portal-select-wrapper animate-in" style={{ minHeight: '100vh', background: '#f8fafc', padding: '36px 16px 60px' }}>
      <div className="portal-select-container" style={{ maxWidth: 800, margin: '0 auto' }}>
        
        {/* Brand Header: Big FUJIFILM Logo and Title in ONE ROW */}
        <div className="portal-select-header" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 'clamp(12px, 2.5vw, 24px)',
          marginBottom: 36,
          flexDirection: 'row',
          flexWrap: 'wrap',
          textAlign: 'center'
        }}>
          <img
            src={companyLogo}
            alt={companyName}
            style={{
              height: 'clamp(38px, 5.5vw, 56px)',
              width: 'auto',
              maxWidth: 280,
              objectFit: 'contain',
              display: 'block'
            }}
            onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
          />
          <div style={{
            width: 2.5,
            height: 'clamp(28px, 4.5vw, 42px)',
            background: '#cbd5e1',
            borderRadius: 2,
            display: 'inline-block'
          }} />
          <div style={{ textAlign: 'left' }}>
            <h1 className="portal-select-title" style={{
              fontSize: 'clamp(1.3rem, 3.2vw, 2rem)',
              fontWeight: 800,
              color: '#09090b',
              margin: 0,
              letterSpacing: '-0.02em',
              lineHeight: 1.15
            }}>
              {companyName}
            </h1>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', marginTop: 2 }}>
              Visitor Management System
            </div>
          </div>
        </div>

        {/* 2 Authorized Portals Grid (Reception Desk & Host Employee) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
          
          {/* 1. RECEPTION COUNTER */}
          <div style={{ background: '#ffffff', borderRadius: 14, border: '2px solid #10b981', padding: '24px 20px', display: 'flex', flexDirection: 'column', boxShadow: '0 8px 20px rgba(16,185,129,0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <UserCheck size={22} />
              </div>
              <span style={{ background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', fontSize: '0.68rem', fontWeight: 800, padding: '3px 8px', borderRadius: 999, textTransform: 'uppercase' }}>
                Front Desk
              </span>
            </div>
            
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>Reception Desk</h2>
            <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 16px', lineHeight: 1.5, flex: 1 }}>
              For front desk operators. Issue gate passes, token check-in, counter photo capture, print physical badges, and checkout.
            </p>

            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 20px', fontSize: '0.78rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle size={13} color="#10b981" /> Express Gate Pass Verification</li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle size={13} color="#10b981" /> Live Counter Webcam Photo</li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle size={13} color="#10b981" /> Fast Checkout &amp; Visitor Register</li>
            </ul>

            <Link to="/reception/login" style={{ width: '100%', height: 42, background: '#059669', color: '#fff', fontWeight: 700, borderRadius: 8, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: '0.88rem' }}>
              Receptionist Sign In <ArrowRight size={14} />
            </Link>
          </div>

          {/* 2. HOST EMPLOYEE PORTAL */}
          <div style={{ background: '#ffffff', borderRadius: 14, border: '1px solid #e2e8f0', padding: '24px 20px', display: 'flex', flexDirection: 'column', boxShadow: '0 4px 12px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Briefcase size={22} />
              </div>
              <span style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.68rem', fontWeight: 800, padding: '3px 8px', borderRadius: 999, textTransform: 'uppercase' }}>
                Host Staff
              </span>
            </div>
            
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>Host Employee</h2>
            <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 16px', lineHeight: 1.5, flex: 1 }}>
              For company employees &amp; staff. Approve or decline incoming visitor requests, manage meeting schedules, and invite guests.
            </p>

            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 20px', fontSize: '0.78rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle size={13} color="#2563eb" /> One-Click Visit Approvals</li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle size={13} color="#2563eb" /> Meeting Schedule &amp; History</li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CheckCircle size={13} color="#2563eb" /> Mobile &amp; Email OTP Login</li>
            </ul>

            <Link to="/employee/login" style={{ width: '100%', height: 42, background: '#2563eb', color: '#fff', fontWeight: 700, borderRadius: 8, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: '0.88rem' }}>
              Employee Sign In <ArrowRight size={14} />
            </Link>
          </div>

        </div>

        {/* Footer info + subtle Admin Login link */}
        <div style={{ textAlign: 'center', marginTop: 36, color: '#94a3b8', fontSize: '0.78rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span>Visitor Management System &bull; Secure Authentication &bull; Powered by {companyName}</span>
          <span>&bull;</span>
          <Link
            to="/admin/login"
            style={{
              color: '#64748b',
              fontWeight: 700,
              textDecoration: 'underline',
              textUnderlineOffset: 3
            }}
          >
            Admin Login
          </Link>
        </div>

      </div>
    </div>
  )
}
