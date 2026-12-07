import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, ReferenceLine } from 'recharts'
import { list, between, sumOrders } from '../lib/db'
import { money, isoDay, dayStartISO, dayEndISO } from '../lib/format'
import { BUSINESSES } from '../lib/businesses'

// Mes "YYYY-MM" → { from, to, label }
function monthRange(key) {
  const [y, m] = key.split('-').map(Number)
  const from = new Date(y, m - 1, 1)
  const to = new Date(y, m, 0)
  return { key, from: isoDay(from), to: isoDay(to), label: from.toLocaleDateString('es-MX', { month: 'short', year: '2-digit' }) }
}
const shiftMonth = (key, n) => {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

async function monthFor(bizId, r) {
  const [o, expenses, supplies] = await Promise.all([
    sumOrders(bizId, dayStartISO(r.from), dayEndISO(r.to)),
    list(bizId, 'expenses', ...between('date', r.from, r.to)),
    list(bizId, 'supplies', ...between('date', r.from, r.to)),
  ])
  const ventas = o.total ?? 0
  const comision = o.commission_amount ?? 0
  const costo = o.cost_total ?? 0
  const gastos = expenses.reduce((s, e) => s + Number(e.amount), 0)
  const compartidos = expenses.filter(e => e.split_total != null).reduce((s, e) => s + Number(e.amount), 0)
  const insumos = supplies.reduce((s, e) => s + Number(e.total_cost), 0)
  return { pedidos: o.n ?? 0, ventas, comision, costo, gastos, compartidos, insumos, utilidad: ventas - comision - costo - gastos - insumos }
}

// Vista conjunta: cómo van los dos negocios que comparten local.
export default function Resumen() {
  const [month, setMonth] = useState(isoDay().slice(0, 7))
  const [data, setData] = useState(null)
  const [history, setHistory] = useState([])

  useEffect(() => { load() }, [month])
  useEffect(() => { loadHistory() }, [])

  async function load() {
    setData(null)
    const r = monthRange(month)
    try {
      const rows = await Promise.all(BUSINESSES.map(b => monthFor(b.id, r)))
      setData(Object.fromEntries(BUSINESSES.map((b, i) => [b.id, rows[i]])))
    } catch (e) {
      console.error(e)
      setData({})
    }
  }

  async function loadHistory() {
    const cur = isoDay().slice(0, 7)
    const months = Array.from({ length: 6 }, (_, i) => monthRange(shiftMonth(cur, i - 5)))
    try {
      const res = await Promise.all(months.map(async r => {
        const sums = await Promise.all(BUSINESSES.map(b => sumOrders(b.id, dayStartISO(r.from), dayEndISO(r.to))))
        return { mes: r.label, ...Object.fromEntries(BUSINESSES.map((b, i) => [b.name, sums[i].total ?? 0])) }
      }))
      setHistory(res)
    } catch (e) {
      console.error(e)
    }
  }

  const total = data && Object.keys(data).length
    ? Object.values(data).reduce((acc, d) => Object.fromEntries(Object.keys(d).map(k => [k, (acc[k] ?? 0) + d[k]])), {})
    : null

  const rows = [
    ['Pedidos', 'pedidos', false],
    ['Ventas', 'ventas'],
    ['Comisión plataformas', 'comision', true],
    ['Costo de lo vendido', 'costo', true],
    ['Gastos / egresos', 'gastos', true],
    ['  de ellos compartidos (50/50)', 'compartidos', true, true],
    ['Insumos', 'insumos', true],
  ]

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-6">Resumen general</h1>

      <div className="flex items-center gap-2 mb-6">
        <button onClick={() => setMonth(m => shiftMonth(m, -1))} className="w-9 h-9 rounded-lg bg-white border border-gray-200 font-bold">‹</button>
        <input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} max={isoDay().slice(0, 7)}
          className="border border-gray-300 rounded-lg px-3 py-2 bg-white" />
        <button onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={month >= isoDay().slice(0, 7)}
          className="w-9 h-9 rounded-lg bg-white border border-gray-200 font-bold disabled:opacity-30">›</button>
        <span className="text-xs text-gray-400 ml-2">Ambos negocios, mismo local.</span>
      </div>

      <div className="card overflow-x-auto mb-8">
        <table className="w-full text-sm min-w-[520px]">
          <thead>
            <tr className="text-left text-xs text-gray-500 uppercase border-b">
              <th className="px-4 py-3"></th>
              {BUSINESSES.map(b => (
                <th key={b.id} className="px-4 py-3 text-right">
                  <span className="inline-flex items-center gap-1.5 justify-end">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: b.accent }} />{b.name}
                  </span>
                </th>
              ))}
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {!data ? (
              <tr><td colSpan={BUSINESSES.length + 2} className="px-4 py-8 text-center text-gray-400">Cargando…</td></tr>
            ) : (
              <>
                {rows.map(([label, key, neg, sub]) => (
                  <tr key={key} className={`border-b ${sub ? 'text-xs text-gray-400' : ''}`}>
                    <td className="px-4 py-2.5 whitespace-pre text-gray-600">{label}</td>
                    {BUSINESSES.map(b => (
                      <td key={b.id} className="px-4 py-2.5 text-right">{fmt(data[b.id]?.[key], key, neg)}</td>
                    ))}
                    <td className="px-4 py-2.5 text-right font-bold">{fmt(total?.[key], key, neg)}</td>
                  </tr>
                ))}
                <tr className="font-black text-base">
                  <td className="px-4 py-3 text-mv-navy">Utilidad neta</td>
                  {BUSINESSES.map(b => (
                    <td key={b.id} className={`px-4 py-3 text-right ${(data[b.id]?.utilidad ?? 0) >= 0 ? 'text-green-600' : 'text-mv-red'}`}>
                      {money(data[b.id]?.utilidad)}
                    </td>
                  ))}
                  <td className={`px-4 py-3 text-right ${(total?.utilidad ?? 0) >= 0 ? 'text-green-600' : 'text-mv-red'}`}>{money(total?.utilidad)}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>

      <div className="card p-5">
        <h2 className="font-bold text-mv-navy mb-1">Ventas por mes</h2>
        <p className="text-xs text-gray-400 mb-4">Últimos 6 meses, cada negocio.</p>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={history}>
            <XAxis dataKey="mes" fontSize={12} />
            <YAxis fontSize={12} tickFormatter={v => `$${v}`} width={60} />
            <Tooltip formatter={v => money(v)} />
            <Legend />
            <ReferenceLine y={0} stroke="#999" />
            {BUSINESSES.map(b => <Bar key={b.id} dataKey={b.name} fill={b.id === 'multiverso' ? '#ee2a7b' : '#00c2d6'} radius={[6, 6, 0, 0]} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function fmt(v, key, neg) {
  if (v == null) return '—'
  if (key === 'pedidos') return v
  if (neg && v > 0) return `−${money(v)}`
  return money(v)
}
