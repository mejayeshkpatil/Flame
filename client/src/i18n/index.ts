import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { enTranslations } from './translations'

export type { Language } from './translations'
export { enTranslations, translations } from './translations'

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: enTranslations },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

document.documentElement.dir = 'ltr'
document.documentElement.lang = 'en'

export default i18n
