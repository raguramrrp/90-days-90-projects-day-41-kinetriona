import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { apiFetch } from '../api/client'

interface WorkOrderModalProps {
  open: boolean
  onClose: () => void
  onCreated: () => void
  defaultMachineId?: number
  defaultAssetCode?: string
  defaultTitle?: string
  defaultDescription?: string
  defaultPriority?: string
  defaultAlertId?: number
  defaultEvidence?: Record<string, any>
}

export function WorkOrderModal({
  open,
  onClose,
  onCreated,
  defaultMachineId,
  defaultAssetCode,
  defaultTitle = '',
  defaultDescription = '',
  defaultPriority = 'high',
  defaultAlertId,
  defaultEvidence,
}: WorkOrderModalProps) {
  const [machines, setMachines] = useState<{ id: number; asset_code: string; name: string }[]>([])
  const [users, setUsers] = useState<{ id: number; name: string; role: string }[]>([])
  const [machineId, setMachineId] = useState<number>(defaultMachineId || 0)
  const [title, setTitle] = useState(defaultTitle)
  const [description, setDescription] = useState(defaultDescription)
  const [priority, setPriority] = useState(defaultPriority)
  const [maintenanceType, setMaintenanceType] = useState('predictive')
  const [assignedUserId, setAssignedUserId] = useState<string>('')
  const [estHours, setEstHours] = useState('3.0')
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 86400000)
    return d.toISOString().slice(0, 10)
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setMachineId(defaultMachineId || 0)
    setTitle(defaultTitle)
    setDescription(defaultDescription)
    setPriority(defaultPriority)
    setError(null)
    apiFetch<{ id: number; asset_code: string; name: string }[]>('/api/machines')
      .then((rows) => {
        setMachines(rows)
        if (!defaultMachineId && rows.length > 0) setMachineId(rows[0].id)
      })
      .catch(() => {})
    apiFetch<{ id: number; name: string; role: string }[]>('/api/users')
      .then(setUsers)
      .catch(() => {})
  }, [open, defaultMachineId, defaultTitle, defaultDescription, defaultPriority])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!machineId) {
      setError('Select an asset before creating a work order.')
      return
    }
    setSubmitting(true)
    try {
      await apiFetch('/api/work-orders', {
        method: 'POST',
        body: JSON.stringify({
          machine_id: machineId,
          alert_id: defaultAlertId || null,
          priority,
          maintenance_type: maintenanceType,
          title,
          description,
          fault_evidence: defaultEvidence || null,
          assigned_user_id: assignedUserId ? Number(assignedUserId) : null,
          due_date: new Date(`${dueDate}T17:00:00Z`).toISOString(),
          estimated_duration_hours: Number(estHours) || 2.0,
        }),
      })
      onCreated()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to create work order. Ensure you are signed in with supervisor/engineer permissions.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-lg rounded border border-[#CBD5E1] bg-[#FFFFFF] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#CBD5E1] px-4 py-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Create Maintenance Work Order {defaultAssetCode ? `— ${defaultAssetCode}` : ''}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-4 text-xs">
          {error && (
            <div className="rounded border border-[#DC2626]/50 bg-[#DC2626]/15 px-3 py-2 text-[#DC2626]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block mb-1 text-[#475569] font-medium">Target Machine</label>
              <select
                value={machineId}
                onChange={(e) => setMachineId(Number(e.target.value))}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                required
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.asset_code} — {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-[#475569] font-medium">Maintenance Type</label>
              <select
                value={maintenanceType}
                onChange={(e) => setMaintenanceType(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
              >
                <option value="predictive">Predictive</option>
                <option value="preventive">Preventive</option>
                <option value="condition_based">Condition-Based</option>
                <option value="corrective">Corrective</option>
                <option value="emergency">Emergency</option>
                <option value="inspection">Inspection</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block mb-1 text-[#475569] font-medium">Work Order Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Bearing inspection and alignment check"
              className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block mb-1 text-[#475569] font-medium">Scope & Fault Instructions</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block mb-1 text-[#475569] font-medium">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 text-[#475569] font-medium">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block mb-1 text-[#475569] font-medium">Est. Hours</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={estHours}
                onChange={(e) => setEstHours(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] tabular-nums focus:border-[#0284C7] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block mb-1 text-[#475569] font-medium">Assign Technician</label>
            <select
              value={assignedUserId}
              onChange={(e) => setAssignedUserId(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role.replace(/_/g, ' ')})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#CBD5E1]">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 font-medium text-[#475569] hover:text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded bg-[#EA580C] px-4 py-1.5 font-semibold text-white hover:bg-[#D97706] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Create Work Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
