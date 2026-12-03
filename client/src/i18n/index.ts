import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { translations } from './translations'

export type { Language } from './translations'
export { translations }

const userSelected = localStorage.getItem('language_user_selected') === '1'
const initialLang = (userSelected && localStorage.getItem('language')) || 'en'

i18n.use(initReactI18next).init({
  resources: {
    ar: { translation: translations.ar },
    fr: { translation: translations.fr },
    en: { translation: translations.en },
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

i18n.on('languageChanged', (lng) => {
  localStorage.setItem('language', lng)
  document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr'
  document.documentElement.lang = lng
})

const dir = i18n.language === 'ar' ? 'rtl' : 'ltr'
document.documentElement.dir = dir
document.documentElement.lang = i18n.language

export default i18n
