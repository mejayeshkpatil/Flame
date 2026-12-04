import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../services/api'
import { Wifi, Smartphone, Clock, CheckCircle, AlertCircle, Shield, Signal } from 'lucide-react'
import { useTranslation } from '../i18n/useTranslation'
import toast from 'react-hot-toast'

export default function WiFiConnectPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const code = searchParams.get('code') || ''
  const [phoneNumber, setPhoneNumber] = useState('')
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState<any>(null)
  const [connected, setConnected] = useState(false)
  const [wifiInfo, setWifiInfo] = useState<any>(null)

  useEffect(() => {
    if (code) {
      api.getWifiInfo(code)
        .then(setInfo)
        .catch(() => toast.error(t('wifi.invalid_qr')))
    }
  }, [code])

  const handleConnect = async () => {
    if (!phoneNumber || phoneNumber.length < 8) {
      toast.error('Please enter a valid phone number')
      return
    }
    setLoading(true)
    try {
      const res = await api.connectWifi({ code, phoneNumber })
      setConnected(true)
      setWifiInfo(res.wifi)
      toast.success('Connected to Flame Guest WiFi!')
    } catch (err: any) {
      toast.error(err.message || 'Connection failed')
    } finally {
      setLoading(false)
    }
  }

  if (!code) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-5" dir="ltr">
        <div className="text-center text-white">
          <div className="w-20 h-20 rounded-3xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto mb-5">
            <AlertCircle className="w-10 h-10 text-red-400" />
          </div>
          <h1 className="text-2xl font-bold mb-2">{t('wifi.invalid_qr')}</h1>
          <p className="text-zinc-400">{t('wifi.invalid_qr_desc')}</p>
        </div>
      </div>
    )
  }

  if (connected && wifiInfo) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-5" dir="ltr">
        <div className="bg-zinc-900 rounded-3xl p-8 max-w-sm w-full border border-zinc-800 text-center animate-scale-in">
          <img src="/images/flame-logo.png" alt="Flame Kebab House" className="w-16 h-16 mx-auto mb-3 object-contain" />
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-1">{t('wifi.connect_page.connected')}</h1>
          <p className="text-zinc-400 mb-6">{t('wifi.connect_page.enjoy')} Flame Kebab House</p>

          <div className="bg-zinc-950 rounded-2xl p-4 border border-zinc-800 space-y-3 mb-5">
            <div className="flex items-center justify-between py-1">
              <span className="text-zinc-400 text-sm">Network SSID</span>
              <span className="font-semibold text-white">{wifiInfo.ssid}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-t border-zinc-800 pt-2">
              <span className="text-zinc-400 text-sm">Password</span>
              <span className="font-semibold font-mono text-amber-300 bg-orange-500/15 px-3 py-1 rounded-xl">{wifiInfo.password}</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 text-sm text-zinc-400 bg-zinc-950 rounded-2xl py-3 px-4 border border-zinc-800">
            <Clock size={16} className="text-orange-400" />
            <span>Session Duration: {info?.durationMinutes || 120} minutes</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-5" dir="ltr">
      <div className="bg-zinc-900 rounded-3xl p-8 max-w-sm w-full border border-zinc-800 shadow-2xl relative">
        <div className="text-center mb-6">
          <img src="/images/flame-logo.png" alt="Flame Kebab House" className="w-16 h-16 mx-auto mb-4" />
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-red-600 to-orange-500 flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Wifi className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-black text-white">{info?.business?.name || 'Flame Guest WiFi'}</h1>
          <p className="text-zinc-400 mt-2 text-sm leading-relaxed">
            {t('wifi.connect_page.desc')}
          </p>
          {info && (
            <div className="inline-flex items-center gap-2 mt-4 text-xs font-bold text-orange-300 bg-orange-500/15 py-2 px-4 rounded-2xl border border-orange-500/30">
              <Clock size={14} />
              <span>Free WiFi Session: {info.durationMinutes} mins</span>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2">{t('wifi.connect_page.phone')}</label>
            <div className="relative">
              <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={18} />
              <input
                type="tel"
                value={phoneNumber}
                onChange={e => setPhoneNumber(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3.5 pl-12 pr-4 text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                placeholder="07XXX XXXXXX"
              />
            </div>
          </div>

          <button
            onClick={handleConnect}
            disabled={loading}
            className="w-full bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 disabled:opacity-50 text-white font-bold py-3.5 rounded-2xl transition-all flex items-center justify-center gap-2"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Signal size={18} />
            )}
            {loading ? t('loading') : t('wifi.connect_page.connect')}
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 mt-6 text-xs text-zinc-500">
          <Shield size={12} />
          <span>Flame Kebab House Â· 11 Wind Street, Swansea</span>
        </div>
      </div>
    </div>
  )
}
