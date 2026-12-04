import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useTranslation } from '../i18n/useTranslation'
import { api } from '../services/api'
import { getSocket, joinBusinessRoom } from '../services/socket'
import { soundEngine } from '../services/soundEngine'
import SoundToggleButton from '../components/ui/SoundToggleButton'
import { useCart } from '../store/CartContext'
import { useNetworkStatus } from '../hooks/useNetworkStatus'
import { MenuCategory, MenuItem } from '../types'
import {
  ShoppingCart, Plus, Home, Bell, Search, Timer, X,
  GraduationCap, Flame, Sparkles, ShoppingBag, Tag,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function MenuPage() {
  const { t, pick } = useTranslation()
  const isOnline = useNetworkStatus()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const urlBusinessId = searchParams.get('businessId') || ''
  const tableId = searchParams.get('tableId')
  const tableNumber = searchParams.get('table')
  const existingOrderParam = searchParams.get('existingOrderId')
  const studentQrParam = searchParams.get('studentQr')
  const categoryParam = searchParams.get('category')

  const [businessId, setBusinessId] = useState(urlBusinessId)
  const [businessName, setBusinessName] = useState('Flame Kebab House')
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [activeCategory, setActiveCategory] = useState<string>('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null)
  const [itemModifiers, setItemModifiers] = useState<Record<string, string[]>>({})
  const [itemNotes, setItemNotes] = useState('')

  const {
    addItem, itemCount, subtotal, setTableId,
    setBusinessId: setCartBusinessId, setExistingOrderId, studentPass, setStudentPass,
  } = useCart()

  useEffect(() => {
    if (tableId) setTableId(tableId)
    if (existingOrderParam) setExistingOrderId(existingOrderParam)
  }, [tableId, existingOrderParam, setTableId, setExistingOrderId])

  useEffect(() => {
    if (studentQrParam) {
      api.verifyStudentQr(studentQrParam, businessId || undefined)
        .then((res) => {
          if (res.valid && res.student) {
            setStudentPass(res.student)
            toast.success(`Student pass active: ${res.student.discountPercent}% OFF`)
          }
        })
        .catch(() => {})
    }
  }, [studentQrParam, businessId])

  useEffect(() => {
    if (tableId && businessId && isOnline && !existingOrderParam) {
      api.getActiveOrderForTable(tableId, businessId)
        .then((order: any) => {
          if (order && order.id) setExistingOrderId(order.id)
        })
        .catch(() => {})
    }
  }, [tableId, businessId, isOnline])

  useEffect(() => {
    if (urlBusinessId) {
      setBusinessId(urlBusinessId)
      setCartBusinessId(urlBusinessId)
      return
    }
    fetch('/api/settings/public')
      .then(r => r.json())
      .then(b => {
        if (b?.id) {
          setBusinessId(b.id)
          setCartBusinessId(b.id)
          setBusinessName(pick(b.name, b.nameAr))
        }
      })
      .catch(() => setLoading(false))
  }, [urlBusinessId])

  useEffect(() => {
    if (!businessId) return
    const load = () =>
      api.getCategories(businessId)
        .then((data: MenuCategory[]) => {
          setCategories(data)
          if (categoryParam) {
            const matched = data.find(c => c.name.toLowerCase() === categoryParam.toLowerCase())
            if (matched) {
              setActiveCategory(matched.id)
              return
            }
          }
          if (!activeCategory && data.length > 0) setActiveCategory(data[0].id)
        })
        .catch(() => toast.error('Failed to load menu'))
        .finally(() => setLoading(false))

    load()
    const socket = getSocket(undefined, businessId)
    joinBusinessRoom(businessId)
    socket.on('menu:updated', load)
    return () => { socket.off('menu:updated', load) }
  }, [businessId, categoryParam])

  const openModifierModal = (item: MenuItem) => {
    const defaults: Record<string, string[]> = {}
    for (const mod of item.modifiers || []) {
      if (mod.required && mod.options?.length > 0) {
        defaults[mod.id] = [mod.options[0].id]
      }
    }
    setSelectedItem(item)
    setItemModifiers(defaults)
    setItemNotes('')
  }

  const handleAddToCart = (item: MenuItem) => {
    if (item.modifiers && item.modifiers.length > 0) {
      soundEngine.play('tap')
      openModifierModal(item)
    } else {
      soundEngine.play('cartAdd')
      addItem(item)
      toast.success(`Added ${pick(item.name, item.nameAr)}`)
    }
  }

  const getModalPrice = () => {
    if (!selectedItem) return 0
    let extra = 0
    for (const [modId, optIds] of Object.entries(itemModifiers)) {
      const mod = selectedItem.modifiers.find(m => m.id === modId)
      if (mod) {
        for (const optId of optIds) {
          const opt = mod.options.find(o => o.id === optId)
          if (opt) extra += opt.price
        }
      }
    }
    return (selectedItem.discountPrice || selectedItem.price) + extra
  }

  const handleConfirmModifiers = () => {
    if (!selectedItem) return
    for (const mod of selectedItem.modifiers) {
      if (mod.required && (!itemModifiers[mod.id] || itemModifiers[mod.id].length === 0)) {
        toast.error(`Please select ${pick(mod.name, mod.nameAr)}`)
        return
      }
    }
    soundEngine.play('cartAdd')
    addItem(selectedItem, 1, itemModifiers, itemNotes)
    toast.success(`Added ${pick(selectedItem.name, selectedItem.nameAr)}`)
    setSelectedItem(null)
  }

  const activeItems = search
    ? categories
        .flatMap(c => c.items)
        .filter(
          i =>
            i.name.toLowerCase().includes(search.toLowerCase()) ||
            i.description?.toLowerCase().includes(search.toLowerCase())
        )
    : categories.find(c => c.id === activeCategory)?.items || []

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-zinc-400 text-sm">Firing up the Flame menu...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white pb-28" dir="ltr">
      {/* Sticky Brand Header */}
      <div className="sticky top-0 z-30 bg-zinc-950/95 backdrop-blur-xl border-b border-zinc-800">
        <div className="bg-gradient-to-r from-red-700 via-orange-600 to-amber-600 px-4 sm:px-6 py-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate(`/${businessId ? `?businessId=${businessId}` : ''}`)}
                className="p-2 rounded-xl bg-black/25 hover:bg-black/40 transition-colors"
              >
                <Home size={18} />
              </button>
              <img
                src="/images/flame-logo.png"
                alt="Flame Kebab House"
                className="w-10 h-10 object-contain hidden sm:block"
              />
              <div>
                <h1 className="font-black text-lg sm:text-xl leading-none">{businessName}</h1>
                <p className="text-xs text-white/85 mt-0.5">
                  {tableNumber ? `Table ${tableNumber} Â· Dine-In` : '11 Wind Street, Swansea Â· Freshly Grilled'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <SoundToggleButton compact />
              <button
                onClick={() => navigate(`/offers${businessId ? `?businessId=${businessId}` : ''}`)}
                className="hidden sm:flex px-3 py-2 rounded-xl bg-black/25 hover:bg-black/40 text-xs font-bold items-center gap-1"
              >
                <Tag size={14} /> Offers
              </button>
              {!studentPass ? (
                <button
                  onClick={() => navigate(`/student-pass${businessId ? `?businessId=${businessId}` : ''}`)}
                  className="px-3 py-2 rounded-xl bg-black/25 hover:bg-black/40 text-xs font-bold flex items-center gap-1.5"
                >
                  <GraduationCap size={15} />
                  <span className="hidden sm:inline">Student 15% Off</span>
                </button>
              ) : (
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/25 border border-emerald-300/40 text-xs font-bold">
                  ðŸŽ“ -{studentPass.discountPercent}% Active
                </span>
              )}

              {tableId && (
                <button
                  onClick={async () => {
                    try {
                      await fetch('/api/orders/call-waiter', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ tableId, businessId }),
                      })
                      toast.success('Waiter notified!')
                    } catch {
                      toast.error('Failed to call waiter')
                    }
                  }}
                  className="p-2.5 rounded-xl bg-black/25 hover:bg-black/40"
                  title="Call Waiter"
                >
                  <Bell size={18} />
                </button>
              )}

              <button
                onClick={() => navigate('/cart' + window.location.search)}
                className="relative px-3.5 py-2 rounded-xl bg-zinc-950 text-white font-bold text-sm flex items-center gap-2 shadow-lg"
              >
                <ShoppingBag size={17} className="text-orange-400" />
                <span>Â£{subtotal.toFixed(2)}</span>
                {itemCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-black flex items-center justify-center">
                    {itemCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Search & Category Strip */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doner, smash burger, pizza, loaded box..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
            />
          </div>

          {!search && (
            <div className="flex overflow-x-auto gap-2 scrollbar-hide pb-1">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`whitespace-nowrap px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    activeCategory === cat.id
                      ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white shadow-lg shadow-orange-600/25'
                      : 'bg-zinc-900 text-zinc-300 hover:text-white border border-zinc-800'
                  }`}
                >
                  {pick(cat.name, cat.nameAr)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Menu Grid */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {activeItems.map((item, idx) => (
          <div
            key={item.id}
            className="group bg-zinc-900 rounded-2xl border border-zinc-800 hover:border-orange-500/50 overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-orange-950/30 animate-slide-up"
            style={{ animationDelay: `${Math.min(idx, 10) * 0.03}s` }}
          >
            <div className="flex sm:flex-col gap-3 p-3.5 sm:p-0">
              {item.image && (
                <div className="relative w-24 h-24 sm:w-full sm:h-44 rounded-xl sm:rounded-none overflow-hidden shrink-0">
                  <img
                    src={item.image}
                    alt={item.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  {item.modifiers?.length > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md text-[10px] font-bold text-orange-300 border border-orange-500/30">
                      <Sparkles size={10} /> Customizable
                    </span>
                  )}
                </div>
              )}

              <div className="flex-1 sm:p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-base text-white leading-snug">{pick(item.name, item.nameAr)}</h3>
                    <span className="font-black text-base text-amber-400 shrink-0">
                      Â£{(item.discountPrice || item.price).toFixed(2)}
                    </span>
                  </div>
                  {pick(item.description, item.descriptionAr) && (
                    <p className="text-xs text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                      {pick(item.description, item.descriptionAr)}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between mt-3 pt-2 border-t border-zinc-800/80">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                    <Timer size={12} /> {item.prepTime || 10} min
                  </span>
                  <button
                    onClick={() => handleAddToCart(item)}
                    disabled={!item.isAvailable}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 ${
                      item.isAvailable
                        ? 'bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white shadow'
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    <Plus size={14} />
                    {item.isAvailable ? (item.modifiers?.length ? 'Choose & Add' : 'Add') : 'Sold Out'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}

        {activeItems.length === 0 && (
          <div className="col-span-full text-center py-20 text-zinc-500">
            <Flame className="w-12 h-12 mx-auto mb-3 text-orange-500/40" />
            <p className="font-medium">No matching dishes found</p>
          </div>
        )}
      </div>

      {/* Variant / Modifier Modal */}
      {selectedItem && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-6 max-h-[85vh] overflow-y-auto shadow-2xl animate-slide-up">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-black text-white">{pick(selectedItem.name, selectedItem.nameAr)}</h2>
                <p className="text-sm text-amber-400 font-bold mt-0.5">
                  Â£{getModalPrice().toFixed(2)}
                </p>
              </div>
              <button
                onClick={() => setSelectedItem(null)}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-5">
              {selectedItem.modifiers.map((mod) => (
                <div key={mod.id}>
                  <label className="block font-bold text-zinc-200 mb-2.5 text-sm">
                    {pick(mod.name, mod.nameAr)}
                    {mod.required && <span className="text-red-400 ml-1">*</span>}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {mod.options.map((opt) => {
                      const isSelected = itemModifiers[mod.id]?.includes(opt.id)
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (mod.type === 'SINGLE') {
                              setItemModifiers(prev => ({ ...prev, [mod.id]: [opt.id] }))
                            } else {
                              setItemModifiers(prev => {
                                const current = prev[mod.id] || []
                                const updated = current.includes(opt.id)
                                  ? current.filter((id: string) => id !== opt.id)
                                  : [...current, opt.id]
                                return { ...prev, [mod.id]: updated }
                              })
                            }
                          }}
                          className={`flex items-center justify-between p-3 rounded-xl border text-left text-sm transition-all ${
                            isSelected
                              ? 'border-orange-500 bg-orange-500/15 text-white font-semibold'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <span>{pick(opt.name, opt.nameAr)}</span>
                          {opt.price > 0 && (
                            <span className="text-xs font-bold text-amber-400">+Â£{opt.price.toFixed(2)}</span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}

              <div>
                <label className="block font-bold text-zinc-300 mb-2 text-xs">Kitchen Notes (optional)</label>
                <textarea
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  rows={2}
                  placeholder="No onions, extra chilli sauce..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <button
              onClick={handleConfirmModifiers}
              className="mt-6 w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white font-black text-base flex items-center justify-center gap-2 shadow-xl"
            >
              <ShoppingBag size={18} />
              Add to Order â€” Â£{getModalPrice().toFixed(2)}
            </button>
          </div>
        </div>
      )}

      {/* Floating Checkout Bar */}
      {itemCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-4 bg-gradient-to-t from-zinc-950 via-zinc-950/95 to-transparent">
          <div className="max-w-xl mx-auto">
            <button
              onClick={() => navigate('/cart' + window.location.search)}
              className="w-full bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 text-white font-black py-4 px-6 rounded-2xl shadow-2xl shadow-orange-600/30 flex items-center justify-between transition-all active:scale-[0.98]"
            >
              <div className="flex items-center gap-2.5">
                <ShoppingCart size={20} />
                <span>View Order ({itemCount} items)</span>
              </div>
              <span className="bg-black/25 px-3.5 py-1 rounded-xl text-sm">
                Â£{subtotal.toFixed(2)}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
