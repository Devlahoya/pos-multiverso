import { useEffect, useMemo, useState } from 'react'
import { auth } from '../firebase'
import { list, listOrders, createOrder, deleteOrder, orderBy, friendlyError } from '../lib/db'
import { money, fmtDateTime, isoDay, dayStartISO, dayEndISO, combineDateWithNow, fmtDate } from '../lib/format'
import { channelsFor, channelLabel, channelColor, channelCommission } from '../lib/channels'
import { calcDiscount, PAYMENT_METHODS } from '../lib/orders'
import { useSettings } from '../context/SettingsContext'
import { useBusiness } from '../context/BusinessContext'
import Ticket from '../components/Ticket'
import EditOrderModal from '../components/EditOrderModal'
import ChannelTabs from '../components/ChannelTabs'
import ChannelBadge from '../components/ChannelBadge'
import ArticleImage from '../components/ArticleImage'
import StockBadge from '../components/StockBadge'

export default function Pedidos({ isAdmin }) {
  const { settings } = useSettings()
  const { bizId } = useBusiness()
  const CHANNELS = channelsFor(bizId)
  const [channel, setChannel] = useState('sitio')
  const [articles, setArticles] = useState([])
  const [cart, setCart] = useState([]) // {article, qty}
  const [orders, setOrders] = useState([])
  const [notes, setNotes] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('efectivo')
  const [orderDate, setOrderDate] = useState(isoDay())
  const [viewDate, setViewDate] = useState(isoDay())
  const [saving, setSaving] = useState(false)
  const [ticketOrder, setTicketOrder] = useState(null)
  const [editingOrder, setEditingOrder] = useState(null)
  const [custom, setCustom] = useState(null) // concepto libre: { name, price, cost }
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState(null)
  const [discount, setDiscount] = useState({ mode: '$', value: '' })
  const [received, setReceived] = useState('')

  useEffect(() => { loadArticles() }, [])
  useEffect(() => { loadOrders() }, [viewDate])

  async function loadArticles() {
    const all = await list(bizId, 'articles', orderBy('name')).catch(() => [])
    setArticles(all.filter(a => a.active !== false))
  }

  async function loadOrders() {
    setOrders(await listOrders(bizId, dayStartISO(viewDate), dayEndISO(viewDate)).catch(() => []))
  }

  const priceField = (CHANNELS.find(c => c.id === channel) ?? CHANNELS[0]).priceField
  const forChannel = articles.filter(a => a[priceField] != null && a[priceField] !== '')
  const categories = useMemo(() => [...new Set(forChannel.map(a => a.category).filter(Boolean))].sort(), [forChannel])
  const q = search.trim().toLowerCase()
  const available = forChannel.filter(a =>
    (!category || a.category === category) &&
    (!q || a.name.toLowerCase().includes(q) || (a.category ?? '').toLowerCase().includes(q)))

  const add = (a) => {
    setCart(prev => {
      const found = prev.find(x => x.article.id === a.id)
      if (found) return prev.map(x => x.article.id === a.id ? { ...x, qty: x.qty + 1 } : x)
      return [...prev, { article: a, qty: 1 }]
    })
  }
  // Concepto libre: servicio, reparación, impresión 3D a medida… con precio y costo capturados a mano.
  function addCustom(e) {
    e.preventDefault()
    const price = Number(custom.price)
    if (!custom.name.trim() || !(price >= 0)) return
    add({ id: `custom-${Date.now()}`, custom: true, name: custom.name.trim(), cost: Number(custom.cost) || 0, [priceField]: price })
    setCustom(null)
  }

  const setQty = (id, qty) => {
    if (qty <= 0) setCart(prev => prev.filter(x => x.article.id !== id))
    else setCart(prev => prev.map(x => x.article.id === id ? { ...x, qty } : x))
  }

  function resetCart() {
    setCart([]); setNotes(''); setDiscount({ mode: '$', value: '' }); setReceived('')
  }

  const commission = channelCommission(channel, settings)
  const subtotal = cart.reduce((s, x) => s + Number(x.article[priceField]) * x.qty, 0)
  const discountAmount = calcDiscount(subtotal, discount)
  const total = subtotal - discountAmount
  const costTotal = cart.reduce((s, x) => s + Number(x.article.cost || 0) * x.qty, 0)
  const comisionMonto = total * commission
  const ingresoNeto = total - comisionMonto
  const utilidad = ingresoNeto - costTotal
  const cambio = Number(received) - total

  async function save() {
    if (cart.length === 0) return
    const short = cart.filter(x => x.article.track_stock && x.qty > Number(x.article.stock ?? 0))
    if (short.length && !confirm(
      'No hay suficiente inventario de:\n' + short.map(x => `• ${x.article.name} (quedan ${x.article.stock ?? 0})`).join('\n') +
      '\n\n¿Registrar de todos modos? El inventario quedará en negativo.')) return

    setSaving(true)
    try {
      const order = await createOrder(bizId, {
        channel, subtotal, discount: discountAmount, total, cost_total: costTotal, commission_rate: commission,
        payment_method: channel === 'sitio' ? paymentMethod : null,
        notes: notes || null,
        created_at: combineDateWithNow(orderDate),
        created_by: auth.currentUser?.uid ?? null,
        order_items: cart.map((x, i) => ({
          id: String(i + 1),
          article_id: x.article.custom ? null : x.article.id,
          article_name: x.article.name,
          qty: x.qty,
          unit_price: Number(x.article[priceField]),
          unit_cost: Number(x.article.cost || 0),
          ...(x.article.track_stock ? { tracked: true } : {}),
        })),
      })
      resetCart()
      setTicketOrder(order)
      if (orderDate !== viewDate) setViewDate(orderDate)
      else loadOrders()
      if (cart.some(x => x.article.track_stock)) loadArticles()
    } catch (e) {
      alert('Error al guardar pedido: ' + friendlyError(e))
    }
    setSaving(false)
  }

  async function removeOrder(o) {
    if (!confirm(`¿Eliminar el pedido #${String(o.folio).padStart(5, '0')}? Si tenía artículos con inventario, se regresan al stock.`)) return
    try { await deleteOrder(bizId, o) } catch (e) { alert('Error: ' + friendlyError(e)) }
    loadOrders()
    loadArticles()
  }

  const isToday = viewDate === isoDay()
  const dayTotal = orders.reduce((s, o) => s + Number(o.total), 0)
  const dayProfit = orders.reduce((s, o) => s + Number(o.total) * (1 - Number(o.commission_rate || 0)) - Number(o.cost_total), 0)

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-6">Pedidos</h1>

      {isAdmin ? (
        <>
          {/* Selector de canal */}
          <ChannelTabs value={channel} onChange={c => { setChannel(c); setCart([]) }} className="mb-6" />

          <div className="grid lg:grid-cols-3 gap-6 mb-10">
            {/* Artículos disponibles */}
            <div className="lg:col-span-2">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 Buscar artículo…"
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm flex-1 min-w-[180px] bg-white" />
                {custom === null && (
                  <button onClick={() => setCustom({ name: '', price: '', cost: '' })}
                    className="text-sm font-bold text-mv-blue hover:underline px-2">+ Concepto libre</button>
                )}
              </div>

              {categories.length > 1 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {[null, ...categories].map(c => (
                    <button key={c ?? 'all'} onClick={() => setCategory(c)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                        category === c ? 'bg-mv-navy text-white border-mv-navy' : 'bg-white text-gray-500 border-gray-200'
                      }`}>
                      {c ?? 'Todos'}
                    </button>
                  ))}
                </div>
              )}

              {custom && (
                <form onSubmit={addCustom} className="card p-4 mb-3 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                  <input autoFocus value={custom.name} onChange={e => setCustom(c => ({ ...c, name: e.target.value }))} required
                    placeholder="Concepto (ej. Reparación laptop)" className="border border-gray-300 rounded-lg px-3 py-2 col-span-2" />
                  <input type="number" step="0.01" min="0" value={custom.price} onChange={e => setCustom(c => ({ ...c, price: e.target.value }))} required
                    placeholder="Precio $" className="border border-gray-300 rounded-lg px-3 py-2" />
                  <input type="number" step="0.01" min="0" value={custom.cost} onChange={e => setCustom(c => ({ ...c, cost: e.target.value }))}
                    placeholder="Costo $ (opc.)" className="border border-gray-300 rounded-lg px-3 py-2" />
                  <div className="flex gap-2 col-span-2 sm:col-span-1">
                    <button className="btn-primary flex-1 py-2 rounded-lg text-sm">Agregar</button>
                    <button type="button" onClick={() => setCustom(null)} className="px-2 text-gray-400 font-bold">×</button>
                  </div>
                </form>
              )}

              {available.length === 0 ? (
                <div className="card p-8 text-center text-gray-400">
                  {forChannel.length === 0
                    ? <>No hay artículos con precio para <b>{channelLabel(channel, bizId)}</b>. Agrégalos en la sección Artículos.</>
                    : 'Ningún artículo coincide con la búsqueda.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {available.map(a => {
                    const inCart = cart.find(x => x.article.id === a.id)?.qty
                    return (
                      <button key={a.id} onClick={() => add(a)}
                        className="card overflow-hidden text-left hover:ring-2 hover:ring-mv-blue transition active:scale-95 relative">
                        <ArticleImage src={a.image_url} alt={a.name} className="w-full h-24" />
                        {inCart && (
                          <span className="absolute top-2 right-2 bg-mv-navy text-white text-xs font-black w-6 h-6 rounded-full flex items-center justify-center shadow">
                            {inCart}
                          </span>
                        )}
                        <div className="p-3">
                          <div className="font-bold text-mv-navy text-sm leading-tight">{a.name}</div>
                          {a.category && <div className="text-[11px] text-gray-400">{a.category}</div>}
                          <div className="flex items-center justify-between gap-1 mt-1">
                            <span className="text-mv-blue font-black">{money(a[priceField])}</span>
                            <StockBadge article={a} />
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Carrito */}
            <div className="card p-5 h-fit lg:sticky lg:top-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-mv-navy">
                  Pedido — <span style={{ color: channelColor(channel, bizId) }}>{channelLabel(channel, bizId)}</span>
                </h2>
                {cart.length > 0 && <button onClick={resetCart} className="text-xs font-bold text-gray-400 hover:text-mv-red">Vaciar</button>}
              </div>
              {cart.length === 0 ? (
                <p className="text-gray-400 text-sm mb-3">Toca artículos para agregarlos.</p>
              ) : (
                <div className="space-y-2 mb-3">
                  {cart.map(x => (
                    <div key={x.article.id} className="flex items-center gap-2 text-sm">
                      <ArticleImage src={x.article.image_url} alt="" className="w-8 h-8 rounded-lg shrink-0" />
                      <div className="flex-1 font-semibold text-gray-700 leading-tight">{x.article.name}</div>
                      <button onClick={() => setQty(x.article.id, x.qty - 1)} className="w-7 h-7 rounded bg-gray-100 font-bold">−</button>
                      <span className="w-6 text-center font-bold">{x.qty}</span>
                      <button onClick={() => setQty(x.article.id, x.qty + 1)} className="w-7 h-7 rounded bg-gray-100 font-bold">+</button>
                      <div className="w-20 text-right font-bold">{money(Number(x.article[priceField]) * x.qty)}</div>
                    </div>
                  ))}
                </div>
              )}
              <label className="block text-xs font-semibold text-gray-500 mb-3">
                Fecha del pedido
                <input type="date" value={orderDate} onChange={e => setOrderDate(e.target.value)} max={isoDay()}
                  className="border border-gray-300 rounded-lg px-3 py-2 w-full mt-1 text-base" />
                {orderDate !== isoDay() && (
                  <span className="block mt-1 text-mv-red font-semibold normal-case">
                    Se registrará con fecha {fmtDate(orderDate + 'T00:00:00')}, no hoy.
                  </span>
                )}
              </label>
              {channel === 'sitio' && (
                <div className="flex gap-2 mb-3">
                  {PAYMENT_METHODS.map(([v, , short]) => (
                    <button key={v} type="button" onClick={() => setPaymentMethod(v)}
                      className={`flex-1 text-xs font-bold py-2 rounded-lg border-2 transition ${
                        paymentMethod === v ? 'bg-mv-navy text-white border-mv-navy' : 'bg-white text-gray-500 border-gray-200'
                      }`}>
                      {short}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex gap-2 mb-3">
                <div className="flex rounded-lg border border-gray-300 overflow-hidden shrink-0">
                  {['$', '%'].map(m => (
                    <button key={m} type="button" onClick={() => setDiscount(d => ({ ...d, mode: m }))}
                      className={`px-2.5 text-sm font-bold ${discount.mode === m ? 'bg-mv-navy text-white' : 'bg-white text-gray-500'}`}>{m}</button>
                  ))}
                </div>
                <input type="number" step="0.01" min="0" value={discount.value} onChange={e => setDiscount(d => ({ ...d, value: e.target.value }))}
                  placeholder="Descuento (opcional)" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              </div>

              <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Nota (opcional)"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm mb-3" />

              {discountAmount > 0 && (
                <>
                  <div className="flex justify-between text-sm text-gray-500 border-t pt-3">
                    <span>Subtotal</span><span>{money(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-mv-red">
                    <span>Descuento</span><span>−{money(discountAmount)}</span>
                  </div>
                </>
              )}
              <div className={`flex justify-between font-black text-lg text-mv-navy ${discountAmount > 0 ? '' : 'border-t pt-3'}`}>
                <span>Total pedido</span><span>{money(total)}</span>
              </div>
              {commission > 0 && (
                <div className="flex justify-between text-xs text-mv-red">
                  <span>Comisión {channelLabel(channel, bizId)} ({Math.round(commission * 100)}%)</span><span>−{money(comisionMonto)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-gray-700">
                <span>Ingreso neto</span><span>{money(ingresoNeto)}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-400 mb-1">
                <span>Costo</span><span>{money(costTotal)}</span>
              </div>
              <div className={`flex justify-between text-sm font-black mb-3 ${utilidad >= 0 ? 'text-green-600' : 'text-mv-red'}`}>
                <span>Utilidad real</span><span>{money(utilidad)}</span>
              </div>

              {channel === 'sitio' && paymentMethod === 'efectivo' && total > 0 && (
                <div className="flex items-center gap-2 mb-3 bg-gray-50 rounded-lg p-2">
                  <input type="number" step="0.01" min="0" value={received} onChange={e => setReceived(e.target.value)}
                    placeholder="Paga con $" className="w-28 border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
                  {received !== '' && (
                    <span className={`text-sm font-black ${cambio >= 0 ? 'text-green-600' : 'text-mv-red'}`}>
                      {cambio >= 0 ? `Cambio: ${money(cambio)}` : `Faltan ${money(-cambio)}`}
                    </span>
                  )}
                </div>
              )}

              <button onClick={save} disabled={saving || cart.length === 0}
                className="btn-primary w-full py-3.5 rounded-xl">
                {saving ? 'Guardando…' : 'Registrar pedido'}
              </button>
            </div>
          </div>
        </>
      ) : (
        <p className="text-sm text-gray-400 mb-6">Modo solo lectura — puedes ver los pedidos pero no capturar nuevos.</p>
      )}

      {/* Lista de pedidos por día */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
        <h2 className="font-bold text-mv-navy">
          Pedidos del {fmtDate(viewDate + 'T00:00:00')} ({orders.length})
          {orders.length > 0 && (
            <span className="ml-2 text-sm font-semibold text-gray-500">
              · {money(dayTotal)} vendido · <span className="text-green-600">+{money(dayProfit)}</span>
            </span>
          )}
        </h2>
        <div className="flex items-center gap-2">
          <input type="date" value={viewDate} onChange={e => setViewDate(e.target.value)} max={isoDay()}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
          {!isToday && (
            <button onClick={() => setViewDate(isoDay())} className="text-mv-blue text-xs font-bold hover:underline">Hoy</button>
          )}
        </div>
      </div>
      <div className="space-y-2">
        {orders.map(o => (
          <div key={o.id} className="card w-full px-4 py-3 flex items-center gap-3 flex-wrap">
            <button onClick={() => setTicketOrder(o)} className="flex items-center gap-3 flex-wrap flex-1 text-left min-w-0">
              <span className="text-xs font-mono text-gray-400 w-14 shrink-0">#{String(o.folio).padStart(5, '0')}</span>
              <ChannelBadge id={o.channel} />
              <span className="text-xs text-gray-400 shrink-0">{fmtDateTime(o.created_at)}</span>
              <span className="flex-1 text-sm text-gray-600 truncate min-w-[80px]">
                {(o.order_items ?? []).map(i => `${i.qty}× ${i.article_name}`).join(', ')}
              </span>
              {Number(o.discount) > 0 && <span className="text-[11px] font-bold text-mv-red shrink-0">−{money(o.discount)}</span>}
              <span className="font-black text-mv-navy shrink-0">{money(o.total)}</span>
              <span className="text-xs text-green-600 font-semibold shrink-0">
                +{money(o.total * (1 - Number(o.commission_rate || 0)) - o.cost_total)}
              </span>
            </button>
            {isAdmin && (
              <div className="flex items-center gap-3 shrink-0">
                <button onClick={() => setEditingOrder(o)} className="text-mv-blue text-xs font-bold hover:underline">Editar</button>
                <button onClick={() => removeOrder(o)} className="text-mv-red text-xs font-bold hover:underline">Eliminar</button>
              </div>
            )}
          </div>
        ))}
        {orders.length === 0 && <p className="text-gray-400 text-sm">Sin pedidos en esta fecha.</p>}
      </div>

      {ticketOrder && <Ticket order={ticketOrder} onClose={() => setTicketOrder(null)} />}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          articles={articles}
          onClose={() => setEditingOrder(null)}
          onSaved={() => { setEditingOrder(null); loadOrders(); loadArticles() }}
        />
      )}
    </div>
  )
}
