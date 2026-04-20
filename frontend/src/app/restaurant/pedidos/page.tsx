'use client'

import { useEffect, useState, useCallback } from 'react'
import { Search, RefreshCw, X, ChevronDown, Clock, Receipt, BellRing } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '@/lib/api'
import { connectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import type { Order, OrderStatus } from '@eatin/shared'
import { useAuthStore } from '@/store/auth'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { OrderStatusBadge } from '@/components/customer/OrderStatusBadge'
import { formatCurrency, formatTime, minutesSince } from '@/lib/utils'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

interface WaiterCall {
  callId: string
  orderId: string
  orderNumber: number
  tableNumber: number | null
  status: 'PENDING' | 'ATTENDING' | 'DONE'
}

const STATUS_FILTERS: { value: OrderStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'PENDING', label: 'Aguardando' },
  { value: 'PREPARING', label: 'Preparando' },
  { value: 'READY', label: 'Pronto' },
  { value: 'DELIVERED', label: 'Entregue' },
  { value: 'CANCELLED', label: 'Cancelado' },
]

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL')
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [waiterCalls, setWaiterCalls] = useState<WaiterCall[]>([])
  const { user } = useAuthStore()

  const fetchOrders = useCallback(async () => {
    try {
      const params = statusFilter !== 'ALL' ? `?status=${statusFilter}` : ''
      const { data } = await api.get(`/orders${params}`)
      setOrders(data)
    } catch {
      toast.error('Erro ao carregar pedidos')
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    fetchOrders()

    const socket = connectSocket()
    if (user?.restaurant.id) {
      socket.emit(SOCKET_EVENTS.JOIN_RESTAURANT, user.restaurant.id)
    }

    socket.on(SOCKET_EVENTS.ORDER_NEW, (order) => {
      setOrders((prev) => {
        if (prev.find((o) => o.id === order.id)) return prev
        return [order, ...prev]
      })
    })

    socket.on(SOCKET_EVENTS.ORDER_STATUS_UPDATED, ({ orderId, status, order }) => {
      setOrders((prev) =>
        prev
          .map((o) => (o.id === orderId ? { ...o, ...order, status } : o))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      )
    })

    socket.on(SOCKET_EVENTS.CALL_WAITER, (call: WaiterCall) => {
      toast(`🔔 Mesa ${call.tableNumber} chamando garçom! (Pedido #${call.orderNumber})`, { duration: 6000 })
      setWaiterCalls((prev) => {
        const exists = prev.find((c) => c.callId === call.callId)
        if (exists) return prev.map((c) => c.callId === call.callId ? call : c)
        return [call, ...prev]
      })
    })

    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NEW)
      socket.off(SOCKET_EVENTS.ORDER_STATUS_UPDATED)
      socket.off(SOCKET_EVENTS.CALL_WAITER)
    }
  }, [fetchOrders, user?.restaurant.id])

  async function updateWaiterCall(orderId: string, callId: string, status: WaiterCall['status']) {
    try {
      await api.patch(`/orders/${orderId}/call-waiter/${callId}`, { status })
      setWaiterCalls((prev) =>
        status === 'DONE'
          ? prev.filter((c) => c.callId !== callId)
          : prev.map((c) => c.callId === callId ? { ...c, status } : c)
      )
    } catch {
      toast.error('Erro ao atualizar chamado')
    }
  }

  async function markDeliveryPaid(orderId: string) {
    setUpdatingId(orderId)
    try {
      await api.patch(`/kitchen/orders/${orderId}/mark-paid`, { method: 'CASH' })
      toast.success('Pedido marcado como pago')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao marcar como pago')
    } finally {
      setUpdatingId(null)
    }
  }

  async function updateStatus(orderId: string, status: OrderStatus) {
    setUpdatingId(orderId)
    try {
      await api.patch(`/kitchen/orders/${orderId}/status`, { status })
      toast.success('Status atualizado')
    } catch {
      toast.error('Erro ao atualizar status')
    } finally {
      setUpdatingId(null)
    }
  }

  const filtered = orders
    .filter((o) => {
      const matchesStatus = statusFilter === 'ALL' || o.status === statusFilter
      const matchesSearch =
        !search ||
        String(o.number).includes(search) ||
        String(o.table?.number).includes(search) ||
        (o.customerName?.toLowerCase() ?? '').includes(search.toLowerCase())
      return matchesStatus && matchesSearch
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  return (
    <RestaurantLayout>
      <div className="flex flex-col h-full bg-gray-50">
        {/* Header */}
        <div className="px-6 py-5 border-b border-gray-100 bg-white flex-shrink-0">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-lg font-bold text-gray-900">Pedidos</h1>
              <p className="text-sm text-gray-500">{filtered.length} resultado(s)</p>
            </div>
            <button
              onClick={fetchOrders}
              className="w-9 h-9 bg-gray-100 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-200 transition-all"
            >
              <RefreshCw size={16} />
            </button>
          </div>

          {/* Search */}
          <div className="relative mb-3">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nº, mesa ou cliente..."
              className="w-full bg-gray-50 border border-gray-200 text-gray-900 placeholder-gray-400 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500 transition-all"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
                <X size={14} />
              </button>
            )}
          </div>

          {/* Status filter pills */}
          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => setStatusFilter(f.value)}
                className={cn(
                  'flex-shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all',
                  statusFilter === f.value
                    ? 'bg-brand-500 text-white'
                    : 'bg-gray-100 text-gray-600 hover:text-gray-900 hover:bg-gray-200'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Waiter calls banner */}
        <AnimatePresence>
          {waiterCalls.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="border-b border-amber-100 bg-amber-50 px-4 py-3 space-y-2 flex-shrink-0"
            >
              <p className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                <BellRing size={13} /> Chamados de garçom
              </p>
              {waiterCalls.map((call) => (
                <div key={call.callId} className="flex items-center justify-between bg-white border border-amber-100 rounded-xl px-3 py-2">
                  <span className="text-sm font-semibold text-gray-800">
                    Mesa {call.tableNumber} <span className="text-gray-400 font-normal text-xs">• #{call.orderNumber}</span>
                  </span>
                  <div className="flex gap-1.5">
                    {call.status === 'PENDING' && (
                      <button
                        onClick={() => updateWaiterCall(call.orderId, call.callId, 'ATTENDING')}
                        className="text-xs px-2.5 py-1 bg-blue-500 text-white rounded-lg font-semibold"
                      >
                        Atender
                      </button>
                    )}
                    <button
                      onClick={() => updateWaiterCall(call.orderId, call.callId, 'DONE')}
                      className="text-xs px-2.5 py-1 bg-gray-100 text-gray-600 rounded-lg font-semibold hover:bg-gray-200"
                    >
                      {call.status === 'ATTENDING' ? 'Finalizar' : 'Dispensar'}
                    </button>
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Orders list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-center">
              <Receipt size={36} className="text-gray-700 mb-3" />
              <p className="text-gray-500 font-medium">Nenhum pedido encontrado</p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {filtered.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  expanded={expandedId === order.id}
                  onToggle={() => setExpandedId(expandedId === order.id ? null : order.id)}
                  onStatusChange={updateStatus}
                  onMarkPaid={markDeliveryPaid}
                  updating={updatingId === order.id}
                />
              ))}
            </AnimatePresence>
          )}
        </div>
      </div>
    </RestaurantLayout>
  )
}

