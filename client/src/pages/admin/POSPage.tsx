import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { api } from '../../services/api'
import { getSocket, joinBusinessRoom } from '../../services/socket'
import { soundEngine } from '../../services/soundEngine'
import { useAuthStore } from '../../store/authStore'
import { MenuCategory, MenuItem, CartItem, Table, StudentMember, Order, Offer } from '../../types'
import StudentQrScannerModal from '../../components/StudentQrScannerModal'
import FloorPlanCanvas from '../../components/FloorPlanCanvas'
import BrandedReceiptModal from '../../components/BrandedReceiptModal'
import SoundToggleButton from '../../components/ui/SoundToggleButton'
import {
  Plus, Minus, Trash2, ShoppingCart, X, Search, CreditCard, Wallet,
  QrCode, GraduationCap, Table2, Utensils, Package, Truck, Printer,
  Delete, Percent, MapPin, Sparkles, Flame, ChefHat, Radio, Tag, CheckCircle2, Clock,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function POSPage() {
  const { business } = useAuthStore()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialTableId = searchParams.get('tableId') || ''

  // Same-Page Workspace Switcher: Menu | Floor Map | Live Orders & KDS
  const [workspaceTab, setWorkspaceTab] = useState<'menu' | 'floor' | 'orders'>('menu')
  const [socketConnected, setSocketConnected] = useState(false)

  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [tables, setTables] = useState<Table[]>([])
  const [liveOrders, setLiveOrders] = useState<Order[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [selectedCategory, setSelectedCategory] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  // Order & Floor Table State
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>('DINE_IN')
  const [selectedTableId, setSelectedTableId] = useState<string>(initialTableId)
  const [activeTableOrder, setActiveTableOrder] = useState<Order | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [orderNotes, setOrderNotes] = useState('')

  // Touch Variant / Addons / Stuffings Modal
  const [variantItem, setVariantItem] = useState<MenuItem | null>(null)
  const [selectedModifiers, setSelectedModifiers] = useState<Record<string, string[]>>({})

  // Discounts (Student QR + Backend Offer Promo + Manual %)
  const [studentCodeInput, setStudentCodeInput] = useState('')
  const [studentPass, setStudentPass] = useState<StudentMember | null>(null)
  const [appliedOffer, setAppliedOffer] = useState<Offer | null>(null)
  const [promoCodeInput, setPromoCodeInput] = useState('')
  const [manualDiscount, setManualDiscount] = useState<number>(0)
  const [showQrScanner, setShowQrScanner] = useState(false)

  // Checkout, Table Picker, Cash Numeric Keypad & Branded Instant Print
  const [showTablePickerModal, setShowTablePickerModal] = useState(false)
  const [showPayment, setShowPayment] = useState(false)
  const [settlingExistingOrder, setSettlingExistingOrder] = useState<Order | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'WALLET'>('CASH')
  const [payLater, setPayLater] = useState(false)
  const [cashInput, setCashInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null)
  const [autoPrintOnOrder, setAutoPrintOnOrder] = useState(() => localStorage.getItem('flame_autoprint') === '1')

  const businessId = business?.id || localStorage.getItem('businessId') || ''
  const currencyRaw = business?.currency || 'GBP'
  const currencySymbol = currencyRaw === 'GBP' ? '£' : currencyRaw === 'USD' ? '$' : currencyRaw

  const loadData = async (silent = false) => {
    if (!businessId) return
    try {
      const [catRes, tablesData, ordersData, offersData] = await Promise.all([
        api.get(`/menu/categories?businessId=${businessId}`),
        api.getTables(),
        api.getOrders('status=PENDING,PREPARING,READY&limit=30'),
        api.getPublicOffers(businessId),
      ])
      setCategories(catRes.data)
      if (!selectedCategory && catRes.data.length) setSelectedCategory(catRes.data[0].id)
      setTables(tablesData)
      setLiveOrders(ordersData)
      setOffers(offersData)
    } catch {
      if (!silent) toast.error('Failed to sync POS data')
    } finally {
      setLoading(false)
    }
  }

  // Real-time Socket integration for POS, Floor Map, Menu Addons, and Live Orders
  useEffect(() => {
    loadData()
    if (!businessId) return
    const socket = getSocket(undefined, businessId)
    joinBusinessRoom(businessId)
    setSocketConnected(socket.connected)

    const onConnect = () => {
      setSocketConnected(true)
      socket.emit('join:business', businessId)
      loadData(true)
    }
    const onDisconnect = () => setSocketConnected(false)

    const refreshAll = () => loadData(true)
    const handleNewOrder = (order: Order) => {
      setLiveOrders(prev => [order, ...prev.filter(o => o.id !== order.id)])
      api.getTables().then(setTables).catch(() => {})
      if (order.isOnlineOrder) {
        toast.success(`Incoming Online Order #${order.orderNumber}!`, { icon: '🔥' })
      }
    }
    const handleOrderUpdate = (order: Order) => {
      if (order.status === 'READY') {
        soundEngine.play('kitchenReady')
        toast.success(`Order #${order.orderNumber} READY in Kitchen!`, { icon: '🔔' })
      }
      setLiveOrders(prev => {
        if (order.status === 'DELIVERED' || order.status === 'CANCELLED') {
          return prev.filter(o => o.id !== order.id)
        }
        const exists = prev.some(o => o.id === order.id)
        return exists ? prev.map(o => (o.id === order.id ? order : o)) : [order, ...prev]
      })
      api.getTables().then(setTables).catch(() => {})
      if (selectedTableId && order.tableId === selectedTableId) {
        if (order.status === 'DELIVERED' || order.status === 'CANCELLED' || order.paymentStatus === 'PAID') {
          setActiveTableOrder(null)
        } else {
          setActiveTableOrder(order)
        }
      }
    }
    const handleTableUpdated = () => {
      api.getTables().then(setTables).catch(() => {})
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('order:new', handleNewOrder)
    socket.on('order:statusUpdate', handleOrderUpdate)
    socket.on('order:paymentUpdate', handleOrderUpdate)
    socket.on('order:cancelled', handleOrderUpdate)
    socket.on('kitchen:itemsAdded', (p: any) => p?.order && handleOrderUpdate(p.order))
    socket.on('table:updated', handleTableUpdated)
    socket.on('menu:updated', refreshAll)
    socket.on('offers:updated', refreshAll)

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('order:new', handleNewOrder)
      socket.off('order:statusUpdate', handleOrderUpdate)
      socket.off('order:paymentUpdate', handleOrderUpdate)
      socket.off('order:cancelled', handleOrderUpdate)
      socket.off('kitchen:itemsAdded')
      socket.off('table:updated', handleTableUpdated)
      socket.off('menu:updated', refreshAll)
      socket.off('offers:updated', refreshAll)
    }
  }, [businessId, selectedTableId])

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
    soundEngine.play('tap')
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
    soundEngine.play('cartAdd')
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
        setAppliedOffer(null)
        setManualDiscount(0)
        setStudentCodeInput(res.student.qrToken)
        if (!customerName) setCustomerName(res.student.fullName)
        if (!customerPhone) setCustomerPhone(res.student.phone)
        soundEngine.play('studentSuccess')
        toast.success(`Student Verified: ${res.student.fullName} (-${res.student.discountPercent}%)`)
      }
    } catch (err: any) {
      soundEngine.play('error')
      toast.error(err?.response?.data?.error || 'Invalid Student QR code')
    }
  }

  const subtotal = Number(cart.reduce((sum, i) => sum + i.totalPrice, 0).toFixed(2))

  const handleApplyPromo = async (codeToApply?: string) => {
    const code = (codeToApply ?? promoCodeInput).trim().toUpperCase()
    if (!code) return
    try {
      const res = await api.validateOffer(code, subtotal, businessId)
      if (res.valid && res.offer) {
        setAppliedOffer(res.offer)
        setStudentPass(null)
        setManualDiscount(0)
        setPromoCodeInput(code)
        soundEngine.play('studentSuccess')
        toast.success(`Offer ${code} applied!`)
      }
    } catch (err: any) {
      soundEngine.play('error')
      toast.error(err?.response?.data?.error || 'Offer code invalid or minimum not met')
    }
  }

  let discountAmount = 0
  let discountPercent = 0
  if (studentPass) {
    discountPercent = studentPass.discountPercent
    discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2))
  } else if (appliedOffer) {
    if (appliedOffer.minOrder <= subtotal) {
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
  } else if (manualDiscount > 0) {
    discountPercent = manualDiscount
    discountAmount = Number(((subtotal * manualDiscount) / 100).toFixed(2))
  }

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
    soundEngine.play('tap')
    if (val === 'C') { setCashInput(''); return }
    if (val === 'BS') { setCashInput(prev => prev.slice(0, -1)); return }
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
        soundEngine.play('cashRegister')
        setCompletedOrder(updated)
        setSettlingExistingOrder(null)
        setShowPayment(false)
        setActiveTableOrder(null)
        loadData(true)
      } catch {
        toast.error('Failed to settle tab')
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (!cart.length) return
    if (orderType === 'DINE_IN' && !selectedTableId) {
      soundEngine.play('tap')
      setShowPayment(false)
      setShowTablePickerModal(true)
      toast('Select a table to continue to payment')
      return
    }
    if (!payLater && paymentMethod === 'CASH' && parsedCash > 0 && parsedCash < total && !addToExisting) {
      soundEngine.play('error')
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
          promoCode: !studentPass && appliedOffer?.promoCode ? appliedOffer.promoCode : undefined,
          manualDiscountPercent: !studentPass && !appliedOffer && manualDiscount > 0 ? manualDiscount : undefined,
          paymentStatus: payLater ? 'UNPAID' : 'PAID',
          paymentMethod: payLater ? undefined : paymentMethod,
          amountTendered: !payLater && paymentMethod === 'CASH' ? (parsedCash || total) : undefined,
          items: itemsPayload,
        })
        toast.success(`Order #${order.orderNumber} fired to Kitchen!`)
      }

      soundEngine.play(payLater || addToExisting ? 'orderPlaced' : 'cashRegister')
      setCompletedOrder(order)
      setCart([])
      setStudentPass(null)
      setAppliedOffer(null)
      setPromoCodeInput('')
      setManualDiscount(0)
      setStudentCodeInput('')
      setCustomerName('')
      setCustomerPhone('')
      setOrderNotes('')
      setCashInput('')
      setSelectedTableId('')
      setActiveTableOrder(null)
      setShowPayment(false)
      setShowTablePickerModal(false)
      loadData(true)
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to place order')
    } finally {
      setSubmitting(false)
    }
  }

  const selectedTableObj = tables.find(tb => tb.id === selectedTableId)

  if (loading && !categories.length) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-2 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
      </div>
    )
  }

  const readyCount = liveOrders.filter(o => o.status === 'READY').length

  return (
    <div className="flex flex-col xl:flex-row xl:h-[calc(100vh-4rem)] gap-4 select-none">
      {/* Left Main Command Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Same-Page POS Workspace Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3 bg-zinc-900 border border-zinc-800 rounded-2xl p-2.5">
          <div className="flex items-center gap-2">
            <img src="/images/flame-logo.png" alt="Flame" className="w-9 h-9 object-contain" />
            <div className="flex bg-zinc-950 rounded-xl p-1 border border-zinc-800">
              <button
                onClick={() => setWorkspaceTab('menu')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  workspaceTab === 'menu'
                    ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Flame size={14} /> Touch Menu
              </button>
              <button
                onClick={() => setWorkspaceTab('floor')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  workspaceTab === 'floor'
                    ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <MapPin size={14} /> Floor Map ({tables.filter(t => t.status === 'OCCUPIED').length}/{tables.length})
              </button>
              <button
                onClick={() => setWorkspaceTab('orders')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  workspaceTab === 'orders'
                    ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <ChefHat size={14} /> Live Orders ({liveOrders.length})
                {readyCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-zinc-950 text-[10px] font-black">
                    {readyCount} READY
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <SoundToggleButton compact />
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                socketConnected
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              <Radio size={11} className={socketConnected ? 'animate-pulse' : ''} />
              {socketConnected ? 'LIVE' : 'SYNC'}
            </span>
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-300 bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={autoPrintOnOrder}
                onChange={e => {
                  setAutoPrintOnOrder(e.target.checked)
                  localStorage.setItem('flame_autoprint', e.target.checked ? '1' : '0')
                }}
              />
              <Printer size={13} className="text-orange-400" /> Auto-Print
            </label>
            <button
              onClick={() => navigate('/kitchen')}
              className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-orange-300 flex items-center gap-1"
            >
              <ChefHat size={14} /> KDS View
            </button>
          </div>
        </div>

        {/* Service Type & Search Strip */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="flex bg-zinc-900 rounded-2xl p-1 border border-zinc-800">
            {[
              { id: 'DINE_IN', label: 'Dine-In', icon: Utensils },
              { id: 'TAKEAWAY', label: 'Takeaway', icon: Package },
              { id: 'DELIVERY', label: 'Delivery', icon: Truck },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setOrderType(id as any)}
                className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
                  orderType === id
                    ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white shadow'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>

          {orderType === 'DINE_IN' && (
            <button
              onClick={() => setWorkspaceTab(workspaceTab === 'floor' ? 'menu' : 'floor')}
              className={`px-4 py-2.5 rounded-2xl border-2 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all active:scale-95 ${
                selectedTableObj
                  ? 'bg-orange-500/15 border-orange-500 text-orange-300'
                  : 'bg-zinc-900 border-amber-500/40 text-amber-300 hover:bg-zinc-800'
              }`}
            >
              <MapPin size={15} />
              {selectedTableObj
                ? `Table ${selectedTableObj.number} (${selectedTableObj.zone || 'Floor'})`
                : 'Select Table on Floor'}
            </button>
          )}

          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
            <input
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                if (workspaceTab !== 'menu') setWorkspaceTab('menu')
              }}
              placeholder="Quick search dishes, Loaded Box, Pizza..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>

        {/* Active Table Tab Banner */}
        {orderType === 'DINE_IN' && activeTableOrder && (
          <div className="mb-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs sm:text-sm text-amber-200 font-semibold">
              Table {selectedTableObj?.number} Open Tab #{activeTableOrder.orderNumber} ·{' '}
              <span className="font-black text-white">{currencySymbol}{activeTableOrder.total.toFixed(2)}</span>{' '}
              ({activeTableOrder.paymentStatus})
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setCompletedOrder(activeTableOrder)}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1"
              >
                <Printer size={13} /> Print Bill
              </button>
              {activeTableOrder.paymentStatus !== 'PAID' && (
                <button
                  onClick={() => {
                    setSettlingExistingOrder(activeTableOrder)
                    setCashInput(activeTableOrder.total.toFixed(2))
                    setPayLater(false)
                    setShowPayment(true)
                  }}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black active:scale-95"
                >
                  Collect {currencySymbol}{activeTableOrder.total.toFixed(2)}
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 1: TOUCH MENU & CATEGORIES */}
        {workspaceTab === 'menu' && (
          <>
            {!search && (
              <div className="flex gap-2 mb-3 overflow-x-auto pb-1.5 scrollbar-hide">
                {categories.map(c => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedCategory(c.id)}
                    className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all active:scale-95 ${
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

            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 content-start pr-1">
              {filtered.map(item => (
                <button
                  key={item.id}
                  onClick={() => handleTapMenuItem(item)}
                  className="bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-800 hover:border-orange-500/60 active:scale-[0.97] transition-all text-left group flex flex-col justify-between min-h-[155px]"
                >
                  {item.image && (
                    <div className="relative h-24 w-full overflow-hidden">
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      {item.modifiers?.length > 0 && (
                        <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/80 text-[10px] font-bold text-orange-300 flex items-center gap-0.5">
                          <Sparkles size={9} /> Addons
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
          </>
        )}

        {/* TAB 2: LIVE FLOOR MAP RIGHT ON THE SAME POS PAGE */}
        {workspaceTab === 'floor' && (
          <div className="flex-1 overflow-y-auto pr-1">
            <FloorPlanCanvas
              tables={tables}
              selectedTableId={selectedTableId}
              currencySymbol={currencySymbol}
              onSelectTable={(tbl) => {
                setSelectedTableId(tbl.id)
                setOrderType('DINE_IN')
                setWorkspaceTab('menu')
                toast.success(`Table ${tbl.number} (${tbl.zone || 'Floor'}) active on ticket`)
              }}
            />
          </div>
        )}

        {/* TAB 3: LIVE INCOMING & KITCHEN ORDERS FEED RIGHT ON POS */}
        {workspaceTab === 'orders' && (
          <div className="flex-1 overflow-y-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-3 content-start pr-1">
            {liveOrders.length === 0 ? (
              <div className="col-span-full text-center py-20 text-zinc-500">
                <Clock size={32} className="mx-auto mb-2 opacity-40" />
                No active kitchen orders right now
              </div>
            ) : (
              liveOrders.map(ord => (
                <div
                  key={ord.id}
                  className={`bg-zinc-900 border-2 rounded-2xl p-4 flex flex-col justify-between space-y-3 ${
                    ord.status === 'READY' ? 'border-emerald-500/70' : 'border-zinc-800'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-black text-lg text-white">#{ord.orderNumber}</span>
                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                          ord.status === 'READY'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : ord.status === 'PREPARING'
                            ? 'bg-blue-500/20 text-blue-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {ord.table ? `Table ${ord.table.number}` : ord.type.replace('_', '-')} · {ord.customerName || 'Guest'}
                    </p>
                    <div className="mt-2.5 space-y-1 text-xs text-zinc-300 max-h-24 overflow-y-auto">
                      {ord.items.map(it => (
                        <div key={it.id} className="flex justify-between">
                          <span>{it.quantity}x {it.menuItem?.name}</span>
                          <span>{currencySymbol}{(it.price * it.quantity).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800 space-y-2">
                    <div className="flex justify-between font-black text-sm">
                      <span className={ord.paymentStatus === 'PAID' ? 'text-emerald-400' : 'text-red-400'}>
                        {ord.paymentStatus}
                      </span>
                      <span className="text-amber-400">{currencySymbol}{ord.total.toFixed(2)}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setCompletedOrder(ord)}
                        className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold flex items-center gap-1"
                      >
                        <Printer size={13} /> Print
                      </button>
                      {ord.paymentStatus !== 'PAID' && (
                        <button
                          onClick={() => {
                            setSettlingExistingOrder(ord)
                            setCashInput(ord.total.toFixed(2))
                            setPayLater(false)
                            setShowPayment(true)
                          }}
                          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          Collect Cash/Card
                        </button>
                      )}
                      {ord.status === 'READY' && (
                        <button
                          onClick={() => api.updateOrderStatus(ord.id, 'DELIVERED').then(() => loadData(true))}
                          className="py-2 px-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 size={13} /> Handed
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Right: Cashier Ticket */}
      <div className="w-full xl:w-[410px] bg-zinc-900 rounded-3xl border border-zinc-800 flex flex-col shrink-0 shadow-2xl">
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="font-black text-white flex items-center gap-2 text-base">
            <ShoppingCart size={19} className="text-orange-400" />
            POS Ticket ({cart.reduce((s, i) => s + i.quantity, 0)})
          </h2>
          {orderType === 'DINE_IN' && (
            <button
              onClick={() => setWorkspaceTab('floor')}
              className="text-xs px-3 py-1.5 rounded-xl bg-orange-500/20 text-orange-300 font-bold border border-orange-500/30 hover:bg-orange-500/30"
            >
              {selectedTableObj ? `Table ${selectedTableObj.number}` : 'Pick Table'}
            </button>
          )}
        </div>

        {/* Student QR, Offers Promo Code & Manual Discount */}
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
          ) : appliedOffer ? (
            <div className="rounded-2xl bg-orange-500/15 border border-orange-500/40 p-3 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Tag size={17} className="text-orange-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{appliedOffer.title}</p>
                  <p className="text-[11px] text-orange-300 font-mono">
                    Code: {appliedOffer.promoCode} (-{currencySymbol}{discountAmount.toFixed(2)})
                  </p>
                </div>
              </div>
              <button onClick={() => { setAppliedOffer(null); setPromoCodeInput('') }} className="p-1.5 rounded-lg bg-orange-500/20 text-orange-200">
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  value={studentCodeInput}
                  onChange={e => setStudentCodeInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { e.preventDefault(); handleVerifyStudent(studentCodeInput) }
                  }}
                  placeholder="Student QR (FLAME-STU-...)"
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={() => handleVerifyStudent(studentCodeInput)}
                  className="px-2.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white"
                >
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrScanner(true)}
                  className="px-2.5 py-2 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/30"
                  title="Scan Student QR"
                >
                  <QrCode size={15} />
                </button>
              </div>

              <div className="flex gap-1.5">
                <input
                  value={promoCodeInput}
                  onChange={e => setPromoCodeInput(e.target.value)}
                  placeholder="Offer Promo (e.g. FLAME20)"
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 uppercase focus:outline-none focus:border-orange-500 font-mono"
                />
                <button
                  type="button"
                  onClick={() => handleApplyPromo()}
                  className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-amber-300"
                >
                  Apply Offer
                </button>
              </div>

              {offers.length > 0 && (
                <div className="flex gap-1 overflow-x-auto scrollbar-hide">
                  {offers.slice(0, 3).map(o => o.promoCode && (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => handleApplyPromo(o.promoCode!)}
                      className="px-2 py-1 rounded-lg bg-zinc-950 hover:bg-orange-500/20 border border-zinc-800 text-[10px] font-mono text-amber-300 whitespace-nowrap"
                    >
                      {o.promoCode}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-zinc-400 flex items-center gap-1 mr-1">
                  <Percent size={11} /> Staff:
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
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[290px] xl:max-h-none">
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
                <button onClick={() => updateQty(idx, -1)} className="w-8 h-8 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-white active:scale-90">
                  <Minus size={14} />
                </button>
                <span className="text-sm font-black text-white w-5 text-center">{item.quantity}</span>
                <button onClick={() => updateQty(idx, 1)} className="w-8 h-8 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-white active:scale-90">
                  <Plus size={14} />
                </button>
              </div>
              <button onClick={() => removeItem(idx)} className="p-1.5 text-red-400 hover:text-red-300">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {!cart.length && (
            <div className="text-zinc-500 text-center py-10 text-sm space-y-2">
              <Table2 size={28} className="mx-auto opacity-40" />
              <p>Tap menu items to build order</p>
            </div>
          )}
        </div>

        {/* Totals & Checkout */}
        <div className="p-4 border-t border-zinc-800 space-y-2 bg-zinc-950/60 rounded-b-3xl">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Subtotal</span>
            <span>{currencySymbol}{subtotal.toFixed(2)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-xs text-emerald-400 font-bold">
              <span>{studentPass ? 'Student Discount' : appliedOffer ? `Offer (${appliedOffer.promoCode})` : 'Staff Discount'}</span>
              <span>-{currencySymbol}{discountAmount.toFixed(2)}</span>
            </div>
          )}
          {tax > 0 && (
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Tax ({taxRate}%)</span>
              <span>{currencySymbol}{tax.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between font-black text-xl border-t border-zinc-800 pt-2">
            <span className="text-white">Total</span>
            <span className="text-amber-400">{currencySymbol}{total.toFixed(2)}</span>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {activeTableOrder && (
              <button
                onClick={() => handleSubmitOrder(true)}
                disabled={!cart.length || submitting}
                className="w-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold py-2.5 rounded-2xl text-xs active:scale-95"
              >
                + Add to Table {selectedTableObj?.number} Tab (#{activeTableOrder.orderNumber})
              </button>
            )}
            <button
              onClick={() => {
                soundEngine.play('tap')
                setSettlingExistingOrder(null)
                setCashInput(total.toFixed(2))
                setPayLater(false)
                if (orderType === 'DINE_IN') {
                  setShowTablePickerModal(true)
                } else {
                  setShowPayment(true)
                }
              }}
              disabled={!cart.length}
              className="w-full bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-lg"
            >
              <CreditCard size={19} />
              {orderType === 'DINE_IN'
                ? selectedTableObj
                  ? `Pay · Table ${selectedTableObj.number} (${currencySymbol}${total.toFixed(2)})`
                  : `Pay & Select Table (${currencySymbol}${total.toFixed(2)})`
                : `Pay & Fire to Kitchen (${currencySymbol}${total.toFixed(2)})`}
            </button>
          </div>
        </div>
      </div>

      {/* Touch Addons, Stuffings & Variants Modal */}
      {variantItem && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-zinc-900 rounded-3xl p-6 w-full max-w-lg border border-zinc-800 space-y-5 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-white">{variantItem.name}</h3>
                <p className="text-xs text-zinc-400">Select size, stuffed crust, extra meats, addons & sauces</p>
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
                <div className="grid grid-cols-2 gap-2">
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
                        className={`p-3 rounded-2xl border-2 text-left text-xs sm:text-sm font-bold flex items-center justify-between transition-all active:scale-95 ${
                          isSelected
                            ? 'bg-orange-500/20 border-orange-500 text-white'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <span className="pr-1">{opt.name}</span>
                        {opt.price > 0 && <span className="text-amber-400 shrink-0">+{currencySymbol}{opt.price.toFixed(2)}</span>}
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

      {/* Step 1 Modal for Dine-In: Select Table before Payment */}
      {showTablePickerModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-zinc-900 rounded-3xl p-6 w-full max-w-2xl border border-zinc-800 space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img src="/images/flame-logo.png" alt="Flame" className="w-9 h-9 object-contain" />
                <div>
                  <h3 className="font-black text-xl text-white">Select Dine-In Table</h3>
                  <p className="text-xs text-zinc-400">
                    Tap any table below to assign this order ({cart.reduce((s, i) => s + i.quantity, 0)} items · {currencySymbol}{total.toFixed(2)}) &amp; proceed to payment
                  </p>
                </div>
              </div>
              <button onClick={() => setShowTablePickerModal(false)} className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white">
                <X size={20} />
              </button>
            </div>

            {selectedTableObj && (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-orange-500/15 border border-orange-500/40 px-4 py-3">
                <div className="text-xs sm:text-sm text-orange-200">
                  Selected: <strong className="text-white">Table {selectedTableObj.number}</strong> ({selectedTableObj.zone || 'Main Floor'})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('tap')
                    setShowTablePickerModal(false)
                    setCashInput(total.toFixed(2))
                    setShowPayment(true)
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 text-white text-xs sm:text-sm font-black shadow active:scale-95"
                >
                  Continue to Payment
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 py-1">
              {[...tables]
                .sort((a, b) => Number(a.number) - Number(b.number))
                .map((tbl) => {
                  const isSelected = tbl.id === selectedTableId
                  const isOccupied = tbl.status === 'OCCUPIED'
                  const tableActiveOrder = liveOrders.find(o => o.tableId === tbl.id && o.paymentStatus !== 'PAID')
                  return (
                    <button
                      key={tbl.id}
                      type="button"
                      onClick={() => {
                        soundEngine.play('tap')
                        setSelectedTableId(tbl.id)
                        setShowTablePickerModal(false)
                        setCashInput(total.toFixed(2))
                        setPayLater(false)
                        setShowPayment(true)
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all active:scale-95 flex flex-col justify-between min-h-[108px] ${
                        isSelected
                          ? 'bg-orange-500/20 border-orange-500 shadow-lg shadow-orange-500/20'
                          : isOccupied
                          ? 'bg-amber-500/10 border-amber-500/40 hover:border-orange-500'
                          : 'bg-zinc-950 border-zinc-800 hover:border-orange-500 hover:bg-zinc-800/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-lg font-black text-white">T{tbl.number}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            isOccupied
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {isOccupied ? 'Occupied' : 'Available'}
                        </span>
                      </div>
                      <div className="mt-2 space-y-0.5">
                        <p className="text-xs text-zinc-300 font-semibold truncate">{tbl.zone || 'Main Floor'}</p>
                        <p className="text-[11px] text-zinc-500">{tbl.capacity} seats</p>
                        {tableActiveOrder && (
                          <p className="text-[11px] font-bold text-amber-300">
                            Tab #{tableActiveOrder.orderNumber} · {currencySymbol}{tableActiveOrder.total.toFixed(2)}
                          </p>
                        )}
                      </div>
                    </button>
                  )
                })}
            </div>

            <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('tap')
                  setOrderType('TAKEAWAY')
                  setShowTablePickerModal(false)
                  setCashInput(total.toFixed(2))
                  setPayLater(false)
                  setShowPayment(true)
                }}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 flex items-center gap-1.5"
              >
                <Package size={14} /> Switch to Takeaway Instead
              </button>
              <button
                type="button"
                onClick={() => setShowTablePickerModal(false)}
                className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-semibold text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch Checkout + Cash Numeric Keypad Modal */}
      {showPayment && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-zinc-900 rounded-3xl p-6 w-full max-w-lg border border-zinc-800 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-black text-xl text-white">
                  {settlingExistingOrder ? `Settle Table Tab #${settlingExistingOrder.orderNumber}` : 'Cashier Checkout'}
                </h3>
                {!settlingExistingOrder && orderType === 'DINE_IN' && selectedTableObj && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPayment(false)
                      setShowTablePickerModal(true)
                    }}
                    className="mt-1 inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/35 text-orange-300 hover:bg-orange-500/25 font-bold"
                  >
                    <MapPin size={12} /> Table {selectedTableObj.number} ({selectedTableObj.zone || 'Main'}) · Change
                  </button>
                )}
              </div>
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

      {/* Branded Flame Receipt & Instant Printer Modal */}
      {completedOrder && (
        <BrandedReceiptModal
          order={completedOrder}
          currencySymbol={currencySymbol}
          autoPrint={autoPrintOnOrder}
          onClose={() => setCompletedOrder(null)}
        />
      )}

      <StudentQrScannerModal
        isOpen={showQrScanner}
        onClose={() => setShowQrScanner(false)}
        onDetected={handleVerifyStudent}
      />
    </div>
  )
}
