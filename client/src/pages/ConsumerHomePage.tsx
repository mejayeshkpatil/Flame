import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../services/api'
import { getSocket, joinBusinessRoom } from '../services/socket'
import { soundEngine } from '../services/soundEngine'
import SoundToggleButton from '../components/ui/SoundToggleButton'
import { Business, MenuCategory, MenuItem, Offer } from '../types'
import { useCart } from '../store/CartContext'
import {
  Flame, ShoppingBag, ShoppingCart, Bell, Clock, MapPin, Star,
  GraduationCap, Phone, ArrowRight, Sparkles, UtensilsCrossed,
  Tag, Copy, Search, Plus, Minus, Trash2, X, ShieldCheck, ChevronDown,
  Store, Package, Truck, Receipt, QrCode, ExternalLink, Timer,
} from 'lucide-react'
import toast from 'react-hot-toast'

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

const OPENING_HOURS = [
  { day: 'Mon, Tue, Thu, Sun', hours: '8:00 PM â€“ 3:20 AM' },
  { day: 'Wednesday & Friday', hours: '7:00 PM â€“ 3:20 AM' },
  { day: 'Saturday Late Night', hours: '6:00 PM â€“ 3:50 AM' },
]

const AEO_FAQS = [
  {
    q: 'Where is Flame Kebab House located in Swansea and when are you open?',
    a: 'Flame Kebab House is located at 11 Wind Street, Swansea SA1 1DP right in the heart of Swansea city centre. We open evenings until late: 8:00 PM â€“ 3:20 AM (Mon, Tue, Thu, Sun), 7:00 PM â€“ 3:20 AM (Wed & Fri), and 6:00 PM â€“ 3:50 AM on Saturdays.',
  },
  {
    q: 'Is all the food at Flame Kebab House 100% Halal?',
    a: 'Yes, all our lamb doner, chicken doner, shish charcoal grills, smashed beef patties, fried chicken, and pizza toppings are sourced from certified Halal suppliers and cooked fresh to order.',
  },
  {
    q: 'How does the 15% Flame Student Discount QR work?',
    a: 'Students at Swansea University, UWTSD, and Gower College can claim a free digital Student QR Pass at /student-pass in 10 seconds. Scan or enter your FLAME-STU code at checkout or show it at our Wind Street counter for an instant 15% discount.',
  },
  {
    q: 'Can I customize pizzas with Stuffed Crust, extra doner meat, or burger addons?',
    a: 'Yes! Every dish can be customized with extra toppings and stuffings including Mozzarella or Doner Stuffed Crusts, extra lamb/chicken doner portions, melted cheddar pours, crispy hash browns, turkey rashers, halloumi, and house chilli/garlic sauces.',
  },
  {
    q: 'Can I order directly for dine-in table service, collection, or Swansea delivery?',
    a: 'Yes, select any dish right here on the homepage or scan your table QR code to order for dine-in, collection from 11 Wind Street, or local Swansea delivery with live kitchen tracking.',
  },
]

