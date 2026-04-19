'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { CheckCircle, Clock, ChefHat, Package, ArrowLeft, CreditCard, BellRing, Loader2, Receipt, ChevronRight } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '@/lib/api'
import { connectSocket, disconnectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import type { Order, OrderStatus } from '@eatin/shared'
import { formatCurrency, formatTime, minutesSince } from '@/lib/utils'
import { OrderStatusBadge } from '@/components/customer/OrderStatusBadge'
import { PaymentModal } from '@/components/customer/PaymentModal'
import { ReviewModal } from '@/components/customer/ReviewModal'
import { PageLoader } from '@/components/ui/Spinner'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

interface OrderPageProps {
  params: { slug: string; orderId: string }
}

const STATUS_STEPS: OrderStatus[] = ['PENDING', 'PREPARING', 'READY', 'DELIVERED']

const STEP_INFO = {
  PENDING: { icon: Clock, label: 'Pedido recebido', desc: 'Aguardando confirmação da cozinha' },
  PREPARING: { icon: ChefHat, label: 'Preparando', desc: 'A cozinha está preparando seu pedido' },
  READY: { icon: Package, label: 'Pronto!', desc: 'Seu pedido está pronto para retirada' },
  DELIVERED: { icon: CheckCircle, label: 'Entregue', desc: 'Bom apetite!' },
}

export default function OrderPage({ params }: OrderPageProps) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [justUpdated, setJustUpdated] = useState(false)
  const [callingWaiter, setCallingWaiter] = useState(false)
  const [waiterCallStatus, setWaiterCallStatus] = useState<'idle' | 'PENDING' | 'ATTENDING' | 'DONE'>('idle')

  async function callWaiter() {
    if (!order || waiterCallStatus === 'PENDING' || waiterCallStatus === 'ATTENDING') return
    setCallingWaiter(true)
    try {
      await api.post(`/orders/${order.id}/call-waiter`)
      setWaiterCallStatus('PENDING')
    } catch {
      // silently ignore
    } finally {
      setCallingWaiter(false)
    }
  }

  const fetchOrder = useCallback(async () => {
    try {
      const { data } = await api.get(`/orders/${params.orderId}`)
      setOrder(data)
    } catch {
      // silently fail - order might not exist
    }
  }, [params.orderId])

  useEffect(() => {
    fetchOrder().finally(() => setLoading(false))

    const socket = connectSocket()

    if (order?.tableId) {
      socket.emit(SOCKET_EVENTS.JOIN_TABLE, {
        restaurantId: order.restaurantId,
        tableId: order.tableId,
      })
    }

    socket.on(SOCKET_EVENTS.TABLE_ORDER_UPDATE, (updatedOrder) => {
      if (updatedOrder.id === params.orderId) {
        setOrder(updatedOrder)
        setJustUpdated(true)
        setTimeout(() => setJustUpdated(false), 3000)
      }
    })

    socket.on(SOCKET_EVENTS.TABLE_ORDER_READY, (readyOrder) => {
      if (readyOrder.id === params.orderId) {
        setOrder(readyOrder)
      }
    })

    socket.on(SOCKET_EVENTS.WAITER_CALL_STATUS, ({ orderId, status }) => {
      if (orderId === params.orderId) {
        setWaiterCallStatus(status)
        if (status === 'DONE') setTimeout(() => setWaiterCallStatus('idle'), 4000)
      }
    })

    return () => {
      socket.off(SOCKET_EVENTS.TABLE_ORDER_UPDATE)
      socket.off(SOCKET_EVENTS.TABLE_ORDER_READY)
      socket.off(SOCKET_EVENTS.WAITER_CALL_STATUS)
    }
  }, [fetchOrder, params.orderId, order?.tableId, order?.restaurantId])

  // Re-join socket after order loads
  useEffect(() => {
    if (!order) return
    const socket = connectSocket()
    socket.emit(SOCKET_EVENTS.JOIN_TABLE, {
      restaurantId: order.restaurantId,
      tableId: order.tableId,
    })
  }, [order?.tableId, order?.restaurantId])

  if (loading) return <PageLoader />

  if (!order) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="text-gray-500">Pedido não encontrado</p>
        <Link href={`/menu/${params.slug}`} className="mt-4 text-brand-500 font-semibold">
          Voltar ao menu
        </Link>
      </div>
    )
  }

  const currentStepIndex = STATUS_STEPS.indexOf(order.status as OrderStatus)
  const isCancelled = order.status === 'CANCELLED'
  const paymentStatus = (order as any).paymentStatus as string | undefined
  const isPaid = paymentStatus === 'PAID'
  const isPartiallyPaid = paymentStatus === 'PARTIALLY_PAID'
  const canPay = paymentStatus !== 'PAID' && !isCancelled
  const isDelivered = order.status === 'DELIVERED'
  const tip = (order as any).tip as number | undefined
  // Show review prompt when delivered + paid + not yet reviewed
  const canReview = isDelivered && isPaid && !(order as any).review

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Header */}
      <div className={cn(
        'px-4 pt-safe-top pb-6 transition-colors',
        order.status === 'READY' ? 'bg-emerald-500' : 'bg-brand-500'
      )}>
        <div className="flex items-center gap-3 pt-4 pb-4">
          <Link href={order.tableId ? `/menu/${params.slug}?table=${order.tableId}` : `/menu/${params.slug}`} className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
            <ArrowLeft size={16} className="text-white" />
          </Link>
          <div>
            <p className="text-white/80 text-xs font-medium">Pedido #{order.number}</p>
            <p className="text-white font-bold">
              {order.table?.label ?? `Mesa ${order.table?.number}`}
            </p>
          </div>
          <div className="ml-auto">
            <OrderStatusBadge status={order.status as OrderStatus} className="bg-white/20 text-white border-0" />
          </div>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 -mt-2 space-y-4">
        {/* Live update indicator */}
        <AnimatePresence>
          {justUpdated && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="bg-brand-50 border border-brand-200 rounded-2xl px-4 py-3 flex items-center gap-2"
            >
              <span className="w-2 h-2 bg-brand-500 rounded-full animate-pulse" />
              <p className="text-brand-700 text-sm font-medium">Status atualizado agora</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progress tracker */}
        {!isCancelled && (
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
            <p className="font-bold text-gray-900 mb-5">Acompanhe seu pedido</p>
            <div className="space-y-4">
              {STATUS_STEPS.filter((s) => s !== 'CANCELLED').map((step, idx) => {
                const info = STEP_INFO[step]
                const Icon = info.icon
                const isCompleted = idx < currentStepIndex
                const isCurrent = idx === currentStepIndex
                const isPending = idx > currentStepIndex

                return (
                  <div key={step} className="flex items-start gap-4">
                    <div className="flex flex-col items-center">
                      <div className={cn(
                        'w-10 h-10 rounded-2xl flex items-center justify-center transition-all',
                        isCompleted && 'bg-emerald-100',
                        isCurrent && 'bg-brand-500 shadow-md shadow-brand-200',
                        isPending && 'bg-gray-100'
                      )}>
                        <Icon size={18} className={cn(
                          isCompleted && 'text-emerald-600',
                          isCurrent && 'text-white',
                          isPending && 'text-gray-300'
                        )} />
                      </div>
                      {idx < STATUS_STEPS.filter(s => s !== 'CANCELLED').length - 1 && (
                        <div className={cn(
                          'w-0.5 h-6 mt-1 rounded-full',
                          isCompleted ? 'bg-emerald-200' : 'bg-gray-100'
                        )} />
                      )}
                    </div>
                    <div className="pt-1.5">
                      <p className={cn(
                        'font-semibold text-sm',
                        isCurrent && 'text-gray-900',
                        isCompleted && 'text-emerald-600',
                        isPending && 'text-gray-300'
                      )}>
                        {info.label}
                        {isCurrent && (
                          <span className="ml-2 text-xs font-normal text-gray-400">
                            há {minutesSince(order.updatedAt)} min
                          </span>
                        )}
                      </p>
                      {(isCompleted || isCurrent) && (
                        <p className="text-xs text-gray-400 mt-0.5">{info.desc}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* READY alert */}
        {order.status === 'READY' && (
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-emerald-500 rounded-3xl p-5 text-white text-center"
          >
            <div className="text-3xl mb-2">🍽️</div>
            <p className="font-bold text-lg">Seu pedido está pronto!</p>
            <p className="text-emerald-100 text-sm mt-1">O garçom está a caminho</p>
          </motion.div>
        )}

        {/* Order items */}
        <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
          <p className="font-bold text-gray-900 mb-4">Itens do pedido</p>
          <div className="space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 bg-brand-100 text-brand-600 rounded-lg text-xs font-bold flex items-center justify-center flex-shrink-0">
                      {item.quantity}
                    </span>
                    <span className="font-medium text-gray-800 text-sm">{item.menuItem?.name}</span>
                  </div>
                  {item.notes && (
                    <p className="text-xs text-gray-400 mt-0.5 ml-7">{item.notes}</p>
                  )}
                </div>
                <span className="text-sm font-semibold text-gray-700 flex-shrink-0">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-100 mt-4 pt-4 flex items-center justify-between">
            <span className="font-bold text-gray-900">Total</span>
            <span className="font-extrabold text-xl text-gray-900">{formatCurrency(order.total)}</span>
          </div>

          {order.notes && (
            <div className="mt-3 bg-amber-50 rounded-xl p-3">
              <p className="text-xs text-amber-700 font-medium">Observação: {order.notes}</p>
            </div>
          )}
        </div>

        {/* Table actions */}
        {order.tableId && !isCancelled && (
          <div className="space-y-3">
            <Link
              href={order.tableId ? `/menu/${params.slug}?table=${order.tableId}` : `/menu/${params.slug}`}
              className="flex items-center justify-between bg-white rounded-3xl p-5 shadow-sm border border-gray-100 hover:border-brand-200 transition-colors active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-brand-50 rounded-2xl flex items-center justify-center">
                  <ChevronRight size={18} className="text-brand-500 rotate-180" />
                </div>
                <div>
                  <p className="font-semibold text-gray-800 text-sm">Fazer mais pedidos</p>
                  <p className="text-xs text-gray-400 mt-0.5">Voltar ao menu</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-gray-300" />
            </Link>
            <Link
              href={`/menu/${params.slug}/conta?table=${order.tableId}`}
              className="flex items-center justify-between bg-white rounded-3xl p-5 shadow-sm border border-gray-100 hover:border-brand-200 transition-colors active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-brand-50 rounded-2xl flex items-center justify-center">
                  <Receipt size={18} className="text-brand-500" />
                </div>
                <div>
                  <p className="font-semibold text-gray-800 text-sm">Ver conta da mesa</p>
                  <p className="text-xs text-gray-400 mt-0.5">Itens entregues · fechar conta</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-gray-300" />
            </Link>
          </div>
        )}

        {/* Call waiter — only for table orders */}
        {order.tableId && !isCancelled && (
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
            <button
              onClick={callWaiter}
              disabled={callingWaiter || waiterCallStatus === 'PENDING' || waiterCallStatus === 'ATTENDING'}
              className={cn(
                'w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-semibold transition-all',
                waiterCallStatus === 'ATTENDING'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : waiterCallStatus === 'DONE'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : waiterCallStatus === 'PENDING'
                  ? 'bg-amber-50 text-amber-600 border border-amber-200 opacity-70'
                  : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 active:scale-[0.98]'
              )}
            >
              {callingWaiter ? (
                <Loader2 size={16} className="animate-spin text-amber-600" />
              ) : (
                <BellRing size={16} className={
                  waiterCallStatus === 'ATTENDING' ? 'text-blue-600' :
                  waiterCallStatus === 'DONE' ? 'text-emerald-600' : 'text-amber-600'
                } />
              )}
              {callingWaiter ? 'Chamando...' :
               waiterCallStatus === 'PENDING' ? 'Aguardando garçom...' :
               waiterCallStatus === 'ATTENDING' ? 'Garçom a caminho!' :
               waiterCallStatus === 'DONE' ? 'Atendido!' :
               'Chamar garçom'}
            </button>
          </div>
        )}

        {/* Payment section — only for non-table orders */}
        {!order.tableId && canPay && (
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-gray-100 rounded-2xl flex items-center justify-center">
                <CreditCard size={18} className="text-gray-500" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-gray-800 text-sm">
                  {isPartiallyPaid ? 'Conta parcialmente paga' : 'Pagamento'}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">Total: {formatCurrency(order.total)}</p>
                {isPartiallyPaid && order.payments?.[0] && (
                  <p className="text-xs text-amber-600 font-medium mt-0.5">
                    Pago: {formatCurrency(order.payments[0].amount)} • Restante: {formatCurrency(order.total - order.payments[0].amount)}
                  </p>
                )}
              </div>
            </div>
            <Button onClick={() => setPaymentOpen(true)} className="w-full" size="lg">
              {isPartiallyPaid ? 'Completar pagamento' : 'Pagar agora'}
            </Button>
          </div>
        )}

        {!order.tableId && isPaid && (
          <div className="bg-emerald-50 border border-emerald-100 rounded-3xl p-5">
            <div className="flex items-center gap-3">
              <CheckCircle size={20} className="text-emerald-600 flex-shrink-0" />
              <div>
                <p className="font-bold text-emerald-800 text-sm">Pagamento confirmado</p>
                <p className="text-xs text-emerald-600 mt-0.5">
                  {order.payments?.[0]?.method === 'PIX' && 'Pago via Pix'}
                  {order.payments?.[0]?.method === 'CREDIT_CARD' && 'Pago no cartão de crédito'}
                  {order.payments?.[0]?.method === 'DEBIT_CARD' && 'Pago no cartão de débito'}
                  {order.payments?.[0]?.method === 'CASH' && 'Pago em dinheiro'}
                  {' • '}{formatCurrency(order.payments?.[0]?.amount ?? 0)}
                  {tip != null && tip > 0 && ` (incl. gorjeta ${formatCurrency(tip)})`}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Review prompt — only after delivery + payment */}
        {canReview && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-amber-50 border border-amber-100 rounded-3xl p-5 text-center"
          >
            <p className="text-2xl mb-1">⭐</p>
            <p className="font-bold text-gray-800 text-sm mb-1">Como foi sua experiência?</p>
            <p className="text-xs text-gray-500 mb-4">Sua avaliação ajuda outros clientes</p>
            <Button onClick={() => setReviewOpen(true)} size="sm" className="w-full">
              Avaliar agora
            </Button>
          </motion.div>
        )}

        <div className="text-center text-xs text-gray-400 pt-2">
          Pedido realizado às {formatTime(order.createdAt)}
        </div>
      </div>

      {order && (
        <PaymentModal
          order={order}
          open={paymentOpen}
          onClose={() => setPaymentOpen(false)}
          onSuccess={() => {
            setPaymentOpen(false)
            // Clear persisted active order since it's now paid
            if (order.tableId) {
              localStorage.removeItem(`eatin:active-order:${order.tableId}`)
            }
            fetchOrder()
          }}
        />
      )}

      {order && (
        <ReviewModal
          open={reviewOpen}
          orderId={order.id}
          onClose={() => {
            setReviewOpen(false)
            fetchOrder()
          }}
        />
      )}
    </div>
  )
}
