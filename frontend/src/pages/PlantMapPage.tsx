import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Cog,
  Filter,
  Package,
  Radio,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'
import { HealthGauge } from '../components/HealthGauge'
import { Plant3DCanvas, Plant3DMachine } from '../components/Plant3DCanvas'
import { StatusBadge } from '../components/StatusBadge'
import { TelemetryChart, TelemetrySeries } from '../components/TelemetryChart'
import { WorkOrderModal } from '../components/WorkOrderModal'

interface PartReplacementSummary {
  estimated_rul_days: number | null
  estimated_labor_hours: number
  estimated_labor_cost: number
  estimated_parts_cost: number
  estimated_total_cost: number
  compatible_parts: {
    part_id: number
    part_number: string
    name: string
    unit_cost: number
    available_quantity: number
    minimum_stock: number
    lead_time_days: number
    order_by_days: number | null
    action_status: string
  }[]
}

interface DashboardData {
  plant: { id: number; code: string; name: string; location: string; layout_image_url: string } | null
  areas: { id: number; name: string; label_x: number; label_y: number }[]
  lines: { id: number; name: string; area_id: number; status: string }[]
  status_counts: { healthy: number; watch: number; critical: number; offline: number }
  plant_power_kw: number
  bottling_operations?: {
    line_status: string
    bottles_per_min: number
    six_packs_per_hr: number
    filler_supply_bar: number | null
    blow_air_bar: number | null
    shrink_tunnel_temp_c: number | null
    sanitary_water_temp_c: number | null
  }
  machines: Plant3DMachine[]
  selected_machine: {
    machine_id: number
    asset_code: string
    name: string
    machine_type: string
    operating_status: string
    flow_stage: number
    flow_order: number
    upstream_asset_code: string | null
    rated_power_kw: number
    live_power_kw: number
    load_pct: number
    daily_kwh_est: number
    health_index: number | null
    health_delta: number | null
    data_sufficiency: string
    failure_probability: number | null
    probability_trend: { timestamp: string; probability_pct: number }[]
    risk_category: string
    confidence: number | null
    predicted_fault: string | null
    estimated_rul: number | null
    rul_uncertainty: number | null
    rul_supported: boolean
    evidence_signals: string[]
    recommended_action: string
    active_alerts: number
    part_replacement: PartReplacementSummary
  } | null
  telemetry_charts: TelemetrySeries[]
  sensor_health: {
    id: number
    sensor_code: string
    name: string
    sensor_type: string
    unit: string
    mount_location: string
    status: string
    data_quality_status: string
    last_value: number | null
    last_reading_at: string | null
  }[]
  event_timeline: {
    timestamp: string
    category: string
    severity: string
    message: string
    link?: string
  }[]
  maintenance_queue: {
    id: number
    work_order_number: string
    title: string
    machine_id: number
    asset_code: string
    priority: string
    status: string
    assigned_technician: string
    due_date: string | null
    due_in_days: number | null
  }[]
}

const DOT_COLOR: Record<string, string> = {
  healthy: 'bg-[#059669]',
  watch: 'bg-[#D97706]',
  degrading: 'bg-[#EA580C]',
  critical: 'bg-[#DC2626]',
  offline: 'bg-[#778397]',
}

