import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Plus, ShieldAlert, Wrench } from 'lucide-react'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'
import { StatusBadge } from '../components/StatusBadge'
import { WorkOrderModal } from '../components/WorkOrderModal'

export function AlertsPage() {
  const { plantId, hasPermission } = useAppContext()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'alerts' | 'rules'>('alerts')
  const [sevFilter, setSevFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Rule creation state
  const [ruleName, setRuleName] = useState('')
  const [ruleSensorType, setRuleSensorType] = useState('vibration')
  const [ruleThresh, setRuleThresh] = useState('4.8')
  const [ruleSeverity, setRuleSeverity] = useState('warning')
  const [ruleCooldown, setRuleCooldown] = useState('30')

  const qs = new URLSearchParams()
  if (plantId) qs.set('plant_id', String(plantId))
  if (sevFilter) qs.set('severity', sevFilter)
  if (statusFilter) qs.set('status', statusFilter)

  const { data: alerts = [] } = useQuery<any[]>({
    queryKey: ['alerts', qs.toString()],
    queryFn: () => apiFetch(`/api/alerts?${qs.toString()}`),
  })

  const { data: rules = [] } = useQuery<any[]>({
    queryKey: ['alert-rules'],
    queryFn: () => apiFetch('/api/alert-rules'),
  })

  const handleQuickAction = async (alertId: number, status: string) => {
    await apiFetch(`/api/alerts/${alertId}/transition`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    })
    queryClient.invalidateQueries({ queryKey: ['alerts'] })
  }

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/alert-rules', {
      method: 'POST',
      body: JSON.stringify({
        name: ruleName,
        sensor_type: ruleSensorType,
        threshold_value: Number(ruleThresh),
        severity: ruleSeverity,
        cooldown_minutes: Number(ruleCooldown),
      }),
    })
    setRuleName('')
    queryClient.invalidateQueries({ queryKey: ['alert-rules'] })
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Alert Management & Rules</h1>
          <p className="text-xs text-[#475569]">
            Deduplicated threshold, anomaly, and predictive failure alerts with cooldown and lifecycle tracking.
          </p>
        </div>
        <div className="flex rounded border border-[#CBD5E1] bg-[#FFFFFF] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`rounded px-3 py-1.5 font-semibold ${tab === 'alerts' ? 'bg-[#EA580C] text-white' : 'text-[#475569]'}`}
          >
            Active & Historical Alerts
          </button>
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`rounded px-3 py-1.5 font-semibold ${tab === 'rules' ? 'bg-[#EA580C] text-white' : 'text-[#475569]'}`}
          >
            Alert Rules ({rules.length})
          </button>
        </div>
      </div>

      {tab === 'alerts' ? (
        <>
          <div className="flex flex-wrap gap-2.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-xs">
            <select value={sevFilter} onChange={(e) => setSevFilter(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]">
              <option value="">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="watch">Watch</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]">
              <option value="">All Lifecycle States</option>
              <option value="new">New</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="assigned">Assigned</option>
              <option value="investigating">Investigating</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
                <tr>
                  <th className="px-3 py-2.5">Alert ID</th>
                  <th className="px-3 py-2.5">Asset</th>
                  <th className="px-3 py-2.5">Severity</th>
                  <th className="px-3 py-2.5">Trigger Title</th>
                  <th className="px-3 py-2.5">Observed / Expected</th>
                  <th className="px-3 py-2.5">Occurrences</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70">
                {alerts.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-[#475569]">No alerts match current filters.</td></tr>
                ) : alerts.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F8FAFC]/70">
                    <td className="px-3 py-2.5 font-bold text-[#0284C7]">
                      <Link to={`/alerts/${a.id}`} className="hover:underline">{a.alert_code}</Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <Link to={`/assets/${a.machine_id}`} className="font-semibold text-[#0F172A] hover:text-[#0284C7]">{a.asset_code}</Link>
                    </td>
                    <td className="px-3 py-2.5"><StatusBadge status={a.severity} compact /></td>
                    <td className="px-3 py-2.5 text-[#0F172A]">
                      <Link to={`/alerts/${a.id}`} className="hover:underline">{a.title}</Link>
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-[#475569]">
                      <span className="text-[#0F172A] font-semibold">{a.observed_value}</span> / {a.expected_range}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-[#475569]">{a.occurrence_count}×</td>
                    <td className="px-3 py-2.5 uppercase text-[11px] font-semibold text-[#0284C7]">{a.status}</td>
                    <td className="px-3 py-2.5 space-x-1.5 whitespace-nowrap">
                      {a.status === 'new' && hasPermission('alerts:manage') && (
                        <button onClick={() => handleQuickAction(a.id, 'acknowledged')} className="rounded bg-[#F8FAFC] border border-[#CBD5E1] px-2 py-1 text-[11px] text-[#0F172A] hover:border-[#0284C7]">
                          Acknowledge
                        </button>
                      )}
                      <Link to={`/alerts/${a.id}`} className="rounded bg-[#EA580C] px-2 py-1 text-[11px] font-bold text-white">
                        Investigate
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase text-[#475569] mb-2">Configured Alert Rules</h2>
            {rules.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-xs">
                <div>
                  <div className="font-semibold text-[#0F172A]">{r.name}</div>
                  <div className="text-[#475569]">
                    Sensor: {r.sensor_type} {r.condition_operator} {r.threshold_value} • Cooldown: {r.cooldown_minutes}m • Escalate: {r.escalation_role}
                  </div>
                </div>
                <StatusBadge status={r.severity} compact />
              </div>
            ))}
          </div>

          {hasPermission('alerts:rules') && (
            <form onSubmit={handleCreateRule} className="lg:col-span-4 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3 text-xs">
              <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#EA580C]" /> Add Alert Rule
              </div>
              <input value={ruleName} onChange={(e) => setRuleName(e.target.value)} required placeholder="Rule name" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
              <select value={ruleSensorType} onChange={(e) => setRuleSensorType(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
                <option value="vibration">Vibration</option>
                <option value="bearing_temperature">Bearing Temperature</option>
                <option value="motor_current">Motor Current</option>
                <option value="pressure">Pressure</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.1" value={ruleThresh} onChange={(e) => setRuleThresh(e.target.value)} placeholder="Threshold" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
                <input type="number" value={ruleCooldown} onChange={(e) => setRuleCooldown(e.target.value)} placeholder="Cooldown min" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
              </div>
              <select value={ruleSeverity} onChange={(e) => setRuleSeverity(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
              <button type="submit" className="w-full rounded bg-[#EA580C] py-2 font-bold text-white">Save Rule</button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}

export function AlertDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { hasPermission } = useAppContext()
  const [notes, setNotes] = useState('')
  const [assignedId, setAssignedId] = useState('')
  const [woOpen, setWoOpen] = useState(false)

  const { data, isLoading } = useQuery<any>({
    queryKey: ['alert-detail', id],
    queryFn: () => apiFetch(`/api/alerts/${id}`),
  })
  const { data: users = [] } = useQuery<any[]>({ queryKey: ['users'], queryFn: () => apiFetch('/api/users') })

  const transition = async (status: string) => {
    await apiFetch(`/api/alerts/${id}/transition`, {
      method: 'POST',
      body: JSON.stringify({
        status,
        notes,
        assigned_user_id: assignedId ? Number(assignedId) : null,
      }),
    })
    setNotes('')
    queryClient.invalidateQueries({ queryKey: ['alert-detail', id] })
  }

  if (isLoading || !data) return <div className="p-6 text-xs text-[#475569]">Loading alert investigation...</div>

  return (
    <div className="p-4 space-y-4 max-w-5xl mx-auto">
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#EA580C]" />
            <h1 className="text-lg font-bold text-[#0F172A]">{data.alert_code} — {data.title}</h1>
            <StatusBadge status={data.severity} />
          </div>
          <div className="text-xs text-[#475569] mt-1">
            Asset: <Link to={`/assets/${data.machine_id}`} className="text-[#0284C7] hover:underline">{data.asset_code} ({data.machine_name})</Link> • Status: <strong className="uppercase text-[#0F172A]">{data.status}</strong> • Occurrences: {data.occurrence_count}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setWoOpen(true)}
          className="inline-flex items-center gap-1.5 rounded bg-[#EA580C] px-3 py-2 text-xs font-bold text-white"
        >
          <Wrench className="w-3.5 h-3.5" /> Create Work Order
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-7 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <h2 className="font-bold uppercase text-[#475569]">Fault Evidence & Conditions</h2>
          <p className="text-[#0F172A]">{data.description}</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
              <div className="text-[10px] text-[#475569]">Observed Value</div>
              <div className="font-bold text-[#EA580C] tabular-nums">{data.observed_value}</div>
            </div>
            <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
              <div className="text-[10px] text-[#475569]">Expected Range</div>
              <div className="font-bold text-[#059669] tabular-nums">{data.expected_range}</div>
            </div>
          </div>
          <pre className="rounded bg-[#F1F5F9] border border-[#CBD5E1] p-3 text-[11px] text-[#475569] overflow-x-auto">
            {JSON.stringify(data.trigger_evidence, null, 2)}
          </pre>

          <h3 className="font-bold uppercase text-[#475569] pt-2">Investigation & Lifecycle History</h3>
          <div className="space-y-1.5">
            {data.history.map((h: any) => (
              <div key={h.id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 flex justify-between">
                <div>
                  <span className="font-semibold uppercase text-[#0284C7]">{h.action}</span> by {h.user_name}: {h.notes}
                </div>
                <span className="text-[10px] text-[#64748B] tabular-nums">{new Date(h.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <h2 className="font-bold uppercase text-[#475569]">Alert Lifecycle Actions</h2>
          {hasPermission('alerts:manage') ? (
            <>
              <select value={assignedId} onChange={(e) => setAssignedId(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
                <option value="">Assign Investigator (Optional)</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
              </select>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Record engineering findings or resolution notes..." className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
              <div className="grid grid-cols-2 gap-2">
                {data.status === 'new' && (
                  <button onClick={() => transition('acknowledged')} className="rounded bg-[#F8FAFC] border border-[#CBD5E1] py-2 font-semibold text-[#0F172A] hover:border-[#0284C7]">
                    Acknowledge
                  </button>
                )}
                {['new', 'acknowledged', 'assigned'].includes(data.status) && (
                  <button onClick={() => transition('investigating')} className="rounded bg-[#0284C7] py-2 font-bold text-white">
                    Start Investigation
                  </button>
                )}
                {data.status !== 'resolved' && data.status !== 'closed' && (
                  <button onClick={() => transition('resolved')} className="rounded bg-[#059669] py-2 font-bold text-white">
                    Resolve Alert
                  </button>
                )}
                {data.status === 'resolved' && (
                  <button onClick={() => transition('closed')} className="rounded bg-[#778397] py-2 font-bold text-white">
                    Close Alert
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-[#64748B]">Sign in as an Engineer, Supervisor, or Technician to update alert status.</div>
          )}

          {data.linked_work_orders.length > 0 && (
            <div className="pt-3 border-t border-[#CBD5E1] space-y-1.5">
              <div className="font-bold text-[#475569]">Linked Work Orders</div>
              {data.linked_work_orders.map((w: any) => (
                <Link key={w.id} to={`/work-orders/${w.id}`} className="block rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2 hover:border-[#0284C7]">
                  <span className="font-bold text-[#0284C7]">{w.work_order_number}</span> — {w.title} ({w.status})
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <WorkOrderModal
        open={woOpen}
        onClose={() => setWoOpen(false)}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['alert-detail', id] })}
        defaultMachineId={data.machine_id}
        defaultAssetCode={data.asset_code}
        defaultAlertId={data.id}
        defaultTitle={`Resolve Alert ${data.alert_code} — ${data.asset_code}`}
        defaultDescription={data.description}
        defaultPriority={data.severity === 'critical' ? 'critical' : 'high'}
      />
    </div>
  )
}
