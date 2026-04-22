'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { ShoppingBag, MapPin, Clock, Megaphone, Tag, User, Coins, Receipt, ChevronRight, BellRing, X, CheckCircle2, LogOut, Mail } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import { api, imgUrl } from '@/lib/api'
import { connectSocket, disconnectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import type { TableTransferredPayload } from '@eatin/shared'

import { useCartStore } from '@/store/cart'
import { useCustomerAuth } from '@/store/customerAuth'
import { MenuItemCard } from '@/components/customer/MenuItemCard'
import { ItemDetailModal } from '@/components/customer/ItemDetailModal'
import { CartDrawer } from '@/components/customer/CartDrawer'
import { CustomerAuthModal } from '@/components/customer/CustomerAuthModal'
import { PageLoader } from '@/components/ui/Spinner'
import type { Restaurant, MenuItem, Category } from '@eatin/shared'
import { formatCurrency } from '@/lib/utils'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

interface ActiveEvent {
  id: string
  title: string
  description?: string
  type: 'EVENT' | 'PROMOTION'
  discountType?: 'PERCENTAGE' | 'FIXED' | 'COMBO'
  discountValue?: number
  endDate: string
  items?: { menuItemId: string }[]
}

function applyPromoToItem(itemId: string, price: number, events: ActiveEvent[]): { finalPrice: number; originalPrice: number | null } {
  const basePrice = Number(price)
  let bestPrice = basePrice
  let matched = false
  for (const ev of events) {
    if (ev.type !== 'PROMOTION' || !ev.discountValue) continue
    const appliesToAll = !ev.items || ev.items.length === 0
    const applies = appliesToAll || ev.items!.some((i) => i.menuItemId === itemId)
    if (!applies) continue
    const discountValue = Number(ev.discountValue)
    let candidate = basePrice
    if (ev.discountType === 'PERCENTAGE') {
      candidate = basePrice * (1 - discountValue / 100)
    } else if (ev.discountType === 'FIXED') {
      candidate = Math.max(0, basePrice - discountValue)
    } else {
      continue
    }
    if (candidate < bestPrice) {
      bestPrice = candidate
      matched = true
    }
  }
  if (matched) return { finalPrice: bestPrice, originalPrice: basePrice }
  return { finalPrice: basePrice, originalPrice: null }
}

interface RestaurantWithMenu extends Restaurant {
  categories: (Category & { items: MenuItem[] })[]
  events: ActiveEvent[]
}

export default function MenuPage() {
  const rawParams = useParams()
  const rawSearch = useSearchParams()
  const slug = rawParams.slug as string
  const tableParam = rawSearch.get('table') ?? undefined
  const [restaurant, setRestaurant] = useState<RestaurantWithMenu | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState<string>('')
  const [selectedItem, setSelectedItem] = useState<{ item: MenuItem; effectivePrice?: number } | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [resolvedTableId, setResolvedTableId] = useState<string | null>(null)
  const [waiterCallId, setWaiterCallId] = useState<string | null>(null)
  const [waiterCallLoading, setWaiterCallLoading] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [transferred, setTransferred] = useState<TableTransferredPayload | null>(null)
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({})
  const cartCount = useCartStore((s) => s.itemCount())
  const cartTotal = useCartStore((s) => s.total())
  const setContext = useCartStore((s) => s.setContext)
  const { customer, isAuthenticated } = useCustomerAuth()

  useEffect(() => {
    api.get(`/menu/${slug}`).then(({ data }) => {
      setRestaurant(data)
      if (data.categories?.[0]) setActiveCategory(data.categories[0].id)

      if (tableParam && data.id) {
        api.get(`/menu/${slug}/table/${tableParam}`)
          .then(({ data: tableData }) => {
            setContext(tableData.restaurant.id, tableData.id)
            setResolvedTableId(tableData.id)
          })
          .catch(() => {})
      }
    }).finally(() => setLoading(false))
  }, [slug, tableParam, setContext])

  // Re-fetch menu every 60s so promotions that start/end while page is open get reflected
  useEffect(() => {
    const id = setInterval(() => {
      api.get(`/menu/${slug}`).then(({ data }) => {
        setRestaurant(data)
      }).catch(() => {})
    }, 60_000)
    return () => clearInterval(id)
  }, [slug])

  function scrollToCategory(id: string) {
    setActiveCategory(id)
    const el = sectionRefs.current[id]
    if (el) {
      const offset = 130
      const top = el.getBoundingClientRect().top + window.scrollY - offset
      window.scrollTo({ top, behavior: 'smooth' })
    }
  }

  useEffect(() => {
    function onScroll() {
      if (!restaurant) return
      for (const cat of [...restaurant.categories].reverse()) {
        const el = sectionRefs.current[cat.id]
        if (el && el.getBoundingClientRect().top <= 160) {
          setActiveCategory(cat.id)
          break
        }
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [restaurant])

  // Listen for staff-initiated table transfer
  useEffect(() => {
    if (!resolvedTableId || !restaurant) return
    const socket = connectSocket()
    socket.emit(SOCKET_EVENTS.JOIN_TABLE, { restaurantId: restaurant.id, tableId: resolvedTableId })

    function onTransferred(payload: TableTransferredPayload) {
      if (payload.fromTableId === resolvedTableId) {
        setTransferred(payload)
      }
    }
    socket.on(SOCKET_EVENTS.TABLE_TRANSFERRED, onTransferred)
    return () => {
      socket.off(SOCKET_EVENTS.TABLE_TRANSFERRED, onTransferred)
      disconnectSocket()
    }
  }, [resolvedTableId, restaurant])

  async function callWaiter() {
    if (!resolvedTableId || waiterCallLoading) return
    setWaiterCallLoading(true)
    try {
      const { data } = await api.post(`/orders/table/${resolvedTableId}/waiter-call`, { type: 'GENERAL' })
      setWaiterCallId(data.id)
      toast.success('Garçom chamado! Aguarde.')
    } catch (err: any) {
      const msg = err?.response?.data?.error ?? 'Erro ao chamar garçom'
      if (err?.response?.status === 409) {
        toast('Você já tem uma chamada ativa.', { icon: '⏳' })
      } else {
        toast.error(msg)
      }
    } finally {
      setWaiterCallLoading(false)
    }
  }

  async function cancelWaiterCall() {
    if (!resolvedTableId || !waiterCallId) return
    try {
      await api.patch(`/orders/table/${resolvedTableId}/waiter-call/${waiterCallId}/cancel`)
      setWaiterCallId(null)
      toast.success('Chamada cancelada.')
    } catch {
      toast.error('Erro ao cancelar chamada')
    }
  }

  if (loading) return <PageLoader />
  if (!restaurant) return (
    <div className="min-h-screen flex items-center justify-center text-gray-500">
      Restaurante não encontrado
    </div>
  )

  // Bloqueio total quando a mesa foi transferida pelo restaurante
  if (transferred) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-6">
        <div className="w-full max-w-sm text-center">
          <div className="w-16 h-16 bg-amber-100 rounded-3xl flex items-center justify-center mx-auto mb-5">
            <BellRing size={28} className="text-amber-500" />
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 mb-2">Mesa transferida</h2>
          <p className="text-gray-500 text-sm leading-relaxed mb-1">
            O restaurante transferiu sua mesa para a
          </p>
          <p className="text-2xl font-extrabold text-gray-900 mb-4">
            {transferred.toTableLabel ?? `Mesa ${transferred.toTableNumber}`}
          </p>
          <p className="text-gray-400 text-sm leading-relaxed">
            Escaneie o QR Code da sua nova mesa para continuar fazendo pedidos.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      {/* Cover */}
      <div className="relative h-52 bg-gray-200">
        {imgUrl(restaurant.coverImage) && (
          <Image src={imgUrl(restaurant.coverImage)!} alt={restaurant.name} fill className="object-cover" priority sizes="100vw" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-5">
          <div className="flex items-end gap-3">
            {imgUrl(restaurant.logo) && (
              <div className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-white shadow-lg flex-shrink-0 bg-white">
                <Image src={imgUrl(restaurant.logo)!} alt="Logo" fill className="object-cover" sizes="56px" />
              </div>
            )}
            <div>
              <h1 className="text-white text-2xl font-extrabold leading-tight drop-shadow">{restaurant.name}</h1>
              <div className="flex items-center gap-3 mt-1 flex-wrap">
                {restaurant.address && (
                  <span className="text-white/80 text-xs flex items-center gap-1">
                    <MapPin size={10} />
                    {restaurant.address}
                  </span>
                )}
                {restaurant.openingHours && (
                  <span className="text-white/80 text-xs flex items-center gap-1">
                    <Clock size={10} />
                    {restaurant.openingHours}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="absolute top-4 right-4 flex items-center gap-2">
          <span className={cn(
            'px-2.5 py-1 rounded-full text-xs font-bold',
            restaurant.isOpen ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
          )}>
            {restaurant.isOpen ? 'Aberto' : 'Fechado'}
          </span>
          {isAuthenticated() ? (
            <button
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-1.5 bg-white/20 backdrop-blur-sm text-white px-3 py-1.5 rounded-full text-xs font-semibold hover:bg-white/30 transition-colors"
            >
              <User size={11} />
              <span>{customer!.name.split(' ')[0]}</span>
            </button>
          ) : (
            <button
              onClick={() => setAuthOpen(true)}
              className="flex items-center gap-1.5 bg-white/20 backdrop-blur-sm text-white px-3 py-1.5 rounded-full text-xs font-semibold hover:bg-white/30 transition-colors"
            >
              <User size={11} />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </div>

      {/* Active events / promotions */}
      {restaurant.events?.length > 0 && (
        <div className="max-w-xl mx-auto px-4 pt-4 space-y-2">
          {restaurant.events.map((ev) => {
            const isPromo = ev.type === 'PROMOTION'
            const discountBadge = ev.discountType === 'PERCENTAGE'
              ? `${Number(ev.discountValue)}% off`
              : ev.discountType === 'FIXED'
              ? `R$ ${Number(ev.discountValue).toFixed(2)} off`
              : ev.discountType === 'COMBO'
              ? 'Combo'
              : null
            return (
              <div
                key={ev.id}
                className={cn(
                  'flex items-start gap-3 rounded-2xl px-4 py-3 border',
                  isPromo
                    ? 'bg-emerald-50 border-emerald-100'
                    : 'bg-violet-50 border-violet-100'
                )}
              >
                <div className={cn(
                  'w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5',
                  isPromo ? 'bg-emerald-100' : 'bg-violet-100'
                )}>
                  {isPromo
                    ? <Tag size={15} className="text-emerald-600" />
                    : <Megaphone size={15} className="text-violet-600" />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={cn('text-sm font-bold', isPromo ? 'text-emerald-800' : 'text-violet-800')}>
                      {ev.title}
                    </p>
                    {discountBadge && (
                      <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                        {discountBadge}
                      </span>
                    )}
                  </div>
                  {ev.description && (
                    <p className={cn('text-xs mt-0.5 line-clamp-2', isPromo ? 'text-emerald-700' : 'text-violet-700')}>
                      {ev.description}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Sticky category nav */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-gray-100 shadow-sm">
        <div className="flex gap-1 px-4 py-3 overflow-x-auto scrollbar-hide">
          {restaurant.categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => scrollToCategory(cat.id)}
              className={cn(
                'flex-shrink-0 px-4 py-2 rounded-xl text-sm font-semibold transition-all',
                activeCategory === cat.id
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Menu sections */}
      <div className="max-w-xl mx-auto px-4 pt-4 space-y-8">
        {restaurant.categories.map((cat) => (
          <section
            key={cat.id}
            ref={(el) => { sectionRefs.current[cat.id] = el }}
          >
            <h2 className="text-lg font-extrabold text-gray-900 mb-3 px-1">{cat.name}</h2>
            <div className="space-y-3">
              {cat.items.map((item) => {
                const promos = restaurant.events.filter((e) => e.type === 'PROMOTION')
                const { finalPrice, originalPrice } = applyPromoToItem(item.id, item.price, promos)
                const badge = promos.find((e) => {
                  const appliesToAll = !e.items || e.items.length === 0
                  return appliesToAll || e.items!.some((i) => i.menuItemId === item.id)
                })
                const badgeLabel = badge?.discountType === 'PERCENTAGE'
                  ? `${Number(badge.discountValue)}% off`
                  : badge?.discountType === 'FIXED'
                  ? `R$${Number(badge.discountValue).toFixed(0)} off`
                  : null
                const effectivePromo = originalPrice !== null ? finalPrice : null
                return (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    onSelect={(i) => setSelectedItem({ item: i, effectivePrice: effectivePromo ?? undefined })}
                    promoPrice={effectivePromo}
                    promoBadge={badgeLabel}
                  />
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Cart FAB */}
      {cartCount > 0 && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="fixed bottom-6 left-4 right-4 max-w-md mx-auto z-30"
        >
          <button
            onClick={() => setCartOpen(true)}
            className="w-full bg-brand-500 text-white rounded-2xl px-5 py-4 flex items-center justify-between shadow-xl shadow-brand-500/30 hover:bg-brand-600 active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="relative">
                <ShoppingBag size={20} />
                <span className="absolute -top-2 -right-2 w-4 h-4 bg-white text-brand-600 rounded-full text-[10px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              </div>
              <span className="font-bold text-base">Ver carrinho</span>
            </div>
            <span className="font-bold text-base">{formatCurrency(cartTotal)}</span>
          </button>
        </motion.div>
      )}

      {/* "Ver conta" floating bar — only on table mode, when no cart items */}
      {resolvedTableId && cartCount === 0 && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="fixed bottom-6 left-4 right-4 max-w-md mx-auto z-30"
        >
          <Link
            href={`/menu/${slug}/conta?table=${resolvedTableId}`}
            className="w-full bg-white border border-gray-200 text-gray-800 rounded-2xl px-5 py-3.5 flex items-center justify-between shadow-lg"
          >
            <div className="flex items-center gap-2.5">
              <Receipt size={18} className="text-brand-500" />
              <span className="font-semibold text-sm">Ver conta da mesa</span>
            </div>
            <ChevronRight size={16} className="text-gray-400" />
          </Link>
        </motion.div>
      )}

      {/* Chamar Garçom — fixed bottom-right when in table mode */}
      {resolvedTableId && (
        <div className="fixed bottom-6 right-4 z-40 flex flex-col items-end gap-2">
          <AnimatePresence>
            {waiterCallId && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 shadow-md"
              >
                <CheckCircle2 size={15} className="text-amber-600 flex-shrink-0" />
                <span className="text-amber-800 text-xs font-semibold">Garçom a caminho</span>
                <button onClick={cancelWaiterCall} className="ml-1 text-amber-500 hover:text-amber-700">
                  <X size={13} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          <button
            onClick={waiterCallId ? undefined : callWaiter}
            disabled={waiterCallLoading}
            className={cn(
              'w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition-all',
              waiterCallId
                ? 'bg-amber-400 text-white cursor-default'
                : 'bg-gray-900 text-white hover:bg-gray-700 active:scale-95',
              waiterCallLoading && 'opacity-60 cursor-not-allowed'
            )}
            title={waiterCallId ? 'Garçom chamado' : 'Chamar garçom'}
          >
            <BellRing size={20} />
          </button>
        </div>
      )}

      {/* Profile Modal */}
      <AnimatePresence>
        {profileOpen && customer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 z-50"
              onClick={() => setProfileOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: 'spring', damping: 25 }}
              className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl p-6 max-w-md mx-auto"
            >
              <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />
              <div className="flex items-center gap-4 mb-5">
                <div className="w-12 h-12 bg-brand-100 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <User size={22} className="text-brand-600" />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-base">{customer.name}</p>
                  <p className="text-gray-500 text-sm flex items-center gap-1">
                    <Mail size={12} />
                    {customer.email}
                  </p>
                </div>
              </div>
              {restaurant.cashbackEnabled && (
                <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 flex items-center gap-3 mb-5">
                  <Coins size={18} className="text-amber-500 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-amber-600 font-medium">Seu cashback disponível</p>
                    <p className="text-amber-800 font-bold">{formatCurrency(customer.cashback)}</p>
                  </div>
                </div>
              )}
              <button
                onClick={() => {
                  useCustomerAuth.getState().logout()
                  setProfileOpen(false)
                }}
                className="w-full flex items-center justify-center gap-2 py-3 border border-red-200 text-red-600 rounded-2xl text-sm font-semibold hover:bg-red-50 transition-colors"
              >
                <LogOut size={15} />
                Sair da conta
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <CustomerAuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      <ItemDetailModal item={selectedItem} onClose={() => setSelectedItem(null)} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        restaurantSlug={slug}
        cashbackEnabled={restaurant.cashbackEnabled}
        cashbackRate={restaurant.cashbackRate}
      />
    </div>
  )
}
