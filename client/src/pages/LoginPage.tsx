import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { soundEngine } from '../services/soundEngine'
import toast from 'react-hot-toast'
import { Eye, EyeOff, LogIn, Lock, Mail, Sparkles, Delete, KeyRound } from 'lucide-react'

export default function LoginPage() {
  const [authTab, setAuthTab] = useState<'email' | 'pin'>('email')
  const [email, setEmail] = useState('admin@flame.rest')
  const [password, setPassword] = useState('admin123')
  const [pin, setPin] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const { login, loginWithPin } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()

  const from = (location.state as any)?.from?.pathname || '/admin/pos'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      toast.error('Please enter your email and password')
      return
    }
    setLoading(true)
    try {
      await login(email.trim(), password)
      soundEngine.play('studentSuccess')
      toast.success('Signed in to Flame Staff Portal')
      navigate(from, { replace: true })
    } catch (err: any) {
      soundEngine.play('error')
      toast.error(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const handlePinSubmit = async (overridePin?: string) => {
    const code = overridePin || pin
    if (code.length < 4) return
    setLoading(true)
    try {
      await loginWithPin(code)
      soundEngine.play('studentSuccess')
      toast.success('PIN unlocked!')
      setPin('')
      navigate(from, { replace: true })
    } catch (err: any) {
      soundEngine.play('error')
      toast.error(err.message || 'Invalid PIN')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-5" dir="ltr">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-orange-500/15 rounded-full blur-3xl animate-ember" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-red-600/15 rounded-full blur-3xl animate-ember" />
      </div>

      <div className="w-full max-w-md relative">
        <div className="text-center mb-6">
          <img
            src="/images/flame-logo.png"
            alt="Flame Kebab House"
            className="w-24 h-24 mx-auto mb-4 object-contain shadow-2xl shadow-orange-600/20"
          />
          <h1 className="text-3xl font-black tracking-tight">FLAME KEBAB HOUSE</h1>
          <p className="text-orange-400 text-xs font-bold uppercase tracking-widest mt-1">
            11 Wind Street, Swansea Â· Staff POS & Kitchen Portal
          </p>
        </div>

        <div className="bg-zinc-900/95 backdrop-blur-xl rounded-3xl p-6 sm:p-8 border border-zinc-800 shadow-2xl space-y-6">
          <div className="grid grid-cols-2 gap-1.5 bg-zinc-950 p-1 rounded-2xl border border-zinc-800">
            <button
              type="button"
              onClick={() => setAuthTab('email')}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                authTab === 'email' ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Mail size={14} /> Email Login
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('pin')}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                authTab === 'pin' ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <KeyRound size={14} /> Touch PIN Pad
            </button>
          </div>

          {authTab === 'email' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-300 mb-1.5 block font-semibold">Staff Email</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3.5 pl-11 pr-4 text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500 text-sm"
                    placeholder="admin@flame.rest"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-zinc-300 mb-1.5 block font-semibold">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3.5 pl-11 pr-11 text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500 text-sm"
                    placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 p-1"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 disabled:opacity-50 text-white font-black py-3.5 rounded-2xl transition-all active:scale-[0.98] shadow-lg flex items-center justify-center gap-2"
              >
                <LogIn size={18} /> {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl py-3 text-center font-mono text-2xl tracking-[0.4em] text-amber-400 min-h-[52px] flex items-center justify-center">
                {pin ? 'â€¢'.repeat(pin.length) : <span className="text-xs tracking-normal text-zinc-500">Enter 4-digit PIN</span>}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'BS'].map(k => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      soundEngine.play('tap')
                      if (k === 'C') setPin('')
                      else if (k === 'BS') setPin(p => p.slice(0, -1))
                      else setPin(p => (p.length < 6 ? p + k : p))
                    }}
                    className="py-3.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 font-bold text-lg active:scale-95 flex items-center justify-center"
                  >
                    {k === 'BS' ? <Delete size={18} /> : k}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handlePinSubmit()}
                disabled={loading || pin.length < 4}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-red-600 to-orange-500 font-black disabled:opacity-40"
              >
                {loading ? 'Unlocking...' : 'Unlock with PIN'}
              </button>
            </div>
          )}

          <div className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800 space-y-2 text-xs">
            <p className="text-zinc-400 font-semibold flex items-center gap-1.5">
              <Sparkles size={12} className="text-amber-400" /> Quick Staff Access (1-Click):
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => { setEmail('admin@flame.rest'); setPassword('admin123'); handlePinSubmit('1001') }}
                className="p-2 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-300 font-bold hover:bg-orange-500/25"
              >
                Admin Â· 1001
              </button>
              <button
                type="button"
                onClick={() => { setEmail('cashier@flame.rest'); setPassword('cashier123'); handlePinSubmit('2002') }}
                className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold hover:bg-emerald-500/25"
              >
                Cashier Â· 2002
              </button>
              <button
                type="button"
                onClick={() => { setEmail('chef@flame.rest'); setPassword('chef123'); handlePinSubmit('3003') }}
                className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold hover:bg-amber-500/25"
              >
                Chef Â· 3003
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
