'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { Search, MapPin, Clock, LogOut, Utensils, Coins } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import { apiClient } from '@/lib/apiClient'
import { useCustomerAuth } from '@/store/customerAuth'
import { PageLoader } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { imgUrl } from '@/lib/api'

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
}

export default function ClientDashboardPage() {
  const router = useRouter()
  const { customer, isAuthenticated, logout } = useCustomerAuth()
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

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

  useEffect(() => {
    fetchRestaurants()
  }, [fetchRestaurants])

  // Debounced search
  useEffect(() => {
    if (search === '') { fetchRestaurants(); return }
    const t = setTimeout(() => fetchRestaurants(search), 350)
    return () => clearTimeout(t)
  }, [search, fetchRestaurants])

  function handleLogout() {
    logout()
    router.push('/client/login')
  }

  if (!isAuthenticated()) return null
  if (loading) return <PageLoader />

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="font-extrabold text-gray-900 text-lg">Eat In</h1>
            <p className="text-xs text-gray-500">Olá, {customer?.name?.split(' ')[0]}</p>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-all"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Search */}
        <div className="relative mb-6">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar restaurantes..."
            className="w-full bg-white border border-gray-200 rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-sm"
          />
        </div>

        {/* Results */}
        <p className="text-xs text-gray-400 font-medium mb-3 uppercase tracking-wide">
          {restaurants.length} restaurante{restaurants.length !== 1 ? 's' : ''}
        </p>

        {restaurants.length === 0 ? (
          <div className="text-center py-20">
            <Utensils size={36} className="text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">Nenhum restaurante encontrado</p>
          </div>
        ) : (
          <div className="space-y-3">
            {restaurants.map((r) => (
              <button
                key={r.id}
                onClick={() => router.push(`/client/restaurant/${r.slug}`)}
                className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden text-left hover:border-brand-200 hover:shadow-md transition-all active:scale-[0.99]"
              >
                {/* Cover */}
                <div className="relative h-36 bg-gray-100">
                  {imgUrl(r.coverImage) ? (
                    <Image src={imgUrl(r.coverImage)!} alt={r.name} fill className="object-cover" sizes="(max-width: 640px) 100vw, 640px" />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Utensils size={32} className="text-gray-300" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    {r.cashbackEnabled && customer && (
                      <span className="flex items-center gap-1 text-xs font-bold bg-amber-400 text-white px-2.5 py-1 rounded-full">
                        <Coins size={10} />
                        {formatCurrency(customer.cashback)}
                      </span>
                    )}
                    <span className={cn(
                      'text-xs font-bold px-2.5 py-1 rounded-full',
                      r.isOpen ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
                    )}>
                      {r.isOpen ? 'Aberto' : 'Fechado'}
                    </span>
                  </div>
                  {imgUrl(r.logo) && (
                    <div className="absolute bottom-3 left-3 w-10 h-10 rounded-xl overflow-hidden border-2 border-white shadow bg-white">
                      <Image src={imgUrl(r.logo)!} alt="logo" fill className="object-cover" sizes="40px" />
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="p-4">
                  <h2 className="font-bold text-gray-900">{r.name}</h2>
                  {r.description && (
                    <p className="text-sm text-gray-500 mt-0.5 line-clamp-1">{r.description}</p>
                  )}
                  <div className="flex items-center gap-4 mt-2">
                    {r.address && (
                      <span className="flex items-center gap-1 text-xs text-gray-400">
                        <MapPin size={11} />
                        {r.address}
                      </span>
                    )}
                    {r.openingHours && (
                      <span className="flex items-center gap-1 text-xs text-gray-400">
                        <Clock size={11} />
                        {r.openingHours}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
