import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  TrendingUp, TrendingDown, ShoppingCart, Table2, DollarSign, Clock,
  Users, Package, ArrowUpRight, CreditCard, Percent,
} from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import api from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import { getSocket } from '../../services/socket'

const StatCard = ({ title, value, sub, icon: Icon, trend, color }: any) => (
  <div className="relative group bg-zinc-900 rounded-2xl p-5 border border-zinc-800 hover:border-orange-500/40 transition-all duration-300 overflow-hidden">
    <div className="absolute inset-0 bg-gradient-to-br from-orange-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
    <div className="relative z-10">
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2.5 rounded-xl ${color || 'bg-orange-500/15'}`}>
          <Icon size={20} className={color ? 'text-white' : 'text-orange-400'} />
        </div>
        {trend !== undefined && (
          <span className={`text-xs font-medium flex items-center gap-1 px-2 py-1 rounded-full ${
            trend >= 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
          }`}>
            {trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {Math.abs(trend).toFixed(1)}%
          </span>
        )}
      </div>
      <div className="text-2xl font-bold text-white">{value}</div>
      <div className="text-sm text-zinc-300 mt-0.5">{title}</div>
      {sub && <div className="text-xs text-zinc-400 mt-1">{sub}</div>}
    </div>
  </div>
)

export default function DashboardPage() {
  const labels: Record<string, string> = {
    'dashboard.total_customers': 'Customers',
    'dashboard.paid_orders': 'Paid Orders',
    'dashboard.menu_items': 'Menu Dishes',
    'dashboard.occupancy_rate': 'Floor Occupancy',
  }
  const label = (k: string) => labels[k] || k
  const { user } = useAuthStore()
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/reports/dashboard')
      return data
    },
    refetchInterval: 60_000,
  })

  const { data: salesData } = useQuery({
    queryKey: ['sales-chart'],
    queryFn: async () => {
      const { data } = await api.get('/reports/sales?period=week')
      return data
    },
  })

  useEffect(() => {
    const socket = getSocket(token || undefined)
    const handleNewData = () => refetch()
    socket.on('order:new', handleNewData)
    socket.on('order:statusUpdate', handleNewData)
    socket.on('order:paymentUpdate', handleNewData)
    return () => {
      socket.off('order:new', handleNewData)
      socket.off('order:statusUpdate', handleNewData)
      socket.off('order:paymentUpdate', handleNewData)
    }
  }, [refetch])

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
    </div>
  )

  const s = data?.sales
  const o = data?.operations

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-3">
        <img src="/images/flame-logo.png" alt="Flame" className="w-12 h-12 object-contain" />
        <div>
          <h1 className="text-xl font-bold text-white">Flame Kebab House Dashboard</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Live Operations Overview · {new Date().toLocaleDateString('en-GB')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Today's Revenue"
          value={`£${Number(s?.today || 0).toFixed(2)}`}
          sub={`Yesterday: £${Number(s?.yesterday || 0).toFixed(2)}`}
          icon={DollarSign}
          color="bg-emerald-500/15"
          trend={s?.growth}
        />
        <StatCard
          title="Today's Orders"
          value={s?.ordersCount || 0}
          sub={`Avg Order: £${Number(s?.avgOrderValue || 0).toFixed(2)}`}
          icon={ShoppingCart}
          color="bg-blue-500/15"
        />
        <StatCard
          title="Pending Orders"
          value={o?.pendingOrders || 0}
          sub="Awaiting preparation"
          icon={Clock}
          color={o?.pendingOrders > 5 ? 'bg-amber-500/15' : 'bg-orange-500/15'}
        />
        <StatCard
          title="Active Tables"
          value={`${o?.tablesOccupied || 0}/${o?.totalTables || 0}`}
          sub="Occupied / Total"
          icon={Table2}
          color="bg-purple-500/15"
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900 rounded-2xl p-4 border border-zinc-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15">
            <Users size={18} className="text-amber-300" />
          </div>
          <div>
            <div className="text-lg font-bold text-white">{o?.totalCustomers || 0}</div>
            <div className="text-xs text-zinc-400">Customers</div>
          </div>
        </div>
        <div className="bg-zinc-900 rounded-2xl p-4 border border-zinc-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15">
            <CreditCard size={18} className="text-emerald-300" />
          </div>
          <div>
            <div className="text-lg font-bold text-white">{s?.paidOrders || 0}</div>
            <div className="text-xs text-zinc-400">Paid Orders</div>
          </div>
        </div>
        <div className="bg-zinc-900 rounded-2xl p-4 border border-zinc-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-500/15">
            <Package size={18} className="text-blue-300" />
          </div>
          <div>
            <div className="text-lg font-bold text-white">{data?.totalItems || 0}</div>
            <div className="text-xs text-zinc-400">Menu Dishes</div>
          </div>
        </div>
        <div className="bg-zinc-900 rounded-2xl p-4 border border-zinc-800 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-orange-500/15">
            <Percent size={18} className="text-orange-400" />
          </div>
          <div>
            <div className="text-lg font-bold text-white">{o?.occupancyRate || 0}%</div>
            <div className="text-xs text-zinc-400">Occupancy Rate</div>
          </div>
        </div>
      </div>

      {salesData?.byDay?.length > 0 && (
        <div className="bg-zinc-900 rounded-2xl p-5 border border-zinc-800 animate-fade-in">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <TrendingUp size={18} className="text-orange-400" />
              7-Day Sales Trend
            </h2>
            <span className="text-xs text-zinc-300 bg-zinc-800 px-2.5 py-1 rounded-lg">Last 7 Days</span>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={salesData.byDay}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="date" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
              <YAxis tick={{ fill: '#a1a1aa', fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  background: '#18181b',
                  border: '1px solid #27272a',
                  borderRadius: 12,
                  color: '#fff',
                }}
                labelStyle={{ color: '#fdba74' }}
              />
              <Line type="monotone" dataKey="total" stroke="#ea580c" strokeWidth={2.5} dot={{ fill: '#f97316', r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {data?.recentOrders?.length > 0 && (
        <div className="bg-zinc-900 rounded-2xl p-5 border border-zinc-800 animate-fade-in">
          <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Clock size={18} className="text-orange-400" />
            Recent Orders
          </h2>
          <div className="space-y-1">
            {data.recentOrders.slice(0, 8).map((order: any, i: number) => (
              <div
                key={order.id}
                className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-zinc-800/70 transition-all duration-200"
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-bold text-amber-300">
                    #{String(order.orderNumber).slice(-3)}
                  </span>
                  <div>
                    <span className="text-sm font-medium text-white">
                      {order.customerName || `Table ${order.table?.number || '-'}`}
                    </span>
                    {order.table && (
                      <span className="text-xs text-zinc-400 ml-2">
                        Table {order.table.number}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                    order.status === 'DELIVERED' ? 'bg-emerald-500/15 text-emerald-300' :
                    order.status === 'PREPARING' ? 'bg-amber-500/15 text-amber-300' :
                    order.status === 'READY' ? 'bg-blue-500/15 text-blue-300' :
                    order.status === 'CANCELLED' ? 'bg-red-500/15 text-red-300' :
                    'bg-zinc-800 text-zinc-300'
                  }`}>
                    {order.status}
                  </span>
                  <span className="text-sm text-amber-400 font-bold">
                    £{Number(order.total || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
