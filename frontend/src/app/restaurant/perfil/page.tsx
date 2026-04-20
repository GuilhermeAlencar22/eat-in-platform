'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Save, Store, PawPrint, Wind, Accessibility, Car, Upload, ImageIcon, X, Coins } from 'lucide-react'
import { api, imgUrl } from '@/lib/api'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { cn } from '@/lib/utils'

interface RestaurantProfile {
  id: string
  name: string
  slug: string
  description: string | null
  logo: string | null
  coverImage: string | null
  address: string | null
  phone: string | null
  openingHours: string | null
  cuisineType: string[]
  isOpen: boolean
  petFriendly: boolean
  smokingArea: boolean
  accessible: boolean
  parkingType: string | null
  parkingEase: string | null
  cashbackEnabled: boolean
  cashbackRate: number
  cashbackExpiryDays: number | null
}

function Toggle({ label, icon: Icon, checked, onChange, color = 'emerald' }: {
  label: string
  icon: React.ElementType
  checked: boolean
  onChange: (v: boolean) => void
  color?: string
}) {
  const colors: Record<string, string> = {
    emerald: 'bg-emerald-500',
    blue: 'bg-blue-500',
    indigo: 'bg-indigo-500',
  }
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={cn(
        'flex items-center gap-3 px-4 py-3 rounded-2xl border transition-all text-left w-full',
        checked ? 'bg-white border-gray-200 shadow-sm' : 'bg-gray-50 border-gray-100'
      )}
    >
      <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0', checked ? colors[color] : 'bg-gray-200')}>
        <Icon size={15} className="text-white" />
      </div>
      <span className={cn('text-sm font-semibold flex-1', checked ? 'text-gray-800' : 'text-gray-400')}>{label}</span>
      <div className={cn('w-10 h-5 rounded-full transition-colors relative flex-shrink-0', checked ? colors[color] : 'bg-gray-200')}>
        <span className={cn('absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform', checked ? 'translate-x-5' : 'translate-x-0.5')} />
      </div>
    </button>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-gray-500 uppercase tracking-wide">{label}</label>
      {children}
    </div>
  )
}

function ImageUploader({
  label,
  value,
  onChange,
  aspect,
}: {
  label: string
  value: string | null
  onChange: (url: string | null) => void
  aspect: 'square' | 'banner'
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fullUrl = imgUrl(value)

  async function handleFile(file: File) {
    setUploading(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('image', file)
      const { data } = await api.post('/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      onChange(data.url)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'Falha no upload'
      setError(msg)
    } finally {
      setUploading(false)
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-gray-500 uppercase tracking-wide">{label}</label>
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className={cn(
          'relative border-2 border-dashed rounded-2xl overflow-hidden bg-gray-50 transition-colors hover:border-gray-400 cursor-pointer',
          aspect === 'banner' ? 'h-36' : 'h-24 w-24'
        )}
        onClick={() => inputRef.current?.click()}
      >
        {fullUrl ? (
          <>
            <Image src={fullUrl} alt={label} fill className={cn('object-cover', aspect === 'square' ? 'rounded-2xl' : '')} sizes={aspect === 'banner' ? '100vw' : '96px'} />
            {aspect === 'banner' && (
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
            )}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onChange(null) }}
              className="absolute top-2 right-2 w-6 h-6 bg-black/50 rounded-full flex items-center justify-center text-white hover:bg-black/70 transition-colors"
            >
              <X size={12} />
            </button>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-gray-400">
            <ImageIcon size={aspect === 'banner' ? 24 : 18} />
            <span className="text-xs font-medium">{uploading ? 'Enviando...' : 'Clique ou arraste'}</span>
          </div>
        )}
        {uploading && (
          <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
            <Upload size={18} className="text-gray-500 animate-bounce" />
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f) }}
      />
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  )
}

const inputClass = 'w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900'

const CUISINE_OPTIONS = [
  'Italiana', 'Brasileira', 'Bar/Boteco', 'Cafeteria',
  'Japonesa', 'Árabe', 'Fast Food', 'Pizzaria', 'Vegana',
]

