'use client'

import { useEffect, useState, useCallback } from 'react'
import { Clock, ChefHat, Package, CheckCircle2, RefreshCw, MapPin, Truck, BellRing, X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '@/lib/api'
import { connectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import type { Order, OrderStatus, WaiterCall } from '@eatin/shared'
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
  {
    status: 'DELIVERED',
    label: 'Entregue',
    icon: CheckCircle2,
    color: 'text-gray-400',
    bg: 'bg-gray-100',
    border: 'border-gray-200',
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

const WAITER_CALL_TYPE_LABEL: Record<string, string> = {
  GENERAL: 'Chamada geral',
  BILL: 'Pedir conta',
  HELP: 'Precisa de ajuda',
}

export default function KitchenPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [waiterCalls, setWaiterCalls] = useState<WaiterCall[]>([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [updatingCallId, setUpdatingCallId] = useState<string | null>(null)
  const { user } = useAuthStore()

  const fetchOrders = useCallback(async () => {
    try {
      const [ordersRes, callsRes] = await Promise.all([
        api.get('/kitchen/orders'),
        api.get('/kitchen/waiter-calls'),
      ])
      setOrders(ordersRes.data)
      setWaiterCalls(callsRes.data)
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

    socket.on(SOCKET_EVENTS.ORDER_STATUS_UPDATED, ({ orderId, status, order: updatedOrder }) => {
      if (status === 'CANCELLED') {
        setOrders((prev) => prev.filter((o) => o.id !== orderId))
      } else {
        setOrders((prev) => {
          const exists = prev.find((o) => o.id === orderId)
          if (exists) return prev.map((o) => (o.id === orderId ? { ...o, status } : o))
          if (updatedOrder) return [updatedOrder, ...prev]
          return prev
        })
      }
    })

    socket.on(SOCKET_EVENTS.CALL_WAITER, (payload) => {
      setWaiterCalls((prev) => {
        if (prev.find((c) => c.id === payload.callId)) return prev
        const newCall: WaiterCall = {
          id: payload.callId,
          tableId: payload.tableId,
          tableNumber: payload.tableNumber,
          tableLabel: payload.tableLabel ?? null,
          type: payload.type,
          status: payload.status,
          createdAt: payload.createdAt,
          updatedAt: payload.createdAt,
        }
        return [newCall, ...prev]
      })
      toast(`Mesa ${payload.tableNumber} chamou o garçom`, { icon: '🔔', duration: 6000 })
    })

    socket.on(SOCKET_EVENTS.WAITER_CALL_STATUS, ({ callId, status }) => {
      if (status === 'RESOLVED' || status === 'CANCELLED') {
        setWaiterCalls((prev) => prev.filter((c) => c.id !== callId))
      } else {
        setWaiterCalls((prev) => prev.map((c) => c.id === callId ? { ...c, status } : c))
      }
    })

    socket.on(SOCKET_EVENTS.WAITER_CALL_CANCELLED, ({ callId }) => {
      setWaiterCalls((prev) => prev.filter((c) => c.id !== callId))
    })

    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NEW)
      socket.off(SOCKET_EVENTS.ORDER_STATUS_UPDATED)
      socket.off(SOCKET_EVENTS.CALL_WAITER)
      socket.off(SOCKET_EVENTS.WAITER_CALL_STATUS)
      socket.off(SOCKET_EVENTS.WAITER_CALL_CANCELLED)
    }
  }, [fetchOrders, user?.restaurant.id])

  async function updateWaiterCall(callId: string, status: 'IN_PROGRESS' | 'RESOLVED') {
    setUpdatingCallId(callId)
    try {
      await api.patch(`/kitchen/waiter-calls/${callId}`, { status })
    } catch {
      toast.error('Erro ao atualizar chamada')
      fetchOrders()
    } finally {
      setUpdatingCallId(null)
    }
  }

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

  async function markPaid(order: Order) {
    setUpdatingId(order.id)
    try {
      await api.patch(`/kitchen/orders/${order.id}/mark-paid`, { method: 'CASH' })
      toast.success(`Pedido #${order.number} marcado como pago`)
    } catch {
      toast.error('Erro ao registrar pagamento')
      fetchOrders()
    } finally {
      setUpdatingId(null)
    }
  }

  const ordersByStatus = (status: OrderStatus) =>
    orders
      .filter((o) => o.status === status)
      .sort((a, b) => {
        const tA = new Date(a.createdAt).getTime()
        const tB = new Date(b.createdAt).getTime()
        // Delivered: most recent first. Active: oldest first (FIFO queue)
        return status === 'DELIVERED' ? tB - tA : tA - tB
      })

  return (
    <RestaurantLayout>
      <div className="flex flex-col h-full bg-gray-50">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Cozinha</h1>
            <p className="text-sm text-gray-400">
              {orders.length} {orders.length === 1 ? 'pedido ativo' : 'pedidos ativos'}
            </p>
          </div>
          <button
            onClick={fetchOrders}
            className="w-9 h-9 bg-gray-100 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-200 transition-all"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        {/* Waiter Calls */}
        <AnimatePresence>
          {waiterCalls.length > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-b border-amber-100 bg-amber-50/60 px-4 py-3 flex-shrink-0 overflow-hidden"
            >
              <div className="flex items-center gap-2 mb-2">
                <BellRing size={14} className="text-amber-500" />
                <span className="text-amber-700 font-bold text-sm">Chamadas de Garçom</span>
                <span className="ml-auto bg-amber-200 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {waiterCalls.length}
                </span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <AnimatePresence mode="popLayout">
                  {waiterCalls.map((call) => (
                    <motion.div
                      key={call.id}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className={cn(
                        'flex-shrink-0 bg-white border rounded-xl px-3 py-2.5 min-w-[160px] flex flex-col gap-1.5',
                        call.status === 'IN_PROGRESS' ? 'border-blue-300' : 'border-amber-300'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-900 text-sm">
                          Mesa {call.tableNumber}{call.tableLabel ? ` · ${call.tableLabel}` : ''}
                        </span>
                        <span className={cn(
                          'text-[10px] font-bold px-1.5 py-0.5 rounded-full',
                          call.status === 'IN_PROGRESS'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-amber-100 text-amber-700'
                        )}>
                          {call.status === 'IN_PROGRESS' ? 'Em atendimento' : 'Pendente'}
                        </span>
                      </div>
                      <p className="text-gray-500 text-xs">{WAITER_CALL_TYPE_LABEL[call.type] ?? call.type}</p>
                      <p className="text-gray-400 text-[10px]">{formatTime(call.createdAt)}</p>
                      <div className="flex gap-1.5 mt-0.5">
                        {call.status === 'PENDING' && (
                          <button
                            onClick={() => updateWaiterCall(call.id, 'IN_PROGRESS')}
                            disabled={updatingCallId === call.id}
                            className="flex-1 py-1 bg-blue-500 hover:bg-blue-600 text-white text-[11px] font-bold rounded-lg transition-colors disabled:opacity-50"
                          >
                            {updatingCallId === call.id ? '...' : 'Atender'}
                          </button>
                        )}
                        <button
                          onClick={() => updateWaiterCall(call.id, 'RESOLVED')}
                          disabled={updatingCallId === call.id}
                          className="flex-1 py-1 bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold rounded-lg transition-colors disabled:opacity-50"
                        >
                          {updatingCallId === call.id ? '...' : 'Finalizar'}
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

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
                        onMarkPaid={() => markPaid(order)}
                        loading={updatingId === order.id}
                        actionLabel={STATUS_ACTION_LABEL[order.status as OrderStatus]}
                      />
                    ))}
                  </AnimatePresence>

                  {colOrders.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-32 rounded-2xl border border-dashed border-gray-200">
                      <p className="text-gray-400 text-sm">Vazio</p>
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
  onMarkPaid,
}: {
  order: Order
  onAdvance: () => void
  loading: boolean
  actionLabel?: string
  onMarkPaid?: () => void
}) {
  const elapsed = minutesSince(order.createdAt)
  const isDelivered = order.status === 'DELIVERED'
  const isUrgent = elapsed >= 15 && !isDelivered
  const isDeliveryUnpaid = order.orderType === 'DELIVERY' && (order as any).paymentStatus !== 'PAID' && order.status === 'READY'

  const deliveredMinsAgo = isDelivered ? minutesSince((order as any).updatedAt ?? order.createdAt) : 0
  const deliveredLabel = deliveredMinsAgo < 60
    ? `há ${deliveredMinsAgo}min`
    : `há ${Math.floor(deliveredMinsAgo / 60)}h${deliveredMinsAgo % 60 > 0 ? `${deliveredMinsAgo % 60}min` : ''}`

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, height: 0 }}
      transition={{ type: 'spring', damping: 20 }}
      className={cn(
        'bg-white border rounded-2xl p-4 flex flex-col gap-3',
        isDelivered ? 'border-gray-100 opacity-60' :
        isUrgent ? 'border-red-500/30' : 'border-gray-100'
      )}
    >
      {/* Order meta */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-gray-900 font-bold text-base">#{order.number}</span>
            {isUrgent && (
              <span className="bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full border border-red-200">
                URGENTE
              </span>
            )}
          </div>
              <span className="text-gray-500 text-xs">
            {order.orderType === 'DELIVERY' ? (
              <span className="flex items-center gap-1">
                <Truck size={10} className="text-blue-400" />
                {order.customerName ?? 'Delivery'}
              </span>
            ) : (
              <>Mesa {order.table?.number}{order.customerName && ` • ${order.customerName}`}</>
            )}
          </span>
        </div>
        <div className={cn(
          'text-xs font-semibold px-2 py-1 rounded-lg',
          isDelivered ? 'bg-gray-100 text-gray-400' :
          elapsed >= 20 ? 'bg-red-100 text-red-600' :
          elapsed >= 10 ? 'bg-amber-100 text-amber-600' :
          'bg-gray-100 text-gray-500'
        )}>
          {isDelivered ? deliveredLabel : `${elapsed}min`}
        </div>
      </div>

      {/* Items */}
      <div className="space-y-1.5">
        {order.items.map((item) => (
          <div key={item.id} className="flex items-start gap-2.5">
            <span className="w-5 h-5 bg-brand-100 text-brand-700 rounded-lg text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
              {item.quantity}
            </span>
            <div>
              <p className="text-gray-900 text-sm font-medium leading-tight">{item.menuItem?.name}</p>
              {item.notes && (
                <p className="text-gray-500 text-xs mt-0.5">⚠ {item.notes}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Notes */}
      {order.notes && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          <p className="text-amber-700 text-xs font-medium">📝 {order.notes}</p>
        </div>
      )}

      {/* Delivery address — shown when READY for delivery orders */}
      {order.orderType === 'DELIVERY' && order.status === 'READY' && (order as any).deliveryStreet && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 space-y-0.5">
          <div className="flex items-center gap-1.5 mb-1">
            <MapPin size={12} className="text-blue-500" />
            <span className="text-blue-700 text-xs font-bold">Endereço de entrega</span>
          </div>
          <p className="text-blue-800 text-xs">
            {(order as any).deliveryStreet}, {(order as any).deliveryNumber}
            {(order as any).deliveryComplement && ` — ${(order as any).deliveryComplement}`}
          </p>
          <p className="text-blue-600 text-xs">CEP {(order as any).deliveryZipCode}</p>
          {(order as any).deliveryReference && (
            <p className="text-blue-500 text-xs">Ref: {(order as any).deliveryReference}</p>
          )}
        </div>
      )}

      {/* Action */}
      {isDeliveryUnpaid && onMarkPaid && (
        <button
          onClick={onMarkPaid}
          disabled={loading}
          className="w-full py-2.5 rounded-xl text-sm font-bold bg-amber-500 hover:bg-amber-600 text-white transition-all disabled:opacity-50"
        >
          {loading ? '...' : 'Registrar pagamento'}
        </button>
      )}
      {actionLabel && !isDeliveryUnpaid && (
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

      <p className="text-gray-400 text-[10px] text-center">
        {formatTime(order.createdAt)}
      </p>
    </motion.div>
  )
}
