'use client'

import { useEffect, useState, useCallback, use } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Clock, ChefHat, Package, CheckCircle, Truck, MapPin, PartyPopper, CreditCard, Coins } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { apiClient } from '@/lib/apiClient'
import { connectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import { PageLoader } from '@/components/ui/Spinner'
import { formatCurrency, formatTime } from '@/lib/utils'
import { cn } from '@/lib/utils'
import type { OrderStatus } from '@eatin/shared'
import toast from 'react-hot-toast'
import { PaymentModal } from '@/components/customer/PaymentModal'
import { useCustomerAuth } from '@/store/customerAuth'

interface OrderPageProps {
  params: Promise<{ slug: string; orderId: string }>
}

const STATUS_STEPS: OrderStatus[] = ['PENDING', 'PREPARING', 'READY', 'DELIVERED']

const STEP_INFO: Record<string, { icon: typeof Clock; label: string; desc: string }> = {
  PENDING:   { icon: Clock,       label: 'Pedido recebido', desc: 'Aguardando confirmação da cozinha' },
  PREPARING: { icon: ChefHat,     label: 'Preparando',      desc: 'A cozinha está preparando seu pedido' },
  READY:     { icon: Package,     label: 'Saiu para entrega', desc: 'Seu pedido está a caminho!' },
  DELIVERED: { icon: CheckCircle, label: 'Entregue',         desc: 'Bom apetite!' },
}

export default function ClientOrderPage({ params }: OrderPageProps) {
  const { slug, orderId } = use(params)
  const router = useRouter()
  const { customer, updateCashback } = useCustomerAuth()
  const [order, setOrder] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [cashbackBalance, setCashbackBalance] = useState<number>(Number(customer?.cashback ?? 0))
  const [restaurantCashback, setRestaurantCashback] = useState<{ enabled: boolean; rate: number }>({ enabled: false, rate: 0 })

  const fetchOrder = useCallback(async () => {
    try {
      const { data } = await apiClient.get(`/orders/${orderId}`)
      setOrder(data)
      if (['DELIVERED', 'CANCELLED'].includes(data.status)) {
        localStorage.removeItem(`eatin:active-delivery:${slug}`)
      }
    } catch {
      // silently fail
    }
  }, [orderId, slug])

  useEffect(() => {
    fetchOrder().finally(() => setLoading(false))
  }, [fetchOrder])

  // Fetch cashback balance and restaurant cashback config
  useEffect(() => {
    if (customer) {
      apiClient.get('/customer/cashback').then(({ data }) => {
        setCashbackBalance(data.cashback)
        updateCashback(data.cashback)
      }).catch(() => {})
    }
    apiClient.get(`/menu/${slug}`).then(({ data }) => {
      setRestaurantCashback({
        enabled: data.cashbackEnabled ?? false,
        rate: Number(data.cashbackRate ?? 0),
      })
    }).catch(() => {})
  }, [slug, customer?.id])

  // WebSocket — listen for status updates from restaurant side
  useEffect(() => {
    const socket = connectSocket()

    socket.on(SOCKET_EVENTS.ORDER_STATUS_UPDATED, ({ orderId: updatedId, status, order: updatedOrder }) => {
      if (updatedId !== orderId) return
      setOrder((prev: any) => prev ? { ...prev, status, ...(updatedOrder ?? {}) } : prev)
      if (['DELIVERED', 'CANCELLED'].includes(status)) {
        localStorage.removeItem(`eatin:active-delivery:${slug}`)
      }
    })

    return () => {
      socket.off(SOCKET_EVENTS.ORDER_STATUS_UPDATED)
    }
  }, [orderId])

  async function confirmDelivery() {
    if (confirming) return
    setConfirming(true)
    try {
      const { data } = await apiClient.post(`/orders/${orderId}/confirm-delivery`)
      setOrder(data)
      toast.success('Entrega confirmada! Bom apetite 🎉')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao confirmar entrega')
    } finally {
      setConfirming(false)
    }
  }

  if (loading) return <PageLoader />

  if (!order) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="text-gray-500">Pedido não encontrado</p>
        <button onClick={() => router.push(`/client/restaurant/${slug}`)} className="mt-4 text-brand-500 font-semibold">
          Voltar ao restaurante
        </button>
      </div>
    )
  }

  const paymentModalOrder = { ...order, total: Number(order.total) }
  const currentStepIndex = STATUS_STEPS.indexOf(order.status as OrderStatus)
  const isCancelled = order.status === 'CANCELLED'
  const isDelivery = order.orderType === 'DELIVERY'
  const isPaid = order.paymentStatus === 'PAID'
  const canConfirm = isDelivery && isPaid && ['READY', 'PREPARING'].includes(order.status)
  const awaitingPayment = isDelivery && !isPaid && !isCancelled && order.status !== 'DELIVERED'

  return (
    <>
    {paymentModalOrder && (
      <PaymentModal
        order={paymentModalOrder as any}
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        cashbackBalance={cashbackBalance}
        cashbackEnabled={restaurantCashback.enabled}
        cashbackRate={restaurantCashback.rate}
        onSuccess={({ cashbackEarned, cashbackUsed }) => {
          setPaymentOpen(false)
          fetchOrder()
          const newBalance = parseFloat((cashbackBalance - cashbackUsed + cashbackEarned).toFixed(2))
          setCashbackBalance(newBalance)
          updateCashback(newBalance)
          if (cashbackEarned > 0) {
            toast.success(`Pagamento confirmado! Você ganhou ${formatCurrency(cashbackEarned)} de cashback 🎉`)
          } else {
            toast.success('Pagamento confirmado!')
          }
        }}
      />
    )}
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Header */}
      <div className={cn(
        'px-4 pt-[max(2.5rem,env(safe-area-inset-top))] pb-6 transition-colors duration-500',
        order.status === 'DELIVERED' ? 'bg-emerald-500' :
        order.status === 'READY' ? 'bg-blue-500' : 'bg-brand-500'
      )}>
        <div className="flex items-center gap-3 pb-2">
          <button
            onClick={() => router.push(`/client/restaurant/${slug}`)}
            className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center active:bg-white/30 transition-colors flex-shrink-0"
          >
            <ArrowLeft size={16} className="text-white" />
          </button>
          <div className="flex-1">
            <p className="text-white/80 text-xs font-medium">Pedido #{order.number}</p>
            <p className="text-white font-bold flex items-center gap-1.5">
              <Truck size={14} />
              Delivery
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 pt-4 space-y-4">
        {/* Payment button for delivery orders */}
        <AnimatePresence>
          {awaitingPayment && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <button
                onClick={() => setPaymentOpen(true)}
                className="w-full bg-brand-500 hover:bg-brand-600 active:scale-[0.98] text-white rounded-2xl px-5 py-4 flex items-center justify-center gap-2.5 font-bold text-base shadow-lg shadow-brand-500/30 transition-all"
              >
                <CreditCard size={20} />
                Pagar pedido
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Confirm delivery button */}
        <AnimatePresence>
          {canConfirm && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <button
                onClick={confirmDelivery}
                disabled={confirming}
                className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-white rounded-2xl px-5 py-4 flex items-center justify-center gap-2.5 font-bold text-base shadow-lg shadow-emerald-500/30 transition-all disabled:opacity-60"
              >
                <PartyPopper size={20} />
                {confirming ? 'Confirmando...' : 'Recebi meu pedido!'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Cashback info card */}
        {(restaurantCashback.enabled || cashbackBalance > 0) && customer && (
          <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 flex items-center gap-3">
            <Coins size={18} className="text-amber-500 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              {cashbackBalance > 0 && (
                <p className="text-xs text-amber-700 font-semibold">
                  Saldo disponível: {formatCurrency(cashbackBalance)}
                </p>
              )}
              {restaurantCashback.enabled && restaurantCashback.rate > 0 && !isPaid && (
                <p className="text-xs text-amber-600">
                  Ganhe {(restaurantCashback.rate * 100).toFixed(0)}% de cashback neste pedido
                  {' '}(≈ {formatCurrency(Number(order.total) * restaurantCashback.rate)})
                </p>
              )}
              {isPaid && Number(order.cashbackEarned) > 0 && (
                <p className="text-xs text-amber-700 font-semibold">
                  🎉 Você ganhou {formatCurrency(Number(order.cashbackEarned))} de cashback!
                </p>
              )}
            </div>
          </div>
        )}

        {/* Delivered celebration */}
        <AnimatePresence>
          {order.status === 'DELIVERED' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3"
            >
              <CheckCircle size={20} className="text-emerald-600 flex-shrink-0" />
              <div>
                <p className="font-bold text-emerald-800 text-sm">Entregue com sucesso!</p>
                <p className="text-emerald-600 text-xs">Bom apetite! 🎉</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progress */}
        {!isCancelled && (
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
            <p className="font-bold text-gray-900 mb-5">Acompanhe seu pedido</p>
            <div className="space-y-4">
              {STATUS_STEPS.map((step, idx) => {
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
                      {idx < STATUS_STEPS.length - 1 && (
                        <div className={cn('w-0.5 h-6 mt-1', isCompleted ? 'bg-emerald-200' : 'bg-gray-100')} />
                      )}
                    </div>
                    <div className="pt-1.5">
                      <p className={cn('font-semibold text-sm', isPending ? 'text-gray-300' : 'text-gray-900')}>
                        {info.label}
                      </p>
                      {isCurrent && (
                        <p className="text-gray-500 text-xs mt-0.5">{info.desc}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Delivery address */}
        {order.deliveryStreet && (
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center gap-2 mb-3">
              <MapPin size={16} className="text-blue-500" />
              <p className="font-bold text-gray-900 text-sm">Endereço de entrega</p>
            </div>
            <p className="text-gray-700 text-sm">
              {order.deliveryStreet}, {order.deliveryNumber}
              {order.deliveryComplement && ` — ${order.deliveryComplement}`}
            </p>
            <p className="text-gray-500 text-xs mt-0.5">CEP {order.deliveryZipCode}</p>
            {order.deliveryReference && (
              <p className="text-gray-400 text-xs mt-0.5">Ref: {order.deliveryReference}</p>
            )}
          </div>
        )}

        {/* Items */}
        <div className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
          <p className="font-bold text-gray-900 mb-3">Itens do pedido</p>
          <div className="space-y-2">
            {order.items?.map((item: any) => (
              <div key={item.id} className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 bg-brand-100 text-brand-700 rounded-lg text-xs font-bold flex items-center justify-center">
                    {item.quantity}
                  </span>
                  <span className="text-sm text-gray-800">{item.nameSnapshot}</span>
                </div>
                <span className="text-sm font-semibold text-gray-700">
                  {formatCurrency(Number(item.priceSnapshot) * item.quantity)}
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-100 mt-3 pt-3 flex justify-between">
            <span className="font-bold text-gray-900">Total</span>
            <span className="font-bold text-gray-900">{formatCurrency(Number(order.total))}</span>
          </div>
          <p className="text-gray-400 text-[10px] text-center mt-2">{formatTime(order.createdAt)}</p>
        </div>
      </div>
    </div>
    </>
  )
}
