import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../services/api'
import { soundEngine } from '../services/soundEngine'
import SoundToggleButton from '../components/ui/SoundToggleButton'
import { useCart } from '../store/CartContext'
import { StudentMember } from '../types'
import {
  Flame, GraduationCap, QrCode, ArrowLeft, Sparkles, CheckCircle2,
  Copy, ShoppingBag, Search, School, Phone, User, Mail,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function StudentPassPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const businessIdParam = searchParams.get('businessId') || ''
  const codeParam = searchParams.get('code') || ''
  const { setStudentPass, setBusinessId } = useCart()

  const [config, setConfig] = useState<{
    businessId: string
    businessName: string
    enabled: boolean
    discountPercent: number
  } | null>(null)
  const [activePass, setActivePass] = useState<StudentMember | null>(null)
  const [mode, setMode] = useState<'register' | 'lookup'>(codeParam ? 'lookup' : 'register')
  const [lookupCode, setLookupCode] = useState(codeParam)
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    fullName: '',
    studentIdNumber: '',
    university: '',
    phone: '',
    email: '',
  })

  useEffect(() => {
    api.getStudentPublicConfig(businessIdParam || undefined)
      .then((cfg) => {
        setConfig(cfg)
        if (cfg.businessId) setBusinessId(cfg.businessId)
      })
      .catch(() => {})
  }, [businessIdParam])

  useEffect(() => {
    if (codeParam) {
      handleVerify(codeParam)
    }
  }, [codeParam])

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const student = await api.registerStudentMember({
        businessId: config?.businessId || businessIdParam || undefined,
        ...form,
      })
      setActivePass(student)
      setStudentPass(student)
      soundEngine.play('studentSuccess')
      toast.success('Flame Student QR Pass issued!')
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Could not register student pass')
    } finally {
      setLoading(false)
    }
  }

  const handleVerify = async (codeToVerify: string) => {
    if (!codeToVerify.trim()) return
    setLoading(true)
    try {
      const res = await api.verifyStudentQr(codeToVerify.trim(), config?.businessId || businessIdParam || undefined)
      if (res.valid && res.student) {
        setActivePass(res.student)
        setStudentPass(res.student)
        soundEngine.play('studentSuccess')
        toast.success(`Student pass verified (${res.student.discountPercent}% off)!`)
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Student QR pass not found')
    } finally {
      setLoading(false)
    }
  }

  const qrMenuUrl = activePass
    ? `${window.location.origin}/menu?${config?.businessId ? `businessId=${config.businessId}&` : ''}studentQr=${activePass.qrToken}`
    : ''

  return (
    <div className="min-h-screen bg-gradient-to-b from-surface-950 via-surface-900 to-surface-950 text-white pb-16">
      {/* Header */}
      <div className="max-w-lg mx-auto px-5 pt-6 pb-4 flex items-center justify-between">
        <button
          onClick={() => navigate('/')}
          className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex items-center gap-2">
          <img src="/images/flame-logo.png" alt="Flame Kebab House" className="w-8 h-8 object-contain" />
          <span className="font-black tracking-tight">Flame Student Club</span>
        </div>
        <SoundToggleButton compact />
      </div>

      <div className="max-w-lg mx-auto px-5 space-y-6">
        {/* Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-br from-orange-500 via-red-600 to-amber-600 p-6 shadow-2xl shadow-orange-500/20">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <GraduationCap size={26} className="text-white" />
            </div>
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold bg-white/20 px-2.5 py-0.5 rounded-full">
                {config?.discountPercent ?? 15}% Student Discount
              </span>
              <h1 className="text-2xl font-bold mt-1">Student Membership QR</h1>
            </div>
          </div>
          <p className="text-sm text-white/90 leading-relaxed">
            Get your digital Flame Student QR card. Scan it at checkout or show it to the cashier to automatically get{' '}
            <strong>{config?.discountPercent ?? 15}% off</strong> every meal.
          </p>
        </div>

        {/* Active Pass Card */}
        {activePass ? (
          <div className="rounded-3xl bg-white text-surface-900 p-6 shadow-2xl space-y-5 animate-scale-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="text-orange-500" size={22} />
                <span className="font-extrabold text-lg">FLAME STUDENT PASS</span>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1">
                <CheckCircle2 size={14} />
                {activePass.discountPercent}% OFF
              </span>
            </div>

            <div className="flex flex-col items-center bg-surface-50 rounded-2xl p-6 border border-surface-100">
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-surface-100">
                <QRCodeSVG value={qrMenuUrl} size={180} level="M" />
              </div>
              <p className="mt-3 font-mono font-bold text-base tracking-wider text-orange-600">
                {activePass.qrToken}
              </p>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(activePass.qrToken)
                  toast.success('QR code copied!')
                }}
                className="mt-2 text-xs text-surface-500 hover:text-surface-800 flex items-center gap-1"
              >
                <Copy size={12} /> Copy Membership Code
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm bg-surface-50 rounded-2xl p-4">
              <div>
                <p className="text-xs text-surface-400">Student</p>
                <p className="font-bold text-surface-800">{activePass.fullName}</p>
              </div>
              <div>
                <p className="text-xs text-surface-400">Student ID</p>
                <p className="font-bold text-surface-800">{activePass.studentIdNumber}</p>
              </div>
              <div>
                <p className="text-xs text-surface-400">University</p>
                <p className="font-medium text-surface-700">{activePass.university || 'Verified Student'}</p>
              </div>
              <div>
                <p className="text-xs text-surface-400">Total Saved</p>
                <p className="font-bold text-emerald-600">Â£{(activePass.totalSaved || 0).toFixed(2)}</p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => navigate(`/menu?${config?.businessId ? `businessId=${config.businessId}&` : ''}studentQr=${activePass.qrToken}`)}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white font-bold flex items-center justify-center gap-2 shadow-lg shadow-orange-500/25"
              >
                <ShoppingBag size={18} />
                Order Now with {activePass.discountPercent}% Discount
              </button>
              <button
                onClick={() => setActivePass(null)}
                className="w-full py-2.5 rounded-xl text-sm text-surface-500 hover:bg-surface-100"
              >
                Switch / Register Another Pass
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-white/5 backdrop-blur-xl border border-white/10 p-6 space-y-5">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-white/5">
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  mode === 'register' ? 'bg-orange-500 text-white shadow' : 'text-surface-300 hover:text-white'
                }`}
              >
                Get Student QR Pass
              </button>
              <button
                type="button"
                onClick={() => setMode('lookup')}
                className={`py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  mode === 'lookup' ? 'bg-orange-500 text-white shadow' : 'text-surface-300 hover:text-white'
                }`}
              >
                Verify Existing Pass
              </button>
            </div>

            {mode === 'register' ? (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="block text-xs text-surface-300 mb-1.5">Full Name *</label>
                  <div className="relative">
                    <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" />
                    <input
                      required
                      value={form.fullName}
                      onChange={e => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Alex Rivera"
                      className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-surface-300 mb-1.5">Student ID *</label>
                    <input
                      required
                      value={form.studentIdNumber}
                      onChange={e => setForm({ ...form, studentIdNumber: e.target.value })}
                      placeholder="STU-2026-001"
                      className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-3.5 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-surface-300 mb-1.5">Phone *</label>
                    <div className="relative">
                      <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
                      <input
                        required
                        value={form.phone}
                        onChange={e => setForm({ ...form, phone: e.target.value })}
                        placeholder="555-0199"
                        className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-9 pr-3 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-surface-300 mb-1.5">University / College</label>
                  <div className="relative">
                    <School size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" />
                    <input
                      value={form.university}
                      onChange={e => setForm({ ...form, university: e.target.value })}
                      placeholder="Metro State University"
                      className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-surface-300 mb-1.5">Student Email</label>
                  <div className="relative">
                    <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" />
                    <input
                      type="email"
                      value={form.email}
                      onChange={e => setForm({ ...form, email: e.target.value })}
                      placeholder="you@university.edu"
                      className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 font-bold text-white flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20"
                >
                  <QrCode size={18} />
                  {loading ? 'Generating Pass...' : 'Generate My Student QR Pass'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-surface-300 mb-1.5">Enter Student QR Code</label>
                  <div className="flex gap-2">
                    <input
                      value={lookupCode}
                      onChange={e => setLookupCode(e.target.value)}
                      placeholder="FLAME-STU-DEMO1"
                      className="flex-1 bg-white/5 border border-white/10 rounded-xl py-3 px-4 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-orange-500 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleVerify(lookupCode)}
                      disabled={loading}
                      className="px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm flex items-center gap-1.5"
                    >
                      <Search size={16} />
                      Verify
                    </button>
                  </div>
                </div>
                <div className="pt-2 border-t border-white/10">
                  <p className="text-xs text-surface-400 mb-2 flex items-center gap-1.5">
                    <Sparkles size={13} className="text-orange-400" />
                    Try demo student passes:
                  </p>
                  <div className="flex gap-2">
                    {['FLAME-STU-DEMO1', 'FLAME-STU-DEMO2'].map((demo) => (
                      <button
                        key={demo}
                        type="button"
                        onClick={() => {
                          setLookupCode(demo)
                          handleVerify(demo)
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-orange-500/30 text-xs font-mono"
                      >
                        {demo}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
