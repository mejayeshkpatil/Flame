import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { translations } from './translations'

export type { Language } from './translations'
export { translations }

// Enforce English LTR across all Flame Kebab House customer and staff interfaces
localStorage.setItem('language', 'en')

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: translations.en },
    fr: { translation: translations.fr },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

document.documentElement.dir = 'ltr'
document.documentElement.lang = 'en'

i18n.on('languageChanged', () => {
  document.documentElement.dir = 'ltr'
  document.documentElement.lang = 'en'
})

export default i18n