function OrderRow({
  order,
  expanded,
  onToggle,
  onStatusChange,
  onMarkPaid,
  updating,
}: {
  order: Order
  expanded: boolean
  onToggle: () => void
  onStatusChange: (id: string, status: OrderStatus) => void
  onMarkPaid: (id: string) => void
  updating: boolean
}) {
  const elapsed = minutesSince(order.createdAt)
  const isActive = ['PENDING', 'PREPARING', 'READY'].includes(order.status)

  const isDelivery = order.orderType === 'DELIVERY'
  const isPaid = (order as any).paymentStatus === 'PAID'

  const AVAILABLE_TRANSITIONS: Partial<Record<OrderStatus, { status: OrderStatus; label: string; color: string }[]>> = {
    PENDING: [
      { status: 'PREPARING', label: 'Iniciar preparo', color: 'bg-blue-500 hover:bg-blue-600' },
      { status: 'CANCELLED', label: 'Cancelar', color: 'bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/20' },
    ],
    PREPARING: [
      { status: 'READY', label: 'Marcar pronto', color: 'bg-emerald-500 hover:bg-emerald-600' },
      { status: 'CANCELLED', label: 'Cancelar', color: 'bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/20' },
    ],
    READY: isDelivery
      ? (isPaid
          ? [{ status: 'DELIVERED', label: 'Marcar entregue', color: 'bg-gray-600 hover:bg-gray-500' }]
          : [] // no transition until paid — use mark-paid button instead
        )
      : [{ status: 'DELIVERED', label: 'Marcar entregue', color: 'bg-gray-600 hover:bg-gray-500' }],
  }

  const transitions = AVAILABLE_TRANSITIONS[order.status as OrderStatus] ?? []

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className={cn(
        'bg-white border rounded-2xl overflow-hidden transition-all',
        isActive ? 'border-brand-200 shadow-sm' : 'border-gray-200'
      )}
    >
      {/* Row header — always visible */}
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-50 transition-colors"
      >
        {/* Order number + urgency */}
        <div className="flex-shrink-0 w-12 text-center">
          <p className="text-gray-900 font-extrabold text-base leading-none">#{order.number}</p>
          {isActive && (
            <p className={cn(
              'text-[10px] font-semibold mt-0.5',
              elapsed >= 20 ? 'text-red-500' : elapsed >= 10 ? 'text-amber-500' : 'text-gray-400'
            )}>
              {elapsed}min
            </p>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {order.orderType === 'DELIVERY' ? (
              <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 text-xs font-bold px-2 py-0.5 rounded-full">
                Delivery
              </span>
            ) : (
              <span className="text-gray-900 font-semibold text-sm">
                Mesa {order.table?.number ?? '—'}
              </span>
            )}
            {order.customerName && (
              <span className="text-gray-500 text-xs">• {order.customerName}</span>
            )}
          </div>
          <p className="text-gray-500 text-xs mt-0.5">
            {order.items.length} item(s) • {formatCurrency(order.total)} • {formatTime(order.createdAt)}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <OrderStatusBadge status={order.status as OrderStatus} />
          {(() => {
            const ps = (order as any).paymentStatus as string | undefined
            if (ps === 'PAID') return (
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">Pago</span>
            )
            if (ps === 'PARTIALLY_PAID') return (
              <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">Parcial</span>
            )
            return null
          })()}
          <ChevronDown
            size={16}
            className={cn('text-gray-500 transition-transform', expanded && 'rotate-180')}
          />
        </div>
      </button>

      {/* Expanded details */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 border-t border-gray-100 pt-4 space-y-4">
              {/* Items */}
              <div className="space-y-2">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-start gap-3">
                    <span className="w-6 h-6 bg-gray-100 rounded-lg text-xs font-bold text-gray-700 flex items-center justify-center flex-shrink-0">
                      {item.quantity}
                    </span>
                    <div className="flex-1">
                      <p className="text-gray-900 text-sm font-medium">{item.menuItem?.name}</p>
                      {item.notes && (
                        <p className="text-gray-500 text-xs mt-0.5">⚠ {item.notes}</p>
                      )}
                    </div>
                    <p className="text-gray-600 text-sm flex-shrink-0">
                      {formatCurrency(item.price * item.quantity)}
                    </p>
                  </div>
                ))}
              </div>

              {order.notes && (
                <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                  <p className="text-amber-400 text-xs">📝 {order.notes}</p>
                </div>
              )}

              {/* Payment info */}
              {(() => {
                const ps = (order as any).paymentStatus as string | undefined
                if (!ps || ps === 'AWAITING_PAYMENT') return null
                const isPaid = ps === 'PAID'
                const isPartial = ps === 'PARTIALLY_PAID'
                return (
                  <div className={cn(
                    'rounded-xl px-3 py-2 flex items-center justify-between',
                    isPaid ? 'bg-emerald-500/10 border border-emerald-500/20' : 'bg-amber-500/10 border border-amber-500/20'
                  )}>
                    <p className={cn('text-xs font-medium', isPaid ? 'text-emerald-400' : 'text-amber-400')}>
                      {isPaid ? 'Pago' : 'Parcialmente pago'}
                    </p>
                    {order.payments?.[0] && (
                      <p className={cn('text-xs font-bold', isPaid ? 'text-emerald-400' : 'text-amber-400')}>
                        {formatCurrency(order.payments[0].amount)}
                        {isPartial && ` / ${formatCurrency(order.total)}`}
                      </p>
                    )}
                  </div>
                )
              })()}

              {/* Actions */}
              <div className="flex gap-2 flex-wrap">
                {/* Delivery: mark as paid button when READY and not yet paid */}
                {isDelivery && order.status === 'READY' && !isPaid && (
                  <button
                    onClick={() => onMarkPaid(order.id)}
                    disabled={updating}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold transition-all bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-50"
                  >
                    {updating ? '...' : 'Marcar como pago'}
                  </button>
                )}
                {transitions.map((t) => (
                  <button
                    key={t.status}
                    onClick={() => onStatusChange(order.id, t.status)}
                    disabled={updating}
                    className={cn(
                      'flex-1 py-2.5 rounded-xl text-sm font-bold transition-all text-white disabled:opacity-50',
                      t.color
                    )}
                  >
                    {updating ? '...' : t.label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
