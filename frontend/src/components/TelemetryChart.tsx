import React from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, Flame, Gauge, Zap } from 'lucide-react'

export interface TelemetryPoint {
  timestamp: string
  value: number | null
  quality_status?: string
}

export interface TelemetrySeries {
  sensor_id: number
  sensor_code: string
  name: string
  sensor_type: string
  unit: string
  normal_min: number | null
  normal_max: number | null
  warning_threshold: number | null
  critical_threshold: number | null
  status: string
  points: TelemetryPoint[]
}

const CHART_STYLE_BY_TYPE: Record<string, { color: string; title: string; icon: React.ReactNode }> = {
  vibration: {
    color: '#0284C7',
    title: 'VIBRATION',
    icon: <Activity className="w-3.5 h-3.5 text-[#0284C7]" />,
  },
  bearing_temperature: {
    color: '#D97706',
    title: 'BEARING TEMP',
    icon: <Flame className="w-3.5 h-3.5 text-[#D97706]" />,
  },
  motor_current: {
    color: '#059669',
    title: 'MOTOR CURRENT',
    icon: <Zap className="w-3.5 h-3.5 text-[#D97706]" />,
  },
  pressure: {
    color: '#A855F7',
    title: 'PRESSURE',
    icon: <Gauge className="w-3.5 h-3.5 text-[#0284C7]" />,
  },
  power: {
    color: '#059669',
    title: 'POWER CONSUMPTION',
    icon: <Zap className="w-3.5 h-3.5 text-[#059669]" />,
  },
  motor_power: {
    color: '#059669',
    title: 'POWER CONSUMPTION',
    icon: <Zap className="w-3.5 h-3.5 text-[#059669]" />,
  },
}

function formatTick(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export function TelemetryChart({ series }: { series: TelemetrySeries }) {
  const style = CHART_STYLE_BY_TYPE[series.sensor_type] || {
    color: '#0284C7',
    title: series.name.toUpperCase(),
    icon: <Activity className="w-3.5 h-3.5 text-[#0284C7]" />,
  }

  const validPoints = series.points.filter((p) => p.value !== null) as { timestamp: string; value: number }[]
  const vals = validPoints.map((p) => p.value)
  const maxVal = vals.length ? Math.max(...vals, series.critical_threshold || 0, series.warning_threshold || 0) : 10
  const minVal = vals.length ? Math.min(...vals, series.normal_min ?? vals[0]) : 0
  const yMax = Math.ceil((maxVal * 1.1) * 10) / 10
  const yMin = Math.floor(Math.max(0, minVal * 0.85) * 10) / 10

  // Find peak breach point if warning/critical threshold exceeded
  const peakPoint = validPoints.reduce<{ timestamp: string; value: number } | null>((acc, cur) => {
    if (!acc || cur.value > acc.value) return cur
    return acc
  }, null)
  const showPeakDot =
    peakPoint &&
    ((series.warning_threshold !== null && peakPoint.value >= series.warning_threshold) ||
      (series.critical_threshold !== null && peakPoint.value >= series.critical_threshold))

  const gradId = `grad-${series.sensor_id}`

  return (
    <div className="bg-[#FFFFFF] border border-[#CBD5E1] rounded p-2.5 flex flex-col min-w-0">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <Link
          to={`/sensors/${series.sensor_id}`}
          className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#0F172A] hover:text-[#0284C7] truncate"
        >
          {style.icon}
          <span className="truncate">{style.title}</span>
          <span className="text-[#475569] font-medium normal-case">({series.unit})</span>
        </Link>
        {validPoints.length > 0 && (
          <span className="text-[11px] font-semibold text-[#0F172A] tabular-nums shrink-0">
            {validPoints[validPoints.length - 1].value.toFixed(1)}
          </span>
        )}
      </div>

      {validPoints.length === 0 ? (
        <div className="h-[130px] flex items-center justify-center text-xs text-[#64748B] border border-dashed border-[#CBD5E1] rounded">
          No readings in selected window
        </div>
      ) : (
        <div className="h-[130px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series.points} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={style.color} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={style.color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1E3048" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatTick}
                tick={{ fill: '#475569', fontSize: 10 }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                domain={[yMin, yMax]}
                tick={{ fill: '#475569', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              {series.warning_threshold !== null && (
                <ReferenceArea
                  y1={series.warning_threshold}
                  y2={yMax}
                  fill="#DC2626"
                  fillOpacity={0.1}
                  ifOverflow="extendDomain"
                />
              )}
              {series.warning_threshold !== null && (
                <ReferenceLine y={series.warning_threshold} stroke="#DC2626" strokeDasharray="3 3" strokeOpacity={0.75} />
              )}
              {series.critical_threshold !== null && (
                <ReferenceLine y={series.critical_threshold} stroke="#DC2626" strokeDasharray="2 2" strokeOpacity={0.95} />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#CBD5E1',
                  borderRadius: '4px',
                  fontSize: '11px',
                  color: '#0F172A',
                }}
                labelFormatter={(l) => new Date(String(l)).toLocaleString()}
                formatter={(val: any) => [`${val ?? 'Missing'} ${series.unit}`, series.name]}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={style.color}
                strokeWidth={1.75}
                fill={`url(#${gradId})`}
                connectNulls={false}
                isAnimationActive={false}
              />
              {showPeakDot && peakPoint && (
                <ReferenceDot x={peakPoint.timestamp} y={peakPoint.value} r={3.5} fill="#DC2626" stroke="#FFFFFF" strokeWidth={1} />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
