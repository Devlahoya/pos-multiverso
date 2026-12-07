import { BUSINESSES } from '../lib/businesses'
import { useBusiness } from '../context/BusinessContext'

// Botón para cambiar entre negocios (Multiverso / Cybertech).
export default function BusinessSwitch({ compact = false }) {
  const { bizId, setBizId } = useBusiness()
  return (
    <div className={`flex bg-white/5 ring-1 ring-white/10 rounded-xl p-1 gap-1 ${compact ? '' : 'w-full'}`}>
      {BUSINESSES.map(b => {
        const active = b.id === bizId
        return (
          <button key={b.id} type="button" onClick={() => setBizId(b.id)} title={b.fullName}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg font-bold transition ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2 py-2 text-xs'
            } ${active ? 'shadow' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
            style={active ? { backgroundColor: b.accent, color: b.accentText } : undefined}>
            <img src={b.icon} alt="" className={`${compact ? 'h-4' : 'h-5'} w-auto object-contain`}
              style={active && b.id === 'cybertech' ? { filter: 'brightness(0)' } : undefined} />
            {b.name}
          </button>
        )
      })}
    </div>
  )
}
