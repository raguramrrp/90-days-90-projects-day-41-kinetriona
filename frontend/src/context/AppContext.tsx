import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { AuthUser, apiFetch, clearAuthSession, getStoredUser, getToken, setAuthSession } from '../api/client'

export type RangeKey = '1h' | '6h' | '24h' | '7d' | '30d' | 'custom'

interface AppContextValue {
  user: AuthUser | null
  login: (email: string, password: string) => Promise<AuthUser>
  logout: () => void
  hasPermission: (perm: string) => boolean
  plantId: number | null
  setPlantId: (id: number | null) => void
  lineId: number | null
  setLineId: (id: number | null) => void
  rangeKey: RangeKey
  setRangeKey: (k: RangeKey) => void
  customStart: string
  setCustomStart: (v: string) => void
  customEnd: string
  setCustomEnd: (v: string) => void
  selectedMachineId: number | null
  setSelectedMachineId: (id: number | null) => void
  wsConnected: boolean
  lastWsEventAt: string | null
}

const AppContext = createContext<AppContextValue | undefined>(undefined)

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser())
  const [plantId, setPlantId] = useState<number | null>(null)
  const [lineId, setLineId] = useState<number | null>(null)
  const [rangeKey, setRangeKey] = useState<RangeKey>('24h')
  const [customStart, setCustomStart] = useState<string>('')
  const [customEnd, setCustomEnd] = useState<string>('')
  const [selectedMachineId, setSelectedMachineId] = useState<number | null>(null)
  const [wsConnected, setWsConnected] = useState<boolean>(false)
  const [lastWsEventAt, setLastWsEventAt] = useState<string | null>(null)

  useEffect(() => {
    const token = getToken()
    if (!token) return
    apiFetch<AuthUser>('/api/auth/me')
      .then((u) => {
        setUser(u)
        setAuthSession(token, u)
      })
      .catch(() => {
        clearAuthSession()
        setUser(null)
      })
  }, [])

  // WebSocket live telemetry & alert channel with reconnect and heartbeat
  useEffect(() => {
    let ws: WebSocket | null = null
    let reconnectTimer: number | undefined
    let pingTimer: number | undefined
    let closed = false

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const url = `${proto}//${window.location.host}/ws/telemetry`
      try {
        ws = new WebSocket(url)
        ws.onopen = () => {
          setWsConnected(true)
          pingTimer = window.setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send('ping')
            }
          }, 20000)
        }
        ws.onmessage = () => {
          setLastWsEventAt(new Date().toISOString())
        }
        ws.onclose = () => {
          setWsConnected(false)
          if (pingTimer) window.clearInterval(pingTimer)
          if (!closed) {
            reconnectTimer = window.setTimeout(connect, 5000)
          }
        }
        ws.onerror = () => {
          ws?.close()
        }
      } catch {
        setWsConnected(false)
      }
    }

    connect()
    return () => {
      closed = true
      if (pingTimer) window.clearInterval(pingTimer)
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      ws?.close()
    }
  }, [])

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      login: async (email: string, password: string) => {
        const res = await apiFetch<{ access_token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        })
        setAuthSession(res.access_token, res.user)
        setUser(res.user)
        return res.user
      },
      logout: () => {
        clearAuthSession()
        setUser(null)
      },
      hasPermission: (perm: string) => {
        if (!user) return false
        return user.permissions.includes(perm)
      },
      plantId,
      setPlantId: (id) => {
        setPlantId(id)
        setLineId(null)
        setSelectedMachineId(null)
      },
      lineId,
      setLineId: (id) => {
        setLineId(id)
        setSelectedMachineId(null)
      },
      rangeKey,
      setRangeKey,
      customStart,
      setCustomStart,
      customEnd,
      setCustomEnd,
      selectedMachineId,
      setSelectedMachineId,
      wsConnected,
      lastWsEventAt,
    }),
    [user, plantId, lineId, rangeKey, customStart, customEnd, selectedMachineId, wsConnected, lastWsEventAt]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider')
  return ctx
}
