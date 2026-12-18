import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Factory, KeyRound, Plus, Settings, Shield, UserCheck, Users } from 'lucide-react'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'

export function SettingsPage() {
  const { hasPermission } = useAppContext()
  const { data: settingsData } = useQuery<Record<string, any>>({
    queryKey: ['system-settings'],
    queryFn: () => apiFetch('/api/settings'),
  })
  const [weights, setWeights] = useState({ sensor_condition: 0.3, failure_risk: 0.35, anomaly_severity: 0.2, data_quality: 0.15 })
  const [thresholds, setThresholds] = useState({ watch: 0.3, degrading: 0.55, critical: 0.75 })
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (settingsData?.health_index_weights) setWeights(settingsData.health_index_weights)
    if (settingsData?.risk_thresholds) setThresholds(settingsData.risk_thresholds)
  }, [settingsData])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/settings/health_index_weights', { method: 'PUT', body: JSON.stringify({ value_json: weights }) })
    await apiFetch('/api/settings/risk_thresholds', { method: 'PUT', body: JSON.stringify({ value_json: thresholds }) })
    setMsg('Platform reliability policies saved.')
  }

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Platform Settings & Policies</h1>
          <p className="text-xs text-[#475569]">Configure Machine Health Index weights, failure risk thresholds, and administrative access.</p>
        </div>
        <div className="flex gap-2 text-xs">
          <Link to="/plant-settings" className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-[#0284C7]">Plant Layout Settings</Link>
          <Link to="/users" className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-[#0284C7]">Users & Roles</Link>
          <Link to="/audit-log" className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-[#0284C7]">Audit Log</Link>
        </div>
      </div>

      {msg && <div className="rounded border border-[#059669]/50 bg-[#059669]/15 p-2.5 text-xs text-[#059669]">{msg}</div>}

      <form onSubmit={save} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-4 text-xs">
        <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
          <Settings className="w-4 h-4 text-[#EA580C]" /> Health Index Scoring Policy (0–100)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Object.entries(weights).map(([k, v]) => (
            <div key={k}>
              <label className="block mb-1 capitalize text-[#475569]">{k.replace(/_/g, ' ')}</label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={v}
                onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 tabular-nums text-[#0F172A]"
              />
            </div>
          ))}
        </div>

        <div className="font-bold text-[#0F172A] pt-2 border-t border-[#CBD5E1]">Failure Risk Category Thresholds</div>
        <div className="grid grid-cols-3 gap-3">
          {Object.entries(thresholds).map(([k, v]) => (
            <div key={k}>
              <label className="block mb-1 capitalize text-[#475569]">{k} Probability</label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                max="0.99"
                value={v}
                onChange={(e) => setThresholds({ ...thresholds, [k]: Number(e.target.value) })}
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 tabular-nums text-[#0F172A]"
              />
            </div>
          ))}
        </div>

        {hasPermission('settings:manage') && (
          <button type="submit" className="rounded bg-[#EA580C] px-4 py-2 font-bold text-white">Save Policies</button>
        )}
      </form>
    </div>
  )
}

export function PlantSettingsPage() {
  const queryClient = useQueryClient()
  const { hasPermission } = useAppContext()
  const { data: plants = [] } = useQuery<any[]>({ queryKey: ['plants'], queryFn: () => apiFetch('/api/plants') })
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [areaPlantId, setAreaPlantId] = useState('')
  const [areaName, setAreaName] = useState('')
  const [lineAreaId, setLineAreaId] = useState('')
  const [lineName, setLineName] = useState('')

  const addPlant = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/plants', { method: 'POST', body: JSON.stringify({ code, name, location }) })
    setCode(''); setName(''); setLocation('')
    queryClient.invalidateQueries({ queryKey: ['plants'] })
  }

  const addArea = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/production-areas', {
      method: 'POST',
      body: JSON.stringify({ plant_id: Number(areaPlantId || plants[0]?.id), name: areaName }),
    })
    setAreaName('')
    queryClient.invalidateQueries({ queryKey: ['plants'] })
  }

  const addLine = async (e: React.FormEvent) => {
    e.preventDefault()
    const firstArea = plants[0]?.areas?.[0]?.id
    await apiFetch('/api/production-lines', {
      method: 'POST',
      body: JSON.stringify({ area_id: Number(lineAreaId || firstArea), name: lineName }),
    })
    setLineName('')
    queryClient.invalidateQueries({ queryKey: ['plants'] })
  }

  const allAreas = plants.flatMap((p) => p.areas.map((a: any) => ({ ...a, plantName: p.name })))

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4">
      <h1 className="text-lg font-bold text-[#0F172A]">Plant Hierarchy & Layout Configuration</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {plants.map((p) => (
          <div key={p.id} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-[#0F172A]">
              <Factory className="w-4 h-4 text-[#EA580C]" /> {p.code} — {p.name}
            </div>
            <div className="text-[#475569]">{p.location} • {p.timezone}</div>
            <div className="space-y-1.5 pt-2">
              {p.areas.map((a: any) => (
                <div key={a.id} className="rounded bg-[#FFFFFF] border border-[#CBD5E1] p-2">
                  <div className="font-semibold text-[#0284C7]">{a.name}</div>
                  <div className="text-[11px] text-[#475569]">
                    Lines: {a.lines.map((l: any) => l.name).join(', ') || 'None'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {hasPermission('plants:manage') && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <form onSubmit={addPlant} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <div className="font-bold text-[#0F172A] flex items-center gap-1"><Plus className="w-3.5 h-3.5 text-[#EA580C]" /> Add Plant</div>
            <input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="Plant Code" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5" />
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Plant Name" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} required placeholder="Location" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5" />
            <button type="submit" className="w-full rounded bg-[#EA580C] py-1.5 font-bold text-white">Create Plant</button>
          </form>

          <form onSubmit={addArea} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <div className="font-bold text-[#0F172A] flex items-center gap-1"><Plus className="w-3.5 h-3.5 text-[#0284C7]" /> Add Production Area</div>
            <select value={areaPlantId || plants[0]?.id || ''} onChange={(e) => setAreaPlantId(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5">
              {plants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input value={areaName} onChange={(e) => setAreaName(e.target.value)} required placeholder="Area Name" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5" />
            <button type="submit" className="w-full rounded bg-[#0284C7] py-1.5 font-bold text-white">Create Area</button>
          </form>

          <form onSubmit={addLine} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <div className="font-bold text-[#0F172A] flex items-center gap-1"><Plus className="w-3.5 h-3.5 text-[#059669]" /> Add Production Line</div>
            <select value={lineAreaId || allAreas[0]?.id || ''} onChange={(e) => setLineAreaId(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5">
              {allAreas.map((a: any) => <option key={a.id} value={a.id}>{a.plantName} — {a.name}</option>)}
            </select>
            <input value={lineName} onChange={(e) => setLineName(e.target.value)} required placeholder="Line Name" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5" />
            <button type="submit" className="w-full rounded bg-[#059669] py-1.5 font-bold text-white">Create Line</button>
          </form>
        </div>
      )}
    </div>
  )
}

export function UsersPage() {
  const queryClient = useQueryClient()
  const { user, hasPermission } = useAppContext()
  const { data: users = [] } = useQuery<any[]>({ queryKey: ['users'], queryFn: () => apiFetch('/api/users'), enabled: Boolean(user) })
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('technician')
  const [err, setErr] = useState<string | null>(null)

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    try {
      await apiFetch('/api/users', { method: 'POST', body: JSON.stringify({ name, email, password, role }) })
      setName(''); setEmail(''); setPassword('')
      queryClient.invalidateQueries({ queryKey: ['users'] })
    } catch (e: any) {
      setErr(e.message)
    }
  }

  return (
    <div className="p-4 space-y-4 max-w-5xl mx-auto">
      <div className="flex items-center gap-2">
        <Users className="w-5 h-5 text-[#EA580C]" />
        <h1 className="text-lg font-bold text-[#0F172A]">Users & Role-Based Access Control</h1>
      </div>

      {!user ? (
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-6 text-xs text-[#475569]">
          Sign in as an Administrator to view and manage plant user accounts.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
                <tr>
                  <th className="px-3 py-2.5">Name</th>
                  <th className="px-3 py-2.5">Email</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2.5 font-semibold text-[#0F172A]">{u.name}</td>
                    <td className="px-3 py-2.5 text-[#475569]">{u.email}</td>
                    <td className="px-3 py-2.5 uppercase text-[#0284C7] font-semibold">{u.role.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2.5 text-[#059669]">{u.active === false ? 'Inactive' : 'Active'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {hasPermission('users:manage') && (
            <form onSubmit={createUser} className="lg:col-span-4 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2.5">
              <div className="font-bold text-[#0F172A]">Create User Account</div>
              {err && <div className="rounded border border-[#DC2626]/50 bg-[#DC2626]/15 p-2 text-[#DC2626]">{err}</div>}
              <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Full Name" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Email" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2" />
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Password (min 6 chars)" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2" />
              <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2">
                <option value="administrator">Administrator</option>
                <option value="plant_manager">Plant Manager</option>
                <option value="reliability_engineer">Reliability Engineer</option>
                <option value="maintenance_supervisor">Maintenance Supervisor</option>
                <option value="technician">Technician</option>
                <option value="viewer">Viewer</option>
              </select>
              <button type="submit" className="w-full rounded bg-[#EA580C] py-2 font-bold text-white">Create User</button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}

export function AuditLogPage() {
  const { user } = useAppContext()
  const { data: logs = [] } = useQuery<any[]>({ queryKey: ['audit-logs'], queryFn: () => apiFetch('/api/audit-logs'), enabled: Boolean(user) })

  return (
    <div className="p-4 space-y-4 max-w-6xl mx-auto">
      <div className="flex items-center gap-2">
        <Shield className="w-5 h-5 text-[#0284C7]" />
        <h1 className="text-lg font-bold text-[#0F172A]">Security & Operational Audit Log</h1>
      </div>
      {!user ? (
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-6 text-xs text-[#475569]">Sign in to inspect system audit history.</div>
      ) : (
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
              <tr>
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Operator</th>
                <th className="px-3 py-2.5">Action</th>
                <th className="px-3 py-2.5">Entity</th>
                <th className="px-3 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]/70">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 tabular-nums text-[#475569]">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="px-3 py-2 text-[#0F172A]">{l.user_name}</td>
                  <td className="px-3 py-2 font-semibold text-[#0284C7]">{l.action}</td>
                  <td className="px-3 py-2 text-[#475569]">{l.entity_type} #{l.entity_id}</td>
                  <td className="px-3 py-2 text-[11px] text-[#64748B]">{l.details ? JSON.stringify(l.details) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function NotificationsPage() {
  const { user } = useAppContext()
  const queryClient = useQueryClient()
  const { data: items = [] } = useQuery<any[]>({ queryKey: ['notifications'], queryFn: () => apiFetch('/api/notifications'), enabled: Boolean(user) })

  const markAll = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' })
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#EA580C]" />
          <h1 className="text-lg font-bold text-[#0F172A]">Notifications Center</h1>
        </div>
        {user && items.length > 0 && (
          <button onClick={markAll} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#0284C7]">
            Mark All Read
          </button>
        )}
      </div>

      {!user ? (
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-6 text-xs text-[#475569]">
          Sign in to receive and manage personalized operational notifications.
        </div>
      ) : items.length === 0 ? (
        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-6 text-xs text-[#475569]">No notifications.</div>
      ) : (
        <div className="space-y-2 text-xs">
          {items.map((n) => (
            <Link key={n.id} to={n.link || '/alerts'} className={`block rounded border p-3 ${n.read_at ? 'border-[#CBD5E1] bg-[#FFFFFF]' : 'border-[#EA580C] bg-[#FFFFFF]'}`}>
              <div className="flex justify-between font-bold text-[#0F172A]">
                <span>{n.title}</span>
                <span className="text-[10px] text-[#475569]">{new Date(n.created_at).toLocaleString()}</span>
              </div>
              <div className="text-[#475569] mt-0.5">{n.message}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export function ProfilePage() {
  const { user } = useAppContext()
  const [curPw, setCurPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: curPw, new_password: newPw }),
      })
      setCurPw(''); setNewPw('')
      setMsg('Password updated.')
    } catch (e: any) {
      setMsg(e.message)
    }
  }

  if (!user) {
    return (
      <div className="p-6 text-xs text-[#475569]">
        Not signed in. <Link to="/login" className="text-[#EA580C] underline">Go to Login</Link>
      </div>
    )
  }

  return (
    <div className="p-4 max-w-3xl mx-auto space-y-4 text-xs">
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
        <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
          <UserCheck className="w-5 h-5 text-[#059669]" /> {user.name}
        </div>
        <div className="text-[#475569]">{user.email} • Role: <strong className="uppercase text-[#0284C7]">{user.role.replace(/_/g, ' ')}</strong></div>
        <div className="pt-2">
          <div className="font-semibold text-[#475569] mb-1">Authorized Backend Permissions</div>
          <div className="flex flex-wrap gap-1.5">
            {user.permissions.map((p) => (
              <span key={p} className="rounded bg-[#FFFFFF] border border-[#CBD5E1] px-2 py-0.5 text-[11px] text-[#0F172A]">{p}</span>
            ))}
          </div>
        </div>
      </div>

      <form onSubmit={changePw} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
        <div className="font-bold text-[#0F172A] flex items-center gap-1.5"><KeyRound className="w-4 h-4 text-[#EA580C]" /> Update Password</div>
        {msg && <div className="text-[#0284C7]">{msg}</div>}
        <input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} required placeholder="Current Password" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-2" />
        <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} required minLength={6} placeholder="New Password" className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-2" />
        <button type="submit" className="rounded bg-[#EA580C] px-4 py-2 font-bold text-white">Change Password</button>
      </form>
    </div>
  )
}
