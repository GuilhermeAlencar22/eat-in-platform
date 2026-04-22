'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle, Clock, ChefHat, Package, ArrowLeft, CreditCard, BellRing, Loader2, Receipt, ChevronRight, Pencil, Trash2, Plus, Minus, X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '@/lib/api'
import { connectSocket, disconnectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import type { Order, OrderStatus, MenuItem } from '@eatin/shared'
import { formatCurrency, formatTime, minutesSince } from '@/lib/utils'
import { OrderStatusBadge } from '@/components/customer/OrderStatusBadge'
import { PaymentModal } from '@/components/customer/PaymentModal'
import { ReviewModal } from '@/components/customer/ReviewModal'
import { PageLoader } from '@/components/ui/Spinner'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

const STATUS_STEPS: OrderStatus[] = ['PENDING', 'PREPARING', 'READY', 'DELIVERED']

const STEP_INFO = {
  PENDING: { icon: Clock, label: 'Novo pedido', desc: 'Aguardando início do preparo — você ainda pode editar ou cancelar' },
  PREPARING: { icon: ChefHat, label: 'Preparando', desc: 'A cozinha está preparando seu pedido' },
  READY: { icon: Package, label: 'Pronto!', desc: 'Seu pedido está pronto para retirada' },
  DELIVERED: { icon: CheckCircle, label: 'Entregue', desc: 'Bom apetite!' },
}

export default function OrderPage() {
  const { slug, orderId } = useParams() as { slug: string; orderId: string }
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [justUpdated, setJustUpdated] = useState(false)
  const [callingWaiter, setCallingWaiter] = useState(false)
  const [waiterCallStatus, setWaiterCallStatus] = useState<'idle' | 'PENDING' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED'>('idle')
  const [cancelConfirm, setCancelConfirm] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [editItems, setEditItems] = useState<{ menuItemId: string; quantity: number; notes: string; name: string; price: number }[]>([])
  const [saving, setSaving] = useState(false)

  async function callWaiter() {
    if (!order || waiterCallStatus === 'PENDING' || waiterCallStatus === 'IN_PROGRESS') return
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

  async function cancelOrder() {
    if (!order) return
    setCancelling(true)
    try {
      const params = order.tableId ? `?tableId=${order.tableId}` : ''
      const { data } = await api.patch(`/orders/${order.id}/cancel${params}`)
      setOrder(data)
      setCancelConfirm(false)
      toast.success('Pedido cancelado')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao cancelar pedido')
    } finally {
      setCancelling(false)
    }
  }

  async function openEdit() {
    if (!order) return
    // Pre-populate with current order items
    setEditItems(order.items.map((i) => ({
      menuItemId: i.menuItemId ?? '',
      quantity: i.quantity,
      notes: i.notes ?? '',
      name: i.menuItem?.name ?? i.nameSnapshot,
      price: Number(i.priceSnapshot),
    })))
    // Fetch menu if not yet loaded
    if (menuItems.length === 0) {
      try {
        const { data } = await api.get(`/menu/${slug}`)
        const all: MenuItem[] = data.categories?.flatMap((c: any) => c.items ?? []) ?? []
        setMenuItems(all)
      } catch { /* ignore */ }
    }
    setEditOpen(true)
  }

  function setEditQty(menuItemId: string, delta: number) {
    setEditItems((prev) =>
      prev.map((i) => i.menuItemId === menuItemId ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i)
    )
  }

  function removeEditItem(menuItemId: string) {
    setEditItems((prev) => prev.filter((i) => i.menuItemId !== menuItemId))
  }

  function addEditItem(item: MenuItem) {
    setEditItems((prev) => {
      const existing = prev.find((i) => i.menuItemId === item.id)
      if (existing) return prev.map((i) => i.menuItemId === item.id ? { ...i, quantity: i.quantity + 1 } : i)
      return [...prev, { menuItemId: item.id, quantity: 1, notes: '', name: item.name, price: Number(item.price) }]
    })
  }

  async function saveEdit() {
    if (!order || editItems.length === 0) return
    setSaving(true)
    try {
      const params = order.tableId ? `?tableId=${order.tableId}` : ''
      const { data } = await api.patch(`/orders/${order.id}/items${params}`, {
        items: editItems.map(({ menuItemId, quantity, notes }) => ({ menuItemId, quantity, notes: notes || undefined })),
      })
      setOrder(data)
      setEditOpen(false)
      toast.success('Pedido atualizado')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao salvar alterações')
    } finally {
      setSaving(false)
    }
  }

  const fetchOrder = useCallback(async () => {
    try {
      const { data } = await api.get(`/orders/${orderId}`)
      setOrder(data)
    } catch {
      // silently fail - order might not exist
    }
  }, [orderId])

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
      if (updatedOrder.id === orderId) {
        setOrder(updatedOrder)
        setJustUpdated(true)
        setTimeout(() => setJustUpdated(false), 3000)
      }
    })

    socket.on(SOCKET_EVENTS.TABLE_ORDER_READY, (readyOrder) => {
      if (readyOrder.id === orderId) {
        setOrder(readyOrder)
      }
    })

    socket.on(SOCKET_EVENTS.WAITER_CALL_STATUS, ({ tableId, status }) => {
      if (order && tableId === order.tableId) {
        setWaiterCallStatus(status)
        if (status === 'RESOLVED') setTimeout(() => setWaiterCallStatus('idle'), 4000)
      }
    })

    return () => {
      socket.off(SOCKET_EVENTS.TABLE_ORDER_UPDATE)
      socket.off(SOCKET_EVENTS.TABLE_ORDER_READY)
      socket.off(SOCKET_EVENTS.WAITER_CALL_STATUS)
    }
  }, [fetchOrder, orderId, order?.tableId, order?.restaurantId])

  // Re-join socket after order loads
  useEffect(() => {
    if (!order || !order.tableId) return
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
        <Link href={`/menu/${slug}`} className="mt-4 text-brand-500 font-semibold">
          Voltar ao menu
        </Link>
      </div>
    )
  }

  const currentStepIndex = STATUS_STEPS.indexOf(order.status as OrderStatus)
  const isCancelled = order.status === 'CANCELLED'
  const canEditOrCancel = order.status === 'PENDING'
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
          <Link href={order.tableId ? `/menu/${slug}?table=${order.tableId}` : `/menu/${slug}`} className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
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

        {/* Edit / Cancel — only while PENDING */}
        {canEditOrCancel && (
          <div className="flex gap-3">
            <button
              onClick={openEdit}
              className="flex-1 flex items-center justify-center gap-2 py-3 border border-brand-200 text-brand-600 rounded-2xl text-sm font-semibold hover:bg-brand-50 active:scale-[0.98] transition-all"
            >
              <Pencil size={15} />
              Editar pedido
            </button>
            <button
              onClick={() => setCancelConfirm(true)}
              className="flex-1 flex items-center justify-center gap-2 py-3 border border-red-200 text-red-600 rounded-2xl text-sm font-semibold hover:bg-red-50 active:scale-[0.98] transition-all"
            >
              <Trash2 size={15} />
              Cancelar pedido
            </button>
          </div>
        )}

        {/* Cancelled state */}
        {isCancelled && (
          <div className="bg-red-50 border border-red-100 rounded-3xl p-5 text-center">
            <p className="font-bold text-red-700">Pedido cancelado</p>
            <p className="text-xs text-red-500 mt-1">Este pedido foi cancelado e não será preparado.</p>
          </div>
        )}

        {/* Table actions */}
        {order.tableId && !isCancelled && (
          <div className="space-y-3">
            <Link
              href={order.tableId ? `/menu/${slug}?table=${order.tableId}` : `/menu/${slug}`}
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
              href={`/menu/${slug}/conta?table=${order.tableId}`}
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
              disabled={callingWaiter || waiterCallStatus === 'PENDING' || waiterCallStatus === 'IN_PROGRESS'}
              className={cn(
                'w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-semibold transition-all',
                waiterCallStatus === 'IN_PROGRESS'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : waiterCallStatus === 'RESOLVED'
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
                  waiterCallStatus === 'IN_PROGRESS' ? 'text-blue-600' :
                  waiterCallStatus === 'RESOLVED' ? 'text-emerald-600' : 'text-amber-600'
                } />
              )}
              {callingWaiter ? 'Chamando...' :
               waiterCallStatus === 'PENDING' ? 'Aguardando garçom...' :
               waiterCallStatus === 'IN_PROGRESS' ? 'Garçom a caminho!' :
               waiterCallStatus === 'RESOLVED' ? 'Atendido!' :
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
          onSuccess={(_result) => {
            setPaymentOpen(false)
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

      {/* Cancel confirmation modal */}
      <AnimatePresence>
        {cancelConfirm && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 z-50"
              onClick={() => setCancelConfirm(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.97 }}
              transition={{ type: 'spring', damping: 25 }}
              className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl p-6 max-w-md mx-auto"
            >
              <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />
              <div className="w-14 h-14 bg-red-100 rounded-3xl flex items-center justify-center mx-auto mb-4">
                <Trash2 size={24} className="text-red-500" />
              </div>
              <h3 className="text-lg font-extrabold text-gray-900 text-center mb-1">Cancelar pedido?</h3>
              <p className="text-gray-500 text-sm text-center mb-6">
                O pedido será cancelado e não será preparado.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setCancelConfirm(false)}
                  className="flex-1 py-3 border border-gray-200 text-gray-700 rounded-2xl text-sm font-semibold hover:bg-gray-50 transition-colors"
                >
                  Voltar
                </button>
                <button
                  onClick={cancelOrder}
                  disabled={cancelling}
                  className="flex-1 py-3 bg-red-500 text-white rounded-2xl text-sm font-semibold hover:bg-red-600 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {cancelling && <Loader2 size={15} className="animate-spin" />}
                  Cancelar pedido
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Edit order modal */}
      <AnimatePresence>
        {editOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 z-50"
              onClick={() => setEditOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ type: 'spring', damping: 28 }}
              className="fixed inset-x-0 bottom-0 z-50 bg-white rounded-t-3xl max-w-md mx-auto flex flex-col max-h-[85vh]"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 pt-5 pb-3 flex-shrink-0">
                <div>
                  <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-3" />
                  <h3 className="text-lg font-extrabold text-gray-900">Editar pedido</h3>
                  <p className="text-xs text-gray-400 mt-0.5">Altere quantidades ou adicione itens</p>
                </div>
                <button onClick={() => setEditOpen(false)} className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
                  <X size={15} className="text-gray-500" />
                </button>
              </div>

              <div className="overflow-y-auto flex-1 px-5 pb-4 space-y-5">
                {/* Current items */}
                {editItems.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Itens no pedido</p>
                    <div className="space-y-2">
                      {editItems.map((item) => (
                        <div key={item.menuItemId} className="flex items-center gap-3 bg-gray-50 rounded-2xl px-4 py-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800 truncate">{item.name}</p>
                            <p className="text-xs text-gray-400">{formatCurrency(item.price)}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setEditQty(item.menuItemId, -1)}
                              className="w-7 h-7 bg-white border border-gray-200 rounded-lg flex items-center justify-center hover:bg-gray-100 transition-colors"
                            >
                              <Minus size={13} />
                            </button>
                            <span className="w-5 text-center text-sm font-bold text-gray-800">{item.quantity}</span>
                            <button
                              onClick={() => setEditQty(item.menuItemId, +1)}
                              className="w-7 h-7 bg-brand-500 text-white rounded-lg flex items-center justify-center hover:bg-brand-600 transition-colors"
                            >
                              <Plus size={13} />
                            </button>
                            <button
                              onClick={() => removeEditItem(item.menuItemId)}
                              className="w-7 h-7 bg-red-50 text-red-500 rounded-lg flex items-center justify-center hover:bg-red-100 transition-colors ml-1"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Add from menu */}
                {menuItems.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Adicionar itens</p>
                    <div className="space-y-2">
                      {menuItems
                        .filter((m) => m.available && !editItems.some((e) => e.menuItemId === m.id))
                        .map((m) => (
                          <div key={m.id} className="flex items-center gap-3 bg-gray-50 rounded-2xl px-4 py-3">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-800 truncate">{m.name}</p>
                              <p className="text-xs text-gray-400">{formatCurrency(Number(m.price))}</p>
                            </div>
                            <button
                              onClick={() => addEditItem(m)}
                              className="w-8 h-8 bg-brand-500 text-white rounded-xl flex items-center justify-center hover:bg-brand-600 transition-colors"
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-4 border-t border-gray-100 flex-shrink-0">
                {editItems.length === 0 && (
                  <p className="text-xs text-red-500 text-center mb-3">O pedido precisa ter ao menos 1 item.</p>
                )}
                <Button
                  onClick={saveEdit}
                  disabled={saving || editItems.length === 0}
                  className="w-full"
                  size="lg"
                >
                  {saving && <Loader2 size={16} className="animate-spin mr-2" />}
                  Salvar alterações
                </Button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
