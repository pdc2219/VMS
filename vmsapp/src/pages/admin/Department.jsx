import { useState, useEffect } from 'react'
import Swal from 'sweetalert2'
import { Plus, Edit2, Trash2, Building2, X, Save, Search, RefreshCw } from 'lucide-react'
import { departmentsApi } from '../../api/client'
import { useToast } from '../../components/Toast'

const EMPTY_FORM = {
  code: '',
  name: '',
  description: ''
}

export default function Department() {
  const toast = useToast()
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedDept, setSelectedDept] = useState(null)
  
  const [modal, setModal] = useState(null) // null | 'create' | 'edit'
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)

  useEffect(() => {
    fetchDepartments()
  }, [])

  async function fetchDepartments() {
    setLoading(true)
    try {
      const r = await departmentsApi.getAll()
      setDepartments(r.data || [])
      setSelectedDept(null)
    } catch (err) {
      toast('Failed to load departments', 'error')
      setDepartments([])
    } finally {
      setLoading(false)
    }
  }

  function openCreate() {
    setForm(EMPTY_FORM)
    setModal('create')
  }

  function openEdit() {
    if (!selectedDept) return
    setForm({
      code: selectedDept.code || '',
      name: selectedDept.name || '',
      description: selectedDept.description || ''
    })
    setModal('edit')
  }

  async function handleSave() {
    if (!form.name) {
      toast('Department name is required', 'warning')
      return
    }
    setSaving(true)
    try {
      if (modal === 'create') {
        await departmentsApi.create(form)
        toast('Department created successfully', 'success')
      } else {
        await departmentsApi.update(selectedDept.id, form)
        toast('Department updated successfully', 'success')
      }
      await fetchDepartments()
      setModal(null)
    } catch (err) {
      toast('Error saving department', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(targetDept) {
    const deptToDelete = targetDept || selectedDept
    if (!deptToDelete) return

    const result = await Swal.fire({
      title: 'Are you sure?',
      html: `Do you want to delete department <strong>${deptToDelete.name}</strong>?`,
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
      await departmentsApi.delete(deptToDelete.id)
      Swal.fire({
        title: 'Deleted!',
        text: `Department "${deptToDelete.name}" has been deleted.`,
        icon: 'success',
        timer: 1800,
        showConfirmButton: false
      })
      toast('Department deleted successfully', 'success')
      setDepartments(prev => prev.filter(d => d.id !== deptToDelete.id))
      if (selectedDept?.id === deptToDelete.id) setSelectedDept(null)
    } catch (err) {
      console.error(err)
      Swal.fire({
        title: 'Error!',
        text: err.response?.data?.message || 'Failed to delete department',
        icon: 'error'
      })
      toast(err.response?.data?.message || 'Failed to delete department', 'error')
    }
    setDeleteConfirm(false)
  }

  const filtered = departments.filter(d => {
    const q = (search || '').toLowerCase()
    const matchSearch = !q ||
      (d.name || '').toLowerCase().includes(q) ||
      (d.code || '').toLowerCase().includes(q) ||
      (d.description || '').toLowerCase().includes(q)
    return matchSearch
  })

  return (
    <div className="erp-page-container animate-in">
      {/* ── Sub-header / Page Title ──────────────────────────────── */}
      <div className="erp-page-top-bar">
        <div className="d-flex-align-center">
          <Building2 size={20} />
          <h2 className="erp-page-heading">Department Management</h2>
        </div>
        <span className="erp-count-badge">{filtered.length} Departments</span>
      </div>

      {/* ── ERP Action Toolbar ─────────────────────────────────────── */}
      <div className="erp-toolbar">
        {/* Left Side: Search */}
        <div className="erp-toolbar-left">
          <div className="erp-search-box-sm">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search departments..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Right Side: Only Refresh and Create Department button */}
        <div className="erp-toolbar-right">
          <button className="btn btn-toolbar-action" onClick={fetchDepartments} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spinner' : ''} /> Refresh
          </button>

          <button className="btn btn-black" onClick={openCreate}>
            <Plus size={14} /> Create Department
          </button>
        </div>
      </div>

      {/* ── Departments Table (White ERP Card like Visitor Page) ─── */}
      <div className="erp-card no-padding overflow-hidden">
        {loading ? (
          <div className="erp-empty-placeholder">
            <RefreshCw size={24} className="spinner" />
            <span className="mt-8">Loading departments...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="erp-empty-placeholder table-empty-state">
            <Building2 size={36} opacity={0.2} />
            <span>No departments found.</span>
          </div>
        ) : (
          <div className="table-wrapper border-none">
            <table className="table">
              <thead>
                <tr>
                  <th className="col-id">ID</th>
                  <th className="col-code">Code</th>
                  <th>Department Name</th>
                  <th>Description</th>
                  <th className="col-date">Created At</th>
                  <th className="col-action" style={{ textAlign: 'right', paddingRight: 16 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(d => (
                  <tr key={d.id}>
                    <td className="row-id-cell">
                      <span className="badge badge-default font-mono-bold">#{d.id}</span>
                    </td>
                    <td>
                      <span className="badge badge-default font-mono">
                        {d.code || '—'}
                      </span>
                    </td>
                    <td className="bold-primary">{d.name}</td>
                    <td className="text-muted">{d.description || '—'}</td>
                    <td className="text-muted">
                      {new Date(d.createdAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </td>
                    <td style={{ textAlign: 'right', paddingRight: 16 }} onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => { setSelectedDept(d); setForm({ code: d.code || '', name: d.name || '', description: d.description || '' }); setModal('edit'); }}
                          title="Edit Department"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          className="btn btn-ghost btn-sm text-destructive"
                          onClick={() => handleDelete(d)}
                          title="Delete Department"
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

      {/* Create / Edit Modal */}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">
                {modal === 'create' ? 'Create New Department' : 'Edit Department'}
              </span>
              <button onClick={() => setModal(null)} className="modal-close-btn">
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Department Code</label>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="e.g. HR, FIN, ENG"
                  value={form.code}
                  onChange={e => setForm({ ...form, code: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Department Name <span className="required">*</span></label>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="e.g. Human Resources"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea 
                  className="form-textarea" 
                  placeholder="Provide department description details..."
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                />
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="btn btn-black" onClick={handleSave} disabled={saving}>
                <Save size={14} /> {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
