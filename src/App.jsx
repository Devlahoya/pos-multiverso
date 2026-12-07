import { lazy, useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { doc, onSnapshot, writeBatch, setDoc } from 'firebase/firestore'
import { auth, db, firebaseConfigured } from './firebase'
import { nowISO } from './lib/db'
import { BusinessProvider } from './context/BusinessContext'
import { SettingsProvider } from './context/SettingsContext'
import { CategoriesProvider } from './context/CategoriesContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import { useBusiness } from './context/BusinessContext'

// Cada página se descarga solo cuando se abre (la app carga más rápido en el celular).
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Pedidos = lazy(() => import('./pages/Pedidos'))
const Servicios = lazy(() => import('./pages/Servicios'))
const Corte = lazy(() => import('./pages/Corte'))
const Articulos = lazy(() => import('./pages/Articulos'))
const Insumos = lazy(() => import('./pages/Insumos'))
const Gastos = lazy(() => import('./pages/Gastos'))
const Reportes = lazy(() => import('./pages/Reportes'))
const Resumen = lazy(() => import('./pages/Resumen'))
const Usuarios = lazy(() => import('./pages/Usuarios'))
const Configuracion = lazy(() => import('./pages/Configuracion'))
const Migrar = lazy(() => import('./pages/Migrar'))

const PageLoading = () => <p className="text-gray-400 p-4">Cargando…</p>

// Solo muestra la página si el negocio actual tiene esa función (ej. servicios en Cybertech).
function Feature({ name, children }) {
  const { biz } = useBusiness()
  return biz.features?.[name] ? children : <Navigate to="/" />
}

// Crea el perfil la primera vez que alguien entra. El primer usuario de todo el
// sistema queda como administrador (las reglas de Firestore solo lo permiten si
// meta/bootstrap aún no existe); los demás quedan "pendientes" hasta que un
// administrador los apruebe.
async function ensureProfile(user) {
  const base = { email: user.email, name: user.email.split('@')[0], created_at: nowISO() }
  try {
    const batch = writeBatch(db)
    batch.set(doc(db, 'users', user.uid), { ...base, role: 'admin' })
    batch.set(doc(db, 'meta', 'bootstrap'), { first_admin: user.uid, created_at: nowISO() })
    await batch.commit()
  } catch {
    await setDoc(doc(db, 'users', user.uid), { ...base, role: 'pending' })
  }
}

export default function App() {
  const [user, setUser] = useState(undefined) // undefined = cargando
  const [profile, setProfile] = useState(undefined)

  useEffect(() => {
    if (!firebaseConfigured) { setUser(null); return }
    return onAuthStateChanged(auth, setUser)
  }, [])

  useEffect(() => {
    if (!user) { setProfile(user === null ? null : undefined); return }
    setProfile(undefined)
    let creating = false
    return onSnapshot(doc(db, 'users', user.uid), { includeMetadataChanges: true }, (snap) => {
      if (snap.exists()) setProfile({ id: snap.id, ...snap.data() })
      else if (!creating && !snap.metadata.fromCache) {
        creating = true
        ensureProfile(user).catch(e => setProfile({ error: e.message }))
      }
    }, (e) => setProfile({ error: e.message }))
  }, [user?.uid])

  if (!firebaseConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="bg-white rounded-xl shadow p-8 max-w-lg text-center">
          <h1 className="text-2xl font-black text-mv-navy mb-3">Falta configurar Firebase</h1>
          <p className="text-gray-600">
            Crea un archivo <code className="bg-gray-100 px-1 rounded">.env</code> con las variables
            <code className="bg-gray-100 px-1 rounded mx-1">VITE_FIREBASE_*</code> de tu proyecto.
            Ver instrucciones en el README.
          </p>
        </div>
      </div>
    )
  }

  if (user === undefined || (user && profile === undefined)) {
    return <div className="min-h-screen flex items-center justify-center text-mv-navy font-bold">Cargando…</div>
  }

  if (!user) return <Login />

  if (profile?.error || profile?.role === 'pending' || !profile?.role) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-mv-navy">
        <div className="bg-white rounded-2xl shadow p-8 max-w-md text-center">
          <h1 className="text-xl font-black text-mv-navy mb-2">
            {profile?.error ? 'No se pudo cargar tu perfil' : 'Cuenta pendiente de aprobación'}
          </h1>
          <p className="text-gray-600 text-sm mb-5">
            {profile?.error
              ? profile.error
              : `Tu cuenta (${user.email}) ya existe, pero un administrador debe darte acceso desde la sección Usuarios.`}
          </p>
          <button onClick={() => signOut(auth)} className="btn-primary px-5 py-2 rounded-xl text-sm">Cerrar sesión</button>
        </div>
      </div>
    )
  }

  const isAdmin = profile.role === 'admin'

  return (
    <BusinessProvider>
      <SettingsProvider>
        <CategoriesProvider>
          <Routes>
            <Route element={<Layout profile={profile} user={user} fallback={<PageLoading />} />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/pedidos" element={<Pedidos isAdmin={isAdmin} />} />
              <Route path="/servicios" element={<Feature name="services"><Servicios isAdmin={isAdmin} /></Feature>} />
              <Route path="/corte" element={<Corte isAdmin={isAdmin} />} />
              <Route path="/resumen" element={<Resumen />} />
              <Route path="/articulos" element={<Articulos isAdmin={isAdmin} />} />
              <Route path="/insumos" element={<Insumos isAdmin={isAdmin} />} />
              <Route path="/gastos" element={<Gastos isAdmin={isAdmin} />} />
              <Route path="/reportes" element={<Reportes />} />
              <Route path="/usuarios" element={isAdmin ? <Usuarios myId={user.uid} /> : <Navigate to="/" />} />
              <Route path="/configuracion" element={isAdmin ? <Configuracion /> : <Navigate to="/" />} />
              <Route path="/migrar" element={isAdmin ? <Migrar /> : <Navigate to="/" />} />
              <Route path="*" element={<Navigate to="/" />} />
            </Route>
          </Routes>
        </CategoriesProvider>
      </SettingsProvider>
    </BusinessProvider>
  )
}
