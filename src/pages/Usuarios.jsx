import { useEffect, useState } from 'react'
import { collection, doc, getDocs, orderBy, query, setDoc, updateDoc } from 'firebase/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { db, firebaseConfig } from '../firebase'
import { fmtDate } from '../lib/format'
import { nowISO } from '../lib/db'

const ROLES = [
  ['admin', 'Administrador'],
  ['viewer', 'Solo lectura'],
  ['pending', 'Sin acceso'],
]

// Crea la cuenta con una instancia secundaria de Firebase para que el
// administrador no pierda su propia sesión.
async function createAccount(email, password) {
  const secondary = initializeApp(firebaseConfig, `alta-${Date.now()}`)
  try {
    const cred = await createUserWithEmailAndPassword(getAuth(secondary), email, password)
    await signOut(getAuth(secondary))
    return cred.user.uid
  } finally {
    await deleteApp(secondary)
  }
}

const AUTH_ERRORS = {
  'auth/email-already-in-use': 'Ese correo ya tiene cuenta. Si no aparece en la lista, pídele que inicie sesión una vez y aquí le das acceso.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/invalid-email': 'Correo inválido.',
  'auth/operation-not-allowed': 'En Firebase → Authentication → Sign-in method debe estar activado "Correo/contraseña".',
  'auth/admin-restricted-operation': 'El alta de cuentas está desactivada en Firebase (Authentication → Settings → User actions). Actívala o crea la cuenta desde la consola de Firebase.',
}

export default function Usuarios({ myId }) {
  const [users, setUsers] = useState([])
  const [names, setNames] = useState({}) // borrador de edición { id: valor }
  const [savingId, setSavingId] = useState(null)
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'viewer' })
  const [creating, setCreating] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    const snap = await getDocs(query(collection(db, 'users'), orderBy('created_at')))
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    setUsers(data)
    setNames(Object.fromEntries(data.map(u => [u.id, u.name ?? ''])))
  }

  async function setRole(id, role) {
    try { await updateDoc(doc(db, 'users', id), { role }) } catch (e) { alert('Error: ' + e.message) }
    load()
  }

  async function saveName(id) {
    setSavingId(id)
    try { await updateDoc(doc(db, 'users', id), { name: names[id].trim() }) } catch (e) { alert('Error: ' + e.message) }
    setSavingId(null)
    load()
  }

  async function addUser(e) {
    e.preventDefault()
    setCreating(true)
    try {
      const email = form.email.trim()
      const uid = await createAccount(email, form.password)
      await setDoc(doc(db, 'users', uid), {
        email, name: form.name.trim() || email.split('@')[0], role: form.role, created_at: nowISO(),
      })
      setForm({ name: '', email: '', password: '', role: 'viewer' })
      load()
    } catch (err) {
      alert(AUTH_ERRORS[err.code] ?? 'Error: ' + err.message)
    }
    setCreating(false)
  }

  const pending = users.filter(u => u.role === 'pending').length

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-display font-extrabold text-mv-navy tracking-tight mb-2">Usuarios</h1>
      <p className="text-sm text-gray-500 mb-6 max-w-2xl">
        Los usuarios son los mismos para Multiverso y Cybertech. <b>Administrador</b> captura pedidos,
        artículos y gastos; <b>Solo lectura</b> solo consulta; <b>Sin acceso</b> no ve nada.
      </p>

      <form onSubmit={addUser} className="card p-5 mb-6">
        <h2 className="font-bold text-mv-navy mb-3">Agregar usuario</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Nombre"
            className="border border-gray-300 rounded-lg px-3 py-2" />
          <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required placeholder="Correo"
            className="border border-gray-300 rounded-lg px-3 py-2" />
          <input type="text" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required minLength={6}
            placeholder="Contraseña inicial" autoComplete="new-password" className="border border-gray-300 rounded-lg px-3 py-2" />
          <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
            className="border border-gray-300 rounded-lg px-3 py-2 bg-white">
            <option value="admin">Administrador</option>
            <option value="viewer">Solo lectura</option>
          </select>
          <button disabled={creating} className="btn-primary rounded-lg py-2 col-span-2 sm:col-span-1">
            {creating ? 'Creando…' : 'Crear cuenta'}
          </button>
        </div>
      </form>

      {pending > 0 && (
        <div className="bg-yellow-50 text-yellow-800 text-sm font-semibold rounded-xl px-4 py-3 mb-4">
          {pending} usuario(s) esperando acceso. Cámbiales el rol para dejarlos entrar.
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-xs text-gray-500 uppercase border-b">
              <th className="px-4 py-3">Usuario</th>
              <th className="px-4 py-3">Correo</th>
              <th className="px-4 py-3">Desde</th>
              <th className="px-4 py-3">Rol</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => {
              const dirty = (names[u.id] ?? '') !== (u.name ?? '')
              return (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input
                        value={names[u.id] ?? ''}
                        onChange={e => setNames(n => ({ ...n, [u.id]: e.target.value }))}
                        onKeyDown={e => { if (e.key === 'Enter' && dirty) saveName(u.id) }}
                        placeholder="Nombre"
                        className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm font-bold text-mv-navy w-36"
                      />
                      {u.id === myId && <span className="text-xs text-gray-400 shrink-0">(tú)</span>}
                      {dirty && (
                        <button onClick={() => saveName(u.id)} disabled={savingId === u.id}
                          className="text-mv-blue text-xs font-bold hover:underline shrink-0 disabled:opacity-50">
                          {savingId === u.id ? 'Guardando…' : 'Guardar'}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3 text-gray-500">{u.created_at ? fmtDate(u.created_at) : '—'}</td>
                  <td className="px-4 py-3">
                    <select value={u.role} disabled={u.id === myId}
                      onChange={e => setRole(u.id, e.target.value)}
                      className={`border rounded-lg px-2 py-1.5 text-sm bg-white disabled:opacity-50 ${u.role === 'pending' ? 'border-yellow-400' : 'border-gray-300'}`}>
                      {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
