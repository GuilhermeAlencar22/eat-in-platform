'use client'

import { useEffect, useState, useCallback } from 'react'
import { Clock, ChefHat, Package, CheckCircle, RefreshCw } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '@/lib/api'
import { connectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import type { Order, OrderStatus } from '@eatin/shared'
import { useAuthStore } from '@/store/auth'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { formatTime, minutesSince } from '@/lib/utils'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

const COLUMNS: { status: OrderStatus; label: string; icon: typeof Clock; color: string; bg: string; border: string }[] = [
  {
    status: 'PENDING',
    label: 'Novos Pedidos',
    icon: Clock,
    color: 'text-amber-400',
    bg: 'bg-amber-400/10',
    border: 'border-amber-400/20',
  },
  {
    status: 'PREPARING',
    label: 'Preparando',
    icon: ChefHat,
    color: 'text-blue-400',
    bg: 'bg-blue-400/10',
    border: 'border-blue-400/20',
  },
  {
    status: 'READY',
    label: 'Pronto',
    icon: Package,
    color: 'text-emerald-400',
    bg: 'bg-emerald-400/10',
    border: 'border-emerald-400/20',
  },
]

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PENDING: 'PREPARING',
  PREPARING: 'READY',
  READY: 'DELIVERED',
}

const STATUS_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  PENDING: 'Iniciar preparo',
  PREPARING: 'Marcar pronto',
  READY: 'Marcar entregue',
}