export function PlantMapPage() {
  const {
    plantId,
    lineId,
    rangeKey,
    customStart,
    customEnd,
    selectedMachineId,
    setSelectedMachineId,
  } = useAppContext()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const [conditionFilter, setConditionFilter] = useState<string>('')
  const [typeFilter, setTypeFilter] = useState<string>('')
  const [woModalOpen, setWoModalOpen] = useState(false)
  const [liveStreamActive, setLiveStreamActive] = useState(true)
  const [focusRequest, setFocusRequest] = useState<{ machineId: number; nonce: number } | null>(null)

  const queryUrl = useMemo(() => {
    const params = new URLSearchParams()
    if (plantId) params.set('plant_id', String(plantId))
    if (lineId) params.set('line_id', String(lineId))
    if (selectedMachineId) params.set('machine_id', String(selectedMachineId))
    params.set('range_key', rangeKey)
    if (rangeKey === 'custom' && customStart && customEnd) {
      params.set('start_iso', new Date(customStart).toISOString())
      params.set('end_iso', new Date(customEnd).toISOString())
    }
    if (conditionFilter) params.set('condition', conditionFilter)
    if (typeFilter) params.set('machine_type', typeFilter)
    return `/api/dashboard?${params.toString()}`
  }, [plantId, lineId, selectedMachineId, rangeKey, customStart, customEnd, conditionFilter, typeFilter])

  const { data, isLoading, error } = useQuery<DashboardData>({
    queryKey: ['dashboard', queryUrl],
    queryFn: () => apiFetch<DashboardData>(queryUrl),
  })

  const { data: twinState } = useQuery<any>({
    queryKey: ['twin-state-summary'],
    queryFn: () => apiFetch<any>('/api/twin/state'),
    refetchInterval: liveStreamActive ? 3000 : false,
  })

  // Real-time edge telemetry polling when Live Stream is enabled
  useEffect(() => {
    if (!liveStreamActive || !data?.plant?.id) return
    const interval = window.setInterval(async () => {
      try {
        const qs = new URLSearchParams({ plant_id: String(data.plant!.id) })
        if (data.selected_machine?.machine_id) {
          qs.set('machine_id', String(data.selected_machine.machine_id))
        }
        await apiFetch(`/api/telemetry/live-poll?${qs.toString()}`, { method: 'POST' })
        queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      } catch {
        // ignore transient poll interruption
      }
    }, 8000)
    return () => window.clearInterval(interval)
  }, [liveStreamActive, data?.plant?.id, data?.selected_machine?.machine_id, queryClient])

  const machineTypes = useMemo(() => {
    if (!data?.machines) return []
    return Array.from(new Set(data.machines.map((m) => m.machine_type)))
  }, [data?.machines])

  // Dynamically rank the single most critical component across the plant for the warning banner near the 3D view
  const topCritical = useMemo(() => {
    if (!data?.machines?.length) return null
    const rank = (m: Plant3DMachine) => {
      const st = (m.twin_state || m.operating_status || '').toLowerCase()
      if (st === 'emergency_stop' || st === 'fault' || st === 'critical') return 0
      if (st === 'degrading') return 1
      if (st === 'warning' || st === 'watch') return 2
      return 3
    }
    return [...data.machines].sort((a, b) => {
      const dr = rank(a) - rank(b)
      if (dr !== 0) return dr
      return (a.health_index ?? 100) - (b.health_index ?? 100)
    })[0]
  }, [data?.machines])

  if (isLoading) {
    return (
      <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-3.5 animate-pulse">
        <div className="lg:col-span-9 h-[480px] rounded bg-[#FFFFFF] border border-[#CBD5E1]" />
        <div className="lg:col-span-3 h-[480px] rounded bg-[#FFFFFF] border border-[#CBD5E1]" />
      </div>
    )
  }

  if (error || !data || !data.plant) {
    return (
      <div className="p-6">
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-6 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">Plant telemetry unavailable</p>
          <p className="mt-1 text-xs text-[#475569]">
            {(error as Error)?.message || 'No registered industrial plant found in the database.'}
          </p>
        </div>
      </div>
    )
  }

  const sel = data.selected_machine
  const primaryPart = sel?.part_replacement?.compatible_parts?.[0]

  return (
    <div className="p-3.5 space-y-3 max-w-[1920px] mx-auto">
      {/* TOP CRITICAL COMPONENT WARNING BANNER NEAR 3D VIEW */}
      {topCritical && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-xs shadow-sm ${
            topCritical.operating_status === 'critical'
              ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
              : topCritical.operating_status === 'degrading'
              ? 'border-[#FDBA74] bg-[#FFF7ED] text-[#9A3412]'
              : 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-current/20">
              Top Critical Component
            </span>
            <span className="font-bold text-[#0F172A]">
              {topCritical.asset_code} — {topCritical.name}
            </span>
            <span className="text-[11px] font-semibold uppercase px-1.5 py-0.5 rounded bg-white/70">
              {topCritical.operating_status}
            </span>
            <span className="tabular-nums text-[11px]">
              Health: <strong>{topCritical.health_index ?? '--'}/100</strong>
            </span>
            <span className="tabular-nums text-[11px]">
              Load: <strong>{topCritical.live_power_kw} kW</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedMachineId(topCritical.id)
                setFocusRequest({ machineId: topCritical.id, nonce: Date.now() })
              }}
              className="inline-flex items-center gap-1 rounded bg-[#DC2626] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#B91C1C]"
            >
              Focus in 3D
            </button>
            <Link
              to={`/assets/${topCritical.id}`}
              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Inspect <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}

      {/* UPPER SECTION: INTERACTIVE 3D INDUSTRIAL PLANT + RIGHT MACHINE INSPECTION PANEL */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
        {/* Central 3D Plant Visualization + 4 Real-Time Telemetry Charts */}
        <div className="xl:col-span-9 flex flex-col gap-3.5">
          <div className="relative rounded-md border border-[#CBD5E1] bg-[#E2E8F0] overflow-hidden h-[410px] sm:h-[450px] lg:h-[462px] shadow-sm">
            <Plant3DCanvas
              machines={data.machines}
              areas={data.areas}
              selectedMachineId={sel?.machine_id ?? null}
              focusRequest={focusRequest}
              onSelectMachine={(id) => setSelectedMachineId(id)}
              onSelectSensor={(sid) => navigate(`/sensors/${sid}`)}
            />

            {/* Top Floating Status Legend, Plant Power & Live Telemetry Toggle */}
            <div className="absolute top-2.5 left-2.5 right-2.5 z-40 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto inline-flex flex-wrap items-center gap-3 rounded border border-[#CBD5E1] bg-white/95 px-3 py-1.5 text-xs shadow-lg">
                {[
                  { key: '', label: 'Healthy', count: data.status_counts.healthy, dot: 'bg-[#059669]' },
                  { key: 'watch', label: 'Watch', count: data.status_counts.watch, dot: 'bg-[#D97706]' },
                  { key: 'critical', label: 'Critical', count: data.status_counts.critical, dot: 'bg-[#DC2626]' },
                  { key: 'offline', label: 'Offline', count: data.status_counts.offline, dot: 'bg-[#778397]' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setConditionFilter((cur) => (cur === item.key ? '' : item.key))}
                    className={`inline-flex items-center gap-1.5 transition-opacity ${
                      conditionFilter && conditionFilter !== item.key ? 'opacity-50' : 'opacity-100'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${item.dot}`} />
                    <span className="text-[#475569]">{item.label}</span>
                    <span className="font-bold text-[#0F172A] tabular-nums">{item.count}</span>
                  </button>
                ))}
                <span className="h-3.5 w-px bg-[#CBD5E1]" />
                <span className="inline-flex items-center gap-1 text-[#059669] font-semibold tabular-nums">
                  <Zap className="w-3.5 h-3.5" /> {data.plant_power_kw} kW
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLiveStreamActive((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold shadow ${
                    liveStreamActive
                      ? 'border-[#059669]/50 bg-white/95 text-[#059669]'
                      : 'border-[#CBD5E1] bg-white/95 text-[#475569]'
                  }`}
                >
                  <Radio className={`w-3 h-3 ${liveStreamActive ? 'animate-pulse' : ''}`} />
                  {liveStreamActive ? 'Live Telemetry: ON' : 'Live Telemetry: PAUSED'}
                </button>

                <div className="hidden sm:flex items-center gap-1 rounded border border-[#CBD5E1] bg-white/95 px-2.5 py-1 text-[11px] shadow">
                  <Filter className="w-3 h-3 text-[#475569]" />
                  <select
                    aria-label="Filter equipment type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="bg-transparent text-[#0F172A] focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#FFFFFF]">All Equipment Types ({data.machines.length})</option>
                    {machineTypes.map((t) => (
                      <option key={t} value={t} className="bg-[#FFFFFF]">{t}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* LIVE DRINKING WATER BOTTLING LINE & BOTTLING PLANT OPERATIONS BAR */}
          {(twinState?.kpis || data.bottling_operations) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-[11px]">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    twinState?.global_estop
                      ? 'bg-[#DC2626]'
                      : (twinState?.kpis?.bottles_per_minute ?? data.bottling_operations?.bottles_per_min ?? 0) > 0
                      ? 'bg-[#059669] animate-pulse'
                      : 'bg-[#D97706]'
                  }`}
                />
                <span className="font-bold tracking-wider text-[#0F172A]">BOTTLING PLANT</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    twinState?.global_estop
                      ? 'bg-[#DC2626]/20 text-[#DC2626]'
                      : (twinState?.kpis?.bottles_per_minute ?? 240) > 0
                      ? 'bg-[#059669]/15 text-[#059669]'
                      : 'bg-[#D97706]/15 text-[#D97706]'
                  }`}
                >
                  {twinState?.global_estop
                    ? 'E-STOP'
                    : (twinState?.kpis?.bottles_per_minute ?? 240) > 0
                    ? 'RUNNING'
                    : 'INTERLOCKED'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[#475569] tabular-nums">
                <span>
                  Units: <strong className="text-[#0F172A]">{twinState?.kpis?.running_machines ?? data.machines.length}/{twinState?.kpis?.total_machines ?? data.machines.length}</strong>
                </span>
                <span>
                  Bottling: <strong className="text-[#0284C7]">{twinState?.kpis?.bottles_per_minute ?? data.bottling_operations?.bottles_per_min ?? 0} BPM</strong>
                </span>
                <span>
                  RO Rec: <strong className="text-[#059669]">{twinState?.kpis?.water_recovery_pct ?? 72.5}%</strong>
                </span>
                <span>
                  Treated: <strong className="text-[#0F172A]">{twinState?.kpis?.treated_water_tank_pct ?? 74}%</strong>
                </span>
                <span>
                  Filled: <strong className="text-[#0F172A]">{(twinState?.kpis?.bottles_filled ?? 247880).toLocaleString()}</strong>
                </span>
                <span>
                  Rack: <strong className="text-[#0284C7]">{twinState?.kpis?.pallets_in_storage ?? 44} plts</strong>
                </span>
                <span>
                  Dispatched: <strong className="text-[#059669]">{twinState?.kpis?.pallets_dispatched ?? 213} plts</strong>
                  {twinState?.kpis?.forklift_trips ? (
                    <span className="ml-1 text-[10px] text-[#475569]">
                      ({twinState.kpis.forklift_trips} trips · {twinState.kpis.forklift_status || 'CARRYING'})
                    </span>
                  ) : null}
                </span>
                <Link
                  to="/process-monitoring"
                  className="font-semibold text-[#0284C7] hover:underline"
                >
                  Operations & Faults →
                </Link>
              </div>
            </div>
          )}

          {/* TELEMETRY ROW: 4 REAL-TIME SENSOR CHARTS (Vibration, Temp, Pressure, Power Consumption) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.telemetry_charts.length > 0 ? (
              data.telemetry_charts.map((series) => (
                <TelemetryChart key={series.sensor_id} series={series} />
              ))
            ) : (
              <div className="col-span-4 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-6 text-center text-xs text-[#475569]">
                No sensor telemetry recorded for this asset yet.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: MACHINE INSPECTION + POWER + PARTS REPLACEMENT + SENSOR HEALTH */}
        <div className="xl:col-span-3 flex flex-col gap-3.5">
          {/* Machine Inspection Panel */}
          <div className="flex-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 flex flex-col justify-between gap-3">
            {sel ? (
              <>
                <div className="space-y-3">
                  {/* Machine Title & Flow Stage */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/assets/${sel.machine_id}`}
                        className="text-[14px] font-bold text-[#0F172A] hover:text-[#0284C7] truncate block"
                      >
                        {sel.asset_code} | {sel.machine_type}
                      </Link>
                      <div className="text-[11px] text-[#475569] truncate">
                        Stage {sel.flow_stage}.{sel.flow_order}
                        {sel.upstream_asset_code ? ` ← ${sel.upstream_asset_code}` : ' (Supply Root)'}
                      </div>
                    </div>
                    <span className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 ${DOT_COLOR[sel.operating_status] || 'bg-[#059669]'}`} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={sel.operating_status} />
                    <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-semibold text-[#059669] tabular-nums">
                      <Zap className="w-3 h-3" /> {sel.live_power_kw} kW ({sel.load_pct}%)
                    </span>
                  </div>

                  {/* Health Index Gauge */}
                  <div className="flex items-center gap-3.5 border-y border-[#CBD5E1] py-2.5">
                    <HealthGauge value={sel.health_index} size={70} />
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#475569] font-medium">Health Index</div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[18px] font-bold text-[#0F172A] tabular-nums">
                          {sel.health_index !== null ? `${Math.round(sel.health_index)} / 100` : 'Unavailable'}
                        </span>
                        {sel.health_delta !== null && (
                          <span
                            className={`text-[11px] font-semibold tabular-nums ${
                              sel.health_delta < 0 ? 'text-[#DC2626]' : 'text-[#059669]'
                            }`}
                          >
                            {sel.health_delta < 0 ? `↓ ${Math.abs(sel.health_delta)}%` : `↑ ${sel.health_delta}%`}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#64748B] tabular-nums">
                        Est. Daily Energy: {sel.daily_kwh_est} kWh/day
                      </div>
                    </div>
                  </div>

                  {/* Failure Probability Sparkline */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[#475569] font-medium">Failure Probability</span>
                      <span className="rounded bg-[#EA580C] px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {sel.failure_probability !== null ? `${Math.round(sel.failure_probability)}%` : 'N/A'}
                      </span>
                    </div>
                    <div className="h-[42px] w-full rounded bg-[#FFFFFF] border border-[#CBD5E1]/70 px-1 pt-1">
                      {sel.probability_trend.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={sel.probability_trend}>
                            <Area
                              type="monotone"
                              dataKey="probability_pct"
                              stroke="#EA580C"
                              strokeWidth={2}
                              fill="#EA580C"
                              fillOpacity={0.2}
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-[10px] text-[#64748B]">
                          Single snapshot
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Estimated RUL & Likely Fault */}
                  <div className="grid grid-cols-2 gap-2 border-t border-[#CBD5E1] pt-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-[#475569]">Estimated RUL</div>
                      <div className="mt-0.5 font-bold text-[#0F172A] tabular-nums">
                        {sel.rul_supported && sel.estimated_rul !== null
                          ? `${Math.max(1, Math.round(sel.estimated_rul - (sel.rul_uncertainty || 2)))}–${Math.round(
                              sel.estimated_rul + (sel.rul_uncertainty || 2)
                            )}d`
                          : 'Nominal'}
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-[10px] text-[#475569]">
                        <Cog className="w-3 h-3" /> Likely Fault
                      </div>
                      <div className="mt-0.5 font-semibold text-[#0F172A] truncate" title={sel.predicted_fault || ''}>
                        {sel.predicted_fault || 'Normal Operation'}
                      </div>
                    </div>
                  </div>

                  {/* Part Replacement Calculation Card */}
                  <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-[#0284C7]" /> Part Replacement Calc
                      </span>
                      <span className="font-bold text-[#D97706] tabular-nums">
                        ${sel.part_replacement.estimated_total_cost.toFixed(0)} est.
                      </span>
                    </div>
                    {primaryPart ? (
                      <div className="space-y-0.5 text-[#475569]">
                        <div className="flex justify-between">
                          <span className="truncate pr-2">{primaryPart.part_number}</span>
                          <span className="tabular-nums text-[#0F172A]">Avail: {primaryPart.available_quantity}</span>
                        </div>
                        <div className="flex justify-between text-[10px]">
                          <span>Lead: {primaryPart.lead_time_days}d • Labor: {sel.part_replacement.estimated_labor_hours}h</span>
                          <span className="font-semibold text-[#0284C7]">
                            {primaryPart.order_by_days !== null ? `Order in ${primaryPart.order_by_days}d` : primaryPart.action_status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-[#64748B]">
                        Est. Labor: {sel.part_replacement.estimated_labor_hours}h (${sel.part_replacement.estimated_labor_cost})
                      </div>
                    )}
                  </div>

                  {/* Key Evidence */}
                  <div>
                    <div className="text-[11px] font-semibold text-[#0F172A] mb-1">Key Evidence</div>
                    <ul className="space-y-1">
                      {sel.evidence_signals.slice(0, 2).map((ev, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-[11px] text-[#475569] leading-snug">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#EA580C] shrink-0" />
                          <span>{ev}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setWoModalOpen(true)}
                    className="w-full flex items-center justify-center gap-2 rounded bg-[#EA580C] hover:bg-[#D97706] px-3 py-2 text-xs font-bold text-white transition-colors"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Create Work Order
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <Link
                    to={`/assets/${sel.machine_id}`}
                    className="block text-center text-[11px] font-medium text-[#0284C7] hover:underline"
                  >
                    Open Full Asset Profile →
                  </Link>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-[#475569]">
                Click any 3D machine on the plant floor to inspect live sensors and replacement calculations.
              </div>
            )}
          </div>

          {/* Sensor Health Panel (with physical mount locations) */}
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3.5">
            <div className="text-xs font-bold text-[#0F172A] mb-2">Mounted Sensor Health</div>
            <div className="space-y-2">
              {data.sensor_health.slice(0, 5).map((s) => {
                const isOk = s.status === 'online' && s.data_quality_status === 'valid'
                const isOff = s.status === 'offline'
                return (
                  <Link
                    key={s.id}
                    to={`/sensors/${s.id}`}
                    className="flex items-center justify-between text-xs hover:bg-[#F8FAFC] rounded px-1.5 py-0.5 -mx-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOff ? (
                        <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                      ) : isOk ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[#0F172A] truncate">{s.name}</div>
                        <div className="text-[10px] text-[#64748B] capitalize truncate">{s.mount_location.replace(/_/g, ' ')}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#0F172A] tabular-nums shrink-0">
                      {s.last_value !== null ? `${s.last_value} ${s.unit}` : s.status}
                    </span>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION: EVENT TIMELINE + MAINTENANCE QUEUE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        <div className="xl:col-span-9 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3.5">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <Clock className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>Event Timeline</span>
            </div>
            <Link to="/alerts" className="text-[11px] text-[#0284C7] hover:underline">
              Inspect Alerts →
            </Link>
          </div>

          {data.event_timeline.length === 0 ? (
            <div className="py-4 text-xs text-[#64748B]">No recent events recorded for this filter.</div>
          ) : (
            <div className="space-y-1.5">
              {data.event_timeline.slice(0, 4).map((ev, i) => {
                const dot =
                  ev.severity === 'critical'
                    ? 'bg-[#DC2626]'
                    : ev.severity === 'warning' || ev.category === 'anomaly'
                    ? 'bg-[#EA580C]'
                    : ev.category === 'prediction'
                    ? 'bg-[#0284C7]'
                    : 'bg-[#059669]'
                const timeStr = new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                return (
                  <div key={i} className="flex items-center gap-3 text-xs py-0.5">
                    <span className="text-[11px] text-[#475569] tabular-nums w-12 shrink-0">{timeStr}</span>
                    <span className={`h-2 w-2 rounded-full ${dot} shrink-0`} />
                    {ev.link ? (
                      <Link to={ev.link} className="text-[#0F172A] hover:text-[#0284C7] truncate">
                        {ev.message}
                      </Link>
                    ) : (
                      <span className="text-[#0F172A] truncate">{ev.message}</span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="xl:col-span-3 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>Maintenance Queue</span>
            </div>
            <Link to="/maintenance" className="text-[11px] font-medium text-[#0284C7] hover:underline">
              View All →
            </Link>
          </div>

          {data.maintenance_queue.length > 0 ? (
            <Link
              to={`/work-orders/${data.maintenance_queue[0].id}`}
              className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 hover:border-[#0284C7] transition-colors flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[10px] text-[#475569]">Next Scheduled Task</div>
                <div className="text-xs font-bold text-[#0F172A] truncate">{data.maintenance_queue[0].title}</div>
                <div className="mt-0.5 text-[10px] text-[#475569] truncate">
                  {data.maintenance_queue[0].assigned_technician} • {data.maintenance_queue[0].priority.toUpperCase()}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] text-[#475569]">Due In</div>
                <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#D97706] tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  {data.maintenance_queue[0].due_in_days !== null
                    ? `${Math.max(0, Math.round(data.maintenance_queue[0].due_in_days))} days`
                    : 'Scheduled'}
                </div>
              </div>
            </Link>
          ) : (
            <div className="py-3 text-xs text-[#64748B]">No scheduled maintenance tasks in queue.</div>
          )}
        </div>
      </div>

      {sel && (
        <WorkOrderModal
          open={woModalOpen}
          onClose={() => setWoModalOpen(false)}
          onCreated={() => queryClient.invalidateQueries({ queryKey: ['dashboard'] })}
          defaultMachineId={sel.machine_id}
          defaultAssetCode={sel.asset_code}
          defaultTitle={`Inspection — ${sel.asset_code} (${sel.predicted_fault || 'Condition Check'})`}
          defaultDescription={sel.recommended_action || `Predictive inspection triggered for ${sel.asset_code}.`}
          defaultPriority={sel.operating_status === 'critical' ? 'critical' : 'high'}
          defaultEvidence={{ signals: sel.evidence_signals }}
        />
      )}
    </div>
  )
}
