import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckSquare, Clock, ClipboardList, Package, Plus, Shield, Upload } from 'lucide-react'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'
import { StatusBadge } from '../components/StatusBadge'
import { WorkOrderModal } from '../components/WorkOrderModal'

const STATUS_ACTIONS: Record<string, { label: string; next: string; color: string }[]> = {
  draft: [{ label: 'Submit for Approval', next: 'pending_approval', color: 'bg-[#0284C7] text-white' }],
  pending_approval: [{ label: 'Approve Work Order', next: 'approved', color: 'bg-[#059669] text-white' }],
  approved: [
    { label: 'Schedule', next: 'scheduled', color: 'bg-[#0284C7] text-white' },
    { label: 'Start Work', next: 'in_progress', color: 'bg-[#EA580C] text-white' },
  ],
  scheduled: [
    { label: 'Assign & Dispatch', next: 'assigned', color: 'bg-[#0284C7] text-white' },
    { label: 'Start Work', next: 'in_progress', color: 'bg-[#EA580C] text-white' },
  ],
  assigned: [
    { label: 'Start Work', next: 'in_progress', color: 'bg-[#EA580C] text-white' },
    { label: 'Waiting for Parts', next: 'waiting_for_parts', color: 'bg-[#D97706] text-white' },
  ],
  in_progress: [
    { label: 'Waiting for Parts', next: 'waiting_for_parts', color: 'bg-[#D97706] text-white' },
    { label: 'Submit Completed', next: 'completed', color: 'bg-[#059669] text-white' },
  ],
  waiting_for_parts: [{ label: 'Resume Work', next: 'in_progress', color: 'bg-[#EA580C] text-white' }],
  completed: [{ label: 'Verify Quality', next: 'verified', color: 'bg-[#059669] text-white' }],
  verified: [{ label: 'Close Work Order', next: 'closed', color: 'bg-[#778397] text-white' }],
  closed: [],
}

export function WorkOrdersPage() {
  const { plantId, hasPermission } = useAppContext()
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)

  const qs = new URLSearchParams()
  if (plantId) qs.set('plant_id', String(plantId))
  if (statusFilter) qs.set('status', statusFilter)
  if (priorityFilter) qs.set('priority', priorityFilter)

  const { data: workOrders = [], isLoading } = useQuery<any[]>({
    queryKey: ['work-orders', qs.toString()],
    queryFn: () => apiFetch(`/api/work-orders?${qs.toString()}`),
  })

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Work Order Management</h1>
          <p className="text-xs text-[#475569]">
            Full maintenance lifecycle: approval, scheduling, technician execution, parts consumption, and verification.
          </p>
        </div>
        {hasPermission('work_orders:create') && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded bg-[#EA580C] hover:bg-[#D97706] px-3 py-2 text-xs font-bold text-white"
          >
            <Plus className="w-4 h-4" /> Create Work Order
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-xs">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]">
          <option value="">All Lifecycle States</option>
          {Object.keys(STATUS_ACTIONS).map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ').toUpperCase()}</option>
          ))}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]">
          <option value="">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
            <tr>
              <th className="px-3 py-2.5">WO #</th>
              <th className="px-3 py-2.5">Machine</th>
              <th className="px-3 py-2.5">Title</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Priority</th>
              <th className="px-3 py-2.5">Assigned To</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Due Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]/70">
            {isLoading ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-[#475569]">Loading work orders...</td></tr>
            ) : workOrders.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-[#475569]">No work orders found.</td></tr>
            ) : workOrders.map((w) => (
              <tr key={w.id} className="hover:bg-[#F8FAFC]/70">
                <td className="px-3 py-2.5 font-bold text-[#0284C7]">
                  <Link to={`/work-orders/${w.id}`} className="hover:underline">{w.work_order_number}</Link>
                </td>
                <td className="px-3 py-2.5 font-semibold text-[#0F172A]">
                  <Link to={`/assets/${w.machine_id}`} className="hover:text-[#0284C7]">{w.asset_code}</Link>
                </td>
                <td className="px-3 py-2.5 text-[#0F172A]">
                  <Link to={`/work-orders/${w.id}`} className="hover:underline">{w.title}</Link>
                </td>
                <td className="px-3 py-2.5 capitalize text-[#475569]">{w.maintenance_type.replace(/_/g, ' ')}</td>
                <td className="px-3 py-2.5"><StatusBadge status={w.priority} compact /></td>
                <td className="px-3 py-2.5 text-[#475569]">{w.assigned_user_name}</td>
                <td className="px-3 py-2.5 uppercase text-[11px] font-semibold text-[#0284C7]">{w.status.replace(/_/g, ' ')}</td>
                <td className="px-3 py-2.5 tabular-nums text-[#475569]">{w.due_date ? new Date(w.due_date).toLocaleDateString() : 'N/A'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <WorkOrderModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['work-orders'] })}
      />
    </div>
  )
}

