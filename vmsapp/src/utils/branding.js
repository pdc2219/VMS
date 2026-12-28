import { useState, useEffect } from 'react'
import { settingsApi } from '../api/client'
import { appAssetUrl } from './appPath'

const DEFAULT_COMPANY_NAME = 'Visitor Management System'
const DEFAULT_COMPANY_LOGO = appAssetUrl('fujifilm-logo.png')

const NAME_KEY = 'vms_company_name'
const LOGO_KEY = 'vms_company_logo'
const EVENT_NAME = 'vms-branding-updated'

export function getCachedBranding() {
  try {
    const companyName = localStorage.getItem(NAME_KEY)?.trim() || DEFAULT_COMPANY_NAME
    const rawLogo = localStorage.getItem(LOGO_KEY)?.trim()
    const companyLogo = rawLogo ? appAssetUrl(rawLogo) : DEFAULT_COMPANY_LOGO
    return { companyName, companyLogo }
  } catch {
    return { companyName: DEFAULT_COMPANY_NAME, companyLogo: DEFAULT_COMPANY_LOGO }
  }
}

export function broadcastBrandingUpdate(companyName, companyLogo) {
  const cleanName = (companyName || '').trim() || DEFAULT_COMPANY_NAME
  const cleanLogo = (companyLogo || '').trim() ? appAssetUrl(companyLogo) : DEFAULT_COMPANY_LOGO

  try {
    if ((companyName || '').trim()) {
      localStorage.setItem(NAME_KEY, cleanName)
    } else {
      localStorage.removeItem(NAME_KEY)
    }
    if ((companyLogo || '').trim()) {
      localStorage.setItem(LOGO_KEY, cleanLogo)
    } else {
      localStorage.removeItem(LOGO_KEY)
    }
  } catch {}

  try {
    document.title = cleanName === DEFAULT_COMPANY_NAME
      ? DEFAULT_COMPANY_NAME
      : `${cleanName} — Visitor Management System`
  } catch {}

  try {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, {
      detail: { companyName: cleanName, companyLogo: cleanLogo }
    }))
  } catch {}
}

export function useBranding() {
  const [branding, setBranding] = useState(getCachedBranding)

  useEffect(() => {
    let active = true

    const handleLocalUpdate = (e) => {
      if (!active) return
      const next = e?.detail || getCachedBranding()
      setBranding({
        companyName: (next.companyName || '').trim() || DEFAULT_COMPANY_NAME,
        companyLogo: (next.companyLogo || '').trim() ? appAssetUrl(next.companyLogo) : DEFAULT_COMPANY_LOGO
      })
    }

    const handleStorage = (e) => {
      if (e.key === NAME_KEY || e.key === LOGO_KEY) {
        handleLocalUpdate({ detail: getCachedBranding() })
      }
    }

    window.addEventListener(EVENT_NAME, handleLocalUpdate)
    window.addEventListener('storage', handleStorage)

    settingsApi.getAll()
      .then(res => {
        if (!active) return
        const map = {}
        ;(res.data || []).forEach(s => {
          map[s.key] = s.value || ''
        })
        broadcastBrandingUpdate(map.company_name, map.company_logo)
      })
      .catch(() => {})

    return () => {
      active = false
      window.removeEventListener(EVENT_NAME, handleLocalUpdate)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  return branding
}
