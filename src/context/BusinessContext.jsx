import { createContext, useContext, useEffect, useState } from 'react'
import { BUSINESSES, DEFAULT_BUSINESS, getBusiness } from '../lib/businesses'

const BusinessContext = createContext(null)
const KEY = 'pos.business'

export function BusinessProvider({ children }) {
  const [bizId, setBizId] = useState(() => {
    const saved = localStorage.getItem(KEY)
    return BUSINESSES.some(b => b.id === saved) ? saved : DEFAULT_BUSINESS
  })

  useEffect(() => {
    localStorage.setItem(KEY, bizId)
    document.documentElement.dataset.theme = bizId
    const biz = getBusiness(bizId)
    document.title = `${biz.name} POS`
    document.querySelector('link[rel="icon"]')?.setAttribute('href', bizId === 'cybertech' ? '/cybertech-icon.png' : '/logo.png')
  }, [bizId])

  return (
    <BusinessContext.Provider value={{ bizId, biz: getBusiness(bizId), setBizId }}>
      {children}
    </BusinessContext.Provider>
  )
}

export function useBusiness() {
  const ctx = useContext(BusinessContext)
  if (!ctx) throw new Error('useBusiness must be used within BusinessProvider')
  return ctx
}
