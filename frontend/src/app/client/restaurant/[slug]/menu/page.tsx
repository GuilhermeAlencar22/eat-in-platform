'use client'

import { useEffect, useState, useRef, use } from 'react'
import Image from 'next/image'
import { ShoppingBag, ArrowLeft, Tag, Megaphone } from 'lucide-react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { apiClient } from '@/lib/apiClient'
import { useCartStore } from '@/store/cart'
import { MenuItemCard } from '@/components/customer/MenuItemCard'
import { ItemDetailModal } from '@/components/customer/ItemDetailModal'
import { CartDrawer } from '@/components/customer/CartDrawer'
import { PageLoader } from '@/components/ui/Spinner'
import { formatCurrency, cn } from '@/lib/utils'
import { imgUrl } from '@/lib/api'
import type { MenuItem, Category } from '@eatin/shared'

interface ActiveEvent {
  id: string
  title: string
  description?: string
  type: 'EVENT' | 'PROMOTION'
  discountType?: 'PERCENTAGE' | 'FIXED' | 'COMBO'
  discountValue?: number
  items: { menuItemId: string }[]
}

interface RestaurantData {
  id: string
  name: string
  slug: string
  description?: string
  logo?: string
  coverImage?: string
  isOpen: boolean
  categories: (Category & { items: MenuItem[] })[]
  events: ActiveEvent[]
}

function applyPromotions(item: MenuItem, promotions: ActiveEvent[]): number | null {
  let best: number | null = null
  for (const promo of promotions) {
    if (promo.type !== 'PROMOTION') continue
    const applies = promo.items.length === 0 || promo.items.some((ei) => ei.menuItemId === item.id)
    if (!applies) continue
    let discounted = item.price
    if (promo.discountType === 'PERCENTAGE' && promo.discountValue) {
      discounted = item.price * (1 - promo.discountValue / 100)
    } else if (promo.discountType === 'FIXED' && promo.discountValue) {
      discounted = Math.max(0, item.price - promo.discountValue)
    }
    if (best === null || discounted < best) best = discounted
  }
  return best
}

export default function ClientRestaurantMenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params)
  const router = useRouter()
  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState('')
  const [selectedItem, setSelectedItem] = useState<{ item: MenuItem; effectivePrice?: number } | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({})
  const cartCount = useCartStore((s) => s.itemCount())
  const cartTotal = useCartStore((s) => s.total())
  const setContext = useCartStore((s) => s.setContext)

  useEffect(() => {
    apiClient.get(`/menu/${slug}`).then(({ data }) => {
      setRestaurant(data)
      setContext(data.id, '')
      if (data.categories?.[0]) setActiveCategory(data.categories[0].id)
    }).finally(() => setLoading(false))
  }, [slug, setContext])

  useEffect(() => {
    function onScroll() {
      if (!restaurant) return
      for (const cat of [...restaurant.categories].reverse()) {
        const el = sectionRefs.current[cat.id]
        if (el && el.getBoundingClientRect().top <= 160) { setActiveCategory(cat.id); break }
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [restaurant])

  function scrollToCategory(id: string) {
    setActiveCategory(id)
    const el = sectionRefs.current[id]
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 130, behavior: 'smooth' })
  }

  if (loading) return <PageLoader />
  if (!restaurant) return (
    <div className="min-h-screen flex items-center justify-center text-gray-500 text-sm">
      Restaurante não encontrado
    </div>
  )

  const promotions = restaurant.events.filter((e) => e.type === 'PROMOTION')

  return (
    <div className="min-h-screen bg-gray-50 pb-32">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white border-b border-gray-100 shadow-sm">
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            onClick={() => router.push(`/client/restaurant/${slug}`)}
            className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-100 transition-colors text-gray-600"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {imgUrl(restaurant.logo) && (
              <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-gray-200 flex-shrink-0 bg-white">
                <Image src={imgUrl(restaurant.logo)!} alt="Logo" fill className="object-cover" sizes="32px" />
              </div>
            )}
            <h1 className="font-bold text-gray-900 text-sm truncate">{restaurant.name}</h1>
          </div>
          <span className={cn(
            'text-xs font-bold px-2.5 py-1 rounded-full flex-shrink-0',
            restaurant.isOpen ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
          )}>
            {restaurant.isOpen ? 'Aberto' : 'Fechado'}
          </span>
        </div>

        {/* Active promotions banner */}
        {promotions.length > 0 && (
          <div className="px-4 pb-2 flex gap-2 overflow-x-auto scrollbar-hide">
            {promotions.map((p) => {
              const badge = p.discountType === 'PERCENTAGE' ? `${p.discountValue}% off`
                : p.discountType === 'FIXED' ? `R$ ${p.discountValue?.toFixed(2)} off`
                : p.discountType === 'COMBO' ? 'Combo' : null
              return (
                <div key={p.id} className="flex-shrink-0 flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-1.5">
                  <Tag size={11} className="text-emerald-600" />
                  <span className="text-xs font-semibold text-emerald-800 whitespace-nowrap">{p.title}</span>
                  {badge && <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">{badge}</span>}
                </div>
              )
            })}
          </div>
        )}

        {/* Category nav */}
        <div className="flex gap-1 px-4 py-2.5 overflow-x-auto scrollbar-hide border-t border-gray-100">
          {restaurant.categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => scrollToCategory(cat.id)}
              className={cn(
                'flex-shrink-0 px-4 py-2 rounded-xl text-sm font-semibold transition-all',
                activeCategory === cat.id ? 'bg-brand-500 text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Menu */}
      <div className="max-w-xl mx-auto px-4 pt-4 space-y-8">
        {restaurant.categories.map((cat) => (
          <section key={cat.id} ref={(el) => { sectionRefs.current[cat.id] = el }}>
            <h2 className="text-lg font-extrabold text-gray-900 mb-3 px-1">{cat.name}</h2>
            <div className="space-y-3">
              {cat.items.map((item) => {
                const dp = applyPromotions(item, restaurant.events)
                return (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    discountedPrice={dp}
                    onSelect={(i) => setSelectedItem({ item: i, effectivePrice: dp ?? undefined })}
                  />
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Cart FAB */}
      {cartCount > 0 && (
        <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-4 right-4 max-w-md mx-auto z-30">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full bg-brand-500 text-white rounded-2xl px-5 py-4 flex items-center justify-between shadow-xl shadow-brand-500/30 hover:bg-brand-600 active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="relative">
                <ShoppingBag size={20} />
                <span className="absolute -top-2 -right-2 w-4 h-4 bg-white text-brand-600 rounded-full text-[10px] font-bold flex items-center justify-center">{cartCount}</span>
              </div>
              <span className="font-bold text-base">Ver carrinho</span>
            </div>
            <span className="font-bold text-base">{formatCurrency(cartTotal)}</span>
          </button>
        </motion.div>
      )}

      <ItemDetailModal item={selectedItem} onClose={() => setSelectedItem(null)} />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} restaurantSlug={slug} />
    </div>
  )
}
