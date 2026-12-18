import React from 'react'

interface HealthGaugeProps {
  value: number | null
  size?: number
}

export function HealthGauge({ value, size = 78 }: HealthGaugeProps) {
  const strokeWidth = 7
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = value === null ? 0 : Math.max(0, Math.min(100, value))
  const offset = circumference - (clamped / 100) * circumference

  let strokeColor = '#059669'
  if (value === null) strokeColor = '#778397'
  else if (clamped < 45) strokeColor = '#DC2626'
  else if (clamped < 75) strokeColor = '#EA580C'
  else if (clamped < 86) strokeColor = '#D97706'

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#1E3048"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[19px] font-bold text-[#0F172A] tabular-nums">
          {value !== null ? Math.round(value) : '--'}
        </span>
        <span className="text-[10px] text-[#475569] tabular-nums">/100</span>
      </div>
    </div>
  )
}
