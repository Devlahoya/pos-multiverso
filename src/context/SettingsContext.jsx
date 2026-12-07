import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { getSettings } from '../lib/db'
import { useBusiness } from './BusinessContext'

const SettingsContext = createContext(null)

export function SettingsProvider({ children }) {
  const { bizId, biz } = useBusiness()
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getSettings(bizId)
      setSettings({
        business_name: biz.fullName,
        commission_uber: 0.43, commission_didi: 0.43, commission_rappi: 0.43,
        ...data,
      })
      setError(null)
    } catch (e) {
      setError(e)
    }
    setLoading(false)
  }, [bizId, biz.fullName])

  useEffect(() => { refresh() }, [refresh])

  return (
    <SettingsContext.Provider value={{ settings, loading, error, refresh }}>
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