export function WorkOrderDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { user } = useAppContext()
  const [notes, setNotes] = useState('')
  const [assignId, setAssignId] = useState('')
  const [downtime, setDowntime] = useState('1.5')
  const [laborHours, setLaborHours] = useState('1.5')
  const [laborNotes, setLaborNotes] = useState('')
  const [partId, setPartId] = useState('')
  const [partQty, setPartQty] = useState('1')
  const [findings, setFindings] = useState('')
  const [insResult, setInsResult] = useState('passed')
  const [insPhoto, setInsPhoto] = useState<File | null>(null)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  const { data: wo, isLoading } = useQuery<any>({
    queryKey: ['wo-detail', id],
    queryFn: () => apiFetch(`/api/work-orders/${id}`),
  })
  const { data: users = [] } = useQuery<any[]>({ queryKey: ['users'], queryFn: () => apiFetch('/api/users') })
  const { data: parts = [] } = useQuery<any[]>({ queryKey: ['spare-parts'], queryFn: () => apiFetch('/api/spare-parts') })

  const handleTransition = async (next: string) => {
    setErrMsg(null)
    try {
      await apiFetch(`/api/work-orders/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          status: next,
          notes,
          assigned_user_id: assignId ? Number(assignId) : null,
          downtime_hours: Number(downtime) || 0,
        }),
      })
      setNotes('')
      queryClient.invalidateQueries({ queryKey: ['wo-detail', id] })
    } catch (e: any) {
      setErrMsg(e.message)
    }
  }

  const toggleTask = async (task: any) => {
    const newStatus = task.status === 'completed' ? 'pending' : 'completed'
    await apiFetch(`/api/work-orders/${id}/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus, completion_notes: task.completion_notes }),
    })
    queryClient.invalidateQueries({ queryKey: ['wo-detail', id] })
  }

  const submitLabor = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch(`/api/work-orders/${id}/labor`, {
      method: 'POST',
      body: JSON.stringify({ hours: Number(laborHours), notes: laborNotes }),
    })
    setLaborNotes('')
    queryClient.invalidateQueries({ queryKey: ['wo-detail', id] })
  }

  const submitPart = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrMsg(null)
    try {
      await apiFetch(`/api/work-orders/${id}/consume-part`, {
        method: 'POST',
        body: JSON.stringify({ part_id: Number(partId || parts[0]?.id), quantity: Number(partQty) }),
      })
      queryClient.invalidateQueries({ queryKey: ['wo-detail', id] })
      queryClient.invalidateQueries({ queryKey: ['spare-parts'] })
    } catch (e: any) {
      setErrMsg(e.message)
    }
  }

  const submitInspection = async (e: React.FormEvent) => {
    e.preventDefault()
    const fd = new FormData()
    fd.append('findings', findings)
    fd.append('result', insResult)
    if (insPhoto) fd.append('photo', insPhoto)
    await apiFetch(`/api/work-orders/${id}/inspections`, { method: 'POST', body: fd })
    setFindings('')
    setInsPhoto(null)
    queryClient.invalidateQueries({ queryKey: ['wo-detail', id] })
  }

  if (isLoading || !wo) return <div className="p-6 text-xs text-[#475569]">Loading work order...</div>
  const actions = STATUS_ACTIONS[wo.status] || []

  return (
    <div className="p-4 space-y-4 max-w-6xl mx-auto">
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5 text-[#EA580C]" />
            <h1 className="text-lg font-bold text-[#0F172A]">{wo.work_order_number} — {wo.title}</h1>
            <StatusBadge status={wo.priority} />
          </div>
          <div className="text-xs text-[#475569] mt-1">
            Asset: <Link to={`/assets/${wo.machine_id}`} className="text-[#0284C7] hover:underline">{wo.asset_code} ({wo.machine_name})</Link> • Status: <strong className="uppercase text-[#0F172A]">{wo.status.replace(/_/g, ' ')}</strong> • Assigned: {wo.assigned_user_name}
          </div>
        </div>
        <div className="text-xs text-[#475569] tabular-nums">
          Due: {wo.due_date ? new Date(wo.due_date).toLocaleDateString() : 'N/A'} • Est: {wo.estimated_duration_hours}h
        </div>
      </div>

      {errMsg && <div className="rounded border border-[#DC2626]/50 bg-[#DC2626]/15 p-3 text-xs text-[#DC2626]">{errMsg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-7 space-y-4">
          {/* Safety & Scope */}
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <h2 className="font-bold uppercase text-[#475569]">Scope & Safety Protocol</h2>
            <p className="text-[#0F172A]">{wo.description}</p>
            <div className="flex items-start gap-2 rounded border border-[#D97706]/40 bg-[#D97706]/10 p-2.5 text-[#D97706]">
              <Shield className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{wo.safety_instructions}</span>
            </div>
          </div>

          {/* Checklist */}
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <h2 className="font-bold uppercase text-[#475569] flex items-center gap-1.5">
              <CheckSquare className="w-4 h-4 text-[#0284C7]" /> Execution Checklist
            </h2>
            {wo.tasks.map((t: any) => (
              <label key={t.id} className="flex items-center gap-2.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={t.status === 'completed'}
                  onChange={() => toggleTask(t)}
                  disabled={!user}
                  className="accent-[#059669]"
                />
                <span className={t.status === 'completed' ? 'line-through text-[#64748B]' : 'text-[#0F172A]'}>
                  {t.task_description}
                </span>
              </label>
            ))}
          </div>

          {/* Inspection Findings + Photo */}
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
            <h2 className="font-bold uppercase text-[#475569]">Inspection Findings & Evidence</h2>
            {wo.inspections.map((ins: any) => (
              <div key={ins.id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5">
                <div className="flex justify-between font-semibold">
                  <span className="text-[#0F172A]">{ins.inspector_name}</span>
                  <span className="uppercase text-[#059669]">{ins.result}</span>
                </div>
                <p className="text-[#475569] mt-1">{ins.findings}</p>
              </div>
            ))}
            {user && (
              <form onSubmit={submitInspection} className="space-y-2 pt-2 border-t border-[#CBD5E1]">
                <textarea rows={2} value={findings} onChange={(e) => setFindings(e.target.value)} required placeholder="Record field inspection observations..." className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]" />
                <div className="flex flex-wrap items-center gap-2">
                  <select value={insResult} onChange={(e) => setInsResult(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5 text-[#0F172A]">
                    <option value="passed">Passed</option>
                    <option value="action_required">Action Required</option>
                    <option value="failed">Failed</option>
                  </select>
                  <input type="file" accept="image/*" onChange={(e) => setInsPhoto(e.target.files?.[0] || null)} className="text-[11px]" />
                  <button type="submit" className="inline-flex items-center gap-1 rounded bg-[#0284C7] px-3 py-1.5 font-bold text-white">
                    <Upload className="w-3.5 h-3.5" /> Submit Inspection
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right Controls: Lifecycle Transition, Labor, Spare Parts */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
            <h2 className="font-bold uppercase text-[#475569]">Lifecycle Controls</h2>
            {user ? (
              <>
                <select value={assignId} onChange={(e) => setAssignId(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
                  <option value="">Keep Current Assignee ({wo.assigned_user_name})</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block mb-1 text-[#475569]">Downtime (hrs)</label>
                    <input type="number" step="0.1" min="0" value={downtime} onChange={(e) => setDowntime(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5 text-[#0F172A] tabular-nums" />
                  </div>
                  <div>
                    <label className="block mb-1 text-[#475569]">Transition Note</label>
                    <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes..." className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5 text-[#0F172A]" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {actions.map((a) => (
                    <button key={a.next} type="button" onClick={() => handleTransition(a.next)} className={`flex-1 rounded px-3 py-2 font-bold ${a.color}`}>
                      {a.label}
                    </button>
                  ))}
                  {actions.length === 0 && <span className="text-[#64748B]">Work order is closed.</span>}
                </div>
              </>
            ) : (
              <div className="text-[#64748B]">Sign in to execute or approve work order transitions.</div>
            )}
          </div>

          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2.5">
            <h2 className="font-bold uppercase text-[#475569] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#0284C7]" /> Labor Hours
            </h2>
            {wo.labor_entries.map((l: any) => (
              <div key={l.id} className="flex justify-between rounded bg-[#FFFFFF] px-2.5 py-1.5">
                <span>{l.user_name} — {l.notes || 'Maintenance labor'}</span>
                <span className="font-bold tabular-nums">{l.hours}h</span>
              </div>
            ))}
            {user && (
              <form onSubmit={submitLabor} className="flex gap-2 pt-1">
                <input type="number" step="0.5" min="0.5" value={laborHours} onChange={(e) => setLaborHours(e.target.value)} className="w-20 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5 text-[#0F172A] tabular-nums" />
                <input value={laborNotes} onChange={(e) => setLaborNotes(e.target.value)} placeholder="Work performed" className="flex-1 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5 text-[#0F172A]" />
                <button type="submit" className="rounded bg-[#0284C7] px-3 py-1.5 font-bold text-white">Log</button>
              </form>
            )}
          </div>

          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2.5">
            <h2 className="font-bold uppercase text-[#475569] flex items-center gap-1.5">
              <Package className="w-4 h-4 text-[#EA580C]" /> Spare Parts Consumed
            </h2>
            {wo.parts_consumed.map((pt: any) => (
              <div key={pt.id} className="flex justify-between rounded bg-[#FFFFFF] px-2.5 py-1.5">
                <span>{pt.part_number} — {pt.part_name}</span>
                <span className="font-bold tabular-nums">{pt.quantity} units</span>
              </div>
            ))}
            {user && parts.length > 0 && (
              <form onSubmit={submitPart} className="flex gap-2 pt-1">
                <select value={partId || parts[0]?.id} onChange={(e) => setPartId(e.target.value)} className="flex-1 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5 text-[#0F172A]">
                  {parts.map((p) => (
                    <option key={p.id} value={p.id}>{p.part_number} (Stock: {p.current_stock})</option>
                  ))}
                </select>
                <input type="number" min="1" value={partQty} onChange={(e) => setPartQty(e.target.value)} className="w-16 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1.5 text-[#0F172A] tabular-nums" />
                <button type="submit" className="rounded bg-[#EA580C] px-3 py-1.5 font-bold text-white">Consume</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
