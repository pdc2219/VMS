import axios from 'axios'
import { appRouteUrl, getAppPathname } from '../utils/appPath'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' }
})

// Attach JWT token to every request & rewrite PUT to POST for Plesk ModSecurity compatibility
api.interceptors.request.use(config => {
  const method = (config.method || 'get').toLowerCase()
  if (method === 'put') {
    config.method = 'post'
  }
  if (config.method === 'post' && config.data === undefined) {
    config.data = {}
  }
  const token = localStorage.getItem('vms_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Handle 401 — redirect to admin login
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('vms_token')
      const appPath = getAppPathname()
      if (appPath.startsWith('/admin') && !appPath.includes('/admin/login')) {
        window.location.href = appRouteUrl('/admin/login')
      }
    }
    return Promise.reject(err)
  }
)

// ── VISITORS ──────────────────────────────────────────────────
export const visitorsApi = {
  checkIn: data => api.post('/visitors/checkin', data),
  checkOut: id => api.post(`/visitors/${id}/checkout`, {}),
  today: (params) => api.get('/visitors/today', { params }),
  getToday: (params) => api.get('/visitors/today', { params }),
  search: (q, params) => api.get('/visitors/search', { params: { q, ...(params || {}) } }),
  getAll: (params) => api.get('/visitors', { params }),
  getBadge: id => api.get(`/visitors/${id}/badge`),
  resolveBadge: code => api.get(`/visitors/resolve-badge/${code}`),
  overdue: (params) => api.get('/visitors/overdue', { params }),
  extend: (id, extendMinutes = 30) => api.post(`/visitors/${id}/extend`, { extendMinutes }),
  resolveMeetingAction: code => api.get(`/visitors/resolve-meeting-action/${code}`),
  updatePhoto: (id, photoBase64) => api.post(`/visitors/${id}/photo`, { photoBase64 }),
  exportCsv: (params) => {
    const query = typeof params === 'string' ? { date: params } : (params || {})
    return api.get('/visitors/export/csv', { params: query, responseType: 'blob' })
  },
  dashboard: (params) => api.get('/visitors/dashboard', { params }),
}

// ── EMPLOYEES ─────────────────────────────────────────────────
export const employeesApi = {
  getAll: (search, branchId) => api.get('/employees', { params: { search: search || undefined, branchId: branchId || undefined } }),
  getById: id => api.get(`/employees/${id}`),
  create: data => api.post('/employees', data),
  bulkImport: rows => api.post('/employees/bulk-import', { rows }),
  update: (id, data) => api.post(`/employees/${id}/update`, data),
  delete: id => api.post(`/employees/${id}/delete`, {}),
}

// ── APPOINTMENTS ──────────────────────────────────────────────
export const appointmentsApi = {
  getAll: (params) => api.get('/appointments', { params }),
  getById: (id) => api.get(`/appointments/${id}`),
  getByMobile: (mobile) => api.get(`/appointments/by-mobile/${mobile}`),
  resolvePass: (code) => api.get(`/appointments/resolve-pass/${code}`),
  resolveQuickApprove: (code) => api.get(`/appointments/resolve-qa/${code}`),
  create: data => api.post('/appointments', data),
  updateStatus: (id, status) => api.post(`/appointments/${id}/status`, { status }),
  updatePhoto: (id, photoBase64) => api.post(`/appointments/${id}/photo`, { photoBase64 }),
  approve: (id) => api.post(`/appointments/${id}/approve`, {}),
  reject: (id) => api.post(`/appointments/${id}/reject`, {}),
  cancel: id => api.post(`/appointments/${id}/cancel`, {}),
}

// ── AUTH / OTP ────────────────────────────────────────────────
export const authApi = {
  login: data => api.post('/auth/login', data),
  sendOtp: (mobile, email, forVisitor = false) => api.post('/auth/otp/send', { mobile, email, forVisitor }),
  verifyOtp: (mobile, otp) => api.post('/auth/otp/verify', { mobile, otp }),
  changePassword: data => api.post('/auth/change-password', data),
}

// ── INVITE SHARE LINKS ────────────────────────────────────────
export const invitesApi = {
  create: data => api.post('/invites', data),
  kioskScan: (branchCode) => api.get(`/invites/kiosk-scan`, { params: { t: Date.now(), ...(branchCode ? { b: branchCode } : {}) } }),
  getBranchCode: (branchId) => api.get('/invites/branch-code', { params: branchId ? { branchId } : {} }),
  getByToken: token => api.get(`/invites/${token}`),
  getByEmployee: employeeId => api.get(`/invites/by-employee/${employeeId}`),
  getRecent: () => api.get('/invites/recent'),
}

// ── SETTINGS ──────────────────────────────────────────────────
export const settingsApi = {
  getAll: () => api.get('/settings'),
  get: key => api.get(`/settings/${key}`),
  update: (key, value) => api.post(`/settings/${key}`, { key, value }),
  bulkUpdate: items => api.post('/settings/bulk', items),
  getEmailSettings: () => api.get('/settings/email'),
  updateEmailSettings: data => api.post('/settings/email', data),
  getExpirySettings: () => api.get('/settings/expiry'),
  updateExpirySettings: data => api.post('/settings/expiry', data),
  testEmail: to => api.post('/settings/test-email', { to }),
}

// ── BRANCHES ──────────────────────────────────────────────────
export const branchesApi = {
  getAll: () => api.get('/branches'),
  getById: id => api.get(`/branches/${id}`),
  create: data => api.post('/branches', data),
  update: (id, data) => api.post(`/branches/${id}/update`, data),
  delete: id => api.post(`/branches/${id}/delete`, {}),
}

// ── DEPARTMENTS ───────────────────────────────────────────────
export const departmentsApi = {
  getAll: () => api.get('/departments'),
  getById: id => api.get(`/departments/${id}`),
  create: data => api.post('/departments', data),
  update: (id, data) => api.post(`/departments/${id}/update`, data),
  delete: id => api.post(`/departments/${id}/delete`, {}),
}

// ── USERS ─────────────────────────────────────────────────────
export const usersApi = {
  getAll: () => api.get('/users'),
  getById: id => api.get(`/users/${id}`),
  create: data => api.post('/users', data),
  update: (id, data) => api.post(`/users/${id}/update`, data),
  delete: id => api.post(`/users/${id}/delete`, {}),
  cleanDatabase: () => api.post('/users/clean-database'),
}

export default api
