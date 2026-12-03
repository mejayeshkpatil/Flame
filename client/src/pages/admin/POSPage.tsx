import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import { MenuCategory, CartItem, Table, StudentMember, Order } from '../../types'
import StudentQrScannerModal from '../../components/StudentQrScannerModal'
import {
  Plus, Minus, Trash2, ShoppingCart, X, Search, CreditCard, Wallet,
  QrCode, GraduationCap, Table2, Utensils, Package, Truck, Printer, CheckCircle2,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

export default function POSPage() {
  const { t } = useTranslation()
  const { business } = useAuthStore()
  const [searchParams] = useSearchParams()
  const initialTableId = searchParams.get('tableId') || ''

  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [tables, setTables] = useState<Table[]>([])
  const [selectedCategory, setSelectedCategory] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  // POS order configuration
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>('DINE_IN')
  const [selectedTableId, setSelectedTableId] = useState<string>(initialTableId)
  const [activeTableOrder, setActiveTableOrder] = useState<Order | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [orderNotes, setOrderNotes] = useState('')

  // Student QR Discount state
  const [studentCodeInput, setStudentCodeInput] = useState('')
  const [studentPass, setStudentPass] = useState<StudentMember | null>(null)
  const [showQrScanner, setShowQrScanner] = useState(false)

  // Checkout / Payment Modal
  const [showPayment, setShowPayment] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'WALLET'>('CASH')
  const [payLater, setPayLater] = useState(false)
  const [cashTendered, setCashTendered] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null)

  const businessId = business?.id || localStorage.getItem('businessId') || ''
  const currencySymbol = business?.currency === 'USD' ? '$' : (business?.currency || '$')

  const loadData = async () => {
    if (!businessId) return
    try {
      const [catRes, tablesData] = await Promise.all([
        api.get(`/menu/categories?businessId=${businessId}`),
        api.getTables(),
      ])
      setCategories(catRes.data)
      if (catRes.data.length) setSelectedCategory(catRes.data[0].id)
      setTables(tablesData)
    } catch {
      toast.error(t('errors.load_failed'))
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
    ? allItems.filter(i =>
        i.name.toLowerCase().includes(search.toLowerCase()) ||
        i.nameAr?.toLowerCase().includes(search.toLowerCase())
      )
    : selectedCategory
      ? categories.find(c => c.id === selectedCategory)?.items.filter(i => i.isAvailable) || []
      : allItems

  const addToCart = (item: any) => {
    const unitPrice = item.discountPrice || item.price
    setCart(prev => {
      const existing = prev.find(i => i.menuItem.id === item.id)
      if (existing) {
        return prev.map(i =>
          i.menuItem.id === item.id
            ? { ...i, quantity: i.quantity + 1, totalPrice: (i.quantity + 1) * unitPrice }
            : i
        )
      }
      return [...prev, { menuItem: item, quantity: 1, selectedModifiers: {}, totalPrice: unitPrice }]
    })
  }

  const updateQty = (id: string, delta: number) => {
    setCart(prev => prev.map(i => {
      if (i.menuItem.id !== id) return i
      const qty = Math.max(0, i.quantity + delta)
      const unitPrice = i.menuItem.discountPrice || i.menuItem.price
      return qty === 0 ? null : { ...i, quantity: qty, totalPrice: unitPrice * qty }
    }).filter(Boolean) as CartItem[])
  }

  const removeItem = (id: string) => {
    setCart(prev => prev.filter(i => i.menuItem.id !== id))
  }

  const handleVerifyStudent = async (code: string) => {
    if (!code.trim()) return
    try {
      const res = await api.verifyStudentQr(code.trim(), businessId)
      if (res.valid && res.student) {
        setStudentPass(res.student)
        setStudentCodeInput(res.student.qrToken)
        if (!customerName) setCustomerName(res.student.fullName)
        if (!customerPhone) setCustomerPhone(res.student.phone)
        toast.success(`Student verified: ${res.student.fullName} (-${res.student.discountPercent}%)`)
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Invalid Student QR code')
    }
  }

  const subtotal = cart.reduce((sum, i) => sum + i.totalPrice, 0)
  const discountPercent = studentPass ? studentPass.discountPercent : 0
  const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2))
  const discountedSubtotal = Math.max(0, subtotal - discountAmount)
  const taxRate = business?.taxRate ?? 8
  const serviceRate = orderType === 'DINE_IN' ? (business?.serviceChargeRate ?? 0) : 0
  const tax = Number((discountedSubtotal * (taxRate / 100)).toFixed(2))
  const serviceCharge = Number((discountedSubtotal * (serviceRate / 100)).toFixed(2))
  const total = Number((discountedSubtotal + tax + serviceCharge).toFixed(2))

  const parsedCash = parseFloat(cashTendered) || 0
  const changeDue = paymentMethod === 'CASH' && !payLater && parsedCash > total
    ? Number((parsedCash - total).toFixed(2))
    : 0

  const handleSubmitOrder = async (addToExisting = false) => {
    if (!cart.length) return
    if (orderType === 'DINE_IN' && !selectedTableId) {
      toast.error('Please select a table for Dine-In orders')
      return
    }
    if (!payLater && paymentMethod === 'CASH' && parsedCash > 0 && parsedCash < total && !addToExisting) {
      toast.error('Cash received is less than total amount')
      return
    }

    setSubmitting(true)
    try {
      const itemsPayload = cart.map(i => ({
        menuItemId: i.menuItem.id,
        quantity: i.quantity,
      }))

      let order: Order
      if (addToExisting && activeTableOrder) {
        order = await api.addItemsToOrder(activeTableOrder.id, itemsPayload)
        toast.success(`Added items to Table order #${order.orderNumber}`)
      } else {
        order = await api.createOrder({
          businessId,
          tableId: orderType === 'DINE_IN' ? selectedTableId : undefined,
          type: orderType,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          notes: orderNotes || undefined,
          studentQrToken: studentPass?.qrToken,
          paymentStatus: payLater ? 'UNPAID' : 'PAID',
          paymentMethod: payLater ? undefined : paymentMethod,
          amountTendered: !payLater && paymentMethod === 'CASH' ? (parsedCash || total) : undefined,
          items: itemsPayload,
        })
        toast.success(`Order #${order.orderNumber} sent to kitchen!`)
      }

      setCompletedOrder(order)
      setCart([])
      setStudentPass(null)
      setStudentCodeInput('')
      setCustomerName('')
      setCustomerPhone('')
      setOrderNotes('')
      setCashTendered('')
      setShowPayment(false)
      loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.error || t('errors.failed'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return (
    <div className="flex justify-center py-20">
      <div className="w-10 h-10 border-2 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="flex flex-col lg:flex-row lg:h-[calc(100vh-5rem)] gap-4">
      {/* Left: Catalog & Table Bar */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Order Type + Search Row */}
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="flex bg-surface-800 rounded-xl p-1 border border-surface-600/40">
            {[
              { id: 'DINE_IN', label: 'Dine-In', icon: Utensils },
              { id: 'TAKEAWAY', label: 'Takeaway', icon: Package },
              { id: 'DELIVERY', label: 'Delivery', icon: Truck },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setOrderType(id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  orderType === id
                    ? 'bg-orange-500 text-white shadow'
                    : 'text-surface-300 hover:text-white'
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" size={16} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search Flame menu..."
              className="w-full bg-surface-800 border border-surface-600/40 rounded-xl py-2 pl-9 pr-4 text-sm text-surface-50 placeholder-surface-400 focus:outline-none focus:border-orange-500/50"
            />
          </div>
        </div>

        {/* Table Picker for Dine-In */}
        {orderType === 'DINE_IN' && (
          <div className="mb-3 bg-surface-800/80 border border-surface-600/40 rounded-xl p-2.5">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-xs font-semibold text-surface-300 flex items-center gap-1.5">
                <Table2 size={14} className="text-orange-400" />
                Select Table
              </span>
              {activeTableOrder && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                  Active Tab #{activeTableOrder.orderNumber} ({currencySymbol}{activeTableOrder.total.toFixed(2)})
                </span>
              )}
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {tables.map((tbl) => {
                const isSelected = selectedTableId === tbl.id
                const statusColors =
                  tbl.status === 'AVAILABLE'
                    ? 'border-emerald-500/30 text-emerald-300'
                    : tbl.status === 'OCCUPIED'
                    ? 'border-red-500/40 text-red-300'
                    : 'border-amber-500/40 text-amber-300'
                return (
                  <button
                    key={tbl.id}
                    onClick={() => setSelectedTableId(tbl.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border shrink-0 transition-all ${
                      isSelected
                        ? 'bg-orange-500 border-orange-400 text-white shadow'
                        : `bg-surface-900/70 ${statusColors} hover:bg-surface-700`
                    }`}
                  >
                    T{tbl.number} <span className="opacity-60 font-normal">({tbl.capacity})</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Categories */}
        {!search && (
          <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
            {categories.map(c => (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedCategory === c.id
                    ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                    : 'bg-surface-800 text-surface-300 hover:text-surface-50 border border-surface-600/30'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}

        {/* Menu Grid */}
        <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 content-start">
          {filtered.map(item => (
            <button
              key={item.id}
              onClick={() => addToCart(item)}
              className="bg-surface-800 rounded-xl p-3.5 border border-surface-600/40 hover:border-orange-500/40 hover:shadow-lg transition-all text-left group flex flex-col justify-between"
            >
              <div>
                {item.image && (
                  <img src={item.image} className="w-full h-24 object-cover rounded-lg mb-2" alt={item.name} />
                )}
                <p className="font-semibold text-sm text-surface-50 group-hover:text-orange-300 transition-colors">
                  {item.name}
                </p>
                {item.description && (
                  <p className="text-[11px] text-surface-400 line-clamp-2 mt-0.5">{item.description}</p>
                )}
              </div>
              <p className="text-orange-400 font-bold mt-2 text-sm">
                {currencySymbol}{(item.discountPrice || item.price).toFixed(2)}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Right: Cashier Ticket & Student QR */}
      <div className="w-full lg:w-96 bg-surface-800 rounded-2xl border border-surface-600/40 flex flex-col shrink-0">
        <div className="p-4 border-b border-surface-600/40 flex items-center justify-between">
          <h2 className="font-bold text-surface-50 flex items-center gap-2">
            <ShoppingCart size={18} className="text-orange-400" />
            Cashier Ticket ({cart.reduce((s, i) => s + i.quantity, 0)})
          </h2>
          {orderType === 'DINE_IN' && selectedTableId && (
            <span className="text-xs px-2.5 py-1 rounded-lg bg-orange-500/20 text-orange-300 font-semibold">
              Table {tables.find(tb => tb.id === selectedTableId)?.number}
            </span>
          )}
        </div>

        {/* Student Membership QR Box */}
        <div className="px-3 pt-3">
          {studentPass ? (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <GraduationCap size={18} className="text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-200 truncate">{studentPass.fullName}</p>
                  <p className="text-[11px] text-emerald-300/80 font-mono">
                    {studentPass.qrToken} · {studentPass.discountPercent}% OFF
                  </p>
                </div>
              </div>
              <button
                onClick={() => { setStudentPass(null); setStudentCodeInput('') }}
                className="p-1 rounded-lg hover:bg-emerald-500/20 text-emerald-300"
              >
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
                placeholder="Student QR code (FLAME-STU-...)"
                className="flex-1 bg-surface-900 border border-surface-600/50 rounded-xl px-3 py-1.5 text-xs text-white placeholder-surface-500 focus:outline-none focus:border-orange-500"
              />
              <button
                type="button"
                onClick={() => handleVerifyStudent(studentCodeInput)}
                className="px-2.5 py-1.5 rounded-xl bg-surface-700 hover:bg-surface-600 text-xs font-semibold text-surface-100"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setShowQrScanner(true)}
                title="Scan Student QR"
                className="px-2.5 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/30"
              >
                <QrCode size={15} />
              </button>
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[300px] lg:max-h-none">
          {cart.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2.5 bg-surface-700/70 rounded-xl p-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-surface-50 truncate">{item.menuItem.name}</p>
                <p className="text-xs text-surface-400">
                  {currencySymbol}{(item.menuItem.discountPrice || item.menuItem.price).toFixed(2)} × {item.quantity}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => updateQty(item.menuItem.id, -1)} className="w-7 h-7 rounded-lg bg-surface-600 flex items-center justify-center hover:bg-surface-500 text-surface-100">
                  <Minus size={13} />
                </button>
                <span className="text-sm font-bold text-surface-50 w-5 text-center">{item.quantity}</span>
                <button onClick={() => updateQty(item.menuItem.id, 1)} className="w-7 h-7 rounded-lg bg-surface-600 flex items-center justify-center hover:bg-surface-500 text-surface-100">
                  <Plus size={13} />
                </button>
              </div>
              <button onClick={() => removeItem(item.menuItem.id)} className="text-red-400 hover:text-red-300 p-1">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {!cart.length && (
            <p className="text-surface-400 text-center py-10 text-sm">Tap menu items to start an order</p>
          )}
        </div>

        {/* Totals & Checkout */}
        <div className="p-4 border-t border-surface-600/40 space-y-2.5 bg-surface-900/40 rounded-b-2xl">
          <div className="flex justify-between text-xs text-surface-400">
            <span>Subtotal</span>
            <span>{currencySymbol}{subtotal.toFixed(2)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-xs text-emerald-400 font-semibold">
              <span>Student Discount ({discountPercent}%)</span>
              <span>-{currencySymbol}{discountAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs text-surface-400">
            <span>Tax ({taxRate}%)</span>
            <span>{currencySymbol}{tax.toFixed(2)}</span>
          </div>
          {serviceCharge > 0 && (
            <div className="flex justify-between text-xs text-surface-400">
              <span>Service ({serviceRate}%)</span>
              <span>{currencySymbol}{serviceCharge.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base border-t border-surface-700 pt-2">
            <span className="text-surface-50">Total</span>
            <span className="text-orange-400">{currencySymbol}{total.toFixed(2)}</span>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {activeTableOrder && (
              <button
                onClick={() => handleSubmitOrder(true)}
                disabled={!cart.length || submitting}
                className="w-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-semibold py-2.5 rounded-xl text-xs transition-all"
              >
                + Add Items to Table Tab #{activeTableOrder.orderNumber}
              </button>
            )}
            <button
              onClick={() => {
                setCashTendered(total.toFixed(2))
                setPayLater(false)
                setShowPayment(true)
              }}
              disabled={!cart.length}
              className="w-full bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
            >
              <CreditCard size={18} />
              Checkout & Send to Kitchen
            </button>
          </div>
        </div>
      </div>

      {/* Checkout / Cash Payment Modal */}
      {showPayment && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-surface-800 rounded-3xl p-6 w-full max-w-md border border-surface-600/40 animate-scale-in space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-surface-50">Cashier Checkout</h3>
              <button onClick={() => setShowPayment(false)} className="text-surface-400 hover:text-surface-200 p-1">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder="Guest Name (optional)"
                className="bg-surface-900 border border-surface-600 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                value={customerPhone}
                onChange={e => setCustomerPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="bg-surface-900 border border-surface-600 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            {/* Payment Method */}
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
                  className={`py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                    !payLater && paymentMethod === id
                      ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                      : 'bg-surface-900 border-surface-600 text-surface-300'
                  }`}
                >
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>

            {orderType === 'DINE_IN' && (
              <label className="flex items-center gap-2 text-xs text-surface-300 bg-surface-900/60 p-3 rounded-xl border border-surface-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payLater}
                  onChange={e => setPayLater(e.target.checked)}
                  className="rounded border-surface-500 text-orange-500"
                />
                Open Table Tab (send to kitchen now, collect payment later)
              </label>
            )}

            {/* Cash Tendered + Change Calculator */}
            {!payLater && paymentMethod === 'CASH' && (
              <div className="bg-surface-900/70 rounded-2xl p-4 border border-surface-700 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-surface-400">Cash Tendered</span>
                  <input
                    type="number"
                    step="0.01"
                    value={cashTendered}
                    onChange={e => setCashTendered(e.target.value)}
                    className="w-28 bg-surface-800 border border-surface-600 rounded-lg px-2.5 py-1.5 text-right font-bold text-white"
                  />
                </div>
                <div className="flex gap-1.5">
                  {[total, Math.ceil(total / 10) * 10, 50, 100].map((amt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCashTendered(amt.toFixed(2))}
                      className="flex-1 py-1 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-surface-200 border border-surface-600"
                    >
                      {i === 0 ? 'Exact' : `${currencySymbol}${amt}`}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-sm font-bold pt-1 border-t border-surface-700">
                  <span className="text-surface-300">Change Due</span>
                  <span className="text-emerald-400">{currencySymbol}{changeDue.toFixed(2)}</span>
                </div>
              </div>
            )}

            <div className="flex justify-between font-bold text-lg border-t border-surface-700 pt-3">
              <span className="text-surface-50">Total</span>
              <span className="text-orange-400">{currencySymbol}{total.toFixed(2)}</span>
            </div>

            <button
              onClick={() => handleSubmitOrder(false)}
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white font-bold transition-all"
            >
              {submitting ? 'Processing...' : payLater ? 'Send Order to Kitchen (Unpaid)' : `Confirm ${paymentMethod} Payment & Fire Kitchen`}
            </button>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {completedOrder && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white text-surface-900 rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-600 font-bold">
                <CheckCircle2 size={22} />
                Order #{completedOrder.orderNumber} Placed
              </div>
              <button onClick={() => setCompletedOrder(null)} className="text-surface-500">
                <X size={20} />
              </button>
            </div>
            <div className="text-xs space-y-1.5 border-y border-surface-200 py-3">
              <div className="flex justify-between">
                <span className="text-surface-500">Type</span>
                <span className="font-semibold">
                  {completedOrder.type} {completedOrder.table ? `(Table ${completedOrder.table.number})` : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-surface-500">Payment</span>
                <span className="font-semibold">
                  {completedOrder.paymentStatus} {completedOrder.paymentMethod ? `(${completedOrder.paymentMethod})` : ''}
                </span>
              </div>
              {completedOrder.discount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Student Discount ({completedOrder.discountPercent}%)</span>
                  <span>-{currencySymbol}{completedOrder.discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-1">
                <span>Total</span>
                <span>{currencySymbol}{completedOrder.total.toFixed(2)}</span>
              </div>
              {completedOrder.changeDue ? (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Change Due</span>
                  <span>{currencySymbol}{completedOrder.changeDue.toFixed(2)}</span>
                </div>
              ) : null}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-xl bg-surface-100 hover:bg-surface-200 text-surface-800 text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <Printer size={15} /> Print Receipt
              </button>
              <button
                onClick={() => setCompletedOrder(null)}
                className="flex-1 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
              >
                New Order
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
