import { auth } from '../firebase'
import { createOrder, update, nowISO } from './db'

export const SERVICE_TYPES = ['Reparación', 'Mantenimiento', 'Impresión 3D', 'Diseño 3D', 'Instalación / software', 'Otro']

export const STATUSES = [
  { id: 'recibido', label: 'Recibido', color: '#6b7280' },
  { id: 'en_proceso', label: 'En proceso', color: '#f59e0b' },
  { id: 'listo', label: 'Listo para entregar', color: '#10b981' },
  { id: 'entregado', label: 'Entregado', color: '#3b82f6' },
  { id: 'cancelado', label: 'Cancelado', color: '#ef4444' },
]
export const statusInfo = (id) => STATUSES.find(s => s.id === id) ?? STATUSES[0]
export const ACTIVE = ['recibido', 'en_proceso', 'listo']

export const folioStr = (n) => String(n ?? 0).padStart(4, '0')
export const balance = (s) => Math.max(0, (Number(s.price) || 0) - (Number(s.paid) || 0))

// Registra un cobro de la orden de servicio como pedido del POS (así entra en
// ventas, corte de caja y reportes) y lo anota en el historial de pagos.
// El costo del servicio se carga completo en el pago final (al entregar).
export async function chargeService(biz, service, { amount, method, kind }) {
  const final = kind === 'final'
  const label = `${final ? 'Servicio' : 'Anticipo servicio'} #${folioStr(service.folio)} — ${service.device || service.type}`
  const cost = final ? Number(service.cost) || 0 : 0
  if (final && !amount && !cost) {
    // Ya estaba pagado y no tiene costo: solo se marca como entregado.
    const patch = { status: 'entregado', delivered_at: nowISO() }
    await update(biz, 'services', service.id, patch)
    return { order: null, service: { ...service, ...patch } }
  }
  const order = await createOrder(biz, {
    channel: 'sitio', subtotal: amount, discount: 0, total: amount, cost_total: cost, commission_rate: 0,
    payment_method: method,
    notes: `Cliente: ${service.customer_name}`,
    created_at: nowISO(),
    created_by: auth.currentUser?.uid ?? null,
    service_id: service.id,
    order_items: [{ id: '1', article_id: null, article_name: label, qty: 1, unit_price: amount, unit_cost: cost }],
  })
  const payments = [...(service.payments ?? []), { order_id: order.id, folio: order.folio, amount, method, kind, at: nowISO() }]
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0)
  const patch = { payments, paid }
  if (final) Object.assign(patch, { status: 'entregado', delivered_at: nowISO() })
  await update(biz, 'services', service.id, patch)
  return { order, service: { ...service, ...patch } }
}

// Enlace de WhatsApp para avisar al cliente (números de 10 dígitos se asumen de México).
export function whatsappLink(phone, text) {
  let digits = String(phone ?? '').replace(/\D/g, '')
  if (!digits) return null
  if (digits.length === 10) digits = '52' + digits
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}
