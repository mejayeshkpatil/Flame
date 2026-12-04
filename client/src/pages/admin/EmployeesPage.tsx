import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import { Employee, Shift } from '../../types'
import { Plus, Edit2, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from '../../i18n/useTranslation'

export default function EmployeesPage() {
  const { t } = useTranslation()
  const roleText: Record<string, string> = {
    ADMIN: t('roles.ADMIN'),
    MANAGER: t('roles.MANAGER'),
    CASHIER: t('roles.CASHIER'),
    WAITER: t('roles.WAITER'),
    CHEF: t('roles.CHEF'),
  }
  const [employees, setEmployees] = useState<Employee[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [showShiftModal, setShowShiftModal] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null)
  const [editingShift, setEditingShift] = useState<Shift | null>(null)

  const loadData = () => {
    Promise.all([api.getEmployees(), api.getShifts()])
      .then(([emps, shs]) => { setEmployees(emps); setShifts(shs) })
      .catch(() => toast.error('Failed to load staff data'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadData() }, [])

  const handleSaveEmployee = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = {
      name: form.get('name'),
      email: form.get('email'),
      phone: form.get('phone'),
      role: form.get('role'),
      pin: form.get('pin') || undefined,
      password: form.get('password') || undefined,
      shiftId: form.get('shiftId') || undefined,
    }
    try {
      if (editingEmployee) {
        await api.updateEmployee(editingEmployee.id, data)
        toast.success('Employee updated')
      } else {
        await api.createEmployee(data)
        toast.success('Employee added')
      }
      setShowModal(false)
      setEditingEmployee(null)
      loadData()
    } catch (err: any) { toast.error(err.message) }
  }

  const handleSaveShift = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = {
      name: form.get('name'),
      nameAr: form.get('name'),
      startTime: form.get('startTime'),
      endTime: form.get('endTime'),
      days: 127,
    }
    try {
      if (editingShift) {
        await api.updateShift(editingShift.id, data)
        toast.success('Shift updated')
      } else {
        await api.createShift(data)
        toast.success('Shift added')
      }
      setShowShiftModal(false)
      setEditingShift(null)
      loadData()
    } catch (err: any) { toast.error(err.message) }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Deactivate this employee?')) return
    try {
      await api.deleteEmployee(id)
      toast.success('Employee deactivated')
      loadData()
    } catch { toast.error('Delete failed') }
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('employees.title')}</h1>
          <p className="text-zinc-400 text-sm">{t('employees.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setEditingShift(null); setShowShiftModal(true) }} className="btn-secondary text-sm py-2">
            <Plus size={16} className="inline mr-1" /> {t('employees.add_shift')}
          </button>
          <button onClick={() => { setEditingEmployee(null); setShowModal(true) }} className="btn-primary text-sm py-2">
            <Plus size={16} className="inline mr-1" /> {t('employees.add')}
          </button>
        </div>
      </div>

      {/* Shifts */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
        <h2 className="font-bold mb-4">{t('employees.shifts')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {shifts.map(shift => (
            <div key={shift.id} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-white">{shift.name}</h3>
                <div className="flex gap-1">
                  <button onClick={() => { setEditingShift(shift); setShowShiftModal(true) }} className="p-1 hover:bg-zinc-800 rounded text-zinc-300"><Edit2 size={14} /></button>
                  <button onClick={() => { if (confirm('Delete shift?')) api.deleteShift(shift.id).then(loadData) }} className="p-1 hover:bg-red-500/20 text-red-400 rounded"><Trash2 size={14} /></button>
                </div>
              </div>
              <p className="text-sm text-zinc-400">{shift.startTime} - {shift.endTime}</p>
              <p className="text-xs text-zinc-500 mt-1">{shift._count?.users || 0} {t('employees.employee_count')}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Employees */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
        <h2 className="font-bold mb-4">Staff Roster</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-3 px-2">{t('employees.name')}</th>
                <th className="py-3 px-2">{t('employees.email')}</th>
                <th className="py-3 px-2">{t('employees.role')}</th>
                <th className="py-3 px-2">{t('employees.shift')}</th>
                <th className="py-3 px-2">{t('employees.status')}</th>
                <th className="py-3 px-2 text-right">{t('employees.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {employees.map(emp => (
                <tr key={emp.id} className="border-b border-zinc-800/60 last:border-0 hover:bg-zinc-800/40">
                  <td className="py-3 px-2 font-medium text-white">{emp.name}</td>
                  <td className="py-3 px-2 text-zinc-400">{emp.email}</td>
                  <td className="py-3 px-2 text-orange-300">{roleText[emp.role] || emp.role}</td>
                  <td className="py-3 px-2 text-zinc-300">{emp.shift?.name || '-'}</td>
                  <td className="py-3 px-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${emp.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>
                      {emp.isActive ? t('employees.active') : t('employees.inactive')}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-right">
                    <button onClick={() => { setEditingEmployee(emp); setShowModal(true) }} className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-300">
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => handleDelete(emp.id)} className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-lg ml-1">
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Employee Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-lg w-full">
            <h2 className="text-xl font-bold mb-4 text-white">{editingEmployee ? t('edit') : t('employees.add')}</h2>
            <form onSubmit={handleSaveEmployee} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.name')}</label>
                  <input name="name" defaultValue={editingEmployee?.name} className="input-field" required />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.email')}</label>
                  <input name="email" type="email" defaultValue={editingEmployee?.email} className="input-field" required />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.phone')}</label>
                  <input name="phone" defaultValue={editingEmployee?.phone} className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.role')}</label>
                  <select name="role" defaultValue={editingEmployee?.role || 'WAITER'} className="input-field">
                    {Object.entries(roleText).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
              </div>
              {!editingEmployee && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.password')}</label>
                    <input name="password" type="password" className="input-field" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.pin')}</label>
                    <input name="pin" className="input-field" placeholder={t('employees.pin_placeholder')} />
                  </div>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.shift')}</label>
                <select name="shiftId" defaultValue={editingEmployee?.shiftId || ''} className="input-field">
                  <option value="">{t('employees.none')}</option>
                  {shifts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="flex gap-3">
                <button type="submit" className="btn-primary flex-1">{editingEmployee ? t('save') : t('add')}</button>
                <button type="button" onClick={() => { setShowModal(false); setEditingEmployee(null) }} className="btn-secondary flex-1">{t('cancel')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shift Modal */}
      {showShiftModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-sm w-full">
            <h2 className="text-xl font-bold mb-4 text-white">{editingShift ? t('edit') : t('employees.add_shift')}</h2>
            <form onSubmit={handleSaveShift} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-300">Shift Name</label>
                <input name="name" defaultValue={editingShift?.name || ''} className="input-field" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.start_time')}</label>
                  <input name="startTime" type="time" defaultValue={editingShift?.startTime || '18:00'} className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 text-zinc-300">{t('employees.end_time')}</label>
                  <input name="endTime" type="time" defaultValue={editingShift?.endTime || '03:00'} className="input-field" />
                </div>
              </div>
              <div className="flex gap-3">
                <button type="submit" className="btn-primary flex-1">{editingShift ? t('save') : t('add')}</button>
                <button type="button" onClick={() => { setShowShiftModal(false); setEditingShift(null) }} className="btn-secondary flex-1">{t('cancel')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
