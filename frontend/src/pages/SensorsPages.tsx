import React, { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, Download, Plus, Save } from 'lucide-react'
import {
  Area,
  AreaChart,
  Brush,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'
import { StatusBadge } from '../components/StatusBadge'

export function SensorsPage() {
  const { hasPermission } = useAppContext()
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const qs = new URLSearchParams()
  if (typeFilter) qs.set('sensor_type', typeFilter)
  if (statusFilter) qs.set('status', statusFilter)

  const { data: sensors = [], isLoading } = useQuery<any[]>({
    queryKey: ['sensors', qs.toString()],
    queryFn: () => apiFetch(`/api/sensors?${qs.toString()}`),
  })

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Sensor Telemetry & Data Quality</h1>
          <p className="text-xs text-[#475569]">
            Registered mechanical, thermal, electrical, and process sensors with threshold and quality monitoring.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/data-ingestion" className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0284C7] hover:border-[#0284C7]">
            Ingest Telemetry
          </Link>
          {hasPermission('sensors:write') && (
            <Link to="/sensor-registration" className="inline-flex items-center gap-1.5 rounded bg-[#EA580C] px-3 py-2 text-xs font-bold text-white">
              <Plus className="w-4 h-4" /> Register Sensor
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-xs">
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]">
          <option value="">All Sensor Types</option>
          <option value="vibration">Vibration</option>
          <option value="bearing_temperature">Bearing Temperature</option>
          <option value="motor_current">Motor Current</option>
          <option value="pressure">Pressure</option>
          <option value="rpm">RPM</option>
          <option value="flow_rate">Flow Rate</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]">
          <option value="">All Statuses</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
        </select>
      </div>

      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase tracking-wider text-[#475569]">
            <tr>
              <th className="px-3 py-2.5">Sensor Code</th>
              <th className="px-3 py-2.5">Name</th>
              <th className="px-3 py-2.5">Asset</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Current Value</th>
              <th className="px-3 py-2.5">Warn / Crit</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Data Quality</th>
              <th className="px-3 py-2.5">Source</th>
              <th className="px-3 py-2.5">Last Reading</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]/70">
            {isLoading ? (
              <tr><td colSpan={10} className="px-4 py-8 text-center text-[#475569]">Loading sensors...</td></tr>
            ) : sensors.map((s) => (
              <tr key={s.id} className="hover:bg-[#F8FAFC]/70">
                <td className="px-3 py-2.5 font-bold text-[#0284C7]">
                  <Link to={`/sensors/${s.id}`} className="hover:underline">{s.sensor_code}</Link>
                </td>
                <td className="px-3 py-2.5 text-[#0F172A]">{s.name}</td>
                <td className="px-3 py-2.5">
                  <Link to={`/assets/${s.machine_id}`} className="text-[#0284C7] hover:underline">{s.asset_code}</Link>
                </td>
                <td className="px-3 py-2.5 text-[#475569]">{s.sensor_type}</td>
                <td className="px-3 py-2.5 font-bold tabular-nums text-[#0F172A]">
                  {s.last_value !== null ? `${s.last_value} ${s.unit}` : '--'}
                </td>
                <td className="px-3 py-2.5 tabular-nums text-[#475569]">
                  {s.warning_threshold ?? '--'} / {s.critical_threshold ?? '--'} {s.unit}
                </td>
                <td className="px-3 py-2.5"><StatusBadge status={s.status} compact /></td>
                <td className="px-3 py-2.5 uppercase text-[11px] text-[#059669]">{s.data_quality_status}</td>
                <td className="px-3 py-2.5 text-[11px] text-[#475569]">{s.source_type}</td>
                <td className="px-3 py-2.5 text-[11px] text-[#475569] tabular-nums">
                  {s.last_reading_at ? new Date(s.last_reading_at).toLocaleString() : 'Never'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function SensorDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { hasPermission } = useAppContext()
  const [range, setRange] = useState('24h')
  const [warnEdit, setWarnEdit] = useState('')
  const [critEdit, setCritEdit] = useState('')
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  const { data, isLoading } = useQuery<any>({
    queryKey: ['sensor-detail', id, range],
    queryFn: async () => {
      const res = await apiFetch<any>(`/api/sensors/${id}?range_key=${range}`)
      setWarnEdit(String(res.sensor.warning_threshold ?? ''))
      setCritEdit(String(res.sensor.critical_threshold ?? ''))
      return res
    },
  })

  const saveThresholds = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch(`/api/sensors/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        warning_threshold: warnEdit ? Number(warnEdit) : null,
        critical_threshold: critEdit ? Number(critEdit) : null,
      }),
    })
    setSavedMsg('Thresholds updated.')
    queryClient.invalidateQueries({ queryKey: ['sensor-detail', id] })
  }

  if (isLoading || !data) return <div className="p-6 text-xs text-[#475569]">Loading sensor telemetry...</div>
  const { sensor, stats, points } = data
  const vals = points.filter((p: any) => p.value !== null).map((p: any) => p.value)
  const yMax = Math.ceil(Math.max(...vals, sensor.critical_threshold || 10) * 1.15)

  return (
    <div className="p-4 space-y-4 max-w-[1500px] mx-auto">
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#0284C7]" />
            <h1 className="text-lg font-bold text-[#0F172A]">
              {sensor.sensor_code} — {sensor.name}
            </h1>
            <StatusBadge status={sensor.status} />
          </div>
          <div className="text-xs text-[#475569] mt-1">
            Asset: <Link to={`/assets/${sensor.machine_id}`} className="text-[#0284C7] hover:underline">{sensor.asset_code} ({sensor.machine_name})</Link> • Unit: {sensor.unit} • Interval: {sensor.sampling_interval}s • Calibration: {sensor.calibration_date || 'Unrecorded'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {['1h', '6h', '24h', '7d', '30d'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded px-2.5 py-1 font-semibold border ${
                range === r ? 'bg-[#EA580C] border-[#EA580C] text-white' : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]'
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
          <a
            href={`/api/sensors/${id}/export`}
            className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 font-semibold text-[#0284C7]"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
        </div>
      </div>

      {/* Telemetry Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
        {[
          { label: 'Current', val: stats.current_value !== null ? `${stats.current_value} ${sensor.unit}` : '--' },
          { label: 'Previous', val: stats.previous_value !== null ? `${stats.previous_value} ${sensor.unit}` : '--' },
          { label: 'Minimum', val: stats.min !== null ? `${stats.min} ${sensor.unit}` : '--' },
          { label: 'Maximum', val: stats.max !== null ? `${stats.max} ${sensor.unit}` : '--' },
          { label: 'Average', val: stats.average !== null ? `${stats.average} ${sensor.unit}` : '--' },
          { label: 'Trend Delta', val: stats.trend_delta !== null ? `${stats.trend_delta >= 0 ? '+' : ''}${stats.trend_delta}` : '--' },
          { label: 'Freshness', val: stats.freshness_status.toUpperCase() },
          { label: 'Collection Gaps', val: String(stats.gap_count) },
        ].map((k) => (
          <div key={k.label} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5">
            <div className="text-[10px] text-[#475569]">{k.label}</div>
            <div className="text-sm font-bold text-[#0F172A] tabular-nums mt-0.5">{k.val}</div>
          </div>
        ))}
      </div>

      {/* High-Resolution Chart with Zoom Brush & Gap Preservation */}
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
        <div className="h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
              <CartesianGrid stroke="#1E3048" strokeDasharray="3 3" />
              <XAxis dataKey="timestamp" tickFormatter={(v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis domain={[0, yMax]} tick={{ fill: '#475569', fontSize: 10 }} />
              {sensor.warning_threshold !== null && (
                <ReferenceArea y1={sensor.warning_threshold} y2={yMax} fill="#DC2626" fillOpacity={0.12} />
              )}
              {sensor.warning_threshold !== null && (
                <ReferenceLine y={sensor.warning_threshold} stroke="#D97706" strokeDasharray="4 4" label={{ value: 'Warning', fill: '#D97706', fontSize: 10 }} />
              )}
              {sensor.critical_threshold !== null && (
                <ReferenceLine y={sensor.critical_threshold} stroke="#DC2626" strokeDasharray="3 3" label={{ value: 'Critical', fill: '#DC2626', fontSize: 10 }} />
              )}
              <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', fontSize: '11px' }} />
              <Area type="monotone" dataKey="value" stroke="#0284C7" strokeWidth={2} fill="#0284C7" fillOpacity={0.2} connectNulls={false} isAnimationActive={false} />
              <Brush dataKey="timestamp" height={24} stroke="#0284C7" fill="#F1F5F9" tickFormatter={(v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {hasPermission('sensors:write') && (
        <form onSubmit={saveThresholds} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block mb-1 text-[#475569]">Warning Threshold ({sensor.unit})</label>
            <input type="number" step="0.01" value={warnEdit} onChange={(e) => setWarnEdit(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A] tabular-nums" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Critical Threshold ({sensor.unit})</label>
            <input type="number" step="0.01" value={critEdit} onChange={(e) => setCritEdit(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A] tabular-nums" />
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded bg-[#EA580C] px-4 py-1.5 font-bold text-white">
            <Save className="w-3.5 h-3.5" /> Save Thresholds
          </button>
          {savedMsg && <span className="text-[#059669]">{savedMsg}</span>}
        </form>
      )}
    </div>
  )
}

export function SensorRegistrationPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: machines = [] } = useQuery<any[]>({ queryKey: ['machines'], queryFn: () => apiFetch('/api/machines') })
  const [machineId, setMachineId] = useState(params.get('machine_id') || '')
  const [sensorCode, setSensorCode] = useState('')
  const [name, setName] = useState('')
  const [sensorType, setSensorType] = useState('vibration')
  const [unit, setUnit] = useState('mm/s')
  const [warnT, setWarnT] = useState('4.2')
  const [critT, setCritT] = useState('5.5')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const res = await apiFetch<{ id: number }>('/api/sensors', {
        method: 'POST',
        body: JSON.stringify({
          machine_id: Number(machineId || machines[0]?.id),
          sensor_code: sensorCode,
          name,
          sensor_type: sensorType,
          unit,
          warning_threshold: Number(warnT),
          critical_threshold: Number(critT),
        }),
      })
      navigate(`/sensors/${res.id}`)
    } catch (err: any) {
      setError(err.message)
    }
  }

  return (
    <div className="p-4 max-w-xl mx-auto space-y-4">
      <h1 className="text-lg font-bold text-[#0F172A]">Register Industrial Sensor</h1>
      <form onSubmit={handleSubmit} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-5 space-y-3 text-xs">
        {error && <div className="rounded border border-[#DC2626]/50 bg-[#DC2626]/15 p-2 text-[#DC2626]">{error}</div>}
        <div>
          <label className="block mb-1 text-[#475569]">Target Machine</label>
          <select value={machineId || machines[0]?.id || ''} onChange={(e) => setMachineId(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
            {machines.map((m) => <option key={m.id} value={m.id}>{m.asset_code} — {m.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block mb-1 text-[#475569]">Sensor Code *</label>
            <input value={sensorCode} onChange={(e) => setSensorCode(e.target.value)} required placeholder="e.g. P-104-VIB2" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Sensor Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Axial Vibration Probe" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Sensor Type</label>
            <select value={sensorType} onChange={(e) => setSensorType(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]">
              <option value="vibration">Vibration</option>
              <option value="bearing_temperature">Bearing Temperature</option>
              <option value="motor_current">Motor Current</option>
              <option value="pressure">Pressure</option>
              <option value="rpm">RPM</option>
              <option value="flow_rate">Flow Rate</option>
            </select>
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Engineering Unit</label>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} required className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Warning Threshold</label>
            <input type="number" step="0.01" value={warnT} onChange={(e) => setWarnT(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
          <div>
            <label className="block mb-1 text-[#475569]">Critical Threshold</label>
            <input type="number" step="0.01" value={critT} onChange={(e) => setCritT(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Link to="/sensors" className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2 text-[#475569]">Cancel</Link>
          <button type="submit" className="rounded bg-[#EA580C] px-5 py-2 font-bold text-white">Register Sensor</button>
        </div>
      </form>
    </div>
  )
}
