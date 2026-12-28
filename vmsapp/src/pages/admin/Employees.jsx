import { useState, useEffect, useCallback, useRef } from 'react'
import Swal from 'sweetalert2'
import {
  Users, Search, Plus, Edit2, Trash2, CheckCircle2, XCircle,
  Building2, Mail, Phone, RefreshCw, X, UserPlus, Filter, Download, Upload, MapPin
} from 'lucide-react'
import { employeesApi, departmentsApi, branchesApi } from '../../api/client'
import { useToast } from '../../components/Toast'

export default function Employees() {
  const toast = useToast()
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('ALL')
  const [branchFilter, setBranchFilter] = useState('ALL')
  const [showModal, setShowModal] = useState(false)
  const [editingEmp, setEditingEmp] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [importing, setImporting] = useState(false)
  const importInputRef = useRef(null)

  const [formData, setFormData] = useState({
    name: '',
    department: '',
    branchId: '',
    email: '',
    mobile: '',
    canViewAllReports: false
  })

  // Load Departments & Branches masters to bind with employees
  useEffect(() => {
    departmentsApi.getAll()
      .then(res => setDepartments(res.data || []))
      .catch(err => console.error('Failed to load departments:', err))
    branchesApi.getAll()
      .then(res => setBranches(res.data || []))
      .catch(err => console.error('Failed to load branches:', err))
  }, [])

  const fetchEmployees = useCallback(async () => {
    setLoading(true)
    try {
      const res = await employeesApi.getAll(search)
      setEmployees(res.data || [])
    } catch (err) {
      console.error('Failed to fetch employees:', err)
      toast('Failed to load employees list', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, toast])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchEmployees()
    }, 300)
    return () => clearTimeout(timer)
  }, [fetchEmployees])

  const handleOpenAdd = () => {
    setEditingEmp(null)
    const defaultBranch = branches.find(b => (b.name || '').trim().toLowerCase() === 'ho common') || branches[0]
    setFormData({
      name: '',
      department: '',
      branchId: defaultBranch ? String(defaultBranch.id) : '',
      email: '',
      mobile: '',
      canViewAllReports: false
    })
    setShowModal(true)
  }

  const handleOpenEdit = (emp) => {
    setEditingEmp(emp)
    setFormData({
      name: emp.name || '',
      department: emp.department || '',
      branchId: emp.branchId ? String(emp.branchId) : '',
      email: emp.email || '',
      mobile: emp.mobile || '',
      canViewAllReports: Boolean(emp.canViewAllReports)
    })
    setShowModal(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.department.trim()) {
      toast('Name and Department are required', 'error')
      return
    }
    if (branches.length > 0 && !formData.branchId) {
      toast('Please select a Branch for this employee', 'error')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        ...formData,
        branchId: formData.branchId ? parseInt(formData.branchId, 10) : null,
        canViewAllReports: Boolean(formData.canViewAllReports)
      }
      if (editingEmp) {
        await employeesApi.update(editingEmp.id, payload)
        toast('Employee updated successfully!', 'success')
      } else {
        await employeesApi.create(payload)
        toast('Employee created successfully!', 'success')
      }
      setShowModal(false)
      fetchEmployees()
    } catch (err) {
      console.error(err)
      toast(err.response?.data?.message || 'Action failed. Please try again.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (emp) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      html: `Do you want to delete employee <strong>${emp.name}</strong>?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#475569',
      confirmButtonText: 'Yes, delete!',
      cancelButtonText: 'No, cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      await employeesApi.delete(emp.id)
      Swal.fire({
        title: 'Deleted!',
        text: `Employee "${emp.name}" has been deleted successfully.`,
        icon: 'success',
        timer: 1800,
        showConfirmButton: false
      })
      toast('Employee deleted successfully', 'success')
      fetchEmployees()
    } catch (err) {
      console.error(err)
      Swal.fire({
        title: 'Error!',
        text: err.response?.data?.message || 'Failed to delete employee.',
        icon: 'error'
      })
      toast(err.response?.data?.message || 'Failed to delete employee', 'error')
    }
  }

  const displayedEmployees = employees.filter(emp => {
    if (deptFilter !== 'ALL' && (emp.department || '') !== deptFilter) return false
    if (branchFilter !== 'ALL' && String(emp.branchId || '') !== String(branchFilter)) return false
    return true
  })

  const handleExportCsv = () => {
    if (!displayedEmployees.length) {
      toast('No employee records to export', 'info')
      return
    }

    const headers = ['ID', 'Name', 'Branch', 'Department', 'Email', 'Mobile', 'Special Report Access', 'Status', 'Created At']
    const rows = displayedEmployees.map(emp => [
      emp.id,
      `"${(emp.name || emp.fullName || '').replace(/"/g, '""')}"`,
      `"${(emp.branchName || '').replace(/"/g, '""')}"`,
      `"${(emp.department || '').replace(/"/g, '""')}"`,
      `"${(emp.email || '').replace(/"/g, '""')}"`,
      `"${(emp.mobile || '').replace(/"/g, '""')}"`,
      emp.canViewAllReports ? 'Yes (All Reports)' : 'No (Own Only)',
      emp.isActive ? 'Active' : 'Inactive',
      emp.createdAt ? new Date(emp.createdAt).toLocaleDateString('en-IN') : ''
    ])

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `employees_${deptFilter !== 'ALL' ? deptFilter.toLowerCase().replace(/\s+/g, '_') + '_' : ''}${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast('Employees exported successfully', 'success')
  }

  const handleDownloadOnboardingSheet = () => {
    const headers = ['Name', 'Branch', 'Department', 'Email', 'Mobile', 'CanViewAllReports']
    const defaultBranch = branches.find(b => (b.name || '').trim().toLowerCase() === 'ho common')?.name || 'HO Common'
    const sampleDept1 = departments[0]?.name || 'IT & Infrastructure'
    const sampleDept2 = departments[1]?.name || 'HR & Admin'
    const lines = [
      headers.join(','),
      `"Rahul Verma","${defaultBranch}","${sampleDept1}","rahul.verma@company.com","9876543210","No"`,
      `"Priya Sharma","${defaultBranch}","${sampleDept2}","priya.sharma@company.com","9876501234","Yes"`
    ]
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'Employee_Onboarding_Template.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast('Onboarding Excel/CSV sheet downloaded! Fill it in Excel & import back here.', 'success')
  }

  const parseCsvLines = (text) => {
    const cleanText = String(text || '').replace(/^\uFEFF/, '')
    const rows = []
    let row = []
    let cell = ''
    let inQuotes = false
    for (let i = 0; i < cleanText.length; i++) {
      const ch = cleanText[i]
      if (inQuotes) {
        if (ch === '"' && cleanText[i + 1] === '"') { cell += '"'; i++ }
        else if (ch === '"') { inQuotes = false }
        else { cell += ch }
      } else if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        row.push(cell.trim())
        cell = ''
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && cleanText[i + 1] === '\n') i++
        row.push(cell.trim())
        if (row.some(c => c !== '')) rows.push(row)
        row = []
        cell = ''
      } else {
        cell += ch
      }
    }
    row.push(cell.trim())
    if (row.some(c => c !== '')) rows.push(row)
    return rows
  }

  const handleImportSheet = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setImporting(true)
    try {
      const text = await file.text()
      const matrix = parseCsvLines(text)
      if (matrix.length < 2) {
        toast('CSV file has no employee rows. Download Onboarding Sheet first.', 'warning')
        return
      }

      const headers = matrix[0].map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''))
      const findIdx = (...keys) => headers.findIndex(h => keys.some(k => h === k || h.includes(k)))

      const nameIdx = findIdx('employeename', 'fullname', 'name')
      const branchIdx = findIdx('branch', 'location')
      const deptIdx = findIdx('department', 'dept')
      const emailIdx = findIdx('email', 'mail')
      const mobileIdx = findIdx('mobile', 'phone', 'contact')
      const specialIdx = findIdx('canviewallreports', 'specialreport', 'allreports')

      if (nameIdx < 0) {
        toast('Could not find a "Name" column in CSV header.', 'error')
        return
      }

      const rows = matrix.slice(1).map(cols => {
        const spVal = (specialIdx >= 0 ? cols[specialIdx] : '').toLowerCase()
        return {
          name: cols[nameIdx] || '',
          branch: branchIdx >= 0 ? (cols[branchIdx] || '') : '',
          department: deptIdx >= 0 ? (cols[deptIdx] || '') : '',
          email: emailIdx >= 0 ? (cols[emailIdx] || '') : '',
          mobile: mobileIdx >= 0 ? (cols[mobileIdx] || '') : '',
          canViewAllReports: spVal === 'yes' || spVal === 'true' || spVal === '1'
        }
      }).filter(r => r.name.trim() !== '')

      if (rows.length === 0) {
        toast('No valid employee rows found in the uploaded CSV.', 'warning')
        return
      }

      const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const res = await employeesApi.bulkImport(rows)
      const { createdCount = 0, skippedCount = 0, notes = [] } = res.data || {}
      await Swal.fire({
        title: 'Employee Onboarding Import',
        html: `
          <div style="text-align:left;font-size:0.9rem;line-height:1.5;">
            <p><strong>Created:</strong> ${createdCount} employee(s)</p>
            <p><strong>Skipped:</strong> ${skippedCount} row(s)</p>
            ${notes.length ? `<ul style="margin:8px 0 0;padding-left:18px;font-size:0.8rem;color:#64748b;">${notes.slice(0, 6).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
          </div>
        `,
        icon: createdCount > 0 ? 'success' : 'info'
      })
      fetchEmployees()
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to import employee sheet.', 'error')
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="erp-page-container animate-in">
      {/* ── Sub-header / Page Title ──────────────────────────────── */}
      <div className="erp-page-top-bar">
        <div className="d-flex-align-center">
          <Users size={20} />
          <h2 className="erp-page-heading">Staff Directory</h2>
        </div>
        <span className="erp-count-badge">{displayedEmployees.length} Employees</span>
      </div>

      {/* ── ERP Action Toolbar (Single Line, matches Visitor page) ── */}
      <div className="erp-toolbar">
        <div className="erp-toolbar-left">
          {/* Filter by Branch dropdown */}
          <select
            className="erp-select-sm"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
          >
            <option value="ALL">All Branches</option>
            {branches.filter(b => b.isActive !== false).map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name}
              </option>
            ))}
          </select>

          {/* Filter by Department dropdown */}
          <select
            className="erp-select-sm"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="erp-toolbar-right">
          <div className="erp-search-box-sm">
            <Search size={14} />
            <input
              placeholder="Search by name, email or mobile..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <input
            ref={importInputRef}
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={handleImportSheet}
          />

          <button className="btn btn-toolbar-action" onClick={handleDownloadOnboardingSheet} title="Download Excel-ready Employee Onboarding CSV Template">
            <Download size={14} /> Onboarding Sheet
          </button>

          <button className="btn btn-toolbar-action" onClick={() => importInputRef.current?.click()} disabled={importing} title="Import filled Employee Onboarding CSV">
            <Upload size={14} /> {importing ? 'Importing...' : 'Import CSV'}
          </button>

          <button className="btn btn-toolbar-action" onClick={handleExportCsv} title="Export employees as CSV">
            <Download size={14} /> Export CSV
          </button>

          <button className="btn btn-toolbar-action" onClick={fetchEmployees} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spinner' : ''} /> Refresh
          </button>

          <button className="btn btn-black" onClick={handleOpenAdd}>
            <UserPlus size={14} /> Add Employee
          </button>
        </div>
      </div>

      {/* Employees Table */}
      <div className="erp-card no-padding overflow-hidden">
        {loading ? (
          <div className="empty-state">
            <RefreshCw size={24} className="spinner" />
            <p className="mt-8">Loading employees...</p>
          </div>
        ) : displayedEmployees.length === 0 ? (
          <div className="empty-state">
            <Users size={36} />
            <h3>No employees found</h3>
            <p>{search || deptFilter !== 'ALL' ? 'Try adjusting your search or department filter' : 'Click "Add Employee" to create your first employee entry'}</p>
          </div>
        ) : (
          <div className="table-wrapper border-none">
            <table className="table">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th>Branch</th>
                  <th>Department</th>
                  <th>Contact Info</th>
                  <th>Status</th>
                  <th className="col-action">Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayedEmployees.map((emp) => (
                  <tr key={emp.id}>
                    <td>
                      <div className="row-name-cell font-size-09">
                        {emp.name}
                        {emp.canViewAllReports && (
                          <span style={{ marginLeft: 8, fontSize: '0.68rem', fontWeight: 700, background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', padding: '1px 7px', borderRadius: 999 }}>
                            Special Category (All Reports)
                          </span>
                        )}
                      </div>
                      <div className="text-muted text-sm">ID: #{emp.id}</div>
                    </td>
                    <td>
                      {emp.branchName ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', fontWeight: 600, color: '#3730a3', background: '#eef2ff', padding: '2px 8px', borderRadius: 999 }}>
                          <MapPin size={11} /> {emp.branchName}
                        </span>
                      ) : (
                        <span className="text-muted text-sm">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <span className="badge badge-default gap-4">
                        <Building2 size={12} /> {emp.department || 'General'}
                      </span>
                    </td>
                    <td>
                      <div className="flex-col-gap-2 font-size-08">
                        {emp.email && (
                          <div className="text-secondary-flex-gap-4">
                            <Mail size={12} /> {emp.email}
                          </div>
                        )}
                        {emp.mobile && (
                          <div className="text-secondary-flex-gap-4">
                            <Phone size={12} /> {emp.mobile}
                          </div>
                        )}
                        {!emp.email && !emp.mobile && <span className="text-muted">—</span>}
                      </div>
                    </td>
                    <td>
                      {emp.isActive ? (
                        <span className="badge badge-success">
                          <CheckCircle2 size={12} /> Active
                        </span>
                      ) : (
                        <span className="badge badge-danger">
                          <XCircle size={12} /> Inactive
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="flex-end-gap-6">
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleOpenEdit(emp)}
                          title="Edit Employee"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          className="btn btn-ghost btn-sm text-destructive"
                          onClick={() => handleDelete(emp)}
                          title="Delete Employee"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">
                {editingEmp ? 'Edit Employee' : 'Add New Employee'}
              </span>
              <button
                className="modal-close-btn text-muted-close"
                onClick={() => setShowModal(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">
                    Full Name <span className="required">*</span>
                  </label>
                  <input
                    className="form-input"
                    placeholder="e.g. Rahul Sharma"
                    value={formData.name}
                    onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Assigned Branch {branches.length > 0 && <span className="required">*</span>}
                  </label>
                  <select
                    className="form-input"
                    value={formData.branchId}
                    onChange={(e) => setFormData((p) => ({ ...p, branchId: e.target.value }))}
                    required={branches.length > 0}
                  >
                    <option value="">-- Select Branch --</option>
                    {branches.filter(b => b.isActive !== false).map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} {b.code ? `(${b.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Department <span className="required">*</span>
                  </label>
                  <select
                    className="form-input"
                    value={formData.department}
                    onChange={(e) => setFormData((p) => ({ ...p, department: e.target.value }))}
                    required
                  >
                    <option value="">-- Select Registered Department --</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} {d.code ? `(${d.code})` : ''}
                      </option>
                    ))}
                    {/* Fallback option if editing employee whose department is not in current list */}
                    {formData.department && !departments.some(d => d.name.toLowerCase() === formData.department.toLowerCase()) && (
                      <option value={formData.department}>{formData.department}</option>
                    )}
                  </select>
                  {departments.length === 0 && (
                    <p style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 4 }}>
                      No departments configured yet. You can create departments in the <strong>Department</strong> menu.
                    </p>
                  )}
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Email Address</label>
                    <input
                      type="email"
                      className="form-input"
                      placeholder="employee@company.com"
                      value={formData.email}
                      onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Mobile Number</label>
                    <input
                      className="form-input"
                      placeholder="e.g. 9876543210"
                      value={formData.mobile}
                      onChange={(e) => setFormData((p) => ({ ...p, mobile: e.target.value }))}
                    />
                  </div>
                </div>

                <div style={{ marginTop: 12, padding: '10px 12px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', fontSize: '0.84rem', color: '#78350f', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(formData.canViewAllReports)}
                      onChange={(e) => setFormData((p) => ({ ...p, canViewAllReports: e.target.checked }))}
                      style={{ marginTop: 3, width: 16, height: 16, accentColor: '#d97706' }}
                    />
                    <span>
                      View All Visitor Reports
                      <span style={{ display: 'block', fontSize: '0.74rem', fontWeight: 400, color: '#92400e', marginTop: 2 }}>
                        Allow this host employee to view visitor reports across all hosts &amp; branches in Host Portal.
                      </span>
                    </span>
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : editingEmp ? 'Update Employee' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
