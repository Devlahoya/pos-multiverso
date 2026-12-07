import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { list, orderBy } from '../lib/db'
import { useBusiness } from './BusinessContext'

const CategoriesContext = createContext(null)

export function CategoriesProvider({ children }) {
  const { bizId } = useBusiness()
  const [categories, setCategories] = useState([])

  const refresh = useCallback(async () => {
    setCategories(await list(bizId, 'categories', orderBy('name')).catch(() => []))
  }, [bizId])

  useEffect(() => { refresh() }, [refresh])

  return (
    <CategoriesContext.Provider value={{ categories, refresh }}>
      {children}
    </CategoriesContext.Provider>
  )
}

export function useCategories() {
  const ctx = useContext(CategoriesContext)
  if (!ctx) throw new Error('useCategories must be used within CategoriesProvider')
  return ctx
}