export default function PerfilPage() {
  const [form, setForm] = useState<Omit<RestaurantProfile, 'id' | 'name' | 'slug'>>({
    description: '',
    logo: null,
    coverImage: null,
    address: '',
    phone: '',
    openingHours: '',
    cuisineType: [] as string[],
    isOpen: true,
    petFriendly: false,
    smokingArea: false,
    accessible: false,
    parkingType: null,
    parkingEase: null,
    cashbackEnabled: false,
    cashbackRate: 0.02,
    cashbackExpiryDays: null,
  })
  const [restaurantName, setRestaurantName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    api.get('/restaurant/profile').then(({ data }: { data: RestaurantProfile }) => {
      setRestaurantName(data.name)
      setForm({
        description: data.description ?? '',
        logo: data.logo,
        coverImage: data.coverImage,
        address: data.address ?? '',
        phone: data.phone ?? '',
        openingHours: data.openingHours ?? '',
        cuisineType: Array.isArray(data.cuisineType) ? data.cuisineType : [],
        isOpen: data.isOpen,
        petFriendly: data.petFriendly,
        smokingArea: data.smokingArea,
        accessible: data.accessible,
        parkingType: data.parkingType,
        parkingEase: data.parkingEase,
        cashbackEnabled: data.cashbackEnabled,
        cashbackRate: data.cashbackRate,
        cashbackExpiryDays: data.cashbackExpiryDays ?? null,
      })
    }).finally(() => setLoading(false))
  }, [])

  async function handleSave() {
    setSaving(true)
    try {
      await api.put('/restaurant/profile', {
        ...form,
        description: form.description || null,
        address: form.address || null,
        phone: form.phone || null,
        openingHours: form.openingHours || null,
        cuisineType: form.cuisineType.length > 0 ? form.cuisineType : null,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  return (
    <RestaurantLayout>
      <div className="flex-1 overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gray-900 rounded-xl flex items-center justify-center">
              <Store size={15} className="text-white" />
            </div>
            <div>
              <h1 className="font-bold text-gray-900 text-sm">Perfil do restaurante</h1>
              {restaurantName && <p className="text-xs text-gray-400">{restaurantName}</p>}
            </div>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all',
              saved
                ? 'bg-emerald-500 text-white'
                : 'bg-gray-900 text-white hover:bg-gray-700 disabled:opacity-50'
            )}
          >
            <Save size={14} />
            {saved ? 'Salvo!' : saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Carregando...</div>
        ) : (
          <div className="max-w-2xl mx-auto px-6 py-6 space-y-6">

            {/* Visual */}
            <section className="space-y-4">
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Identidade visual</h2>
              <ImageUploader
                label="Banner (capa)"
                value={form.coverImage}
                onChange={(url) => set('coverImage', url)}
                aspect="banner"
              />
              <ImageUploader
                label="Logo"
                value={form.logo}
                onChange={(url) => set('logo', url)}
                aspect="square"
              />
              {/* Preview */}
              {(form.coverImage || form.logo) && (
                <div className="rounded-2xl overflow-hidden border border-gray-100">
                  <div className="relative h-28 bg-gray-200">
                    {form.coverImage && (
                      <Image
                        src={imgUrl(form.coverImage)!}
                        alt="Banner"
                        fill
                        className="object-cover"
                        sizes="100vw"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                    <div className="absolute bottom-0 left-0 p-3 flex items-end gap-2.5">
                      {form.logo && (
                        <div className="relative w-10 h-10 rounded-xl overflow-hidden border-2 border-white shadow bg-white flex-shrink-0">
                          <Image
                            src={imgUrl(form.logo)!}
                            alt="Logo"
                            fill
                            className="object-cover"
                            sizes="40px"
                          />
                        </div>
                      )}
                      <p className="text-white text-sm font-bold drop-shadow">{restaurantName}</p>
                    </div>
                  </div>
                  <div className="px-3 py-2 bg-gray-50">
                    <p className="text-xs text-gray-400 text-center">Pré-visualização</p>
                  </div>
                </div>
              )}
            </section>

            {/* Status */}
            <section className="space-y-3">
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Status</h2>
              <Toggle
                label={form.isOpen ? 'Aberto agora' : 'Fechado'}
                icon={Store}
                checked={form.isOpen}
                onChange={(v) => set('isOpen', v)}
                color="emerald"
              />
            </section>

            {/* Info */}
            <section className="space-y-4">
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Informações</h2>
              <Field label="Descrição">
                <textarea
                  value={form.description ?? ''}
                  onChange={(e) => set('description', e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Uma breve descrição do restaurante..."
                  className={cn(inputClass, 'resize-none')}
                />
                <p className="text-xs text-gray-400 text-right">{(form.description ?? '').length}/500</p>
              </Field>
              <Field label="Tipo de culinária">
                <div className="flex flex-wrap gap-2">
                  {CUISINE_OPTIONS.map((option) => {
                    const selected = form.cuisineType.includes(option)
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() =>
                          set(
                            'cuisineType',
                            selected
                              ? form.cuisineType.filter((c) => c !== option)
                              : [...form.cuisineType, option]
                          )
                        }
                        className={cn(
                          'px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all',
                          selected
                            ? 'bg-gray-900 text-white border-gray-900'
                            : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'
                        )}
                      >
                        {option}
                      </button>
                    )
                  })}
                </div>
                {form.cuisineType.length > 0 && (
                  <p className="text-xs text-gray-400 mt-1">
                    Selecionado: {form.cuisineType.join(', ')}
                  </p>
                )}
              </Field>
              <Field label="Endereço">
                <input
                  value={form.address ?? ''}
                  onChange={(e) => set('address', e.target.value)}
                  placeholder="Rua, número, bairro..."
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Telefone">
                  <input
                    value={form.phone ?? ''}
                    onChange={(e) => set('phone', e.target.value)}
                    placeholder="(11) 99999-9999"
                    className={inputClass}
                  />
                </Field>
                <Field label="Horário de funcionamento">
                  <input
                    value={form.openingHours ?? ''}
                    onChange={(e) => set('openingHours', e.target.value)}
                    placeholder="Ex: 12h às 23h"
                    className={inputClass}
                  />
                </Field>
              </div>
            </section>

            {/* Características */}
            <section className="space-y-3">
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Características</h2>
              <Toggle label="Pet friendly" icon={PawPrint} checked={form.petFriendly} onChange={(v) => set('petFriendly', v)} color="emerald" />
              <Toggle label="Área para fumantes" icon={Wind} checked={form.smokingArea} onChange={(v) => set('smokingArea', v)} color="blue" />
              <Toggle label="Acessível (PCD)" icon={Accessibility} checked={form.accessible} onChange={(v) => set('accessible', v)} color="indigo" />
            </section>

            {/* Cashback */}
            <section className="space-y-3">
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Programa de cashback</h2>
              <Toggle
                label="Oferecer cashback aos clientes"
                icon={Coins}
                checked={form.cashbackEnabled}
                onChange={(v) => set('cashbackEnabled', v)}
                color="emerald"
              />
              {form.cashbackEnabled && (
                <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-gray-800">Percentual de cashback</p>
                      <p className="text-xs text-gray-400 mt-0.5">Concedido ao cliente após pagamento</p>
                    </div>
                    <span className="text-lg font-extrabold text-gray-900">
                      {Math.round(form.cashbackRate * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    step={1}
                    value={Math.round(form.cashbackRate * 100)}
                    onChange={(e) => set('cashbackRate', Number(e.target.value) / 100)}
                    className="w-full accent-gray-900"
                  />
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>1%</span>
                    <span>10%</span>
                    <span>20%</span>
                  </div>
                  <p className="text-xs text-gray-500 bg-white rounded-xl px-3 py-2 border border-gray-100">
                    Ex: pedido de <strong>R$ 100,00</strong> gera{' '}
                    <strong className="text-gray-900">R$ {(100 * form.cashbackRate).toFixed(2)}</strong> de cashback para o cliente.
                  </p>
                  <div>
                    <p className="text-sm font-semibold text-gray-800 mb-1">Validade do cashback</p>
                    <p className="text-xs text-gray-400 mb-2">Após quantos dias o cashback expira (deixe em branco para sem validade)</p>
                    <div className="flex gap-2 items-center">
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        placeholder="Ex: 30"
                        value={form.cashbackExpiryDays ?? ''}
                        onChange={(e) => set('cashbackExpiryDays', e.target.value ? Number(e.target.value) : null)}
                        className="w-28 bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                      />
                      <span className="text-sm text-gray-500">dias</span>
                      {form.cashbackExpiryDays && (
                        <button
                          type="button"
                          onClick={() => set('cashbackExpiryDays', null)}
                          className="text-xs text-gray-400 underline"
                        >
                          Sem validade
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Estacionamento */}
            <section className="space-y-3">
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Estacionamento</h2>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: null, label: 'Nenhum' },
                  { value: 'street', label: 'Na rua' },
                  { value: 'valet', label: 'Valet' },
                ].map(({ value, label }) => (
                  <button
                    key={String(value)}
                    type="button"
                    onClick={() => set('parkingType', value)}
                    className={cn(
                      'py-2.5 rounded-xl text-sm font-semibold border transition-all',
                      form.parkingType === value
                        ? 'bg-gray-900 text-white border-gray-900'
                        : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {form.parkingType && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'easy', label: 'Fácil estacionar' },
                    { value: 'hard', label: 'Difícil estacionar' },
                  ].map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => set('parkingEase', value)}
                      className={cn(
                        'flex items-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold border transition-all',
                        form.parkingEase === value
                          ? 'bg-gray-900 text-white border-gray-900'
                          : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'
                      )}
                    >
                      <Car size={13} />
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </RestaurantLayout>
  )
}
