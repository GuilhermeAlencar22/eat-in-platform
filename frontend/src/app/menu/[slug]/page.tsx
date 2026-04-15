'use client'

import { useState, useEffect, useRef } from 'react'
import Image from 'next/image'
import { ShoppingBag, MapPin, Clock, Megaphone, Tag, User, Coins } from 'lucide-react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, imgUrl } from '@/lib/api'
import { useCartStore } from '@/store/cart'
import { useCustomerAuth } from '@/store/customerAuth'
import { MenuItemCard } from '@/components/customer/MenuItemCard'
import { ItemDetailModal } from '@/components/customer/ItemDetailModal'
import { CartDrawer } from '@/components/customer/CartDrawer'
import { PageLoader } from '@/components/ui/Spinner'
import type { Restaurant, MenuItem, Category } from '@eatin/shared'
import { formatCurrency } from '@/lib/utils'
import { cn } from '@/lib/utils'

interface MenuPageProps {
  params: { slug: string }
  searchParams: { table?: string }
}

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
  for (const ev of events) {
    if (ev.type !== 'PROMOTION' || !ev.discountValue) continue
    const appliesToAll = !ev.items || ev.items.length === 0
    const applies = appliesToAll || ev.items!.some((i) => i.menuItemId === itemId)
    if (!applies) continue
    if (ev.discountType === 'PERCENTAGE') {
      return { finalPrice: price * (1 - ev.discountValue / 100), originalPrice: price }
    }
    if (ev.discountType === 'FIXED') {
      return { finalPrice: Math.max(0, price - ev.discountValue), originalPrice: price }
    }
  }
  return { finalPrice: price, originalPrice: null }
}

interface RestaurantWithMenu extends Restaurant {
  categories: (Category & { items: MenuItem[] })[]
  events: ActiveEvent[]
}

export default function MenuPage({ params, searchParams }: MenuPageProps) {
  const [restaurant, setRestaurant] = useState<RestaurantWithMenu | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState<string>('')
  const [selectedItem, setSelectedItem] = useState<{ item: MenuItem; effectivePrice?: number } | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({})
  const cartCount = useCartStore((s) => s.itemCount())
  const cartTotal = useCartStore((s) => s.total())
  const setContext = useCartStore((s) => s.setContext)
  const { customer, isAuthenticated } = useCustomerAuth()
  const router = useRouter()

  useEffect(() => {
    api.get(`/menu/${params.slug}`).then(({ data }) => {
      setRestaurant(data)
      if (data.categories?.[0]) setActiveCategory(data.categories[0].id)

      // Support ?table=ID QR code format — resolve table and set context
      if (searchParams.table && data.id) {
        api.get(`/menu/${params.slug}/table/${searchParams.table}`)
          .then(({ data: tableData }) => {
            setContext(tableData.restaurant.id, tableData.id)

            // Try to recover active comanda for this table
            const tableId = tableData.id
            const savedOrderId = localStorage.getItem(`eatin:active-order:${tableId}`)

            // First try by saved orderId (fastest)
            const tryRecover = savedOrderId
              ? api.get(`/orders/${savedOrderId}`).then(({ data: order }) => {
                  const inactive = ['DELIVERED', 'CANCELLED']
                  const isPaid = !!order.payment
                  if (!inactive.includes(order.status) && !isPaid) return order
                  return null
                }).catch(() => null)
              : Promise.resolve(null)

            tryRecover.then((order) => {
              if (order) {
                router.replace(`/menu/${params.slug}/pedido/${order.id}`)
                return
              }
              // Fallback: query backend for active order by tableId
              api.get(`/orders/active?tableId=${tableId}`)
                .then(({ data: activeOrder }) => {
                  // Save recovered orderId for future tab closures
                  localStorage.setItem(`eatin:active-order:${tableId}`, activeOrder.id)
                  router.replace(`/menu/${params.slug}/pedido/${activeOrder.id}`)
                })
                .catch(() => { /* no active order — stay on menu */ })
            })
          })
          .catch(() => { /* ignore — user can still browse menu */ })
      }
    }).finally(() => setLoading(false))
  }, [params.slug, searchParams.table, setContext, router])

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

  if (loading) return <PageLoader />
  if (!restaurant) return (
    <div className="min-h-screen flex items-center justify-center text-gray-500">
      Restaurante não encontrado
    </div>
  )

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
          <Link
            href={`/menu/${params.slug}/conta`}
            className="flex items-center gap-1.5 bg-white/20 backdrop-blur-sm text-white px-2.5 py-1 rounded-full text-xs font-semibold hover:bg-white/30 transition-colors"
          >
            {isAuthenticated() ? (
              <>
                <Coins size={11} className="text-amber-300" />
                {formatCurrency(customer!.cashback)}
              </>
            ) : (
              <>
                <User size={11} />
                Entrar
              </>
            )}
          </Link>
          <span className={cn(
            'px-2.5 py-1 rounded-full text-xs font-bold',
            restaurant.isOpen ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
          )}>
            {restaurant.isOpen ? 'Aberto' : 'Fechado'}
          </span>
        </div>
      </div>

      {/* Active events / promotions */}
      {restaurant.events?.length > 0 && (
        <div className="max-w-xl mx-auto px-4 pt-4 space-y-2">
          {restaurant.events.map((ev) => {
            const isPromo = ev.type === 'PROMOTION'
            const discountBadge = ev.discountType === 'PERCENTAGE'
              ? `${ev.discountValue}% off`
              : ev.discountType === 'FIXED'
              ? `R$ ${ev.discountValue?.toFixed(2)} off`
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
                  ? `${badge.discountValue}% off`
                  : badge?.discountType === 'FIXED'
                  ? `R$${badge.discountValue?.toFixed(0)} off`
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

      <ItemDetailModal item={selectedItem} onClose={() => setSelectedItem(null)} />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} restaurantSlug={params.slug} />
    </div>
  )
}
