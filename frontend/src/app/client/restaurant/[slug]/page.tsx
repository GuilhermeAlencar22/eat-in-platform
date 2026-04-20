'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import {
  ArrowLeft, MapPin, Clock, Megaphone, Tag,
  UtensilsCrossed, CalendarDays, ChevronRight,
  PawPrint, Wind, Accessibility, Car, Star, Package,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { apiClient } from '@/lib/apiClient'
import { PageLoader } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { imgUrl } from '@/lib/api'

interface ActiveEvent {
  id: string
  title: string
  description?: string
  type: 'EVENT' | 'PROMOTION'
  discountType?: 'PERCENTAGE' | 'FIXED' | 'COMBO'
  discountValue?: number
}

interface RestaurantInfo {
  id: string
  name: string
  slug: string
  description?: string
  logo?: string
  coverImage?: string
  address?: string
  phone?: string
  openingHours?: string
  isOpen: boolean
  cuisineType?: string | string[]
  petFriendly: boolean
  smokingArea: boolean
  accessible: boolean
  parkingType?: string
  parkingEase?: string
  events: ActiveEvent[]
}

interface ReviewSummary {
  avg: number | null
  total: number
}

export default function ClientRestaurantPage({ params }: { params: { slug: string } }) {
  const router = useRouter()
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null)
  const [reviews, setReviews] = useState<ReviewSummary>({ avg: null, total: 0 })
  const [loading, setLoading] = useState(true)
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null)

  useEffect(() => {
    const saved = localStorage.getItem(`eatin:active-delivery:${params.slug}`)
    if (!saved) return
    apiClient.get(`/orders/${saved}`).then(({ data }) => {
      if (!['DELIVERED', 'CANCELLED'].includes(data.status)) {
        setActiveOrderId(saved)
      } else {
        localStorage.removeItem(`eatin:active-delivery:${params.slug}`)
      }
    }).catch(() => {})
  }, [params.slug])

  useEffect(() => {
    apiClient.get(`/menu/${params.slug}`).then(({ data }) => {
      setRestaurant(data)
      // Fetch review summary
      apiClient.get(`/reviews/${data.id}`).then(({ data: rv }) => {
        setReviews({ avg: rv.avg, total: rv.total })
      }).catch(() => {})
    }).finally(() => setLoading(false))
  }, [params.slug])

  if (loading) return <PageLoader />
  if (!restaurant) return (
    <div className="min-h-screen flex items-center justify-center text-gray-500 text-sm">
      Restaurante não encontrado
    </div>
  )

  const activeEvents = restaurant.events.filter((e) => e.type === 'EVENT')
  const activePromos = restaurant.events.filter((e) => e.type === 'PROMOTION')

  const parkingLabel =
    restaurant.parkingType === 'valet' ? 'Valet'
    : restaurant.parkingType === 'street' ? 'Na rua'
    : null

  const parkingEaseLabel =
    restaurant.parkingEase === 'easy' ? 'Fácil estacionar'
    : restaurant.parkingEase === 'hard' ? 'Difícil estacionar'
    : null

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Cover */}
      <div className="relative h-60 bg-gray-200">
        {imgUrl(restaurant.coverImage) && (
          <Image src={imgUrl(restaurant.coverImage)!} alt={restaurant.name} fill className="object-cover" priority sizes="100vw" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

        <button
          onClick={() => router.push('/client/dashboard')}
          className="absolute top-4 left-4 w-9 h-9 bg-black/30 backdrop-blur-sm rounded-xl flex items-center justify-center text-white hover:bg-black/50 transition-colors"
        >
          <ArrowLeft size={18} />
        </button>

        <div className="absolute bottom-0 left-0 right-0 p-5 flex items-end gap-3">
          {imgUrl(restaurant.logo) && (
            <div className="relative w-16 h-16 rounded-2xl overflow-hidden border-2 border-white shadow-lg flex-shrink-0 bg-white">
              <Image src={imgUrl(restaurant.logo)!} alt="Logo" fill className="object-cover" sizes="64px" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-white text-2xl font-extrabold leading-tight drop-shadow">{restaurant.name}</h1>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {restaurant.cuisineType && (Array.isArray(restaurant.cuisineType) ? restaurant.cuisineType : [restaurant.cuisineType]).map((c) => (
                <span key={c} className="text-white/80 text-xs font-medium bg-white/15 px-2 py-0.5 rounded-full">
                  {c}
                </span>
              ))}
              {restaurant.address && (
                <span className="text-white/80 text-xs flex items-center gap-1">
                  <MapPin size={10} />{restaurant.address}
                </span>
              )}
              {restaurant.openingHours && (
                <span className="text-white/80 text-xs flex items-center gap-1">
                  <Clock size={10} />{restaurant.openingHours}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 pt-5 space-y-4 pb-10">
        {activeOrderId && (
          <button
            onClick={() => router.push(`/client/restaurant/${params.slug}/pedido/${activeOrderId}`)}
            className="w-full flex items-center gap-3 bg-brand-50 border border-brand-200 rounded-2xl px-4 py-3 text-left hover:bg-brand-100 transition-all"
          >
            <span className="w-2 h-2 bg-brand-500 rounded-full animate-pulse flex-shrink-0" />
            <div className="flex-1">
              <p className="text-brand-800 text-sm font-bold">Você tem um pedido em andamento</p>
              <p className="text-brand-600 text-xs">Toque para acompanhar</p>
            </div>
            <Package size={16} className="text-brand-500 flex-shrink-0" />
          </button>
        )}
        {/* Status + rating row */}
        <div className="flex gap-3">
          <div className={cn(
            'flex-1 flex items-center gap-3 rounded-2xl px-4 py-3 border',
            restaurant.isOpen ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'
          )}>
            <div className={cn(
              'w-2.5 h-2.5 rounded-full flex-shrink-0',
              restaurant.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-red-400'
            )} />
            <div>
              <p className={cn('text-sm font-bold', restaurant.isOpen ? 'text-emerald-800' : 'text-red-800')}>
                {restaurant.isOpen ? 'Aberto agora' : 'Fechado'}
              </p>
              {restaurant.openingHours && (
                <p className={cn('text-xs', restaurant.isOpen ? 'text-emerald-600' : 'text-red-600')}>
                  {restaurant.openingHours}
                </p>
              )}
            </div>
          </div>

          {reviews.avg !== null && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3">
              <Star size={16} className="text-amber-500 fill-amber-500" />
              <div>
                <p className="text-sm font-bold text-amber-800">{reviews.avg.toFixed(1)}</p>
                <p className="text-xs text-amber-600">{reviews.total} avaliações</p>
              </div>
            </div>
          )}
        </div>

        {/* Description */}
        {restaurant.description && (
          <p className="text-sm text-gray-600 leading-relaxed px-1">{restaurant.description}</p>
        )}

        {/* Attributes grid */}
        {(restaurant.petFriendly || restaurant.smokingArea || restaurant.accessible || restaurant.parkingType) && (
          <div>
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide px-1 mb-2">Sobre o local</h2>
            <div className="grid grid-cols-2 gap-2">
              {restaurant.petFriendly && (
                <div className="flex items-center gap-2.5 bg-white border border-gray-100 rounded-2xl px-3 py-2.5">
                  <div className="w-8 h-8 bg-green-50 rounded-xl flex items-center justify-center flex-shrink-0">
                    <PawPrint size={15} className="text-green-600" />
                  </div>
                  <span className="text-xs font-semibold text-gray-700">Pet friendly</span>
                </div>
              )}
              {restaurant.smokingArea && (
                <div className="flex items-center gap-2.5 bg-white border border-gray-100 rounded-2xl px-3 py-2.5">
                  <div className="w-8 h-8 bg-blue-50 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Wind size={15} className="text-blue-500" />
                  </div>
                  <span className="text-xs font-semibold text-gray-700">Área fumantes</span>
                </div>
              )}
              {restaurant.accessible && (
                <div className="flex items-center gap-2.5 bg-white border border-gray-100 rounded-2xl px-3 py-2.5">
                  <div className="w-8 h-8 bg-indigo-50 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Accessibility size={15} className="text-indigo-600" />
                  </div>
                  <span className="text-xs font-semibold text-gray-700">Acessível</span>
                </div>
              )}
              {(parkingLabel || parkingEaseLabel) && (
                <div className="flex items-center gap-2.5 bg-white border border-gray-100 rounded-2xl px-3 py-2.5">
                  <div className="w-8 h-8 bg-gray-50 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Car size={15} className="text-gray-600" />
                  </div>
                  <div>
                    {parkingLabel && <span className="text-xs font-semibold text-gray-700 block">{parkingLabel}</span>}
                    {parkingEaseLabel && <span className="text-xs text-gray-400">{parkingEaseLabel}</span>}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Destaques */}
        {restaurant.events.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide px-1">Destaques de hoje</h2>
            {activeEvents.map((ev) => (
              <div key={ev.id} className="flex items-start gap-3 bg-violet-50 border border-violet-100 rounded-2xl px-4 py-3">
                <div className="w-8 h-8 rounded-xl bg-violet-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Megaphone size={15} className="text-violet-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-violet-800">{ev.title}</p>
                  {ev.description && (
                    <p className="text-xs text-violet-600 mt-0.5 line-clamp-2">{ev.description}</p>
                  )}
                </div>
              </div>
            ))}
            {activePromos.map((promo) => {
              const badge = promo.discountType === 'PERCENTAGE' ? `${promo.discountValue}% off`
                : promo.discountType === 'FIXED' ? `R$ ${promo.discountValue?.toFixed(2)} off`
                : promo.discountType === 'COMBO' ? 'Combo' : null
              return (
                <div key={promo.id} className="flex items-start gap-3 bg-emerald-50 border border-emerald-100 rounded-2xl px-4 py-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Tag size={15} className="text-emerald-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-emerald-800">{promo.title}</p>
                      {badge && <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">{badge}</span>}
                    </div>
                    {promo.description && (
                      <p className="text-xs text-emerald-600 mt-0.5 line-clamp-2">{promo.description}</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Action buttons */}
        <div className="space-y-3 pt-2">
          <button
            onClick={() => router.push(`/client/restaurant/${params.slug}/menu`)}
            className="w-full bg-brand-500 text-white rounded-2xl px-5 py-4 flex items-center justify-between shadow-lg shadow-brand-500/20 hover:bg-brand-600 active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-3">
              <UtensilsCrossed size={20} />
              <span className="font-bold text-base">Ver cardápio</span>
            </div>
            <ChevronRight size={18} className="opacity-70" />
          </button>

          <button
            onClick={() => router.push(`/client/restaurant/${params.slug}/events`)}
            className="w-full bg-white text-gray-800 border border-gray-200 rounded-2xl px-5 py-4 flex items-center justify-between shadow-sm hover:border-gray-300 hover:shadow-md active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-3">
              <CalendarDays size={20} className="text-violet-500" />
              <div className="text-left">
                <span className="font-bold text-base block">Ver eventos</span>
                {activeEvents.length > 0 && (
                  <span className="text-xs text-violet-600 font-medium">
                    {activeEvents.length} evento{activeEvents.length !== 1 ? 's' : ''} ativo{activeEvents.length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </div>
            <ChevronRight size={18} className="text-gray-400" />
          </button>
        </div>
      </div>
    </div>
  )
}
