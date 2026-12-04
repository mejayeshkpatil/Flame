import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../services/api'
import { Business, MenuCategory, MenuItem } from '../types'
import {
  Flame, ShoppingBag, Bell, Clock, ChefHat, MapPin, Star,
  GraduationCap, CreditCard, Phone, ArrowRight, Sparkles, UtensilsCrossed,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useCart } from '../store/CartContext'

const GOOGLE_REVIEW_URL = 'https://share.google/L0aFxDnqRH7RYVSm7'

const CATEGORY_PHOTOS: Record<string, string> = {
  'Loaded Boxes': '/images/cat-loaded-box.jpg',
  'Doner Kebabs': '/images/cat-doner.jpg',
  'Flame Grills': '/images/cat-grills.jpg',
  'Burgers': '/images/cat-burgers.jpg',
  'Pizza': '/images/cat-pizza.jpg',
  'Wraps': '/images/cat-wraps.jpg',
  'Fried Chicken': '/images/cat-chicken.jpg',
  'Chips & Sides': '/images/cat-chips.jpg',
  'Kids Loaded Boxes': '/images/cat-kids.jpg',
}

export default function ConsumerHomePage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const urlBusinessId = searchParams.get('businessId') || ''
  const tableId = searchParams.get('tableId')
  const tableNumber = searchParams.get('table')
  const studentQr = searchParams.get('studentQr')
  const { setStudentPass, addItem, itemCount, setBusinessId: setCartBizId, setTableId } = useCart()

  const [businessId, setBusinessId] = useState(urlBusinessId)
  const [business, setBusiness] = useState<Business | null>(null)
  const [categories, setCategories] = useState<MenuCategory[]>([])

  useEffect(() => {
    if (tableId) setTableId(tableId)
  }, [tableId, setTableId])

  useEffect(() => {
    if (studentQr) {
      api.verifyStudentQr(studentQr, businessId || undefined)
        .then((res) => {
          if (res.valid && res.student) {
            setStudentPass(res.student)
            toast.success(`Student Pass Active: ${res.student.discountPercent}% OFF`)
          }
        })
        .catch(() => {})
    }
  }, [studentQr, businessId])

  useEffect(() => {
    if (urlBusinessId) {
      setBusinessId(urlBusinessId)
      setCartBizId(urlBusinessId)
      return
    }
    fetch('/api/settings/public')
      .then(r => r.json())
      .then(b => {
        if (b?.id) {
          setBusinessId(b.id)
          setCartBizId(b.id)
          setBusiness(b)
        }
      })
      .catch(() => {})
  }, [urlBusinessId])

  useEffect(() => {
    if (!businessId) return
    api.getCategories(businessId).then(setCategories).catch(() => {})
    fetch(`/api/settings/public/${businessId}`)
      .then(r => r.json())
      .then(setBusiness)
      .catch(() => {})
  }, [businessId])

  const signatureItems: MenuItem[] = categories
    .flatMap(c => c.items)
    .filter(i => i.isAvailable)
    .slice(0, 6)

  const handleCallWaiter = async () => {
    try {
      await fetch('/api/orders/call-waiter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableId, businessId, message: 'Customer requested assistance' }),
      })
      toast.success('Waiter has been notified!')
    } catch {
      toast.error('Could not reach waiter')
    }
  }

  const goMenu = (categoryName?: string) => {
    const params = new URLSearchParams()
    if (businessId) params.set('businessId', businessId)
    if (tableId) params.set('tableId', tableId)
    if (tableNumber) params.set('table', tableNumber)
    if (categoryName) params.set('category', categoryName)
    navigate(`/menu?${params.toString()}`)
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white" dir="ltr">
      {/* Top Brand Navigation */}
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-xl border-b border-red-900/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/')}>
            <img
              src="/images/flame-logo.jpg"
              alt="Flame Kebab House"
              className="w-11 h-11 rounded-full object-cover border-2 border-orange-500 shadow-lg shadow-orange-500/20"
            />
            <div>
              <span className="font-black text-base sm:text-lg tracking-tight text-white block leading-none">
                FLAME KEBAB HOUSE
              </span>
              <span className="text-[11px] text-orange-400 font-medium">
                11 Wind Street, Swansea · Fresh. Tasty. Flame.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => navigate(`/student-pass${businessId ? `?businessId=${businessId}` : ''}`)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-all"
            >
              <GraduationCap size={15} /> Student 15% Off
            </button>
            <button
              onClick={() => goMenu()}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white text-xs sm:text-sm font-bold shadow-lg shadow-orange-600/25 transition-all active:scale-95 flex items-center gap-1.5"
            >
              <ShoppingBag size={16} />
              Order {itemCount > 0 ? `(${itemCount})` : 'Now'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Chalkboard Flame Banner */}
      <section className="relative overflow-hidden border-b border-zinc-800">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35 scale-105"
          style={{ backgroundImage: "url('/images/flame-hero-banner.webp')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/85 to-zinc-950/60" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-zinc-950/60" />

        {/* Subtle glowing embers */}
        <div className="absolute top-12 right-16 w-44 h-44 bg-orange-600/20 rounded-full blur-3xl animate-ember pointer-events-none" />
        <div className="absolute bottom-8 left-12 w-56 h-56 bg-red-600/15 rounded-full blur-3xl animate-ember pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-20 grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-6 animate-slide-up">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-bold">
                <Flame size={14} className="text-orange-400" />
                OPEN FLAME CHARCOAL GRILL
              </span>
              {tableNumber && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                  <MapPin size={13} /> Seated at Table {tableNumber}
                </span>
              )}
            </div>

            <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.05]">
              REAL FLAVOR.{' '}
              <span className="bg-gradient-to-r from-orange-400 via-red-500 to-amber-400 bg-clip-text text-transparent">
                REAL KEBAB.
              </span>{' '}
              REAL FOOD.
            </h1>

            <p className="text-zinc-300 text-base sm:text-lg max-w-xl leading-relaxed">
              Freshly carved rotisserie doner, oak-fired shish grills, smashed beef burgers, stone-baked pizzas, and our famous Loaded Boxes — grilled fresh to order on Wind Street, Swansea.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={() => goMenu()}
                className="px-7 py-4 rounded-2xl bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 text-white font-extrabold text-base shadow-xl animate-flame-glow transition-all active:scale-95 flex items-center gap-2"
              >
                <UtensilsCrossed size={20} />
                Explore Menu & Order
                <ArrowRight size={18} />
              </button>

              <button
                onClick={() => navigate(`/student-pass${businessId ? `?businessId=${businessId}` : ''}`)}
                className="px-6 py-4 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 font-bold text-base transition-all active:scale-95 flex items-center gap-2"
              >
                <GraduationCap size={20} />
                Student 15% QR Pass
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-zinc-400">
              <span className="flex items-center gap-1.5">
                <MapPin size={14} className="text-orange-400" /> 11 Wind Street, Swansea SA1 1DP
              </span>
              <span className="flex items-center gap-1.5">
                <Phone size={14} className="text-orange-400" /> 01792 123456
              </span>
            </div>
          </div>

          {/* Right Hero Featured Showcase Card */}
          <div className="relative hidden lg:block animate-fade-in">
            <div className="relative rounded-3xl overflow-hidden border-2 border-orange-500/30 shadow-2xl shadow-orange-950/60 group">
              <img
                src="/images/cat-loaded-box.jpg"
                alt="Flame Loaded Box"
                className="w-full h-[380px] object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between">
                <div>
                  <span className="px-2.5 py-1 rounded-full bg-orange-500 text-white text-[11px] font-black uppercase">
                    Most Ordered
                  </span>
                  <h3 className="text-2xl font-black text-white mt-2">Flame Loaded Boxes</h3>
                  <p className="text-xs text-zinc-300">Smash Burgers · Doner · Chicken Strips · Cheesy Chips</p>
                </div>
                <button
                  onClick={() => goMenu('Loaded Boxes')}
                  className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 font-extrabold text-sm hover:bg-orange-400 hover:text-white transition-colors"
                >
                  From £13.50
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mouth-Watering Category Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-orange-400">Fresh From The Fire</span>
            <h2 className="text-2xl sm:text-3xl font-black mt-1">Browse Our Menu</h2>
          </div>
          <button
            onClick={() => goMenu()}
            className="text-sm font-bold text-orange-400 hover:text-orange-300 flex items-center gap-1"
          >
            Full Menu <ArrowRight size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories.map((cat, i) => {
            const img = CATEGORY_PHOTOS[cat.name] || '/images/cat-doner.jpg'
            return (
              <button
                key={cat.id}
                onClick={() => goMenu(cat.name)}
                className="group relative rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 hover:border-orange-500/60 transition-all duration-300 text-left shadow-lg hover:-translate-y-1 animate-card-enter"
                style={{ animationDelay: `${i * 0.04}s` }}
              >
                <div className="aspect-[4/3] overflow-hidden">
                  <img
                    src={img}
                    alt={cat.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3">
                  <p className="font-black text-base text-white group-hover:text-orange-300 transition-colors">
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-zinc-300">{cat.items?.length || 0} items</p>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Signature Favorites */}
      {signatureItems.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
          <div className="flex items-center justify-between mb-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-red-400 flex items-center gap-1">
                <Sparkles size={13} /> Flame Signatures
              </span>
              <h2 className="text-2xl sm:text-3xl font-black mt-1">Craving-Worthy Favorites</h2>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {signatureItems.map((item) => (
              <div
                key={item.id}
                className="group bg-zinc-900 rounded-2xl border border-zinc-800 hover:border-orange-500/40 overflow-hidden flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-orange-950/30"
              >
                <div className="relative h-48 overflow-hidden">
                  <img
                    src={item.image || '/images/cat-loaded-box.jpg'}
                    alt={item.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md text-amber-300 font-black text-sm border border-amber-500/30">
                    £{(item.discountPrice || item.price).toFixed(2)}
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="font-bold text-lg text-white">{item.name}</h3>
                    {item.description && (
                      <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">{item.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      if (item.modifiers?.length) {
                        goMenu()
                      } else {
                        addItem(item)
                        toast.success(`Added ${item.name} to order`)
                      }
                    }}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-bold text-sm transition-all active:scale-95"
                  >
                    {item.modifiers?.length ? 'Customize & Add' : '+ Quick Add'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Actions + Student Club + Google Review Card */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-14 grid lg:grid-cols-3 gap-6">
        {/* Student Membership Program */}
        <div className="rounded-3xl bg-gradient-to-br from-amber-500/15 via-orange-600/10 to-zinc-900 border border-amber-500/30 p-6 flex flex-col justify-between space-y-4">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center mb-4">
              <GraduationCap size={26} />
            </div>
            <h3 className="text-xl font-black">Swansea Student Club</h3>
            <p className="text-sm text-zinc-300 mt-2 leading-relaxed">
              Students get <strong>{business?.studentDiscountPercent ?? 15}% OFF</strong> every order! Generate your digital QR pass in 10 seconds and scan at checkout or in-store.
            </p>
          </div>
          <button
            onClick={() => navigate(`/student-pass${businessId ? `?businessId=${businessId}` : ''}`)}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-sm transition-all"
          >
            Claim My 15% Student QR
          </button>
        </div>

        {/* Table Service & Order Tracking */}
        <div className="rounded-3xl bg-zinc-900 border border-zinc-800 p-6 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-xl font-black">Dine-In & Live Tracking</h3>
            <p className="text-sm text-zinc-400 mt-1">Need a server at your table or checking on your grill order?</p>
            <div className="grid grid-cols-2 gap-3 mt-5">
              <button
                onClick={handleCallWaiter}
                className="p-4 rounded-2xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 flex flex-col items-center gap-2 transition-all"
              >
                <Bell size={22} className="text-orange-400" />
                <span className="text-xs font-bold">Call Waiter</span>
              </button>
              <button
                onClick={() => {
                  const num = prompt('Enter your Flame order number:')
                  if (num) navigate(`/order/${num}?businessId=${businessId}`)
                }}
                className="p-4 rounded-2xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 flex flex-col items-center gap-2 transition-all"
              >
                <Clock size={22} className="text-emerald-400" />
                <span className="text-xs font-bold">Track Order</span>
              </button>
            </div>
          </div>
          <div className="flex gap-2 pt-2 border-t border-zinc-800">
            <button
              onClick={() => navigate('/admin/pos')}
              className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5"
            >
              <CreditCard size={14} className="text-orange-400" /> Cashier Touch POS
            </button>
            <button
              onClick={() => navigate('/kitchen')}
              className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5"
            >
              <ChefHat size={14} className="text-orange-400" /> Kitchen Display
            </button>
          </div>
        </div>

        {/* Google 5-Star Review QR Card */}
        <div className="rounded-3xl bg-gradient-to-br from-red-950/60 via-zinc-900 to-zinc-900 border border-red-500/30 p-6 flex items-center gap-4">
          <div className="bg-white p-2.5 rounded-2xl shrink-0 shadow-lg">
            <QRCodeSVG value={GOOGLE_REVIEW_URL} size={108} level="M" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-0.5 text-amber-400">
              {[1, 2, 3, 4, 5].map(n => <Star key={n} size={14} fill="currentColor" />)}
            </div>
            <h3 className="font-black text-lg leading-tight">Enjoyed Your Meal?</h3>
            <p className="text-xs text-zinc-300">Scan or tap to leave Flame Kebab House a Google review!</p>
            <a
              href={GOOGLE_REVIEW_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors"
            >
              Leave a Review <ArrowRight size={13} />
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
