import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../store/CartContext'
import { useAuthStore } from '../store/authStore'
import { useNetworkStatus } from '../hooks/useNetworkStatus'
import { api } from '../services/api'
import { soundEngine } from '../services/soundEngine'
import SoundToggleButton from '../components/ui/SoundToggleButton'
import { Offer } from '../types'
import StudentQrScannerModal from '../components/StudentQrScannerModal'
import {
  Trash2, Plus, Minus, ArrowLeft, CreditCard, Store, Package, Truck,
  WifiOff, ShoppingBag, Wallet, Receipt, QrCode, GraduationCap, X, Tag, User, Flame,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function CartPage() {
  const isOnline = useNetworkStatus()
  const navigate = useNavigate()
  const { business } = useAuthStore()
  const {
    items, subtotal, tableId, existingOrderId, orderType, customerName, customerPhone, notes, businessId, studentPass,
    setOrderType, setCustomerName, setCustomerPhone, setNotes, setStudentPass,
    removeItem, updateItemQuantity, clearCart,
  } = useCart()
  const effectiveBusinessId = business?.id || businessId || new URLSearchParams(window.location.search).get('businessId') || ''
  const [loading, setLoading] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD'>('CASH')
  const [publicBusiness, setPublicBusiness] = useState<any>(null)
  const [studentCodeInput, setStudentCodeInput] = useState('')
  const [promoCodeInput, setPromoCodeInput] = useState(() => localStorage.getItem('flame_pending_promo') || '')
  const [appliedOffer, setAppliedOffer] = useState<Offer | null>(null)
  const [showQrScanner, setShowQrScanner] = useState(false)

  useEffect(() => {
    if (business) {
      setPublicBusiness(business)
    } else {
      const endpoint = effectiveBusinessId ? `/api/settings/public/${effectiveBusinessId}` : '/api/settings/public'
      fetch(endpoint)
        .then(r => r.json())
        .then(setPublicBusiness)
        .catch(() => {})
    }
  }, [business, effectiveBusinessId])

  useEffect(() => {
    const qrParam = new URLSearchParams(window.location.search).get('studentQr')
    if (qrParam && !studentPass) {
      handleVerifyStudent(qrParam)
    }
    const pendingPromo = localStorage.getItem('flame_pending_promo')
    if (pendingPromo && items.length > 0 && !studentPass && !appliedOffer) {
      handleApplyPromo(pendingPromo, true)
    }
  }, [])

  const handleVerifyStudent = async (code: string) => {
    if (!code.trim()) return
    try {
      const res = await api.verifyStudentQr(code.trim(), effectiveBusinessId || undefined)
      if (res.valid && res.student) {
        setStudentPass(res.student)
        setAppliedOffer(null)
        setStudentCodeInput(res.student.qrToken)
        soundEngine.play('studentSuccess')
        toast.success(`Student discount applied: ${res.student.discountPercent}% OFF!`)
      }
    } catch (err: any) {
      soundEngine.play('error')
      toast.error(err?.response?.data?.error || 'Invalid student QR code')
    }
  }

  const handleApplyPromo = async (codeArg?: string, silent = false) => {
    const code = (codeArg ?? promoCodeInput).trim().toUpperCase()
    if (!code) return
    try {
      const res = await api.validateOffer(code, subtotal, effectiveBusinessId || undefined)
      if (res.valid && res.offer) {
        setAppliedOffer(res.offer)
        setStudentPass(null)
        setPromoCodeInput(code)
        localStorage.removeItem('flame_pending_promo')
        if (!silent) {
          soundEngine.play('studentSuccess')
          toast.success(`Offer ${code} applied!`)
        }
      }
    } catch (err: any) {
      if (!silent) {
        soundEngine.play('error')
        toast.error(err?.response?.data?.error || 'Offer code invalid or minimum spend not met')
      }
    }
  }

  const currencyRaw = publicBusiness?.currency || business?.currency || 'GBP'
  const currencyLabel = currencyRaw === 'GBP' ? 'Â£' : currencyRaw === 'USD' ? '$' : currencyRaw
  const taxRate = publicBusiness?.taxRate ?? business?.taxRate ?? 0
  const serviceChargeRate = publicBusiness?.serviceChargeRate ?? business?.serviceChargeRate ?? 0

  let discountPercent = 0
  let discountAmount = 0
  if (studentPass) {
    discountPercent = studentPass.discountPercent
    discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2))
  } else if (appliedOffer && subtotal >= appliedOffer.minOrder) {
    discountAmount =
      appliedOffer.discountType === 'FIXED'
        ? Number(Math.min(subtotal, appliedOffer.discountValue).toFixed(2))
        : Number(((subtotal * appliedOffer.discountValue) / 100).toFixed(2))
    discountPercent =
      appliedOffer.discountType === 'PERCENT'
        ? appliedOffer.discountValue
        : subtotal > 0
          ? Number(((discountAmount / subtotal) * 100).toFixed(1))
          : 0
  }

  const discountedSubtotal = Math.max(0, subtotal - discountAmount)
  const tax = Number((discountedSubtotal * (taxRate / 100)).toFixed(2))
  const serviceCharge = orderType === 'DINE_IN' ? Number((discountedSubtotal * (serviceChargeRate / 100)).toFixed(2)) : 0
  const total = Number((discountedSubtotal + tax + serviceCharge).toFixed(2))

  const handleSubmitOrder = async () => {
    if (items.length === 0) {
      toast.error('Your basket is empty')
      return
    }

    setLoading(true)
    try {
      const itemsData = items.map(item => ({
        menuItemId: item.menuItem.id,
        quantity: item.quantity,
        notes: item.notes,
        selectedModifiers: item.selectedModifiers,
      }))

      if (existingOrderId) {
        const order = await api.addItemsToOrder(existingOrderId, itemsData)
        soundEngine.play('orderPlaced')
        toast.success('Items added to your table order!')
        clearCart()
        navigate(`/order/${order.orderNumber}${window.location.search}`)
      } else {
        const orderData = {
          items: itemsData,
          tableId,
          type: orderType,
          customerName: customerName || studentPass?.fullName || undefined,
          customerPhone: customerPhone || studentPass?.phone || undefined,
          notes: notes || undefined,
          studentQrToken: studentPass?.qrToken || undefined,
          promoCode: !studentPass && appliedOffer?.promoCode ? appliedOffer.promoCode : undefined,
          paymentMethod,
          businessId: effectiveBusinessId || publicBusiness?.id,
        }
        const order = await api.createOrder(orderData)
        soundEngine.play('orderPlaced')
        toast.success(`Order #${order.orderNumber} sent to the Flame grill!`)
        clearCart()
        navigate(`/order/${order.orderNumber}${window.location.search}`)
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to place order')
    } finally {
      setLoading(false)
    }
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center" dir="ltr">
        <img src="/images/flame-logo.png" alt="Flame Kebab House" className="w-20 h-20 object-contain mb-5" />
        <div className="w-16 h-16 rounded-3xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-5">
          <ShoppingBag className="w-8 h-8 text-orange-400" />
        </div>
        <h1 className="text-2xl font-black mb-1">Your Flame Basket is Empty</h1>
        <p className="text-zinc-400 text-sm mb-7 max-w-xs">
          Load up on Wind Street Loaded Boxes, Doner Kebabs, Smash Burgers & Stuffed Crust Pizzas.
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <button
            onClick={() => navigate('/menu' + window.location.search)}
            className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-red-600 to-orange-500 text-white font-bold flex items-center gap-2 shadow-lg"
          >
            <Flame size={18} /> Browse Flame Menu
          </button>
          <button
            onClick={() => navigate('/')}
            className="px-5 py-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-300 font-bold hover:text-white"
          >
            Back Home
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white pb-32 lg:pb-14" dir="ltr">
      {/* Branded Top Bar */}
      <header className="sticky top-0 z-20 bg-zinc-950/95 backdrop-blur-xl border-b border-red-900/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/menu' + window.location.search)}
              className="p-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl transition-all"
            >
              <ArrowLeft className="w-5 h-5 text-zinc-200" />
            </button>
            <img src="/images/flame-logo.png" alt="Flame" className="w-9 h-9 object-contain hidden sm:block" />
            <div>
              <h1 className="font-black text-base sm:text-lg leading-none">Your Flame Order</h1>
              <p className="text-xs text-orange-400 mt-0.5">
                {items.reduce((s, i) => s + i.quantity, 0)} items Â· 11 Wind Street, Swansea
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SoundToggleButton compact />
            <button
              onClick={clearCart}
              className="px-3 py-2 bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 rounded-xl text-xs font-bold text-red-300 flex items-center gap-1.5"
            >
              <Trash2 size={14} /> Clear
            </button>
          </div>
        </div>
      </header>

      {/* Responsive 2-column Desktop / 1-column Mobile Checkout Grid */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Items, Service Type & Customer Details */}
        <div className="lg:col-span-7 space-y-5">
          {/* Service Type */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5">
            <label className="block text-xs uppercase tracking-wider font-bold text-orange-400 mb-3">
              How would you like your food?
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { value: 'DINE_IN', label: 'Dine-In', icon: Store },
                { value: 'TAKEAWAY', label: 'Collection', icon: Package },
                { value: 'DELIVERY', label: 'Delivery', icon: Truck },
              ].map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setOrderType(value as any)}
                  className={`flex flex-col items-center gap-2 p-3.5 sm:p-4 rounded-2xl border-2 text-xs sm:text-sm font-bold transition-all ${
                    orderType === value
                      ? 'border-orange-500 bg-orange-500/15 text-white shadow'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <Icon size={20} className={orderType === value ? 'text-orange-400' : 'text-zinc-500'} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Customer Contact (Collection / Delivery) */}
          {(orderType === 'DELIVERY' || orderType === 'TAKEAWAY') && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-bold text-orange-400">
                <User size={14} /> Your Details
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                  placeholder="Your Name"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={e => setCustomerPhone(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                  placeholder="Mobile Number (e.g. 07...)"
                />
              </div>
            </div>
          )}

          {/* Basket Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-black text-base text-white">Order Items</h2>
              <button
                onClick={() => navigate('/menu' + window.location.search)}
                className="text-xs font-bold text-orange-400 hover:underline"
              >
                + Add more dishes
              </button>
            </div>

            {items.map((item, index) => (
              <div
                key={index}
                className="bg-zinc-900 border border-zinc-800 rounded-3xl p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-white truncate">{item.menuItem.name}</h3>
                    <span className="text-sm text-amber-400 font-black">
                      {currencyLabel}{item.totalPrice.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateItemQuantity(index, Math.max(1, item.quantity - 1))}
                      className="w-9 h-9 bg-zinc-800 hover:bg-zinc-700 rounded-xl flex items-center justify-center active:scale-90"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-7 text-center font-black text-sm">{item.quantity}</span>
                    <button
                      onClick={() => updateItemQuantity(index, item.quantity + 1)}
                      className="w-9 h-9 bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 rounded-xl flex items-center justify-center active:scale-90"
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      onClick={() => removeItem(index)}
                      className="w-9 h-9 bg-red-500/15 hover:bg-red-500/25 text-red-400 rounded-xl flex items-center justify-center ml-1 active:scale-90"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {item.selectedModifiers && Object.keys(item.selectedModifiers).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(item.selectedModifiers).flatMap(([modId, optIds]) => {
                      const mod = item.menuItem.modifiers?.find(m => m.id === modId)
                      return (optIds || []).map(optId => {
                        const opt = mod?.options?.find(o => o.id === optId)
                        return (
                          <span key={`${modId}-${optId}`} className="text-[11px] px-2.5 py-0.5 bg-orange-500/15 border border-orange-500/25 text-orange-300 rounded-lg font-medium">
                            {opt ? `${opt.name}${opt.price > 0 ? ` (+Â£${opt.price.toFixed(2)})` : ''}` : optId}
                          </span>
                        )
                      })
                    })}
                  </div>
                )}

                {item.notes && (
                  <p className="text-xs text-zinc-400 bg-zinc-950 rounded-xl px-3 py-1.5">
                    * {item.notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Student QR, Offers, Kitchen Notes & Summary */}
        <div className="lg:col-span-5 space-y-5">
          {/* Student Pass & Promo Offers */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap size={18} className="text-amber-400" />
                <span className="text-sm font-bold text-white">Student QR & Offer Codes</span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/student-pass')}
                className="text-xs font-bold text-orange-400 hover:underline"
              >
                Get 15% QR Pass
              </button>
            </div>

            {studentPass ? (
              <div className="flex items-center justify-between rounded-2xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5">
                <div>
                  <p className="text-sm font-bold text-emerald-300">{studentPass.fullName} ({studentPass.discountPercent}% OFF)</p>
                  <p className="text-xs text-emerald-400 font-mono">{studentPass.qrToken}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setStudentPass(null); setStudentCodeInput('') }}
                  className="p-1.5 rounded-xl hover:bg-emerald-500/20 text-emerald-300"
                >
                  <X size={16} />
                </button>
              </div>
            ) : appliedOffer ? (
              <div className="flex items-center justify-between rounded-2xl bg-orange-500/15 border border-orange-500/40 px-3.5 py-2.5">
                <div>
                  <p className="text-sm font-bold text-white">{appliedOffer.title}</p>
                  <p className="text-xs text-orange-300 font-mono">{appliedOffer.promoCode} (-Â£{discountAmount.toFixed(2)})</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setAppliedOffer(null); setPromoCodeInput('') }}
                  className="p-1.5 rounded-xl hover:bg-orange-500/20 text-orange-300"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={studentCodeInput}
                    onChange={e => setStudentCodeInput(e.target.value)}
                    placeholder="Student Pass (FLAME-STU-...)"
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleVerifyStudent(studentCodeInput)}
                    className="px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold"
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQrScanner(true)}
                    className="px-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <QrCode size={14} /> Scan
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoCodeInput}
                    onChange={e => setPromoCodeInput(e.target.value)}
                    placeholder="Offer Code (e.g. FLAME20)"
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs font-mono uppercase text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyPromo()}
                    className="px-3.5 rounded-xl bg-amber-500/20 border border-amber-500/30 hover:bg-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1"
                  >
                    <Tag size={13} /> Promo
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Payment & Summary Card */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Kitchen / Delivery Notes
              </label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={2}
                placeholder="Doorbell number, sauce instructions..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { value: 'CASH', label: 'Cash on Counter/Door', icon: Wallet },
                { value: 'CARD', label: 'Card Terminal', icon: CreditCard },
              ].map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPaymentMethod(value as any)}
                  className={`flex items-center justify-center gap-2 p-3 rounded-2xl border-2 text-xs font-bold transition-all ${
                    paymentMethod === value
                      ? 'border-orange-500 bg-orange-500/15 text-white'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  <Icon size={16} className={paymentMethod === value ? 'text-orange-400' : 'text-zinc-500'} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="border-t border-zinc-800 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-zinc-400">
                <span>Subtotal</span>
                <span>{currencyLabel}{subtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-400 font-bold">
                  <span>{studentPass ? `Student Discount (${discountPercent}%)` : `Offer ${appliedOffer?.promoCode}`}</span>
                  <span>-{currencyLabel}{discountAmount.toFixed(2)}</span>
                </div>
              )}
              {tax > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <span>Tax ({taxRate}%)</span>
                  <span>{currencyLabel}{tax.toFixed(2)}</span>
                </div>
              )}
              {serviceCharge > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <span>Service ({serviceChargeRate}%)</span>
                  <span>{currencyLabel}{serviceCharge.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-xl border-t border-zinc-800 pt-3">
                <span>Total</span>
                <span className="text-amber-400">{currencyLabel}{total.toFixed(2)}</span>
              </div>
            </div>

            {/* Desktop Checkout Button */}
            <button
              onClick={handleSubmitOrder}
              disabled={loading}
              className="hidden lg:flex w-full bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 text-white font-black py-4 px-6 rounded-2xl transition-all active:scale-[0.98] disabled:opacity-50 shadow-xl items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <Receipt size={19} />
                {loading ? 'Sending to Kitchen...' : 'Place Flame Order'}
              </span>
              <span className="bg-black/25 px-3.5 py-1 rounded-xl text-sm">
                {currencyLabel}{total.toFixed(2)}
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Mobile Fixed Submit Bar */}
      <div className="fixed bottom-0 left-0 right-0 lg:hidden p-4 bg-zinc-950/95 backdrop-blur-xl border-t border-zinc-800">
        {!isOnline && (
          <div className="flex items-center gap-2 mb-2 text-xs text-red-300 bg-red-500/15 px-3 py-2 rounded-xl border border-red-500/30">
            <WifiOff className="w-4 h-4 shrink-0" />
            Offline â€” order will sync when reconnected
          </div>
        )}
        <button
          onClick={handleSubmitOrder}
          disabled={loading}
          className="w-full bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 text-white font-black py-4 px-6 rounded-2xl shadow-xl flex items-center justify-between active:scale-[0.98]"
        >
          <span className="flex items-center gap-2">
            <Receipt size={18} />
            {loading ? 'Placing Order...' : 'Place Flame Order'}
          </span>
          <span className="bg-black/25 px-3.5 py-1 rounded-xl text-sm">
            {currencyLabel}{total.toFixed(2)}
          </span>
        </button>
      </div>

      <StudentQrScannerModal
        isOpen={showQrScanner}
        onClose={() => setShowQrScanner(false)}
        onDetected={handleVerifyStudent}
      />
    </div>
  )
}