export default function ConsumerHomePage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const urlBusinessId = searchParams.get('businessId') || ''
  const tableId = searchParams.get('tableId')
  const tableNumber = searchParams.get('table')
  const studentQr = searchParams.get('studentQr')

  const {
    items: cartItems,
    subtotal,
    itemCount,
    orderType,
    customerName,
    customerPhone,
    studentPass,
    setOrderType,
    setCustomerName,
    setCustomerPhone,
    setStudentPass,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart,
    setBusinessId: setCartBizId,
    setTableId,
  } = useCart()

  const [businessId, setBusinessId] = useState(urlBusinessId)
  const [business, setBusiness] = useState<Business | null>(null)
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [activeCategoryId, setActiveCategoryId] = useState<string>('')
  const [menuSearch, setMenuSearch] = useState('')

  // Addon & Stuffing Modal right on homepage
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null)
  const [selectedMods, setSelectedMods] = useState<Record<string, string[]>>({})
  const [itemNotes, setItemNotes] = useState('')

  // Same-Page Express Checkout Slide-over Drawer
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false)
  const [promoCodeInput, setPromoCodeInput] = useState('')
  const [appliedOffer, setAppliedOffer] = useState<Offer | null>(null)
  const [studentInput, setStudentInput] = useState('')
  const [placingOrder, setPlacingOrder] = useState(false)
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0)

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
          localStorage.setItem('businessId', b.id)
          setBusiness(b)
        }
      })
      .catch(() => {})
  }, [urlBusinessId])

  const loadLiveStoreData = (bizId: string) => {
    api.getCategories(bizId).then((cats: MenuCategory[]) => {
      setCategories(cats)
      if (!activeCategoryId && cats.length > 0) setActiveCategoryId(cats[0].id)
    }).catch(() => {})
    api.getPublicOffers(bizId).then(setOffers).catch(() => {})
    fetch(`/api/settings/public/${bizId}`)
      .then(r => r.json())
      .then(setBusiness)
      .catch(() => {})
  }

  useEffect(() => {
    if (!businessId) return
    loadLiveStoreData(businessId)

    const socket = getSocket(undefined, businessId)
    joinBusinessRoom(businessId)
    const refreshMenu = () => api.getCategories(businessId).then(setCategories).catch(() => {})
    const refreshOffers = () => api.getPublicOffers(businessId).then(setOffers).catch(() => {})
    socket.on('menu:updated', refreshMenu)
    socket.on('offers:updated', refreshOffers)
    return () => {
      socket.off('menu:updated', refreshMenu)
      socket.off('offers:updated', refreshOffers)
    }
  }, [businessId])

  const openCustomizer = (item: MenuItem) => {
    const defaults: Record<string, string[]> = {}
    for (const mod of item.modifiers || []) {
      if (mod.required && mod.options?.length > 0) {
        defaults[mod.id] = [mod.options[0].id]
      }
    }
    setCustomizingItem(item)
    setSelectedMods(defaults)
    setItemNotes('')
  }

  const handleQuickAddOrCustomize = (item: MenuItem) => {
    if (item.modifiers && item.modifiers.length > 0) {
      soundEngine.play('tap')
      openCustomizer(item)
    } else {
      soundEngine.play('cartAdd')
      addItem(item)
      toast.success(`Added ${item.name} to order!`)
    }
  }

  const getCustomPrice = () => {
    if (!customizingItem) return 0
    let extra = 0
    for (const [modId, optIds] of Object.entries(selectedMods)) {
      const mod = customizingItem.modifiers.find(m => m.id === modId)
      if (mod) {
        for (const optId of optIds) {
          const opt = mod.options.find(o => o.id === optId)
          if (opt) extra += opt.price
        }
      }
    }
    return (customizingItem.discountPrice || customizingItem.price) + extra
  }

  const confirmCustomItem = () => {
    if (!customizingItem) return
    for (const mod of customizingItem.modifiers || []) {
      if (mod.required && (!selectedMods[mod.id] || selectedMods[mod.id].length === 0)) {
        toast.error(`Please select ${mod.name}`)
        return
      }
    }
    soundEngine.play('cartAdd')
    addItem(customizingItem, 1, selectedMods, itemNotes)
    toast.success(`Added customized ${customizingItem.name}!`)
    setCustomizingItem(null)
  }

  const handleCallWaiter = async () => {
    try {
      await fetch('/api/orders/call-waiter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableId, businessId, message: 'Customer requested waiter assistance' }),
      })
      soundEngine.play('waiterBell')
      toast.success('Waiter notified!')
    } catch {
      toast.error('Could not reach waiter')
    }
  }

  const handleApplyPromo = async (codeArg?: string) => {
    const code = (codeArg ?? promoCodeInput).trim().toUpperCase()
    if (!code) return
    try {
      const res = await api.validateOffer(code, subtotal, businessId)
      if (res.valid && res.offer) {
        setAppliedOffer(res.offer)
        setStudentPass(null)
        setPromoCodeInput(code)
        soundEngine.play('studentSuccess')
        toast.success(`Offer ${code} active!`)
      }
    } catch (err: any) {
      soundEngine.play('error')
      toast.error(err?.response?.data?.error || 'Offer code invalid or minimum spend not met')
    }
  }

  const handleVerifyStudent = async (code: string) => {
    if (!code.trim()) return
    try {
      const res = await api.verifyStudentQr(code.trim(), businessId)
      if (res.valid && res.student) {
        setStudentPass(res.student)
        setAppliedOffer(null)
        setStudentInput(res.student.qrToken)
        soundEngine.play('studentSuccess')
        toast.success(`Student Pass Active (-${res.student.discountPercent}%)`)
      }
    } catch (err: any) {
      soundEngine.play('error')
      toast.error(err?.response?.data?.error || 'Invalid Student QR code')
    }
  }

  let drawerDiscount = 0
  if (studentPass) {
    drawerDiscount = Number(((subtotal * studentPass.discountPercent) / 100).toFixed(2))
  } else if (appliedOffer && subtotal >= appliedOffer.minOrder) {
    drawerDiscount =
      appliedOffer.discountType === 'FIXED'
        ? Number(Math.min(subtotal, appliedOffer.discountValue).toFixed(2))
        : Number(((subtotal * appliedOffer.discountValue) / 100).toFixed(2))
  }
  const drawerTotal = Number(Math.max(0, subtotal - drawerDiscount).toFixed(2))

  const handleExpressCheckout = async () => {
    if (!cartItems.length) return
    setPlacingOrder(true)
    try {
      const order = await api.createOrder({
        businessId,
        tableId,
        type: orderType,
        customerName: customerName || studentPass?.fullName || undefined,
        customerPhone: customerPhone || studentPass?.phone || undefined,
        studentQrToken: studentPass?.qrToken,
        promoCode: !studentPass && appliedOffer?.promoCode ? appliedOffer.promoCode : undefined,
        items: cartItems.map(c => ({
          menuItemId: c.menuItem.id,
          quantity: c.quantity,
          notes: c.notes,
          selectedModifiers: c.selectedModifiers,
        })),
      })
      clearCart()
      setAppliedOffer(null)
      setCartDrawerOpen(false)
      soundEngine.play('orderPlaced')
      toast.success(`Order #${order.orderNumber} fired to Flame Kitchen!`)
      navigate(`/order/${order.orderNumber}?businessId=${businessId}`)
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to place order')
    } finally {
      setPlacingOrder(false)
    }
  }

  const visibleMenuItems = menuSearch.trim()
    ? categories
        .flatMap(c => c.items)
        .filter(
          i =>
            i.isAvailable &&
            (i.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
              i.description?.toLowerCase().includes(menuSearch.toLowerCase()))
        )
    : categories.find(c => c.id === activeCategoryId)?.items.filter(i => i.isAvailable) || []

  const signatureItems: MenuItem[] = categories
    .flatMap(c => c.items)
    .filter(i => i.isAvailable)
    .slice(0, 6)

  return (
    <div className="min-h-screen bg-zinc-950 text-white overflow-x-hidden" dir="ltr">
      {/* Top Sticky Branded Header */}
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-xl border-b border-red-900/35">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <img
              src="/images/flame-logo.png"
              alt="Flame Kebab House Logo"
              className="w-11 h-11 object-contain shadow-lg shadow-orange-500/20"
            />
            <div>
              <span className="font-black text-base sm:text-lg tracking-tight text-white block leading-none">
                FLAME KEBAB HOUSE
              </span>
              <span className="text-[11px] text-orange-400 font-semibold">
                11 Wind Street, Swansea SA1 1DP
              </span>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-zinc-300">
            <a href="#menu-explorer" className="hover:text-orange-400 transition-colors">Menu</a>
            <a href="#offers-section" className="hover:text-orange-400 transition-colors">Offers</a>
            <a href="#about-wind-street" className="hover:text-orange-400 transition-colors">Hours &amp; Location</a>
            <a href="#faq-section" className="hover:text-orange-400 transition-colors">FAQ</a>
            <button onClick={() => navigate('/student-pass')} className="hover:text-amber-300 transition-colors">Student 15%</button>
          </nav>

          <div className="flex items-center gap-2">
            <SoundToggleButton compact />
            <button
              onClick={() => navigate(`/offers${businessId ? `?businessId=${businessId}` : ''}`)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-bold transition-all"
            >
              <Tag size={14} /> Deals
            </button>
            <button
              onClick={() => navigate('/cart' + window.location.search)}
              className={`px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
                itemCount > 0
                  ? 'bg-zinc-900 border-orange-500/60 text-white hover:bg-zinc-800 shadow-md shadow-orange-500/15'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
              }`}
              title="Go to Basket / Cart Page"
            >
              <ShoppingCart size={16} className="text-orange-400" />
              <span>Basket</span>
              {itemCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-black leading-none">
                  {itemCount}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                if (itemCount > 0) {
                  setCartDrawerOpen(true)
                } else {
                  document.getElementById('menu-explorer')?.scrollIntoView({ behavior: 'smooth' })
                }
              }}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white text-xs sm:text-sm font-black shadow-lg shadow-orange-600/25 transition-all active:scale-95 flex items-center gap-1.5"
            >
              <ShoppingBag size={16} />
              <span>{itemCount > 0 ? `Checkout · £${drawerTotal.toFixed(2)}` : 'Order Now'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-zinc-800/80">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35 scale-105"
          style={{ backgroundImage: "url('/images/flame-hero-banner.webp')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/90 to-zinc-950/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-zinc-950/60" />

        {/* Animated Flame Embers */}
        <div className="absolute top-12 right-12 w-56 h-56 bg-orange-600/25 rounded-full blur-3xl animate-ember pointer-events-none" />
        <div className="absolute bottom-6 left-12 w-64 h-64 bg-red-600/20 rounded-full blur-3xl animate-ember pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6 animate-slide-up">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-red-600/25 border border-red-500/45 text-red-200 text-xs font-black tracking-wide">
                <Flame size={14} className="text-orange-400 animate-pulse" />
                SWANSEA'S LATE-NIGHT FLAME GRILL Â· 100% HALAL
              </span>
              {tableNumber && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                  <MapPin size={13} /> Seated at Table {tableNumber}
                </span>
              )}
            </div>

            <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.03]">
              REAL FLAVOR.{' '}
              <span className="bg-gradient-to-r from-orange-400 via-red-500 to-amber-300 bg-clip-text text-transparent">
                REAL KEBAB.
              </span>{' '}
              REAL FOOD.
            </h1>

            <p className="text-zinc-300 text-base sm:text-lg max-w-2xl leading-relaxed">
              Freshly carved lamb &amp; chicken doner, oak-charred shish platters, smashed beef burgers, stone-baked Stuffed Crust pizzas, and Swansea&apos;s iconic Classy Loaded Boxes â€” grilled fresh to order on Wind Street until 3:50 AM.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="#menu-explorer"
                className="px-7 py-4 rounded-2xl bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 text-white font-black text-base shadow-2xl animate-flame-glow transition-all active:scale-95 flex items-center gap-2"
              >
                <UtensilsCrossed size={20} />
                Order On This Page
                <ArrowRight size={18} />
              </a>

              <button
                onClick={() => navigate(`/student-pass${businessId ? `?businessId=${businessId}` : ''}`)}
                className="px-6 py-4 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-amber-500/45 text-amber-300 font-bold text-base transition-all active:scale-95 flex items-center gap-2"
              >
                <GraduationCap size={20} />
                Student 15% QR Pass
              </button>

              <button
                onClick={() => navigate('/offers')}
                className="px-5 py-4 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-white font-bold text-base transition-all flex items-center gap-2"
              >
                <Tag size={18} className="text-orange-400" /> Deals
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-zinc-300">
              <span className="flex items-center gap-1.5">
                <MapPin size={14} className="text-orange-400" /> 11 Wind Street, Swansea SA1 1DP
              </span>
              <a href="tel:07393063941" className="flex items-center gap-1.5 hover:text-orange-300">
                <Phone size={14} className="text-orange-400" /> 07393 063941
              </a>
              <span className="flex items-center gap-1.5">
                <Clock size={14} className="text-emerald-400" /> Open Late Night (Up to 3:50 AM)
              </span>
            </div>
          </div>

          {/* Right Branded Fire Showcase Stack */}
          <div className="lg:col-span-5 relative animate-fade-in">
            <div className="relative rounded-3xl overflow-hidden border-2 border-orange-500/40 shadow-2xl shadow-orange-950/60 group bg-zinc-900">
              <img
                src="/images/cat-loaded-box.jpg"
                alt="Flame Kebab House Loaded Boxes & Grills"
                className="w-full h-[320px] sm:h-[400px] object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent" />
              <img
                src="/images/flame-logo.png"
                alt="Flame Crest"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain absolute top-4 right-4 shadow-xl"
              />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3">
                <div>
                  <span className="px-2.5 py-1 rounded-full bg-orange-500 text-white text-[11px] font-black uppercase">
                    Wind St Best Seller
                  </span>
                  <h2 className="text-2xl font-black text-white mt-2">Classy Loaded Boxes</h2>
                  <p className="text-xs text-zinc-300">Smash Burgers Â· Doner Â· Hot Wings Â· Addon Stuffings</p>
                </div>
                <a
                  href="#menu-explorer"
                  onClick={() => {
                    const boxCat = categories.find(c => c.name === 'Loaded Boxes')
                    if (boxCat) setActiveCategoryId(boxCat.id)
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 font-black text-sm hover:bg-orange-400 hover:text-white transition-colors shrink-0"
                >
                  From Â£13.50
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Kinetic Scrolling Flame Marquee */}
      <div className="bg-gradient-to-r from-red-700 via-orange-600 to-red-700 border-y border-orange-400/40 py-2.5 overflow-hidden">
        <div className="animate-marquee text-xs sm:text-sm font-black tracking-wider uppercase text-white whitespace-nowrap gap-8 flex">
          {[0, 1].map(dup => (
            <div key={dup} className="flex items-center gap-8 px-4">
              <span>ðŸ”¥ 100% HALAL CHARCOAL GRILL</span>
              <span>ðŸ• STUFFED CRUST PIZZAS 9&quot; / 12&quot; / 14&quot;</span>
              <span>ðŸ¥™ FRESH ROTISSERIE LAMB &amp; CHICKEN DONER</span>
              <span>ðŸŽ“ 15% SWANSEA STUDENT QR DISCOUNT</span>
              <span>ðŸŒ™ WIND STREET OPEN TIL 3:50 AM</span>
              <span>ðŸ“¦ FAMOUS CLASSY LOADED BOXES</span>
            </div>
          ))}
        </div>
      </div>

      {/* Live Backend-Managed Offers Banner */}
      {offers.length > 0 && (
        <section id="offers-section" className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                <Tag size={13} /> Updated Live From Store
              </span>
              <h2 className="text-2xl sm:text-3xl font-black mt-1">Hot Flame Deals &amp; Promo Codes</h2>
            </div>
            <button
              onClick={() => navigate('/offers')}
              className="text-sm font-bold text-orange-400 hover:text-orange-300 flex items-center gap-1"
            >
              All Offers Page <ArrowRight size={15} />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {offers.slice(0, 4).map((offer, i) => (
              <div
                key={offer.id}
                className="group bg-zinc-900 border border-zinc-800 hover:border-orange-500/60 rounded-2xl overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-1 shadow-lg animate-slide-up"
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                <div className="relative h-32 overflow-hidden">
                  <img src={offer.image || '/images/cat-loaded-box.jpg'} alt={offer.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-black/25 to-transparent" />
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-orange-500 text-white text-[11px] font-black">
                    {offer.badge || `${offer.discountValue}% OFF`}
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="font-bold text-sm text-white leading-snug">{offer.title}</h3>
                    {offer.subtitle && <p className="text-xs text-amber-400 mt-0.5 font-semibold">{offer.subtitle}</p>}
                  </div>
                  {offer.promoCode && (
                    <div className="flex items-center justify-between gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                      <span className="font-mono font-black text-xs text-amber-300">{offer.promoCode}</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(offer.promoCode!)
                            toast.success(`Copied ${offer.promoCode}`)
                          }}
                          className="p-1 text-zinc-400 hover:text-white"
                          title="Copy promo code"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          onClick={() => {
                            localStorage.setItem('flame_pending_promo', offer.promoCode!)
                            setPromoCodeInput(offer.promoCode!)
                            if (cartItems.length > 0) handleApplyPromo(offer.promoCode!)
                            else toast.success(`Saved code ${offer.promoCode} â€” add items below!`)
                          }}
                          className="px-2 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[10px] font-black"
                        >
                          Use
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Photo Categories Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-orange-400">Fresh From The Fire</span>
            <h2 className="text-2xl sm:text-3xl font-black mt-1">Tap a Category to Order</h2>
          </div>
          <button
            onClick={() => navigate(`/menu${businessId ? `?businessId=${businessId}` : ''}`)}
            className="text-sm font-bold text-orange-400 hover:text-orange-300 flex items-center gap-1"
          >
            Dedicated Menu View <ArrowRight size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {categories.map((cat, i) => {
            const img = CATEGORY_PHOTOS[cat.name] || '/images/cat-doner.jpg'
            const isActive = cat.id === activeCategoryId
            return (
              <a
                key={cat.id}
                href="#menu-explorer"
                onClick={() => { setActiveCategoryId(cat.id); setMenuSearch('') }}
                className={`group relative rounded-2xl overflow-hidden bg-zinc-900 border-2 transition-all duration-300 text-left shadow-lg hover:-translate-y-1 animate-card-enter ${
                  isActive ? 'border-orange-500 ring-2 ring-orange-500/30' : 'border-zinc-800 hover:border-orange-500/60'
                }`}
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
                  <p className="font-black text-sm sm:text-base text-white group-hover:text-orange-300 transition-colors">
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-zinc-300">{cat.items?.length || 0} dishes &amp; addons</p>
                </div>
              </a>
            )
          })}
        </div>
      </section>

      {/* SAME-PAGE INTERACTIVE MENU & CUSTOM ADDONS/STUFFINGS EXPLORER */}
      <section id="menu-explorer" className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-orange-400">Live Digital Menu</span>
              <h2 className="text-2xl sm:text-3xl font-black mt-0.5">Order Fresh With Custom Addons &amp; Stuffings</h2>
            </div>

            <div className="relative w-full sm:w-80">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                value={menuSearch}
                onChange={e => setMenuSearch(e.target.value)}
                placeholder="Search doner, loaded box, stuffed crust..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          {!menuSearch && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategoryId(cat.id)}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
                    activeCategoryId === cat.id
                      ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white shadow'
                      : 'bg-zinc-950 text-zinc-300 hover:text-white border border-zinc-800'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleMenuItems.map(item => (
              <div
                key={item.id}
                className="group bg-zinc-950 rounded-2xl border border-zinc-800 hover:border-orange-500/50 overflow-hidden flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-orange-950/30"
              >
                <div className="flex sm:flex-col gap-3 p-3.5 sm:p-0">
                  {item.image && (
                    <div className="relative w-24 h-24 sm:w-full sm:h-40 rounded-xl sm:rounded-none overflow-hidden shrink-0">
                      <img src={item.image} alt={item.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      {item.modifiers?.length > 0 && (
                        <span className="hidden sm:inline-flex items-center gap-1 absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/80 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                          <Sparkles size={10} /> Addons &amp; Stuffings
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex-1 sm:p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-base text-white">{item.name}</h3>
                        <span className="font-black text-amber-400 shrink-0">Â£{(item.discountPrice || item.price).toFixed(2)}</span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{item.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-zinc-800/80">
                      <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                        <Timer size={12} /> {item.prepTime || 10} min
                      </span>
                      <button
                        onClick={() => handleQuickAddOrCustomize(item)}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1 active:scale-95"
                      >
                        <Plus size={14} /> {item.modifiers?.length ? 'Customize' : 'Add'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Signature Cravings Strip */}
      {signatureItems.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
          <div className="mb-5">
            <span className="text-xs font-bold uppercase tracking-widest text-red-400 flex items-center gap-1">
              <Sparkles size={13} /> Chef&apos;s Late-Night Picks
            </span>
            <h2 className="text-2xl font-black mt-1">Swansea Wind Street Signatures</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {signatureItems.slice(0, 3).map(item => (
              <div key={item.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center gap-4 hover:border-orange-500/40 transition-all">
                <img src={item.image || '/images/cat-loaded-box.jpg'} alt={item.name} className="w-20 h-20 rounded-xl object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-sm text-white truncate">{item.name}</h3>
                  <p className="text-amber-400 font-black text-base mt-0.5">Â£{(item.discountPrice || item.price).toFixed(2)}</p>
                  <button onClick={() => handleQuickAddOrCustomize(item)} className="mt-2 px-3 py-1.5 rounded-lg bg-orange-500/20 text-orange-300 hover:bg-orange-500 hover:text-white text-xs font-bold transition-colors">
                    + Quick Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Swansea Wind Street Story, Hours, Student Club, Order Track & Review */}
      <section id="about-wind-street" className="max-w-7xl mx-auto px-4 sm:px-6 pb-14 grid lg:grid-cols-3 gap-6">
        {/* Hours & Location */}
        <div className="rounded-3xl bg-zinc-900 border border-zinc-800 p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <img src="/images/flame-logo.png" alt="Flame" className="w-10 h-10 object-contain" />
            <div>
              <h2 className="font-black text-lg">Wind Street, Swansea</h2>
              <p className="text-xs text-orange-400">Official Flame Kebab House Store</p>
            </div>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Home of charcoal-grilled shish, carved lamb &amp; chicken doner, crispy fried chicken, and late-night Loaded Boxes at 11 Wind Street, SA1 1DP (flamekebabhouse.co.uk).
          </p>
          <div className="space-y-2 bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 text-xs">
            {OPENING_HOURS.map(row => (
              <div key={row.day} className="flex justify-between">
                <span className="text-zinc-400">{row.day}</span>
                <span className="font-bold text-amber-300">{row.hours}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
            <ShieldCheck size={15} /> 100% Certified Halal Â· Fresh Daily Dough
          </div>
        </div>

        {/* Student 15% QR Club & Table Service */}
        <div className="rounded-3xl bg-gradient-to-br from-amber-500/15 via-orange-600/10 to-zinc-900 border border-amber-500/35 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
              <GraduationCap size={26} />
            </div>
            <h2 className="text-xl font-black text-white">Swansea Student 15% Club</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Swansea University &amp; UWTSD students save <strong>{business?.studentDiscountPercent ?? 15}% OFF</strong> every Loaded Box, Kebab, Burger &amp; Pizza â€” claim your personal QR pass in 10 seconds!
            </p>
          </div>
          <div className="space-y-2 pt-2">
            <button
              onClick={() => navigate(`/student-pass${businessId ? `?businessId=${businessId}` : ''}`)}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-sm flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <GraduationCap size={17} /> Claim My 15% Student QR
            </button>
            {tableId && (
              <button
                onClick={handleCallWaiter}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-orange-300 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Bell size={14} /> Need a Server? Call Waiter
              </button>
            )}
          </div>
        </div>

        {/* Google 5-Star Review Card */}
        <div className="rounded-3xl bg-gradient-to-br from-red-950/60 via-zinc-900 to-zinc-900 border border-red-500/30 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-white p-2.5 rounded-2xl shrink-0 shadow-lg">
              <QRCodeSVG value={GOOGLE_REVIEW_URL} size={102} level="M" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-0.5 text-amber-400">
                {[1, 2, 3, 4, 5].map(n => <Star key={n} size={14} fill="currentColor" />)}
              </div>
              <h2 className="font-black text-lg leading-tight">Enjoyed Your Meal?</h2>
              <p className="text-xs text-zinc-300">Scan the QR or tap below to leave Flame Kebab House Swansea a 5â˜… review!</p>
            </div>
          </div>
          <a
            href={GOOGLE_REVIEW_URL}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all"
          >
            Leave a Google Review <ExternalLink size={14} />
          </a>
        </div>
      </section>

      {/* AEO Answer-Engine Optimized FAQ Accordion */}
      <section id="faq-section" className="max-w-4xl mx-auto px-4 sm:px-6 pb-16">
        <div className="text-center mb-6">
          <span className="text-xs font-bold uppercase tracking-widest text-orange-400">Questions &amp; Answers</span>
          <h2 className="text-2xl sm:text-3xl font-black mt-1">Frequently Asked About Flame Swansea</h2>
        </div>
        <div className="space-y-2.5">
          {AEO_FAQS.map((faq, idx) => (
            <div key={idx} className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)}
                className="w-full px-5 py-4 flex items-center justify-between text-left font-bold text-sm sm:text-base text-white hover:text-orange-300"
              >
                <span>{faq.q}</span>
                <ChevronDown size={18} className={`shrink-0 transition-transform ${openFaqIdx === idx ? 'rotate-180 text-orange-400' : 'text-zinc-500'}`} />
              </button>
              {openFaqIdx === idx && (
                <div className="px-5 pb-4 text-xs sm:text-sm text-zinc-300 leading-relaxed border-t border-zinc-800/70 pt-3">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className={`border-t border-zinc-800 bg-zinc-950 py-10 px-4 sm:px-6 text-xs text-zinc-400 ${itemCount > 0 ? 'pb-28' : ''}`}>
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/images/flame-logo.png" alt="Flame Kebab House" className="h-12 w-12 object-contain" />
            <div>
              <p className="font-black text-white">FLAME KEBAB HOUSE SWANSEA</p>
              <p>11 Wind Street, Swansea SA1 1DP Â· Tel: 07393 063941</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-4 font-semibold">
            <button onClick={() => navigate('/menu')} className="hover:text-white">Menu</button>
            <button onClick={() => navigate('/offers')} className="hover:text-white">Offers</button>
            <button onClick={() => navigate('/student-pass')} className="hover:text-white">Student Pass</button>
            <button onClick={() => navigate('/cart')} className="hover:text-white text-orange-400">Basket &amp; Checkout</button>
          </div>
        </div>
      </footer>

      {/* Sticky Bottom Basket & Checkout Bar */}
      {itemCount > 0 && !customizingItem && !cartDrawerOpen && (
        <div className="fixed bottom-0 inset-x-0 z-40 p-3 sm:p-4 bg-gradient-to-t from-zinc-950 via-zinc-950/95 to-transparent pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto rounded-2xl bg-zinc-900/95 backdrop-blur-xl border border-orange-500/50 shadow-2xl shadow-orange-600/25 p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-600 to-orange-500 flex items-center justify-center text-white shadow-lg">
                <ShoppingCart size={20} />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-black text-white">
                  {itemCount} {itemCount === 1 ? 'Item' : 'Items'} in Basket
                </p>
                <p className="text-xs sm:text-sm font-black text-amber-400">
                  Total: £{drawerTotal.toFixed(2)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              <button
                onClick={() => navigate('/cart' + window.location.search)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all"
              >
                <ShoppingBag size={15} />
                View Cart Page
              </button>
              <button
                onClick={() => setCartDrawerOpen(true)}
                className="px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-lg shadow-orange-600/30 transition-all active:scale-95"
              >
                Checkout <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Same-Page Addons, Stuffings & Customizer Modal */}
      {customizingItem && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-6 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-xl font-black text-white">{customizingItem.name}</h3>
                <p className="text-sm text-amber-400 font-black">Â£{getCustomPrice().toFixed(2)}</p>
              </div>
              <button onClick={() => setCustomizingItem(null)} className="p-2 rounded-xl bg-zinc-800 text-zinc-300">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              {customizingItem.modifiers.map(mod => (
                <div key={mod.id}>
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-400 mb-2">
                    {mod.name} {mod.required ? '*' : ''}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {mod.options.map(opt => {
                      const active = selectedMods[mod.id]?.includes(opt.id)
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (mod.type === 'SINGLE') {
                              setSelectedMods(p => ({ ...p, [mod.id]: [opt.id] }))
                            } else {
                              setSelectedMods(p => {
                                const curr = p[mod.id] || []
                                return {
                                  ...p,
                                  [mod.id]: curr.includes(opt.id) ? curr.filter(id => id !== opt.id) : [...curr, opt.id],
                                }
                              })
                            }
                          }}
                          className={`p-3 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between transition-all ${
                            active
                              ? 'border-orange-500 bg-orange-500/20 text-white'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                          }`}
                        >
                          <span>{opt.name}</span>
                          {opt.price > 0 && <span className="text-amber-400 font-bold">+Â£{opt.price.toFixed(2)}</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}

              <textarea
                value={itemNotes}
                onChange={e => setItemNotes(e.target.value)}
                rows={2}
                placeholder="Any prep notes? (e.g. extra chilli sauce, no onions)"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white placeholder-zinc-500"
              />
            </div>

            <button
              onClick={confirmCustomItem}
              className="mt-5 w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 to-orange-500 text-white font-black text-base shadow-xl"
            >
              Add to Basket â€” Â£{getCustomPrice().toFixed(2)}
            </button>
          </div>
        </div>
      )}

      {/* Same-Page Slide-Over Express Order & Checkout Drawer */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex justify-end">
          <div className="bg-zinc-900 border-l border-zinc-800 w-full max-w-md h-full flex flex-col justify-between p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <img src="/images/flame-logo.png" alt="Flame" className="w-8 h-8 object-contain" />
                <h3 className="font-black text-lg">Your Flame Order ({itemCount})</h3>
              </div>
              <button onClick={() => setCartDrawerOpen(false)} className="p-2 rounded-xl bg-zinc-800 text-zinc-300">
                <X size={18} />
              </button>
            </div>

            {cartItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-zinc-400 space-y-3">
                <ShoppingBag size={40} className="text-orange-500/40" />
                <p className="font-bold text-white">Your basket is empty</p>
                <p className="text-xs max-w-xs">Pick any dish from the menu on this page to start building your Flame feast.</p>
                <button
                  onClick={() => { setCartDrawerOpen(false); document.getElementById('menu-explorer')?.scrollIntoView({ behavior: 'smooth' }) }}
                  className="btn-primary text-xs px-5 py-2.5"
                >
                  Browse Dishes
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto py-4 space-y-3">
                  {/* Service selector */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { value: 'DINE_IN', label: 'Dine-In', icon: Store },
                      { value: 'TAKEAWAY', label: 'Collect', icon: Package },
                      { value: 'DELIVERY', label: 'Delivery', icon: Truck },
                    ].map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        onClick={() => setOrderType(value as any)}
                        className={`py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 ${
                          orderType === value ? 'border-orange-500 bg-orange-500/20 text-white' : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                        }`}
                      >
                        <Icon size={13} /> {label}
                      </button>
                    ))}
                  </div>

                  {orderType !== 'DINE_IN' && (
                    <div className="grid grid-cols-2 gap-2">
                      <input value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Your Name" className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white" />
                      <input value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="Mobile" className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white" />
                    </div>
                  )}

                  {cartItems.map((c, idx) => (
                    <div key={idx} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm truncate">{c.menuItem.name}</p>
                        <p className="text-xs text-amber-400 font-bold">Â£{c.totalPrice.toFixed(2)}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => updateItemQuantity(idx, Math.max(1, c.quantity - 1))} className="w-7 h-7 rounded-lg bg-zinc-800 flex items-center justify-center"><Minus size={12} /></button>
                        <span className="w-6 text-center text-xs font-black">{c.quantity}</span>
                        <button onClick={() => updateItemQuantity(idx, c.quantity + 1)} className="w-7 h-7 rounded-lg bg-zinc-800 flex items-center justify-center"><Plus size={12} /></button>
                        <button onClick={() => removeItem(idx)} className="p-1.5 text-red-400"><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))}

                  {/* Promo / Student discount inside drawer */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
                    <div className="flex gap-1.5">
                      <input
                        value={studentInput}
                        onChange={e => setStudentInput(e.target.value)}
                        placeholder="Student QR (FLAME-STU-...)"
                        className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                      />
                      <button onClick={() => handleVerifyStudent(studentInput)} className="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-xs font-bold flex items-center gap-1">
                        <QrCode size={12} /> 15%
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        value={promoCodeInput}
                        onChange={e => setPromoCodeInput(e.target.value)}
                        placeholder="Promo (e.g. FLAME20)"
                        className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono uppercase"
                      />
                      <button onClick={() => handleApplyPromo()} className="px-2.5 py-1.5 rounded-lg bg-orange-500/20 text-orange-300 text-xs font-bold">
                        Apply
                      </button>
                    </div>
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-4 space-y-3">
                  {drawerDiscount > 0 && (
                    <div className="flex justify-between text-xs text-emerald-400 font-bold">
                      <span>Discount Applied</span>
                      <span>-Â£{drawerDiscount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-lg">
                    <span>Total</span>
                    <span className="text-amber-400">Â£{drawerTotal.toFixed(2)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => { setCartDrawerOpen(false); navigate('/cart' + window.location.search) }}
                      className="py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <ShoppingCart size={14} /> Go to Cart Page
                    </button>
                    <button
                      onClick={handleExpressCheckout}
                      disabled={placingOrder}
                      className="py-3 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white text-xs font-black flex items-center justify-center gap-1"
                    >
                      <Receipt size={14} /> {placingOrder ? 'Sending...' : 'Place Order'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
