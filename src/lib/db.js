// Capa de datos sobre Firestore.
//
// Estructura:
//   users/{uid}                      perfil + rol (admin | viewer | pending)
//   meta/bootstrap                   existe en cuanto hay un primer administrador
//   businesses/{biz}                 configuración del negocio + contadores de folio
//   businesses/{biz}/articles/{id}   (stock opcional: track_stock, stock, min_stock)
//   businesses/{biz}/orders/{id}     incluye order_items embebidos
//   businesses/{biz}/supplies/{id}
//   businesses/{biz}/expenses/{id}
//   businesses/{biz}/categories/{id}
//   businesses/{biz}/services/{id}   órdenes de servicio (reparaciones, impresiones 3D)
//   businesses/{biz}/cortes/{YYYY-MM-DD}  corte de caja del día
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, writeBatch,
  query, where, orderBy, limit, runTransaction, getAggregateFromServer, sum, count, increment,
} from 'firebase/firestore'
import { db } from '../firebase'

export const bizDoc = (biz) => doc(db, 'businesses', biz)
export const bizCol = (biz, name) => collection(db, 'businesses', biz, name)
export const bizItem = (biz, name, id) => doc(db, 'businesses', biz, name, id)

const withId = (snap) => ({ id: snap.id, ...snap.data() })
export const nowISO = () => new Date().toISOString()

// Mensaje entendible para los errores más comunes de Firebase
export function friendlyError(e) {
  const code = e?.code ?? ''
  if (code === 'unavailable' || /offline/i.test(e?.message ?? '')) return 'Sin conexión a internet. Intenta de nuevo cuando vuelva la señal.'
  if (code === 'permission-denied') return 'No tienes permiso para hacer esto (se necesita rol de administrador).'
  if (code === 'resource-exhausted') return 'Se alcanzó el límite gratuito diario de Firebase. Se restablece mañana.'
  return e?.message ?? String(e)
}

// ---------- genéricos ----------

export async function list(biz, name, ...constraints) {
  const snap = await getDocs(query(bizCol(biz, name), ...constraints))
  return snap.docs.map(withId)
}

export async function getOne(biz, name, id) {
  const snap = await getDoc(bizItem(biz, name, id))
  return snap.exists() ? withId(snap) : null
}

export const create = (biz, name, data) => addDoc(bizCol(biz, name), { ...data, created_at: nowISO() })
export const update = (biz, name, id, data) => updateDoc(bizItem(biz, name, id), data)
export const put = (biz, name, id, data) => setDoc(bizItem(biz, name, id), data, { merge: true })
export const remove = (biz, name, id) => deleteDoc(bizItem(biz, name, id))

// Rango de fechas sobre un campo string (ISO para created_at, YYYY-MM-DD para date)
export const between = (field, from, to) => [where(field, '>=', from), where(field, '<=', to)]

export { orderBy, limit, where }

// ---------- configuración ----------

export async function getSettings(biz) {
  const snap = await getDoc(bizDoc(biz))
  return snap.exists() ? snap.data() : {}
}
export const saveSettings = (biz, data) => setDoc(bizDoc(biz), { ...data, updated_at: nowISO() }, { merge: true })

// ---------- pedidos ----------

// Campos calculados que se guardan con cada pedido para poder sumar en el
// servidor (agregaciones) sin descargar todos los pedidos: cuesta ~1 lectura
// en vez de cientos.
export function orderDerived(o) {
  const total = Number(o.total) || 0
  const rate = Number(o.commission_rate) || 0
  return {
    commission_amount: total * rate,
    ch_sitio: o.channel === 'sitio' ? total : 0,
    ch_uber: o.channel === 'uber' ? total : 0,
    ch_didi: o.channel === 'didi' ? total : 0,
    ch_rappi: o.channel === 'rappi' ? total : 0,
  }
}

// Unidades de inventario que mueve un pedido: { articleId: qty }
function stockMap(items = []) {
  const m = {}
  for (const it of items) {
    if (it.tracked && it.article_id) m[it.article_id] = (m[it.article_id] ?? 0) + (Number(it.qty) || 0)
  }
  return m
}

