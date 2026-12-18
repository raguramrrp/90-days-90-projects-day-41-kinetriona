import React from 'react'

export const STATUS_COLORS: Record<string, { dot: string; text: string; bg: string; border: string; label: string }> = {
  healthy: {
    dot: 'bg-[#059669]',
    text: 'text-[#059669]',
    bg: 'bg-[#059669]/15',
    border: 'border-[#059669]/40',
    label: 'HEALTHY',
  },
  watch: {
    dot: 'bg-[#D97706]',
    text: 'text-[#D97706]',
    bg: 'bg-[#D97706]/15',
    border: 'border-[#D97706]/40',
    label: 'WATCH',
  },
  degrading: {
    dot: 'bg-[#EA580C]',
    text: 'text-[#EA580C]',
    bg: 'bg-[#EA580C]/20',
    border: 'border-[#EA580C]/50',
    label: 'DEGRADING',
  },
  warning: {
    dot: 'bg-[#D97706]',
    text: 'text-[#D97706]',
    bg: 'bg-[#D97706]/15',
    border: 'border-[#D97706]/40',
    label: 'WARNING',
  },
  critical: {
    dot: 'bg-[#DC2626]',
    text: 'text-[#DC2626]',
    bg: 'bg-[#DC2626]/15',
    border: 'border-[#DC2626]/50',
    label: 'CRITICAL',
  },
  offline: {
    dot: 'bg-[#778397]',
    text: 'text-[#475569]',
    bg: 'bg-[#778397]/20',
    border: 'border-[#778397]/40',
    label: 'OFFLINE',
  },
  online: {
    dot: 'bg-[#059669]',
    text: 'text-[#059669]',
    bg: 'bg-[#059669]/15',
    border: 'border-[#059669]/40',
    label: 'ONLINE',
  },
}

export function StatusBadge({ status, compact = false }: { status: string; compact?: boolean }) {
  const key = (status || 'offline').toLowerCase()
  const cfg = STATUS_COLORS[key] || {
    dot: 'bg-[#0284C7]',
    text: 'text-[#0284C7]',
    bg: 'bg-[#0284C7]/15',
    border: 'border-[#0284C7]/40',
    label: key.replace(/_/g, ' ').toUpperCase(),
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border ${cfg.bg} ${cfg.border} ${cfg.text} ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } font-semibold tracking-wide uppercase`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  )
}
