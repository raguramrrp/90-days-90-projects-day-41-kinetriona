import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, CheckCircle2, Clock, Plus, QrCode, RefreshCw, Smartphone, Wifi, WifiOff } from 'lucide-react'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'
import { StatusBadge } from '../components/StatusBadge'

const OFFLINE_QUEUE_KEY = 'kinetriona_tech_offline_queue'

interface OfflineAction {
  id: string
  wo_id: number
  wo_number: string
  action_type: 'labor' | 'inspection'
  payload: any
  created_at: string
}

export function MaintenancePage() {
  const { plantId, hasPermission } = useAppContext()
  const queryClient = useQueryClient()
  const [machineId, setMachineId] = useState('')
  const [title, setTitle] = useState('')
  const [mtype, setMtype] = useState('preventive')
  const [freq, setFreq] = useState('monthly')
  const [intervalDays, setIntervalDays] = useState('30')
  const [nextDue, setNextDue] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10))

  const { data: plans = [] } = useQuery<any[]>({
    queryKey: ['maintenance-plans', plantId],
    queryFn: () => apiFetch(`/api/maintenance-plans${plantId ? `?plant_id=${plantId}` : ''}`),
  })
  const { data: machines = [] } = useQuery<any[]>({
    queryKey: ['machines', plantId],
    queryFn: () => apiFetch(`/api/machines${plantId ? `?plant_id=${plantId}` : ''}`),
  })
  const { data: wos = [] } = useQuery<any[]>({
    queryKey: ['work-orders', plantId],
    queryFn: () => apiFetch(`/api/work-orders${plantId ? `?plant_id=${plantId}` : ''}`),
  })

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/maintenance-plans', {
      method: 'POST',
      body: JSON.stringify({
        machine_id: Number(machineId || machines[0]?.id),
        title,
        maintenance_type: mtype,
        frequency: freq,
        interval_days: Number(intervalDays),
        next_due: new Date(`${nextDue}T09:00:00Z`).toISOString(),
        checklist: ['Inspect mounting bolts and vibration pads', 'Verify lubrication levels'],
      }),
    })
    setTitle('')
    queryClient.invalidateQueries({ queryKey: ['maintenance-plans'] })
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Maintenance Planning & Schedules</h1>
          <p className="text-xs text-[#475569]">
            Preventive, predictive, condition-based, lubrication, and calibration schedules aligned with asset criticality.
          </p>
        </div>
        <Link to="/maintenance-calendar" className="inline-flex items-center gap-1.5 rounded bg-[#0284C7] px-3 py-2 text-xs font-bold text-white">
          <Calendar className="w-4 h-4" /> Open Maintenance Calendar
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
            <h2 className="font-bold uppercase text-[#475569] mb-3">Active Maintenance Plans ({plans.length})</h2>
            <div className="space-y-2">
              {plans.map((p) => (
                <div key={p.id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-[#0F172A]">{p.title}</div>
                    <div className="text-[#475569]">
                      <Link to={`/assets/${p.machine_id}`} className="text-[#0284C7] hover:underline">{p.asset_code}</Link> • {p.maintenance_type} • Every {p.interval_days} days ({p.frequency})
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-[10px] text-[#475569]">Next Due</div>
                    <div className="font-bold text-[#D97706]">{new Date(p.next_due).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
            <h2 className="font-bold uppercase text-[#475569] mb-3">Scheduled & Open Maintenance Queue</h2>
            <div className="space-y-2">
              {wos.filter((w) => w.status !== 'closed').map((w) => (
                <Link key={w.id} to={`/work-orders/${w.id}`} className="block rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 hover:border-[#0284C7]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0284C7]">{w.work_order_number} — {w.title}</span>
                    <StatusBadge status={w.priority} compact />
                  </div>
                  <div className="text-[#475569] mt-0.5">{w.asset_code} • {w.assigned_user_name} • {w.status.replace(/_/g, ' ')}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {hasPermission('maintenance:manage') && (
          <form onSubmit={createPlan} className="lg:col-span-4 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3 h-fit">
            <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#EA580C]" /> Create Maintenance Plan
            </div>
            <select value={machineId || machines[0]?.id || ''} onChange={(e) => setMachineId(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
              {machines.map((m) => <option key={m.id} value={m.id}>{m.asset_code} — {m.name}</option>)}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Plan title" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
            <div className="grid grid-cols-2 gap-2">
              <select value={mtype} onChange={(e) => setMtype(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]">
                <option value="preventive">Preventive</option>
                <option value="predictive">Predictive</option>
                <option value="condition_based">Condition-Based</option>
                <option value="lubrication">Lubrication</option>
                <option value="calibration">Calibration</option>
                <option value="inspection">Inspection</option>
              </select>
              <select value={freq} onChange={(e) => setFreq(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]">
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="1" value={intervalDays} onChange={(e) => setIntervalDays(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
              <input type="date" value={nextDue} onChange={(e) => setNextDue(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
            </div>
            <button type="submit" className="w-full rounded bg-[#EA580C] py-2 font-bold text-white">Save Maintenance Plan</button>
          </form>
        )}
      </div>
    </div>
  )
}

export function MaintenanceCalendarPage() {
  const { plantId } = useAppContext()
  const [horizon, setHorizon] = useState<'daily' | 'weekly' | 'monthly'>('monthly')

  const { data: events = [] } = useQuery<any[]>({
    queryKey: ['maintenance-calendar', plantId],
    queryFn: () => apiFetch(`/api/maintenance-calendar${plantId ? `?plant_id=${plantId}` : ''}`),
  })

  const filtered = events.filter((ev) => {
    const days = (new Date(ev.scheduled_at).getTime() - Date.now()) / 86400000
    if (horizon === 'daily') return days <= 1
    if (horizon === 'weekly') return days <= 7
    return days <= 35
  })

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Maintenance Calendar</h1>
          <p className="text-xs text-[#475569]">Scheduled preventive tasks, predictive work orders, and overdue alerts.</p>
        </div>
        <div className="flex rounded border border-[#CBD5E1] bg-[#FFFFFF] p-0.5 text-xs">
          {(['daily', 'weekly', 'monthly'] as const).map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizon(h)}
              className={`rounded px-3 py-1.5 font-semibold capitalize ${
                horizon === h ? 'bg-[#EA580C] text-white' : 'text-[#475569]'
              }`}
            >
              {h}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        {filtered.length === 0 ? (
          <div className="col-span-3 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-8 text-center text-[#475569]">
            No scheduled maintenance items within the selected horizon.
          </div>
        ) : (
          filtered.map((ev) => (
            <div key={ev.id} className={`rounded border p-3.5 bg-[#FFFFFF] ${ev.overdue ? 'border-[#DC2626]' : 'border-[#CBD5E1]'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-[#0284C7]">{ev.code}</span>
                {ev.overdue ? <StatusBadge status="critical" compact /> : <StatusBadge status={ev.priority} compact />}
              </div>
              <div className="font-semibold text-[#0F172A]">{ev.title}</div>
              <div className="text-[#475569] mt-1">{ev.asset_code} — {ev.machine_name}</div>
              <div className="mt-2 pt-2 border-t border-[#CBD5E1] flex items-center justify-between text-[11px] text-[#475569]">
                <span>{ev.assigned_to}</span>
                <span className="tabular-nums">{new Date(ev.scheduled_at).toLocaleDateString()}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export function TechnicianWorkspacePage() {
  const { user } = useAppContext()
  const queryClient = useQueryClient()
  const [qrCode, setQrCode] = useState('')
  const [offlineMode, setOfflineMode] = useState(false)
  const [queue, setQueue] = useState<OfflineAction[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]')
    } catch {
      return []
    }
  })
  const [activeWo, setActiveWo] = useState<any | null>(null)
  const [hours, setHours] = useState('1.0')
  const [notes, setNotes] = useState('')
  const [syncMsg, setSyncMsg] = useState<string | null>(null)

  const { data: wos = [] } = useQuery<any[]>({
    queryKey: ['tech-wos'],
    queryFn: () => apiFetch('/api/work-orders'),
  })
  const { data: machines = [] } = useQuery<any[]>({
    queryKey: ['machines'],
    queryFn: () => apiFetch('/api/machines'),
  })

  useEffect(() => {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue))
  }, [queue])

  const matchedMachine = qrCode.trim()
    ? machines.find((m) => m.asset_code.toLowerCase() === qrCode.trim().toLowerCase())
    : null

  const submitFieldUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeWo) return
    setSyncMsg(null)
    if (offlineMode || !navigator.onLine) {
      const item: OfflineAction = {
        id: `${Date.now()}`,
        wo_id: activeWo.id,
        wo_number: activeWo.work_order_number,
        action_type: 'labor',
        payload: { hours: Number(hours), notes },
        created_at: new Date().toISOString(),
      }
      setQueue((q) => [...q, item])
      setNotes('')
      setSyncMsg('Saved locally as UNSYNCHRONIZED offline update. Sync when connected.')
      return
    }
    await apiFetch(`/api/work-orders/${activeWo.id}/labor`, {
      method: 'POST',
      body: JSON.stringify({ hours: Number(hours), notes }),
    })
    setNotes('')
    setSyncMsg('Field log synchronized with server.')
    queryClient.invalidateQueries({ queryKey: ['tech-wos'] })
  }

  const syncOfflineQueue = async () => {
    setSyncMsg(null)
    const remaining: OfflineAction[] = []
    let synced = 0
    for (const item of queue) {
      try {
        await apiFetch(`/api/work-orders/${item.wo_id}/labor`, {
          method: 'POST',
          body: JSON.stringify(item.payload),
        })
        synced++
      } catch {
        remaining.push(item)
      }
    }
    setQueue(remaining)
    setSyncMsg(`Synchronized ${synced} offline record(s). ${remaining.length} remaining.`)
  }

  return (
    <div className="p-3 sm:p-4 max-w-2xl mx-auto space-y-3">
      {/* Mobile-First Technician Header */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-[#EA580C]" />
          <div>
            <h1 className="text-sm font-bold text-[#0F172A]">Field Technician Workspace</h1>
            <div className="text-[11px] text-[#475569]">{user ? user.name : 'Sign in for write actions'}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOfflineMode((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-semibold ${
            offlineMode ? 'border-[#D97706] bg-[#D97706]/15 text-[#D97706]' : 'border-[#059669]/50 bg-[#059669]/15 text-[#059669]'
          }`}
        >
          {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
          {offlineMode ? 'Offline Queue Mode' : 'Online Sync'}
        </button>
      </div>

      {/* Unsynchronized Queue Banner (explicitly distinguishable from persisted data!) */}
      {queue.length > 0 && (
        <div className="rounded border border-[#D97706] bg-[#D97706]/15 p-3 flex items-center justify-between gap-2 text-xs">
          <div>
            <div className="font-bold text-[#D97706]">UNSYNCHRONIZED FIELD UPDATES ({queue.length})</div>
            <div className="text-[11px] text-[#0F172A]">These entries are queued locally and not yet persisted on the server.</div>
          </div>
          <button
            type="button"
            onClick={syncOfflineQueue}
            disabled={offlineMode}
            className="inline-flex items-center gap-1 rounded bg-[#EA580C] px-3 py-1.5 font-bold text-white disabled:opacity-40"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync Now
          </button>
        </div>
      )}

      {syncMsg && <div className="rounded border border-[#0284C7]/50 bg-[#0284C7]/15 p-2.5 text-xs text-[#0F172A]">{syncMsg}</div>}

      {/* Asset QR / Tag Lookup */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3.5 space-y-2 text-xs">
        <label className="font-bold text-[#0F172A] flex items-center gap-1.5">
          <QrCode className="w-4 h-4 text-[#0284C7]" /> Asset QR / Tag Code Lookup
        </label>
        <input
          value={qrCode}
          onChange={(e) => setQrCode(e.target.value)}
          placeholder="Scan or type asset code (e.g. P-104)..."
          className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-2 text-[#0F172A]"
        />
        {matchedMachine && (
          <Link to={`/assets/${matchedMachine.id}`} className="flex items-center justify-between rounded border border-[#0284C7] bg-[#FFFFFF] p-2.5">
            <div>
              <div className="font-bold text-[#0F172A]">{matchedMachine.asset_code} — {matchedMachine.name}</div>
              <div className="text-[11px] text-[#475569]">Health: {matchedMachine.health_index ?? '--'}/100</div>
            </div>
            <StatusBadge status={matchedMachine.operating_status} compact />
          </Link>
        )}
      </div>

      {/* Assigned Work Orders Mobile Cards */}
      <div className="space-y-2.5 text-xs">
        <div className="font-bold uppercase tracking-wider text-[#475569]">Assigned Tasks</div>
        {wos.filter((w) => w.status !== 'closed').map((w) => (
          <div key={w.id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <Link to={`/work-orders/${w.id}`} className="font-bold text-[#0284C7] text-sm">{w.work_order_number}</Link>
              <StatusBadge status={w.priority} compact />
            </div>
            <div className="font-semibold text-[#0F172A]">{w.title}</div>
            <div className="text-[#475569]">{w.asset_code} • {w.status.replace(/_/g, ' ').toUpperCase()}</div>
            <div className="flex gap-2 pt-1">
              <Link to={`/work-orders/${w.id}`} className="flex-1 text-center rounded border border-[#CBD5E1] bg-[#FFFFFF] py-2 font-semibold text-[#0F172A]">
                Checklist & Photos
              </Link>
              <button type="button" onClick={() => setActiveWo(w)} className="flex-1 rounded bg-[#EA580C] py-2 font-bold text-white">
                Log Repair
              </button>
            </div>
          </div>
        ))}
      </div>

      {activeWo && (
        <form onSubmit={submitFieldUpdate} className="rounded border border-[#EA580C] bg-[#FFFFFF] p-4 space-y-3 text-xs">
          <div className="font-bold text-[#0F172A]">Log Repair & Labor — {activeWo.work_order_number}</div>
          <div className="grid grid-cols-3 gap-2">
            <input type="number" step="0.5" min="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} required placeholder="Repair action notes" className="col-span-2 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setActiveWo(null)} className="rounded border border-[#CBD5E1] px-3 py-1.5 text-[#475569]">Cancel</button>
            <button type="submit" className="rounded bg-[#059669] px-4 py-1.5 font-bold text-white">
              {offlineMode ? 'Queue Offline' : 'Submit Log'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
