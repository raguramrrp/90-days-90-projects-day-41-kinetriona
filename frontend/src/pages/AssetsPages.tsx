import React, { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Cpu,
  Download,
  FileText,
  Plus,
  Search,
  Upload,
  Wrench,
} from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiFetch, getToken } from '../api/client'
import { useAppContext } from '../context/AppContext'
import { HealthGauge } from '../components/HealthGauge'
import { StatusBadge } from '../components/StatusBadge'
import { WorkOrderModal } from '../components/WorkOrderModal'

const EQUIPMENT_CATEGORIES = [
  'Centrifugal Pump',
  'Electric Motor',
  'Air Compressor',
  'Industrial Fan',
  'Gearbox',
  'Bearing Assembly',
  'Conveyor System',
  'Generator',
  'Turbine',
  'HVAC Equipment',
  'Industrial Tank',
  'Industrial Electrical',
]

export function AssetsPage() {
  const { plantId, lineId, hasPermission } = useAppContext()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [critFilter, setCritFilter] = useState('')

  const qs = new URLSearchParams()
  if (plantId) qs.set('plant_id', String(plantId))
  if (lineId) qs.set('line_id', String(lineId))
  if (statusFilter) qs.set('status', statusFilter)
  if (typeFilter) qs.set('machine_type', typeFilter)
  if (critFilter) qs.set('criticality', critFilter)
  if (search) qs.set('search', search)

  const { data: machines = [], isLoading } = useQuery<any[]>({
    queryKey: ['machines', qs.toString()],
    queryFn: () => apiFetch<any[]>(`/api/machines?${qs.toString()}`),
  })

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Industrial Asset Registry</h1>
          <p className="text-xs text-[#475569]">
            Complete plant asset inventory, health status, criticality, and maintenance schedule tracking.
          </p>
        </div>
        {hasPermission('assets:write') && (
          <Link
            to="/asset-registration"
            className="inline-flex items-center gap-1.5 rounded bg-[#EA580C] hover:bg-[#D97706] px-3 py-2 text-xs font-bold text-white"
          >
            <Plus className="w-4 h-4" /> Register Asset
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-xs">
        <div className="flex items-center gap-2 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5">
          <Search className="w-3.5 h-3.5 text-[#475569]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by code, name, serial..."
            className="w-full bg-transparent text-[#0F172A] focus:outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]"
        >
          <option value="">All Categories</option>
          {EQUIPMENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]"
        >
          <option value="">All Conditions</option>
          <option value="healthy">Healthy</option>
          <option value="watch">Watch</option>
          <option value="degrading">Degrading</option>
          <option value="critical">Critical</option>
          <option value="offline">Offline</option>
        </select>
        <select
          value={critFilter}
          onChange={(e) => setCritFilter(e.target.value)}
          className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]"
        >
          <option value="">All Criticalities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase tracking-wider text-[#475569]">
            <tr>
              <th className="px-3 py-2.5">Asset ID</th>
              <th className="px-3 py-2.5">Machine Name</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Manufacturer / Model</th>
              <th className="px-3 py-2.5">Plant / Line</th>
              <th className="px-3 py-2.5">Criticality</th>
              <th className="px-3 py-2.5">Condition</th>
              <th className="px-3 py-2.5">Health</th>
              <th className="px-3 py-2.5">Failure Prob</th>
              <th className="px-3 py-2.5">Last / Next Maint</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]/70">
            {isLoading ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-[#475569]">
                  Loading asset registry...
                </td>
              </tr>
            ) : machines.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-[#475569]">
                  No equipment records match your active filters.
                </td>
              </tr>
            ) : (
              machines.map((m) => (
                <tr key={m.id} className="hover:bg-[#F8FAFC]/70">
                  <td className="px-3 py-2.5 font-bold text-[#0284C7]">
                    <Link to={`/assets/${m.id}`} className="hover:underline">
                      {m.asset_code}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                    <Link to={`/assets/${m.id}`} className="hover:underline">
                      {m.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-[#475569]">{m.machine_type}</td>
                  <td className="px-3 py-2.5 text-[#475569]">
                    {m.manufacturer} {m.model}
                    <div className="text-[10px] text-[#64748B]">{m.serial_number}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[#475569]">
                    <div>{m.plant_name}</div>
                    <div className="text-[10px] text-[#64748B]">{m.line_name || 'Plant Level'}</div>
                  </td>
                  <td className="px-3 py-2.5 uppercase font-semibold text-[#0F172A]">{m.criticality}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={m.operating_status} compact />
                  </td>
                  <td className="px-3 py-2.5 font-bold tabular-nums text-[#0F172A]">
                    {m.health_index !== null ? `${Math.round(m.health_index)}/100` : '--'}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-[#D97706]">
                    {m.failure_probability !== null ? `${m.failure_probability}%` : '--'}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-[#475569] tabular-nums">
                    <div>Last: {m.last_maintenance || 'None'}</div>
                    <div>Next: {m.next_scheduled_maintenance || 'Unscheduled'}</div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function AssetDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { hasPermission } = useAppContext()
  const [woOpen, setWoOpen] = useState(false)
  const [runningInference, setRunningInference] = useState(false)
  const [infMsg, setInfMsg] = useState<string | null>(null)
  const [docTitle, setDocTitle] = useState('')
  const [docType, setDocType] = useState('equipment_manual')
  const [docFile, setDocFile] = useState<File | null>(null)
  const [compName, setCompName] = useState('')
  const [compCode, setCompCode] = useState('')
  const [compType, setCompType] = useState('Bearing')

  const { data, isLoading, error } = useQuery<any>({
    queryKey: ['machine-detail', id],
    queryFn: () => apiFetch(`/api/machines/${id}`),
  })

  const handleRunInference = async () => {
    setRunningInference(true)
    setInfMsg(null)
    try {
      const res = await apiFetch<any>(`/api/ml/predict/${id}`, { method: 'POST' })
      setInfMsg(`Prediction updated (${res.model_version}) in ${res.latency_ms} ms.`)
      queryClient.invalidateQueries({ queryKey: ['machine-detail', id] })
    } catch (err: any) {
      setInfMsg(err.message)
    } finally {
      setRunningInference(false)
    }
  }

  const handleDocUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!docFile || !docTitle.trim()) return
    const fd = new FormData()
    fd.append('title', docTitle)
    fd.append('document_type', docType)
    fd.append('file', docFile)
    await apiFetch(`/api/machines/${id}/documents`, { method: 'POST', body: fd })
    setDocTitle('')
    setDocFile(null)
    queryClient.invalidateQueries({ queryKey: ['machine-detail', id] })
  }

  const handleAddComponent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!compName.trim() || !compCode.trim()) return
    await apiFetch(`/api/machines/${id}/components`, {
      method: 'POST',
      body: JSON.stringify({ component_code: compCode, name: compName, component_type: compType }),
    })
    setCompName('')
    setCompCode('')
    queryClient.invalidateQueries({ queryKey: ['machine-detail', id] })
  }

  if (isLoading) return <div className="p-6 text-xs text-[#475569]">Loading asset profile...</div>
  if (error || !data) return <div className="p-6 text-xs text-[#DC2626]">Failed to load asset profile.</div>

  const m = data.machine
  const pred = data.latest_prediction
  const h = data.current_health

  return (
    <div className="p-4 space-y-4 max-w-[1600px] mx-auto">
      {/* Top Overview Banner */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <HealthGauge value={h.health_index} size={76} />
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-bold text-[#0F172A]">
                {m.asset_code} — {m.name}
              </h1>
              <StatusBadge status={m.operating_status} />
            </div>
            <div className="mt-1 text-xs text-[#475569]">
              {m.machine_type} • {m.manufacturer} {m.model} • SN: {m.serial_number} • {m.plant_name} ({m.line_name || 'Main'})
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
              Operating Hours: {m.operating_hours} hrs • Installed: {m.installation_date || 'N/A'} • Commissioned: {m.commissioning_date || 'N/A'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunInference}
            disabled={runningInference}
            className="inline-flex items-center gap-1.5 rounded border border-[#0284C7] bg-[#0284C7]/15 px-3 py-2 text-xs font-semibold text-[#0284C7] hover:bg-[#0284C7]/25"
          >
            <Cpu className="w-3.5 h-3.5" />
            {runningInference ? 'Running ML Inference...' : 'Run Failure Inference'}
          </button>
          <button
            type="button"
            onClick={() => setWoOpen(true)}
            className="inline-flex items-center gap-1.5 rounded bg-[#EA580C] hover:bg-[#D97706] px-3 py-2 text-xs font-bold text-white"
          >
            <Wrench className="w-3.5 h-3.5" /> Create Work Order
          </button>
        </div>
      </div>

      {infMsg && (
        <div className="rounded border border-[#0284C7]/50 bg-[#0284C7]/15 px-3 py-2 text-xs text-[#0F172A]">
          {infMsg}
        </div>
      )}

      {/* Predictive Intelligence + Health History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
            Predictive Maintenance Intelligence
          </h2>
          {pred ? (
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
                  <div className="text-[10px] text-[#475569]">Failure Probability</div>
                  <div className="text-base font-bold text-[#EA580C] tabular-nums">{pred.failure_probability}%</div>
                </div>
                <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
                  <div className="text-[10px] text-[#475569]">Model Confidence</div>
                  <div className="text-base font-bold text-[#0284C7] tabular-nums">{pred.confidence}%</div>
                </div>
                <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
                  <div className="text-[10px] text-[#475569]">Estimated RUL</div>
                  <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {pred.rul_supported && pred.estimated_rul !== null
                      ? `${pred.estimated_rul} ± ${pred.rul_uncertainty}d`
                      : 'Unsupported'}
                  </div>
                </div>
              </div>
              <div>
                <span className="text-[#475569]">Diagnosed Fault: </span>
                <span className="font-semibold text-[#0F172A]">{pred.predicted_fault}</span>
              </div>
              <div>
                <div className="text-[#475569] mb-1">Advisory Action (requires human approval):</div>
                <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2 text-[#0F172A]">
                  {pred.recommended_action}
                </div>
              </div>
              <div>
                <div className="text-[#475569] mb-1">Contributing Feature Evidence:</div>
                <ul className="space-y-1">
                  {(pred.evidence?.signals || []).map((s: string, i: number) => (
                    <li key={i} className="flex items-center gap-2 text-[#0F172A]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#EA580C]" /> {s}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#64748B]">No ML predictions recorded yet.</div>
          )}
        </div>

        {/* Health History Chart */}
        <div className="lg:col-span-7 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2">
            Health Index Trend & Previous Predictions
          </h2>
          <div className="h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.health_history}>
                <CartesianGrid stroke="#1E3048" strokeDasharray="3 3" />
                <XAxis
                  dataKey="calculated_at"
                  tickFormatter={(v) => new Date(v).toLocaleDateString()}
                  tick={{ fill: '#475569', fontSize: 10 }}
                />
                <YAxis domain={[0, 100]} tick={{ fill: '#475569', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', fontSize: '11px' }}
                />
                <Line type="monotone" dataKey="health_index" stroke="#059669" strokeWidth={2} dot />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Components & Sensors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
            Components ({data.components.length})
          </h2>
          <div className="space-y-2">
            {data.components.map((c: any) => (
              <div key={c.id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 text-xs">
                <div className="flex justify-between font-semibold text-[#0F172A]">
                  <span>{c.component_code} — {c.name}</span>
                  <StatusBadge status={c.status} compact />
                </div>
                <div className="text-[11px] text-[#475569] mt-0.5">{c.component_type} • {c.manufacturer} {c.model}</div>
              </div>
            ))}
          </div>
          {hasPermission('assets:write') && (
            <form onSubmit={handleAddComponent} className="pt-2 border-t border-[#CBD5E1] space-y-2 text-xs">
              <div className="font-semibold text-[#0F172A]">Add Component</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={compCode}
                  onChange={(e) => setCompCode(e.target.value)}
                  placeholder="Code (e.g. BRG-02)"
                  className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[#0F172A]"
                />
                <input
                  value={compType}
                  onChange={(e) => setCompType(e.target.value)}
                  placeholder="Type"
                  className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[#0F172A]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="Component name"
                  className="flex-1 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[#0F172A]"
                />
                <button type="submit" className="rounded bg-[#0284C7] px-3 py-1 font-semibold text-white">
                  Add
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="lg:col-span-8 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Sensor Inventory & Trends ({data.sensors.length})
            </h2>
            {hasPermission('sensors:write') && (
              <Link to={`/sensor-registration?machine_id=${m.id}`} className="text-xs text-[#0284C7] hover:underline">
                + Assign Sensor
              </Link>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.sensors.map((s: any) => (
              <Link
                key={s.id}
                to={`/sensors/${s.id}`}
                className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 hover:border-[#0284C7] transition-colors block"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-[#0F172A]">{s.sensor_code} — {s.name}</span>
                  <StatusBadge status={s.status} compact />
                </div>
                <div className="flex items-center justify-between text-xs text-[#475569] tabular-nums">
                  <span>Latest: <strong className="text-[#0F172A]">{s.last_value ?? '--'} {s.unit}</strong></span>
                  <span>Warn: {s.warning_threshold !== null ? Number(s.warning_threshold).toFixed(2).replace(/\.00$/, '') : '--'} / Crit: {s.critical_threshold !== null ? Number(s.critical_threshold).toFixed(2).replace(/\.00$/, '') : '--'}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Work Orders, Alerts, Spare Parts, Documents, Lifecycle */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
          <h2 className="font-bold uppercase tracking-wider text-[#475569]">Open Alerts & Fault History</h2>
          {data.alerts.length === 0 ? (
            <div className="text-[#64748B]">No alerts recorded.</div>
          ) : (
            data.alerts.slice(0, 6).map((a: any) => (
              <Link key={a.id} to={`/alerts/${a.id}`} className="block rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2 hover:border-[#0284C7]">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#0F172A]">{a.alert_code}</span>
                  <StatusBadge status={a.severity} compact />
                </div>
                <div className="text-[#475569] mt-0.5 truncate">{a.title}</div>
              </Link>
            ))
          )}
        </div>

        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
          <h2 className="font-bold uppercase tracking-wider text-[#475569]">Work Orders & Compatible Parts</h2>
          {data.work_orders.slice(0, 4).map((w: any) => (
            <Link key={w.id} to={`/work-orders/${w.id}`} className="block rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2 hover:border-[#0284C7]">
              <div className="flex justify-between">
                <span className="font-semibold text-[#0284C7]">{w.work_order_number}</span>
                <span className="uppercase text-[10px] text-[#475569]">{w.status.replace(/_/g, ' ')}</span>
              </div>
              <div className="text-[#0F172A] truncate">{w.title}</div>
            </Link>
          ))}
          <div className="pt-2 border-t border-[#CBD5E1] font-semibold text-[#475569]">Compatible Spare Parts</div>
          {data.spare_parts.map((sp: any) => (
            <Link key={sp.id} to={`/spare-parts/${sp.id}`} className="flex justify-between rounded bg-[#FFFFFF] px-2 py-1.5">
              <span className="text-[#0F172A]">{sp.part_number} — {sp.name}</span>
              <span className="tabular-nums text-[#059669]">Avail: {sp.available_quantity}</span>
            </Link>
          ))}
        </div>

        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
          <h2 className="font-bold uppercase tracking-wider text-[#475569]">Documents & Manuals</h2>
          {data.documents.map((d: any) => (
            <div key={d.id} className="flex items-center justify-between rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2">
              <div className="flex items-center gap-2 truncate">
                <FileText className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <span className="truncate text-[#0F172A]">{d.title}</span>
              </div>
              <a
                href={`/api/documents/${d.id}/download`}
                onClick={(e) => {
                  const tok = getToken()
                  if (!tok) return
                  e.preventDefault()
                  fetch(`/api/documents/${d.id}/download`, { headers: { Authorization: `Bearer ${tok}` } })
                    .then((r) => r.blob())
                    .then((b) => {
                      const u = URL.createObjectURL(b)
                      window.open(u, '_blank')
                    })
                }}
                className="text-[#0284C7] hover:underline shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
          {hasPermission('assets:write') && (
            <form onSubmit={handleDocUpload} className="pt-2 border-t border-[#CBD5E1] space-y-2">
              <input
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title"
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[#0F172A]"
                required
              />
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[#0F172A]"
              >
                <option value="equipment_manual">Equipment Manual</option>
                <option value="maintenance_manual">Maintenance Manual</option>
                <option value="technical_spec">Technical Specification</option>
                <option value="inspection_report">Inspection Report</option>
                <option value="warranty">Warranty Certificate</option>
              </select>
              <input type="file" onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="w-full text-[11px]" required />
              <button type="submit" className="inline-flex items-center gap-1 rounded bg-[#0284C7] px-3 py-1 font-semibold text-white">
                <Upload className="w-3 h-3" /> Attach Document
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Chronological Equipment Lifecycle & Part Replacement Calculation */}
      {data.part_replacement && (
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold uppercase tracking-wider text-[#475569]">
              Replacement of Parts Calculation
            </h2>
            <span className="text-[11px] text-[#64748B]">{data.part_replacement.formula}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
              <div className="text-[10px] text-[#475569]">Rated Power</div>
              <div className="text-sm font-bold text-[#059669] tabular-nums">{m.rated_power_kw} kW</div>
            </div>
            <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
              <div className="text-[10px] text-[#475569]">Estimated Parts Cost</div>
              <div className="text-sm font-bold text-[#0F172A] tabular-nums">${data.part_replacement.estimated_parts_cost.toFixed(2)}</div>
            </div>
            <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
              <div className="text-[10px] text-[#475569]">Labor ({data.part_replacement.estimated_labor_hours}h @ ${data.part_replacement.labor_rate_usd}/h)</div>
              <div className="text-sm font-bold text-[#0F172A] tabular-nums">${data.part_replacement.estimated_labor_cost.toFixed(2)}</div>
            </div>
            <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5">
              <div className="text-[10px] text-[#475569]">Total Replacement Cost</div>
              <div className="text-sm font-bold text-[#EA580C] tabular-nums">${data.part_replacement.estimated_total_cost.toFixed(2)}</div>
            </div>
          </div>
          {data.part_replacement.compatible_parts?.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {data.part_replacement.compatible_parts.map((cp: any) => (
                <div key={cp.part_id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#0F172A]">{cp.part_number} — {cp.name}</div>
                    <div className="text-[11px] text-[#475569]">Avail: {cp.available_quantity} (Min {cp.minimum_stock}) • Lead: {cp.lead_time_days}d • ${cp.unit_cost}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-[#0284C7]">{cp.action_status.replace(/_/g, ' ')}</div>
                    {cp.order_by_days !== null && <div className="text-[10px] text-[#D97706] tabular-nums">Order within {cp.order_by_days} days</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chronological Equipment Lifecycle */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-3">
          Chronological Equipment Lifecycle & Maintenance History
        </h2>
        <div className="space-y-2 text-xs">
          {data.lifecycle.map((ev: any, idx: number) => (
            <div key={idx} className="flex items-start gap-3 border-l-2 border-[#CBD5E1] pl-3 py-1">
              <span className="text-[11px] text-[#475569] tabular-nums w-24 shrink-0">
                {new Date(ev.date).toLocaleDateString()}
              </span>
              <div>
                <span className="font-semibold text-[#0F172A]">{ev.title}</span>
                <div className="text-[#475569]">{ev.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <WorkOrderModal
        open={woOpen}
        onClose={() => setWoOpen(false)}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['machine-detail', id] })}
        defaultMachineId={m.id}
        defaultAssetCode={m.asset_code}
        defaultTitle={`Maintenance Inspection — ${m.asset_code}`}
        defaultDescription={pred?.recommended_action || `Scheduled engineering inspection for ${m.name}.`}
      />
    </div>
  )
}

export function AssetRegistrationPage() {
  const navigate = useNavigate()
  const { plantId } = useAppContext()
  const { data: plants = [] } = useQuery<any[]>({
    queryKey: ['plants'],
    queryFn: () => apiFetch('/api/plants'),
  })

  const [selectedPlantId, setSelectedPlantId] = useState<number>(plantId || 1)
  const [lineId, setLineId] = useState<string>('')
  const [assetCode, setAssetCode] = useState('')
  const [name, setName] = useState('')
  const [machineType, setMachineType] = useState('Centrifugal Pump')
  const [manufacturer, setManufacturer] = useState('')
  const [model, setModel] = useState('')
  const [serialNumber, setSerialNumber] = useState('')
  const [criticality, setCriticality] = useState('high')
  const [department, setDepartment] = useState('Pump House')
  const [layoutX, setLayoutX] = useState('50')
  const [layoutY, setLayoutY] = useState('50')
  const [compName, setCompName] = useState('Drive-End Bearing')
  const [sensorCode, setSensorCode] = useState('')
  const [sensorType, setSensorType] = useState('vibration')
  const [sensorUnit, setSensorUnit] = useState('mm/s')
  const [warnThresh, setWarnThresh] = useState('4.2')
  const [critThresh, setCritThresh] = useState('5.5')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const activePlant = plants.find((p) => p.id === selectedPlantId) || plants[0]
  const lines = activePlant ? activePlant.areas.flatMap((a: any) => a.lines) : []

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const m = await apiFetch<{ id: number }>('/api/machines', {
        method: 'POST',
        body: JSON.stringify({
          plant_id: activePlant?.id || selectedPlantId,
          production_line_id: lineId ? Number(lineId) : null,
          asset_code: assetCode,
          name,
          machine_type: machineType,
          manufacturer,
          model,
          serial_number: serialNumber,
          criticality,
          department,
          layout_x: Number(layoutX),
          layout_y: Number(layoutY),
        }),
      })
      let compId: number | null = null
      if (compName.trim()) {
        const comp = await apiFetch<{ id: number }>(`/api/machines/${m.id}/components`, {
          method: 'POST',
          body: JSON.stringify({
            component_code: `${assetCode.toUpperCase()}-C1`,
            name: compName,
            component_type: 'Mechanical Assembly',
          }),
        })
        compId = comp.id
      }
      if (sensorCode.trim()) {
        await apiFetch('/api/sensors', {
          method: 'POST',
          body: JSON.stringify({
            machine_id: m.id,
            component_id: compId,
            sensor_code: sensorCode,
            name: `${sensorType.replace(/_/g, ' ')} Sensor`,
            sensor_type: sensorType,
            unit: sensorUnit,
            warning_threshold: Number(warnThresh),
            critical_threshold: Number(critThresh),
            source_type: 'rest_api',
          }),
        })
      }
      navigate(`/assets/${m.id}`)
    } catch (err: any) {
      setError(err.message || 'Registration failed.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-4 max-w-3xl mx-auto space-y-4">
      <h1 className="text-lg font-bold text-[#0F172A]">Register Industrial Asset</h1>
      <form onSubmit={handleSubmit} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-5 space-y-4 text-xs">
        {error && <div className="rounded border border-[#DC2626]/50 bg-[#DC2626]/15 p-2.5 text-[#DC2626]">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block mb-1 text-[#475569]">Plant</label>
            <select
              value={activePlant?.id || selectedPlantId}
              onChange={(e) => setSelectedPlantId(Number(e.target.value))}
              className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]"
            >
              {plants.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Production Line</label>
            <select
              value={lineId}
              onChange={(e) => setLineId(e.target.value)}
              className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]"
            >
              <option value="">Select Line</option>
              {lines.map((l: any) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Asset Code *</label>
            <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)} required placeholder="e.g. P-109" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Machine Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Auxiliary Cooling Pump" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Equipment Category</label>
            <select value={machineType} onChange={(e) => setMachineType(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
              {EQUIPMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Criticality</label>
            <select value={criticality} onChange={(e) => setCriticality(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Manufacturer</label>
            <input value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Model & Serial</label>
            <div className="grid grid-cols-2 gap-2">
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Model" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
              <input value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} placeholder="Serial" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
            </div>
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Department</label>
            <input value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Plant Map Coordinates (X%, Y%)</label>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="5" max="95" value={layoutX} onChange={(e) => setLayoutX(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
              <input type="number" min="5" max="95" value={layoutY} onChange={(e) => setLayoutY(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
            </div>
          </div>
        </div>

        <div className="border-t border-[#CBD5E1] pt-3 space-y-3">
          <div className="font-semibold text-[#0F172A]">Initial Component & Sensor (Optional)</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="Primary Component" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
            <input value={sensorCode} onChange={(e) => setSensorCode(e.target.value)} placeholder="Sensor Code (e.g. P-109-VIB)" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
            <div className="grid grid-cols-3 gap-1">
              <input value={sensorType} onChange={(e) => setSensorType(e.target.value)} placeholder="Type" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
              <input value={sensorUnit} onChange={(e) => setSensorUnit(e.target.value)} placeholder="Unit" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
              <input value={critThresh} onChange={(e) => setCritThresh(e.target.value)} placeholder="Crit" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]" />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Link to="/assets" className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2 text-[#475569]">Cancel</Link>
          <button type="submit" disabled={saving} className="rounded bg-[#EA580C] px-5 py-2 font-bold text-white">
            {saving ? 'Registering...' : 'Register Asset'}
          </button>
        </div>
      </form>
    </div>
  )
}
