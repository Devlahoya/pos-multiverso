import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, getDocs } from 'firebase/firestore'
import { db } from '../firebase'
import { saveSettings, create, remove as removeDoc, exportBusiness, friendlyError } from '../lib/db'
import { BUSINESSES } from '../lib/businesses'
import { isoDay } from '../lib/format'
import { useBusiness } from '../context/BusinessContext'
import { useSettings } from '../context/SettingsContext'
import { useCategories } from '../context/CategoriesContext'

const round1 = (n) => Math.round(n * 10) / 10

// Descarga un archivo .json con TODOS los datos de ambos negocios (y usuarios).
// Sirve como copia de seguridad que tú guardas (Drive, USB…).
async function downloadBackup(setStatus) {
  const out = { generated_at: new Date().toISOString(), businesses: {} }
  for (const b of BUSINESSES) {
    setStatus(`Descargando ${b.name}…`)
    out.businesses[b.id] = await exportBusiness(b.id)
  }
  const users = await getDocs(collection(db, 'users'))
  out.users = users.docs.map(d => ({ id: d.id, ...d.data() }))
  const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `respaldo_pos_${isoDay()}.json`
  a.click()
  const n = Object.values(out.businesses).reduce((s, b) => s + (b.orders?.length ?? 0), 0)
  setStatus(`Listo ✓ (${n} pedidos en total)`)
}

