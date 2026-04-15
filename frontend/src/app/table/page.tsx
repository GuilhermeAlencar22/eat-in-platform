'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Utensils, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'

function TableSimulator() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)

  const restaurantId = searchParams.get('restaurantId')
  // Accept tableNumber=5 or tableId=5 (both as table number for simulation)
  const tableNumber = searchParams.get('tableNumber') ?? searchParams.get('table')

  useEffect(() => {
    if (!restaurantId || !tableNumber) {
      setError('Parâmetros inválidos. Use ?restaurantId=XXX&tableNumber=5')
      return
    }

    api.get('/tables/resolve', { params: { restaurantId, tableNumber } })
      .then(({ data }) => {
        router.replace(`/menu/${data.slug}/mesa/${data.tableId}`)
      })
      .catch(() => {
        setError('Mesa não encontrada. Verifique os parâmetros.')
      })
  }, [restaurantId, tableNumber, router])

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center bg-gray-50">
        <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <Utensils size={28} className="text-red-400" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Erro na simulação</h2>
        <p className="text-gray-500 text-sm max-w-xs">{error}</p>
        <div className="mt-6 bg-gray-100 rounded-xl p-4 text-left text-xs font-mono text-gray-600 w-full max-w-sm">
          <p className="font-bold text-gray-800 mb-2">Uso correto:</p>
          <p>/table?restaurantId=<span className="text-brand-600">RESTAURANT_ID</span>&tableNumber=<span className="text-brand-600">5</span></p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
      <Loader2 size={32} className="animate-spin text-brand-500 mb-4" />
      <p className="text-gray-500 text-sm">Carregando mesa...</p>
    </div>
  )
}

// DEV simulation page: /table?restaurantId=XXX&tableNumber=5
// Resolves restaurantId + tableNumber → /menu/[slug]/mesa/[tableId]
export default function TableSimulatorPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 size={32} className="animate-spin text-brand-500" />
      </div>
    }>
      <TableSimulator />
    </Suspense>
  )
}
