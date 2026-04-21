'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import {
  Search, MapPin, Clock, LogOut, Utensils, Coins, User, X,
  ChevronRight, CheckCircle2, XCircle, Star, ShoppingBag,
  ChevronDown, ChevronUp, Lock, Home, Phone, Zap,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import { apiClient } from '@/lib/apiClient'
import { useCustomerAuth } from '@/store/customerAuth'
import { PageLoader } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { imgUrl } from '@/lib/api'
import { OrderStatusBadge } from '@/components/customer/OrderStatusBadge'
import { ReviewModal } from '@/components/customer/ReviewModal'
import type { Order } from '@eatin/shared'
import toast from 'react-hot-toast'

interface Restaurant {
  id: string
  name: string
  slug: string
  description?: string
  logo?: string
  coverImage?: string
  address?: string
  openingHours?: string
  isOpen: boolean
  cashbackEnabled: boolean
  cuisineType?: string[]
  hasActiveEvents?: boolean
}

// Order retornado pelo /customer/me (inclui restaurant e review)
interface OrderWithMeta extends Order {
  restaurant?: { id: string; name: string; slug: string; logo: string | null }
  review?: { id: string; rating: number } | null
}

type Tab = 'restaurants' | 'orders'

const CUISINE_FILTERS = ['Todos', 'Italiana', 'Brasileira', 'Bar/Boteco', 'Cafeteria', 'Japonesa', 'Árabe', 'Fast Food', 'Pizzaria', 'Vegana']

function formatOrderDate(date: string | Date) {
  const d = new Date(date)
  return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' })
    .replace(/\./g, '')
    .replace(/^\w/, c => c.toUpperCase())
}

function StarDisplay({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          size={12}
          className={s <= rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200 fill-gray-200'}
        />
      ))}
    </div>
  )
}

