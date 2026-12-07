import { Suspense, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { useBusiness } from '../context/BusinessContext'
import BusinessSwitch from './BusinessSwitch'

const sections = [
  {
    label: 'Operación',
    links: [
      { to: '/', label: 'Dashboard', icon: '📊' },
      { to: '/pedidos', label: 'Pedidos', icon: '🧾' },
      { to: '/servicios', label: 'Órdenes de servicio', icon: '🛠️', feature: 'services' },
      { to: '/corte', label: 'Corte de caja', icon: '💰' },
      { to: '/reportes', label: 'Reportes', icon: '📈' },
      { to: '/resumen', label: 'Resumen general', icon: '🧮' },
    ],
  },
  {
    label: 'Catálogo',
    links: [
      { to: '/articulos', label: 'Artículos', icon: 'emoji' },
      { to: '/insumos', label: 'Insumos', icon: '📦' },
      { to: '/gastos', label: 'Gastos / Egresos', icon: '💸' },
    ],
  },
  {
    label: 'Administración',
    adminOnly: true,
    links: [
      { to: '/usuarios', label: 'Usuarios', icon: '👥' },
      { to: '/configuracion', label: 'Configuración', icon: '⚙️' },
    ],
  },
]

export default function Layout({ profile, user, fallback = null }) {
  const [open, setOpen] = useState(false)
  const { biz, bizId } = useBusiness()
  const isAdmin = profile?.role === 'admin'

  const nav = (
    <nav className="flex-1 px-3 space-y-5 overflow-y-auto">
      {sections.filter(s => !s.adminOnly || isAdmin).map(s => (
        <div key={s.label}>
          <div className="px-4 mb-1.5 text-[10px] font-bold tracking-[0.15em] text-gray-500 uppercase">{s.label}</div>
          <div className="space-y-1">
            {s.links.filter(l => !l.feature || biz.features?.[l.feature]).map(l => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === '/'}
                onClick={() => setOpen(false)}
                style={({ isActive }) => isActive ? { backgroundColor: biz.accent, color: biz.accentText } : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-xl font-semibold text-sm transition ${
                    isActive ? 'active shadow-lg shadow-black/20' : 'text-gray-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <span className="text-base">{l.icon === 'emoji' ? biz.emoji : l.icon}</span> {l.label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar escritorio */}
      <aside className="sidebar hidden md:flex md:flex-col w-72 shrink-0 sticky top-0 h-screen border-r border-white/5">
        <div className="px-4 pt-5 pb-4 border-b border-white/5 space-y-4">
          <BusinessSwitch />
          <div className="flex items-center justify-center h-24">
            <img src={biz.logo} alt={biz.name} className="brand-logo max-h-24 max-w-full w-auto drop-shadow-lg" />
          </div>
        </div>
        <div className="pt-4 flex-1 flex flex-col min-h-0">{nav}</div>
        <UserBox profile={profile} user={user} />
        <div className="text-center text-white/20 text-[10px] py-2">Desarrollado por Devlahoya con ❤️ 2026</div>
      </aside>

      {/* Barra móvil */}
      <div className="sidebar md:hidden flex items-center justify-between gap-3 px-4 py-2 sticky top-0 z-20 border-b border-white/5">
        <img src={biz.logo} alt={biz.name} className="brand-logo h-10 max-w-[40%] w-auto object-contain" />
        <BusinessSwitch compact />
        <button onClick={() => setOpen(!open)} className="text-white text-2xl px-2">☰</button>
      </div>
      {open && (
        <div className="sidebar md:hidden pb-4 pt-2 sticky top-14 z-20 shadow-lg">
          {nav}
          <UserBox profile={profile} user={user} />
        </div>
      )}

      <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
        {/* key: al cambiar de negocio, cada página se vuelve a montar y recarga sus datos */}
        <Suspense fallback={fallback}>
          <Outlet key={bizId} />
        </Suspense>
      </main>
    </div>
  )
}

function UserBox({ profile, user }) {
  const isAdmin = profile?.role === 'admin'
  return (
    <div className="px-5 py-4 border-t border-white/5 mt-2 flex items-center gap-3">
      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-sm shrink-0 ${isAdmin ? 'bg-mv-yellow text-mv-navy' : 'bg-white/10 text-white'}`}>
        {(profile?.name || user.email)[0]?.toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-white text-sm font-semibold truncate">{profile?.name || user.email}</div>
        <div className="text-gray-500 text-[11px] mb-1">{isAdmin ? 'Administrador' : 'Solo lectura'}</div>
        <button onClick={() => signOut(auth)} className="text-mv-red text-[11px] font-bold hover:underline">
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}
