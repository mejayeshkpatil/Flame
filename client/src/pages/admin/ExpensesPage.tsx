import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import { Plus, Edit2, Trash2, TrendingDown, Tag } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

interface Expense {
  id: string
  description: string
  amount: number
  category: string
  date: string
  notes?: string
  createdAt: string
}

export default function ExpensesPage() {
  const { t } = useTranslation()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)

  const loadExpenses = () => {
    api.get('/expenses')
      .then(res => setExpenses(res.data))
      .catch(() => toast.error('Failed to load expenses'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadExpenses() }, [])

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = {
      description: form.get('description'),
      amount: parseFloat(form.get('amount') as string),
      category: form.get('category'),
      notes: form.get('notes'),
      date: new Date().toISOString(),
    }
    try {
      if (editingExpense) {
        await api.put(`/expenses/${editingExpense.id}`, data)
        toast.success('Expense updated')
      } else {
        await api.post('/expenses', data)
        toast.success('Expense added')
      }
      setShowModal(false)
      setEditingExpense(null)
      loadExpenses()
    } catch { toast.error('Failed to save expense') }
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t('confirm_delete'))) return
    try {
      await api.delete(`/expenses/${id}`)
      toast.success('Expense deleted')
      loadExpenses()
    } catch { toast.error('Delete failed') }
  }

  const total = expenses.reduce((sum, e) => sum + e.amount, 0)

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('nav.expenses')}</h1>
          <p className="text-sm text-zinc-400 mt-0.5">Track store purchases, supplies, and overheads</p>
        </div>
        <button onClick={() => { setEditingExpense(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> Add Expense
        </button>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
        <div className="flex items-center gap-3 text-lg font-bold">
          <TrendingDown className="text-red-400" size={24} />
          <span>Total Expenses: <span className="text-red-400">£{total.toFixed(2)}</span></span>
        </div>
      </div>

      <div className="grid gap-3">
        {expenses.map(expense => (
          <div key={expense.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-500/15 rounded-xl flex items-center justify-center">
                <Tag className="text-red-400" size={18} />
              </div>
              <div>
                <h3 className="font-semibold text-white">{expense.description}</h3>
                <p className="text-xs text-zinc-400">{expense.category} · {new Date(expense.createdAt).toLocaleDateString('en-GB')}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-red-400">£{expense.amount.toFixed(2)}</span>
              <button onClick={() => { setEditingExpense(expense); setShowModal(true) }} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-300"><Edit2 size={16} /></button>
              <button onClick={() => handleDelete(expense.id)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
        {!expenses.length && <p className="text-zinc-500 text-center py-10">{t('no_data')}</p>}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4" onClick={() => setShowModal(false)}>
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="font-bold text-lg mb-4 text-white">{editingExpense ? t('edit') : 'Add Expense'}</h2>
            <form onSubmit={handleSave} className="space-y-4">
              <input name="description" defaultValue={editingExpense?.description} placeholder="Description" className="input-field" required />
              <input name="amount" type="number" step="0.01" defaultValue={editingExpense?.amount} placeholder="Amount (£)" className="input-field" required />
              <select name="category" defaultValue={editingExpense?.category || 'Supplies'} className="input-field">
                <option value="Supplies">Supplies & Stock</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Payroll">Payroll</option>
                <option value="Utilities">Utilities</option>
                <option value="Other">Other</option>
              </select>
              <textarea name="notes" defaultValue={editingExpense?.notes || ''} placeholder="Notes" className="input-field" rows={2} />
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
