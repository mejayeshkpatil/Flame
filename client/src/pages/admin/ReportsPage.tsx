import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts'
import toast from 'react-hot-toast'
import { useTranslation } from '../../i18n/useTranslation'

const COLORS = ['#ea580c', '#dc2626', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6']

export default function ReportsPage() {
  const { t } = useTranslation()
  const [salesData, setSalesData] = useState<any[]>([])
  const [categoryData, setCategoryData] = useState<any[]>([])
  const [employeeData, setEmployeeData] = useState<any[]>([])
  const [period, setPeriod] = useState('7')
  const [loading, setLoading] = useState(true)

  const loadReports = () => {
    const from = new Date()
    from.setDate(from.getDate() - parseInt(period))
    const params = `from=${from.toISOString()}`

    Promise.all([
      api.getSalesReport(`${params}&groupBy=day`),
      api.getCategoryReport(params),
      api.getEmployeeReport(params),
    ])
      .then(([sales, cats, emps]) => {
        setSalesData(sales)
        setCategoryData(cats)
        setEmployeeData(emps)
      })
      .catch(() => toast.error('Failed to load analytics reports'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadReports() }, [period])

  const totalSales = salesData.reduce((sum, d) => sum + d.total, 0)
  const totalOrders = salesData.reduce((sum, d) => sum + d.count, 0)

  if (loading) return <div className="flex justify-center py-20"><div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('reports.title')}</h1>
          <p className="text-zinc-400 text-sm">{t('reports.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          {['7', '30', '90'].map(d => (
            <button
              key={d}
              onClick={() => setPeriod(d)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                period === d ? 'bg-orange-500 text-white' : 'bg-zinc-900 border border-zinc-800 text-zinc-300'
              }`}
            >
              {d === '7' ? t('reports.period.7days') : d === '30' ? t('reports.period.30days') : t('reports.period.90days')}
            </button>
          ))}
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <p className="text-2xl font-black text-amber-400">£{totalSales.toFixed(2)}</p>
          <p className="text-sm text-zinc-400 mt-1">{t('reports.total_sales')}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <p className="text-2xl font-black text-white">{totalOrders}</p>
          <p className="text-sm text-zinc-400 mt-1">{t('reports.total_orders')}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <p className="text-2xl font-black text-emerald-400">£{totalOrders > 0 ? (totalSales / totalOrders).toFixed(2) : '0.00'}</p>
          <p className="text-sm text-zinc-400 mt-1">{t('reports.avg_order')}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <p className="text-2xl font-black text-orange-400">{categoryData.reduce((s, c) => s + c.totalSold, 0)}</p>
          <p className="text-sm text-zinc-400 mt-1">{t('reports.total_items_sold')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4">{t('reports.daily_sales')}</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#a1a1aa' }} tickFormatter={v => v.slice(5)} />
                <YAxis tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                <Tooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }} />
                <Bar dataKey="total" fill="#ea580c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="font-bold mb-4">{t('reports.sales_by_category')}</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="revenue"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  innerRadius={50}
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {categoryData.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
        <h2 className="font-bold mb-4">{t('reports.category_details')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-3 px-2">{t('reports.category')}</th>
                <th className="py-3 px-2">{t('reports.quantity_sold')}</th>
                <th className="py-3 px-2">{t('reports.revenue')}</th>
                <th className="py-3 px-2">{t('reports.percentage')}</th>
              </tr>
            </thead>
            <tbody>
              {categoryData.map(cat => {
                const totalRev = categoryData.reduce((s, c) => s + c.revenue, 0)
                const pct = totalRev > 0 ? ((cat.revenue / totalRev) * 100).toFixed(1) : 0
                return (
                  <tr key={cat.id} className="border-b border-zinc-800/60 last:border-0 hover:bg-zinc-800/40">
                    <td className="py-3 px-2 font-medium text-white">{cat.name}</td>
                    <td className="py-3 px-2 text-zinc-300">{cat.totalSold}</td>
                    <td className="py-3 px-2 text-amber-400 font-semibold">£{cat.revenue.toFixed(2)}</td>
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-zinc-800 rounded-full h-2">
                          <div className="bg-orange-500 h-2 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-xs text-zinc-300">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
        <h2 className="font-bold mb-4">{t('reports.employee_performance')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-3 px-2">{t('reports.employee')}</th>
                <th className="py-3 px-2">{t('reports.employee_role')}</th>
                <th className="py-3 px-2">{t('reports.employee_orders')}</th>
                <th className="py-3 px-2">{t('reports.employee_sales')}</th>
              </tr>
            </thead>
            <tbody>
              {employeeData.map(emp => (
                <tr key={emp.id} className="border-b border-zinc-800/60 last:border-0 hover:bg-zinc-800/40">
                  <td className="py-3 px-2 font-medium text-white">{emp.name}</td>
                  <td className="py-3 px-2 text-orange-300">{emp.role}</td>
                  <td className="py-3 px-2 text-zinc-300">{emp.orderCount}</td>
                  <td className="py-3 px-2 text-amber-400 font-semibold">£{emp.totalSales.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
