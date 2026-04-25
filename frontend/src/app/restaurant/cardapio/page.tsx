'use client'

import { useState, useEffect, useRef } from 'react'
import { Plus, Pencil, Trash2, X, ImageIcon, ChevronDown, ChevronUp, Settings2, GripVertical } from 'lucide-react'
import { api } from '@/lib/api'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { formatCurrency } from '@/lib/utils'
import toast from 'react-hot-toast'

function formatPrepTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}h` : `${h}h ${m} min`
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

interface ProductOptionItem {
  id?: string
  name: string
  priceDelta: number
  priceDeltaRaw?: string
  position: number
}

interface ProductOption {
  id?: string
  name: string
  required: boolean
  position: number
  items: ProductOptionItem[]
}

interface MenuItem {
  id: string
  name: string
  description?: string
  price: number
  image?: string
  available: boolean
  preparationTime?: number
  categoryId: string
  options?: ProductOption[]
}

interface Category {
  id: string
  name: string
  items: MenuItem[]
}

const EMPTY_ITEM = {
  name: '', description: '', price: '', categoryId: '', image: '', preparationTime: '',
}

function emptyOption(): ProductOption {
  return { name: '', required: true, position: 0, items: [{ name: '', priceDelta: 0, position: 0 }] }
}

export default function CardapioPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  // Category modal
  const [catModal, setCatModal] = useState<{ open: boolean; id?: string; name: string }>({ open: false, name: '' })

  // Item modal
  const [itemModal, setItemModal] = useState<{ open: boolean; editing?: MenuItem; form: typeof EMPTY_ITEM }>({
    open: false, form: { ...EMPTY_ITEM },
  })
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Options modal
  const [optionsModal, setOptionsModal] = useState<{ open: boolean; item?: MenuItem; options: ProductOption[] }>({
    open: false, options: [],
  })
  const [savingOptions, setSavingOptions] = useState(false)

  async function loadMenu() {
    try {
      const { data } = await api.get('/menu/manage/full')
      setCategories(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadMenu() }, [])

  // ── Categories ──────────────────────────────────────────────────────────────

  async function saveCategory() {
    const name = catModal.name.trim()
    if (!name) return
    try {
      if (catModal.id) {
        await api.put(`/menu/manage/categories/${catModal.id}`, { name })
        toast.success('Categoria atualizada')
      } else {
        await api.post('/menu/manage/categories', { name })
        toast.success('Categoria criada')
      }
      setCatModal({ open: false, name: '' })
      loadMenu()
    } catch { toast.error('Erro ao salvar categoria') }
  }

  async function deleteCategory(id: string, name: string) {
    if (!confirm(`Excluir "${name}" e todos os seus itens?`)) return
    try {
      await api.delete(`/menu/manage/categories/${id}`)
      toast.success('Categoria excluída')
      loadMenu()
    } catch { toast.error('Erro ao excluir') }
  }

  // ── Items ────────────────────────────────────────────────────────────────────

  function openNewItem(categoryId: string) {
    setItemModal({ open: true, form: { ...EMPTY_ITEM, categoryId } })
  }

  function openEditItem(item: MenuItem) {
    setItemModal({
      open: true,
      editing: item,
      form: {
        name: item.name,
        description: item.description ?? '',
        price: String(item.price),
        categoryId: item.categoryId,
        image: item.image ?? '',
        preparationTime: item.preparationTime ? String(item.preparationTime) : '',
      },
    })
  }

  async function uploadImage(file: File) {
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('image', file)
      const { data } = await api.post('/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      setItemModal((m) => ({ ...m, form: { ...m.form, image: data.url } }))
      toast.success('Imagem enviada')
    } catch { toast.error('Erro no upload') }
    finally { setUploading(false) }
  }

  async function saveItem() {
    const f = itemModal.form
    if (!f.name.trim() || !f.price || !f.categoryId) {
      toast.error('Nome, preço e categoria são obrigatórios')
      return
    }
    const payload = {
      name: f.name.trim(),
      description: f.description || undefined,
      price: parseFloat(f.price),
      categoryId: f.categoryId,
      image: f.image || undefined,
      preparationTime: f.preparationTime ? parseInt(f.preparationTime) : undefined,
    }
    try {
      if (itemModal.editing) {
        await api.put(`/menu/manage/items/${itemModal.editing.id}`, payload)
        toast.success('Item atualizado')
      } else {
        await api.post('/menu/manage/items', payload)
        toast.success('Item criado')
      }
      setItemModal({ open: false, form: { ...EMPTY_ITEM } })
      loadMenu()
    } catch { toast.error('Erro ao salvar item') }
  }

  async function deleteItem(id: string, name: string) {
    if (!confirm(`Excluir "${name}"?`)) return
    try {
      await api.delete(`/menu/manage/items/${id}`)
      toast.success('Item excluído')
      loadMenu()
    } catch { toast.error('Erro ao excluir') }
  }

  async function toggleAvailable(item: MenuItem) {
    try {
      await api.patch(`/menu/items/${item.id}/availability`, { available: !item.available })
      loadMenu()
    } catch { toast.error('Erro ao atualizar disponibilidade') }
  }

  // ── Options ──────────────────────────────────────────────────────────────────

  function openOptions(item: MenuItem) {
    setOptionsModal({
      open: true,
      item,
      options: item.options && item.options.length > 0
        ? JSON.parse(JSON.stringify(item.options))
        : [],
    })
  }

  function addOption() {
    setOptionsModal((m) => ({
      ...m,
      options: [...m.options, { ...emptyOption(), position: m.options.length }],
    }))
  }

  function removeOption(oi: number) {
    setOptionsModal((m) => ({ ...m, options: m.options.filter((_, i) => i !== oi) }))
  }

  function updateOption(oi: number, patch: Partial<ProductOption>) {
    setOptionsModal((m) => ({
      ...m,
      options: m.options.map((o, i) => i === oi ? { ...o, ...patch } : o),
    }))
  }

  function addOptionItem(oi: number) {
    setOptionsModal((m) => ({
      ...m,
      options: m.options.map((o, i) =>
        i === oi
          ? { ...o, items: [...o.items, { name: '', priceDelta: 0, position: o.items.length }] }
          : o
      ),
    }))
  }

  function removeOptionItem(oi: number, ii: number) {
    setOptionsModal((m) => ({
      ...m,
      options: m.options.map((o, i) =>
        i === oi ? { ...o, items: o.items.filter((_, j) => j !== ii) } : o
      ),
    }))
  }

  function updateOptionItem(oi: number, ii: number, patch: Partial<ProductOptionItem>) {
    setOptionsModal((m) => ({
      ...m,
      options: m.options.map((o, i) =>
        i === oi
          ? { ...o, items: o.items.map((item, j) => j === ii ? { ...item, ...patch } : item) }
          : o
      ),
    }))
  }

  async function saveOptions() {
    if (!optionsModal.item) return
    for (const opt of optionsModal.options) {
      if (!opt.name.trim()) { toast.error('Todas as opções precisam de um nome'); return }
      for (const oi of opt.items) {
        if (!oi.name.trim()) { toast.error(`Todos os itens da opção "${opt.name}" precisam de um nome`); return }
      }
    }
    setSavingOptions(true)
    try {
      await api.put(`/menu/manage/items/${optionsModal.item.id}/options`, optionsModal.options)
      toast.success('Opções salvas')
      setOptionsModal({ open: false, options: [] })
      loadMenu()
    } catch { toast.error('Erro ao salvar opções') }
    finally { setSavingOptions(false) }
  }

  return (
    <RestaurantLayout>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-xl font-bold text-gray-900">Cardápio</h1>
              <p className="text-sm text-gray-400 mt-0.5">
                {categories.length} categoria{categories.length !== 1 ? 's' : ''} ·{' '}
                {categories.reduce((a, c) => a + c.items.length, 0)} itens
              </p>
            </div>
            <button
              onClick={() => setCatModal({ open: true, name: '' })}
              className="flex items-center gap-2 bg-gray-900 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
            >
              <Plus size={16} />
              Nova categoria
            </button>
          </div>

          {/* Categories */}
          {loading ? (
            <div className="text-center text-gray-400 py-20 text-sm">Carregando...</div>
          ) : categories.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-gray-400 text-sm">Nenhuma categoria criada ainda.</p>
              <button
                onClick={() => setCatModal({ open: true, name: '' })}
                className="mt-4 text-gray-900 font-semibold text-sm hover:underline"
              >
                Criar primeira categoria
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {categories.map((cat) => (
                <div key={cat.id} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  {/* Category header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-50">
                    <button
                      className="flex items-center gap-2 flex-1 text-left"
                      onClick={() => setCollapsed((c) => ({ ...c, [cat.id]: !c[cat.id] }))}
                    >
                      {collapsed[cat.id] ? <ChevronDown size={16} className="text-gray-400" /> : <ChevronUp size={16} className="text-gray-400" />}
                      <span className="font-semibold text-gray-900 text-sm">{cat.name}</span>
                      <span className="text-xs text-gray-400 ml-1">{cat.items.length} iten{cat.items.length !== 1 ? 's' : ''}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openNewItem(cat.id)}
                        className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                        title="Adicionar item"
                      >
                        <Plus size={15} />
                      </button>
                      <button
                        onClick={() => setCatModal({ open: true, id: cat.id, name: cat.name })}
                        className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                        title="Renomear"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => deleteCategory(cat.id, cat.name)}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Excluir"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Items */}
                  {!collapsed[cat.id] && (
                    <div>
                      {cat.items.length === 0 ? (
                        <div className="px-4 py-6 text-center">
                          <p className="text-xs text-gray-400">Nenhum item nesta categoria</p>
                          <button
                            onClick={() => openNewItem(cat.id)}
                            className="mt-2 text-xs text-gray-600 font-semibold hover:underline"
                          >
                            + Adicionar item
                          </button>
                        </div>
                      ) : (
                        cat.items.map((item, idx) => (
                          <div
                            key={item.id}
                            className={`flex items-center gap-3 px-4 py-3 ${idx < cat.items.length - 1 ? 'border-b border-gray-50' : ''}`}
                          >
                            {/* Image */}
                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
                              {item.image ? (
                                <img
                                  src={item.image.startsWith('/') ? `${API_URL}${item.image}` : item.image}
                                  alt={item.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <ImageIcon size={16} className="text-gray-300" />
                                </div>
                              )}
                            </div>

                            {/* Info */}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-900 truncate">{item.name}</p>
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-xs text-gray-400">
                                  {formatCurrency(item.price)}
                                  {item.preparationTime ? <span className="ml-2 text-gray-300">· {formatPrepTime(item.preparationTime)}</span> : null}
                                </p>
                                {item.options && item.options.length > 0 && (
                                  <span className="text-[10px] font-semibold bg-purple-50 text-purple-600 px-1.5 py-0.5 rounded-full">
                                    {item.options.length} opç{item.options.length === 1 ? 'ão' : 'ões'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Available toggle */}
                            <button
                              onClick={() => toggleAvailable(item)}
                              className={`text-xs font-semibold px-2.5 py-1 rounded-full transition-colors ${
                                item.available
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                              }`}
                            >
                              {item.available ? 'Disponível' : 'Indisponível'}
                            </button>

                            {/* Options button */}
                            <button
                              onClick={() => openOptions(item)}
                              className="p-1.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                              title="Variações"
                            >
                              <Settings2 size={14} />
                            </button>

                            {/* Actions */}
                            <button
                              onClick={() => openEditItem(item)}
                              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => deleteItem(item.id, item.name)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category modal */}
      {catModal.open && (
        <Modal title={catModal.id ? 'Renomear categoria' : 'Nova categoria'} onClose={() => setCatModal({ open: false, name: '' })}>
          <input
            autoFocus
            value={catModal.name}
            onChange={(e) => setCatModal((m) => ({ ...m, name: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && saveCategory()}
            placeholder="Ex: Entradas, Pratos Principais..."
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
          />
          <div className="flex gap-2 mt-4">
            <button onClick={() => setCatModal({ open: false, name: '' })} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">
              Cancelar
            </button>
            <button onClick={saveCategory} className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800">
              Salvar
            </button>
          </div>
        </Modal>
      )}

      {/* Item modal */}
      {itemModal.open && (
        <Modal title={itemModal.editing ? 'Editar item' : 'Novo item'} onClose={() => setItemModal({ open: false, form: { ...EMPTY_ITEM } })}>
          <div className="space-y-3">
            {/* Image upload */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Imagem</label>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0])} />
              <div
                onClick={() => fileRef.current?.click()}
                className="h-24 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-colors relative overflow-hidden"
              >
                {itemModal.form.image ? (
                  <img
                    src={itemModal.form.image.startsWith('/') ? `${API_URL}${itemModal.form.image}` : itemModal.form.image}
                    alt="preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <ImageIcon size={20} className="text-gray-300" />
                    <span className="text-xs text-gray-400 mt-1">{uploading ? 'Enviando...' : 'Clique para fazer upload'}</span>
                  </>
                )}
              </div>
              {itemModal.form.image && (
                <button onClick={() => setItemModal((m) => ({ ...m, form: { ...m.form, image: '' } }))} className="mt-1 text-xs text-red-500 hover:underline">
                  Remover imagem
                </button>
              )}
            </div>

            <Field label="Nome *" value={itemModal.form.name} onChange={(v) => setItemModal((m) => ({ ...m, form: { ...m.form, name: v } }))} placeholder="Ex: X-Burguer Especial" />
            <Field label="Descrição" value={itemModal.form.description} onChange={(v) => setItemModal((m) => ({ ...m, form: { ...m.form, description: v } }))} placeholder="Ingredientes, modo de preparo..." multiline />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Preço (R$) *" type="number" value={itemModal.form.price} onChange={(v) => setItemModal((m) => ({ ...m, form: { ...m.form, price: v } }))} placeholder="0,00" />
              <Field label="Tempo preparo (min)" type="number" value={itemModal.form.preparationTime} onChange={(v) => setItemModal((m) => ({ ...m, form: { ...m.form, preparationTime: v } }))} placeholder="15" />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Categoria *</label>
              <select
                value={itemModal.form.categoryId}
                onChange={(e) => setItemModal((m) => ({ ...m, form: { ...m.form, categoryId: e.target.value } }))}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 bg-white"
              >
                <option value="">Selecionar categoria</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="flex gap-2 mt-5">
            <button onClick={() => setItemModal({ open: false, form: { ...EMPTY_ITEM } })} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">
              Cancelar
            </button>
            <button onClick={saveItem} disabled={uploading} className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 disabled:opacity-50">
              Salvar
            </button>
          </div>
        </Modal>
      )}

      {/* Options modal */}
      {optionsModal.open && optionsModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setOptionsModal({ open: false, options: [] })}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
          <div
            className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
              <div>
                <h2 className="font-bold text-gray-900">Variações</h2>
                <p className="text-xs text-gray-400 mt-0.5">{optionsModal.item.name}</p>
              </div>
              <button onClick={() => setOptionsModal({ open: false, options: [] })} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {optionsModal.options.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">Nenhuma opção ainda. Adicione abaixo.</p>
              )}
              {optionsModal.options.map((option, oi) => (
                <div key={oi} className="border border-gray-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <GripVertical size={14} className="text-gray-300 flex-shrink-0" />
                    <input
                      value={option.name}
                      onChange={(e) => updateOption(oi, { name: e.target.value })}
                      placeholder="Nome da opção (ex: Tamanho)"
                      className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                    />
                    <button onClick={() => removeOption(oi)} className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg">
                      <Trash2 size={13} />
                    </button>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none w-fit">
                    <div
                      onClick={() => updateOption(oi, { required: !option.required })}
                      className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${option.required ? 'bg-gray-900' : 'bg-gray-200'}`}
                    >
                      <div className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${option.required ? 'translate-x-4' : 'translate-x-0'}`} />
                    </div>
                    <span className="text-xs text-gray-700 font-medium">Obrigatório</span>
                  </label>

                  <div className="space-y-2">
                    {option.items.map((oi_item, ii) => (
                      <div key={ii} className="flex items-center gap-2">
                        <input
                          value={oi_item.name}
                          onChange={(e) => updateOptionItem(oi, ii, { name: e.target.value })}
                          placeholder="Ex: Grande"
                          className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                        />
                        <div className="relative flex-shrink-0 w-32">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">+R$</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={oi_item.priceDeltaRaw ?? (oi_item.priceDelta === 0 ? '' : String(oi_item.priceDelta).replace('.', ','))}
                            onChange={(e) => {
                              const raw = e.target.value.replace(/[^0-9,]/g, '').replace(/,(?=.*,)/g, '')
                              const parsed = parseFloat(raw.replace(',', '.')) || 0
                              updateOptionItem(oi, ii, { priceDelta: parsed, priceDeltaRaw: raw })
                            }}
                            onBlur={(e) => {
                              const parsed = parseFloat(e.target.value.replace(',', '.')) || 0
                              updateOptionItem(oi, ii, { priceDelta: parsed, priceDeltaRaw: undefined })
                            }}
                            placeholder="0,00"
                            className="w-full border border-gray-200 rounded-xl pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                          />
                        </div>
                        <button
                          onClick={() => removeOptionItem(oi, ii)}
                          disabled={option.items.length <= 1}
                          className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-30 disabled:hover:text-gray-300 disabled:hover:bg-transparent"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={() => addOptionItem(oi)}
                      className="text-xs text-gray-500 hover:text-gray-900 font-semibold flex items-center gap-1 mt-1"
                    >
                      <Plus size={12} /> Adicionar item
                    </button>
                  </div>
                </div>
              ))}

              <button
                onClick={addOption}
                className="w-full py-3 border-2 border-dashed border-gray-200 rounded-2xl text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700 font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Plus size={15} /> Nova opção
              </button>
            </div>

            <div className="px-5 py-4 border-t border-gray-100 flex gap-2 flex-shrink-0">
              <button onClick={() => setOptionsModal({ open: false, options: [] })} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button onClick={saveOptions} disabled={savingOptions} className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 disabled:opacity-50">
                {savingOptions ? 'Salvando...' : 'Salvar variações'}
              </button>
            </div>
          </div>
        </div>
      )}
    </RestaurantLayout>
  )
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Field({
  label, value, onChange, placeholder, type = 'text', multiline,
}: {
  label: string; value: string; onChange: (v: string) => void
  placeholder?: string; type?: string; multiline?: boolean
}) {
  const cls = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 resize-none'
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1.5">{label}</label>
      {multiline ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={2} className={cls} />
      ) : (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cls}
          step={type === 'number' ? '0.01' : undefined} min={type === 'number' ? '0' : undefined} />
      )}
    </div>
  )
}
