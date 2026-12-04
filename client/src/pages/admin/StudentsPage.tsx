import { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import { StudentMember } from '../../types'
import {
  GraduationCap, Plus, Search, QrCode, CheckCircle2, Ban, X, Copy, Printer,
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function StudentsPage() {
  const { business } = useAuthStore()
  const [students, setStudents] = useState<StudentMember[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [qrModalStudent, setQrModalStudent] = useState<StudentMember | null>(null)
  const [form, setForm] = useState({
    fullName: '',
    studentIdNumber: '',
    university: '',
    phone: '',
    email: '',
  })

  const loadStudents = (q?: string) => {
    setLoading(true)
    api.getStudents(q)
      .then(setStudents)
      .catch(() => toast.error('Failed to load student members'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadStudents()
  }, [])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    loadStudents(search)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const created = await api.registerStudentMember({
        businessId: business?.id,
        ...form,
      })
      toast.success('Student membership pass created')
      setShowCreate(false)
      setForm({ fullName: '', studentIdNumber: '', university: '', phone: '', email: '' })
      loadStudents(search)
      setQrModalStudent(created)
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Could not create student member')
    }
  }

  const handleToggleStatus = async (student: StudentMember) => {
    const nextStatus = student.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
    try {
      await api.updateStudent(student.id, { status: nextStatus })
      toast.success(`Pass ${nextStatus === 'ACTIVE' ? 'activated' : 'suspended'}`)
      loadStudents(search)
    } catch {
      toast.error('Failed to update student status')
    }
  }

  const currency = business?.currency === 'GBP' || !business?.currency ? '£' : business.currency === 'USD' ? '$' : business.currency

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-xl font-bold text-surface-50 flex items-center gap-2">
            <GraduationCap className="text-orange-400" size={24} />
            Flame Student Club (QR Passes)
          </h1>
          <p className="text-sm text-surface-400 mt-1">
            Issue and manage student QR membership passes ({business?.studentDiscountPercent ?? 15}% discount)
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold py-2.5 px-4 rounded-xl flex items-center gap-2 transition-all"
        >
          <Plus size={16} />
          Issue Student Pass
        </button>
      </div>

      {/* Search */}
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, Student ID, phone, or FLAME-STU-..."
            className="w-full bg-surface-800 border border-surface-600/40 rounded-xl py-2.5 pl-10 pr-4 text-sm text-surface-50 placeholder-surface-400 focus:outline-none focus:border-orange-500"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-surface-700 hover:bg-surface-600 text-sm font-medium text-surface-100"
        >
          Search
        </button>
      </form>

      {/* Table */}
      <div className="bg-surface-800 rounded-2xl border border-surface-600/40 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
          </div>
        ) : students.length === 0 ? (
          <div className="text-center py-16 text-surface-400">
            <GraduationCap className="w-12 h-12 mx-auto mb-3 text-surface-500" />
            <p>No student members found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-surface-900/60 text-surface-400 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Student ID</th>
                  <th className="px-4 py-3">QR Token</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Orders / Saved</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-700/60">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-700/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-surface-50">{s.fullName}</p>
                      <p className="text-xs text-surface-400">{s.university || s.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-surface-200 font-mono text-xs">{s.studentIdNumber}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-300 border border-orange-500/30">
                        {s.qrToken}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-400">{s.discountPercent}%</td>
                    <td className="px-4 py-3 text-surface-300">
                      {s.totalOrders} orders · {currency}
                      {(s.totalSaved || 0).toFixed(2)} saved
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          s.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {s.status === 'ACTIVE' ? <CheckCircle2 size={12} /> : <Ban size={12} />}
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        onClick={() => setQrModalStudent(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-700 hover:bg-surface-600 text-xs text-surface-100"
                      >
                        <QrCode size={14} /> QR Pass
                      </button>
                      <button
                        onClick={() => handleToggleStatus(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-700 hover:bg-surface-600 text-xs text-surface-300"
                      >
                        {s.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface-800 rounded-2xl p-6 w-full max-w-md border border-surface-600/40">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-surface-50">Issue Student QR Pass</h2>
              <button onClick={() => setShowCreate(false)} className="text-surface-400 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                required
                placeholder="Full Name *"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full bg-surface-900 border border-surface-600 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Student ID *"
                  value={form.studentIdNumber}
                  onChange={(e) => setForm({ ...form, studentIdNumber: e.target.value })}
                  className="w-full bg-surface-900 border border-surface-600 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
                <input
                  required
                  placeholder="Phone *"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full bg-surface-900 border border-surface-600 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <input
                placeholder="University / College"
                value={form.university}
                onChange={(e) => setForm({ ...form, university: e.target.value })}
                className="w-full bg-surface-900 border border-surface-600 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
              <input
                type="email"
                placeholder="Email (optional)"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full bg-surface-900 border border-surface-600 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm"
                >
                  Create & Show QR
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2.5 rounded-xl bg-surface-700 text-surface-200 text-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Card Modal */}
      {qrModalStudent && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white text-surface-900 rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">Flame Student QR Card</h3>
              <button onClick={() => setQrModalStudent(null)} className="text-surface-500 hover:text-surface-900">
                <X size={20} />
              </button>
            </div>
            <div className="flex flex-col items-center bg-surface-50 rounded-2xl p-5 border border-surface-100">
              <QRCodeSVG
                value={`${window.location.origin}/menu?businessId=${business?.id || ''}&studentQr=${qrModalStudent.qrToken}`}
                size={180}
                level="M"
              />
              <p className="mt-3 font-mono font-bold text-orange-600">{qrModalStudent.qrToken}</p>
              <p className="text-sm font-semibold mt-1">{qrModalStudent.fullName}</p>
              <p className="text-xs text-surface-500">
                {qrModalStudent.studentIdNumber} · {qrModalStudent.discountPercent}% Student Discount
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(qrModalStudent.qrToken)
                  toast.success('Copied QR token')
                }}
                className="flex-1 py-2.5 rounded-xl bg-surface-100 hover:bg-surface-200 text-surface-800 text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <Copy size={15} /> Copy Code
              </button>
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <Printer size={15} /> Print
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
