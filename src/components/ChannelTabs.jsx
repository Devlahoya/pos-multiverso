import { channelsFor } from '../lib/channels'
import { useBusiness } from '../context/BusinessContext'

// Selector de canal (Sitio / Uber Eats / Didi Food / Rappi) con logo cuando aplica.
// Si el negocio solo tiene un canal (Cybertech: Mostrador) no se muestra.
export default function ChannelTabs({ value, onChange, className = '' }) {
  const { bizId } = useBusiness()
  const channels = channelsFor(bizId)
  if (channels.length < 2) return null
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {channels.map(c => {
        const active = value === c.id
        return (
          <button key={c.id} type="button" onClick={() => onChange(c.id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-full font-bold text-sm border-2 transition ${
              active ? 'border-transparent shadow-sm' : 'bg-white text-gray-600 border-gray-200'
            }`}
            style={active ? { backgroundColor: c.color, color: c.textColor } : {}}>
            {c.logo && <img src={c.logo} alt="" className="w-5 h-5 rounded object-cover" />}
            {c.label}
          </button>
        )
      })}
    </div>
  )
}