// Lee y avanza un contador del negocio (folio de pedidos, de servicios…) dentro de una transacción.
async function takeFolio(tx, biz, field) {
  const b = await tx.get(bizDoc(biz))
  const folio = Number(b.data()?.[field]) || 1
  tx.set(bizDoc(biz), { [field]: folio + 1 }, { merge: true })
  return folio
}

// Crea el pedido con folio consecutivo por negocio y descuenta inventario.
export async function createOrder(biz, data) {
  const ref = doc(bizCol(biz, 'orders'))
  const order = await runTransaction(db, async (tx) => {
    const folio = await takeFolio(tx, biz, 'next_folio')
    const full = { ...data, ...orderDerived(data), folio }
    tx.set(ref, full)
    for (const [articleId, qty] of Object.entries(stockMap(data.order_items))) {
      tx.update(bizItem(biz, 'articles', articleId), { stock: increment(-qty) })
    }
    return full
  })
  return { id: ref.id, ...order }
}

// Edita un pedido y ajusta el inventario por la diferencia de unidades.
export async function updateOrder(biz, oldOrder, data) {
  const batch = writeBatch(db)
  batch.update(bizItem(biz, 'orders', oldOrder.id), { ...data, ...orderDerived(data) })
  const before = stockMap(oldOrder.order_items)
  const after = stockMap(data.order_items)
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const delta = (before[id] ?? 0) - (after[id] ?? 0)
    if (delta) batch.update(bizItem(biz, 'articles', id), { stock: increment(delta) })
  }
  await batch.commit()
}

// Elimina un pedido y regresa sus unidades al inventario.
export async function deleteOrder(biz, order) {
  const batch = writeBatch(db)
  batch.delete(bizItem(biz, 'orders', order.id))
  for (const [id, qty] of Object.entries(stockMap(order.order_items))) {
    batch.update(bizItem(biz, 'articles', id), { stock: increment(qty) })
  }
  try {
    await batch.commit()
  } catch (e) {
    // Si el artículo ya no existe no se puede regresar el stock: borrar solo el pedido.
    if (e?.code === 'not-found') await deleteDoc(bizItem(biz, 'orders', order.id))
    else throw e
  }
}

export async function listOrders(biz, fromISO, toISO) {
  return list(biz, 'orders', ...between('created_at', fromISO, toISO), orderBy('created_at', 'desc'))
}

// Sumas de pedidos en un rango, calculadas en el servidor (máx. 4 campos + conteo).
export async function sumOrders(biz, fromISO, toISO, fields = ['total', 'cost_total', 'commission_amount']) {
  const spec = { n: count() }
  for (const f of fields) spec[f] = sum(f)
  const snap = await getAggregateFromServer(query(bizCol(biz, 'orders'), ...between('created_at', fromISO, toISO)), spec)
  return snap.data()
}

// ---------- órdenes de servicio ----------

export async function createService(biz, data) {
  const ref = doc(bizCol(biz, 'services'))
  const service = await runTransaction(db, async (tx) => {
    const folio = await takeFolio(tx, biz, 'next_service_folio')
    const full = { ...data, folio, created_at: nowISO() }
    tx.set(ref, full)
    return full
  })
  return { id: ref.id, ...service }
}

// ---------- respaldo ----------

export const BACKUP_COLLECTIONS = ['articles', 'orders', 'supplies', 'expenses', 'categories', 'services', 'cortes']

export async function exportBusiness(biz) {
  const out = { settings: await getSettings(biz) }
  for (const name of BACKUP_COLLECTIONS) out[name] = await list(biz, name)
  return out
}

// ---------- imágenes ----------

// Comprime la imagen en el navegador y la regresa como data URL (se guarda en el
// propio artículo; así no se necesita Cloud Storage, que en Firebase ya no es gratis).
export function compressImage(fileOrBlob, maxSize = 480, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')) }
    img.src = url
  })
}
