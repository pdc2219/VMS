export const APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '')

export function appAssetUrl(path) {
  const raw = String(path || '').trim()
  if (!raw) return ''
  if (/^(data:|https?:\/\/|blob:)/i.test(raw)) return raw
  const clean = raw.replace(/^\/+/, '')
  if (APP_BASE && `/${clean}`.toLowerCase().startsWith(`${APP_BASE.toLowerCase()}/`)) {
    return `/${clean}`
  }
  return `${APP_BASE}/${clean}`
}

export function appRouteUrl(path) {
  const clean = String(path || '').replace(/^\/+/, '')
  return `${APP_BASE}/${clean}`
}

export function getAppPathname() {
  const p = (typeof window !== 'undefined' ? window.location.pathname : '/') || '/'
  if (APP_BASE && p.toLowerCase().startsWith(APP_BASE.toLowerCase())) {
    const rest = p.slice(APP_BASE.length)
    return rest ? (rest.startsWith('/') ? rest : `/${rest}`) : '/'
  }
  return p
}
