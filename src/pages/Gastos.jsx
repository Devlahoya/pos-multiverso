import { useEffect, useState } from 'react'
import { list, create, remove as removeDoc, orderBy, limit } from '../lib/db'
import { money, fmtDate, isoDay } from '../lib/format'
import { BUSINESSES, getBusiness } from '../lib/businesses'
import { useBusiness } from '../context/BusinessContext'

const empty = { concept: '', type: 'gasto', category: '', amount: '', date: isoDay(), notes: '' }
const SPLIT = 'split'

export default function Gastos({ isAdmin }) {
  const { bizId, biz } = useBusiness()
  const [items, setItems] = useState([])
  const [form, setForm] = useState(empty)
  // A qué negocio se carga el gasto. Como comparten local, la renta, luz, agua,
  // internet, etc. se pueden cargar a uno, al otro o dividir 50/50.
  const [target, setTarget] = useState(bizId)
  const [saving, setSaving] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    setItems(await list(bizId, 'expenses', orderBy('date', 'desc'), limit(200)).catch(() => []))
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    const amount = Number(form.amount) || 0
    const base = {
      concept: form.concept.trim(),
      type: form.type,
      category: form.category.trim() || null,
      date: form.date,
      notes: form.notes.trim() || null,
    }
    try {
      if (target === SPLIT) {
        const half = Math.round((amount / BUSINESSES.length) * 100) / 100
        await Promise.all(BUSINESSES.map((b, i) => create(b.id, 'expenses', {
          ...base,
          // el último absorbe el centavo de redondeo
          amount: i === BUSINESSES.length - 1 ? Math.round((amount - half * (BUSINESSES.length - 1)) * 100) / 100 : half,
          split_total: amount,
        })))
      } else {
        await create(target, 'expenses', { ...base, amount })
      }
      setForm({ ...empty, date: form.date, type: form.type })
      load()
    } catch (err) {
      alert('Error: ' + err.message)
    }
    setSaving(false)
  }

  async function remove(id) {
    if (!confirm('¿Eliminar este registro?')) return
    try { await removeDoc(bizId, 'expenses', id) } catch (err) { alert('Error: ' + err.message) }
    load()
  }

  const mes = isoDay().slice(0, 7)
  const totalMes = items.filter(i => i.date.slice(0, 7) === mes).reduce((s, i) => s + Number(i.amount), 0)

  const targetLabel = target === SPLIT
    ? `Se registrará la mitad (${money((Number(form.amount) || 0) / 2)}) en cada negocio.`
    : target !== bizId
      ? `Se registrará en ${getBusiness(target).name}, no aparecerá en esta lista.`
      : null

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
        <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight">
          Gastos y egresos <span className="text-gray-400 font-bold text-lg">· {biz.name}</span>
        </h1>
        <div className="bg-white rounded-lg shadow px-4 py-2 text-sm">
          Este mes: <b className="text-mv-red">{money(totalMes)}</b>
        </div>
      </div>

      {isAdmin && (
        <form onSubmit={save} className="card p-5 mb-8">
          <h2 className="font-bold text-mv-navy mb-3">Registrar gasto / egreso</h2>

          <div className="mb-4">
            <div className="text-xs font-semibold text-gray-500 mb-1.5">Cargar a</div>
            <div className="flex flex-wrap gap-2">
              {[...BUSINESSES.map(b => ({ id: b.id, label: b.name, color: b.accent, text: b.accentText })),
                { id: SPLIT, label: 'Dividir 50/50', color: '#0d1130', text: '#ffffff' }].map(o => {
                const active = target === o.id
                return (
                  <button key={o.id} type="button" onClick={() => setTarget(o.id)}
                    className={`px-4 py-1.5 rounded-full font-bold text-sm border-2 transition ${active ? 'border-transparent shadow-sm' : 'bg-white text-gray-600 border-gray-200'}`}
                    style={active ? { backgroundColor: o.color, color: o.text } : undefined}>
                    {o.label}
                  </button>
                )
              })}
            </div>
            {targetLabel && <p className="text-xs text-mv-red font-semibold mt-1.5">{targetLabel}</p>}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 mb-3">
            <input value={form.concept} onChange={e => set('concept', e.target.value)} required placeholder="Concepto (ej. Renta, Luz, Agua)"
              className="border border-gray-300 rounded-lg px-3 py-2 col-span-2" />
            <select value={form.type} onChange={e => set('type', e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2">
              <option value="gasto">Gasto</option>
              <option value="egreso">Egreso</option>
            </select>
            <input value={form.category} onChange={e => set('category', e.target.value)} placeholder="Categoría (opcional)"
              list="gastos-categorias" className="border border-gray-300 rounded-lg px-3 py-2" />
            <datalist id="gastos-categorias">
              {['Renta', 'Luz', 'Agua', 'Internet', 'Gas', 'Sueldos', 'Publicidad', 'Mantenimiento'].map(c => <option key={c} value={c} />)}
            </datalist>
            <input type="number" step="0.01" min="0" value={form.amount} onChange={e => set('amount', e.target.value)} required placeholder="Monto $"
              className="border border-gray-300 rounded-lg px-3 py-2" />
            <input type="date" value={form.date} onChange={e => set('date', e.target.value)} required
              className="border border-gray-300 rounded-lg px-3 py-2" />
          </div>
          <input value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Notas (opcional)"
            className="border border-gray-300 rounded-lg px-3 py-2 w-full mb-3" />
          <button disabled={saving} className="btn-primary px-6 py-2.5 rounded-xl">
            Registrar
          </button>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead>
            <tr className="text-left text-xs text-gray-500 uppercase border-b">
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Concepto</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3 text-right">Monto</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {items.map(i => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="px-4 py-3 text-gray-500">{fmtDate(i.date + 'T00:00:00')}</td>
                <td className="px-4 py-3">
                  <div className="font-bold text-mv-navy">{i.concept}</div>
                  {i.split_total != null && (
                    <div className="text-xs text-mv-blue font-semibold">Compartido · total {money(i.split_total)}</div>
                  )}
                  {i.notes && <div className="text-xs text-gray-400">{i.notes}</div>}
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${i.type === 'gasto' ? 'bg-orange-100 text-orange-700' : 'bg-red-100 text-mv-red'}`}>
                    {i.type}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">{i.category ?? '—'}</td>
                <td className="px-4 py-3 text-right font-bold text-mv-red">{money(i.amount)}</td>
                <td className="px-4 py-3 text-right">
                  {isAdmin && <button onClick={() => remove(i.id)} className="text-mv-red font-bold text-xs hover:underline">Eliminar</button>}
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">Sin gastos registrados.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
