import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts'
import { Link } from 'react-router-dom'
import { list, between, sumOrders, where } from '../lib/db'
import { ACTIVE, folioStr } from '../lib/services'
import { useBusiness } from '../context/BusinessContext'
import { money, isoDay, addDays, dayStartISO, dayEndISO } from '../lib/format'
import { channelsFor, channelColor } from '../lib/channels'


export default function Dashboard() {
  const { bizId, biz } = useBusiness()
  const CHANNELS = channelsFor(bizId)
  const multiChannel = CHANNELS.length > 1
  const [today, setToday] = useState({ sales: 0, cost: 0, orders: 0, expenses: 0, commission: 0, net: 0 })
  const [periodDays, setPeriodDays] = useState(7)
  const [days, setDays] = useState([])
  const [byChannel, setByChannel] = useState([])
  const [monthly, setMonthly] = useState([])
  const [loading, setLoading] = useState(true)

  const [alerts, setAlerts] = useState({ lowStock: [], services: [] })

  useEffect(() => { load() }, [])
  useEffect(() => { loadAlerts() }, [])

  // Avisos: artículos con poco inventario y órdenes de servicio pendientes
  async function loadAlerts() {
    try {
      const [arts, svcs] = await Promise.all([
        list(bizId, 'articles', where('track_stock', '==', true)),
        biz.features?.services ? list(bizId, 'services', where('status', 'in', ACTIVE)) : [],
      ])
      setAlerts({
        lowStock: arts.filter(a => a.active !== false && Number(a.stock ?? 0) <= Number(a.min_stock ?? 0)),
        services: svcs.sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')),
      })
    } catch (e) {
      console.error(e)
    }
  }
  useEffect(() => { loadPeriod() }, [periodDays])

  async function load() {
    const hoy = isoDay()

    // Los pedidos se suman en el servidor (agregaciones de Firestore): unas pocas
    // lecturas en vez de descargar cientos de pedidos.
    const months = []
    const base = new Date(hoy + 'T00:00:00')
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1)
      const end = new Date(base.getFullYear(), base.getMonth() - i + 1, 0)
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('es-MX', { month: 'short' }),
        from: isoDay(d), to: isoDay(end),
      })
    }

    const [todaySum, monthSums, expenses, supplies] = await Promise.all([
      sumOrders(bizId, dayStartISO(hoy), dayEndISO(hoy)),
      Promise.all(months.map(m => sumOrders(bizId, dayStartISO(m.from), dayEndISO(m.to)))),
      list(bizId, 'expenses', ...between('date', months[0].from, hoy)),
      list(bizId, 'supplies', ...between('date', months[0].from, hoy)),
    ]).catch(e => { console.error(e); return [{}, months.map(() => ({})), [], []] })

    const gastosHoy = expenses.filter(e => e.date === hoy).reduce((s, e) => s + Number(e.amount), 0)
      + supplies.filter(e => e.date === hoy).reduce((s, e) => s + Number(e.total_cost), 0)

    setToday({
      sales: todaySum.total ?? 0,
      cost: todaySum.cost_total ?? 0,
      orders: todaySum.n ?? 0,
      expenses: gastosHoy,
      commission: todaySum.commission_amount ?? 0,
      net: (todaySum.total ?? 0) - (todaySum.commission_amount ?? 0),
    })

    setMonthly(months.map((m, i) => {
      const o = monthSums[i]
      const mExpenses = expenses.filter(e => e.date.slice(0, 7) === m.key)
      const mSupplies = supplies.filter(e => e.date.slice(0, 7) === m.key)
      const ventas = o.total ?? 0
      const gastos = mExpenses.reduce((s, e) => s + Number(e.amount), 0) + mSupplies.reduce((s, e) => s + Number(e.total_cost), 0)
      return { mes: m.label, utilidad: ventas - (o.commission_amount ?? 0) - (o.cost_total ?? 0) - gastos, ventas }
    }))

    setLoading(false)
  }

  async function loadPeriod() {
    const hoy = isoDay()
    const desdePeriodo = addDays(hoy, -(periodDays - 1))
    const dayKeys = Array.from({ length: periodDays }, (_, i) => addDays(desdePeriodo, i))
    try {
      const [daySums, chSum] = await Promise.all([
        Promise.all(dayKeys.map(d => sumOrders(bizId, dayStartISO(d), dayEndISO(d), ['total']))),
        sumOrders(bizId, dayStartISO(desdePeriodo), dayEndISO(hoy), CHANNELS.map(c => 'ch_' + c.id)),
      ])
      setDays(dayKeys.map((d, i) => ({
        dia: periodDays === 7
          ? new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' })
          : new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }),
        ventas: daySums[i].total ?? 0,
      })))
      setByChannel(CHANNELS.map(c => ({ id: c.id, name: c.label, value: chSum['ch_' + c.id] ?? 0 })).filter(x => x.value > 0))
    } catch (e) {
      console.error(e)
    }
  }
  const utilidad = today.net - today.cost

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-6">Dashboard — Hoy</h1>

      {(alerts.lowStock.length > 0 || alerts.services.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4 mb-6">
          {alerts.services.length > 0 && (
            <Link to="/servicios" className="card p-4 block hover:ring-2 hover:ring-mv-blue transition">
              <div className="font-bold text-mv-navy mb-2">🛠️ {alerts.services.length} órdenes de servicio pendientes</div>
              <div className="space-y-1 text-sm">
                {alerts.services.slice(0, 4).map(s => {
                  const late = s.due_date && s.due_date < isoDay()
                  return (
                    <div key={s.id} className="flex justify-between gap-2">
                      <span className="truncate text-gray-600">#{folioStr(s.folio)} {s.customer_name} · {s.device || s.type}</span>
                      <span className={`shrink-0 text-xs font-bold ${late ? 'text-mv-red' : s.status === 'listo' ? 'text-green-600' : 'text-gray-400'}`}>
                        {s.status === 'listo' ? 'Listo' : late ? 'Atrasado' : s.due_date ? s.due_date.slice(5).split('-').reverse().join('/') : ''}
                      </span>
                    </div>
                  )
                })}
              </div>
            </Link>
          )}
          {alerts.lowStock.length > 0 && (
            <Link to="/articulos" className="card p-4 block hover:ring-2 hover:ring-mv-blue transition">
              <div className="font-bold text-mv-red mb-2">⚠ {alerts.lowStock.length} artículos con poco inventario</div>
              <div className="flex flex-wrap gap-1.5">
                {alerts.lowStock.slice(0, 8).map(a => (
                  <span key={a.id} className="text-xs font-semibold bg-red-50 text-mv-red px-2 py-1 rounded-full">
                    {a.name}: {Number(a.stock ?? 0)}
                  </span>
                ))}
              </div>
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <Card title="Ventas de hoy" value={money(today.sales)} accent="border-mv-blue" sub="bruto, todos los canales" />
        <Card title="Pedidos de hoy" value={today.orders} accent="border-mv-yellow" />
        {multiChannel
          ? <Card title="Comisión plataformas" value={money(today.commission)} accent="border-orange-400" sub="Uber / Didi / Rappi" />
          : <Card title="Ingreso neto hoy" value={money(today.net)} accent="border-orange-400" />}
        <Card title="Utilidad real hoy" value={money(utilidad)} accent="border-green-500" sub="neto tras comisión − costo producción" />
        <Card title="Gastos + insumos hoy" value={money(today.expenses)} accent="border-mv-red" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-mv-navy">Ventas por día</h2>
            <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
              {[7, 30].map(n => (
                <button key={n} onClick={() => setPeriodDays(n)}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition ${periodDays === n ? 'bg-white text-mv-navy shadow' : 'text-gray-500'}`}>
                  {n} días
                </button>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={days}>
              <XAxis dataKey="dia" fontSize={11} interval={periodDays === 30 ? 3 : 0} />
              <YAxis fontSize={12} tickFormatter={v => `$${v}`} width={55} />
              <Tooltip formatter={v => money(v)} />
              <Bar dataKey="ventas" fill={bizId === 'cybertech' ? '#00f0ff' : '#29abe2'} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card p-5">
          <h2 className="font-bold text-mv-navy mb-4">{multiChannel ? `Ventas por canal (${periodDays} días)` : `Total vendido (${periodDays} días)`}</h2>
          {byChannel.length === 0 ? (
            <p className="text-gray-400 text-sm py-16 text-center">{loading ? 'Cargando…' : 'Sin ventas en este periodo'}</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={byChannel} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                  {byChannel.map((e, i) => (
                    <Cell key={i} fill={channelColor(e.id, bizId)} />
                  ))}
                </Pie>
                <Tooltip formatter={v => money(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-bold text-mv-navy mb-1">Utilidad neta mensual</h2>
        <p className="text-xs text-gray-400 mb-4">Ventas − comisión de plataformas − costo de producción − gastos e insumos, últimos 6 meses.</p>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={monthly}>
            <XAxis dataKey="mes" fontSize={12} />
            <YAxis fontSize={12} tickFormatter={v => `$${v}`} width={55} />
            <Tooltip formatter={v => money(v)} />
            <Bar dataKey="utilidad" radius={[6, 6, 0, 0]}>
              {monthly.map((m, i) => <Cell key={i} fill={m.utilidad >= 0 ? (bizId === 'cybertech' ? '#3dff8f' : '#22c55e') : (bizId === 'cybertech' ? '#ff2a6d' : '#e62e2d')} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function Card({ title, value, accent, sub }) {
  return (
    <div className={`card p-5 border-t-4 ${accent}`}>
      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{title}</div>
      <div className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mt-1">{value}</div>
      {sub && <div className="text-[11px] text-gray-400 mt-1">{sub}</div>}
    </div>
  )
}
