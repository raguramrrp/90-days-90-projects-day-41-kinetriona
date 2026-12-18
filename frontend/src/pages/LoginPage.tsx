import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react'
import { useAppContext } from '../context/AppContext'

const ROLE_DIRECTORY = [
  { role: 'Administrator', email: 'admin@kinetriona.io', scope: 'Full system, plants, users, models, connectors' },
  { role: 'Plant Manager', email: 'manager@kinetriona.io', scope: 'Plant oversight, approvals, reliability reports' },
  { role: 'Reliability Engineer', email: 'engineer@kinetriona.io', scope: 'Telemetry, ML predictions, fault diagnosis, alert rules' },
  { role: 'Maintenance Supervisor', email: 'supervisor@kinetriona.io', scope: 'Work orders, technician scheduling, spare parts' },
  { role: 'Technician', email: 'tech@kinetriona.io', scope: 'Field checklists, inspections, labor & parts logging' },
  { role: 'Viewer', email: 'viewer@kinetriona.io', scope: 'Read-only monitoring across dashboards & reports' },
]

export function LoginPage() {
  const { login } = useAppContext()
  const navigate = useNavigate()
  const [email, setEmail] = useState('admin@kinetriona.io')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await login(email, password)
      navigate('/plant-map')
    } catch (err: any) {
      setError(err.message || 'Authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-52px)] flex items-center justify-center p-4 bg-[#F1F5F9]">
      <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-12 rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-hidden shadow-2xl">
        <div className="md:col-span-6 p-6 border-b md:border-b-0 md:border-r border-[#CBD5E1]">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="w-5 h-5 text-[#EA580C]" />
            <h1 className="text-base font-bold text-[#0F172A]">Operator Authentication</h1>
          </div>
          <p className="text-xs text-[#475569] mb-4">
            Sign in with your assigned plant role credentials to authorize maintenance actions, sensor ingestion, and model operations.
          </p>

          {error && (
            <div className="mb-3 rounded border border-[#DC2626]/50 bg-[#DC2626]/15 px-3 py-2 text-xs text-[#DC2626]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block mb-1 font-medium text-[#475569]">Work Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-2 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
              />
            </div>

            <div>
              <label className="block mb-1 font-medium text-[#475569]">Password</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Enter operator password"
                  className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-2 pr-9 text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-2 text-[#475569] hover:text-[#0F172A]"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded bg-[#EA580C] hover:bg-[#D97706] py-2 font-bold text-white disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              {loading ? 'Verifying...' : 'Sign In'}
            </button>
          </form>
        </div>

        <div className="md:col-span-6 p-6 bg-[#FFFFFF]">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2">
            Configured Plant Role Accounts
          </h2>
          <p className="text-[11px] text-[#64748B] mb-3">
            Select an account below to pre-fill its email. Default seeded operator password:{' '}
            <code className="rounded bg-[#FFFFFF] px-1.5 py-0.5 text-[#0F172A]">Kinetriona#2026</code>
          </p>
          <div className="space-y-1.5">
            {ROLE_DIRECTORY.map((r) => (
              <button
                key={r.email}
                type="button"
                onClick={() => setEmail(r.email)}
                className={`w-full text-left rounded border px-3 py-2 transition-colors ${
                  email === r.email
                    ? 'border-[#EA580C] bg-[#F8FAFC]'
                    : 'border-[#CBD5E1] bg-[#FFFFFF] hover:border-[#0284C7]/60'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F172A]">{r.role}</span>
                  <span className="text-[11px] text-[#0284C7]">{r.email}</span>
                </div>
                <div className="text-[10px] text-[#475569] mt-0.5">{r.scope}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
