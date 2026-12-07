import { useState } from 'react'
import { writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { bizItem, bizDoc, getSettings, orderDerived, compressImage, nowISO } from '../lib/db'
import { useSettings } from '../context/SettingsContext'
import { useCategories } from '../context/CategoriesContext'

// Importa los datos de la versión anterior (Supabase) al negocio Multiverso en
// Firebase. Se puede correr varias veces: usa los mismos IDs, así que no duplica.
const TARGET = 'multiverso'

async function fetchAll(sb, table, select = '*') {
  const rows = []
  const page = 1000
  for (let from = 0; ; from += page) {
    const { data, error } = await sb.from(table).select(select).range(from, from + page - 1)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...data)
    if (data.length < page) return rows
  }
}

const iso = (d) => (d ? new Date(d).toISOString() : nowISO())
const num = (n) => (n == null || n === '' ? null : Number(n))

async function writeAll(col, docs, log) {
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db)
    for (const d of docs.slice(i, i + 400)) {
      const { id, ...data } = d
      batch.set(bizItem(TARGET, col, id), data)
    }
    await batch.commit()
    log(`  ${col}: ${Math.min(i + 400, docs.length)}/${docs.length}`)
  }
}

export default function Migrar() {
  const { refresh: refreshSettings } = useSettings()
  const { refresh: refreshCategories } = useCategories()
  const [form, setForm] = useState({
    url: import.meta.env.VITE_SUPABASE_URL ?? '',
    key: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
    email: '',
    password: '',
  })
  const [lines, setLines] = useState([])
  const [running, setRunning] = useState(false)
  const log = (t) => setLines(l => [...l, t])

  async function run(e) {
    e.preventDefault()
    setRunning(true); setLines([])
    try {
      const { createClient } = await import('@supabase/supabase-js')
      const sb = createClient(form.url.trim(), form.key.trim(), { auth: { persistSession: false } })
      log('Entrando a Supabase…')
      const { error: authErr } = await sb.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
      if (authErr) throw new Error('Supabase: ' + authErr.message)

      log('Descargando datos…')
      const [articles, orders, supplies, expenses, categories, settingsRows] = await Promise.all([
        fetchAll(sb, 'articles'),
        fetchAll(sb, 'orders', '*, order_items(*)'),
        fetchAll(sb, 'supplies'),
        fetchAll(sb, 'expenses'),
        fetchAll(sb, 'categories').catch(() => []),
        fetchAll(sb, 'app_settings').catch(() => []),
      ])
      log(`Encontrado: ${articles.length} artículos, ${orders.length} pedidos, ${supplies.length} insumos, ${expenses.length} gastos, ${categories.length} categorías.`)

      log('Copiando fotos de artículos…')
      const artDocs = []
      for (const a of articles) {
        let image_url = a.image_url ?? null
        if (image_url && !image_url.startsWith('data:')) {
          try {
            const blob = await (await fetch(image_url)).blob()
            image_url = await compressImage(blob)
          } catch {
            log(`  ⚠ No se pudo copiar la foto de "${a.name}", se deja el enlace original.`)
          }
        }
        artDocs.push({
          id: a.id, name: a.name, category: a.category ?? null, image_url,
          cost: Number(a.cost) || 0,
          price_sitio: num(a.price_sitio), price_uber: num(a.price_uber),
          price_didi: num(a.price_didi), price_rappi: num(a.price_rappi),
          active: a.active !== false, created_at: iso(a.created_at),
        })
      }

      const orderDocs = orders.map(o => {
        const base = {
          folio: Number(o.folio) || 0,
          channel: o.channel,
          total: Number(o.total) || 0,
          cost_total: Number(o.cost_total) || 0,
          commission_rate: Number(o.commission_rate) || 0,
          payment_method: o.payment_method ?? null,
          notes: o.notes ?? null,
          created_by: null,
          created_at: iso(o.created_at),
          order_items: (o.order_items ?? []).map(it => ({
            id: it.id, article_id: it.article_id ?? null, article_name: it.article_name,
            qty: Number(it.qty) || 1, unit_price: Number(it.unit_price) || 0, unit_cost: Number(it.unit_cost) || 0,
          })),
        }
        return { id: o.id, ...base, ...orderDerived(base) }
      })

      const supplyDocs = supplies.map(s => ({
        id: s.id, name: s.name, quantity: num(s.quantity), unit: s.unit ?? null,
        total_cost: Number(s.total_cost) || 0, supplier: s.supplier ?? null,
        date: s.date, notes: s.notes ?? null, created_at: iso(s.created_at),
      }))
      const expenseDocs = expenses.map(x => ({
        id: x.id, concept: x.concept, type: x.type ?? 'gasto', category: x.category ?? null,
        amount: Number(x.amount) || 0, date: x.date, notes: x.notes ?? null, created_at: iso(x.created_at),
      }))
      const categoryDocs = categories.map(c => ({ id: c.id, name: c.name, created_at: iso(c.created_at) }))

      log('Guardando en Firebase…')
      await writeAll('articles', artDocs, log)
      await writeAll('orders', orderDocs, log)
      await writeAll('supplies', supplyDocs, log)
      await writeAll('expenses', expenseDocs, log)
      await writeAll('categories', categoryDocs, log)

      // Configuración + contador de folio (continúa después del último folio importado)
      const current = await getSettings(TARGET)
      const maxFolio = orderDocs.reduce((m, o) => Math.max(m, o.folio), 0)
      const st = settingsRows[0] ?? {}
      const batch = writeBatch(db)
      batch.set(bizDoc(TARGET), {
        business_name: st.business_name ?? current.business_name ?? 'Multiverso — Boneless and Food',
        business_phone: st.business_phone ?? current.business_phone ?? null,
        business_address: st.business_address ?? current.business_address ?? null,
        commission_uber: num(st.commission_uber) ?? current.commission_uber ?? 0.43,
        commission_didi: num(st.commission_didi) ?? current.commission_didi ?? 0.43,
        commission_rappi: num(st.commission_rappi) ?? current.commission_rappi ?? 0.43,
        next_folio: Math.max(Number(current.next_folio) || 1, maxFolio + 1),
        updated_at: nowISO(),
      }, { merge: true })
      await batch.commit()

      await sb.auth.signOut()
      await Promise.all([refreshSettings(), refreshCategories()])
      log('✅ Migración terminada. Revisa Pedidos y Reportes de Multiverso.')
    } catch (err) {
      log('❌ ' + err.message)
    }
    setRunning(false)
  }

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-2">Importar desde Supabase</h1>
      <p className="text-sm text-gray-500 mb-6">
        Copia artículos (con fotos), pedidos, insumos, gastos, categorías y configuración de la versión
        anterior al negocio <b>Multiverso</b>. Si tu proyecto de Supabase está pausado, primero dale
        <b> Restore</b> en el panel de Supabase. Puedes correrlo más de una vez sin duplicar datos.
        Usa tu correo y contraseña de la versión anterior.
      </p>

      <form onSubmit={run} className="card p-5 space-y-3 mb-6">
        <input value={form.url} onChange={set('url')} required placeholder="Supabase Project URL (https://xxxx.supabase.co)"
          className="border border-gray-300 rounded-lg px-3 py-2 w-full" />
        <input value={form.key} onChange={set('key')} required placeholder="Supabase anon key (eyJ…)"
          className="border border-gray-300 rounded-lg px-3 py-2 w-full font-mono text-xs" />
        <div className="grid sm:grid-cols-2 gap-3">
          <input type="email" value={form.email} onChange={set('email')} required placeholder="Correo (cuenta anterior)"
            className="border border-gray-300 rounded-lg px-3 py-2" />
          <input type="password" value={form.password} onChange={set('password')} required placeholder="Contraseña (cuenta anterior)"
            className="border border-gray-300 rounded-lg px-3 py-2" />
        </div>
        <button disabled={running} className="btn-primary px-6 py-2.5 rounded-xl">
          {running ? 'Importando…' : 'Importar datos'}
        </button>
      </form>

      {lines.length > 0 && (
        <pre className="card p-4 text-xs whitespace-pre-wrap font-mono text-gray-700">{lines.join('\n')}</pre>
      )}
    </div>
  )
}
