import { useState, useEffect } from 'react'
import { api } from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import { MenuCategory, MenuItem, MenuModifier } from '../../types'
import { Plus, Edit2, Trash2, ToggleLeft, ToggleRight, X, Image, Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from '../../i18n/useTranslation'

interface DraftOption {
  name: string
  price: number
}

export default function MenuManagementPage() {
  const { business } = useAuthStore()
  const { t } = useTranslation()
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [showCategoryModal, setShowCategoryModal] = useState(false)
  const [showItemModal, setShowItemModal] = useState(false)
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null)
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null)
  const [selectedCategory, setSelectedCategory] = useState('')
  const [itemImageFile, setItemImageFile] = useState<File | null>(null)
  const [itemImagePreview, setItemImagePreview] = useState<string | null>(null)

  // Addons & Stuffings Modal state
  const [addonItem, setAddonItem] = useState<MenuItem | null>(null)
  const [groupName, setGroupName] = useState('')
  const [groupType, setGroupType] = useState<'SINGLE' | 'MULTIPLE'>('MULTIPLE')
  const [groupRequired, setGroupRequired] = useState(false)
  const [draftOptions, setDraftOptions] = useState<DraftOption[]>([{ name: '', price: 0 }])
  const [editingModifierId, setEditingModifierId] = useState<string | null>(null)

  const businessId = business?.id || localStorage.getItem('businessId') || ''

  const loadMenu = () => {
    if (!businessId) return
    api.getCategories(businessId)
      .then((cats: MenuCategory[]) => {
        setCategories(cats)
        if (addonItem) {
          const refreshed = cats.flatMap(c => c.items).find(i => i.id === addonItem.id)
          if (refreshed) setAddonItem(refreshed)
        }
      })
      .catch(() => toast.error('Failed to load menu'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadMenu() }, [businessId])

  const handleSaveCategory = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = (form.get('name') as string) || ''
    const data = {
      name,
      nameAr: name,
      description: (form.get('description') as string) || '',
      sortOrder: parseInt(form.get('sortOrder') as string) || 0,
    }
    try {
      if (editingCategory) {
        await api.updateCategory(editingCategory.id, data)
        toast.success('Category updated')
      } else {
        await api.createCategory(data)
        toast.success('Category added')
      }
      setShowCategoryModal(false)
      setEditingCategory(null)
      loadMenu()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  const handleDeleteCategory = async (id: string) => {
    if (!confirm('Delete this category and all its items?')) return
    try {
      await api.deleteCategory(id)
      toast.success('Category deleted')
      loadMenu()
    } catch { toast.error('Delete failed') }
  }

  const handleDeleteItem = async (id: string) => {
    if (!confirm('Delete this menu item?')) return
    try {
      await api.deleteItem(id)
      toast.success('Item deleted')
      loadMenu()
    } catch { toast.error('Delete failed') }
  }

  const handleSaveItem = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = (form.get('name') as string) || ''
    const price = parseFloat(form.get('price') as string) || 0
    const imageFile = itemImageFile

    let categoryId = (form.get('categoryId') as string) || ''
    if (!categoryId) {
      if (categories.length === 0) {
        const def = await api.createCategory({ name: 'General', nameAr: 'General', sortOrder: 0 })
        categoryId = def.id
      } else {
        categoryId = categories[0].id
      }
    }

    try {
      const data = {
        name,
        nameAr: name,
        price,
        discountPrice: parseFloat(form.get('discountPrice') as string) || null,
        prepTime: parseInt(form.get('prepTime') as string) || 10,
        description: (form.get('description') as string) || '',
        categoryId,
        sortOrder: parseInt(form.get('sortOrder') as string) || 0,
      }
      if (editingItem) {
        await api.updateMenuItem(editingItem.id, data)
        if (imageFile) await api.uploadItemImage(editingItem.id, imageFile)
        toast.success('Menu item updated')
      } else {
        const created = await api.createMenuItem(data)
        if (imageFile) await api.uploadItemImage(created.id, imageFile)
        toast.success('Menu item created')
      }
      loadMenu()
    } catch (err: any) {
      toast.error(err.message || 'Save failed')
    }

    setShowItemModal(false)
    setEditingItem(null)
    setItemImageFile(null)
    setItemImagePreview(null)
  }

  const handleToggleItem = async (id: string) => {
    try {
      await api.toggleMenuItem(id)
      loadMenu()
    } catch { toast.error('Toggle failed') }
  }

  const resetAddonForm = () => {
    setEditingModifierId(null)
    setGroupName('')
    setGroupType('MULTIPLE')
    setGroupRequired(false)
    setDraftOptions([{ name: '', price: 0 }])
  }

  const startEditModifier = (mod: MenuModifier) => {
    setEditingModifierId(mod.id)
    setGroupName(mod.name)
    setGroupType(mod.type)
    setGroupRequired(mod.required)
    setDraftOptions(
      mod.options.length
        ? mod.options.map(o => ({ name: o.name, price: o.price }))
        : [{ name: '', price: 0 }]
    )
  }

  const handleSaveAddonGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addonItem) return
    const validOptions = draftOptions.filter(o => o.name.trim())
    if (!groupName.trim() || validOptions.length === 0) {
      toast.error('Enter a group name and at least 1 option')
      return
    }
    try {
      const payload = {
        name: groupName.trim(),
        nameAr: groupName.trim(),
        type: groupType,
        required: groupRequired,
        min: groupRequired ? 1 : 0,
        max: groupType === 'SINGLE' ? 1 : validOptions.length,
        options: validOptions.map((o, idx) => ({
          name: o.name.trim(),
          price: Number(o.price) || 0,
          sortOrder: idx + 1,
        })),
      }
      if (editingModifierId) {
        await api.updateModifier(editingModifierId, payload)
        toast.success('Addons & stuffings updated!')
      } else {
        await api.createModifier(addonItem.id, payload)
        toast.success('Addons & stuffings added!')
      }
      resetAddonForm()
      loadMenu()
    } catch {
      toast.error('Failed to save addon group')
    }
  }

  const handleDeleteModifier = async (modId: string) => {
    if (!confirm('Remove this addon/stuffing group?')) return
    try {
      await api.deleteModifier(modId)
      toast.success('Addon group deleted')
      loadMenu()
    } catch {
      toast.error('Failed to delete addon group')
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
          <h1 className="text-2xl font-bold">{t('menu.title')}</h1>
          <p className="text-zinc-400 text-sm">Manage categories, dishes, stuffings, addons & extra pricing</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setEditingCategory(null); setShowCategoryModal(true) }} className="btn-secondary text-sm py-2">
            <Plus size={16} className="inline mr-1" /> {t('menu.add_category')}
          </button>
          <button onClick={() => { setEditingItem(null); setSelectedCategory(categories[0]?.id || ''); setShowItemModal(true) }} className="btn-primary text-sm py-2">
            <Plus size={16} className="inline mr-1" /> {t('menu.add_item')}
          </button>
        </div>
      </div>

      {categories.map(cat => (
        <div key={cat.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg text-white">{cat.name}</h3>
              {cat.description && <p className="text-xs text-zinc-400">{cat.description}</p>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setEditingCategory(cat); setShowCategoryModal(true) }} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-300">
                <Edit2 size={16} />
              </button>
              <button onClick={() => handleDeleteCategory(cat.id)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg">
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {cat.items.map(item => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-zinc-950 border border-zinc-800 rounded-xl">
                <div className="flex items-center gap-3 min-w-0">
                  {item.image && (
                    <img src={item.image} alt={item.name} className="w-12 h-12 rounded-xl object-cover shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{item.name}</span>
                      {!item.isAvailable && (
                        <span className="text-[11px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full">Sold Out</span>
                      )}
                      {item.modifiers && item.modifiers.length > 0 && (
                        <span className="text-[11px] bg-orange-500/15 text-orange-300 border border-orange-500/30 px-2 py-0.5 rounded-full">
                          {item.modifiers.length} addon group{item.modifiers.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      <span className="text-amber-400 font-bold">£{item.price.toFixed(2)}</span>
                      {item.discountPrice ? <span className="text-emerald-400 ml-2">Promo £{item.discountPrice.toFixed(2)}</span> : null}
                      {' · '}Prep: {item.prepTime} min
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => { setAddonItem(item); resetAddonForm() }}
                    className="px-3 py-1.5 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-300 text-xs font-semibold flex items-center gap-1"
                  >
                    <Sparkles size={13} /> Addons / Stuffings
                  </button>
                  <button onClick={() => handleToggleItem(item.id)} className="p-1.5 hover:bg-zinc-800 rounded-lg" title="Toggle availability">
                    {item.isAvailable ? <ToggleRight size={20} className="text-emerald-400" /> : <ToggleLeft size={20} className="text-zinc-500" />}
                  </button>
                  <button onClick={() => { setEditingItem(item); setShowItemModal(true) }} className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-300">
                    <Edit2 size={16} />
                  </button>
                  <button onClick={() => handleDeleteItem(item.id)} className="p-1.5 hover:bg-red-500/20 rounded-lg text-red-400">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Category Modal */}
      {showCategoryModal && (
        <Modal onClose={() => { setShowCategoryModal(false); setEditingCategory(null) }}>
          <h2 className="text-xl font-bold mb-4 text-white">{editingCategory ? 'Edit Category' : t('menu.add_category')}</h2>
          <form onSubmit={handleSaveCategory} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">Category Name</label>
              <input name="name" defaultValue={editingCategory?.name || ''} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">Description</label>
              <input name="description" defaultValue={editingCategory?.description || ''} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">Sort Order</label>
              <input name="sortOrder" type="number" defaultValue={editingCategory?.sortOrder || 0} className="input-field" />
            </div>
            <div className="flex gap-3">
              <button type="submit" className="btn-primary flex-1">{editingCategory ? t('save') : t('add')}</button>
              <button type="button" onClick={() => { setShowCategoryModal(false); setEditingCategory(null) }} className="btn-secondary flex-1">{t('cancel')}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Item Modal */}
      {showItemModal && (
        <Modal onClose={() => { setShowItemModal(false); setEditingItem(null) }}>
          <h2 className="text-xl font-bold mb-4 text-white">{editingItem ? `Edit ${editingItem.name}` : t('menu.add_item')}</h2>
          <form onSubmit={handleSaveItem} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">Dish Name *</label>
              <input name="name" defaultValue={editingItem?.name || ''} className="input-field" required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-300">Price (£) *</label>
                <input name="price" type="number" step="0.01" defaultValue={editingItem?.price || 0} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-300">Promo Price (£)</label>
                <input name="discountPrice" type="number" step="0.01" defaultValue={editingItem?.discountPrice || ''} className="input-field" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-300">Category</label>
                <select name="categoryId" defaultValue={editingItem?.categoryId || selectedCategory} className="input-field">
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-300">Prep Time (mins)</label>
                <input name="prepTime" type="number" defaultValue={editingItem?.prepTime || 10} className="input-field" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">Description</label>
              <textarea name="description" defaultValue={editingItem?.description || ''} className="input-field" rows={2} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-300">Dish Photo</label>
              <div className="flex items-center gap-3">
                <label className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-zinc-800 rounded-xl hover:bg-zinc-700 text-sm text-white">
                  <Image size={16} /> Choose Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0]
                      if (file) {
                        setItemImageFile(file)
                        setItemImagePreview(URL.createObjectURL(file))
                      }
                    }}
                  />
                </label>
                {(itemImagePreview || editingItem?.image) && (
                  <div className="relative">
                    <img src={itemImagePreview || editingItem?.image || ''} alt="" className="w-16 h-16 rounded-xl object-cover" />
                    <button
                      type="button"
                      onClick={() => { setItemImageFile(null); setItemImagePreview(null) }}
                      className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-xs"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-3">
              <button type="submit" className="btn-primary flex-1">{editingItem ? t('save') : t('add')}</button>
              <button type="button" onClick={() => { setShowItemModal(false); setEditingItem(null); setItemImageFile(null); setItemImagePreview(null) }} className="btn-secondary flex-1">{t('cancel')}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Addons, Stuffings & Extra Pricing Modal */}
      {addonItem && (
        <Modal onClose={() => setAddonItem(null)} wide>
          <div className="space-y-5 text-white">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-orange-400">Item Customizations</span>
              <h2 className="text-xl font-black mt-0.5">{addonItem.name} — Addons & Stuffings</h2>
            </div>

            {/* Existing modifier groups */}
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {addonItem.modifiers?.length ? addonItem.modifiers.map(mod => (
                <div key={mod.id} className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="font-bold text-sm text-white">{mod.name}</span>
                      <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                        {mod.type} {mod.required ? '· REQUIRED' : '· OPTIONAL'}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={() => startEditModifier(mod)} className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold">Edit</button>
                      <button onClick={() => handleDeleteModifier(mod.id)} className="px-2 py-1 rounded-lg bg-red-500/20 text-red-400 text-xs"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {mod.options.map(o => (
                      <span key={o.id} className="text-xs px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300">
                        {o.name} {o.price > 0 ? <strong className="text-amber-400">+£{o.price.toFixed(2)}</strong> : '(Free)'}
                      </span>
                    ))}
                  </div>
                </div>
              )) : (
                <p className="text-xs text-zinc-500">No addons or stuffings yet. Add one below.</p>
              )}
            </div>

            {/* Create / Update Form */}
            <form onSubmit={handleSaveAddonGroup} className="border-t border-zinc-800 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-orange-300">
                  {editingModifierId ? 'Edit Addon / Stuffing Group' : '+ New Addon / Stuffing Group'}
                </h3>
                {editingModifierId && (
                  <button type="button" onClick={resetAddonForm} className="text-xs text-zinc-400 hover:text-white">
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={groupName}
                  onChange={e => setGroupName(e.target.value)}
                  placeholder="e.g. Stuffed Crust / Extra Addons"
                  className="input-field sm:col-span-2"
                  required
                />
                <select value={groupType} onChange={e => setGroupType(e.target.value as any)} className="input-field">
                  <option value="MULTIPLE">Multi-Select</option>
                  <option value="SINGLE">Single Choice</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={groupRequired} onChange={e => setGroupRequired(e.target.checked)} />
                Required selection before adding to cart
              </label>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-zinc-400">Options & Extra Price (£)</p>
                {draftOptions.map((opt, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <input
                      value={opt.name}
                      onChange={e => setDraftOptions(prev => prev.map((o, i) => i === idx ? { ...o, name: e.target.value } : o))}
                      placeholder="e.g. Doner Stuffed Crust"
                      className="input-field flex-1"
                    />
                    <input
                      type="number"
                      step="0.10"
                      min="0"
                      value={opt.price}
                      onChange={e => setDraftOptions(prev => prev.map((o, i) => i === idx ? { ...o, price: parseFloat(e.target.value) || 0 } : o))}
                      placeholder="Extra £"
                      className="input-field w-28"
                    />
                    {draftOptions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDraftOptions(prev => prev.filter((_, i) => i !== idx))}
                        className="p-2 rounded-lg bg-red-500/15 text-red-400"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setDraftOptions(prev => [...prev, { name: '', price: 0 }])}
                  className="text-xs font-bold text-orange-400 hover:underline"
                >
                  + Add Option Row
                </button>
              </div>

              <button type="submit" className="btn-primary w-full py-2.5 text-sm">
                {editingModifierId ? 'Save Updated Group' : 'Save Addon / Stuffing Group'}
              </button>
            </form>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Modal({ children, onClose, wide }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
      <div className={`bg-zinc-900 border border-zinc-800 rounded-2xl p-6 ${wide ? 'max-w-2xl' : 'max-w-lg'} w-full max-h-[90vh] overflow-y-auto relative`}>
        <button onClick={onClose} className="absolute right-4 top-4 p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white">
          <X size={20} />
        </button>
        {children}
      </div>
    </div>
  )
}
