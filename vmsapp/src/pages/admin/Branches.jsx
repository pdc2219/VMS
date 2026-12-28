import { useState, useEffect } from 'react'
import Swal from 'sweetalert2'
import {
  Plus, Edit2, Trash2, MapPin, Building2, Warehouse, Store, Factory, Home,
  X, Save, Phone, User, Search, RefreshCw, CheckCircle2, XCircle
} from 'lucide-react'
import { branchesApi } from '../../api/client'
import { useToast } from '../../components/Toast'

const BRANCH_TYPES = ['Head Office', 'Office', 'Warehouse', 'Store', 'Plant']

const TYPE_ICONS = {
  'Head Office': Home,
  'Office': Building2,
  'Warehouse': Warehouse,
  'Store': Store,
  'Plant': Factory
}

const EMPTY_FORM = {
  code: '',
  name: '',
  type: 'Office',
  address: '',
  city: '',
  state: '',
  contactPerson: '',
  contactMobile: '',
  isActive: true
}

export default function Branches() {
  const toast = useToast()
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('All')
  const [modal, setModal] = useState(null) // null | 'create' | 'edit'
  const [form, setForm] = useState(EMPTY_FORM)
  const [editId, setEditId] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchBranches()
  }, [])

  async function fetchBranches() {
    setLoading(true)
    try {
      const r = await branchesApi.getAll()
      setBranches(r.data || [])
    } catch {
      toast('Failed to load branches', 'error')
      setBranches([])
    } finally {
      setLoading(false)
    }
  }

  function openCreate() {
    setForm(EMPTY_FORM)
    setEditId(null)
    setModal('create')
  }

  function openEdit(b) {
    setForm({
      code: b.code || '',
      name: b.name || '',
      type: b.type || 'Office',
      address: b.address || '',
      city: b.city || '',
      state: b.state || '',
      contactPerson: b.contactPerson || '',
      contactMobile: b.contactMobile || '',
      isActive: b.isActive !== false
    })
    setEditId(b.id)
    setModal('edit')
  }

  async function handleSave(e) {
    e?.preventDefault()
    if (!form.name.trim()) {
      toast('Branch name is required', 'warning')
      return
    }
    setSaving(true)
    try {
      if (modal === 'create') {
        await branchesApi.create(form)
        toast('Branch created successfully', 'success')
      } else {
        await branchesApi.update(editId, form)
        toast('Branch updated successfully', 'success')
      }
      await fetchBranches()
      setModal(null)
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save branch details', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(branch) {
    if ((branch.name || '').trim().toLowerCase() === 'ho common') {
      toast('Default branch "HO Common" cannot be deleted.', 'warning')
      return
    }

    const result = await Swal.fire({
      title: 'Delete Branch?',
      html: `Are you sure you want to delete <strong>${branch.name}</strong>?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#475569',
      confirmButtonText: 'Yes, delete!',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true
    })

    if (!result.isConfirmed) return

    try {
      await branchesApi.delete(branch.id)
      setBranches(prev => prev.filter(b => b.id !== branch.id))
      toast(`Branch "${branch.name}" deleted`, 'success')
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to delete branch', 'error')
    }
  }

  const filtered = branches.filter(b => {
    const matchType = filterType === 'All' || b.type === filterType
    const q = (search || '').toLowerCase()
    const matchSearch = !q ||
      (b.name || '').toLowerCase().includes(q) ||
      (b.city || '').toLowerCase().includes(q) ||
      (b.code || '').toLowerCase().includes(q) ||
      (b.state || '').toLowerCase().includes(q) ||
      (b.contactPerson || '').toLowerCase().includes(q)
    return matchType && matchSearch
  })

  return (
    <div className="erp-page-container animate-in">
      <div className="erp-page-top-bar">
        <div className="d-flex-align-center">
          <MapPin size={20} />
          <h2 className="erp-page-heading">Branch &amp; Location Management</h2>
        </div>
        <span className="erp-count-badge">{filtered.length} Branch{filtered.length !== 1 ? 'es' : ''}</span>
      </div>

      <div className="erp-toolbar">
        <div className="erp-toolbar-left">
          <select
            className="erp-select-sm"
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
          >
            <option value="All">All Location Types</option>
            {BRANCH_TYPES.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="erp-toolbar-right">
          <div className="erp-search-box-sm">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search name, code, city..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <button className="btn btn-toolbar-action" onClick={fetchBranches} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spinner' : ''} /> Refresh
          </button>

          <button className="btn btn-black" onClick={openCreate}>
            <Plus size={14} /> Add Branch
          </button>
        </div>
      </div>

      <div className="erp-card no-padding overflow-hidden">
        {loading ? (
          <div className="empty-state">
            <RefreshCw size={24} className="spinner" />
            <p className="mt-8">Loading branches...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <MapPin size={36} />
            <h3>No branches found</h3>
            <p>{search || filterType !== 'All' ? 'Try adjusting your search or filter' : 'Click "Add Branch" to create a location'}</p>
          </div>
        ) : (
          <div className="table-wrapper border-none">
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Branch Name</th>
                  <th>Type</th>
                  <th>City / Address</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th className="col-action">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(b => {
                  const Icon = TYPE_ICONS[b.type] || Building2
                  const isDefault = (b.name || '').trim().toLowerCase() === 'ho common'
                  return (
                    <tr key={b.id}>
                      <td>
                        <span className="badge badge-default font-mono-bold">{b.code || `#${b.id}`}</span>
                      </td>
                      <td>
                        <div className="row-name-cell font-size-09">
                          {b.name}
                          {isDefault && (
                            <span style={{ marginLeft: 8, fontSize: '0.68rem', fontWeight: 700, color: '#3730a3', background: '#eef2ff', padding: '1px 7px', borderRadius: 999 }}>
                              DEFAULT
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-default gap-4">
                          <Icon size={12} /> {b.type || 'Office'}
                        </span>
                      </td>
                      <td>
                        <div className="font-size-08" style={{ color: '#334155' }}>
                          {[b.address, b.city, b.state].filter(Boolean).join(', ') || '—'}
                        </div>
                      </td>
                      <td>
                        <div className="flex-col-gap-2 font-size-08">
                          {b.contactPerson && (
                            <div className="text-secondary-flex-gap-4">
                              <User size={12} /> {b.contactPerson}
                            </div>
                          )}
                          {b.contactMobile && (
                            <div className="text-secondary-flex-gap-4">
                              <Phone size={12} /> {b.contactMobile}
                            </div>
                          )}
                          {!b.contactPerson && !b.contactMobile && <span className="text-muted">—</span>}
                        </div>
                      </td>
                      <td>
                        {b.isActive !== false ? (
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
                            onClick={() => openEdit(b)}
                            title="Edit Branch"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            className="btn btn-ghost btn-sm text-destructive"
                            onClick={() => handleDelete(b)}
                            title={isDefault ? 'Default branch cannot be deleted' : 'Delete Branch'}
                            disabled={isDefault}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">
                {modal === 'create' ? 'Add New Branch' : 'Edit Branch'}
              </span>
              <button className="modal-close-btn text-muted-close" onClick={() => setModal(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Branch Code</label>
                    <input
                      className="form-input"
                      placeholder="e.g. BR-MUM"
                      value={form.code}
                      onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Location Type</label>
                    <select
                      className="form-input"
                      value={form.type}
                      onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                    >
                      {BRANCH_TYPES.map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Branch Name <span className="required">*</span></label>
                  <input
                    className="form-input"
                    placeholder="e.g. Mumbai Office"
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Address</label>
                  <input
                    className="form-input"
                    placeholder="Street / Building / Sector"
                    value={form.address}
                    onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">City</label>
                    <input
                      className="form-input"
                      placeholder="City"
                      value={form.city}
                      onChange={e => setForm(f => ({ ...f, city: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">State</label>
                    <input
                      className="form-input"
                      placeholder="State"
                      value={form.state}
                      onChange={e => setForm(f => ({ ...f, state: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Contact Person</label>
                    <input
                      className="form-input"
                      placeholder="Branch Manager"
                      value={form.contactPerson}
                      onChange={e => setForm(f => ({ ...f, contactPerson: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Contact Mobile</label>
                    <input
                      className="form-input"
                      placeholder="Phone number"
                      value={form.contactMobile}
                      onChange={e => setForm(f => ({ ...f, contactMobile: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                    />
                    <span>Active Branch</span>
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Save size={14} /> {saving ? 'Saving...' : 'Save Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
