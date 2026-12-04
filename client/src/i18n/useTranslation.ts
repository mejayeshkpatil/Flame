import { useTranslation as useI18nTranslation } from 'react-i18next'

export function pickLang(en?: string | null, _unused?: string | null): string {
  return en || ''
}

export function useTranslation() {
  const { t: i18nT, i18n } = useI18nTranslation()

  return {
    t: (key: string) => i18nT(key),
    i18n,
    language: 'en' as const,
    isRtl: false,
    pick: (en?: string | null, _unused?: string | null) => en || '',
  }
}
