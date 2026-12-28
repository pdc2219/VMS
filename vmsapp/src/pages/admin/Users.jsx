import { useState, useEffect } from 'react'
import { Plus, Edit2, Trash2, UserCheck, X, Save, Search, Shield, MapPin } from 'lucide-react'
import { usersApi, branchesApi } from '../../api/client'
import { useToast } from '../../components/Toast'

const EMPTY_FORM = {
  username: '',
  password: '',
  branchId: ''
}

export default function Users({ isEmbedded = false }) {
  const toast = useToast()
  const [users, setUsers] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedUser, setSelectedUser] = useState(null)
  
  const [modal, setModal] = useState(null) // null | 'create' | 'edit'
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)

  useEffect(() => {
    fetchUsers()
    branchesApi.getAll().then(r => setBranches(r.data || [])).catch(() => setBranches([]))
  }, [])

  async function fetchUsers() {
    setLoading(true)
    try {
      const r = await usersApi.getAll()
      setUsers(r.data || [])
      setSelectedUser(null)
    } catch (err) {
      toast('Failed to load portal users', 'error')
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  function openCreate() {
    const defaultBranch = branches.find(b => (b.name || '').trim().toLowerCase() === 'ho common') || branches[0]
    setForm({
      ...EMPTY_FORM,
      branchId: defaultBranch ? String(defaultBranch.id) : ''
    })
    setModal('create')
  }

  function openEdit() {
    if (!selectedUser) return
    const uName = selectedUser.username || selectedUser.Username || ''
    const bId = selectedUser.branchId ?? selectedUser.BranchId ?? ''
    setForm({
      username: uName,
      password: '', // Keep empty to indicate password change is optional
      branchId: bId ? String(bId) : ''
    })
    setModal('edit')
  }

  async function handleSave() {
    if (!form.username) {
      toast('Username is required', 'warning')
      return
    }
    if (modal === 'create' && !form.password) {
      toast('Password is required for new users', 'warning')
      return
    }
    const isEditingAdmin = modal === 'edit' && isPrimaryAdmin
    if (!isEditingAdmin && branches.length > 0 && !form.branchId) {
      toast('Please select an assigned branch for this Reception user', 'warning')
      return
    }
    setSaving(true)
    try {
      const payloadBranchId = form.branchId ? parseInt(form.branchId, 10) : null
      if (modal === 'create') {
        await usersApi.create({ ...form, branchId: payloadBranchId })
        toast('Portal user created successfully', 'success')
      } else {
        const uId = selectedUser.id ?? selectedUser.Id
        const updatePayload = {
          username: form.username,
          branchId: isPrimaryAdmin ? null : payloadBranchId,
          ...(form.password ? { password: form.password } : {})
        }
        await usersApi.update(uId, updatePayload)
        toast('Portal user updated successfully', 'success')
      }
      await fetchUsers()
      setModal(null)
    } catch (err) {
      toast(err.response?.data?.message || 'Error saving user details', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!selectedUser) return
    const uId = selectedUser.id ?? selectedUser.Id
    try {
      await usersApi.delete(uId)
      toast('User deleted successfully', 'success')
      setUsers(prev => prev.filter(u => (u.id ?? u.Id) !== uId))
      setSelectedUser(null)
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to delete user account', 'error')
    }
    setDeleteConfirm(false)
  }

  const selectedName = selectedUser ? (selectedUser.username || selectedUser.Username || '') : ''
  const isPrimaryAdmin = selectedName.toLowerCase() === 'admin'

  const filtered = users.filter(u => {
    const q = (search || '').toLowerCase()
    const name = (u?.username || u?.Username || '').toLowerCase()
    return !q || name.includes(q)
  })

  return (
    <div className={isEmbedded ? "animate-in" : "erp-page-container animate-in"}>
      {/* Page Heading (hidden when embedded inside Settings tabs) */}
      {!isEmbedded && (
        <div className="erp-page-top-bar">
          <div>
            <h1 className="erp-page-heading">Portal User Management</h1>
            <p className="text-muted page-subtitle-text">Configure system login operators and receptionists</p>
          </div>
        </div>
      )}

      {/* Main ERP Toolbar */}
      <div className="erp-toolbar">
        {/* Left Side: Header Label & Search */}
        <div className="erp-toolbar-left">
          <span className="erp-count-badge">All User ({filtered.length})</span>
          
          <div className="erp-search-box-sm">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search users..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Right Side: CRUD Actions */}
        <div className="erp-toolbar-right">
          <button className="btn btn-black" onClick={openCreate}>
            <Plus size={14} /> Create User
          </button>

          <button 
            className="btn btn-secondary" 
            onClick={openEdit} 
            disabled={!selectedUser}
            title={!selectedUser ? "Select a user row to edit" : "Edit selected user credentials"}
          >
            <Edit2 size={14} /> Edit
          </button>

          <button 
            className="btn btn-secondary btn-destructive" 
            onClick={() => setDeleteConfirm(true)} 
            disabled={!selectedUser || isPrimaryAdmin}
            title={
              !selectedUser 
                ? "Select a user row to delete" 
                : isPrimaryAdmin 
                  ? "Primary admin account cannot be deleted" 
                  : "Delete selected user"
            }
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>

      {/* Users Table */}
      {loading ? (
        <div className="erp-empty-placeholder">
          <span>Loading portal users...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="erp-empty-placeholder table-empty-state">
          <UserCheck size={36} opacity={0.2} />
          <span>No users found.</span>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th className="col-id">ID</th>
                <th>Username</th>
                <th>Access Level</th>
                <th>Assigned Branch</th>
                <th className="col-date">Created At</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(u => {
                const uId = u.id ?? u.Id
                const uName = u.username || u.Username || ''
                const uDate = u.createdAt || u.CreatedAt
                const uBranchName = u.branchName || u.BranchName || ''
                const isSelected = selectedUser && (selectedUser.id ?? selectedUser.Id) === uId
                const uRole = (u.role || u.Role || '').toLowerCase()
                const isAdmin = uRole ? uRole === 'admin' : uName.toLowerCase() === 'admin'

                return (
                  <tr 
                    key={uId} 
                    className={isSelected ? 'row-selected' : ''}
                    onClick={() => setSelectedUser(isSelected ? null : u)}
                  >
                    <td className="row-id-cell">{uId}</td>
                    <td style={{ fontWeight: 600 }}>{uName}</td>
                    <td>
                      {isAdmin ? (
                        <span className="badge badge-success" style={{ gap: 4 }}>
                          <Shield size={12} /> Primary Admin
                        </span>
                      ) : (
                        <span className="badge badge-default">Reception Operator</span>
                      )}
                    </td>
                    <td>
                      {isAdmin ? (
                        <span className="badge badge-default">All Branches</span>
                      ) : uBranchName ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', fontWeight: 600, color: '#3730a3', background: '#eef2ff', padding: '2px 8px', borderRadius: 999 }}>
                          <MapPin size={11} /> {uBranchName}
                        </span>
                      ) : (
                        <span className="text-muted" style={{ fontSize: '0.78rem' }}>Unassigned</span>
                      )}
                    </td>
                    <td className="text-muted">
                      {uDate ? new Date(uDate).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                      }) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">
                {modal === 'create' ? 'Create New Portal User' : 'Edit User Credentials'}
              </span>
              <button onClick={() => setModal(null)} className="modal-close-btn">
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Username <span className="required">*</span></label>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="e.g. receptionist_main"
                  value={form.username}
                  onChange={e => setForm({ ...form, username: e.target.value })}
                  required
                  disabled={modal === 'edit' && isPrimaryAdmin}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  Password {modal === 'create' ? <span className="required">*</span> : <span className="text-muted">(leave blank to keep current)</span>}
                </label>
                <input 
                  type="password" 
                  className="form-input" 
                  placeholder={modal === 'create' ? "Enter login password" : "Enter new password if changing"}
                  value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                />
              </div>

              {!(modal === 'edit' && isPrimaryAdmin) && (
                <div className="form-group">
                  <label className="form-label">
                    Assigned Branch {branches.length > 0 && <span className="required">*</span>}
                  </label>
                  <select
                    className="form-input"
                    value={form.branchId}
                    onChange={e => setForm({ ...form, branchId: e.target.value })}
                  >
                    <option value="">-- Select Branch --</option>
                    {branches.filter(b => b.isActive !== false).map(b => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} {b.code ? `(${b.code})` : ''}
                      </option>
                    ))}
                  </select>
                  <p style={{ margin: '5px 0 0', fontSize: '0.74rem', color: '#64748b' }}>
                    Reception operator will automatically operate only within this assigned branch.
                  </p>
                </div>
              )}

              {modal === 'create' && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Role / Access Level</label>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 12px',
                    borderRadius: 8,
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    fontSize: '0.84rem',
                    fontWeight: 700
                  }}>
                    <span>Reception Desk Operator</span>
                    <span style={{ fontSize: '0.7rem', background: '#059669', color: '#ffffff', padding: '2px 8px', borderRadius: 999 }}>
                      DEFAULT ROLE
                    </span>
                  </div>
                  <p style={{ margin: '5px 0 0', fontSize: '0.74rem', color: '#64748b' }}>
                    New users created from Settings automatically get Reception Operator access.
                  </p>
                </div>
              )}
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

      {/* Delete Confirmation Modal */}
      {deleteConfirm && selectedUser && (
        <div className="modal-overlay" onClick={() => setDeleteConfirm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title text-destructive">Delete User Account</span>
              <button onClick={() => setDeleteConfirm(false)} className="modal-close-btn">
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <p>Are you sure you want to delete the operator account <strong>{selectedName}</strong>?</p>
              <p className="text-muted modal-warning-text">They will immediately lose access to log in to the VMS.</p>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setDeleteConfirm(false)}>
                Cancel
              </button>
              <button className="btn btn-black btn-destructive" onClick={handleDelete}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
