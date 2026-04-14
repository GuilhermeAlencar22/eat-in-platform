'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Coins, Receipt, User, LogOut } from 'lucide-react'
import { motion } from 'framer-motion'
import { api } from '@/lib/api'
import { useCustomerAuth } from '@/store/customerAuth'
import { CustomerAuthModal } from '@/components/customer/CustomerAuthModal'
import { PageLoader } from '@/components/ui/Spinner'
import { formatCurrency, formatTime } from '@/lib/utils'
import { cn } from '@/lib/utils'
import type { OrderStatus } from '@eatin/shared'

interface CustomerWithOrders {
  id: string
  name: string
  email: string
  cashback: number
  orders: Array<{
    id: string
    number: number
    status: OrderStatus
    total: number
    cashbackUsed: number
    cashbackEarned: number
    createdAt: string
    table?: { label?: string; number: number }
    items: Array<{ quantity: number; menuItem?: { name: string } }>
  }>
}

const STATUS_LABEL: Record<OrderStatus, { label: string; color: string }> = {
  PENDING: { label: 'Aguardando', color: 'text-amber-600 bg-amber-50' },
  PREPARING: { label: 'Preparando', color: 'text-blue-600 bg-blue-50' },
  READY: { label: 'Pronto', color: 'text-emerald-600 bg-emerald-50' },
  DELIVERED: { label: 'Entregue', color: 'text-gray-600 bg-gray-100' },
  CANCELLED: { label: 'Cancelado', color: 'text-red-600 bg-red-50' },
}

export default function CustomerAccountPage() {
  const params = useParams()
  const slug = params.slug as string

  const { customer, token, isAuthenticated, logout, updateCashback } = useCustomerAuth()
  const [data, setData] = useState<CustomerWithOrders | null>(null)
  const [loading, setLoading] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const router = useRouter()

  useEffect(() => {
    if (!isAuthenticated() || !token) {
      setLoading(false)
      setAuthOpen(true)
      return
    }

    api.get('/customer/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(({ data }) => {
        setData(data)
        updateCashback(data.cashback)
      })
      .catch(() => logout())
      .finally(() => setLoading(false))
  }, [isAuthenticated, token, logout, updateCashback])

  if (loading) return <PageLoader />

  if (!isAuthenticated()) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-16 h-16 bg-brand-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <User size={28} className="text-brand-500" />
        </div>

        <h2 className="text-xl font-bold text-gray-900 mb-2">Minha conta</h2>
        <p className="text-gray-500 text-sm mb-6">
          Entre para ver seu cashback e histórico de pedidos
        </p>

        <button
          onClick={() => setAuthOpen(true)}
          className="bg-brand-500 text-white font-semibold px-6 py-3 rounded-2xl text-sm"
        >
          Entrar ou criar conta
        </button>

        <Link href={`/menu/${slug}`} className="mt-4 text-sm text-gray-400">
          ← Voltar ao menu
        </Link>

        <CustomerAuthModal
          open={authOpen}
          onClose={() => {
            setAuthOpen(false)
            if (isAuthenticated()) router.refresh()
          }}
        />
      </div>
    )
  }

  const totalOrders = data?.orders.length ?? 0
  const totalSpent = data?.orders.reduce((s, o) => s + o.total, 0) ?? 0

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Header */}
      <div className="bg-brand-500 px-4 pt-safe-top pb-6">
        <div className="flex items-center gap-3 pt-4 pb-2">
          <Link href={`/menu/${slug}`} className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
            <ArrowLeft size={16} className="text-white" />
          </Link>

          <div className="flex-1">
            <p className="text-white/80 text-xs">Minha conta</p>
            <p className="text-white font-bold">{data?.name ?? customer?.name}</p>
          </div>

          <button
            onClick={() => {
              logout()
              router.push(`/menu/${slug}`)
            }}
            className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center"
          >
            <LogOut size={14} className="text-white" />
          </button>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 -mt-2 space-y-4">
        {/* Cashback */}
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100"
        >
          <p className="text-sm text-gray-500">Saldo de cashback</p>
          <p className="text-2xl font-bold">{formatCurrency(data?.cashback ?? 0)}</p>
        </motion.div>

        {/* Orders */}
        {data?.orders.map((order) => (
          <Link
            key={order.id}
            href={`/menu/${slug}/pedido/${order.id}`}
            className="block bg-white p-4 rounded-2xl border"
          >
            <p className="font-bold">Pedido #{order.number}</p>
            <p className="text-xs text-gray-400">
              {formatTime(order.createdAt)}
            </p>
          </Link>
        ))}
      </div>
    </div>
  )
}