export default function Configuracion() {
  const { settings, loading, error, refresh } = useSettings()
  const { categories, refresh: refreshCategories } = useCategories()
  const { bizId, biz } = useBusiness()

  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [newCategory, setNewCategory] = useState('')
  const [backupStatus, setBackupStatus] = useState(null)

  useEffect(() => {
    if (!settings) return
    setForm({
      ...settings,
      commission_uber: round1(Number(settings.commission_uber) * 100),
      commission_didi: round1(Number(settings.commission_didi) * 100),
      commission_rappi: round1(Number(settings.commission_rappi) * 100),
    })
  }, [settings])

  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setSaved(false) }

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await saveSettings(bizId, {
        business_name: form.business_name?.trim() || biz.fullName,
        business_phone: form.business_phone?.trim() || null,
        business_address: form.business_address?.trim() || null,
        commission_uber: Number(form.commission_uber) / 100,
        commission_didi: Number(form.commission_didi) / 100,
        commission_rappi: Number(form.commission_rappi) / 100,
      })
      await refresh(); setSaved(true)
    } catch (err) {
      alert('Error: ' + err.message)
    }
    setSaving(false)
  }

  async function addCategory(e) {
    e.preventDefault()
    const name = newCategory.trim()
    if (!name) return
    if (categories.some(c => c.name.toLowerCase() === name.toLowerCase())) { alert('Esa categoría ya existe.'); return }
    try { await create(bizId, 'categories', { name }); setNewCategory(''); refreshCategories() }
    catch (err) { alert('Error: ' + err.message) }
  }

  async function removeCategory(id) {
    if (!confirm('¿Eliminar esta categoría? Los artículos que ya la usan conservan el texto.')) return
    try { await removeDoc(bizId, 'categories', id) } catch (err) { alert('Error: ' + err.message) }
    refreshCategories()
  }

  if (loading) return <p className="text-gray-400">Cargando…</p>

  if (error || !form) {
    return (
      <div className="card p-6 max-w-xl">
        <h1 className="text-2xl font-display font-extrabold text-mv-navy tracking-tight mb-3">Configuración</h1>
        <p className="text-sm text-gray-600 mb-3">No se pudo cargar la configuración. Revisa tu conexión.</p>
        {error?.message && <p className="text-xs text-mv-red font-mono mb-3">{error.message}</p>}
        <button onClick={refresh} className="btn-primary px-5 py-2 rounded-xl text-sm">Reintentar</button>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-6">
        Configuración <span className="text-gray-400 font-bold text-lg">· {biz.name}</span>
      </h1>

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={save} className="card p-6 space-y-5">
          <div>
            <h2 className="font-bold text-mv-navy mb-1">Datos del negocio</h2>
            <p className="text-xs text-gray-400 mb-3">Aparecen en el ticket de cada pedido.</p>
            <div className="space-y-3">
              <input value={form.business_name ?? ''} onChange={e => set('business_name', e.target.value)}
                placeholder="Nombre del negocio" className="border border-gray-300 rounded-lg px-3 py-2 w-full" />
              <input value={form.business_phone ?? ''} onChange={e => set('business_phone', e.target.value)}
                placeholder="Teléfono (opcional)" className="border border-gray-300 rounded-lg px-3 py-2 w-full" />
              <input value={form.business_address ?? ''} onChange={e => set('business_address', e.target.value)}
                placeholder="Dirección (opcional)" className="border border-gray-300 rounded-lg px-3 py-2 w-full" />
            </div>
          </div>

          {biz.channels.length > 1 && <div>
            <h2 className="font-bold text-mv-navy mb-1">Comisión de plataformas</h2>
            <p className="text-xs text-gray-400 mb-3">
              % que se descuenta del total al calcular ingreso y utilidad real. Sitio no tiene comisión.
            </p>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs font-semibold text-gray-500">
                Uber Eats
                <div className="relative mt-1">
                  <input type="number" step="0.1" min="0" max="100" value={form.commission_uber ?? ''}
                    onChange={e => set('commission_uber', e.target.value)}
                    className="border border-gray-300 rounded-lg pl-3 pr-7 py-2 w-full text-base" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">%</span>
                </div>
              </label>
              <label className="text-xs font-semibold text-gray-500">
                Didi Food
                <div className="relative mt-1">
                  <input type="number" step="0.1" min="0" max="100" value={form.commission_didi ?? ''}
                    onChange={e => set('commission_didi', e.target.value)}
                    className="border border-gray-300 rounded-lg pl-3 pr-7 py-2 w-full text-base" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">%</span>
                </div>
              </label>
              <label className="text-xs font-semibold text-gray-500">
                Rappi
                <div className="relative mt-1">
                  <input type="number" step="0.1" min="0" max="100" value={form.commission_rappi ?? ''}
                    onChange={e => set('commission_rappi', e.target.value)}
                    className="border border-gray-300 rounded-lg pl-3 pr-7 py-2 w-full text-base" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">%</span>
                </div>
              </label>
            </div>
          </div>}

          <div className="flex items-center gap-3">
            <button disabled={saving} className="btn-primary px-6 py-2.5 rounded-xl">
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
            {saved && <span className="text-green-600 text-sm font-semibold">Guardado ✓</span>}
          </div>
        </form>

        <div className="card p-6">
          <h2 className="font-bold text-mv-navy mb-1">Categorías de artículos</h2>
          <p className="text-xs text-gray-400 mb-3">Se sugieren al crear o editar un artículo.</p>

          <form onSubmit={addCategory} className="flex gap-2 mb-4">
            <input value={newCategory} onChange={e => setNewCategory(e.target.value)} placeholder={biz.hints.newCategory}
              className="border border-gray-300 rounded-lg px-3 py-2 flex-1" />
            <button className="btn-primary px-4 py-2 rounded-lg">Agregar</button>
          </form>

          <div className="flex flex-wrap gap-2">
            {categories.map(c => (
              <span key={c.id} className="inline-flex items-center gap-2 bg-gray-100 text-mv-navy text-sm font-semibold px-3 py-1.5 rounded-full">
                {c.name}
                <button onClick={() => removeCategory(c.id)} className="text-gray-400 hover:text-mv-red font-bold">×</button>
              </span>
            ))}
            {categories.length === 0 && <p className="text-gray-400 text-sm">Sin categorías todavía.</p>}
          </div>
        </div>
      </div>

      <div className="card p-6 mt-6 max-w-2xl">
        <h2 className="font-bold text-mv-navy mb-1">Respaldo de datos</h2>
        <p className="text-xs text-gray-400 mb-3">
          Descarga un archivo con todo (artículos, pedidos, gastos, servicios, cortes) de <b>ambos negocios</b>.
          Guárdalo en Drive o una USB; hazlo una vez al mes. Usa algunas lecturas del plan gratis según el tamaño de tus datos.
        </p>
        <div className="flex items-center gap-3">
          <button type="button" disabled={backupStatus?.startsWith('Descargando')}
            onClick={() => downloadBackup(setBackupStatus).catch(e => setBackupStatus('Error: ' + friendlyError(e)))}
            className="btn-primary px-5 py-2.5 rounded-xl text-sm">⬇ Descargar respaldo</button>
          {backupStatus && <span className="text-sm text-gray-500">{backupStatus}</span>}
        </div>
      </div>

      <p className="text-xs text-gray-400 mt-8">
        ¿Vienes de la versión con Supabase? <Link to="/migrar" className="text-mv-blue font-bold hover:underline">Importar datos antiguos</Link>
      </p>
    </div>
  )
}
