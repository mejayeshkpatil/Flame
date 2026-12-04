import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../../services/api'
import { getSocket, joinBusinessRoom } from '../../services/socket'
import { useAuthStore } from '../../store/authStore'
import { Table } from '../../types'
import FloorPlanCanvas from '../../components/FloorPlanCanvas'
import {
  Plus, QrCode, Edit2, Trash2, Grid3X3, Table2,
  CreditCard, X, Printer, Move, Save, CheckCircle2,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from '../../i18n/useTranslation'

const statusConfig: Record<string, { label: string; color: string; border: string; bg: string }> = {
  AVAILABLE: { label: 'Available', color: 'text-emerald-300', border: 'border-emerald-500/30', bg: 'bg-emerald-500/10' },
  OCCUPIED: { label: 'Occupied', color: 'text-red-300', border: 'border-red-500/30', bg: 'bg-red-500/10' },
  RESERVED: { label: 'Reserved', color: 'text-amber-300', border: 'border-amber-500/30', bg: 'bg-amber-500/10' },
  MAINTENANCE: { label: 'Closed', color: 'text-zinc-400', border: 'border-zinc-500/30', bg: 'bg-zinc-600/30' },
}

export default function TablesPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { business } = useAuthStore()
  const [tables, setTables] = useState<Table[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingTable, setEditingTable] = useState<Table | null>(null)
  const [selectedTable, setSelectedTable] = useState<Table | null>(null)
  const [qrTable, setQrTable] = useState<Table | null>(null)
  const [viewMode, setViewMode] = useState<'floor' | 'grid'>('floor')
  const [editLayout, setEditLayout] = useState(false)
  const [savingLayout, setSavingLayout] = useState(false)

  const loadTables = () => {
    api.getTables()
      .then(setTables)
      .catch(() => toast.error(t('errors.load_failed')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadTables()
    if (!business?.id) return
    const socket = getSocket(undefined, business.id)
    joinBusinessRoom(business.id)
    const onLiveTableChange = () => loadTables()
    socket.on('table:updated', onLiveTableChange)
    socket.on('order:new', onLiveTableChange)
    socket.on('order:statusUpdate', onLiveTableChange)
    socket.on('order:paymentUpdate', onLiveTableChange)
    socket.on('order:cancelled', onLiveTableChange)
    return () => {
      socket.off('table:updated', onLiveTableChange)
      socket.off('order:new', onLiveTableChange)
      socket.off('order:statusUpdate', onLiveTableChange)
      socket.off('order:paymentUpdate', onLiveTableChange)
      socket.off('order:cancelled', onLiveTableChange)
    }
  }, [business?.id])

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = {
      number: form.get('number') as string,
      capacity: parseInt(form.get('capacity') as string) || 4,
      shape: (form.get('shape') as string) || 'SQUARE',
      zone: (form.get('zone') as string) || 'Main Hall',
    }
    try {
      if (editingTable) {
        await api.updateTable(editingTable.id, data)
        toast.success('Table updated')
      } else {
        await api.createTable(data)
        toast.success('Table added to floor plan')
      }
      setShowModal(false)
      setEditingTable(null)
      loadTables()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  const handleSaveLayout = async () => {
    setSavingLayout(true)
    try {
      await api.updateTableLayout(
        tables.map((tbl, i) => ({
          id: tbl.id,
          posX: tbl.posX ?? (8 + (i % 4) * 22),
          posY: tbl.posY ?? (12 + Math.floor(i / 4) * 28),
          shape: tbl.shape,
          zone: tbl.zone,
        }))
      )
      toast.success('Floor plan layout saved!')
      setEditLayout(false)
      loadTables()
    } catch {
      toast.error('Failed to save floor layout')
    } finally {
      setSavingLayout(false)
    }
  }

  const handleRegenerateQr = async (id: string) => {
    try {
      await api.regenerateTableQr(id)
      toast.success('Table QR regenerated')
      loadTables()
    } catch {
      toast.error('Failed to update QR')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this table from the floor plan?')) return
    try {
      await api.deleteTable(id)
      toast.success('Table removed')
      setSelectedTable(null)
      loadTables()
    } catch {
      toast.error('Failed to remove table')
    }
  }

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await api.updateTableStatus(id, status)
      toast.success(`Table status set to ${status}`)
      setSelectedTable(prev => (prev && prev.id === id ? { ...prev, status: status as any } : prev))
      loadTables()
    } catch {
      toast.error('Failed to update status')
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-2 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Floor Plan & Tables</h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            Tap any table to take a POS order, or toggle Edit Floor to arrange table positions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'floor' && (
            editLayout ? (
              <>
                <button
                  onClick={handleSaveLayout}
                  disabled={savingLayout}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center gap-1.5"
                >
                  <Save size={16} /> {savingLayout ? 'Saving...' : 'Save Floor Layout'}
                </button>
                <button
                  onClick={() => { setEditLayout(false); loadTables() }}
                  className="px-3.5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-semibold"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={() => setEditLayout(true)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-orange-300 text-sm font-semibold flex items-center gap-1.5"
              >
                <Move size={15} /> Arrange Floor
              </button>
            )
          )}

          <div className="flex bg-zinc-900 rounded-xl p-1 border border-zinc-800">
            <button
              onClick={() => setViewMode('floor')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                viewMode === 'floor' ? 'bg-orange-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Table2 size={15} /> Floor Map
            </button>
            <button
              onClick={() => { setViewMode('grid'); setEditLayout(false) }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                viewMode === 'grid' ? 'bg-orange-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Grid3X3 size={15} /> Grid
            </button>
          </div>

          <button
            onClick={() => { setEditingTable(null); setShowModal(true) }}
            className="bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white text-sm font-bold py-2.5 px-4 rounded-xl flex items-center gap-1.5 shadow"
          >
            <Plus size={16} /> Add Table
          </button>
        </div>
      </div>

      {viewMode === 'floor' ? (
        <FloorPlanCanvas
          tables={tables}
          editable={editLayout}
          currencySymbol="£"
          onSelectTable={(tbl) => {
            if (!editLayout) setSelectedTable(tbl)
          }}
          onChangePositions={setTables}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {tables.map((table) => {
            const cfg = statusConfig[table.status] || statusConfig.AVAILABLE
            return (
              <div
                key={table.id}
                onClick={() => setSelectedTable(table)}
                className={`bg-zinc-900 rounded-2xl p-4 text-center border-2 cursor-pointer transition-all hover:scale-105 ${cfg.border}`}
              >
                <div className="text-3xl font-black text-white mb-1">T{table.number}</div>
                <div className="text-xs text-zinc-400 mb-2">
                  {table.capacity} seats · {table.zone || 'Main Hall'}
                </div>
                <div className={`text-xs font-bold mb-3 ${cfg.color}`}>
                  {table.activeOrder ? `£${table.activeOrder.total.toFixed(2)} Open` : cfg.label}
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); navigate(`/admin/pos?tableId=${table.id}`) }}
                  className="w-full py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center justify-center gap-1"
                >
                  <CreditCard size={13} /> POS Order
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Selected Table Touch Drawer / Modal */}
      {selectedTable && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 rounded-3xl p-6 max-w-sm w-full border border-zinc-800 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-white">Table {selectedTable.number}</h3>
                <p className="text-xs text-zinc-400">
                  {selectedTable.capacity} seats · {selectedTable.zone || 'Main Hall'} · {selectedTable.shape || 'SQUARE'}
                </p>
              </div>
              <button onClick={() => setSelectedTable(null)} className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            {selectedTable.activeOrder && (
              <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-sm flex items-center justify-between">
                <span>Active Order #{selectedTable.activeOrder.orderNumber}</span>
                <span className="font-black">£{selectedTable.activeOrder.total.toFixed(2)}</span>
              </div>
            )}

            <button
              onClick={() => navigate(`/admin/pos?tableId=${selectedTable.id}`)}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-red-600 to-orange-500 hover:brightness-110 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg"
            >
              <CreditCard size={18} />
              {selectedTable.activeOrder ? 'Open Tab in Touch POS' : 'Take Order in Touch POS'}
            </button>

            <div>
              <p className="text-xs font-semibold text-zinc-400 mb-2">Quick Status</p>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(statusConfig).map(([key, cfg]) => (
                  <button
                    key={key}
                    onClick={() => handleStatusChange(selectedTable.id, key)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 ${
                      selectedTable.status === key
                        ? `${cfg.bg} ${cfg.border} ${cfg.color}`
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {selectedTable.status === key && <CheckCircle2 size={13} />}
                    {cfg.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-zinc-800">
              <button
                onClick={() => { setQrTable(selectedTable); setSelectedTable(null) }}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1"
              >
                <QrCode size={14} /> Table QR
              </button>
              <button
                onClick={() => { setEditingTable(selectedTable); setShowModal(true); setSelectedTable(null) }}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1"
              >
                <Edit2 size={14} /> Edit
              </button>
              <button
                onClick={() => handleDelete(selectedTable.id)}
                className="py-2.5 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-400 flex items-center justify-center"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table QR Modal */}
      {qrTable && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white text-zinc-900 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-lg">Table {qrTable.number} QR Order</h3>
              <button onClick={() => setQrTable(null)} className="text-zinc-500 hover:text-zinc-900">
                <X size={20} />
              </button>
            </div>
            <div className="flex flex-col items-center bg-zinc-50 rounded-2xl p-5 border border-zinc-200">
              <QRCodeSVG
                value={`${window.location.origin}/menu?businessId=${business?.id || ''}&tableId=${qrTable.id}&table=${qrTable.number}`}
                size={190}
                level="M"
              />
              <p className="mt-3 font-black text-sm text-zinc-900">FLAME KEBAB HOUSE — TABLE {qrTable.number}</p>
              <p className="text-xs text-zinc-500">Scan to browse menu & order from this table</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleRegenerateQr(qrTable.id)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold"
              >
                Regenerate QR
              </button>
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Printer size={14} /> Print QR
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Table Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 rounded-3xl p-6 max-w-sm w-full border border-zinc-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingTable ? `Edit Table ${editingTable.number}` : 'Add Floor Table'}
              </h2>
              <button onClick={() => { setShowModal(false); setEditingTable(null) }} className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Table Number</label>
                <input name="number" defaultValue={editingTable?.number || ''} className="input-field" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Seats</label>
                  <input name="capacity" type="number" defaultValue={editingTable?.capacity || 4} className="input-field" required min={1} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Shape</label>
                  <select name="shape" defaultValue={editingTable?.shape || 'SQUARE'} className="input-field">
                    <option value="SQUARE">Square</option>
                    <option value="ROUND">Round</option>
                    <option value="RECT">Booth / Rect</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Floor Zone</label>
                <select name="zone" defaultValue={editingTable?.zone || 'Main Hall'} className="input-field">
                  <option value="Window">Wind St Window</option>
                  <option value="Main Hall">Main Hall</option>
                  <option value="VIP Booth">VIP Booth</option>
                  <option value="Patio">Patio</option>
                </select>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="submit" className="flex-1 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm">
                  {editingTable ? 'Save Changes' : 'Add Table'}
                </button>
                <button type="button" onClick={() => { setShowModal(false); setEditingTable(null) }} className="px-4 py-3 rounded-xl bg-zinc-800 text-zinc-200 font-semibold text-sm">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
