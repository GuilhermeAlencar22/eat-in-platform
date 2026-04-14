'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Utensils, ChevronRight, Clock } from 'lucide-react'
import { api } from '@/lib/api'
import { useCartStore } from '@/store/cart'
import { PageLoader } from '@/components/ui/Spinner'
import { Button } from '@/components/ui/Button'

interface TablePageProps {
  params: { slug: string; tableId: string }
}

export default function TableLandingPage({ params }: TablePageProps) {
  const [table, setTable] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const router = useRouter()
  const setContext = useCartStore((s) => s.setContext)

  useEffect(() => {
    api.get(`/menu/${params.slug}/table/${params.tableId}`)
      .then(({ data }) => {
        setTable(data)
        setContext(data.restaurant.id, data.id)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [params.slug, params.tableId, setContext])

  if (loading) return <PageLoader />

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-6">
        <div className="text-center">
          <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Utensils size={28} className="text-red-400" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Mesa não encontrada</h2>
          <p className="text-gray-500 mt-2">O QR Code pode estar desatualizado.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        {/* Restaurant branding */}
        {table.restaurant.logo && (
          <div className="relative w-20 h-20 mx-auto mb-6 rounded-3xl overflow-hidden border border-gray-100 shadow-lg">
            <Image src={table.restaurant.logo} alt={table.restaurant.name} fill className="object-cover" sizes="80px" />
          </div>
        )}

        <div className="text-center mb-8">
          <p className="text-sm text-brand-500 font-semibold mb-1">Bem-vindo a</p>
          <h1 className="text-3xl font-extrabold text-gray-900">{table.restaurant.name}</h1>
          <div className="inline-flex items-center gap-2 bg-white border border-gray-200 rounded-2xl px-5 py-2.5 mt-4 shadow-sm">
            <Utensils size={16} className="text-brand-500" />
            <span className="font-bold text-gray-800">{table.label ?? `Mesa ${table.number}`}</span>
            <span className="text-gray-400 text-sm">• {table.capacity} lugares</span>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 bg-brand-50 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-brand-600 font-bold text-sm">1</span>
            </div>
            <div>
              <p className="font-semibold text-gray-800">Escolha seus pratos</p>
              <p className="text-sm text-gray-400 mt-0.5">Navegue pelo menu completo</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 bg-brand-50 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-brand-600 font-bold text-sm">2</span>
            </div>
            <div>
              <p className="font-semibold text-gray-800">Confirme seu pedido</p>
              <p className="text-sm text-gray-400 mt-0.5">Revise e envie direto para a cozinha</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 bg-brand-50 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5">
              <Clock size={14} className="text-brand-600" />
            </div>
            <div>
              <p className="font-semibold text-gray-800">Acompanhe em tempo real</p>
              <p className="text-sm text-gray-400 mt-0.5">Veja quando seu pedido fica pronto</p>
            </div>
          </div>
        </div>

        <Link href={`/menu/${params.slug}?table=${params.tableId}`} className="block mt-6">
          <Button className="w-full" size="lg">
            Ver cardápio
            <ChevronRight size={18} />
          </Button>
        </Link>
      </div>
    </div>
  )
}
