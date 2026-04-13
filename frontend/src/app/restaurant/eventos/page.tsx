'use client'

import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, X, CalendarDays, Tag, Megaphone } from 'lucide-react'
import { api } from '@/lib/api'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

// ─── Types ────────────────────────────────────────────────────────────────────

type EventType = 'EVENT' | 'PROMOTION'
type DiscountType = 'PERCENTAGE' | 'FIXED' | 'COMBO'

interface Event {
  id: string
  title: string
  description?: string
  type: EventType
  discountType?: DiscountType
  discountValue?: number
  startDate: string
  endDate: string
  active: boolean
}

const EMPTY_FORM = {
  title: '',
  description: '',
  type: 'EVENT' as EventType,
  discountType: '' as DiscountType | '',
  discountValue: '',
  startDate: '',
  endDate: '',
  active: true,
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toLocalDatetimeValue(iso: string) {
  if (!iso) return ''
  return new Date(iso).toISOString().slice(0, 16)
}

function toIso(local: string) {
  if (!local) return ''
  return new Date(local).toISOString()
}

function formatDateRange(start: string, end: string) {
  const fmt = (d: string) =>
    new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  return `${fmt(start)} → ${fmt(end)}`
}

function isActive(event: Event) {
  const now = Date.now()
  return event.active && new Date(event.startDate).getTime() <= now && new Date(event.endDate).getTime() >= now
}

function discountLabel(e: Event) {
  if (!e.discountType) return null
  if (e.discountType === 'PERCENTAGE') return `${e.discountValue}% off`
  if (e.discountType === 'FIXED') return `R$ ${e.discountValue?.toFixed(2)} off`
  if (e.discountType === 'COMBO') return `Combo`
  return null
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function EventosPage() {
  const [events, setEvents] = useState<Event[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'ALL' | EventType>('ALL')
  const [modal, setModal] = useState<{ open: boolean; editing?: Event; form: typeof EMPTY_FORM }>({
    open: false,
    form: { ...EMPTY_FORM },
  })

  async function loadEvents() {
    try {
      const { data } = await api.get('/events')
      setEvents(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadEvents() }, [])

  function openNew() {
    setModal({ open: true, form: { ...EMPTY_FORM } })
  }

  function openEdit(e: Event) {
    setModal({
      open: true,
      editing: e,
      form: {
        title: e.title,
        description: e.description ?? '',
        type: e.type,
        discountType: e.discountType ?? '',
        discountValue: e.discountValue != null ? String(e.discountValue) : '',
        startDate: toLocalDatetimeValue(e.startDate),
        endDate: toLocalDatetimeValue(e.endDate),
        active: e.active,
      },
    })
  }

  function closeModal() {
    setModal({ open: false, form: { ...EMPTY_FORM } })
  }

  function setField<K extends keyof typeof EMPTY_FORM>(key: K, value: (typeof EMPTY_FORM)[K]) {
    setModal((m) => ({ ...m, form: { ...m.form, [key]: value } }))
  }

  async function save() {
    const f = modal.form
    if (!f.title.trim() || !f.startDate || !f.endDate) {
      toast.error('Título e datas são obrigatórios')
      return
    }
    if (f.type === 'PROMOTION' && !f.discountType) {
      toast.error('Selecione o tipo de desconto')
      return
    }

    const payload = {
      title: f.title.trim(),
      description: f.description || undefined,
      type: f.type,
      discountType: f.type === 'PROMOTION' && f.discountType ? f.discountType : undefined,
      discountValue: f.discountValue ? Number(f.discountValue) : undefined,
      startDate: toIso(f.startDate),
      endDate: toIso(f.endDate),
      active: f.active,
    }

    try {
      if (modal.editing) {
        await api.patch(`/events/${modal.editing.id}`, payload)
        toast.success('Evento atualizado')
      } else {
        await api.post('/events', payload)
        toast.success('Evento criado')
      }
      closeModal()
      loadEvents()
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao salvar')
    }
  }

  async function remove(id: string, title: string) {
    if (!confirm(`Excluir "${title}"?`)) return
    try {
      await api.delete(`/events/${id}`)
      toast.success('Excluído')
      loadEvents()
    } catch {
      toast.error('Erro ao excluir')
    }
  }

  async function toggleActive(e: Event) {
    try {
      await api.patch(`/events/${e.id}`, { active: !e.active })
      loadEvents()
    } catch {
      toast.error('Erro ao atualizar')
    }
  }

  const filtered = filter === 'ALL' ? events : events.filter((e) => e.type === filter)
  const counts = {
    ALL: events.length,
    EVENT: events.filter((e) => e.type === 'EVENT').length,
    PROMOTION: events.filter((e) => e.type === 'PROMOTION').length,
  }

  return (
    <RestaurantLayout>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-6">

          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-xl font-bold text-gray-900">Eventos e Promoções</h1>
              <p className="text-sm text-gray-400 mt-0.5">{events.length} cadastrados</p>
            </div>
            <button
              onClick={openNew}
              className="flex items-center gap-2 bg-gray-900 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
            >
              <Plus size={16} />
              Novo
            </button>
          </div>

          {/* Filter tabs */}
          <div className="flex gap-1 bg-gray-100 p-1 rounded-xl mb-5 w-fit">
            {(['ALL', 'EVENT', 'PROMOTION'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn(
                  'px-4 py-1.5 rounded-lg text-sm font-semibold transition-all',
                  filter === f ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                )}
              >
                {f === 'ALL' ? 'Todos' : f === 'EVENT' ? 'Eventos' : 'Promoções'}
                <span className="ml-1.5 text-xs text-gray-400">{counts[f]}</span>
              </button>
            ))}
          </div>

          {/* List */}
          {loading ? (
            <div className="text-center text-gray-400 py-20 text-sm">Carregando...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-gray-400 text-sm">Nenhum registro encontrado.</p>
              <button onClick={openNew} className="mt-4 text-gray-900 font-semibold text-sm hover:underline">
                Criar primeiro
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((event) => {
                const live = isActive(event)
                const discount = discountLabel(event)
                return (
                  <div key={event.id} className="bg-white border border-gray-100 rounded-2xl p-4 flex gap-4">
                    {/* Icon */}
                    <div className={cn(
                      'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
                      event.type === 'EVENT' ? 'bg-violet-50' : 'bg-emerald-50'
                    )}>
                      {event.type === 'EVENT'
                        ? <Megaphone size={18} className="text-violet-500" />
                        : <Tag size={18} className="text-emerald-500" />
                      }
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-gray-900 text-sm truncate">{event.title}</p>
                            {live && (
                              <span className="flex-shrink-0 text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                                AO VIVO
                              </span>
                            )}
                            {discount && (
                              <span className="flex-shrink-0 text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                                {discount}
                              </span>
                            )}
                          </div>
                          {event.description && (
                            <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{event.description}</p>
                          )}
                          <div className="flex items-center gap-1 mt-1.5">
                            <CalendarDays size={11} className="text-gray-300 flex-shrink-0" />
                            <span className="text-[11px] text-gray-400">{formatDateRange(event.startDate, event.endDate)}</span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            onClick={() => toggleActive(event)}
                            className={cn(
                              'text-xs font-semibold px-2.5 py-1 rounded-full transition-colors',
                              event.active
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                            )}
                          >
                            {event.active ? 'Ativo' : 'Inativo'}
                          </button>
                          <button
                            onClick={() => openEdit(event)}
                            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-50 rounded-lg"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => remove(event.id, event.title)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      {modal.open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" onClick={closeModal}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
          <div
            className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-gray-900">{modal.editing ? 'Editar' : 'Novo evento / promoção'}</h2>
              <button onClick={closeModal} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              {/* Type toggle */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Tipo</label>
                <div className="flex gap-2">
                  {(['EVENT', 'PROMOTION'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => { setField('type', t); if (t === 'EVENT') setField('discountType', '') }}
                      className={cn(
                        'flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                        modal.form.type === t
                          ? t === 'EVENT' ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-emerald-400 bg-emerald-50 text-emerald-700'
                          : 'border-gray-100 text-gray-500 hover:border-gray-200'
                      )}
                    >
                      {t === 'EVENT' ? '🎤 Evento' : '🏷️ Promoção'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title */}
              <FormField label="Título *">
                <input
                  value={modal.form.title}
                  onChange={(e) => setField('title', e.target.value)}
                  placeholder={modal.form.type === 'EVENT' ? 'Ex: Música ao Vivo — Sexta' : 'Ex: Happy Hour 50% off'}
                  className={inputCls}
                />
              </FormField>

              {/* Description */}
              <FormField label="Descrição">
                <textarea
                  value={modal.form.description}
                  onChange={(e) => setField('description', e.target.value)}
                  placeholder="Detalhes, condições..."
                  rows={2}
                  className={inputCls + ' resize-none'}
                />
              </FormField>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Início *">
                  <input
                    type="datetime-local"
                    value={modal.form.startDate}
                    onChange={(e) => setField('startDate', e.target.value)}
                    className={inputCls}
                  />
                </FormField>
                <FormField label="Fim *">
                  <input
                    type="datetime-local"
                    value={modal.form.endDate}
                    onChange={(e) => setField('endDate', e.target.value)}
                    className={inputCls}
                  />
                </FormField>
              </div>

              {/* Promotion fields */}
              {modal.form.type === 'PROMOTION' && (
                <div className="space-y-3 border border-emerald-100 rounded-xl p-3 bg-emerald-50/30">
                  <FormField label="Tipo de desconto *">
                    <select
                      value={modal.form.discountType}
                      onChange={(e) => setField('discountType', e.target.value as DiscountType)}
                      className={inputCls + ' bg-white'}
                    >
                      <option value="">Selecionar...</option>
                      <option value="PERCENTAGE">Percentual (ex: 20% off)</option>
                      <option value="FIXED">Valor fixo (ex: R$5 off)</option>
                      <option value="COMBO">Combo (ex: leve 6 pague 5)</option>
                    </select>
                  </FormField>

                  {(modal.form.discountType === 'PERCENTAGE' || modal.form.discountType === 'FIXED') && (
                    <FormField label={modal.form.discountType === 'PERCENTAGE' ? 'Percentual (%)' : 'Valor (R$)'}>
                      <input
                        type="number"
                        min="0"
                        step={modal.form.discountType === 'PERCENTAGE' ? '1' : '0.01'}
                        value={modal.form.discountValue}
                        onChange={(e) => setField('discountValue', e.target.value)}
                        placeholder={modal.form.discountType === 'PERCENTAGE' ? '20' : '5.00'}
                        className={inputCls}
                      />
                    </FormField>
                  )}
                </div>
              )}

              {/* Active toggle */}
              <div className="flex items-center justify-between py-1">
                <label className="text-sm font-medium text-gray-700">Ativo</label>
                <button
                  onClick={() => setField('active', !modal.form.active)}
                  className={cn(
                    'w-11 h-6 rounded-full transition-colors relative',
                    modal.form.active ? 'bg-gray-900' : 'bg-gray-200'
                  )}
                >
                  <span className={cn(
                    'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform',
                    modal.form.active ? 'translate-x-5.5' : 'translate-x-0.5'
                  )} />
                </button>
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button onClick={closeModal} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button onClick={save} className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800">
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </RestaurantLayout>
  )
}

// ─── Small components ─────────────────────────────────────────────────────────

const inputCls = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900'

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1.5">{label}</label>
      {children}
    </div>
  )
}