export default function ClientDashboardPage() {
  const router = useRouter()
  const { customer, isAuthenticated, logout, updateAddress } = useCustomerAuth()

  const [tab, setTab] = useState<Tab>('restaurants')

  // Restaurants
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [search, setSearch] = useState('')
  const [cuisineFilter, setCuisineFilter] = useState('Todos')
  const [loading, setLoading] = useState(true)

  // Orders
  const [orders, setOrders] = useState<OrderWithMeta[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null)
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null)

  // Profile modal
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileSection, setProfileSection] = useState<'main' | 'address' | 'password'>('main')

  // Address edit state
  const [addrForm, setAddrForm] = useState({ street: '', number: '', complement: '', zipCode: '', reference: '' })
  const [addrLoading, setAddrLoading] = useState(false)

  // Password change state
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' })
  const [pwLoading, setPwLoading] = useState(false)

  useEffect(() => {
    if (!isAuthenticated()) router.replace('/client/login')
  }, [isAuthenticated, router])

  const fetchRestaurants = useCallback(async (q?: string) => {
    try {
      const { data } = await apiClient.get('/customer/restaurants', {
        params: q ? { search: q } : undefined,
      })
      setRestaurants(data)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchOrders = useCallback(async () => {
    if (ordersLoading) return
    setOrdersLoading(true)
    try {
      const { data } = await apiClient.get('/customer/me')
      setOrders(data.orders ?? [])
    } finally {
      setOrdersLoading(false)
    }
  }, [])

  useEffect(() => { fetchRestaurants() }, [fetchRestaurants])

  useEffect(() => {
    if (tab === 'orders' && orders.length === 0) fetchOrders()
  }, [tab])

  useEffect(() => {
    if (search === '') { fetchRestaurants(); return }
    const t = setTimeout(() => fetchRestaurants(search), 350)
    return () => clearTimeout(t)
  }, [search, fetchRestaurants])

  function handleLogout() {
    logout()
    router.push('/client/login')
  }

  function openProfile() {
    setAddrForm({
      street: customer?.deliveryStreet ?? '',
      number: customer?.deliveryNumber ?? '',
      complement: customer?.deliveryComplement ?? '',
      zipCode: customer?.deliveryZipCode ?? '',
      reference: customer?.deliveryReference ?? '',
    })
    setProfileSection('main')
    setProfileOpen(true)
  }

  async function handleSaveAddress() {
    if (!addrForm.street.trim() || !addrForm.number.trim() || !addrForm.zipCode.trim()) {
      toast.error('Rua, número e CEP são obrigatórios')
      return
    }
    setAddrLoading(true)
    try {
      const { data } = await apiClient.patch('/customer/address', {
        deliveryStreet: addrForm.street.trim(),
        deliveryNumber: addrForm.number.trim(),
        deliveryZipCode: addrForm.zipCode.trim(),
        deliveryComplement: addrForm.complement.trim() || null,
        deliveryReference: addrForm.reference.trim() || null,
      })
      updateAddress(data)
      toast.success('Endereço salvo!')
      setProfileSection('main')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao salvar endereço')
    } finally {
      setAddrLoading(false)
    }
  }

  async function handlePasswordChange() {
    if (pwForm.next !== pwForm.confirm) { toast.error('As senhas não coincidem'); return }
    if (pwForm.next.length < 6) { toast.error('Mínimo 6 caracteres'); return }
    setPwLoading(true)
    try {
      await apiClient.patch('/customer/password', {
        currentPassword: pwForm.current,
        newPassword: pwForm.next,
      })
      toast.success('Senha alterada com sucesso!')
      setPwForm({ current: '', next: '', confirm: '' })
      setProfileSection('main')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao alterar senha')
    } finally {
      setPwLoading(false)
    }
  }

  const filteredRestaurants = cuisineFilter === 'Todos'
    ? restaurants
    : restaurants.filter(r => r.cuisineType?.includes(cuisineFilter))

  if (!isAuthenticated()) return null
  if (loading) return <PageLoader />

  return (
    <div className="min-h-screen bg-gray-50">

      {/* ── Header ── */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-20">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-brand-500 rounded-xl flex items-center justify-center shadow-sm">
              <Utensils size={15} className="text-white" />
            </div>
            <div>
              <h1 className="font-extrabold text-gray-900 text-base leading-none">Eat In</h1>
              <p className="text-xs text-gray-400 mt-0.5">Olá, {customer?.name?.split(' ')[0]} 👋</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={openProfile}
              className="w-9 h-9 bg-brand-50 hover:bg-brand-100 text-brand-600 rounded-xl flex items-center justify-center transition-all"
            >
              <User size={17} />
            </button>
            <button
              onClick={handleLogout}
              className="w-9 h-9 bg-gray-100 hover:bg-gray-200 text-gray-500 rounded-xl flex items-center justify-center transition-all"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>

        {/* Tab bar */}
        <div className="max-w-2xl mx-auto px-4 pb-0 flex gap-1">
          {([
            { key: 'restaurants', label: 'Restaurantes', icon: Utensils },
            { key: 'orders', label: 'Meus Pedidos', icon: ShoppingBag },
          ] as const).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                'flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all',
                tab === key
                  ? 'border-brand-500 text-brand-600'
                  : 'border-transparent text-gray-400 hover:text-gray-700'
              )}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5">

        {/* ══════════════════════════════════
            TAB: RESTAURANTES
        ══════════════════════════════════ */}
        {tab === 'restaurants' && (
          <>
            <div className="relative mb-4">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar restaurantes..."
                className="w-full bg-white border border-gray-200 rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-sm"
              />
            </div>

            {/* Cuisine filters */}
            <div className="flex gap-2 overflow-x-auto pb-3 mb-4 scrollbar-hide">
              {CUISINE_FILTERS.map((c) => (
                <button
                  key={c}
                  onClick={() => setCuisineFilter(c)}
                  className={cn(
                    'flex-none text-xs font-semibold px-3.5 py-1.5 rounded-full border transition-all whitespace-nowrap',
                    cuisineFilter === c
                      ? 'bg-brand-500 text-white border-brand-500 shadow-sm'
                      : 'bg-white text-gray-500 border-gray-200 hover:border-brand-300'
                  )}
                >
                  {c}
                </button>
              ))}
            </div>

            <p className="text-xs text-gray-400 font-medium mb-3 uppercase tracking-wide">
              {filteredRestaurants.length} restaurante{filteredRestaurants.length !== 1 ? 's' : ''}
            </p>

            {filteredRestaurants.length === 0 ? (
              <div className="text-center py-20">
                <Utensils size={36} className="text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 text-sm">Nenhum restaurante encontrado</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRestaurants.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => router.push(`/client/restaurant/${r.slug}`)}
                    className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden text-left hover:border-brand-200 hover:shadow-md transition-all active:scale-[0.99] group"
                  >
                    <div className="relative h-36 bg-gray-100">
                      {imgUrl(r.coverImage) ? (
                        <Image
                          src={imgUrl(r.coverImage)!}
                          alt={r.name}
                          fill
                          className="object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          sizes="(max-width: 640px) 100vw, 640px"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
                          <Utensils size={32} className="text-gray-300" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />

                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        {r.hasActiveEvents && (
                          <span className="flex items-center gap-1 text-xs font-bold bg-purple-500 text-white px-2.5 py-1 rounded-full shadow-sm">
                            <Zap size={10} />
                            Evento
                          </span>
                        )}
                        {/* Cashback badge: mostra que o restaurante oferece cashback (sem valor global) */}
                        {r.cashbackEnabled && (
                          <span className="flex items-center gap-1 text-xs font-bold bg-amber-400 text-white px-2.5 py-1 rounded-full shadow-sm">
                            <Coins size={10} />
                            Cashback
                          </span>
                        )}
                        <span className={cn(
                          'text-xs font-bold px-2.5 py-1 rounded-full shadow-sm',
                          r.isOpen ? 'bg-emerald-500 text-white' : 'bg-gray-700/80 text-gray-200'
                        )}>
                          {r.isOpen ? 'Aberto' : 'Fechado'}
                        </span>
                      </div>

                      {imgUrl(r.logo) && (
                        <div className="absolute bottom-3 left-3 w-11 h-11 rounded-xl overflow-hidden border-2 border-white shadow-md bg-white">
                          <Image src={imgUrl(r.logo)!} alt="logo" fill className="object-cover" sizes="44px" />
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-bold text-gray-900 truncate">{r.name}</h2>
                        {r.description && (
                          <p className="text-sm text-gray-500 mt-0.5 line-clamp-1">{r.description}</p>
                        )}
                        <div className="flex items-center gap-3 mt-2 flex-wrap">
                          {r.address && (
                            <span className="flex items-center gap-1 text-xs text-gray-400">
                              <MapPin size={11} />{r.address}
                            </span>
                          )}
                          {r.openingHours && (
                            <span className="flex items-center gap-1 text-xs text-gray-400">
                              <Clock size={11} />{r.openingHours}
                            </span>
                          )}
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-gray-300 mt-1 flex-none" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* ══════════════════════════════════
            TAB: PEDIDOS
        ══════════════════════════════════ */}
        {tab === 'orders' && (
          <>
            {ordersLoading ? (
              <div className="flex flex-col items-center justify-center py-24 gap-3">
                <div className="w-7 h-7 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-sm text-gray-400">Carregando pedidos...</p>
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-24">
                <ShoppingBag size={40} className="text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 text-sm font-medium">Nenhum pedido ainda</p>
                <p className="text-gray-400 text-xs mt-1">Seus pedidos aparecerão aqui</p>
                <button
                  onClick={() => setTab('restaurants')}
                  className="mt-4 text-sm font-semibold text-brand-500 hover:text-brand-600 transition-colors"
                >
                  Explorar restaurantes →
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => {
                  const isExpanded = expandedOrder === order.id
                  const isDone = order.status === 'DELIVERED'
                  const isCancelled = order.status === 'CANCELLED'
                  const alreadyReviewed = !!order.review
                  const date = formatOrderDate(order.createdAt)
                  const itemsSummary = order.items.map(i => `${i.quantity}x ${i.nameSnapshot}`).join(', ')
                  const restaurantLogoUrl = imgUrl(order.restaurant?.logo ?? null)

                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
                    >
                      {/* Card header — always visible */}
                      <button
                        onClick={() => setExpandedOrder(isExpanded ? null : order.id)}
                        className="w-full p-4 text-left flex items-start gap-3 hover:bg-gray-50/60 transition-colors"
                      >
                        {/* Restaurant logo or status icon */}
                        <div className="flex-none">
                          {restaurantLogoUrl ? (
                            <div className="w-12 h-12 rounded-xl overflow-hidden border border-gray-100 bg-gray-50 relative">
                              <Image src={restaurantLogoUrl} alt={order.restaurant?.name ?? ''} fill className="object-cover" sizes="48px" />
                            </div>
                          ) : (
                            <div className={cn(
                              'w-12 h-12 rounded-xl flex items-center justify-center',
                              isDone ? 'bg-emerald-50' : isCancelled ? 'bg-red-50' : 'bg-amber-50'
                            )}>
                              {isDone
                                ? <CheckCircle2 size={22} className="text-emerald-500" />
                                : isCancelled
                                ? <XCircle size={22} className="text-red-400" />
                                : <ShoppingBag size={22} className="text-amber-500" />
                              }
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          {/* Restaurant name + date */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-gray-900 truncate">
                                {order.restaurant?.name ?? `Pedido #${order.number}`}
                              </p>
                              <p className="text-xs text-gray-400 mt-0.5">{date}</p>
                            </div>
                            <div className="flex items-center gap-1.5 flex-none">
                              {isExpanded
                                ? <ChevronUp size={15} className="text-gray-400" />
                                : <ChevronDown size={15} className="text-gray-400" />
                              }
                            </div>
                          </div>

                          {/* Items summary */}
                          <p className="text-xs text-gray-500 mt-1.5 line-clamp-1">{itemsSummary}</p>

                          {/* Status + review stars */}
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <OrderStatusBadge status={order.status} className="text-xs py-0.5 px-2" />
                            {alreadyReviewed && (
                              <StarDisplay rating={order.review!.rating} />
                            )}
                          </div>
                        </div>
                      </button>

                      {/* Expanded section */}
                      {isExpanded && (
                        <div className="border-t border-gray-100 px-4 py-3 space-y-3">
                          {/* Items list */}
                          <div className="space-y-1.5">
                            {order.items.map((item) => (
                              <div key={item.id} className="flex items-center justify-between text-sm">
                                <span className="text-gray-700">
                                  <span className="font-semibold text-brand-600">{item.quantity}x</span> {item.nameSnapshot}
                                </span>
                                <span className="text-gray-400 text-xs">{formatCurrency(item.priceSnapshot * item.quantity)}</span>
                              </div>
                            ))}
                          </div>

                          {/* Cashback per-order (correto: por pedido, não global) */}
                          {(order.cashbackEarned > 0 || order.cashbackUsed > 0) && (
                            <div className="flex gap-2 flex-wrap pt-1">
                              {order.cashbackEarned > 0 && (
                                <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-100 px-2.5 py-1 rounded-full">
                                  <Coins size={11} />+{formatCurrency(order.cashbackEarned)} cashback ganho
                                </span>
                              )}
                              {order.cashbackUsed > 0 && (
                                <span className="flex items-center gap-1 text-xs font-semibold text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">
                                  <Coins size={11} />-{formatCurrency(order.cashbackUsed)} usado
                                </span>
                              )}
                            </div>
                          )}

                          {/* Avaliação: só se entregue e ainda não avaliou */}
                          {isDone && !alreadyReviewed && (
                            <button
                              onClick={() => setReviewOrderId(order.id)}
                              className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold py-2.5 rounded-xl bg-brand-500 text-white hover:bg-brand-600 active:scale-[0.98] transition-all"
                            >
                              <Star size={14} />
                              Avaliar pedido
                            </button>
                          )}

                          {/* Já avaliou */}
                          {isDone && alreadyReviewed && (
                            <div className="flex items-center justify-center gap-2 py-2">
                              <StarDisplay rating={order.review!.rating} />
                              <span className="text-xs text-gray-400">Avaliado</span>
                            </div>
                          )}

                          {/* Cancelado: sem avaliação */}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* ══════════════════════════════════
          MODAL: PERFIL
      ══════════════════════════════════ */}
      {profileOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setProfileOpen(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl z-10 animate-slide-up overflow-hidden max-h-[92dvh] flex flex-col">

            {/* ── Seção principal ── */}
            {profileSection === 'main' && (
              <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-lg font-bold text-gray-900">Meu Perfil</h2>
                  <button
                    onClick={() => setProfileOpen(false)}
                    className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Avatar */}
                <div className="flex flex-col items-center mb-6">
                  <div className="w-16 h-16 bg-brand-500 rounded-2xl flex items-center justify-center shadow-sm mb-3">
                    <span className="text-2xl font-extrabold text-white">
                      {customer?.name?.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900 text-lg">{customer?.name}</h3>
                  <p className="text-sm text-gray-400">{customer?.email}</p>
                </div>

                {/* Ações */}
                <div className="space-y-2 mb-5">
                  {customer?.phone && (
                    <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl">
                      <span className="flex items-center gap-2 text-sm text-gray-500">
                        <Phone size={15} className="text-gray-400" /> Telefone
                      </span>
                      <span className="text-sm font-medium text-gray-800">{customer.phone}</span>
                    </div>
                  )}

                  <button
                    onClick={() => setProfileSection('address')}
                    className="w-full flex items-center justify-between p-3.5 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
                  >
                    <span className="flex items-center gap-2 text-sm text-gray-700 font-medium">
                      <Home size={15} className="text-gray-400" /> Endereço de entrega
                    </span>
                    <ChevronRight size={15} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setProfileSection('password')}
                    className="w-full flex items-center justify-between p-3.5 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
                  >
                    <span className="flex items-center gap-2 text-sm text-gray-700 font-medium">
                      <Lock size={15} className="text-gray-400" /> Alterar senha
                    </span>
                    <ChevronRight size={15} className="text-gray-400" />
                  </button>
                </div>

                <button
                  onClick={() => { setProfileOpen(false); handleLogout() }}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-100 text-red-500 text-sm font-semibold hover:bg-red-50 transition-colors"
                >
                  <LogOut size={15} />
                  Sair da conta
                </button>
              </div>
            )}

            {/* ── Seção endereço ── */}
            {profileSection === 'address' && (
              <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto">
                <div className="flex items-center gap-3 mb-5">
                  <button
                    onClick={() => setProfileSection('main')}
                    className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors flex-shrink-0"
                  >
                    <ChevronRight size={16} className="rotate-180 text-gray-500" />
                  </button>
                  <h2 className="text-lg font-bold text-gray-900">Endereço de entrega</h2>
                </div>

                <div className="space-y-3 mb-5">
                  {([
                    { key: 'street', label: 'Rua / Avenida', placeholder: 'Ex: Rua das Flores', required: true },
                    { key: 'number', label: 'Número', placeholder: 'Ex: 123', required: true },
                    { key: 'complement', label: 'Complemento', placeholder: 'Apto, bloco... (opcional)', required: false },
                    { key: 'zipCode', label: 'CEP', placeholder: 'Ex: 01310-100', required: true },
                    { key: 'reference', label: 'Ponto de referência', placeholder: 'Opcional', required: false },
                  ] as const).map(({ key, label, placeholder, required }) => (
                    <div key={key}>
                      <label className="text-xs font-medium text-gray-500 mb-1 block">
                        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
                      </label>
                      <input
                        type="text"
                        value={addrForm[key]}
                        onChange={(e) => setAddrForm(f => ({ ...f, [key]: e.target.value }))}
                        placeholder={placeholder}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-base text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>
                  ))}
                </div>

                <button
                  onClick={handleSaveAddress}
                  disabled={addrLoading}
                  className="w-full py-3 rounded-xl bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 disabled:opacity-50 transition-all"
                >
                  {addrLoading ? 'Salvando...' : 'Salvar endereço'}
                </button>
              </div>
            )}

            {/* ── Seção alterar senha ── */}
            {profileSection === 'password' && (
              <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto">
                <div className="flex items-center gap-3 mb-5">
                  <button
                    onClick={() => setProfileSection('main')}
                    className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors flex-shrink-0"
                  >
                    <ChevronRight size={16} className="rotate-180 text-gray-500" />
                  </button>
                  <h2 className="text-lg font-bold text-gray-900">Alterar senha</h2>
                </div>

                <div className="space-y-3 mb-5">
                  {(['current', 'next', 'confirm'] as const).map((field) => (
                    <div key={field}>
                      <label className="text-xs font-medium text-gray-500 mb-1 block">
                        {field === 'current' ? 'Senha atual' : field === 'next' ? 'Nova senha' : 'Confirmar nova senha'}
                      </label>
                      <input
                        type="password"
                        value={pwForm[field]}
                        onChange={(e) => setPwForm(f => ({ ...f, [field]: e.target.value }))}
                        placeholder="••••••"
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-base text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>
                  ))}
                </div>

                <button
                  onClick={handlePasswordChange}
                  disabled={pwLoading}
                  className="w-full py-3 rounded-xl bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 disabled:opacity-50 transition-all"
                >
                  {pwLoading ? 'Salvando...' : 'Salvar nova senha'}
                </button>
              </div>
            )}

          </div>
        </div>
      )}

      {/* ── Review Modal ── */}
      {reviewOrderId && (
        <ReviewModal
          open={!!reviewOrderId}
          orderId={reviewOrderId}
          onClose={(rating) => {
            if (rating) {
              setOrders(prev => prev.map(o =>
                o.id === reviewOrderId
                  ? { ...o, review: { id: 'local', rating } }
                  : o
              ))
            }
            setReviewOrderId(null)
          }}
        />
      )}
    </div>
  )
}
