import React, { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  BarChart3,
  Bell,
  Box,
  Calendar,
  ChevronDown,
  ClipboardList,
  Cog,
  Database,
  Factory,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  Search,
  Settings,
  Shield,
  Smartphone,
  User as UserIcon,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import { apiFetch } from '../api/client'
import { RangeKey, useAppContext } from '../context/AppContext'

interface PlantSummary {
  id: number
  code: string
  name: string
  areas: { id: number; name: string; lines: { id: number; name: string }[] }[]
}

const MAIN_NAV = [
  { to: '/plant-map', label: 'Plant Map', icon: MapIcon },
  { to: '/assets', label: 'Assets', icon: Box },
  { to: '/sensors', label: 'Sensors', icon: Activity },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/work-orders', label: 'Work Orders', icon: ClipboardList },
  { to: '/maintenance', label: 'Maintenance', icon: Wrench },
  { to: '/spare-parts', label: 'Parts', icon: Cog },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
]

const FOOTER_NAV = [
  { to: '/process-monitoring', label: 'Operations', icon: Factory },
  { to: '/production-analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/data-ingestion', label: 'Ingestion', icon: Database },
  { to: '/technician-workspace', label: 'Technician', icon: Smartphone },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppLayout({ children }: { children: React.ReactNode }) {
  const {
    user,
    logout,
    plantId,
    setPlantId,
    lineId,
    setLineId,
    rangeKey,
    setRangeKey,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    wsConnected,
  } = useAppContext()

  const navigate = useNavigate()
  const location = useLocation()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [notifMenuOpen, setNotifMenuOpen] = useState(false)
  const [customRangeOpen, setCustomRangeOpen] = useState(false)

  const searchRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  const { data: plants = [] } = useQuery<PlantSummary[]>({
    queryKey: ['plants'],
    queryFn: () => apiFetch<PlantSummary[]>('/api/plants'),
  })

  useEffect(() => {
    if (plantId === null && plants.length > 0) {
      setPlantId(plants[0].id)
    }
  }, [plants, plantId, setPlantId])

  const activePlant = plants.find((p) => p.id === plantId) || plants[0]
  const activeLines = activePlant ? activePlant.areas.flatMap((a) => a.lines) : []

  const { data: searchResults = [] } = useQuery<any[]>({
    queryKey: ['global-asset-search', searchTerm],
    queryFn: () => apiFetch<any[]>(`/api/machines?search=${encodeURIComponent(searchTerm)}`),
    enabled: searchTerm.trim().length >= 1,
  })

  const { data: notifications = [] } = useQuery<any[]>({
    queryKey: ['notifications', user?.id],
    queryFn: () => apiFetch<any[]>('/api/notifications'),
    enabled: Boolean(user),
    refetchInterval: 30000,
  })

  const { data: alertsOpen = [] } = useQuery<any[]>({
    queryKey: ['open-alerts-count', activePlant?.id],
    queryFn: () =>
      apiFetch<any[]>(
        `/api/alerts?status=new${activePlant ? `&plant_id=${activePlant.id}` : ''}`
      ),
  })

  const unreadCount = user ? notifications.filter((n) => !n.read_at).length : alertsOpen.length

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false)
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileMenuOpen(false)
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifMenuOpen(false)
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false)
        setProfileMenuOpen(false)
        setNotifMenuOpen(false)
        setCustomRangeOpen(false)
        setMobileNavOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [])

  useEffect(() => {
    setMobileNavOpen(false)
  }, [location.pathname])

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] text-[#0F172A]">
      {/* TOP INDUSTRIAL CONTROL HEADER */}
      <header className="h-auto min-h-[52px] bg-[#FFFFFF] border-b border-[#CBD5E1] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden rounded border border-[#CBD5E1] bg-[#FFFFFF] p-1.5 text-[#475569] hover:text-[#0F172A]"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          {/* Brand Emblem */}
          <Link to="/plant-map" className="flex items-center gap-2 pr-2 shrink-0">
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <circle cx="16" cy="16" r="12" stroke="#EA580C" strokeWidth="2.5" strokeDasharray="4 2" />
              <circle cx="16" cy="16" r="8" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.5" />
              <path d="M12 10V22M12 16L19 10M14.5 14.5L20 22" stroke="#EA580C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="leading-tight">
              <div className="text-[14px] font-bold tracking-wider text-[#0F172A]">KINETRIONA</div>
              <div className="text-[10px] text-[#475569] tracking-tight">Industrial Asset Reliability</div>
            </div>
          </Link>

          {/* Plant Selector */}
          <div className="flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs">
            <Factory className="w-3.5 h-3.5 text-[#475569] shrink-0" />
            <select
              aria-label="Select plant"
              value={activePlant?.id ?? ''}
              onChange={(e) => setPlantId(Number(e.target.value))}
              className="bg-transparent text-[#0F172A] font-medium focus:outline-none cursor-pointer max-w-[190px] truncate"
            >
              {plants.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#FFFFFF]">
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Production Line Selector */}
          <div className="hidden sm:flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs">
            <Activity className="w-3.5 h-3.5 text-[#475569] shrink-0" />
            <select
              aria-label="Select production line"
              value={lineId ?? ''}
              onChange={(e) => setLineId(e.target.value ? Number(e.target.value) : null)}
              className="bg-transparent text-[#0F172A] font-medium focus:outline-none cursor-pointer max-w-[170px] truncate"
            >
              <option value="" className="bg-[#FFFFFF]">
                All Production Lines
              </option>
              {activeLines.map((l) => (
                <option key={l.id} value={l.id} className="bg-[#FFFFFF]">
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {/* Data Ingestion Connection Status */}
          <Link
            to="/data-ingestion"
            title="View Data Ingestion & Industrial Connectors"
            className="hidden xl:flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold tracking-wide"
          >
            <span className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-[#059669]' : 'bg-[#D97706]'}`} />
            <span className={wsConnected ? 'text-[#059669]' : 'text-[#D97706]'}>
              DATA INGESTION: {wsConnected ? 'CONNECTED' : 'RECONNECTING'}
            </span>
          </Link>

          {/* Date-Range Selector */}
          <div className="relative flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#475569] shrink-0" />
            <select
              aria-label="Select date range"
              value={rangeKey}
              onChange={(e) => {
                const v = e.target.value as RangeKey
                setRangeKey(v)
                if (v === 'custom') setCustomRangeOpen(true)
                else setCustomRangeOpen(false)
              }}
              className="bg-transparent text-[#0F172A] font-medium focus:outline-none cursor-pointer"
            >
              <option value="1h" className="bg-[#FFFFFF]">Last 1 Hour</option>
              <option value="6h" className="bg-[#FFFFFF]">Last 6 Hours</option>
              <option value="24h" className="bg-[#FFFFFF]">Last 24 Hours</option>
              <option value="7d" className="bg-[#FFFFFF]">Last 7 Days</option>
              <option value="30d" className="bg-[#FFFFFF]">Last 30 Days</option>
              <option value="custom" className="bg-[#FFFFFF]">Custom Range</option>
            </select>

            {customRangeOpen && (
              <div className="absolute left-0 top-9 z-40 w-64 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 shadow-xl space-y-2">
                <div className="text-[11px] font-semibold text-[#0F172A]">Custom Time Window</div>
                <input
                  type="datetime-local"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[11px] text-[#0F172A]"
                />
                <input
                  type="datetime-local"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-1 text-[11px] text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => setCustomRangeOpen(false)}
                  className="w-full rounded bg-[#EA580C] py-1 text-[11px] font-semibold text-white"
                >
                  Apply Range
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Header Controls */}
        <div className="flex items-center gap-2.5">
          {/* Global Asset Search */}
          <div ref={searchRef} className="relative">
            <div className="flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs w-40 sm:w-52">
              <Search className="w-3.5 h-3.5 text-[#475569] shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setSearchOpen(true)
                }}
                placeholder="Search assets..."
                aria-label="Global asset search"
                className="w-full bg-transparent text-[#0F172A] placeholder-[#778397] focus:outline-none"
              />
            </div>

            {searchOpen && searchTerm.trim().length > 0 && (
              <div className="absolute right-0 top-9 z-40 w-72 rounded border border-[#CBD5E1] bg-[#FFFFFF] shadow-2xl max-h-64 overflow-y-auto">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-[#475569]">No matching assets found.</div>
                ) : (
                  searchResults.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false)
                        setSearchTerm('')
                        navigate(`/assets/${m.id}`)
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-[#F8FAFC] border-b border-[#CBD5E1]/60 last:border-0 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-[#0F172A]">{m.asset_code} — {m.name}</div>
                        <div className="text-[11px] text-[#475569]">{m.machine_type} • {m.plant_name}</div>
                      </div>
                      <span className="text-[10px] uppercase font-semibold text-[#0284C7]">{m.operating_status}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Notifications */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifMenuOpen((v) => !v)}
              aria-label="Notifications"
              className="relative rounded border border-[#CBD5E1] bg-[#FFFFFF] p-1.5 text-[#475569] hover:text-[#0F172A]"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#DC2626] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifMenuOpen && (
              <div className="absolute right-0 top-9 z-40 w-80 rounded border border-[#CBD5E1] bg-[#FFFFFF] shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#CBD5E1] px-3 py-2 text-xs">
                  <span className="font-semibold text-[#0F172A]">Notifications & Alerts</span>
                  <Link to="/notifications" onClick={() => setNotifMenuOpen(false)} className="text-[#0284C7] hover:underline">
                    View All
                  </Link>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-[#E2E8F0]/60">
                  {(user ? notifications : alertsOpen).slice(0, 6).map((item: any) => (
                    <Link
                      key={item.id}
                      to={user ? item.link || '/notifications' : `/alerts/${item.id}`}
                      onClick={() => setNotifMenuOpen(false)}
                      className="block px-3 py-2 hover:bg-[#F8FAFC] text-xs"
                    >
                      <div className="font-semibold text-[#0F172A] truncate">{item.title}</div>
                      <div className="text-[11px] text-[#475569] line-clamp-2">{item.message || item.description}</div>
                    </Link>
                  ))}
                  {(user ? notifications : alertsOpen).length === 0 && (
                    <div className="px-3 py-4 text-xs text-[#475569] text-center">No active notifications.</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile & Role Menu */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              aria-label="User profile menu"
              className="flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-1 text-xs hover:border-[#0284C7]/60"
            >
              <span className="h-6 w-6 rounded-full bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-center text-[11px] font-bold text-[#EA580C]">
                {user ? user.name.slice(0, 2).toUpperCase() : <UserIcon className="w-3.5 h-3.5 text-[#475569]" />}
              </span>
              <span className="hidden md:inline text-[#0F172A] font-medium max-w-[110px] truncate">
                {user ? user.name : 'Sign In'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#475569]" />
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 top-9 z-40 w-56 rounded border border-[#CBD5E1] bg-[#FFFFFF] shadow-2xl py-1 text-xs">
                {user ? (
                  <>
                    <div className="px-3 py-2 border-b border-[#CBD5E1]">
                      <div className="font-semibold text-[#0F172A]">{user.name}</div>
                      <div className="text-[11px] text-[#475569]">{user.email}</div>
                      <div className="mt-1 inline-block rounded bg-[#0284C7]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#0284C7]">
                        {user.role.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <Link to="/profile" onClick={() => setProfileMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-[#F8FAFC]">
                      <UserIcon className="w-3.5 h-3.5 text-[#475569]" /> Profile & Permissions
                    </Link>
                    <Link to="/technician-workspace" onClick={() => setProfileMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-[#F8FAFC]">
                      <Smartphone className="w-3.5 h-3.5 text-[#475569]" /> Technician Workspace
                    </Link>
                    <Link to="/plant-settings" onClick={() => setProfileMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-[#F8FAFC]">
                      <Factory className="w-3.5 h-3.5 text-[#475569]" /> Plant Layout Settings
                    </Link>
                    <Link to="/users" onClick={() => setProfileMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-[#F8FAFC]">
                      <Users className="w-3.5 h-3.5 text-[#475569]" /> Users & Roles
                    </Link>
                    <Link to="/audit-log" onClick={() => setProfileMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-[#F8FAFC]">
                      <Shield className="w-3.5 h-3.5 text-[#475569]" /> Audit Log
                    </Link>
                    <Link to="/settings" onClick={() => setProfileMenuOpen(false)} className="flex items-center gap-2 px-3 py-2 hover:bg-[#F8FAFC]">
                      <Settings className="w-3.5 h-3.5 text-[#475569]" /> System Settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        logout()
                        setProfileMenuOpen(false)
                        navigate('/login')
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-[#DC2626] hover:bg-[#F8FAFC] border-t border-[#CBD5E1]"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-[#EA580C] font-semibold hover:bg-[#F8FAFC]"
                  >
                    <LogIn className="w-3.5 h-3.5" /> Sign In to KINETRIONA
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* BODY: LEFT NAVIGATION RAIL + MAIN WORKSPACE */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Desktop & Mobile Left Navigation */}
        <aside
          className={`${
            mobileNavOpen ? 'fixed inset-y-[52px] left-0 z-30 flex' : 'hidden'
          } lg:sticky lg:top-0 lg:h-[calc(100vh-52px)] lg:flex flex-col justify-between w-[144px] shrink-0 bg-[#FFFFFF] border-r border-[#CBD5E1] py-2 select-none`}
        >
          <nav aria-label="Main navigation" className="space-y-0.5 px-1.5">
            {MAIN_NAV.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded px-2.5 py-2.5 text-[12px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#EA580C] text-white font-semibold shadow-sm'
                        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              )
            })}
          </nav>

          {/* Clean Utility Footer Links */}
          <div className="border-t border-[#CBD5E1] pt-2 mt-2 px-1.5 space-y-0.5">
            {FOOTER_NAV.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded px-2.5 py-2 text-[11px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#EA580C] text-white font-semibold'
                        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 bg-[#F1F5F9] overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}
