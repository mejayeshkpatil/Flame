import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import { Shift } from '../../types'
import { Plus, Edit2, Trash2, Clock } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function ShiftsPage() {
  const { t } = useTranslation()
  const [shifts, setShifts] = useState<Shift[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingShift, setEditingShift] = useState<Shift | null>(null)

  const loadShifts = () => {
    api.get('/employees/shifts')
      .then(res => setShifts(res.data))
      .catch(() => toast.error('Failed to load shifts'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadShifts() }, [])

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = {
      name: form.get('name'),
      nameAr: form.get('name'),
      startTime: form.get('startTime'),
      endTime: form.get('endTime'),
    }
    try {
      if (editingShift) {
        await api.put(`/employees/shifts/${editingShift.id}`, data)
        toast.success('Shift updated')
      } else {
        await api.post('/employees/shifts', data)
        toast.success('Shift added')
      }
      setShowModal(false)
      setEditingShift(null)
      loadShifts()
    } catch { toast.error('Failed to save shift') }
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t('confirm_delete'))) return
    try {
      await api.delete(`/employees/shifts/${id}`)
      toast.success('Shift deleted')
      loadShifts()
    } catch { toast.error('Delete failed') }
  }

  const getDays = (mask: number) => DAYS.filter((_, i) => mask & (1 << i))

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('nav.shifts')}</h1>
          <p className="text-sm text-zinc-400 mt-0.5">{t('employees.subtitle')}</p>
        </div>
        <button onClick={() => { setEditingShift(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {t('employees.add_shift')}
        </button>
      </div>

      <div className="grid gap-4">
        {shifts.map(shift => (
          <div key={shift.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-orange-500/15 rounded-xl flex items-center justify-center">
                <Clock className="text-orange-400" size={24} />
              </div>
              <div>
                <h3 className="font-semibold text-white">{shift.name}</h3>
                <p className="text-sm text-zinc-400">{shift.startTime} - {shift.endTime}</p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {getDays(shift.days).map(d => (
                    <span key={d} className="text-xs bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">{d}</span>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {shift._count && <span className="text-xs text-zinc-400">{shift._count.users} staff</span>}
              <button onClick={() => { setEditingShift(shift); setShowModal(true) }} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-300"><Edit2 size={16} /></button>
              <button onClick={() => handleDelete(shift.id)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
        {!shifts.length && <p className="text-zinc-500 text-center py-10">{t('no_data')}</p>}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4" onClick={() => setShowModal(false)}>
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-bold text-lg mb-4 text-white">{editingShift ? t('edit') : t('employees.add_shift')}</h2>
            <form onSubmit={handleSave} className="space-y-4">
              <input name="name" defaultValue={editingShift?.name} placeholder="Shift Name (e.g. Late Wind St Shift)" className="input-field" required />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-zinc-300 mb-1 block">Start Time</label>
                  <input type="time" name="startTime" defaultValue={editingShift?.startTime || '18:00'} className="input-field" required />
                </div>
                <div>
                  <label className="text-sm text-zinc-300 mb-1 block">End Time</label>
                  <input type="time" name="endTime" defaultValue={editingShift?.endTime || '03:00'} className="input-field" required />
                </div>
              </div>
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">{t('cancel')}</button>
                <button type="submit" className="btn-primary">{t('save')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
