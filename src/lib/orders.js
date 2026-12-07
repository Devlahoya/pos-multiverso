export const PAYMENT_METHODS = [
  // [valor, etiqueta, etiqueta corta]
  ['efectivo', 'Efectivo', 'Efectivo'],
  ['tarjeta', 'Tarjeta', 'Tarjeta'],
  ['transferencia', 'Transferencia', 'Transf.'],
]
export const paymentLabel = (v) => PAYMENT_METHODS.find(p => p[0] === v)?.[1] ?? v

// Descuento en pesos a partir de { mode: '$' | '%', value }, nunca mayor al subtotal.
export function calcDiscount(subtotal, { mode, value }) {
  const v = Number(value) || 0
  if (v <= 0) return 0
  const amount = mode === '%' ? subtotal * Math.min(v, 100) / 100 : v
  return Math.round(Math.min(amount, subtotal) * 100) / 100
}

// Subtotal de un pedido guardado (los pedidos antiguos no tienen subtotal/discount).
export const orderSubtotal = (o) => Number(o.subtotal ?? (Number(o.total) + Number(o.discount || 0)))
