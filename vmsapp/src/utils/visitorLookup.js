import { visitorsApi, appointmentsApi } from '../api/client'

/**
 * Extracts visitor email stored inside appointment notes tag `[Email: ...]`.
 */
export function extractEmailFromNotes(notes) {
  if (!notes || typeof notes !== 'string') return ''
  const match = notes.match(/\[Email:\s*([^\]]+)\]/i)
  return match ? match[1].trim() : ''
}

function normalizeTenDigits(val) {
  const digits = String(val || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : digits
}

/**
 * Looks up an already-registered visitor across Visitors check-in history and Appointments
 * by exact 10-digit mobile number and returns consolidated profile details.
 */
export async function lookupVisitorByMobile(rawMobile) {
  const clean = normalizeTenDigits(rawMobile)
  if (clean.length !== 10) return null

  const [visRes, apptRes] = await Promise.allSettled([
    visitorsApi.search(clean),
    appointmentsApi.getByMobile(clean)
  ])

  const visitors = visRes.status === 'fulfilled'
    ? (Array.isArray(visRes.value?.data) ? visRes.value.data : (visRes.value?.data?.visitors || []))
    : []
  const appointments = apptRes.status === 'fulfilled'
    ? (Array.isArray(apptRes.value?.data) ? apptRes.value.data : (apptRes.value?.data?.appointments || []))
    : []

  const exactVisitors = visitors.filter(v => normalizeTenDigits(v?.mobile) === clean)
  const exactAppts = appointments.filter(a => normalizeTenDigits(a?.visitorMobile) === clean)

  const latestVisitor = exactVisitors[0] || null
  const latestAppt = exactAppts[0] || null

  const apptWithEmail = exactAppts.find(a => a?.visitorEmail || extractEmailFromNotes(a?.notes)) || latestAppt
  const apptWithCompany = exactAppts.find(a => (a?.visitorCompany || '').trim()) || latestAppt
  const visitorWithCompany = exactVisitors.find(v => (v?.company || '').trim()) || latestVisitor

  const visitorName = (latestVisitor?.name || latestAppt?.visitorName || '').trim()
  const visitorEmail = (apptWithEmail?.visitorEmail || extractEmailFromNotes(apptWithEmail?.notes) || '').trim()
  const visitorCompany = (visitorWithCompany?.company || apptWithCompany?.visitorCompany || '').trim()
  const photoBase64 = (
    exactVisitors.find(v => (v?.photoBase64 || '').trim())?.photoBase64 ||
    exactAppts.find(a => (a?.photoBase64 || '').trim())?.photoBase64 ||
    ''
  ).trim()
  const purpose = (latestVisitor?.purpose || latestAppt?.purpose || '').trim()
  const branchId = latestVisitor?.branchId || latestAppt?.branchId || null

  if (!visitorName && !visitorEmail && !visitorCompany) {
    return { found: false, mobile: clean }
  }

  return {
    found: true,
    mobile: clean,
    visitorName,
    visitorEmail,
    visitorCompany,
    photoBase64,
    purpose,
    branchId,
    visitsCount: exactVisitors.length,
    appointmentsCount: exactAppts.length
  }
}
