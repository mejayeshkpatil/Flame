import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import { Offer } from '../../types'
import { Plus, Edit2, Trash2, Tag, ToggleLeft, ToggleRight, X } from 'lucide-react'
import toast from 'react-hot-toast'

const OFFER_IMAGES = [
  '/images/cat-loaded-box.jpg',
  '/images/cat-doner.jpg',
  '/images/cat-grills.jpg',
  '/images/cat-burgers.jpg',
  '/images/cat-pizza.jpg',
  '/images/cat-wraps.jpg',
  '/images/cat-chicken.jpg',
  '/images/cat-chips.jpg',
]

export default function OffersManagementPage() {
  const [offers, setOffers] = useState<Offer[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingOffer, setEditingOffer] = useState<Offer | null>(null)

  const loadOffers = () => {
    api.getOffers()
      .then(setOffers)
      .catch(() => toast.error('Failed to load offers'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadOffers() }, [])

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const payload = {
      title: form.get('title'),
      subtitle: form.get('subtitle'),
      description: form.get('description'),
      badge: form.get('badge'),
      promoCode: form.get('promoCode') || null,
      discountType: form.get('discountType'),
      discountValue: parseFloat(form.get('discountValue') as string) || 0,
      minOrder: parseFloat(form.get('minOrder') as string) || 0,
      image: form.get('image'),
      sortOrder: parseInt(form.get('sortOrder') as string) || 0,
      validUntil: (form.get('validUntil') as string) || null,
      isFeatured: true,
    }
    try {
      if (editingOffer) {
        await api.updateOffer(editingOffer.id, payload)
        toast.success('Offer updated live!')
      } else {
        await api.createOffer(payload)
        toast.success('Offer published live!')
      }
      setShowModal(false)
      setEditingOffer(null)
      loadOffers()
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save offer')
    }
  }

  const handleToggle = async (id: string) => {
    try {
      await api.toggleOffer(id)
      loadOffers()
    } catch {
      toast.error('Failed to toggle offer')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this offer?')) return
    try {
      await api.deleteOffer(id)
      toast.success('Offer deleted')
      loadOffers()
    } catch {
      toast.error('Failed to delete offer')
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Offers, Deals & Promo Codes</h1>
          <p className="text-sm text-zinc-400">
            Changes sync live to Homepage, /offers, Customer Cart, and Touchscreen POS
          </p>
        </div>
        <button
          onClick={() => { setEditingOffer(null); setShowModal(true) }}
          className="btn-primary text-sm py-2.5 px-4 flex items-center gap-1.5"
        >
          <Plus size={16} /> Create Offer
        </button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {offers.map(offer => (
          <div key={offer.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col justify-between">
            {offer.image && (
              <div className="relative h-36">
                <img src={offer.image} alt={offer.title} className="w-full h-full object-cover" />
                <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-orange-500 text-white text-xs font-black">
                  {offer.badge || (offer.discountType === 'FIXED' ? `£${offer.discountValue} OFF` : `${offer.discountValue}% OFF`)}
                </span>
                <button
                  onClick={() => handleToggle(offer.id)}
                  className="absolute top-2.5 right-2.5 p-1.5 rounded-xl bg-black/70 backdrop-blur"
                >
                  {offer.isActive ? <ToggleRight size={20} className="text-emerald-400" /> : <ToggleLeft size={20} className="text-zinc-400" />}
                </button>
              </div>
            )}
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <h3 className="font-bold text-white">{offer.title}</h3>
                <p className="text-xs text-zinc-400 mt-1">{offer.subtitle}</p>
                {offer.promoCode && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-amber-300">
                    <Tag size={12} /> {offer.promoCode}
                    {offer.minOrder > 0 && <span className="text-zinc-500 font-sans">· Min £{offer.minOrder.toFixed(2)}</span>}
                  </div>
                )}
              </div>
              <div className="flex gap-2 pt-2 border-t border-zinc-800">
                <button
                  onClick={() => { setEditingOffer(offer); setShowModal(true) }}
                  className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <Edit2 size={13} /> Edit
                </button>
                <button
                  onClick={() => handleDelete(offer.id)}
                  className="py-2 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto relative">
            <button onClick={() => setShowModal(false)} className="absolute right-4 top-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400">
              <X size={18} />
            </button>
            <h2 className="text-xl font-bold mb-4">{editingOffer ? 'Edit Offer' : 'Create New Offer'}</h2>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Title *</label>
                <input name="title" defaultValue={editingOffer?.title || ''} className="input-field" required placeholder="e.g. 20% Off Late-Night Feast" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Subtitle</label>
                  <input name="subtitle" defaultValue={editingOffer?.subtitle || ''} className="input-field" placeholder="Orders £20+" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Badge</label>
                  <input name="badge" defaultValue={editingOffer?.badge || ''} className="input-field" placeholder="20% OFF" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Promo Code</label>
                  <input name="promoCode" defaultValue={editingOffer?.promoCode || ''} className="input-field uppercase font-mono" placeholder="FLAME20" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Type</label>
                  <select name="discountType" defaultValue={editingOffer?.discountType || 'PERCENT'} className="input-field">
                    <option value="PERCENT">% Off</option>
                    <option value="FIXED">£ Off</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Value</label>
                  <input name="discountValue" type="number" step="0.5" defaultValue={editingOffer?.discountValue || 10} className="input-field" required />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Minimum Order (£)</label>
                  <input name="minOrder" type="number" step="0.5" defaultValue={editingOffer?.minOrder || 0} className="input-field" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Valid Until (optional)</label>
                  <input name="validUntil" type="date" defaultValue={editingOffer?.validUntil?.slice(0, 10) || ''} className="input-field" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Photo</label>
                <select name="image" defaultValue={editingOffer?.image || OFFER_IMAGES[0]} className="input-field">
                  {OFFER_IMAGES.map(img => (
                    <option key={img} value={img}>{img.replace('/images/', '')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Description</label>
                <textarea name="description" rows={2} defaultValue={editingOffer?.description || ''} className="input-field" />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn-primary flex-1">Save & Publish</button>
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary px-4">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
