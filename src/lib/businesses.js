// Negocios que maneja el POS. Cada uno tiene su propio catálogo, pedidos,
// insumos, gastos, categorías y configuración (Firestore: businesses/{id}/...).
export const BUSINESSES = [
  {
    id: 'multiverso',
    name: 'Multiverso',
    fullName: 'Multiverso — Boneless and Food',
    logo: '/logo-arcade.png',     // logo en la barra lateral (fondo oscuro)
    logoLight: '/logo.png',       // logo sobre fondo claro (login)
    icon: '/logo.png',            // icono chico del selector
    accent: '#fbad30',
    accentText: '#0a1236',
    emoji: '🍗',
    channels: ['sitio', 'uber', 'didi', 'rappi'],
    features: { services: false },
    channelOverrides: {},
    hints: {
      article: 'Nombre (ej. Boneless 500g)',
      category: 'Categoría (ej. Boneless, Bebidas)',
      supply: 'Insumo (ej. Pechuga de pollo)',
      newCategory: 'Nueva categoría (ej. Boneless)',
    },
  },
  {
    id: 'cybertech',
    name: 'Cybertech',
    fullName: 'Cybertech — Tecnología e Impresión 3D',
    logo: '/cybertech-logo-white.png',
    logoLight: '/cybertech-logo.png',
    icon: '/cybertech-icon-white.png',
    accent: '#00f0ff',
    accentText: '#05060f',
    emoji: '🖨️',
    channels: ['sitio'],
    features: { services: true },   // órdenes de servicio (reparaciones, impresiones 3D)
    channelOverrides: { sitio: { label: 'Mostrador', color: '#ff2bd6', textColor: '#ffffff' } },
    hints: {
      article: 'Nombre (ej. Impresión 3D figura, Mouse USB)',
      category: 'Categoría (ej. Impresión 3D, Accesorios, Servicio)',
      supply: 'Insumo (ej. Filamento PLA 1kg)',
      newCategory: 'Nueva categoría (ej. Impresión 3D)',
    },
  },
]

export const DEFAULT_BUSINESS = 'multiverso'

export const getBusiness = (id) => BUSINESSES.find(b => b.id === id) ?? BUSINESSES[0]
