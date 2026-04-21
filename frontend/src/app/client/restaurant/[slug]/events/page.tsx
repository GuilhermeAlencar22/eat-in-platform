'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { ArrowLeft, Megaphone, Tag, CalendarDays } from 'lucide-react'
import { useRouter, useParams } from 'next/navigation'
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
  startDate?: string
  endDate?: string
}

interface RestaurantInfo {
  id: string
  name: string
  slug: string
  logo?: string
  events: ActiveEvent[]
}

export default function ClientRestaurantEventsPage() {
  const router = useRouter()
  const { slug } = useParams() as { slug: string }
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiClient.get(`/menu/${slug}`).then(({ data }) => {
      setRestaurant(data)
    }).finally(() => setLoading(false))
  }, [slug])

  if (loading) return <PageLoader />
  if (!restaurant) return (
    <div className="min-h-screen flex items-center justify-center text-gray-500 text-sm">
      Restaurante não encontrado
    </div>
  )

  const events = restaurant.events.filter((e) => e.type === 'EVENT')
  const promos = restaurant.events.filter((e) => e.type === 'PROMOTION')

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-3">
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
            <div className="min-w-0">
              <h1 className="font-bold text-gray-900 text-sm truncate">{restaurant.name}</h1>
              <p className="text-xs text-gray-400">Eventos e promoções</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 py-5 space-y-6 pb-10">
        {restaurant.events.length === 0 ? (
          <div className="text-center py-20">
            <CalendarDays size={36} className="text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">Nenhum evento ativo no momento</p>
          </div>
        ) : (
          <>
            {events.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Eventos</h2>
                {events.map((ev) => (
                  <div key={ev.id} className="bg-white border border-violet-100 rounded-2xl p-4 shadow-sm">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center flex-shrink-0">
                        <Megaphone size={18} className="text-violet-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-gray-900">{ev.title}</p>
                        {ev.description && (
                          <p className="text-sm text-gray-500 mt-1 leading-relaxed">{ev.description}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {promos.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wide">Promoções</h2>
                {promos.map((promo) => {
                  const badge = promo.discountType === 'PERCENTAGE' ? `${promo.discountValue}% off`
                    : promo.discountType === 'FIXED' ? `R$ ${promo.discountValue?.toFixed(2)} off`
                    : promo.discountType === 'COMBO' ? 'Combo' : null
                  return (
                    <div key={promo.id} className="bg-white border border-emerald-100 rounded-2xl p-4 shadow-sm">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center flex-shrink-0">
                          <Tag size={18} className="text-emerald-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-bold text-gray-900">{promo.title}</p>
                            {badge && (
                              <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">{badge}</span>
                            )}
                          </div>
                          {promo.description && (
                            <p className="text-sm text-gray-500 mt-1 leading-relaxed">{promo.description}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
