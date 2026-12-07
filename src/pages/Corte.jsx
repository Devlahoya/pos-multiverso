import { useEffect, useState } from 'react'
import { auth } from '../firebase'
import { listOrders, list, getOne, put, orderBy, limit, friendlyError, nowISO } from '../lib/db'
import { money, isoDay, dayStartISO, dayEndISO, fmtDate, fmtDateTime } from '../lib/format'
import { channelsFor } from '../lib/channels'
import { PAYMENT_METHODS } from '../lib/orders'
import { useBusiness } from '../context/BusinessContext'
import { useSettings } from '../context/SettingsContext'

const emptyForm = { opening_cash: '', cash_out: '', counted_cash: '', notes: '' }

// Corte de caja: cuánto se vendió en el día por método de pago y cuánto efectivo
// debería haber en caja; se guarda uno por día y por negocio.
export default function Corte({ isAdmin }) {
  const { bizId, biz } = useBusiness()
  const { settings } = useSettings()
  const multiChannel = channelsFor(bizId).length > 1
  const [date, setDate] = useState(isoDay())
  const [orders, setOrders] = useState([])
  const [saved, setSaved] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [history, setHistory] = useState([])
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => { load() }, [date])
  useEffect(() => { loadHistory() }, [])

  async function load() {
    setLoading(true)
    try {
      const [os, c] = await Promise.all([
        listOrders(bizId, dayStartISO(date), dayEndISO(date)),
        getOne(bizId, 'cortes', date),
      ])
      setOrders(os)
      setSaved(c)
      setForm(c ? {
        opening_cash: c.opening_cash ?? '', cash_out: c.cash_out ?? '', counted_cash: c.counted_cash ?? '', notes: c.notes ?? '',
      } : emptyForm)
    } catch (e) {
      console.error(e)
    }
    setLoading(false)
  }

  async function loadHistory() {
    setHistory(await list(bizId, 'cortes', orderBy('date', 'desc'), limit(15)).catch(() => []))
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const sitio = orders.filter(o => o.channel === 'sitio')
  const byMethod = PAYMENT_METHODS.map(([id, label]) => {
    const os = sitio.filter(o => (o.payment_method ?? 'efectivo') === id)
    return { id, label, n: os.length, total: os.reduce((s, o) => s + Number(o.total), 0) }
  })
  const platform = orders.filter(o => o.channel !== 'sitio')
  const platformGross = platform.reduce((s, o) => s + Number(o.total), 0)
  const platformNet = platform.reduce((s, o) => s + Number(o.total) * (1 - Number(o.commission_rate || 0)), 0)
  const totalVentas = orders.reduce((s, o) => s + Number(o.total), 0)
  const discounts = orders.reduce((s, o) => s + Number(o.discount || 0), 0)
  const cashSales = byMethod.find(m => m.id === 'efectivo').total

  const expected = (Number(form.opening_cash) || 0) + cashSales - (Number(form.cash_out) || 0)
  const diff = form.counted_cash === '' ? null : Number(form.counted_cash) - expected

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await put(bizId, 'cortes', date, {
        date,
        orders: orders.length,
        total_sales: totalVentas,
        by_method: Object.fromEntries(byMethod.map(m => [m.id, m.total])),
        platform_net: platformNet,
        opening_cash: Number(form.opening_cash) || 0,
        cash_out: Number(form.cash_out) || 0,
        counted_cash: form.counted_cash === '' ? null : Number(form.counted_cash),
        expected_cash: expected,
        difference: diff,
        notes: form.notes.trim() || null,
        closed_by: auth.currentUser?.email ?? null,
        closed_at: nowISO(),
      })
      await Promise.all([load(), loadHistory()])
    } catch (err) {
      alert('Error: ' + friendlyError(err))
    }
    setSaving(false)
  }

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-6">Corte de caja</h1>

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <input type="date" value={date} onChange={e => setDate(e.target.value)} max={isoDay()}
          className="border border-gray-300 rounded-lg px-3 py-2 bg-white" />
        {date !== isoDay() && <button onClick={() => setDate(isoDay())} className="text-mv-blue text-sm font-bold hover:underline">Hoy</button>}
        {saved && (
          <span className="text-xs font-bold text-green-600 bg-green-50 px-3 py-1.5 rounded-full">
            ✓ Corte guardado {fmtDateTime(saved.closed_at)}{saved.closed_by ? ` por ${saved.closed_by}` : ''}
          </span>
        )}
        <button onClick={() => window.print()} className="ml-auto text-sm font-bold text-gray-500 hover:text-mv-navy">🖨 Imprimir</button>
      </div>

      {loading ? <p className="text-gray-400">Cargando…</p> : (
        <div className="grid lg:grid-cols-2 gap-6 mb-10">
          {/* Resumen del día (imprimible) */}
          <div id="ticket-print" className="card p-6 font-mono text-sm">
            <div className="text-center mb-3">
              <div className="font-display font-extrabold text-lg text-mv-navy">{settings?.business_name || biz.fullName}</div>
              <div className="text-gray-500 text-xs">Corte de caja — {fmtDate(date + 'T00:00:00')}</div>
            </div>
            <div className="border-t border-dashed border-gray-300 my-3" />
            <Row l="Pedidos" r={orders.length} />
            <Row l="Ventas totales" r={money(totalVentas)} bold />
            {discounts > 0 && <Row l="Descuentos otorgados" r={`−${money(discounts)}`} />}
            <div className="border-t border-dashed border-gray-300 my-3" />
            {byMethod.map(m => <Row key={m.id} l={`${m.label} (${m.n})`} r={money(m.total)} />)}
            {multiChannel && (
              <>
                <Row l={`Plataformas (${platform.length})`} r={money(platformGross)} />
                <Row l="  neto tras comisión" r={money(platformNet)} muted />
              </>
            )}
            <div className="border-t border-dashed border-gray-300 my-3" />
            <Row l="Fondo inicial" r={money(Number(form.opening_cash) || 0)} />
            <Row l="+ Ventas en efectivo" r={money(cashSales)} />
            <Row l="− Salidas de efectivo" r={money(Number(form.cash_out) || 0)} />
            <Row l="= Efectivo esperado" r={money(expected)} bold />
            {form.counted_cash !== '' && (
              <>
                <Row l="Efectivo contado" r={money(Number(form.counted_cash))} />
                <div className={`flex justify-between font-bold ${Math.abs(diff) < 0.5 ? 'text-green-600' : 'text-mv-red'}`}>
                  <span>{Math.abs(diff) < 0.5 ? 'Cuadra ✓' : diff > 0 ? 'Sobrante' : 'Faltante'}</span>
                  <span>{money(Math.abs(diff))}</span>
                </div>
              </>
            )}
            {form.notes && <div className="mt-3 text-xs text-gray-500 italic">Nota: {form.notes}</div>}
          </div>

          {/* Captura */}
          {isAdmin ? (
            <form onSubmit={save} className="card p-6 space-y-4 h-fit no-print">
              <h2 className="font-bold text-mv-navy">Cerrar caja</h2>
              <Field label="Fondo inicial (efectivo con el que abriste)" value={form.opening_cash} onChange={v => set('opening_cash', v)} />
              <Field label="Salidas de efectivo (pagos, retiros)" value={form.cash_out} onChange={v => set('cash_out', v)} />
              <Field label="Efectivo contado al cerrar" value={form.counted_cash} onChange={v => set('counted_cash', v)} />
              <input value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Notas (opcional)"
                className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm" />
              <button disabled={saving} className="btn-primary w-full py-3 rounded-xl">
                {saving ? 'Guardando…' : saved ? 'Actualizar corte' : 'Guardar corte'}
              </button>
              <p className="text-xs text-gray-400">
                Las ventas se toman de los pedidos del día. Si registras un pedido después, vuelve a guardar el corte.
              </p>
            </form>
          ) : <div />}
        </div>
      )}

      <h2 className="font-bold text-mv-navy mb-3">Cortes anteriores</h2>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-xs text-gray-500 uppercase border-b">
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3 text-right">Pedidos</th>
              <th className="px-4 py-3 text-right">Ventas</th>
              <th className="px-4 py-3 text-right">Efectivo esperado</th>
              <th className="px-4 py-3 text-right">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {history.map(c => (
              <tr key={c.id} onClick={() => setDate(c.date)} className="border-b last:border-0 cursor-pointer hover:bg-gray-50">
                <td className="px-4 py-3 font-bold text-mv-navy">{fmtDate(c.date + 'T00:00:00')}</td>
                <td className="px-4 py-3 text-right">{c.orders}</td>
                <td className="px-4 py-3 text-right">{money(c.total_sales)}</td>
                <td className="px-4 py-3 text-right">{money(c.expected_cash)}</td>
                <td className={`px-4 py-3 text-right font-bold ${c.difference == null ? 'text-gray-400' : Math.abs(c.difference) < 0.5 ? 'text-green-600' : 'text-mv-red'}`}>
                  {c.difference == null ? '—' : (c.difference > 0 ? '+' : '') + money(c.difference)}
                </td>
              </tr>
            ))}
            {history.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">Aún no hay cortes guardados.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Row({ l, r, bold, muted }) {
  return (
    <div className={`flex justify-between ${bold ? 'font-bold' : ''} ${muted ? 'text-gray-400 text-xs' : ''}`}>
      <span className="whitespace-pre">{l}</span><span>{r}</span>
    </div>
  )
}

function Field({ label, value, onChange }) {
  return (
    <label className="block text-xs font-semibold text-gray-500">
      {label}
      <input type="number" step="0.01" min="0" value={value} onChange={e => onChange(e.target.value)} placeholder="$0.00"
        className="border border-gray-300 rounded-lg px-3 py-2 w-full mt-1 text-base" />
    </label>
  )
}
