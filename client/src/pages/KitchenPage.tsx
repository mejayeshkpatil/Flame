import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../services/api'
import { getSocket, joinBusinessRoom } from '../services/socket'
import { useAuthStore } from '../store/authStore'
import { useNetworkStatus } from '../hooks/useNetworkStatus'
import { Order } from '../types'
import BrandedReceiptModal, { resolveOrderItemModifierNames } from '../components/BrandedReceiptModal'
import {
  ChefHat, Bell, CheckCircle, Clock, WifiOff, Volume2, VolumeX,
  Printer, RefreshCw, CreditCard, Delete, Lock, Radio, Utensils,
} from 'lucide-react'
import toast from 'react-hot-toast'

const CACHE_KEY = 'flame-kitchen-orders-cache'

function cacheOrders(orders: Order[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(orders))
  } catch { /* ignore */ }
}

function getCachedOrders(): Order[] {
  try {
    const data = localStorage.getItem(CACHE_KEY)
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

function playKitchenBell() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    ;[659.25, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.12 + 0.35)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + idx * 0.12)
      osc.stop(ctx.currentTime + idx * 0.12 + 0.36)
    })
  } catch { /* ignore */ }
}

export default function KitchenPage() {
  const navigate = useNavigate()
  const isOnline = useNetworkStatus()
  const { isAuthenticated, business, user, loginWithPin } = useAuthStore()

  const [orders, setOrders] = useState<Order[]>(() => getCachedOrders())
  const [refreshing, setRefreshing] = useState(false)
  const [socketConnected, setSocketConnected] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PREPARING' | 'READY'>('ALL')
  const [nowTick, setNowTick] = useState(() => Date.now())
  const [printOrder, setPrintOrder] = useState<Order | null>(null)
  const [pinInput, setPinInput] = useState('')
  const [unlocking, setUnlocking] = useState(false)

  const soundRef = useRef(soundEnabled)
  soundRef.current = soundEnabled

  const loadOrders = async (silent = false) => {
    if (!isAuthenticated) return
    if (!silent) setRefreshing(true)
    try {
      const data: Order[] = await api.getOrders('status=PENDING,PREPARING,READY')
      const sorted = [...data].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )
      setOrders(sorted)
      cacheOrders(sorted)
    } catch {
      if (!navigator.onLine) {
        toast('Offline mode â€” showing cached kitchen tickets')
      }
    } finally {
      setRefreshing(false)
    }
  }

  // 1-second live elapsed timer across all KDS cards
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return
    const bizId = business?.id || localStorage.getItem('businessId') || undefined
    if (bizId) localStorage.setItem('businessId', bizId)

    const socket = getSocket(undefined, bizId)
    if (bizId) joinBusinessRoom(bizId)
    setSocketConnected(socket.connected)

    const upsertOrder = (incoming: Order) => {
      setOrders(prev => {
        if (incoming.status === 'DELIVERED' || incoming.status === 'CANCELLED') {
          const filtered = prev.filter(o => o.id !== incoming.id)
          cacheOrders(filtered)
          return filtered
        }
        const exists = prev.some(o => o.id === incoming.id)
        const next = exists
          ? prev.map(o => (o.id === incoming.id ? incoming : o))
          : [...prev, incoming]
        next.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        cacheOrders(next)
        return next
      })
    }

    const handleConnect = () => {
      setSocketConnected(true)
      if (bizId) socket.emit('join:business', bizId)
      loadOrders(true)
    }
    const handleDisconnect = () => setSocketConnected(false)

    const handleNewOrder = (order: Order) => {
      upsertOrder(order)
      if (soundRef.current) playKitchenBell()
      toast.custom(() => (
        <div className="bg-gradient-to-r from-red-600 to-orange-500 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 font-bold border border-amber-300/40">
          <Bell className="w-5 h-5 animate-bounce" />
          <span>New Kitchen Order #{order.orderNumber}</span>
        </div>
      ), { duration: 4000 })
    }

    const handleStatusUpdate = (order: Order) => upsertOrder(order)
    const handleItemsAdded = (payload: any) => {
      if (payload?.order) {
        upsertOrder(payload.order)
        if (soundRef.current) playKitchenBell()
        toast(`Items added to Order #${payload.order.orderNumber}!`, { icon: 'ðŸ”¥' })
      }
    }
    const handleItemStatusUpdate = (payload: any) => {
      if (payload?.order) upsertOrder(payload.order)
    }
    const handleKitchenItemUpdated = (data: { orderId: string; itemId: string; status: string }) => {
      setOrders(prev => {
        const next = prev.map(order =>
          order.id !== data.orderId
            ? order
            : {
                ...order,
                items: order.items.map(it =>
                  it.id === data.itemId ? { ...it, status: data.status as any } : it
                ),
              }
        )
        cacheOrders(next)
        return next
      })
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('order:new', handleNewOrder)
    socket.on('order:statusUpdate', handleStatusUpdate)
    socket.on('order:paymentUpdate', handleStatusUpdate)
    socket.on('order:cancelled', handleStatusUpdate)
    socket.on('kitchen:itemsAdded', handleItemsAdded)
    socket.on('order:itemStatusUpdate', handleItemStatusUpdate)
    socket.on('kitchen:itemUpdated', handleKitchenItemUpdated)

    loadOrders(orders.length > 0)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('order:new', handleNewOrder)
      socket.off('order:statusUpdate', handleStatusUpdate)
      socket.off('order:paymentUpdate', handleStatusUpdate)
      socket.off('order:cancelled', handleStatusUpdate)
      socket.off('kitchen:itemsAdded', handleItemsAdded)
      socket.off('order:itemStatusUpdate', handleItemStatusUpdate)
      socket.off('kitchen:itemUpdated', handleKitchenItemUpdated)
    }
  }, [isAuthenticated, business?.id])

  const handleOrderStatus = async (orderId: string, nextStatus: 'PREPARING' | 'READY' | 'DELIVERED') => {
    // Instant optimistic UI update
    setOrders(prev => {
      const next =
        nextStatus === 'DELIVERED'
          ? prev.filter(o => o.id !== orderId)
          : prev.map(o => (o.id === orderId ? { ...o, status: nextStatus } : o))
      cacheOrders(next)
      return next
    })
    try {
      await api.updateOrderStatus(orderId, nextStatus)
    } catch {
      toast.error('Failed to sync order status')
      loadOrders(true)
    }
  }

  const handleItemStatus = async (orderId: string, itemId: string, status: string) => {
    setOrders(prev => {
      const next = prev.map(o =>
        o.id !== orderId
          ? o
          : {
              ...o,
              items: o.items.map(it => (it.id === itemId ? { ...it, status: status as any } : it)),
            }
      )
      cacheOrders(next)
      return next
    })
    try {
      await api.updateOrderItemStatus(orderId, itemId, status)
    } catch {
      toast.error('Failed to update item')
      loadOrders(true)
    }
  }

  const handlePinUnlock = async (pinToTry?: string) => {
    const code = pinToTry || pinInput
    if (code.length < 4) return
    setUnlocking(true)
    try {
      await loginWithPin(code)
      toast.success('Kitchen Display unlocked!')
      setPinInput('')
    } catch (err: any) {
      toast.error(err?.message || 'Invalid Kitchen PIN')
    } finally {
      setUnlocking(false)
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-4" dir="ltr">
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl space-y-5 text-center">
          <img src="/images/flame-logo.png" alt="Flame Kebab House" className="w-16 h-16 mx-auto object-contain" />
          <div>
            <h1 className="text-2xl font-black flex items-center justify-center gap-2">
              <ChefHat className="text-orange-400" size={24} /> Flame Kitchen KDS
            </h1>
            <p className="text-xs text-zinc-400 mt-1">Enter Staff PIN to stream live kitchen tickets</p>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 font-mono text-2xl tracking-[0.4em] text-amber-300 min-h-[52px] flex items-center justify-center">
            {pinInput ? 'â€¢'.repeat(pinInput.length) : <span className="text-xs tracking-normal text-zinc-500">4-digit PIN</span>}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'BS'].map(k => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  if (k === 'C') setPinInput('')
                  else if (k === 'BS') setPinInput(p => p.slice(0, -1))
                  else setPinInput(p => (p.length < 6 ? p + k : p))
                }}
                className="py-3.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-lg font-bold active:scale-95 flex items-center justify-center"
              >
                {k === 'BS' ? <Delete size={18} /> : k}
              </button>
            ))}
          </div>

          <button
            onClick={() => handlePinUnlock()}
            disabled={unlocking || pinInput.length < 4}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 font-black text-sm disabled:opacity-40 flex items-center justify-center gap-2"
          >
            <Lock size={16} /> {unlocking ? 'Unlocking...' : 'Open Kitchen Display'}
          </button>

          <div className="pt-2 border-t border-zinc-800 flex gap-2 justify-center text-xs">
            <button onClick={() => handlePinUnlock('3003')} className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-orange-300 font-semibold">
              Chef PIN (3003)
            </button>
            <button onClick={() => handlePinUnlock('1001')} className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold">
              Admin (1001)
            </button>
          </div>
        </div>
      </div>
    )
  }

  const counts = {
    ALL: orders.length,
    PENDING: orders.filter(o => o.status === 'PENDING').length,
    PREPARING: orders.filter(o => o.status === 'PREPARING').length,
    READY: orders.filter(o => o.status === 'READY').length,
  }
  const visibleOrders =
    statusFilter === 'ALL' ? orders : orders.filter(o => o.status === statusFilter)

  const formatElapsed = (createdAt: string) => {
    const secs = Math.max(0, Math.floor((nowTick - new Date(createdAt).getTime()) / 1000))
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return { text: `${m}:${s.toString().padStart(2, '0')}`, mins: m }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-3 sm:p-5" dir="ltr">
      {/* Top Flame Kitchen Header */}
      <header className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 sm:px-5 mb-5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
        <div className="flex items-center gap-3">
          <img src="/images/flame-logo.png" alt="Flame" className="w-11 h-11 object-contain" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black tracking-tight">FLAME KITCHEN DISPLAY</h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  socketConnected
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                <Radio size={11} className={socketConnected ? 'animate-pulse' : ''} />
                {socketConnected ? 'LIVE SYNC' : 'CONNECTING'}
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              11 Wind Street, Swansea Â· Chef: {user?.name || 'Kitchen'}
            </p>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
          {(['ALL', 'PENDING', 'PREPARING', 'READY'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                statusFilter === tab
                  ? 'bg-gradient-to-r from-red-600 to-orange-500 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {!isOnline && (
            <span className="flex items-center gap-1 px-3 py-1.5 bg-red-600/20 text-red-400 rounded-xl text-xs font-bold">
              <WifiOff className="w-4 h-4" /> Offline
            </span>
          )}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
            title={soundEnabled ? 'Mute Bell' : 'Unmute Bell'}
          >
            {soundEnabled ? <Volume2 size={17} className="text-orange-400" /> : <VolumeX size={17} />}
          </button>
          <button
            onClick={() => loadOrders(false)}
            className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
            title="Sync Now"
          >
            <RefreshCw size={17} className={refreshing ? 'animate-spin text-orange-400' : ''} />
          </button>
          <button
            onClick={() => navigate('/admin/pos')}
            className="px-3.5 py-2 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 text-xs font-bold flex items-center gap-1.5"
          >
            <CreditCard size={14} /> Open POS
          </button>
        </div>
      </header>

      {/* Active Tickets Grid */}
      {visibleOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-zinc-500 bg-zinc-900/40 rounded-3xl border border-zinc-800/70">
          <Utensils className="w-14 h-14 mb-3 text-orange-500/40" />
          <p className="text-xl font-bold text-zinc-300">All Caught Up â€” Grill Pass Clear</p>
          <p className="text-sm mt-1">New customer & cashier orders appear here instantaneously with sound alert</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {visibleOrders.map(order => {
            const elapsed = formatElapsed(order.createdAt)
            const borderTone =
              order.status === 'READY'
                ? 'border-emerald-500/60 shadow-emerald-950/30'
                : order.status === 'PREPARING'
                ? 'border-blue-500/60 shadow-blue-950/30'
                : elapsed.mins >= 12
                ? 'border-red-500 shadow-red-950/40 animate-pulse'
                : 'border-amber-500/50 shadow-orange-950/20'

            return (
              <div
                key={order.id}
                className={`bg-zinc-900 border-2 ${borderTone} rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-xl transition-all`}
              >
                <div>
                  {/* Ticket Header */}
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-2xl font-black text-white">#{order.orderNumber}</h2>
                        <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-[11px] font-bold text-orange-300">
                          {order.table ? `Table ${order.table.number}` : order.type.replace('_', '-')}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {order.customerName || (order.isOnlineOrder ? 'Online Guest' : 'Counter Guest')}
                        {order.paymentStatus === 'PAID' ? ' Â· PAID' : ' Â· UNPAID'}
                      </p>
                    </div>

                    <div className="text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-xs font-black ${
                          elapsed.mins >= 12
                            ? 'bg-red-600 text-white'
                            : elapsed.mins >= 6
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-zinc-800 text-zinc-200'
                        }`}
                      >
                        <Clock size={12} /> {elapsed.text}
                      </span>
                      <div className="mt-1 flex justify-end">
                        <button
                          onClick={() => setPrintOrder(order)}
                          className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1"
                          title="Print Short KOT Slip"
                        >
                          <Printer size={12} /> KOT
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Line Items with Addons & Stuffings */}
                  <div className="py-3 space-y-2.5">
                    {order.items.map(item => {
                      const modNames = resolveOrderItemModifierNames(item)
                      return (
                        <div
                          key={item.id}
                          className={`p-2.5 rounded-xl border transition-all ${
                            item.status === 'READY'
                              ? 'bg-emerald-500/10 border-emerald-500/30'
                              : item.status === 'PREPARING'
                              ? 'bg-blue-500/10 border-blue-500/30'
                              : 'bg-zinc-950 border-zinc-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-base font-black text-amber-400 mr-1.5">{item.quantity}x</span>
                              <span className="font-bold text-sm text-white">{item.menuItem?.name || 'Dish'}</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {item.status === 'PENDING' && (
                                <button
                                  onClick={() => handleItemStatus(order.id, item.id, 'PREPARING')}
                                  className="px-2 py-1 bg-blue-600 hover:bg-blue-500 rounded-lg text-[10px] font-bold"
                                >
                                  Cook
                                </button>
                              )}
                              {item.status === 'PREPARING' && (
                                <button
                                  onClick={() => handleItemStatus(order.id, item.id, 'READY')}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-[10px] font-bold"
                                >
                                  Done
                                </button>
                              )}
                              {item.status === 'READY' && (
                                <CheckCircle size={15} className="text-emerald-400" />
                              )}
                            </div>
                          </div>

                          {modNames.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {modNames.map((m, idx) => (
                                <span key={idx} className="text-[11px] px-2 py-0.5 rounded bg-orange-500/15 text-orange-300 font-semibold">
                                  + {m}
                                </span>
                              ))}
                            </div>
                          )}

                          {item.notes && (
                            <p className="text-xs text-yellow-300 mt-1 font-medium">* {item.notes}</p>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {order.notes && (
                    <div className="bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs p-2.5 rounded-xl font-semibold">
                      ORDER NOTE: {order.notes}
                    </div>
                  )}
                </div>

                {/* Big Touch Order Bump Buttons */}
                <div className="flex gap-2 pt-2 border-t border-zinc-800">
                  {order.status === 'PENDING' && (
                    <button
                      onClick={() => handleOrderStatus(order.id, 'PREPARING')}
                      className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm font-black active:scale-95 transition-all flex items-center justify-center gap-1.5"
                    >
                      <Clock size={16} /> Start Grilling
                    </button>
                  )}
                  {order.status === 'PREPARING' && (
                    <button
                      onClick={() => handleOrderStatus(order.id, 'READY')}
                      className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-black active:scale-95 transition-all flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle size={16} /> Mark Ready
                    </button>
                  )}
                  {order.status === 'READY' && (
                    <button
                      onClick={() => handleOrderStatus(order.id, 'DELIVERED')}
                      className="flex-1 py-3 bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 rounded-xl text-sm font-black active:scale-95 transition-all flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle size={16} /> Bump / Handed Out
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {printOrder && (
        <BrandedReceiptModal
          order={printOrder}
          initialFormat="kot"
          onClose={() => setPrintOrder(null)}
        />
      )}
    </div>
  )
}
