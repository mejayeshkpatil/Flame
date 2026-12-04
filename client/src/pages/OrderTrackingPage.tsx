import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getSocket, joinBusinessRoom, joinOrderRoom } from '../services/socket'
import { soundEngine } from '../services/soundEngine'
import SoundToggleButton from '../components/ui/SoundToggleButton'
import { resolveOrderItemModifierNames } from '../components/BrandedReceiptModal'
import { Order } from '../types'
import {
  CheckCircle, ChefHat, Clock, Truck, Bell, ArrowLeft, Home,
  Receipt, Timer, Sparkles, Star, Radio,
} from 'lucide-react'
import toast from 'react-hot-toast'

const STEPS = [
  { key: 'PENDING', label: 'Order Received', icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/20' },
  { key: 'PREPARING', label: 'Flame Grilling Now', icon: ChefHat, color: 'text-blue-400', bg: 'bg-blue-500/20' },
  { key: 'READY', label: 'Ready For Collection / Serve', icon: CheckCircle, color: 'text-emerald-400', bg: 'bg-emerald-500/20' },
  { key: 'DELIVERED', label: 'Completed', icon: Truck, color: 'text-zinc-300', bg: 'bg-zinc-700/50' },
]

export default function OrderTrackingPage() {
  const { orderNumber } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [elapsed, setElapsed] = useState(0)

  const loadOrder = () => {
    if (!orderNumber) return
    const businessId = new URLSearchParams(window.location.search).get('businessId') || ''
    fetch(`/api/orders/track/${orderNumber}${businessId ? `?businessId=${businessId}` : ''}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Order not found')
        return res.json()
      })
      .then((data: Order) => {
        setOrder(data)
        if (data?.businessId) joinBusinessRoom(data.businessId)
        if (orderNumber) joinOrderRoom(orderNumber)
      })
      .catch(() => toast.error('Order not found'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadOrder()
    const socket = getSocket()
    if (orderNumber) joinOrderRoom(orderNumber)

    const handleStatusUpdate = (updatedOrder: Order) => {
      if (updatedOrder.orderNumber.toString() === orderNumber) {
        setOrder(prev => {
          if (prev && prev.status !== updatedOrder.status) {
            if (updatedOrder.status === 'PREPARING') soundEngine.play('kitchenStartPrep')
            else if (updatedOrder.status === 'READY') soundEngine.play('kitchenReady')
            else if (updatedOrder.status === 'DELIVERED') soundEngine.play('orderPlaced')
            const statusText: Record<string, string> = {
              PREPARING: 'Flame Kitchen has started grilling your order!',
              READY: 'Your Flame order is READY!',
              DELIVERED: 'Enjoy your Flame Kebab House meal!',
            }
            const msg = statusText[updatedOrder.status]
            if (msg) toast.success(msg, { duration: 5000 })
          }
          return updatedOrder
        })
      }
    }

    socket.on('order:statusUpdate', handleStatusUpdate)
    socket.on('order:paymentUpdate', handleStatusUpdate)
    socket.on('order:itemStatusUpdate', (data: any) => {
      if (data.order?.orderNumber?.toString() === orderNumber) {
        setOrder(data.order)
      }
    })

    return () => {
      socket.off('order:statusUpdate', handleStatusUpdate)
      socket.off('order:paymentUpdate', handleStatusUpdate)
      socket.off('order:itemStatusUpdate')
    }
  }, [orderNumber])

  useEffect(() => {
    if (!order?.createdAt) return
    const start = new Date(order.createdAt).getTime()
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)))
    update()
    const interval = setInterval(update, 1000)
    return () => clearInterval(interval)
  }, [order?.createdAt])

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const currentStepIndex = order ? STEPS.findIndex(s => s.key === order.status) : -1

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-zinc-400 text-sm">Loading live Flame order status...</p>
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center" dir="ltr">
        <img src="/images/flame-logo.png" alt="Flame" className="w-16 h-16 object-contain mb-4" />
        <div className="w-16 h-16 rounded-3xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4">
          <Receipt className="w-8 h-8 text-orange-400" />
        </div>
        <h1 className="text-2xl font-black mb-1">Order #{orderNumber} Not Found</h1>
        <p className="text-zinc-400 text-sm mb-6">Check your order number and try again.</p>
        <button onClick={() => navigate('/menu')} className="btn-primary">
          Back to Menu
        </button>
      </div>
    )
  }

  const statusEmojis: Record<string, string> = {
    PENDING: 'ðŸ”¥', PREPARING: 'ðŸ‘¨â€ðŸ³', READY: 'âœ…', DELIVERED: 'ðŸŽ‰', CANCELLED: 'âŒ',
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white pb-12" dir="ltr">
      <header className="sticky top-0 z-20 bg-zinc-950/95 backdrop-blur-xl border-b border-red-900/30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <button onClick={() => navigate('/menu')} className="p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <img src="/images/flame-logo.png" alt="Flame" className="w-8 h-8 object-contain" />
            <span className="font-black text-sm sm:text-base">Live Flame Tracker</span>
          </div>
          <div className="flex items-center gap-2">
            <SoundToggleButton compact />
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
              <Radio size={11} className="animate-pulse" /> LIVE
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Left: Status Hero + Timeline */}
        <div className="md:col-span-6 space-y-5">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 text-center">
            <div className="text-5xl mb-3">{statusEmojis[order.status] || 'ðŸ”¥'}</div>
            <h1 className="text-2xl font-black">
              Order <span className="text-amber-400">#{order.orderNumber}</span>
            </h1>
            <p className="text-zinc-400 text-xs mt-1">
              {order.table ? `Table ${order.table.number} Â· ` : ''}
              {order.type.replace('_', '-')} Â· {order.paymentStatus}
            </p>
            <div className="mt-4 inline-flex items-center gap-2 bg-zinc-950 px-4 py-2 rounded-2xl border border-zinc-800">
              <Timer className="w-4 h-4 text-orange-400" />
              <span className="text-sm font-black font-mono text-white">{formatTime(elapsed)}</span>
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6">
            <div className="space-y-5">
              {STEPS.map((step, idx) => {
                const Icon = step.icon
                const isActive = idx <= currentStepIndex
                const isCurrent = idx === currentStepIndex
                return (
                  <div key={step.key} className="flex items-center gap-4">
                    <div className={`p-3 rounded-2xl ${isActive ? step.bg : 'bg-zinc-950 border border-zinc-800'} ${isCurrent ? 'ring-2 ring-orange-500' : ''}`}>
                      <Icon className={`w-5 h-5 ${isActive ? step.color : 'text-zinc-600'}`} />
                    </div>
                    <div className="flex-1">
                      <p className={`font-bold text-sm ${isActive ? 'text-white' : 'text-zinc-500'}`}>
                        {step.label}
                      </p>
                      {isCurrent && order.status === 'PREPARING' && (
                        <p className="text-xs text-orange-400 mt-0.5 flex items-center gap-1">
                          <Sparkles size={12} /> Chef is searing your order fresh
                        </p>
                      )}
                    </div>
                    {isActive && <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Right: Itemized Summary & Actions */}
        <div className="md:col-span-6 space-y-5">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-base">Your Flame Order</h2>
              <span className="text-xs text-zinc-400">{order.items.length} dishes</span>
            </div>
            <div className="space-y-2.5">
              {order.items.map(item => {
                const mods = resolveOrderItemModifierNames(item)
                return (
                  <div key={item.id} className="p-3 bg-zinc-950 border border-zinc-800 rounded-2xl">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 bg-orange-500/20 text-orange-300 rounded-lg flex items-center justify-center font-black text-xs">
                          {item.quantity}x
                        </span>
                        <span className="font-bold text-sm text-white">{item.menuItem.name}</span>
                      </div>
                      <span className="font-bold text-sm text-amber-400">Â£{(item.price * item.quantity).toFixed(2)}</span>
                    </div>
                    {mods.length > 0 && (
                      <p className="text-[11px] text-orange-300 mt-1 pl-9">+ {mods.join(', ')}</p>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="border-t border-zinc-800 pt-3 space-y-1 text-sm">
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-400 font-bold">
                  <span>Discount ({order.discountPercent || 0}%)</span>
                  <span>-Â£{order.discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-lg">
                <span>Total</span>
                <span className="text-amber-400">Â£{order.total.toFixed(2)}</span>
              </div>
            </div>

            <a
              href="https://share.google/L0aFxDnqRH7RYVSm7"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-gradient-to-r from-red-600 to-orange-500 text-white font-bold text-xs sm:text-sm hover:brightness-110 transition-all"
            >
              <Star size={16} fill="currentColor" /> Loved your Flame meal? Leave a 5-Star Review
            </a>
          </div>

          <div className="flex gap-3">
            {order.tableId && (
              <button
                onClick={async () => {
                  try {
                    await fetch('/api/orders/call-waiter', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ tableId: order.tableId, businessId: order.businessId }),
                    })
                    toast.success('Waiter notified!')
                    soundEngine.play('waiterBell')
                  } catch {
                    toast.error('Could not notify waiter')
                  }
                }}
                className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-amber-500/15 text-amber-300 rounded-2xl border border-amber-500/30 hover:bg-amber-500/25 font-bold text-sm"
              >
                <Bell size={16} /> Call Waiter
              </button>
            )}
            <button
              onClick={() => navigate(`/menu?businessId=${order.businessId}${order.tableId ? `&tableId=${order.tableId}&existingOrderId=${order.id}` : ''}`)}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-zinc-900 text-white rounded-2xl border border-zinc-800 hover:bg-zinc-800 font-bold text-sm"
            >
              <Home size={16} /> Order More
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
