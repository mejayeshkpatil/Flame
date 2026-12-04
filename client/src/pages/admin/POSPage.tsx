import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import { MenuCategory, MenuItem, CartItem, Table, StudentMember, Order } from '../../types'
import StudentQrScannerModal from '../../components/StudentQrScannerModal'
import FloorPlanCanvas from '../../components/FloorPlanCanvas'
import {
  Plus, Minus, Trash2, ShoppingCart, X, Search, CreditCard, Wallet,
  QrCode, GraduationCap, Table2, Utensils, Package, Truck, Printer,
  CheckCircle2, Delete, Percent, MapPin, Sparkles,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function POSPage() {
  const { business } = useAuthStore()
  const [searchParams] = useSearchParams()
  const initialTableId = searchParams.get('tableId') || ''

  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [tables, setTables] = useState<Table[]>([])
  const [selectedCategory, setSelectedCategory] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  // Order & Floor Table State
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>('DINE_IN')
  const [selectedTableId, setSelectedTableId] = useState<string>(initialTableId)
  const [showFloorPicker, setShowFloorPicker] = useState(false)
  const [activeTableOrder, setActiveTableOrder] = useState<Order | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [orderNotes, setOrderNotes] = useState('')

  // Touch Variant / Modifier Modal
  const [variantItem, setVariantItem] = useState<MenuItem | null>(null)
  const [selectedModifiers, setSelectedModifiers] = useState<Record<string, string[]>>({})

  // Discounts (Student QR + Manual Promo)
  const [studentCodeInput, setStudentCodeInput] = useState('')
  const [studentPass, setStudentPass] = useState<StudentMember | null>(null)
  const [manualDiscount, setManualDiscount] = useState<number>(0)
  const [showQrScanner, setShowQrScanner] = useState(false)

  // Checkout & Cash Keypad Modal
  const [showPayment, setShowPayment] = useState(false)
  const [settlingExistingOrder, setSettlingExistingOrder] = useState<Order | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'WALLET'>('CASH')
  const [payLater, setPayLater] = useState(false)
  const [cashInput, setCashInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null)

  const businessId = business?.id || localStorage.getItem('businessId') || ''
  const currencyRaw = business?.currency || 'GBP'
  const currencySymbol = currencyRaw === 'GBP' ? '£' : currencyRaw === 'USD' ? '$' : currencyRaw

  const loadData = async () => {
    if (!businessId) return
    try {
      const [catRes, tablesData] = await Promise.all([
        api.get(`/menu/categories?businessId=${businessId}`),
        api.getTables(),
      ])
      setCategories(catRes.data)
      if (!selectedCategory && catRes.data.length) setSelectedCategory(catRes.data[0].id)
      setTables(tablesData)
    } catch {
      toast.error('Failed to load POS data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [businessId])

  useEffect(() => {
    if (!selectedTableId || !businessId || orderType !== 'DINE_IN') {
      setActiveTableOrder(null)
      return
    }
    api.getActiveOrderForTable(selectedTableId, businessId)
      .then((order) => setActiveTableOrder(order || null))
      .catch(() => setActiveTableOrder(null))
  }, [selectedTableId, businessId, orderType])

  const allItems = categories.flatMap(c => c.items).filter(i => i.isAvailable)
  const filtered = search
    ? allItems.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))
    : selectedCategory
      ? categories.find(c => c.id === selectedCategory)?.items.filter(i => i.isAvailable) || []
      : allItems

  const handleTapMenuItem = (item: MenuItem) => {
    if (item.modifiers && item.modifiers.length > 0) {
      const defaults: Record<string, string[]> = {}
      for (const mod of item.modifiers) {
        if (mod.required && mod.options?.length) {
          defaults[mod.id] = [mod.options[0].id]
        }
      }
      setVariantItem(item)
      setSelectedModifiers(defaults)
      return
    }
    pushToCart(item, {})
  }

  const pushToCart = (item: MenuItem, mods: Record<string, string[]>) => {
    let extra = 0
    for (const [modId, optIds] of Object.entries(mods)) {
      const mod = item.modifiers?.find(m => m.id === modId)
      if (mod) {
        for (const optId of optIds) {
          const opt = mod.options?.find(o => o.id === optId)
          if (opt) extra += Number(opt.price || 0)
        }
      }
    }
    const unitPrice = Number(((item.discountPrice || item.price) + extra).toFixed(2))
    const modKey = JSON.stringify(mods)

    setCart(prev => {
      const idx = prev.findIndex(
        c => c.menuItem.id === item.id && JSON.stringify(c.selectedModifiers || {}) === modKey
      )
      if (idx >= 0) {
        return prev.map((c, i) =>
          i === idx ? { ...c, quantity: c.quantity + 1, totalPrice: Number(((c.quantity + 1) * unitPrice).toFixed(2)) } : c
        )
      }
      return [...prev, { menuItem: item, quantity: 1, selectedModifiers: mods, totalPrice: unitPrice }]
    })
  }

  const updateQty = (index: number, delta: number) => {
    setCart(prev =>
      prev
        .map((item, i) => {
          if (i !== index) return item
          const nextQty = item.quantity + delta
          if (nextQty <= 0) return null
          const unitPrice = item.totalPrice / item.quantity
          return { ...item, quantity: nextQty, totalPrice: Number((unitPrice * nextQty).toFixed(2)) }
        })
        .filter(Boolean) as CartItem[]
    )
  }

  const removeItem = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index))
  }

  const handleVerifyStudent = async (code: string) => {
    if (!code.trim()) return
    try {
      const res = await api.verifyStudentQr(code.trim(), businessId)
      if (res.valid && res.student) {
        setStudentPass(res.student)
        setManualDiscount(0)
        setStudentCodeInput(res.student.qrToken)
        if (!customerName) setCustomerName(res.student.fullName)
        if (!customerPhone) setCustomerPhone(res.student.phone)
        toast.success(`Student Verified: ${res.student.fullName} (-${res.student.discountPercent}%)`)
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Invalid Student QR code')
    }
  }

  const subtotal = Number(cart.reduce((sum, i) => sum + i.totalPrice, 0).toFixed(2))
  const discountPercent = studentPass ? studentPass.discountPercent : manualDiscount
  const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2))
  const discountedSubtotal = Math.max(0, subtotal - discountAmount)
  const taxRate = business?.taxRate ?? 0
  const serviceRate = orderType === 'DINE_IN' ? (business?.serviceChargeRate ?? 0) : 0
  const tax = Number((discountedSubtotal * (taxRate / 100)).toFixed(2))
  const serviceCharge = Number((discountedSubtotal * (serviceRate / 100)).toFixed(2))
  const total = Number((discountedSubtotal + tax + serviceCharge).toFixed(2))

  const checkoutTargetTotal = settlingExistingOrder ? settlingExistingOrder.total : total
  const parsedCash = parseFloat(cashInput) || 0
  const changeDue = paymentMethod === 'CASH' && !payLater && parsedCash > checkoutTargetTotal
    ? Number((parsedCash - checkoutTargetTotal).toFixed(2))
    : 0

  const handleKeypadPress = (val: string) => {
    if (val === 'C') {
      setCashInput('')
      return
    }
    if (val === 'BS') {
      setCashInput(prev => prev.slice(0, -1))
      return
    }
    if (val === '.' && cashInput.includes('.')) return
    setCashInput(prev => `${prev}${val}`)
  }

  const handleSubmitOrder = async (addToExisting = false) => {
    if (settlingExistingOrder) {
      setSubmitting(true)
      try {
        const updated = await api.updatePayment(settlingExistingOrder.id, {
          paymentStatus: 'PAID',
          paymentMethod,
        })
        toast.success(`Table Tab #${updated.orderNumber} paid (${paymentMethod})!`)
        setCompletedOrder(updated)
        setSettlingExistingOrder(null)
        setShowPayment(false)
        setActiveTableOrder(null)
        loadData()
      } catch {
        toast.error('Failed to settle tab')
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (!cart.length) return
    if (orderType === 'DINE_IN' && !selectedTableId) {
      toast.error('Tap a table on the Floor Plan first')
      setShowFloorPicker(true)
      return
    }
    if (!payLater && paymentMethod === 'CASH' && parsedCash > 0 && parsedCash < total && !addToExisting) {
      toast.error('Cash tendered is less than total')
      return
    }

    setSubmitting(true)
    try {
      const itemsPayload = cart.map(i => ({
        menuItemId: i.menuItem.id,
        quantity: i.quantity,
        selectedModifiers: i.selectedModifiers || {},
      }))

      let order: Order
      if (addToExisting && activeTableOrder) {
        order = await api.addItemsToOrder(activeTableOrder.id, itemsPayload)
        toast.success(`Added items to Table Tab #${order.orderNumber}`)
      } else {
        order = await api.createOrder({
          businessId,
          tableId: orderType === 'DINE_IN' ? selectedTableId : undefined,
          type: orderType,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          notes: orderNotes || undefined,
          studentQrToken: studentPass?.qrToken,
          manualDiscountPercent: !studentPass && manualDiscount > 0 ? manualDiscount : undefined,
          paymentStatus: payLater ? 'UNPAID' : 'PAID',
          paymentMethod: payLater ? undefined : paymentMethod,
          amountTendered: !payLater && paymentMethod === 'CASH' ? (parsedCash || total) : undefined,
          items: itemsPayload,
        })
        toast.success(`Order #${order.orderNumber} fired to kitchen!`)
      }

      setCompletedOrder(order)
      setCart([])
      setStudentPass(null)
      setManualDiscount(0)
      setStudentCodeInput('')
      setCustomerName('')
      setCustomerPhone('')
      setOrderNotes('')
      setCashInput('')
      setShowPayment(false)
      loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to place order')
    } finally {
      setSubmitting(false)
    }
  }

  const selectedTableObj = tables.find(tb => tb.id === selectedTableId)

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-2 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex flex-col xl:flex-row xl:h-[calc(100vh-4.5rem)] gap-4 select-none">
      {/* Left: Touch Menu & Table Floor Controls */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Touch Action Bar */}
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <div className="flex bg-zinc-900 rounded-2xl p-1 border border-zinc-800">
            {[
              { id: 'DINE_IN', label: 'Dine-In', icon: Utensils },
              { id: 'TAKEAWAY', label: 'Takeaway', icon: Package },
              { id: 'DELIVERY', label: 'Delivery', icon: Truck },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setOrderType(id as any)}
                className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all active:scale-95 ${
                  orderType === id
                    ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white shadow'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>

          {orderType === 'DINE_IN' && (
            <button
              onClick={() => setShowFloorPicker(true)}
              className={`px-4 py-3 rounded-2xl border-2 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all active:scale-95 ${
                selectedTableObj
                  ? 'bg-orange-500/15 border-orange-500 text-orange-300'
                  : 'bg-zinc-900 border-amber-500/40 text-amber-300 hover:bg-zinc-800'
              }`}
            >
              <MapPin size={16} />
              {selectedTableObj
                ? `Table ${selectedTableObj.number} (${selectedTableObj.zone || 'Floor'})`
                : 'Select Table on Floor'}
            </button>
          )}

          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={17} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>

        {/* Active Table Tab Banner (if selected table already has open order) */}
        {orderType === 'DINE_IN' && activeTableOrder && (
          <div className="mb-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs sm:text-sm text-amber-200 font-semibold">
              Table {selectedTableObj?.number} Active Tab #{activeTableOrder.orderNumber} ·{' '}
              <span className="font-black text-white">{currencySymbol}{activeTableOrder.total.toFixed(2)}</span>{' '}
              ({activeTableOrder.paymentStatus})
            </div>
            {activeTableOrder.paymentStatus !== 'PAID' && (
              <button
                onClick={() => {
                  setSettlingExistingOrder(activeTableOrder)
                  setCashInput(activeTableOrder.total.toFixed(2))
                  setPayLater(false)
                  setShowPayment(true)
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black active:scale-95"
              >
                Settle Tab {currencySymbol}{activeTableOrder.total.toFixed(2)}
              </button>
            )}
          </div>
        )}

        {/* Touch Category Rail */}
        {!search && (
          <div className="flex gap-2 mb-3 overflow-x-auto pb-1.5 scrollbar-hide">
            {categories.map(c => (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all active:scale-95 ${
                  selectedCategory === c.id
                    ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white shadow-lg shadow-orange-600/20'
                    : 'bg-zinc-900 text-zinc-300 hover:text-white border border-zinc-800'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}

        {/* Large Touch Menu Grid */}
        <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 content-start pr-1">
          {filtered.map(item => (
            <button
              key={item.id}
              onClick={() => handleTapMenuItem(item)}
              className="bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-800 hover:border-orange-500/60 active:scale-[0.97] transition-all text-left group flex flex-col justify-between min-h-[150px]"
            >
              {item.image && (
                <div className="relative h-24 w-full overflow-hidden">
                  <img src={item.image} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  {item.modifiers?.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/75 text-[10px] font-bold text-orange-300 flex items-center gap-0.5">
                      <Sparkles size={9} /> Options
                    </span>
                  )}
                </div>
              )}
              <div className="p-3 flex-1 flex flex-col justify-between w-full">
                <p className="font-bold text-sm text-white leading-tight line-clamp-2">{item.name}</p>
                <p className="text-amber-400 font-black mt-2 text-base">
                  {currencySymbol}{(item.discountPrice || item.price).toFixed(2)}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right: Cashier Ticket */}
      <div className="w-full xl:w-[400px] bg-zinc-900 rounded-3xl border border-zinc-800 flex flex-col shrink-0 shadow-2xl">
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="font-black text-white flex items-center gap-2 text-base">
            <ShoppingCart size={19} className="text-orange-400" />
            POS Ticket ({cart.reduce((s, i) => s + i.quantity, 0)})
          </h2>
          {orderType === 'DINE_IN' && (
            <button
              onClick={() => setShowFloorPicker(true)}
              className="text-xs px-3 py-1.5 rounded-xl bg-orange-500/20 text-orange-300 font-bold border border-orange-500/30 hover:bg-orange-500/30"
            >
              {selectedTableObj ? `Table ${selectedTableObj.number}` : 'Pick Table'}
            </button>
          )}
        </div>

        {/* Student QR & Promo Discount Strip */}
        <div className="px-3 pt-3 space-y-2">
          {studentPass ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-3 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <GraduationCap size={18} className="text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-200 truncate">{studentPass.fullName}</p>
                  <p className="text-[11px] text-emerald-300/80 font-mono">
                    {studentPass.qrToken} · {studentPass.discountPercent}% OFF
                  </p>
                </div>
              </div>
              <button onClick={() => { setStudentPass(null); setStudentCodeInput('') }} className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-200">
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="flex gap-1.5">
              <input
                value={studentCodeInput}
                onChange={e => setStudentCodeInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleVerifyStudent(studentCodeInput)
                  }
                }}
                placeholder="Student QR (FLAME-STU-...)"
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
              />
              <button
                type="button"
                onClick={() => handleVerifyStudent(studentCodeInput)}
                className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setShowQrScanner(true)}
                className="px-3 py-2 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/30"
              >
                <QrCode size={16} />
              </button>
            </div>
          )}

          {!studentPass && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-400 flex items-center gap-1 mr-1">
                <Percent size={11} /> Promo:
              </span>
              {[0, 10, 15, 20].map(pct => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setManualDiscount(pct)}
                  className={`flex-1 py-1 rounded-lg text-[11px] font-bold border ${
                    manualDiscount === pct
                      ? 'bg-orange-500 border-orange-400 text-white'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  {pct === 0 ? 'None' : `${pct}%`}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[320px] xl:max-h-none">
          {cart.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2.5 bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate">{item.menuItem.name}</p>
                {item.selectedModifiers && Object.keys(item.selectedModifiers).length > 0 && (
                  <p className="text-[11px] text-orange-300 truncate">
                    {Object.entries(item.selectedModifiers)
                      .flatMap(([modId, optIds]) => {
                        const mod = item.menuItem.modifiers?.find(m => m.id === modId)
                        return (optIds || []).map(oid => mod?.options?.find(o => o.id === oid)?.name || '')
                      })
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <p className="text-xs text-zinc-400 mt-0.5">
                  {currencySymbol}{item.totalPrice.toFixed(2)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => updateQty(idx, -1)} className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-white active:scale-90">
                  <Minus size={15} />
                </button>
                <span className="text-sm font-black text-white w-6 text-center">{item.quantity}</span>
                <button onClick={() => updateQty(idx, 1)} className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-white active:scale-90">
                  <Plus size={15} />
                </button>
              </div>
              <button onClick={() => removeItem(idx)} className="p-2 text-red-400 hover:text-red-300">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {!cart.length && (
            <div className="text-zinc-500 text-center py-12 text-sm space-y-2">
              <Table2 size={28} className="mx-auto opacity-40" />
              <p>Tap menu items to build order</p>
            </div>
          )}
        </div>

        {/* Totals & Checkout */}
        <div className="p-4 border-t border-zinc-800 space-y-2.5 bg-zinc-950/60 rounded-b-3xl">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Subtotal</span>
            <span>{currencySymbol}{subtotal.toFixed(2)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-xs text-emerald-400 font-bold">
              <span>{studentPass ? 'Student Discount' : 'Promo Discount'} ({discountPercent}%)</span>
              <span>-{currencySymbol}{discountAmount.toFixed(2)}</span>
            </div>
          )}
          {tax > 0 && (
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Tax ({taxRate}%)</span>
              <span>{currencySymbol}{tax.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between font-black text-xl border-t border-zinc-800 pt-2.5">
            <span className="text-white">Total</span>
            <span className="text-amber-400">{currencySymbol}{total.toFixed(2)}</span>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {activeTableOrder && (
              <button
                onClick={() => handleSubmitOrder(true)}
                disabled={!cart.length || submitting}
                className="w-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold py-3 rounded-2xl text-xs active:scale-95"
              >
                + Add to Table {selectedTableObj?.number} Tab (#{activeTableOrder.orderNumber})
              </button>
            )}
            <button
              onClick={() => {
                setSettlingExistingOrder(null)
                setCashInput(total.toFixed(2))
                setPayLater(false)
                setShowPayment(true)
              }}
              disabled={!cart.length}
              className="w-full bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black py-4 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-lg"
            >
              <CreditCard size={20} />
              Pay & Fire to Kitchen ({currencySymbol}{total.toFixed(2)})
            </button>
          </div>
        </div>
      </div>

      {/* Floor Plan Table Picker Modal */}
      {showFloorPicker && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-zinc-900 rounded-3xl p-5 w-full max-w-5xl border border-zinc-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-white">Select Table on Floor Plan</h3>
                <p className="text-xs text-zinc-400">Tap any table in Wind Street Window, Main Hall, VIP Booth, or Patio</p>
              </div>
              <button onClick={() => setShowFloorPicker(false)} className="p-2.5 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <FloorPlanCanvas
              tables={tables}
              selectedTableId={selectedTableId}
              currencySymbol={currencySymbol}
              onSelectTable={(tbl) => {
                setSelectedTableId(tbl.id)
                setShowFloorPicker(false)
                toast.success(`Selected Table ${tbl.number} (${tbl.zone || 'Floor'})`)
              }}
            />
          </div>
        </div>
      )}

      {/* Touch Variant / Modifier Modal */}
      {variantItem && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-zinc-900 rounded-3xl p-6 w-full max-w-lg border border-zinc-800 space-y-5 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-white">{variantItem.name}</h3>
                <p className="text-xs text-zinc-400">Tap size / meal / sauce options</p>
              </div>
              <button onClick={() => setVariantItem(null)} className="p-2 rounded-xl bg-zinc-800 text-zinc-300">
                <X size={20} />
              </button>
            </div>

            {variantItem.modifiers.map(mod => (
              <div key={mod.id}>
                <p className="text-xs font-bold uppercase tracking-wider text-orange-400 mb-2">
                  {mod.name} {mod.required ? '*' : ''}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {mod.options.map(opt => {
                    const isSelected = selectedModifiers[mod.id]?.includes(opt.id)
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (mod.type === 'SINGLE') {
                            setSelectedModifiers(prev => ({ ...prev, [mod.id]: [opt.id] }))
                          } else {
                            setSelectedModifiers(prev => {
                              const curr = prev[mod.id] || []
                              return {
                                ...prev,
                                [mod.id]: curr.includes(opt.id) ? curr.filter(id => id !== opt.id) : [...curr, opt.id],
                              }
                            })
                          }
                        }}
                        className={`p-3.5 rounded-2xl border-2 text-left text-sm font-bold flex items-center justify-between transition-all active:scale-95 ${
                          isSelected
                            ? 'bg-orange-500/20 border-orange-500 text-white'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <span>{opt.name}</span>
                        {opt.price > 0 && <span className="text-amber-400">+{currencySymbol}{opt.price.toFixed(2)}</span>}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            <button
              onClick={() => {
                pushToCart(variantItem, selectedModifiers)
                setVariantItem(null)
              }}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 to-orange-500 text-white font-black text-base shadow-lg active:scale-95"
            >
              Add to Ticket
            </button>
          </div>
        </div>
      )}

      {/* Touch Checkout + Cash Numeric Keypad Modal */}
      {showPayment && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-zinc-900 rounded-3xl p-6 w-full max-w-lg border border-zinc-800 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-xl text-white">
                {settlingExistingOrder ? `Settle Table Tab #${settlingExistingOrder.orderNumber}` : 'Cashier Checkout'}
              </h3>
              <button onClick={() => setShowPayment(false)} className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white">
                <X size={20} />
              </button>
            </div>

            {!settlingExistingOrder && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  placeholder="Guest Name (optional)"
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white"
                />
                <input
                  value={customerPhone}
                  onChange={e => setCustomerPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white"
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'CASH', label: 'Cash', icon: Wallet },
                { id: 'CARD', label: 'Card', icon: CreditCard },
                { id: 'WALLET', label: 'Wallet', icon: QrCode },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setPaymentMethod(id as any); setPayLater(false) }}
                  className={`py-3.5 rounded-2xl border-2 text-sm font-bold flex items-center justify-center gap-2 active:scale-95 ${
                    !payLater && paymentMethod === id
                      ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                  }`}
                >
                  <Icon size={17} /> {label}
                </button>
              ))}
            </div>

            {!settlingExistingOrder && orderType === 'DINE_IN' && (
              <label className="flex items-center gap-2.5 text-xs font-semibold text-zinc-300 bg-zinc-950 p-3.5 rounded-2xl border border-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payLater}
                  onChange={e => setPayLater(e.target.checked)}
                  className="w-5 h-5 rounded border-zinc-600 text-orange-500"
                />
                Open Table Tab (fire to kitchen now, customer pays after dining)
              </label>
            )}

            {/* Touch Cash Keypad */}
            {!payLater && paymentMethod === 'CASH' && (
              <div className="bg-zinc-950 rounded-2xl p-4 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-zinc-400">Cash Tendered</p>
                    <p className="text-2xl font-black text-white">{currencySymbol}{cashInput || '0.00'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-400">Change Due</p>
                    <p className="text-2xl font-black text-emerald-400">{currencySymbol}{changeDue.toFixed(2)}</p>
                  </div>
                </div>

                <div className="flex gap-1.5">
                  {[
                    { label: 'Exact', val: checkoutTargetTotal },
                    { label: `${currencySymbol}10`, val: 10 },
                    { label: `${currencySymbol}20`, val: 20 },
                    { label: `${currencySymbol}50`, val: 50 },
                  ].map((b, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCashInput(b.val.toFixed(2))}
                      className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-amber-300 active:scale-95"
                    >
                      {b.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BS'].map(k => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => handleKeypadPress(k)}
                      className="py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-lg font-bold text-white flex items-center justify-center active:scale-95"
                    >
                      {k === 'BS' ? <Delete size={18} /> : k}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={() => handleSubmitOrder(false)}
              disabled={submitting}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 text-white font-black text-base shadow-xl active:scale-95"
            >
              {submitting
                ? 'Processing...'
                : payLater
                ? `Fire Order to Kitchen (${currencySymbol}${checkoutTargetTotal.toFixed(2)})`
                : `Confirm ${paymentMethod} · ${currencySymbol}${checkoutTargetTotal.toFixed(2)}`}
            </button>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {completedOrder && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white text-zinc-900 rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-600 font-black">
                <CheckCircle2 size={22} />
                Order #{completedOrder.orderNumber}
              </div>
              <button onClick={() => setCompletedOrder(null)} className="text-zinc-500">
                <X size={20} />
              </button>
            </div>
            <div className="text-center border-b border-zinc-200 pb-3">
              <p className="font-black text-sm">FLAME KEBAB HOUSE</p>
              <p className="text-[11px] text-zinc-500">11 Wind Street, Swansea SA1 1DP · 01792 123456</p>
            </div>
            <div className="text-xs space-y-1.5 border-b border-zinc-200 pb-3">
              <div className="flex justify-between">
                <span className="text-zinc-500">Service</span>
                <span className="font-bold">
                  {completedOrder.type} {completedOrder.table ? `· Table ${completedOrder.table.number}` : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Payment</span>
                <span className="font-bold">
                  {completedOrder.paymentStatus} {completedOrder.paymentMethod ? `(${completedOrder.paymentMethod})` : ''}
                </span>
              </div>
              {completedOrder.discount > 0 && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>Discount ({completedOrder.discountPercent}%)</span>
                  <span>-{currencySymbol}{completedOrder.discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-black pt-1">
                <span>Total</span>
                <span>{currencySymbol}{completedOrder.total.toFixed(2)}</span>
              </div>
              {completedOrder.changeDue ? (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Change Due</span>
                  <span>{currencySymbol}{completedOrder.changeDue.toFixed(2)}</span>
                </div>
              ) : null}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <Printer size={16} /> Print
              </button>
              <button
                onClick={() => setCompletedOrder(null)}
                className="flex-1 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold"
              >
                Next Order
              </button>
            </div>
          </div>
        </div>
      )}

      <StudentQrScannerModal
        isOpen={showQrScanner}
        onClose={() => setShowQrScanner(false)}
        onDetected={handleVerifyStudent}
      />
    </div>
  )
}