export default function KitchenPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const { user } = useAuthStore()

  const fetchOrders = useCallback(async () => {
    try {
      const { data } = await api.get('/kitchen/orders')
      setOrders(data)
    } catch {
      toast.error('Erro ao carregar pedidos')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOrders()

    const socket = connectSocket()
    if (user?.restaurant.id) {
      socket.emit(SOCKET_EVENTS.JOIN_KITCHEN, user.restaurant.id)
    }

    socket.on(SOCKET_EVENTS.ORDER_NEW, (order) => {
      setOrders((prev) => {
        if (prev.find((o) => o.id === order.id)) return prev
        return [order, ...prev]
      })
      toast.success(`Novo pedido #${order.number} — Mesa ${order.table?.number}`, {
        icon: '🔔',
        duration: 5000,
      })
    })

    socket.on(SOCKET_EVENTS.ORDER_STATUS_UPDATED, ({ orderId, status }) => {
      if (status === 'DELIVERED' || status === 'CANCELLED') {
        setOrders((prev) => prev.filter((o) => o.id !== orderId))
      } else {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status } : o))
        )
      }
    })

    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NEW)
      socket.off(SOCKET_EVENTS.ORDER_STATUS_UPDATED)
    }
  }, [fetchOrders, user?.restaurant.id])

  async function advanceStatus(order: Order) {
    const nextStatus = NEXT_STATUS[order.status as OrderStatus]
    if (!nextStatus) return

    setUpdatingId(order.id)
    try {
      await api.patch(`/kitchen/orders/${order.id}/status`, { status: nextStatus })
    } catch {
      toast.error('Erro ao atualizar status')
      fetchOrders()
    } finally {
      setUpdatingId(null)
    }
  }

  const ordersByStatus = (status: OrderStatus) =>
    orders.filter((o) => o.status === status)

  return (
    <RestaurantLayout>
      <div className="flex flex-col h-full bg-gray-50">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h1 className="text-lg font-bold text-white">Cozinha</h1>
            <p className="text-sm text-gray-400">
              {orders.length} {orders.length === 1 ? 'pedido ativo' : 'pedidos ativos'}
            </p>
          </div>
          <button
            onClick={fetchOrders}
            className="w-9 h-9 bg-white/[0.05] rounded-xl flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-all"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        {/* Kanban */}
        <div className="flex-1 overflow-hidden flex gap-4 p-4">
          {COLUMNS.map((col) => {
            const Icon = col.icon
            const colOrders = ordersByStatus(col.status)
            return (
              <div key={col.status} className="flex-1 flex flex-col min-w-0">
                {/* Column header */}
                <div className={cn(
                  'flex items-center gap-2 px-3 py-2.5 rounded-xl mb-3 border',
                  col.bg,
                  col.border
                )}>
                  <Icon size={16} className={col.color} />
                  <span className={cn('font-bold text-sm', col.color)}>{col.label}</span>
                  <span className={cn(
                    'ml-auto w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center',
                    col.bg,
                    col.color,
                    'border',
                    col.border
                  )}>
                    {colOrders.length}
                  </span>
                </div>

                {/* Cards */}
                <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
                  <AnimatePresence mode="popLayout">
                    {colOrders.map((order) => (
                      <KitchenOrderCard
                        key={order.id}
                        order={order}
                        onAdvance={() => advanceStatus(order)}
                        loading={updatingId === order.id}
                        actionLabel={STATUS_ACTION_LABEL[order.status as OrderStatus]}
                      />
                    ))}
                  </AnimatePresence>

                  {colOrders.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-32 rounded-2xl border border-dashed border-white/10">
                      <p className="text-gray-600 text-sm">Vazio</p>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </RestaurantLayout>
  )
}

function KitchenOrderCard({
  order,
  onAdvance,
  loading,
  actionLabel,
}: {
  order: Order
  onAdvance: () => void
  loading: boolean
  actionLabel?: string
}) {
  const elapsed = minutesSince(order.createdAt)
  const isUrgent = elapsed >= 15 && order.status !== 'READY'

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, height: 0 }}
      transition={{ type: 'spring', damping: 20 }}
      className={cn(
        'bg-white border rounded-2xl p-4 flex flex-col gap-3',
        isUrgent ? 'border-red-500/30' : 'border-gray-100'
      )}
    >
      {/* Order meta */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-white font-bold text-base">#{order.number}</span>
            {isUrgent && (
              <span className="bg-red-500/20 text-red-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-red-500/20">
                URGENTE
              </span>
            )}
          </div>
          <span className="text-gray-400 text-xs">
            Mesa {order.table?.number}
            {order.customerName && ` • ${order.customerName}`}
          </span>
        </div>
        <div className={cn(
          'text-xs font-semibold px-2 py-1 rounded-lg',
          elapsed >= 20 ? 'bg-red-500/20 text-red-400' :
          elapsed >= 10 ? 'bg-amber-500/20 text-amber-400' :
          'bg-gray-800 text-gray-400'
        )}>
          {elapsed}min
        </div>
      </div>

      {/* Items */}
      <div className="space-y-1.5">
        {order.items.map((item) => (
          <div key={item.id} className="flex items-start gap-2.5">
            <span className="w-5 h-5 bg-white/10 text-white rounded-lg text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
              {item.quantity}
            </span>
            <div>
              <p className="text-white text-sm font-medium leading-tight">{item.menuItem?.name}</p>
              {item.notes && (
                <p className="text-gray-500 text-xs mt-0.5">⚠ {item.notes}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Notes */}
      {order.notes && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
          <p className="text-amber-400 text-xs font-medium">📝 {order.notes}</p>
        </div>
      )}

      {/* Action */}
      {actionLabel && (
        <button
          onClick={onAdvance}
          disabled={loading}
          className={cn(
            'w-full py-2.5 rounded-xl text-sm font-bold transition-all',
            order.status === 'PENDING' && 'bg-blue-500 hover:bg-blue-600 text-white',
            order.status === 'PREPARING' && 'bg-emerald-500 hover:bg-emerald-600 text-white',
            order.status === 'READY' && 'bg-gray-700 hover:bg-gray-600 text-white',
            loading && 'opacity-50 cursor-not-allowed'
          )}
        >
          {loading ? '...' : actionLabel}
        </button>
      )}

      <p className="text-gray-600 text-[10px] text-center">
        {formatTime(order.createdAt)}
      </p>
    </motion.div>
  )
}
