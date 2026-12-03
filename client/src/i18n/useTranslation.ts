import { useTranslation as useI18nTranslation } from 'react-i18next'

export function pickLang(en?: string | null, ar?: string | null, language?: string): string {
  if (language === 'ar') return ar || en || ''
  return en || ar || ''
}

export function useTranslation() {
  const { t: i18nT, i18n } = useI18nTranslation()

  const t = (key: string): string => {
    return i18nT(key)
  }

  return {
    t,
    i18n,
    language: i18n.language,
    isRtl: i18n.language === 'ar',
    pick: (en?: string | null, ar?: string | null) => pickLang(en, ar, i18n.language),
  }
}
