import { channelLabel, channelColor, channelLogo, channelsFor } from '../lib/channels'
import { useBusiness } from '../context/BusinessContext'

// Insignia de solo lectura: logo de la plataforma si existe (Uber/Didi/Rappi),
// o una píldora de color para Sitio/Mostrador.
export default function ChannelBadge({ id, className = '' }) {
  const { bizId } = useBusiness()
  const logo = channelLogo(id, bizId)
  if (logo) {
    return (
      <span className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
        <img src={logo} alt={channelLabel(id, bizId)} className="w-5 h-5 rounded-md object-cover shrink-0" />
        <span className="font-bold text-xs text-gray-700">{channelLabel(id, bizId)}</span>
      </span>
    )
  }
  const ch = channelsFor(bizId).find(c => c.id === id)
  return (
    <span
      className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${className}`}
      style={{ backgroundColor: channelColor(id, bizId), color: ch?.textColor ?? '#151a3d' }}
    >
      {channelLabel(id, bizId)}
    </span>
  )
}
