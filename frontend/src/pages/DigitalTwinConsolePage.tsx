import React, { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Droplets,
  Factory,
  Gauge,
  Package,
  Play,
  Power,
  RotateCcw,
  ShieldAlert,
  Square,
  Wrench,
  Zap,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'

type ScadaTab = 'process' | 'machines' | 'faults' | 'analytics'

interface TwinSensor {
  sensor_id: string
  name: string
  sensor_type: string
  unit: string
  value: number
  normal_min: number
  normal_max: number
  warning_threshold: number
  critical_threshold: number
  status: string
}

interface TwinMachine {
  seq: number
  code: string
  name: string
  machine_type: string
  zone_code: string
  category: string
  state: string
  idle_reason: string
  active_faults: string[]
  health_score: number
  health_status: string
  risk_level: string
  abnormality: string
  recommendation: string
  rpm: number
  rated_power_kw: number
  live_power_kw: number
  energy_kwh: number
  operating_hours: number
  sensors: TwinSensor[]
}

interface TwinState {
  timestamp: string
  sim_time_sec: number
  telemetry_source: string
  global_estop: boolean
  kpis: Record<string, any>
  quality_limits: Record<string, any>
  zones: {
    code: string
    name: string
    description: string
    machine_count: number
    fault_count: number
  }[]
  machines: TwinMachine[]
  fault_catalog: Record<string, { label: string; default_code: string; severity: string; recommendation: string }>
  recent_alarms: { timestamp: string; machine_code: string; severity: string; message: string }[]
  production_history: {
    timestamp: string
    bottles_per_min: number
    water_processed_l: number
    ro_recovery_pct: number
    energy_kw: number
    reject_rate_pct: number
  }[]
}

const STATE_BADGE: Record<string, string> = {
  RUNNING: 'bg-[#059669]/15 text-[#059669] border-[#059669]/40',
  STARTING: 'bg-[#0284C7]/15 text-[#0284C7] border-[#0284C7]/40',
  IDLE: 'bg-[#A9B8CA]/15 text-[#475569] border-[#A9B8CA]/40',
  WARNING: 'bg-[#D97706]/15 text-[#D97706] border-[#D97706]/40',
  FAULT: 'bg-[#DC2626]/15 text-[#DC2626] border-[#DC2626]/40',
  EMERGENCY_STOP: 'bg-[#DC2626]/25 text-[#DC2626] border-[#DC2626]',
  OFFLINE: 'bg-[#778397]/20 text-[#475569] border-[#778397]/40',
  MAINTENANCE: 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/40',
}

export function DigitalTwinConsolePage({ initialTab = 'process' }: { initialTab?: ScadaTab }) {
  const { user } = useAppContext()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<ScadaTab>(initialTab)
  const [zoneFilter, setZoneFilter] = useState<string>('')
  const [search, setSearch] = useState('')
  const [selectedFault, setSelectedFault] = useState('ro_membrane_fouling')
  const [targetCode, setTargetCode] = useState('')
  const [actionBanner, setActionBanner] = useState<{ ok: boolean; text: string } | null>(null)

  const { data: twin, isLoading } = useQuery<TwinState>({
    queryKey: ['twin-state'],
    queryFn: () => apiFetch<TwinState>('/api/twin/state'),
    refetchInterval: 2500,
  })

  const filteredMachines = useMemo(() => {
    if (!twin) return []
    return twin.machines.filter((m) => {
      if (zoneFilter && m.zone_code !== zoneFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        if (!m.code.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q) && !m.machine_type.toLowerCase().includes(q)) {
          return false
        }
      }
      return true
    })
  }, [twin, zoneFilter, search])

  const callTwinPost = async (url: string, body?: object, msg?: string) => {
    setActionBanner(null)
    try {
      await apiFetch(url, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      })
      setActionBanner({ ok: true, text: msg || 'Plant control command executed.' })
      queryClient.invalidateQueries({ queryKey: ['twin-state'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (e: any) {
      setActionBanner({ ok: false, text: e?.message || 'Sign in as an authorized operator to execute control actions.' })
    }
  }

  if (isLoading || !twin) {
    return (
      <div className="p-6">
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-6 text-xs text-[#475569]">
          Loading 15-Zone Bottling Plant live operations state...
        </div>
      </div>
    )
  }

  const k = twin.kpis
  const roAsset = twin.machines.find((m) => m.code === 'RO-V34')
  const uvAsset = twin.machines.find((m) => m.code === 'UV-49')
  const o3Asset = twin.machines.find((m) => m.code === 'O3-50')
  const fillerAsset = twin.machines.find((m) => m.code === 'G-401')

  const getVal = (m: TwinMachine | undefined, stype: string) =>
    m?.sensors.find((s) => s.sensor_type === stype)?.value ?? '--'

  return (
    <div className="p-4 space-y-4 max-w-[1920px] mx-auto">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3.5">
        <div>
          <div className="flex items-center gap-2">
            <Factory className="w-4 h-4 text-[#0284C7]" />
            <h1 className="text-sm font-bold text-[#0F172A]">
              Bottling Plant Operations & Control Console
            </h1>
            <span className="rounded border border-[#0284C7]/40 bg-[#0284C7]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0284C7]">
              {twin.telemetry_source}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#475569]">
            Synchronized 15-Zone Packaged Drinking Water Plant • {k.total_machines} Industrial Assets • Tick #{Math.round(twin.sim_time_sec)}s
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => callTwinPost('/api/twin/estop', undefined, 'Plant-wide Emergency Stop engaged.')}
            className="inline-flex items-center gap-1.5 rounded border border-[#DC2626] bg-[#DC2626]/15 px-3 py-1.5 text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/25"
          >
            <AlertOctagon className="w-3.5 h-3.5" /> PLANT E-STOP
          </button>
          <button
            type="button"
            onClick={() => callTwinPost('/api/twin/reset-all', undefined, 'Authorized E-Stop reset & restart initiated.')}
            className="inline-flex items-center gap-1.5 rounded border border-[#059669]/50 bg-[#059669]/15 px-3 py-1.5 text-xs font-bold text-[#059669] hover:bg-[#059669]/25"
          >
            <RotateCcw className="w-3.5 h-3.5" /> RESET & RESTART ALL
          </button>
        </div>
      </div>

      {actionBanner && (
        <div
          className={`rounded border px-3 py-2 text-xs font-medium ${
            actionBanner.ok
              ? 'border-[#059669]/50 bg-[#059669]/10 text-[#059669]'
              : 'border-[#DC2626]/50 bg-[#DC2626]/10 text-[#DC2626]'
          }`}
        >
          {actionBanner.text} {!user && !actionBanner.ok && '(Sign in via top-right profile menu)'}
        </div>
      )}

      {/* Top Live Facility KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {[
          { label: 'Running Units', val: `${k.running_machines} / ${k.total_machines}`, color: 'text-[#059669]' },
          { label: 'Idle / Interlocked', val: `${k.idle_machines}`, color: 'text-[#475569]' },
          { label: 'Warning / Faults', val: `${k.warning_machines} / ${k.faulted_machines}`, color: 'text-[#DC2626]' },
          { label: 'Plant Health Avg', val: `${k.overall_health_score} / 100`, color: 'text-[#0284C7]' },
          { label: 'Bottling Rate', val: `${k.bottles_per_minute} BPM`, color: 'text-[#0284C7]' },
          { label: 'Treated Tank', val: `${k.treated_water_available_l} L (${k.treated_water_tank_pct}%)`, color: 'text-[#059669]' },
          { label: 'RO Recovery', val: `${k.water_recovery_pct}%`, color: 'text-[#0F172A]' },
          { label: 'Total Load', val: `${k.total_power_kw} kW`, color: 'text-[#D97706]' },
        ].map((card) => (
          <div key={card.label} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-[#475569]">{card.label}</div>
            <div className={`mt-1 text-sm font-bold tabular-nums ${card.color}`}>{card.val}</div>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#CBD5E1] pb-2">
        {[
          { id: 'process', label: 'Water & Bottling Convergence', icon: Droplets },
          { id: 'machines', label: `All 15 Zones & ${k.total_machines} Machines`, icon: Gauge },
          { id: 'faults', label: '22-Fault Simulator & Alarms', icon: ShieldAlert },
          { id: 'analytics', label: 'Production & Energy Analytics', icon: Activity },
        ].map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as ScadaTab)}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold ${
                active ? 'bg-[#EA580C] text-white' : 'bg-[#FFFFFF] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          )
        })}
      </div>

      {/* TAB 1: COUPLED PROCESS CONVERGENCE + BIS/FSSAI COMPLIANCE */}
      {tab === 'process' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Water Processing Chain */}
          <div className="lg:col-span-6 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                Water Processing Balance (Zones 01 – 05)
              </h2>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  k.water_quality_compliant ? 'bg-[#059669]/15 text-[#059669]' : 'bg-[#DC2626]/20 text-[#DC2626]'
                }`}
              >
                {k.water_quality_compliant ? 'BIS / FSSAI COMPLIANT' : 'QUALITY INTERLOCK ACTIVE'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Raw Water Volume</div>
                <div className="font-bold tabular-nums text-[#0F172A]">{k.raw_water_volume_l} L</div>
                <div className="text-[10px] text-[#0284C7]">Tank TK-101: {k.raw_water_tank_pct}%</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">RO Mass Balance</div>
                <div className="font-bold tabular-nums text-[#0F172A]">Perm: {k.permeate_volume_l} L</div>
                <div className="text-[10px] text-[#475569]">Rej: {k.reject_volume_l} L ({k.water_recovery_pct}%)</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Treated Tank TW-T56</div>
                <div className="font-bold tabular-nums text-[#059669]">{k.treated_water_available_l} L</div>
                <div className="text-[10px] text-[#475569]">Level: {k.treated_water_tank_pct}%</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">RO TDS & Conductivity</div>
                <div className="font-bold tabular-nums text-[#0F172A]">{getVal(roAsset, 'tds')} mg/L</div>
                <div className="text-[10px] text-[#475569]">Limit ≤ {twin.quality_limits.tds_max_mg_l} mg/L</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">UV Sterilization</div>
                <div className="font-bold tabular-nums text-[#0F172A]">{getVal(uvAsset, 'uv_intensity')} mW/cm²</div>
                <div className="text-[10px] text-[#475569]">Min ≥ {twin.quality_limits.uv_min_mw_cm2} mW/cm²</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Dissolved Ozone & pH</div>
                <div className="font-bold tabular-nums text-[#0F172A]">{getVal(o3Asset, 'ozone')} mg/L • pH {getVal(o3Asset, 'ph')}</div>
                <div className="text-[10px] text-[#475569]">pH {twin.quality_limits.ph_min}–{twin.quality_limits.ph_max}</div>
              </div>
            </div>
            <div className="text-[10px] text-[#475569] border-t border-[#CBD5E1] pt-2">
              {twin.quality_limits.standard}
            </div>
          </div>

          {/* Bottle Production & Packaging Convergence */}
          <div className="lg:col-span-6 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                Bottle Manufacturing & Filling Convergence (Zones 06 – 14)
              </h2>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                  STATE_BADGE[fillerAsset?.state || 'IDLE']
                }`}
              >
                Filler G-401: {fillerAsset?.state}
              </span>
            </div>
            {fillerAsset?.idle_reason && (
              <div className="rounded border border-[#D97706]/50 bg-[#D97706]/10 px-2.5 py-1.5 text-xs text-[#D97706]">
                Convergence Interlock: {fillerAsset.idle_reason}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Blown / Buffer</div>
                <div className="font-bold tabular-nums text-[#0F172A]">{k.bottles_manufactured.toLocaleString()}</div>
                <div className="text-[10px] text-[#0284C7]">Buffer: {k.empty_bottle_buffer} empty</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Rinsed → Filled → Capped</div>
                <div className="font-bold tabular-nums text-[#059669]">{k.bottles_filled.toLocaleString()}</div>
                <div className="text-[10px] text-[#DC2626]">Rejected: {k.bottles_rejected.toLocaleString()}</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Labeled & Shrink Packs</div>
                <div className="font-bold tabular-nums text-[#0F172A]">{k.packages_completed.toLocaleString()} packs</div>
                <div className="text-[10px] text-[#475569]">Cartons: {k.cartons_produced.toLocaleString()}</div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Pallets & Rack Stock (WH-113)</div>
                <div className="font-bold tabular-nums text-[#0F172A]">{k.pallets_in_storage} pallets</div>
                <div className="text-[10px] text-[#0284C7]">
                  {(k.cartons_in_storage ?? k.pallets_in_storage * 40).toLocaleString()} cartons • {(k.bottles_in_storage ?? k.pallets_in_storage * 960).toLocaleString()} btl
                </div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Dispatched Stock (DP-115)</div>
                <div className="font-bold tabular-nums text-[#059669]">{k.pallets_dispatched} pallets</div>
                <div className="text-[10px] text-[#475569]">
                  {(k.cartons_dispatched ?? k.pallets_dispatched * 40).toLocaleString()} cartons • {k.production_efficiency_pct}% eff
                </div>
              </div>
              <div className="rounded bg-[#FFFFFF] p-2.5 border border-[#CBD5E1]">
                <div className="text-[10px] text-[#475569]">Forklift WH-114 Shuttle</div>
                <div className="font-bold tabular-nums text-[#D97706]">{k.forklift_status ?? 'CARRYING'} • {k.forklift_trips ?? 0} trips</div>
                <div className="text-[10px] text-[#475569]">
                  Carried: {(k.forklift_cases_carried ?? 0).toLocaleString()} cases ({(k.forklift_bottles_carried ?? 0).toLocaleString()} btl)
                </div>
              </div>
            </div>
          </div>

          {/* 15 Zone Status Grid */}
          <div className="lg:col-span-12 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] mb-3">
              15 Production Zones Operational Map
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {twin.zones.map((z) => (
                <button
                  key={z.code}
                  type="button"
                  onClick={() => {
                    setZoneFilter(z.code)
                    setTab('machines')
                  }}
                  className="text-left rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 hover:border-[#0284C7] transition-colors"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-[#0284C7]">{z.code}</span>
                    <span
                      className={`text-[10px] font-bold ${
                        z.fault_count > 0 ? 'text-[#DC2626]' : 'text-[#059669]'
                      }`}
                    >
                      {z.fault_count > 0 ? `${z.fault_count} Alert` : `${z.machine_count} OK`}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[#0F172A] truncate">{z.name.split(': ')[1]}</div>
                  <div className="mt-0.5 text-[10px] text-[#475569] line-clamp-1">{z.description}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ALL 139 MACHINES + INDIVIDUAL STATE CONTROLS */}
      {tab === 'machines' && (
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#0F172A]"
              >
                <option value="">All 15 Zones ({twin.machines.length})</option>
                {twin.zones.map((z) => (
                  <option key={z.code} value={z.code}>
                    {z.name} ({z.machine_count})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter equipment code or name..."
                className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#0F172A] w-60"
              />
            </div>
            <span className="text-xs text-[#475569]">Showing {filteredMachines.length} machines</span>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#FFFFFF] text-[10px] uppercase text-[#475569]">
                <tr>
                  <th className="p-2">#</th>
                  <th className="p-2">Code</th>
                  <th className="p-2">Equipment Name</th>
                  <th className="p-2">Zone</th>
                  <th className="p-2">State</th>
                  <th className="p-2">Health</th>
                  <th className="p-2">Power / RPM</th>
                  <th className="p-2">Key Sensors</th>
                  <th className="p-2">Plant Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/60">
                {filteredMachines.map((m) => (
                  <tr key={m.code} className="hover:bg-[#F8FAFC]/50">
                    <td className="p-2 text-[#64748B] tabular-nums">{m.seq}</td>
                    <td className="p-2 font-bold text-[#0F172A]">{m.code}</td>
                    <td className="p-2">
                      <div className="font-medium text-[#0F172A]">{m.name}</div>
                      <div className="text-[10px] text-[#475569]">{m.machine_type}</div>
                    </td>
                    <td className="p-2 text-[11px] text-[#0284C7]">{m.zone_code}</td>
                    <td className="p-2">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${STATE_BADGE[m.state] || STATE_BADGE.IDLE}`}>
                        {m.state}
                      </span>
                      {m.idle_reason && <div className="text-[10px] text-[#D97706]">{m.idle_reason}</div>}
                    </td>
                    <td className="p-2 tabular-nums">
                      <span className="font-bold text-[#0F172A]">{m.health_score}</span>
                      <span className="text-[10px] text-[#475569]"> ({m.health_status})</span>
                    </td>
                    <td className="p-2 tabular-nums text-[11px]">
                      <div>{m.live_power_kw} kW</div>
                      <div className="text-[10px] text-[#475569]">{m.rpm} RPM</div>
                    </td>
                    <td className="p-2 text-[10px] text-[#475569] tabular-nums">
                      {m.sensors.slice(0, 3).map((s) => `${s.sensor_id.split('-').pop()}: ${s.value} ${s.unit}`).join(' | ')}
                    </td>
                    <td className="p-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => callTwinPost(`/api/twin/machines/${m.code}/control`, { action: 'start' }, `Started ${m.code}`)}
                          title="Start"
                          className="rounded border border-[#059669]/40 p-1 text-[#059669] hover:bg-[#059669]/15"
                        >
                          <Play className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => callTwinPost(`/api/twin/machines/${m.code}/control`, { action: 'stop' }, `Stopped ${m.code}`)}
                          title="Stop"
                          className="rounded border border-[#778397]/40 p-1 text-[#475569] hover:bg-[#F8FAFC]"
                        >
                          <Square className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => callTwinPost(`/api/twin/machines/${m.code}/control`, { action: 'maintenance' }, `Maintenance mode on ${m.code}`)}
                          title="Maintenance"
                          className="rounded border border-[#EA580C]/40 p-1 text-[#EA580C] hover:bg-[#EA580C]/15"
                        >
                          <Wrench className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => callTwinPost(`/api/twin/machines/${m.code}/control`, { action: 'estop' }, `Emergency stop on ${m.code}`)}
                          title="Emergency Stop"
                          className="rounded border border-[#DC2626]/40 p-1 text-[#DC2626] hover:bg-[#DC2626]/15"
                        >
                          <Power className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => callTwinPost(`/api/twin/machines/${m.code}/control`, { action: 'reset' }, `Reset ${m.code}`)}
                          title="Reset"
                          className="rounded border border-[#0284C7]/40 p-1 text-[#0284C7] hover:bg-[#0284C7]/15"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: 22-FAULT INJECTION SIMULATOR & RECOVERY */}
      {tab === 'faults' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
              Equipment Fault Simulation Console (22 Failure Modes)
            </h2>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-[11px] text-[#475569] mb-1">Fault Scenario</label>
                <select
                  value={selectedFault}
                  onChange={(e) => setSelectedFault(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-2 text-[#0F172A]"
                >
                  {Object.entries(twin.fault_catalog).map(([key, info]) => (
                    <option key={key} value={key}>
                      {info.label} (Default: {info.default_code} • {info.severity.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#475569] mb-1">Target Equipment Override (optional)</label>
                <input
                  type="text"
                  value={targetCode}
                  onChange={(e) => setTargetCode(e.target.value.toUpperCase())}
                  placeholder={`Leave blank for ${twin.fault_catalog[selectedFault]?.default_code}`}
                  className="w-full rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-2 text-[#0F172A]"
                />
              </div>

              <div className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2.5 text-[11px] text-[#475569]">
                <strong className="text-[#0F172A]">Expected Maintenance Guidance: </strong>
                {twin.fault_catalog[selectedFault]?.recommendation}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    callTwinPost(
                      '/api/twin/faults/inject',
                      { fault_type: selectedFault, machine_code: targetCode || null },
                      `Injected ${twin.fault_catalog[selectedFault]?.label}`
                    )
                  }
                  className="flex-1 rounded bg-[#DC2626] px-3 py-2 font-bold text-white hover:bg-[#dc2626]"
                >
                  Inject Fault Scenario
                </button>
                <button
                  type="button"
                  onClick={() =>
                    callTwinPost(
                      '/api/twin/faults/clear',
                      { machine_code: targetCode || twin.fault_catalog[selectedFault]?.default_code },
                      'Fault cleared & equipment recovered.'
                    )
                  }
                  className="flex-1 rounded border border-[#059669] bg-[#059669]/15 px-3 py-2 font-bold text-[#059669]"
                >
                  Recover Target Machine
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              Active Faults & Recent Plant Alarm History
            </h2>
            <div className="space-y-1.5 max-h-[380px] overflow-y-auto text-xs">
              {twin.machines
                .filter((m) => m.active_faults.length > 0)
                .map((m) => (
                  <div
                    key={m.code}
                    className="flex items-center justify-between gap-2 rounded border border-[#DC2626]/40 bg-[#DC2626]/10 p-2.5"
                  >
                    <div>
                      <div className="font-bold text-[#0F172A]">
                        {m.code} — {m.name} ({m.state})
                      </div>
                      <div className="text-[11px] text-[#DC2626]">
                        Active Faults: {m.active_faults.join(', ')} • {m.recommendation}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => callTwinPost('/api/twin/faults/clear', { machine_code: m.code }, `Recovered ${m.code}`)}
                      className="rounded border border-[#059669] px-2.5 py-1 text-[11px] font-bold text-[#059669]"
                    >
                      Clear
                    </button>
                  </div>
                ))}

              {twin.recent_alarms.map((a, i) => (
                <div key={i} className="flex items-start justify-between gap-2 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px]">
                  <div>
                    <span className={`font-bold ${a.severity === 'critical' ? 'text-[#DC2626]' : 'text-[#D97706]'}`}>
                      [{a.machine_code}]
                    </span>{' '}
                    <span className="text-[#0F172A]">{a.message}</span>
                  </div>
                  <span className="text-[10px] text-[#64748B] whitespace-nowrap">
                    {new Date(a.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
              {twin.recent_alarms.length === 0 && (
                <div className="flex items-center gap-2 text-[#059669] p-3">
                  <CheckCircle2 className="w-4 h-4" /> All 139 assets operating cleanly with no injected simulation faults.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PRODUCTION & ENERGY ANALYTICS */}
      {tab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            { title: 'Bottling Rate (BPM)', key: 'bottles_per_min', color: '#0284C7', unit: 'BPM' },
            { title: 'Total Electrical Load (kW)', key: 'energy_kw', color: '#D97706', unit: 'kW' },
            { title: 'RO Water Recovery (%)', key: 'ro_recovery_pct', color: '#059669', unit: '%' },
            { title: 'Line Reject Rate (%)', key: 'reject_rate_pct', color: '#DC2626', unit: '%' },
          ].map((chart) => (
            <div key={chart.key} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">{chart.title}</h3>
                <Zap className="w-3.5 h-3.5 text-[#475569]" />
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={twin.production_history}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis dataKey="timestamp" hide />
                    <YAxis stroke="#475569" fontSize={10} />
                    <Tooltip
                      contentStyle={{ background: '#FFFFFF', border: '1px solid #CBD5E1', fontSize: 11, color: '#0F172A' }}
                      labelFormatter={(v) => new Date(String(v)).toLocaleTimeString()}
                    />
                    <Area
                      type="monotone"
                      dataKey={chart.key}
                      stroke={chart.color}
                      fill={chart.color}
                      fillOpacity={0.2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
