import { getBusiness } from './businesses'

const ALL_CHANNELS = [
  { id: 'sitio', label: 'Sitio', color: '#ffc20e', textColor: '#151a3d', priceField: 'price_sitio', settingsKey: null, defaultCommission: 0, logo: null },
  { id: 'uber', label: 'Uber Eats', color: '#06c167', textColor: '#ffffff', priceField: 'price_uber', settingsKey: 'commission_uber', defaultCommission: 0.43, logo: '/logo-uber.png' },
  { id: 'didi', label: 'Didi Food', color: '#ff7d41', textColor: '#ffffff', priceField: 'price_didi', settingsKey: 'commission_didi', defaultCommission: 0.43, logo: '/logo-didi.png' },
  { id: 'rappi', label: 'Rappi', color: '#e62e2d', textColor: '#ffffff', priceField: 'price_rappi', settingsKey: 'commission_rappi', defaultCommission: 0.43, logo: '/logo-rappi.png' },
]

// Canales que usa un negocio (Cybertech solo vende en mostrador).
export const channelsFor = (bizId) => {
  const biz = getBusiness(bizId)
  return biz.channels.map(id => ({ ...ALL_CHANNELS.find(c => c.id === id), ...(biz.channelOverrides[id] ?? {}) }))
}

const find = (id, bizId) => channelsFor(bizId).find(c => c.id === id) ?? ALL_CHANNELS.find(c => c.id === id)

export const channelLabel = (id, bizId) => find(id, bizId)?.label ?? id
export const channelColor = (id, bizId) => find(id, bizId)?.color ?? '#29abe2'
export const channelLogo = (id, bizId) => find(id, bizId)?.logo ?? null

// Comisión vigente para un canal: toma el valor editable en Configuración
// (settings) o cae al valor por defecto si aún no ha cargado.
export const channelCommission = (id, settings) => {
  const ch = ALL_CHANNELS.find(c => c.id === id)
  if (!ch || !ch.settingsKey) return 0
  const v = settings?.[ch.settingsKey]
  return v != null ? Number(v) : ch.defaultCommission
}
