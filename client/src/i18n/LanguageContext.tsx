import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import type { Language } from './translations'

interface LanguageContextType {
  language: Language
  setLanguage: (lang: Language) => void
  dir: 'ltr'
}

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  dir: 'ltr',
})

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en')

  useEffect(() => {
    localStorage.setItem('language', 'en')
    document.documentElement.dir = 'ltr'
    document.documentElement.lang = 'en'
  }, [language])

  const setLanguage = () => {
    setLanguageState('en')
  }

  return (
    <LanguageContext.Provider value={{ language: 'en', setLanguage, dir: 'ltr' }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used within LanguageProvider')
  return context
}
