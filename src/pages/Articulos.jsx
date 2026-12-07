import { useEffect, useState } from 'react'
import { list, create, update, remove as removeDoc, orderBy, compressImage, friendlyError } from '../lib/db'
import { money } from '../lib/format'
import { channelsFor, channelCommission } from '../lib/channels'
import { useSettings } from '../context/SettingsContext'
import { useCategories } from '../context/CategoriesContext'
import { useBusiness } from '../context/BusinessContext'
import ArticleImage from '../components/ArticleImage'
import StockBadge from '../components/StockBadge'

const empty = { name: '', category: '', image_url: null, cost: '', price_sitio: '', price_uber: '', price_didi: '', price_rappi: '', active: true, track_stock: false, stock: '', min_stock: '' }

export default function Articulos({ isAdmin }) {
  const { settings } = useSettings()
  const { categories } = useCategories()
  const { bizId, biz } = useBusiness()
  const CHANNELS = channelsFor(bizId)
  const [items, setItems] = useState([])
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [origStock, setOrigStock] = useState(null) // stock al empezar a editar (para no pisar ventas hechas mientras tanto)
  const [search, setSearch] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    setItems(await list(bizId, 'articles', orderBy('name')))
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function handleImageChange(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const url = await compressImage(file)
      set('image_url', url)
    } catch (err) {
      alert('Error al subir imagen: ' + err.message)
    }
    setUploading(false)
  }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    const payload = {
      name: form.name.trim(),
      category: form.category.trim() || null,
      image_url: form.image_url || null,
      cost: Number(form.cost) || 0,
      price_sitio: form.price_sitio === '' ? null : Number(form.price_sitio),
      price_uber: form.price_uber === '' ? null : Number(form.price_uber),
      price_didi: form.price_didi === '' ? null : Number(form.price_didi),
      price_rappi: form.price_rappi === '' ? null : Number(form.price_rappi),
      active: form.active,
      track_stock: form.track_stock,
      min_stock: form.track_stock && form.min_stock !== '' ? Number(form.min_stock) : null,
    }
    // Solo se escribe el stock si se cambió a mano, para no borrar ventas registradas mientras se editaba.
    if (form.track_stock && (!editingId || String(form.stock) !== String(origStock ?? ''))) {
      payload.stock = Number(form.stock) || 0
    }
    try {
      if (editingId) await update(bizId, 'articles', editingId, payload)
      else await create(bizId, 'articles', payload)
      setForm(empty); setEditingId(null); load()
    } catch (err) {
      alert('Error: ' + friendlyError(err))
    }
    setSaving(false)
  }

  function edit(a) {
    setEditingId(a.id)
    setForm({
      name: a.name, category: a.category ?? '', image_url: a.image_url ?? null, cost: a.cost ?? '',
      price_sitio: a.price_sitio ?? '', price_uber: a.price_uber ?? '',
      price_didi: a.price_didi ?? '', price_rappi: a.price_rappi ?? '',
      active: a.active !== false,
      track_stock: Boolean(a.track_stock), stock: a.stock ?? '', min_stock: a.min_stock ?? '',
    })
    setOrigStock(a.stock ?? '')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function remove(id) {
    if (!confirm('¿Eliminar artículo? Los pedidos anteriores conservan su historial.')) return
    try { await removeDoc(bizId, 'articles', id) } catch (err) { alert('Error: ' + friendlyError(err)) }
    load()
  }

  const commissionByChannel = Object.fromEntries(CHANNELS.map(c => [c.id, channelCommission(c.id, settings)]))

  const util = (price, channelId) => {
    if (price == null || price === '') return null
    const neto = Number(price) * (1 - commissionByChannel[channelId])
    return neto - (Number(form.cost) || 0)
  }

  const isLow = (a) => a.track_stock && Number(a.stock ?? 0) <= Number(a.min_stock ?? 0)
  const lowCount = items.filter(a => a.active !== false && isLow(a)).length
  const q = search.trim().toLowerCase()
  const shown = items.filter(a =>
    (!onlyLow || isLow(a)) &&
    (!q || a.name.toLowerCase().includes(q) || (a.category ?? '').toLowerCase().includes(q)))

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-6">Artículos</h1>

      {isAdmin && (
        <form onSubmit={save} className="card p-5 mb-8">
          <h2 className="font-bold text-mv-navy mb-4">{editingId ? 'Editar artículo' : 'Nuevo artículo'}</h2>
          <div className="flex gap-4 mb-3">
            <div className="relative shrink-0">
              <ArticleImage src={form.image_url} alt="" className="w-20 h-20 rounded-xl" />
              {uploading && (
                <div className="absolute inset-0 rounded-xl bg-black/40 flex items-center justify-center text-white text-xs">…</div>
              )}
              {form.image_url && !uploading && (
                <button type="button" onClick={() => set('image_url', null)}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-mv-red text-white text-xs font-bold leading-none">×</button>
              )}
            </div>
            <div className="flex-1">
              <label className="inline-block cursor-pointer text-xs font-bold text-mv-blue hover:underline mb-1">
                {form.image_url ? 'Cambiar foto' : 'Subir foto'}
                <input type="file" accept="image/*" onChange={handleImageChange} disabled={uploading} className="hidden" />
              </label>
              <div className="grid sm:grid-cols-3 gap-3">
                <input value={form.name} onChange={e => set('name', e.target.value)} required placeholder={biz.hints.article}
                  className="border border-gray-300 rounded-lg px-3 py-2 sm:col-span-2" />
                <input value={form.category} onChange={e => set('category', e.target.value)} placeholder={biz.hints.category}
                  list="categorias-list" className="border border-gray-300 rounded-lg px-3 py-2" />
                <datalist id="categorias-list">
                  {categories.map(c => <option key={c.id} value={c.name} />)}
                </datalist>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-3">
            <label className="text-xs font-semibold text-gray-500">
              Costo de producción
              <input type="number" step="0.01" min="0" value={form.cost} onChange={e => set('cost', e.target.value)} required placeholder="$"
                className="border border-gray-300 rounded-lg px-3 py-2 w-full mt-1 text-base" />
            </label>
            {CHANNELS.map(c => (
              <label key={c.id} className="text-xs font-semibold text-gray-500">
                {CHANNELS.length > 1 ? `Precio ${c.label}` : 'Precio de venta'}
                {commissionByChannel[c.id] > 0 && <span className="text-mv-red"> (−{Math.round(commissionByChannel[c.id] * 100)}%)</span>}
                <input type="number" step="0.01" min="0" value={form[c.priceField]} onChange={e => set(c.priceField, e.target.value)}
                  placeholder={CHANNELS.length > 1 ? 'No se vende' : '$'} className="border border-gray-300 rounded-lg px-3 py-2 w-full mt-1 text-base" />
                {util(form[c.priceField], c.id) != null && (
                  <span className={`block mt-0.5 ${util(form[c.priceField], c.id) < 0 ? 'text-mv-red' : 'text-green-600'}`}>
                    Utilidad real: {money(util(form[c.priceField], c.id))}
                  </span>
                )}
              </label>
            ))}
          </div>
          {CHANNELS.length > 1 && <p className="text-xs text-gray-400 mb-3">Deja vacío el precio de un canal si el artículo no se vende ahí.</p>}
          <div className="flex flex-wrap items-center gap-3 mb-4 bg-gray-50 rounded-xl p-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">
              <input type="checkbox" checked={form.track_stock} onChange={e => set('track_stock', e.target.checked)} />
              Controlar inventario
            </label>
            {form.track_stock ? (
              <>
                <label className="text-xs font-semibold text-gray-500 flex items-center gap-2">
                  Existencia
                  <input type="number" step="1" value={form.stock} onChange={e => set('stock', e.target.value)} placeholder="0"
                    className="border border-gray-300 rounded-lg px-3 py-1.5 w-24 text-base" />
                </label>
                <label className="text-xs font-semibold text-gray-500 flex items-center gap-2">
                  Avisar cuando queden
                  <input type="number" step="1" min="0" value={form.min_stock} onChange={e => set('min_stock', e.target.value)} placeholder="0"
                    className="border border-gray-300 rounded-lg px-3 py-1.5 w-20 text-base" />
                </label>
                <span className="text-xs text-gray-400">Se descuenta solo al vender y se regresa si borras el pedido.</span>
              </>
            ) : (
              <span className="text-xs text-gray-400">Útil para productos de reventa (mouse, cables, refrescos…).</span>
            )}
          </div>
          <div className="flex gap-3 items-center">
            <button disabled={saving} className="btn-primary px-6 py-2.5 rounded-xl">
              {editingId ? 'Guardar cambios' : 'Agregar artículo'}
            </button>
            {editingId && (
              <button type="button" onClick={() => { setEditingId(null); setForm(empty); setOrigStock(null) }} className="text-gray-500 text-sm font-semibold">
                Cancelar
              </button>
            )}
            <label className="ml-auto flex items-center gap-2 text-sm font-semibold text-gray-600">
              <input type="checkbox" checked={form.active} onChange={e => set('active', e.target.checked)} /> Activo
            </label>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-3">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 Buscar por nombre o categoría…"
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm flex-1 min-w-[200px] bg-white" />
        {lowCount > 0 && (
          <button onClick={() => setOnlyLow(v => !v)}
            className={`text-xs font-bold px-3 py-2 rounded-lg border ${onlyLow ? 'bg-mv-red text-white border-mv-red' : 'bg-white text-mv-red border-red-200'}`}>
            ⚠ {lowCount} con poco inventario
          </button>
        )}
        <span className="text-xs text-gray-400">{shown.length} de {items.length}</span>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-xs text-gray-500 uppercase border-b">
              <th className="px-4 py-3"></th>
              <th className="px-4 py-3">Artículo</th>
              <th className="px-4 py-3">Costo</th>
              {CHANNELS.map(c => <th key={c.id} className="px-4 py-3">{c.label}</th>)}
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {shown.map(a => (
              <tr key={a.id} className={`border-b last:border-0 ${a.active === false ? 'opacity-40' : ''}`}>
                <td className="px-4 py-3">
                  <ArticleImage src={a.image_url} alt={a.name} className="w-10 h-10 rounded-lg" />
                </td>
                <td className="px-4 py-3">
                  <div className="font-bold text-mv-navy">{a.name}</div>
                  <div className="flex items-center gap-2">
                    {a.category && <span className="text-xs text-gray-400">{a.category}</span>}
                    <StockBadge article={a} />
                  </div>
                </td>
                <td className="px-4 py-3 text-gray-600">{money(a.cost)}</td>
                {CHANNELS.map(c => {
                  const u = a[c.priceField] != null ? Number(a[c.priceField]) * (1 - commissionByChannel[c.id]) - a.cost : null
                  return (
                    <td key={c.id} className="px-4 py-3">
                      {a[c.priceField] != null ? (
                        <div>
                          <div className="font-semibold">{money(a[c.priceField])}</div>
                          <div className={`text-xs ${u < 0 ? 'text-mv-red' : 'text-green-600'}`}>
                            {u >= 0 ? '+' : ''}{money(u)}
                          </div>
                        </div>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                  )
                })}
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {isAdmin && (
                    <>
                      <button onClick={() => edit(a)} className="text-mv-blue font-bold text-xs mr-3 hover:underline">Editar</button>
                      <button onClick={() => remove(a.id)} className="text-mv-red font-bold text-xs hover:underline">Eliminar</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">{items.length ? 'Ningún artículo coincide.' : 'Sin artículos todavía.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
