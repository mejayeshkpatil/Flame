import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import { Save } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from '../../i18n/useTranslation'

export default function SettingsPage() {
  const { t } = useTranslation()
  const { business, user } = useAuthStore()
  const [loading, setLoading] = useState(false)

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    const form = new FormData(e.currentTarget)
    const data = {
      name: form.get('name'),
      nameAr: form.get('name'),
      taxRate: parseFloat(form.get('taxRate') as string) || 0,
      serviceChargeRate: parseFloat(form.get('serviceChargeRate') as string) || 0,
      currency: form.get('currency'),
      wifiDuration: parseInt(form.get('wifiDuration') as string) || 120,
      wifiVoucherEnabled: form.get('wifiVoucherEnabled') === 'on',
      autoPrintOrders: form.get('autoPrintOrders') === 'on',
      kitchenDisplayEnabled: form.get('kitchenDisplayEnabled') === 'on',
      studentProgramEnabled: form.get('studentProgramEnabled') === 'on',
      studentDiscountPercent: parseFloat(form.get('studentDiscountPercent') as string) || 15,
    }
    try {
      await api.updateSettings(data)
      toast.success('Settings saved')
      window.location.reload()
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6 text-white">
      <div className="flex items-center gap-3">
        <img src="/images/flame-logo.png" alt="Flame" className="w-12 h-12 object-contain" />
        <div>
          <h1 className="text-2xl font-bold">{t('settings.title')}</h1>
          <p className="text-zinc-400 text-sm">{t('settings.subtitle')}</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Business Info */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4 text-white">{t('settings.business_info')}</h2>
          <div>
            <label className="block text-sm font-medium mb-1 text-zinc-300">Restaurant Name</label>
            <input name="name" defaultValue={business?.name || 'Flame Kebab House'} className="input-field" />
          </div>
        </div>

        {/* Financial */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4 text-white">{t('settings.financial')}</h2>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">{t('settings.tax_rate')}</label>
              <input name="taxRate" type="number" step="0.1" defaultValue={business?.taxRate ?? 0} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">{t('settings.service_charge')}</label>
              <input name="serviceChargeRate" type="number" step="0.1" defaultValue={business?.serviceChargeRate ?? 0} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">{t('settings.currency')}</label>
              <select name="currency" defaultValue={business?.currency || 'GBP'} className="input-field">
                <option value="GBP">GBP (£)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>
        </div>

        {/* WiFi */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4">{t('settings.wifi')}</h2>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('settings.wifi_duration')}</label>
                <input name="wifiDuration" type="number" defaultValue={business?.wifiDuration || 120} className="input-field" />
              </div>
            </div>
            <label className="flex items-center gap-3">
              <input name="wifiVoucherEnabled" type="checkbox" defaultChecked={business?.wifiVoucherEnabled} className="w-5 h-5 rounded border-gray-300 text-primary-600" />
              <span className="text-sm">{t('settings.wifi_voucher')}</span>
            </label>
          </div>
        </div>

        {/* System */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4">{t('settings.system')}</h2>
          <div className="space-y-3">
            <label className="flex items-center gap-3">
              <input name="kitchenDisplayEnabled" type="checkbox" defaultChecked={business?.kitchenDisplayEnabled} className="w-5 h-5 rounded border-gray-300 text-primary-600" />
              <span className="text-sm">{t('settings.kitchen_display')}</span>
            </label>
            <label className="flex items-center gap-3">
              <input name="autoPrintOrders" type="checkbox" defaultChecked={business?.autoPrintOrders} className="w-5 h-5 rounded border-gray-300 text-primary-600" />
              <span className="text-sm">{t('settings.auto_print')}</span>
            </label>
          </div>
        </div>

        {/* Student Membership Program */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4">Student Membership QR Program</h2>
          <div className="space-y-4">
            <label className="flex items-center gap-3">
              <input name="studentProgramEnabled" type="checkbox" defaultChecked={business?.studentProgramEnabled ?? true} className="w-5 h-5 rounded border-gray-300 text-orange-600" />
              <span className="text-sm">Enable Student QR Discount Program</span>
            </label>
            <div className="max-w-xs">
              <label className="block text-sm font-medium mb-1">Default Student Discount (%)</label>
              <input name="studentDiscountPercent" type="number" step="0.5" min="0" max="100" defaultValue={business?.studentDiscountPercent ?? 15} className="input-field" />
            </div>
          </div>
        </div>

        {/* Business Info - Public */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4">{t('settings.business_info')}</h2>
          <p className="text-sm text-zinc-400 mb-3">{t('settings.business_public_desc')}</p>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
            <div>
              <span className="text-xs text-gray-400">{t('settings.customer_menu_link')}</span>
              <div className="flex gap-2 mt-1">
                <input readOnly value={`${window.location.origin}/menu?businessId=${business?.id}`} className="input-field text-xs flex-1" dir="ltr" onClick={e => (e.target as HTMLInputElement).select()} />
                <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/menu?businessId=${business?.id}`); toast.success(t('copied')) }} className="px-3 py-2 bg-primary-50 text-primary-600 rounded-xl text-sm hover:bg-primary-100">{t('copy')}</button>
              </div>
            </div>
            <div>
              <span className="text-xs text-gray-400">{t('settings.customer_home_link')}</span>
              <div className="flex gap-2 mt-1">
                <input readOnly value={`${window.location.origin}/consumer?businessId=${business?.id}`} className="input-field text-xs flex-1" dir="ltr" onClick={e => (e.target as HTMLInputElement).select()} />
                <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/consumer?businessId=${business?.id}`); toast.success(t('copied')) }} className="px-3 py-2 bg-primary-50 text-primary-600 rounded-xl text-sm hover:bg-primary-100">{t('copy')}</button>
              </div>
            </div>
          </div>
        </div>

        {/* Admin Info */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4">{t('settings.admin_info')}</h2>
          <p className="text-sm text-zinc-400">{t('settings.manager')}: {user?.name} ({user?.email})</p>
          <p className="text-sm text-zinc-400">{t('settings.business_id')}: <span dir="ltr" className="font-mono text-xs">{business?.id}</span></p>
          <button type="button" onClick={() => { navigator.clipboard.writeText(business?.id || ''); toast.success(t('copied')) }} className="mt-2 text-xs px-3 py-1.5 bg-zinc-800 text-zinc-200 rounded-lg hover:bg-zinc-700">{t('copy')}</button>
        </div>

        <button type="submit" disabled={loading} className="btn-primary flex items-center justify-center gap-2">
          {loading ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Save size={20} />}
          {loading ? t('loading') : t('settings.save')}
        </button>
      </form>
    </div>
  )
}
