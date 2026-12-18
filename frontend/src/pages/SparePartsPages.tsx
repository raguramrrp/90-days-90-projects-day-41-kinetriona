import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Cog, Plus } from 'lucide-react'
import { apiFetch } from '../api/client'
import { useAppContext } from '../context/AppContext'

export function SparePartsPage() {
  const { hasPermission } = useAppContext()
  const queryClient = useQueryClient()
  const [lowOnly, setLowOnly] = useState(false)
  const [catFilter, setCatFilter] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [partNum, setPartNum] = useState('')
  const [partName, setPartName] = useState('')
  const [category, setCategory] = useState('Bearings')
  const [unitCost, setUnitCost] = useState('120')
  const [stock, setStock] = useState('5')
  const [minStock, setMinStock] = useState('2')

  const qs = new URLSearchParams()
  if (lowOnly) qs.set('low_stock_only', 'true')
  if (catFilter) qs.set('category', catFilter)

  const { data: parts = [] } = useQuery<any[]>({
    queryKey: ['spare-parts', qs.toString()],
    queryFn: () => apiFetch(`/api/spare-parts?${qs.toString()}`),
  })
  const { data: recs = [] } = useQuery<any[]>({
    queryKey: ['reorder-recs'],
    queryFn: () => apiFetch('/api/spare-parts/reorder-recommendations'),
  })

  const createPart = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/spare-parts', {
      method: 'POST',
      body: JSON.stringify({
        part_number: partNum,
        name: partName,
        category,
        unit_cost: Number(unitCost),
        current_stock: Number(stock),
        minimum_stock: Number(minStock),
      }),
    })
    setPartNum('')
    setPartName('')
    setShowAdd(false)
    queryClient.invalidateQueries({ queryKey: ['spare-parts'] })
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#0F172A]">Spare Parts & Inventory Control</h1>
          <p className="text-xs text-[#475569]">
            Stock levels, reservations, machine compatibility, and predictive reorder advisories.
          </p>
        </div>
        {hasPermission('parts:manage') && (
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded bg-[#EA580C] px-3 py-2 text-xs font-bold text-white"
          >
            <Plus className="w-4 h-4" /> Register Part
          </button>
        )}
      </div>

      {recs.length > 0 && (
        <div className="rounded border border-[#D97706]/50 bg-[#D97706]/10 p-3.5 space-y-2 text-xs">
          <div className="font-bold text-[#D97706] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> Predictive Reorder Recommendations ({recs.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {recs.map((r) => (
              <Link key={r.part_id} to={`/spare-parts/${r.part_id}`} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 hover:border-[#EA580C]">
                <div className="flex justify-between font-bold text-[#0F172A]">
                  <span>{r.part_number} — {r.name}</span>
                  <span className="text-[#D97706] tabular-nums">Order {r.suggested_order_qty}</span>
                </div>
                <div className="text-[11px] text-[#475569] mt-0.5">{r.reasons.join(' • ')}</div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {showAdd && (
        <form onSubmit={createPart} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
          <input value={partNum} onChange={(e) => setPartNum(e.target.value)} required placeholder="Part Number" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          <input value={partName} onChange={(e) => setPartName(e.target.value)} required placeholder="Part Name" className="sm:col-span-2 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          <input type="number" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Stock" className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
          <button type="submit" className="rounded bg-[#059669] font-bold text-white py-2">Save Part</button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-xs">
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1.5 text-[#0F172A]">
          <option value="">All Categories</option>
          <option value="Bearings">Bearings</option>
          <option value="Seals & Gaskets">Seals & Gaskets</option>
          <option value="Power Transmission">Power Transmission</option>
        </select>
        <label className="inline-flex items-center gap-2 text-[#475569] cursor-pointer">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} className="accent-[#EA580C]" />
          Low Stock Only
        </label>
      </div>

      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#CBD5E1] bg-[#FFFFFF] text-[11px] uppercase text-[#475569]">
            <tr>
              <th className="px-3 py-2.5">Part #</th>
              <th className="px-3 py-2.5">Name</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">In Stock</th>
              <th className="px-3 py-2.5">Reserved</th>
              <th className="px-3 py-2.5">Available</th>
              <th className="px-3 py-2.5">Min Stock</th>
              <th className="px-3 py-2.5">Unit Cost</th>
              <th className="px-3 py-2.5">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]/70">
            {parts.map((p) => (
              <tr key={p.id} className="hover:bg-[#F8FAFC]/70">
                <td className="px-3 py-2.5 font-bold text-[#0284C7]">
                  <Link to={`/spare-parts/${p.id}`} className="hover:underline">{p.part_number}</Link>
                </td>
                <td className="px-3 py-2.5 text-[#0F172A]">{p.name}</td>
                <td className="px-3 py-2.5 text-[#475569]">{p.category}</td>
                <td className="px-3 py-2.5 tabular-nums font-semibold">{p.current_stock}</td>
                <td className="px-3 py-2.5 tabular-nums text-[#D97706]">{p.reserved_quantity}</td>
                <td className={`px-3 py-2.5 tabular-nums font-bold ${p.low_stock ? 'text-[#DC2626]' : 'text-[#059669]'}`}>
                  {p.available_quantity}
                </td>
                <td className="px-3 py-2.5 tabular-nums text-[#475569]">{p.minimum_stock}</td>
                <td className="px-3 py-2.5 tabular-nums text-[#0F172A]">${p.unit_cost.toFixed(2)}</td>
                <td className="px-3 py-2.5 text-[#475569]">{p.storage_location}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function SparePartDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { hasPermission } = useAppContext()
  const [txType, setTxType] = useState('add')
  const [qty, setQty] = useState('2')
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const { data, isLoading } = useQuery<any>({
    queryKey: ['part-detail', id],
    queryFn: () => apiFetch(`/api/spare-parts/${id}`),
  })

  const submitTx = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    try {
      await apiFetch(`/api/spare-parts/${id}/transaction`, {
        method: 'POST',
        body: JSON.stringify({ transaction_type: txType, quantity: Number(qty), notes }),
      })
      setNotes('')
      queryClient.invalidateQueries({ queryKey: ['part-detail', id] })
    } catch (e: any) {
      setErr(e.message)
    }
  }

  if (isLoading || !data) return <div className="p-6 text-xs text-[#475569]">Loading spare part details...</div>
  const { part, compatible_machines, transactions } = data

  return (
    <div className="p-4 space-y-4 max-w-5xl mx-auto">
      <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Cog className="w-6 h-6 text-[#EA580C]" />
          <div>
            <h1 className="text-lg font-bold text-[#0F172A]">{part.part_number} — {part.name}</h1>
            <div className="text-xs text-[#475569]">
              {part.category} • {part.manufacturer} • Location: {part.storage_location} • Unit Cost: ${part.unit_cost}
            </div>
          </div>
        </div>
        <div className="flex gap-4 text-xs tabular-nums">
          <div><div className="text-[#475569]">Stock</div><div className="text-base font-bold">{part.current_stock}</div></div>
          <div><div className="text-[#475569]">Reserved</div><div className="text-base font-bold text-[#D97706]">{part.reserved_quantity}</div></div>
          <div><div className="text-[#475569]">Available</div><div className="text-base font-bold text-[#059669]">{part.available_quantity}</div></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-7 rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
          <h2 className="font-bold uppercase text-[#475569]">Stock Transaction Ledger</h2>
          {transactions.length === 0 ? (
            <div className="text-[#64748B]">No stock movements recorded yet.</div>
          ) : (
            transactions.map((t: any) => (
              <div key={t.id} className="flex justify-between rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2">
                <div>
                  <span className="font-bold uppercase text-[#0284C7]">{t.transaction_type}</span> ({t.quantity > 0 ? `+${t.quantity}` : t.quantity}) — {t.notes || 'Inventory adjustment'}
                </div>
                <span className="text-[#64748B] tabular-nums">{new Date(t.created_at).toLocaleString()}</span>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          {hasPermission('parts:manage') && (
            <form onSubmit={submitTx} className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3">
              <h2 className="font-bold uppercase text-[#475569]">Record Stock Movement</h2>
              {err && <div className="rounded border border-[#DC2626]/50 bg-[#DC2626]/15 p-2 text-[#DC2626]">{err}</div>}
              <div className="grid grid-cols-2 gap-2">
                <select value={txType} onChange={(e) => setTxType(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A]">
                  <option value="add">Add Stock</option>
                  <option value="purchase">Record Purchase</option>
                  <option value="remove">Remove Stock</option>
                  <option value="reserve">Reserve</option>
                  <option value="release">Release Reservation</option>
                  <option value="return">Return to Crib</option>
                  <option value="adjust">Absolute Adjust</option>
                </select>
                <input type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} className="rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-2 text-[#0F172A] tabular-nums" />
              </div>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="PO reference or reason..." className="w-full rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-2 text-[#0F172A]" />
              <button type="submit" className="w-full rounded bg-[#EA580C] py-2 font-bold text-white">Commit Transaction</button>
            </form>
          )}

          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-2">
            <h2 className="font-bold uppercase text-[#475569]">Compatible Assets ({compatible_machines.length})</h2>
            {compatible_machines.map((m: any) => (
              <Link key={m.id} to={`/assets/${m.id}`} className="flex justify-between rounded bg-[#FFFFFF] px-3 py-2 hover:border hover:border-[#0284C7]">
                <span className="font-semibold text-[#0F172A]">{m.asset_code} — {m.name}</span>
                <span className="uppercase text-[10px] text-[#0284C7]">{m.operating_status}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
