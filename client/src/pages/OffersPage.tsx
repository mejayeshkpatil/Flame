import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../services/api'
import { getSocket, joinBusinessRoom } from '../services/socket'
import { soundEngine } from '../services/soundEngine'
import SoundToggleButton from '../components/ui/SoundToggleButton'
import { useCart } from '../store/CartContext'
import { Offer } from '../types'
import { Flame, Tag, Copy, ArrowRight, Sparkles, GraduationCap, ShoppingBag, ShoppingCart, Home } from 'lucide-react'
import toast from 'react-hot-toast'

export default function OffersPage() {
  const navigate = useNavigate()
  const { itemCount, subtotal } = useCart()
  const [offers, setOffers] = useState<Offer[]>([])
  const [businessId, setBusinessId] = useState('')
  const [loading, setLoading] = useState(true)

  const loadOffers = (bizId?: string) => {
    api.getPublicOffers(bizId)
      .then((data: Offer[]) => {
        setOffers(data)
        if (!bizId && data[0]?.businessId) setBusinessId(data[0].businessId)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetch('/api/settings/public')
      .then(r => r.json())
      .then(b => {
        if (b?.id) {
          setBusinessId(b.id)
          localStorage.setItem('businessId', b.id)
          joinBusinessRoom(b.id)
          loadOffers(b.id)
        } else {
          loadOffers()
        }
      })
      .catch(() => loadOffers())

    const socket = getSocket()
    const handleRefresh = () => loadOffers()
    socket.on('offers:updated', handleRefresh)
    return () => { socket.off('offers:updated', handleRefresh) }
  }, [])

  const applyAndOrder = (promoCode?: string | null) => {
    if (promoCode) {
      localStorage.setItem('flame_pending_promo', promoCode)
      soundEngine.play('studentSuccess')
      toast.success(`Offer ${promoCode} saved for checkout!`)
    }
    navigate(`/menu${businessId ? `?businessId=${businessId}` : ''}`)
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white" dir="ltr">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-xl border-b border-red-900/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/')}>
            <img src="/images/flame-logo.png" alt="Flame Kebab House" className="w-10 h-10 object-contain" />
            <div>
              <span className="font-black text-base tracking-tight block leading-none">FLAME KEBAB HOUSE</span>
              <span className="text-[11px] text-orange-400 font-semibold">Hot Deals & Student Perks</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <SoundToggleButton compact />
            <button onClick={() => navigate('/')} className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 border border-zinc-800">
              <Home size={14} /> Home
            </button>
            <button
              onClick={() => navigate('/cart' + window.location.search)}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-orange-500/45 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5"
            >
              <ShoppingCart size={15} className="text-orange-400" />
              <span>Basket{itemCount > 0 ? ` (${itemCount})` : ''}</span>
              {itemCount > 0 && <span className="text-amber-300">· £{subtotal.toFixed(2)}</span>}
            </button>
            <button onClick={() => navigate('/menu')} className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5">
              <ShoppingBag size={15} /> Menu
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-zinc-800 py-14 px-4 sm:px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-red-950/60 via-zinc-950 to-orange-950/40" />
        <div className="relative max-w-5xl mx-auto text-center space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-300 text-xs font-bold uppercase tracking-wider">
            <Flame size={14} /> Live Swansea Deals
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Flame Kebab House{' '}
            <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">
              Exclusive Offers
            </span>
          </h1>
          <p className="text-zinc-300 max-w-2xl mx-auto text-sm sm:text-base">
            Updated daily at 11 Wind Street, Swansea. Tap any deal to copy its code or apply it straight into your checkout!
          </p>
        </div>
      </section>

      {/* Offers Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {offers.map((offer, idx) => (
              <article
                key={offer.id}
                className="group bg-zinc-900 border border-zinc-800 hover:border-orange-500/60 rounded-3xl overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 shadow-xl animate-slide-up"
                style={{ animationDelay: `${idx * 0.05}s` }}
              >
                <div className="relative h-44 overflow-hidden">
                  <img
                    src={offer.image || '/images/cat-loaded-box.jpg'}
                    alt={offer.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-black/30 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-3 py-1 rounded-full bg-gradient-to-r from-red-600 to-orange-500 text-white text-xs font-black shadow">
                      {offer.badge || (offer.discountType === 'FIXED' ? `Â£${offer.discountValue.toFixed(2)} OFF` : `${offer.discountValue}% OFF`)}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h2 className="text-xl font-black text-white">{offer.title}</h2>
                    {offer.subtitle && (
                      <p className="text-xs text-amber-400 font-bold mt-1">{offer.subtitle}</p>
                    )}
                    {offer.description && (
                      <p className="text-xs text-zinc-400 mt-2 leading-relaxed">{offer.description}</p>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-zinc-800">
                    {offer.promoCode && (
                      <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2">
                        <span className="text-xs text-zinc-400 flex items-center gap-1.5">
                          <Tag size={13} className="text-orange-400" /> Code:
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-sm text-amber-300">{offer.promoCode}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(offer.promoCode!)
                              toast.success(`Copied ${offer.promoCode}`)
                            }}
                            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                            title="Copy code"
                          >
                            <Copy size={13} />
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      onClick={() => applyAndOrder(offer.promoCode)}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition-all active:scale-95"
                    >
                      <Sparkles size={15} /> Claim Offer & Browse Menu <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </article>
            ))}

            {/* Permanent Student 15% Off Card */}
            <article className="bg-gradient-to-br from-amber-500/20 via-orange-600/15 to-zinc-900 border-2 border-amber-500/40 rounded-3xl p-6 flex flex-col justify-between space-y-5">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-4">
                  <GraduationCap size={26} />
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-500 text-zinc-950 text-xs font-black">STUDENT CLUB</span>
                <h2 className="text-2xl font-black text-white mt-3">15% OFF Every Order</h2>
                <p className="text-sm text-zinc-300 mt-2 leading-relaxed">
                  Swansea University & UWTSD students get a personal Flame Student QR Pass valid both online and on the Wind St touchscreen counter!
                </p>
              </div>
              <button
                onClick={() => navigate(`/student-pass${businessId ? `?businessId=${businessId}` : ''}`)}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-sm"
              >
                Get Free Student QR Pass
              </button>
            </article>
          </div>
        )}
      </main>
    </div>
  )
}
