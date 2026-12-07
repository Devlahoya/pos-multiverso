import { useEffect, useState } from 'react'
import { list, createService, update, orderBy, limit, friendlyError, nowISO } from '../lib/db'
import { money, fmtDate, fmtDateTime, isoDay } from '../lib/format'
import { PAYMENT_METHODS, paymentLabel } from '../lib/orders'
import { SERVICE_TYPES, STATUSES, ACTIVE, statusInfo, folioStr, balance, chargeService, whatsappLink } from '../lib/services'
import { useBusiness } from '../context/BusinessContext'
import { useSettings } from '../context/SettingsContext'
import Ticket from '../components/Ticket'

const emptyForm = {
  customer_name: '', customer_phone: '', type: SERVICE_TYPES[0], device: '', description: '',
  price: '', cost: '', deposit: '', deposit_method: 'efectivo', due_date: '', notes: '',
}

const FILTERS = [
  ['activos', 'Activos'], ['listo', 'Listos'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados'], ['todos', 'Todos'],
]

export default function Servicios({ isAdmin }) {
  const { bizId } = useBusiness()
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('activos')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null) // servicio en edición
  const [saving, setSaving] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [charging, setCharging] = useState(null) // { service, kind }
  const [ticketOrder, setTicketOrder] = useState(null)

  useEffect(() => { load() }, [])

  async function load() {
    setItems(await list(bizId, 'services', orderBy('created_at', 'desc'), limit(300)).catch(() => []))
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  function startNew() {
    setEditing(null); setForm(emptyForm); setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function startEdit(s) {
    setEditing(s)
    setForm({
      customer_name: s.customer_name ?? '', customer_phone: s.customer_phone ?? '', type: s.type ?? SERVICE_TYPES[0],
      device: s.device ?? '', description: s.description ?? '', price: s.price ?? '', cost: s.cost ?? '',
      deposit: '', deposit_method: 'efectivo', due_date: s.due_date ?? '', notes: s.notes ?? '',
    })
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    const data = {
      customer_name: form.customer_name.trim(),
      customer_phone: form.customer_phone.trim() || null,
      type: form.type,
      device: form.device.trim() || null,
      description: form.description.trim() || null,
      price: Number(form.price) || 0,
      cost: Number(form.cost) || 0,
      due_date: form.due_date || null,
      notes: form.notes.trim() || null,
    }
    try {
      if (editing) {
        await update(bizId, 'services', editing.id, { ...data, updated_at: nowISO() })
      } else {
        let s = await createService(bizId, { ...data, status: 'recibido', paid: 0, payments: [] })
        const dep = Number(form.deposit) || 0
        if (dep > 0) s = (await chargeService(bizId, s, { amount: dep, method: form.deposit_method, kind: 'anticipo' })).service
        setReceipt(s)
      }
      setForm(emptyForm); setEditing(null); setShowForm(false)
      load()
    } catch (err) {
      alert('Error: ' + friendlyError(err))
    }
    setSaving(false)
  }

  async function setStatus(s, status) {
    if (status === 'cancelado' && !confirm(`¿Cancelar la orden #${folioStr(s.folio)}?` +
      (Number(s.paid) > 0 ? `\nTiene ${money(s.paid)} cobrados; si devuelves el anticipo, elimina ese pedido en Pedidos.` : ''))) return
    try {
      await update(bizId, 'services', s.id, { status, status_at: nowISO() })
      load()
    } catch (err) { alert('Error: ' + friendlyError(err)) }
  }

  const q = search.trim().toLowerCase()
  const shown = items.filter(s => {
    if (filter === 'activos' && !ACTIVE.includes(s.status)) return false
    if (!['activos', 'todos'].includes(filter) && s.status !== filter) return false
    if (!q) return true
    return [s.customer_name, s.customer_phone, s.device, s.description, folioStr(s.folio)]
      .some(v => String(v ?? '').toLowerCase().includes(q))
  })
  const counts = Object.fromEntries(STATUSES.map(st => [st.id, items.filter(s => s.status === st.id).length]))
  const today = isoDay()

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight">Órdenes de servicio</h1>
        {isAdmin && !showForm && (
          <button onClick={startNew} className="btn-primary px-5 py-2.5 rounded-xl text-sm">+ Nueva orden</button>
        )}
      </div>

      {isAdmin && showForm && (
        <form onSubmit={save} className="card p-5 mb-8">
          <h2 className="font-bold text-mv-navy mb-4">{editing ? `Editar orden #${folioStr(editing.folio)}` : 'Nueva orden de servicio'}</h2>
          <div className="grid sm:grid-cols-3 gap-3 mb-3">
            <input value={form.customer_name} onChange={e => set('customer_name', e.target.value)} required placeholder="Nombre del cliente"
              className="border border-gray-300 rounded-lg px-3 py-2" />
            <input value={form.customer_phone} onChange={e => set('customer_phone', e.target.value)} placeholder="Teléfono / WhatsApp" inputMode="tel"
              className="border border-gray-300 rounded-lg px-3 py-2" />
            <select value={form.type} onChange={e => set('type', e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 bg-white">
              {SERVICE_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <input value={form.device} onChange={e => set('device', e.target.value)}
            placeholder="Equipo o pieza (ej. Laptop HP 15 gris, Figura 3D 15 cm PLA rojo)"
            className="border border-gray-300 rounded-lg px-3 py-2 w-full mb-3" />
          <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
            placeholder="Falla reportada o trabajo a realizar (incluye accesorios que deja: cargador, funda…)"
            className="border border-gray-300 rounded-lg px-3 py-2 w-full mb-3" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
            <Money label="Presupuesto (precio al cliente)" value={form.price} onChange={v => set('price', v)} />
            <Money label="Costo (refacciones, material)" value={form.cost} onChange={v => set('cost', v)} />
            <label className="text-xs font-semibold text-gray-500">
              Fecha promesa
              <input type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)} min={editing ? undefined : today}
                className="border border-gray-300 rounded-lg px-3 py-2 w-full mt-1 text-base" />
            </label>
            {!editing && (
              <div className="text-xs font-semibold text-gray-500">
                Anticipo (opcional)
                <div className="flex gap-1 mt-1">
                  <input type="number" step="0.01" min="0" value={form.deposit} onChange={e => set('deposit', e.target.value)} placeholder="$"
                    className="border border-gray-300 rounded-lg px-3 py-2 w-full text-base" />
                  <select value={form.deposit_method} onChange={e => set('deposit_method', e.target.value)}
                    className="border border-gray-300 rounded-lg px-1 py-2 bg-white text-xs">
                    {PAYMENT_METHODS.map(([v, , s]) => <option key={v} value={v}>{s}</option>)}
                  </select>
                </div>
              </div>
            )}
          </div>
          <input value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Notas internas (opcional)"
            className="border border-gray-300 rounded-lg px-3 py-2 w-full mb-4 text-sm" />
          {Number(form.price) > 0 && (
            <p className="text-xs text-gray-500 mb-3">
              Utilidad estimada: <b className={Number(form.price) - Number(form.cost || 0) >= 0 ? 'text-green-600' : 'text-mv-red'}>
                {money(Number(form.price) - Number(form.cost || 0))}
              </b>
              {!editing && Number(form.deposit) > 0 && <> · El anticipo se registra como venta de hoy.</>}
            </p>
          )}
          <div className="flex gap-3">
            <button disabled={saving} className="btn-primary px-6 py-2.5 rounded-xl">
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear orden'}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setEditing(null) }} className="text-gray-500 text-sm font-semibold">Cancelar</button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {FILTERS.map(([id, label]) => {
          const n = id === 'activos' ? ACTIVE.reduce((s, k) => s + counts[k], 0) : id === 'todos' ? items.length : counts[id]
          return (
            <button key={id} onClick={() => setFilter(id)}
              className={`px-3.5 py-1.5 rounded-full text-sm font-bold border-2 transition ${
                filter === id ? 'bg-mv-navy text-white border-mv-navy' : 'bg-white text-gray-500 border-gray-200'}`}>
              {label} <span className="opacity-60">{n}</span>
            </button>
          )
        })}
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 Cliente, teléfono, equipo o folio…"
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm flex-1 min-w-[200px] bg-white ml-auto" />
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {shown.map(s => {
          const st = statusInfo(s.status)
          const owed = balance(s)
          const overdue = s.due_date && s.due_date < today && ACTIVE.includes(s.status)
          const wa = whatsappLink(s.customer_phone, s.status === 'listo'
            ? `Hola ${s.customer_name}, tu ${s.device || 'equipo'} (orden #${folioStr(s.folio)}) ya está listo para recoger.${owed > 0 ? ` Saldo pendiente: ${money(owed)}.` : ''} ¡Gracias!`
            : `Hola ${s.customer_name}, te escribimos sobre tu orden #${folioStr(s.folio)} (${s.device || s.type}).`)
          return (
            <div key={s.id} className="card p-4 flex flex-col">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <div className="text-xs font-mono text-gray-400">#{folioStr(s.folio)} · {s.type}</div>
                  <div className="font-bold text-mv-navy leading-tight">{s.customer_name}</div>
                  {s.customer_phone && <div className="text-xs text-gray-500">{s.customer_phone}</div>}
                </div>
                <span className="text-[11px] font-bold px-2 py-1 rounded-full text-white shrink-0" style={{ backgroundColor: st.color }}>{st.label}</span>
              </div>
              {s.device && <div className="text-sm font-semibold text-gray-700">{s.device}</div>}
              {s.description && <div className="text-xs text-gray-500 mb-2 line-clamp-3">{s.description}</div>}
              <div className="text-xs text-gray-500 space-y-0.5 mb-3">
                <div>Recibido: {fmtDateTime(s.created_at)}</div>
                {s.due_date && (
                  <div className={overdue ? 'text-mv-red font-bold' : ''}>
                    Promesa: {fmtDate(s.due_date + 'T00:00:00')}{overdue ? ' (atrasado)' : ''}
                  </div>
                )}
                {s.delivered_at && <div>Entregado: {fmtDateTime(s.delivered_at)}</div>}
              </div>
              <div className="flex justify-between text-sm mb-3 bg-gray-50 rounded-lg px-3 py-2">
                <span>Total <b>{money(s.price)}</b></span>
                <span className="text-gray-500">Pagado {money(s.paid)}</span>
                <span className={owed > 0 ? 'text-mv-red font-bold' : 'text-green-600 font-bold'}>{owed > 0 ? `Debe ${money(owed)}` : 'Pagado ✓'}</span>
              </div>

              <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-bold">
                {isAdmin && s.status === 'recibido' && <Act onClick={() => setStatus(s, 'en_proceso')}>▶ Iniciar</Act>}
                {isAdmin && s.status === 'en_proceso' && <Act onClick={() => setStatus(s, 'listo')}>✓ Marcar listo</Act>}
                {isAdmin && ACTIVE.includes(s.status) && (
                  <Act onClick={() => setCharging({ service: s, kind: 'final' })} strong>💵 Cobrar y entregar</Act>
                )}
                {isAdmin && ACTIVE.includes(s.status) && owed > 0 && (
                  <Act onClick={() => setCharging({ service: s, kind: 'anticipo' })}>+ Abono</Act>
                )}
                {wa && <a href={wa} target="_blank" rel="noreferrer" className="text-green-600 hover:underline">WhatsApp</a>}
                <Act onClick={() => setReceipt(s)}>🖨 Comprobante</Act>
                {isAdmin && s.status !== 'entregado' && <Act onClick={() => startEdit(s)}>Editar</Act>}
                {isAdmin && ACTIVE.includes(s.status) && <Act onClick={() => setStatus(s, 'cancelado')} danger>Cancelar</Act>}
                {isAdmin && s.status === 'cancelado' && <Act onClick={() => setStatus(s, 'recibido')}>Reabrir</Act>}
              </div>
            </div>
          )
        })}
      </div>
      {shown.length === 0 && <p className="text-gray-400 text-sm">No hay órdenes en esta vista.</p>}

      {charging && (
        <ChargeModal
          {...charging}
          onClose={() => setCharging(null)}
          onDone={(order) => { setCharging(null); load(); if (order) setTicketOrder(order) }}
        />
      )}
      {receipt && <ServiceReceipt service={receipt} onClose={() => setReceipt(null)} />}
      {ticketOrder && <Ticket order={ticketOrder} onClose={() => setTicketOrder(null)} />}
    </div>
  )
}

function Act({ children, onClick, danger, strong }) {
  return (
    <button onClick={onClick}
      className={`hover:underline ${danger ? 'text-mv-red' : strong ? 'text-green-600' : 'text-mv-blue'}`}>{children}</button>
  )
}

function Money({ label, value, onChange }) {
  return (
    <label className="text-xs font-semibold text-gray-500">
      {label}
      <input type="number" step="0.01" min="0" value={value} onChange={e => onChange(e.target.value)} placeholder="$"
        className="border border-gray-300 rounded-lg px-3 py-2 w-full mt-1 text-base" />
    </label>
  )
}

function ChargeModal({ service, kind, onClose, onDone }) {
  const { bizId } = useBusiness()
  const owed = balance(service)
  const [amount, setAmount] = useState(kind === 'final' ? String(owed) : '')
  const [method, setMethod] = useState('efectivo')
  const [saving, setSaving] = useState(false)

  async function go(e) {
    e.preventDefault()
    const n = Number(amount) || 0
    if (kind === 'anticipo' && n <= 0) return
    setSaving(true)
    try {
      const { order } = await chargeService(bizId, service, { amount: n, method, kind })
      onDone(order)
    } catch (err) {
      alert('Error: ' + friendlyError(err))
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <form onSubmit={go} className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
        <h2 className="font-bold text-mv-navy text-lg">
          {kind === 'final' ? 'Cobrar y entregar' : 'Registrar abono'} — #{folioStr(service.folio)}
        </h2>
        <div className="text-sm text-gray-600">
          {service.customer_name} · {service.device || service.type}<br />
          Total {money(service.price)} · Pagado {money(service.paid)} · <b className="text-mv-red">Saldo {money(owed)}</b>
        </div>
        <label className="block text-xs font-semibold text-gray-500">
          Monto a cobrar
          <input type="number" step="0.01" min="0" value={amount} onChange={e => setAmount(e.target.value)} autoFocus
            className="border border-gray-300 rounded-lg px-3 py-2 w-full mt-1 text-lg font-bold" />
        </label>
        <div className="flex gap-2">
          {PAYMENT_METHODS.map(([v, , s]) => (
            <button key={v} type="button" onClick={() => setMethod(v)}
              className={`flex-1 text-xs font-bold py-2 rounded-lg border-2 ${method === v ? 'bg-mv-navy text-white border-mv-navy' : 'bg-white text-gray-500 border-gray-200'}`}>
              {s}
            </button>
          ))}
        </div>
        {kind === 'final' && Number(amount) !== owed && (
          <p className="text-xs text-orange-500">El monto es distinto al saldo; la orden se marcará como entregada de todos modos.</p>
        )}
        <div className="flex gap-2">
          <button disabled={saving} className="btn-primary flex-1 py-3 rounded-xl">{saving ? 'Guardando…' : 'Confirmar'}</button>
          <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl font-bold text-gray-500 hover:bg-gray-100">Cancelar</button>
        </div>
      </form>
    </div>
  )
}

function ServiceReceipt({ service: s, onClose }) {
  const { settings } = useSettings()
  const { biz } = useBusiness()
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div id="ticket-print" className="bg-white rounded-2xl shadow-2xl w-full max-w-sm max-h-[90vh] overflow-y-auto">
        <div className="p-6 font-mono text-sm">
          <div className="text-center mb-3">
            <div className="font-display font-extrabold text-lg text-mv-navy">{settings?.business_name || biz.fullName}</div>
            {settings?.business_address && <div className="text-gray-500 text-xs">{settings.business_address}</div>}
            {settings?.business_phone && <div className="text-gray-500 text-xs">{settings.business_phone}</div>}
            <div className="font-bold mt-2">ORDEN DE SERVICIO #{folioStr(s.folio)}</div>
          </div>
          <div className="border-t border-dashed border-gray-300 my-3" />
          <div className="flex justify-between"><span>Fecha</span><span>{fmtDateTime(s.created_at)}</span></div>
          <div className="flex justify-between"><span>Cliente</span><span className="text-right">{s.customer_name}</span></div>
          {s.customer_phone && <div className="flex justify-between"><span>Tel.</span><span>{s.customer_phone}</span></div>}
          <div className="flex justify-between"><span>Servicio</span><span>{s.type}</span></div>
          {s.device && <div className="mt-2"><b>Equipo:</b> {s.device}</div>}
          {s.description && <div className="mt-1 text-xs"><b>Detalle:</b> {s.description}</div>}
          <div className="border-t border-dashed border-gray-300 my-3" />
          <div className="flex justify-between font-bold"><span>Presupuesto</span><span>{money(s.price)}</span></div>
          {(s.payments ?? []).map((p, i) => (
            <div key={i} className="flex justify-between text-xs">
              <span>{p.kind === 'final' ? 'Pago' : 'Anticipo'} {fmtDate(p.at)} ({paymentLabel(p.method)})</span><span>−{money(p.amount)}</span>
            </div>
          ))}
          <div className="flex justify-between font-bold"><span>Saldo</span><span>{money(balance(s))}</span></div>
          {s.due_date && <div className="flex justify-between mt-2"><span>Fecha promesa</span><span>{fmtDate(s.due_date + 'T00:00:00')}</span></div>}
          <div className="text-center text-gray-400 text-[11px] mt-5 leading-snug">
            Presente este comprobante para recoger su equipo.<br />
            Equipos no recogidos después de 30 días podrán generar cargo por almacenaje.
          </div>
        </div>
        <div className="no-print flex gap-2 p-4 border-t border-gray-100">
          <button onClick={() => window.print()} className="btn-primary flex-1 py-2.5 rounded-xl text-sm">🖨 Imprimir</button>
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-gray-500 hover:bg-gray-100">Cerrar</button>
        </div>
      </div>
    </div>
  )
}
