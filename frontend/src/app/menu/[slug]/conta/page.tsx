'use client'

import React, { useEffect, useState, useCallback } from 'react'
import { useRouter, useParams, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft, LogOut, TrendingUp, ShoppingBag, ChevronRight, Wallet,
  Receipt, Clock, CheckCircle2, AlertCircle, Loader2, BellRing,
  ChefHat, Package, CheckCircle, UtensilsCrossed, Pencil, Trash2, Plus, Minus, X,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '@/lib/api'
import { getOrCreateGuestId } from '@/lib/guestId'
import { connectSocket, disconnectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import { useCustomerAuth } from '@/store/customerAuth'
import { useCartStore } from '@/store/cart'
import { CustomerAuthModal } from '@/components/customer/CustomerAuthModal'
import { PageLoader } from '@/components/ui/Spinner'
import { formatCurrency, formatDate, formatTime } from '@/lib/utils'
import { cn } from '@/lib/utils'
import type { OrderStatus, BillSummary, CustomerBillGroup, MenuItem } from '@eatin/shared'
import toast from 'react-hot-toast'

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

const STATUS_CONFIG: Record<OrderStatus, { label: string; dot: string; text: string }> = {
  PENDING:   { label: 'Novo pedido', dot: 'bg-amber-400',   text: 'text-amber-700' },
  PREPARING: { label: 'Preparando', dot: 'bg-blue-400',    text: 'text-blue-700' },
  READY:     { label: 'Pronto',     dot: 'bg-emerald-400', text: 'text-emerald-700' },
  DELIVERED: { label: 'Entregue',   dot: 'bg-gray-400',    text: 'text-gray-500' },
  CANCELLED: { label: 'Cancelado',  dot: 'bg-red-400',     text: 'text-red-600' },
}

const TIP_OPTIONS = [
  { label: '0%', value: 0 },
  { label: '5%', value: 0.05 },
  { label: '10%', value: 0.10 },
  { label: '15%', value: 0.15 },
]

type PaymentMethod = 'CREDIT_CARD' | 'DEBIT_CARD' | 'PIX' | 'CASH'
const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'PIX', label: 'Pix' },
  { value: 'CREDIT_CARD', label: 'Crédito' },
  { value: 'DEBIT_CARD', label: 'Débito' },
  { value: 'CASH', label: 'Dinheiro' },
]

function getInitials(name: string) {
  return name.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()
}

// ─── Checkout Modal ───────────────────────────────────────────────────────────

interface CheckoutModalProps {
  bill: BillSummary
  open: boolean
  onClose: () => void
  onSuccess: (tableFreed?: boolean) => void
  slug: string
  tableId: string
  token: string | null
  // When set, pays only this customer's portion
  customerGroup?: CustomerBillGroup | null
  customerId?: string | null
}

function CheckoutModal({ bill, open, onClose, onSuccess, tableId, token, customerGroup, customerId }: CheckoutModalProps) {
  const [tipMode, setTipMode] = useState<'percent' | 'custom'>('percent')
  const [tipPercent, setTipPercent] = useState<number>(0)
  const [customTip, setCustomTip] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('PIX')
  const [loading, setLoading] = useState(false)

  const subtotal = customerGroup ? customerGroup.subtotal : bill.subtotal
  const items = customerGroup ? customerGroup.items : bill.items

  const tipValue = tipMode === 'percent'
    ? parseFloat((subtotal * tipPercent).toFixed(2))
    : parseFloat(parseFloat(customTip || '0').toFixed(2))

  const total = parseFloat((subtotal + tipValue).toFixed(2))

  async function handleCheckout() {
    setLoading(true)
    try {
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`

      let tableFreed = false
      if (customerGroup) {
        const res = await api.post(`/orders/table/${tableId}/checkout/customer`, {
          customerId: customerGroup.customerId ?? undefined,
          // Guests identify by guestId (UUID), never by name
          guestId: !customerGroup.customerId ? (customerGroup.guestId ?? getOrCreateGuestId(tableId)) : undefined,
          method,
          tip: tipValue,
        }, { headers })
        tableFreed = res.data?.tableFreed ?? false
      } else {
        await api.post(`/orders/table/${tableId}/checkout`, {
          method,
          tip: tipValue,
        }, { headers })
        tableFreed = true
      }

      toast.success(customerGroup ? 'Sua parte foi paga!' : 'Conta fechada com sucesso!')
      onSuccess(tableFreed)
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao fechar conta')
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 60 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl z-10 max-h-[90vh] flex flex-col"
      >
        <div className="p-5 pb-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="text-lg font-bold text-gray-900">
            {customerGroup ? `Pagar: ${customerGroup.customerName}` : 'Fechar conta'}
          </h2>
          <p className="text-sm text-gray-400 mt-0.5">
            Mesa {bill.tableLabel ?? bill.tableNumber}
            {customerGroup && ' · apenas seus itens'}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Items delivered */}
          <div>
            <p className="text-sm font-semibold text-gray-700 mb-3">Itens entregues</p>
            <div className="space-y-2">
              {items.map((item) => (
                <div key={`${item.menuItemId}-${item.unitPrice}`} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-gray-800">
                    <span className="font-semibold">{item.quantity}x</span> {item.name}
                  </span>
                  <span className="font-semibold text-gray-700 flex-shrink-0">
                    {formatCurrency(item.total)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
              <span className="text-sm text-gray-500">Subtotal</span>
              <span className="font-semibold text-gray-800">{formatCurrency(subtotal)}</span>
            </div>
          </div>

          {/* Tip */}
          <div>
            <p className="text-sm font-semibold text-gray-700 mb-3">Gorjeta (opcional)</p>
            <div className="flex gap-2 mb-3">
              {TIP_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => { setTipMode('percent'); setTipPercent(opt.value) }}
                  className={cn(
                    'flex-1 py-2 rounded-xl text-sm font-semibold border-2 transition-all',
                    tipMode === 'percent' && tipPercent === opt.value
                      ? 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-gray-100 bg-gray-50 text-gray-600'
                  )}
                >
                  {opt.label}
                </button>
              ))}
              <button
                onClick={() => setTipMode('custom')}
                className={cn(
                  'flex-1 py-2 rounded-xl text-sm font-semibold border-2 transition-all',
                  tipMode === 'custom'
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-gray-100 bg-gray-50 text-gray-600'
                )}
              >
                Outro
              </button>
            </div>
            {tipMode === 'custom' && (
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Valor da gorjeta (R$)"
                value={customTip}
                onChange={(e) => setCustomTip(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400"
              />
            )}
            {tipValue > 0 && (
              <p className="text-xs text-brand-600 font-medium mt-2">
                Gorjeta: +{formatCurrency(tipValue)}
              </p>
            )}
          </div>

          {/* Payment method */}
          <div>
            <p className="text-sm font-semibold text-gray-700 mb-3">Forma de pagamento</p>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m.value}
                  onClick={() => setMethod(m.value)}
                  className={cn(
                    'py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                    method === m.value
                      ? 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-gray-100 bg-gray-50 text-gray-600'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-gray-100 space-y-3 flex-shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-gray-500 text-sm">Total final</span>
            <span className="font-extrabold text-2xl text-gray-900">{formatCurrency(total)}</span>
          </div>
          <button
            onClick={handleCheckout}
            disabled={loading}
            className="w-full bg-brand-500 text-white rounded-2xl py-4 font-bold text-base flex items-center justify-center gap-2 disabled:opacity-60 hover:bg-brand-600 active:scale-[0.98] transition-all"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
            {loading ? 'Processando...' : 'Confirmar pagamento'}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CustomerAccountPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const slug = params.slug as string
  const tableId = searchParams.get('table')

  const { customer, token, isAuthenticated, logout, updateCashback } = useCustomerAuth()
  const clearSession = useCartStore((s) => s.clearSession)
  const clearCart = useCartStore((s) => s.clearCart)
  const [data, setData] = useState<CustomerWithOrders | null>(null)
  const [bill, setBill] = useState<BillSummary | null>(null)
  const [cashbackEnabled, setCashbackEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [billLoading, setBillLoading] = useState(false)
  const [requestingBill, setRequestingBill] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [checkoutGroup, setCheckoutGroup] = useState<CustomerBillGroup | null>(null)
  const [paidGroupKey, setPaidGroupKey] = useState<string | null>(null)
  const [hasPaidMyPart, setHasPaidMyPart] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [paid, setPaid] = useState(false)
  const router = useRouter()

  // Edit / cancel state
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [editOrderId, setEditOrderId] = useState<string | null>(null)
  const [editItems, setEditItems] = useState<{ menuItemId: string; quantity: number; notes: string; name: string; price: number }[]>([])
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [saving, setSaving] = useState(false)

  const isTableMode = !!tableId

  // Identify current user's group key (same logic as backend grouping)
  const myGroupKey = (() => {
    if (!isTableMode) return null
    if (customer?.id) return customer.id
    if (tableId) {
      const guestId = typeof window !== 'undefined'
        ? localStorage.getItem(`eatin:guest-id:${tableId}`)
        : null
      return guestId ?? null
    }
    return null
  })()

  // When the table is fully closed, clear the local session so next visit asks for a new code
  useEffect(() => {
    if (paid) {
      clearSession()
      clearCart()
    }
  }, [paid]) // eslint-disable-line react-hooks/exhaustive-deps

  const fetchBill = useCallback(async (silent = false) => {
    if (!tableId) return
    if (!silent) setBillLoading(true)
    try {
      const { data: billData } = await api.get(`/orders/table/${tableId}/bill`)
      setBill(billData)
    } catch (err: any) {
      // Only clear bill on 404 (table not found); keep stale data on network errors
      if (err?.response?.status === 404) setBill(null)
    } finally {
      setBillLoading(false)
    }
  }, [tableId])

  // Join socket room after bill is loaded (needs restaurantId)
  useEffect(() => {
    if (!isTableMode || !tableId || !bill?.restaurantId) return
    const socket = connectSocket()
    socket.emit(SOCKET_EVENTS.JOIN_TABLE, { tableId, restaurantId: bill.restaurantId })

    socket.on(SOCKET_EVENTS.TABLE_BILL_CLOSED, ({ tableId: closedId }) => {
      if (closedId === tableId) setPaid(true)
    })

    socket.on(SOCKET_EVENTS.TABLE_ORDER_UPDATE, () => {
      fetchBill(true)
    })

    return () => {
      socket.off(SOCKET_EVENTS.TABLE_BILL_CLOSED)
      socket.off(SOCKET_EVENTS.TABLE_ORDER_UPDATE)
    }
  }, [isTableMode, tableId, bill?.restaurantId, fetchBill])

  useEffect(() => {
    if (isTableMode) {
      fetchBill().finally(() => setLoading(false))
      return
    }

    if (!isAuthenticated() || !token) {
      setLoading(false)
      setAuthOpen(true)
      return
    }

    Promise.all([
      api.get('/customer/me', { headers: { Authorization: `Bearer ${token}` } }),
      api.get(`/menu/${slug}`),
    ])
      .then(([meRes, menuRes]) => {
        setData(meRes.data)
        updateCashback(meRes.data.cashback)
        setCashbackEnabled(menuRes.data?.restaurant?.cashbackEnabled ?? false)
      })
      .catch(() => logout())
      .finally(() => setLoading(false))
  }, [isTableMode, tableId, isAuthenticated, token, logout, updateCashback, fetchBill])

  async function cancelOrder() {
    if (!cancelOrderId || !tableId) return
    setCancelling(true)
    try {
      await api.patch(`/orders/${cancelOrderId}/cancel?tableId=${tableId}`)
      setCancelOrderId(null)
      toast.success('Pedido cancelado')
      fetchBill(true)
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao cancelar pedido')
    } finally {
      setCancelling(false)
    }
  }

  async function openEdit(order: any) {
    setEditItems(order.items.map((i: any) => ({
      menuItemId: i.menuItem?.id ?? i.menuItemId ?? '',
      quantity: i.quantity,
      notes: i.notes ?? '',
      name: i.menuItem?.name ?? i.nameSnapshot ?? 'Item',
      price: Number(i.priceSnapshot ?? i.price ?? 0),
    })))
    if (menuItems.length === 0) {
      try {
        const { data } = await api.get(`/menu/${slug}`)
        const all: MenuItem[] = data.categories?.flatMap((c: any) => c.items ?? []) ?? []
        setMenuItems(all)
      } catch { /* ignore */ }
    }
    setEditOrderId(order.id)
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
    if (!editOrderId || !tableId || editItems.length === 0) return
    setSaving(true)
    try {
      await api.patch(`/orders/${editOrderId}/items?tableId=${tableId}`, {
        items: editItems.map(({ menuItemId, quantity, notes }) => ({ menuItemId, quantity, notes: notes || undefined })),
      })
      setEditOrderId(null)
      toast.success('Pedido atualizado')
      fetchBill(true)
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao salvar alterações')
    } finally {
      setSaving(false)
    }
  }

  async function requestBill() {
    if (!tableId || requestingBill) return
    setRequestingBill(true)
    try {
      await api.post(`/orders/table/${tableId}/bill-request`)
      await api.post(`/orders/table/${tableId}/waiter-call`, { type: 'BILL' }).catch(() => {})
      toast.success('Garçom avisado! Aguarde.')
      fetchBill()
    } catch {
      toast.error('Erro ao solicitar a conta')
    } finally {
      setRequestingBill(false)
    }
  }

  if (loading) return <PageLoader />

  // ── Table bill mode ──────────────────────────────────────────────────────

  const ORDER_TIMELINE: { status: OrderStatus; icon: React.ElementType; label: string }[] = [
    { status: 'PENDING',   icon: Clock,      label: 'Novo pedido' },
    { status: 'PREPARING', icon: ChefHat,    label: 'Preparando' },
    { status: 'READY',     icon: Package,    label: 'Pronto' },
    { status: 'DELIVERED', icon: CheckCircle, label: 'Entregue' },
  ]

  if (isTableMode) {
    if (paid) {
      return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center">
          <div className="w-20 h-20 bg-emerald-100 rounded-3xl flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 size={36} className="text-emerald-600" />
          </div>
          <h2 className="text-2xl font-extrabold text-gray-900 mb-2">Conta fechada!</h2>
          <p className="text-gray-500 text-sm mb-8">Obrigado pela visita. Bom apetite!</p>
          <Link
            href={`/menu/${slug}`}
            className="bg-brand-500 text-white font-semibold px-8 py-3 rounded-2xl text-sm"
          >
            Voltar ao menu
          </Link>
        </div>
      )
    }

    if (hasPaidMyPart) {
      return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center">
          <div className="w-20 h-20 bg-emerald-100 rounded-3xl flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 size={36} className="text-emerald-600" />
          </div>
          <h2 className="text-2xl font-extrabold text-gray-900 mb-2">Você pagou sua parte!</h2>
          <p className="text-gray-500 text-sm mb-1">Obrigado pela visita.</p>
          <p className="text-gray-400 text-xs mb-8 max-w-xs">
            Se quiser continuar consumindo, escaneie novamente o QR Code da mesa.
          </p>
          <Link
            href={`/menu/${slug}`}
            className="bg-brand-500 text-white font-semibold px-8 py-3 rounded-2xl text-sm"
          >
            Voltar ao menu
          </Link>
        </div>
      )
    }

    const inProgress = bill?.inProgressOrders ?? []
    const hasActiveOrders = inProgress.length > 0
    const hasDeliveredItems = (bill?.items.length ?? 0) > 0
    const hasAnyOrders = hasActiveOrders || hasDeliveredItems

    return (
      <div className="min-h-screen bg-gray-50 pb-10">
        {/* Header */}
        <div className="bg-white border-b border-gray-100 px-4 pt-safe-top">
          <div className="flex items-center gap-3 py-4">
            <button
              onClick={() => router.push(tableId ? `/menu/${slug}?table=${tableId}` : `/menu/${slug}`)}
              className="w-9 h-9 bg-gray-100 rounded-xl flex items-center justify-center flex-shrink-0"
            >
              <ArrowLeft size={16} className="text-gray-700" />
            </button>
            <div className="flex-1 min-w-0">
              <h1 className="text-base font-bold text-gray-900 leading-tight">
                Conta da mesa {bill?.tableLabel ?? bill?.tableNumber ?? ''}
              </h1>
              {(bill?.customerGroups ?? []).length > 1 && (
                <p className="text-xs text-brand-500 font-semibold mt-0.5">
                  Mesa compartilhada · {bill!.customerGroups.length} pessoas
                </p>
              )}
            </div>
            <button
              onClick={() => fetchBill()}
              disabled={billLoading}
              className="w-9 h-9 bg-gray-100 rounded-xl flex items-center justify-center flex-shrink-0"
            >
              <Loader2 size={15} className={cn('text-gray-500', billLoading && 'animate-spin')} />
            </button>
          </div>
        </div>

        <div className="max-w-md mx-auto px-4 pt-5 space-y-4">
          {billLoading && !bill ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className="animate-spin text-brand-500" />
            </div>
          ) : (
            <>
              {/* Bill requested badge */}
              {bill?.billRequested && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center gap-3"
                >
                  <BellRing size={18} className="text-amber-500 flex-shrink-0" />
                  <p className="text-amber-800 text-sm font-medium">Conta solicitada — garçom a caminho</p>
                </motion.div>
              )}

              {/* In-progress orders — timeline */}
              {inProgress.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl border border-amber-100 overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-amber-50 flex items-center gap-2">
                    <Clock size={15} className="text-amber-500" />
                    <p className="font-bold text-gray-900 text-sm">Em andamento</p>
                    <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full font-semibold ml-auto">
                      Não cobrado
                    </span>
                  </div>
                  <div className="divide-y divide-gray-50">
                    {inProgress.map((order: any) => {
                      const orderGroupKey = order.customerId ?? order.guestId ?? null
                      const isMyOrder = myGroupKey !== null && orderGroupKey === myGroupKey
                      const currentIdx = ORDER_TIMELINE.findIndex((s) => s.status === order.status)
                      return (
                        <div key={order.id} className="px-5 py-4">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-bold text-gray-800">Pedido #{order.number}</span>
                            {isMyOrder && (
                              <Link
                                href={`/menu/${slug}/pedido/${order.id}`}
                                className="text-xs text-brand-500 font-semibold flex items-center gap-0.5"
                              >
                                Ver <ChevronRight size={11} />
                              </Link>
                            )}
                          </div>

                          {isMyOrder ? (
                            <>
                              {/* Mini timeline — only for own orders */}
                              <div className="flex items-center gap-0">
                                {ORDER_TIMELINE.map((step, idx) => {
                                  const Icon = step.icon
                                  const done = idx <= currentIdx
                                  const active = idx === currentIdx
                                  return (
                                    <div key={step.status} className="flex items-center flex-1 last:flex-none">
                                      <div className="flex flex-col items-center gap-1">
                                        <div className={cn(
                                          'w-7 h-7 rounded-xl flex items-center justify-center',
                                          active && 'bg-amber-500',
                                          !active && done && 'bg-emerald-100',
                                          !done && 'bg-gray-100'
                                        )}>
                                          <Icon size={13} className={cn(
                                            active && 'text-white',
                                            !active && done && 'text-emerald-600',
                                            !done && 'text-gray-300'
                                          )} />
                                        </div>
                                        <span className={cn(
                                          'text-[10px] font-semibold',
                                          active && 'text-amber-600',
                                          !active && done && 'text-emerald-600',
                                          !done && 'text-gray-300'
                                        )}>{step.label}</span>
                                      </div>
                                      {idx < ORDER_TIMELINE.length - 1 && (
                                        <div className={cn(
                                          'flex-1 h-0.5 mb-4 mx-1',
                                          idx < currentIdx ? 'bg-emerald-200' : 'bg-gray-100'
                                        )} />
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                              {/* Items summary */}
                              <div className="mt-3 space-y-1">
                                {order.items.map((item: any) => (
                                  <div key={item.id} className="flex items-center gap-2 text-xs text-gray-500">
                                    <span className="w-4 h-4 bg-gray-100 rounded text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                                      {item.quantity}
                                    </span>
                                    <span>{item.menuItem?.name ?? 'Item'}</span>
                                  </div>
                                ))}
                              </div>
                              {/* Edit / Cancel — only while PENDING */}
                              {order.status === 'PENDING' && (
                                <div className="flex gap-2 mt-3">
                                  <button
                                    onClick={() => openEdit(order)}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2 border border-brand-200 text-brand-600 rounded-xl text-xs font-semibold hover:bg-brand-50 active:scale-[0.98] transition-all"
                                  >
                                    <Pencil size={12} />
                                    Editar
                                  </button>
                                  <button
                                    onClick={() => setCancelOrderId(order.id)}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2 border border-red-200 text-red-600 rounded-xl text-xs font-semibold hover:bg-red-50 active:scale-[0.98] transition-all"
                                  >
                                    <Trash2 size={12} />
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </>
                          ) : (
                            /* Other user's order — show minimal info only */
                            <div className="flex items-center gap-2">
                              <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse flex-shrink-0" />
                              <span className="text-xs text-gray-500">Pedido em andamento</span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </motion.div>
              )}

              {/* Delivered items — grouped by customer */}
              {hasDeliveredItems ? (
                <>
                  {(bill!.customerGroups ?? []).length > 1 ? (
                    // Multiple customers: show each group; payment button only for own group
                    <AnimatePresence mode="popLayout">
                    {(bill!.customerGroups ?? [])
                      .filter((group) => group.items.length > 0)
                      .map((group) => {
                        const groupKey = group.customerId ?? group.guestId ?? group.customerName
                        const isPaid = paidGroupKey === groupKey
                        const isMyGroup = myGroupKey !== null && (
                          group.customerId === myGroupKey || group.guestId === myGroupKey
                        )
                        return (
                          <motion.div
                            key={groupKey}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -24, height: 0, marginBottom: 0 }}
                            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                            className={cn(
                              'bg-white rounded-2xl border overflow-hidden mb-4',
                              isMyGroup ? 'border-brand-100' : 'border-gray-100',
                            )}
                          >
                            <div className={cn(
                              'px-5 py-4 border-b flex items-center justify-between transition-colors',
                              isPaid ? 'border-emerald-100 bg-emerald-50' : isMyGroup ? 'border-brand-50 bg-brand-50/40' : 'border-gray-50',
                            )}>
                              <div className="flex items-center gap-2.5">
                                <div className={cn(
                                  'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold',
                                  isPaid ? 'bg-emerald-100 text-emerald-600' : isMyGroup ? 'bg-brand-500 text-white' : 'bg-gray-100 text-gray-500',
                                )}>
                                  {isPaid
                                    ? <CheckCircle2 size={15} />
                                    : getInitials(group.customerName)
                                  }
                                </div>
                                <div>
                                  <p className={cn('font-bold text-sm leading-tight', isPaid ? 'text-emerald-700' : 'text-gray-900')}>
                                    {group.customerName}
                                  </p>
                                  {isPaid && (
                                    <span className="text-[10px] font-bold text-emerald-600">Pago</span>
                                  )}
                                </div>
                              </div>
                              <span className={cn('text-sm font-extrabold', isPaid ? 'text-emerald-600' : isMyGroup ? 'text-brand-600' : 'text-gray-700')}>
                                {formatCurrency(group.subtotal)}
                              </span>
                            </div>
                            <div className="px-5 py-4 space-y-2">
                              {group.items.map((item) => (
                                <div key={`${item.menuItemId}-${item.unitPrice}`} className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 bg-gray-100 text-gray-600 rounded text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                                      {item.quantity}
                                    </span>
                                    <span className="text-sm text-gray-600">{item.name}</span>
                                  </div>
                                  <span className="text-sm text-gray-500 flex-shrink-0">
                                    {formatCurrency(item.total)}
                                  </span>
                                </div>
                              ))}
                            </div>
                            {!isPaid && isMyGroup && (
                              <div className="px-5 pb-4">
                                <button
                                  onClick={() => { setCheckoutGroup(group); setCheckoutOpen(true) }}
                                  className="w-full flex items-center justify-center gap-2 bg-brand-500 text-white font-bold py-3 rounded-xl text-sm hover:bg-brand-600 active:scale-[0.98] transition-all"
                                >
                                  <Receipt size={15} />
                                  Pagar minha parte · {formatCurrency(group.subtotal)}
                                </button>
                              </div>
                            )}
                          </motion.div>
                        )
                      })}
                    </AnimatePresence>
                  ) : (
                    // Single customer or ungrouped: show flat list
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05 }}
                      className="bg-white rounded-2xl border border-gray-100 overflow-hidden"
                    >
                      <div className="px-5 py-4 border-b border-gray-50 flex items-center gap-2">
                        <CheckCircle size={15} className="text-emerald-500" />
                        <p className="font-bold text-gray-900">Itens entregues</p>
                      </div>
                      <div className="px-5 py-4 space-y-3">
                        {bill!.items.map((item) => (
                          <div key={`${item.menuItemId}-${item.unitPrice}`} className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold flex items-center justify-center flex-shrink-0">
                                {item.quantity}
                              </span>
                              <span className="text-sm text-gray-800 font-medium">{item.name}</span>
                            </div>
                            <span className="text-sm font-semibold text-gray-700 flex-shrink-0">
                              {formatCurrency(item.total)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="px-5 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                        <span className="font-bold text-gray-900">Subtotal entregue</span>
                        <span className="font-extrabold text-xl text-gray-900">{formatCurrency(bill!.subtotal)}</span>
                      </div>
                    </motion.div>
                  )}
                </>
              ) : !hasActiveOrders ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl border border-gray-100 p-8 text-center"
                >
                  <UtensilsCrossed size={32} className="text-gray-200 mx-auto mb-3" />
                  <p className="text-gray-500 text-sm font-medium">Nenhum pedido ainda</p>
                  <p className="text-gray-400 text-xs mt-1">Faça um pedido pelo menu</p>
                  <Link
                    href={`/menu/${slug}`}
                    className="mt-4 inline-block bg-brand-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl"
                  >
                    Ver o menu
                  </Link>
                </motion.div>
              ) : null}

              {/* Actions */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="space-y-3"
              >
                {hasDeliveredItems ? (
                  <>
                    {/* Notify waiter — secondary action */}
                    {!bill!.billRequested && (
                      <button
                        onClick={requestBill}
                        disabled={requestingBill}
                        className="w-full flex items-center justify-center gap-2 bg-amber-50 border border-amber-200 text-amber-800 font-semibold py-3.5 rounded-2xl text-sm hover:bg-amber-100 active:scale-[0.98] transition-all disabled:opacity-60"
                      >
                        {requestingBill
                          ? <Loader2 size={16} className="animate-spin" />
                          : <BellRing size={16} />
                        }
                        {requestingBill ? 'Solicitando...' : 'Chamar garçom para pagar'}
                      </button>
                    )}

                    {/* Pay all — only shown when single customer or no groups */}
                    {(bill!.customerGroups ?? []).length <= 1 && (
                      <button
                        onClick={() => { setCheckoutGroup(null); setCheckoutOpen(true) }}
                        className="w-full flex items-center justify-center gap-2 bg-brand-500 text-white font-bold py-4 rounded-2xl text-base hover:bg-brand-600 active:scale-[0.98] transition-all shadow-lg shadow-brand-500/20"
                      >
                        <Receipt size={18} />
                        Pagar agora · {formatCurrency(bill!.subtotal)}
                      </button>
                    )}

                    {hasActiveOrders && (
                      <p className="text-center text-xs text-amber-600 font-medium">
                        {inProgress.length} pedido{inProgress.length > 1 ? 's' : ''} ainda em preparo — apenas itens entregues serão cobrados agora.
                      </p>
                    )}
                  </>
                ) : hasActiveOrders ? (
                  <p className="text-center text-xs text-gray-400 py-2">
                    Aguardando entrega dos pedidos para liberar o pagamento.
                  </p>
                ) : null}

                {/* Always show "go back to menu" */}
                <button
                  onClick={() => router.push(tableId ? `/menu/${slug}?table=${tableId}` : `/menu/${slug}`)}
                  className="w-full flex items-center justify-center gap-2 border border-gray-200 text-gray-600 font-semibold py-3.5 rounded-2xl text-sm hover:bg-gray-50 active:scale-[0.98] transition-all"
                >
                  <ArrowLeft size={16} />
                  Voltar ao menu
                </button>
              </motion.div>
            </>
          )}
        </div>

        <AnimatePresence>
          {checkoutOpen && bill && (
            <CheckoutModal
              bill={bill}
              open={checkoutOpen}
              onClose={() => { setCheckoutOpen(false); setCheckoutGroup(null) }}
              onSuccess={async (tableFreed) => {
                setCheckoutOpen(false)
                const groupKey = checkoutGroup
                  ? (checkoutGroup.customerId ?? checkoutGroup.guestId ?? checkoutGroup.customerName)
                  : null
                setCheckoutGroup(null)
                if (tableFreed) {
                  setPaid(true)
                } else if (groupKey && myGroupKey && (
                  checkoutGroup?.customerId === myGroupKey || checkoutGroup?.guestId === myGroupKey
                )) {
                  // Current user just paid their part — end their session
                  setHasPaidMyPart(true)
                  clearSession()
                  clearCart()
                } else {
                  // Another user paid — just refresh the bill
                  if (groupKey) setPaidGroupKey(groupKey)
                  setTimeout(() => {
                    setPaidGroupKey(null)
                    fetchBill(true)
                  }, 900)
                }
              }}
              slug={slug}
              tableId={tableId!}
              token={token}
              customerGroup={checkoutGroup}
            />
          )}
        </AnimatePresence>

        {/* Cancel confirmation */}
        <AnimatePresence>
          {cancelOrderId && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/40 z-50" onClick={() => setCancelOrderId(null)} />
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 24, scale: 0.97 }} transition={{ type: 'spring', damping: 25 }}
                className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl p-6 max-w-md mx-auto"
              >
                <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />
                <div className="w-14 h-14 bg-red-100 rounded-3xl flex items-center justify-center mx-auto mb-4">
                  <Trash2 size={24} className="text-red-500" />
                </div>
                <h3 className="text-lg font-extrabold text-gray-900 text-center mb-1">Cancelar pedido?</h3>
                <p className="text-gray-500 text-sm text-center mb-6">O pedido será cancelado e não será preparado.</p>
                <div className="flex gap-3">
                  <button onClick={() => setCancelOrderId(null)}
                    className="flex-1 py-3 border border-gray-200 text-gray-700 rounded-2xl text-sm font-semibold hover:bg-gray-50 transition-colors">
                    Voltar
                  </button>
                  <button onClick={cancelOrder} disabled={cancelling}
                    className="flex-1 py-3 bg-red-500 text-white rounded-2xl text-sm font-semibold hover:bg-red-600 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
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
          {editOrderId && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/40 z-50" onClick={() => setEditOrderId(null)} />
              <motion.div
                initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 40 }} transition={{ type: 'spring', damping: 28 }}
                className="fixed inset-x-0 bottom-0 z-50 bg-white rounded-t-3xl max-w-md mx-auto flex flex-col max-h-[85vh]"
              >
                <div className="flex items-center justify-between px-5 pt-5 pb-3 flex-shrink-0">
                  <div>
                    <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-3" />
                    <h3 className="text-lg font-extrabold text-gray-900">Editar pedido</h3>
                    <p className="text-xs text-gray-400 mt-0.5">Altere quantidades ou adicione itens</p>
                  </div>
                  <button onClick={() => setEditOrderId(null)} className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
                    <X size={15} className="text-gray-500" />
                  </button>
                </div>

                <div className="overflow-y-auto flex-1 px-5 pb-4 space-y-5">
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
                              <button onClick={() => setEditQty(item.menuItemId, -1)}
                                className="w-7 h-7 bg-white border border-gray-200 rounded-lg flex items-center justify-center hover:bg-gray-100 transition-colors">
                                <Minus size={13} />
                              </button>
                              <span className="w-5 text-center text-sm font-bold text-gray-800">{item.quantity}</span>
                              <button onClick={() => setEditQty(item.menuItemId, +1)}
                                className="w-7 h-7 bg-brand-500 text-white rounded-lg flex items-center justify-center hover:bg-brand-600 transition-colors">
                                <Plus size={13} />
                              </button>
                              <button onClick={() => removeEditItem(item.menuItemId)}
                                className="w-7 h-7 bg-red-50 text-red-500 rounded-lg flex items-center justify-center hover:bg-red-100 transition-colors ml-1">
                                <X size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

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
                              <button onClick={() => addEditItem(m)}
                                className="w-8 h-8 bg-brand-500 text-white rounded-xl flex items-center justify-center hover:bg-brand-600 transition-colors">
                                <Plus size={15} />
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="px-5 py-4 border-t border-gray-100 flex-shrink-0">
                  {editItems.length === 0 && (
                    <p className="text-xs text-red-500 text-center mb-3">O pedido precisa ter ao menos 1 item.</p>
                  )}
                  <button
                    onClick={saveEdit}
                    disabled={saving || editItems.length === 0}
                    className="w-full bg-brand-500 text-white font-bold py-4 rounded-2xl text-base flex items-center justify-center gap-2 disabled:opacity-60 hover:bg-brand-600 active:scale-[0.98] transition-all"
                  >
                    {saving && <Loader2 size={18} className="animate-spin" />}
                    Salvar alterações
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    )
  }

  // ── Account history mode ─────────────────────────────────────────────────

  if (!isAuthenticated()) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-16 h-16 bg-brand-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <ShoppingBag size={28} className="text-brand-500" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-1">Minha conta</h2>
        <p className="text-gray-500 text-sm mb-6 max-w-xs">
          Entre para ver seu cashback, histórico de pedidos e muito mais.
        </p>
        <button
          onClick={() => setAuthOpen(true)}
          className="bg-brand-500 text-white font-semibold px-8 py-3 rounded-2xl text-sm w-full max-w-xs"
        >
          Entrar ou criar conta
        </button>
        <Link href={`/menu/${slug}`} className="mt-4 text-sm text-gray-400">
          Voltar ao menu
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

  const name = data?.name ?? customer?.name ?? ''
  const totalOrders = data?.orders.length ?? 0
  const totalSpent = data?.orders.reduce((s, o) => s + o.total, 0) ?? 0
  const cashback = data?.cashback ?? 0

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 pt-safe-top">
        <div className="flex items-center gap-3 py-4">
          <Link
            href={`/menu/${slug}`}
            className="w-9 h-9 bg-gray-100 rounded-xl flex items-center justify-center flex-shrink-0"
          >
            <ArrowLeft size={16} className="text-gray-700" />
          </Link>
          <h1 className="flex-1 text-base font-bold text-gray-900">Minha conta</h1>
          <button
            onClick={() => {
              logout()
              router.push(`/menu/${slug}`)
            }}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-red-500 transition-colors px-2 py-1"
          >
            <LogOut size={15} />
            Sair
          </button>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 pt-5 space-y-4">
        {/* Profile card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl p-5 border border-gray-100"
        >
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-brand-100 rounded-2xl flex items-center justify-center flex-shrink-0">
              <span className="text-brand-600 font-bold text-lg">{getInitials(name)}</span>
            </div>
            <div className="min-w-0">
              <p className="font-bold text-gray-900 text-base leading-tight">{name}</p>
              <p className="text-gray-400 text-sm mt-0.5 truncate">{data?.email}</p>
            </div>
          </div>
        </motion.div>

        {/* Stats row */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="grid grid-cols-3 gap-3"
        >
          <div className="bg-white rounded-2xl p-4 border border-gray-100 text-center">
            <p className="text-2xl font-extrabold text-gray-900">{totalOrders}</p>
            <p className="text-xs text-gray-400 mt-0.5">Pedidos</p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-100 text-center">
            <p className="text-lg font-extrabold text-gray-900 leading-tight">
              {formatCurrency(totalSpent).replace('R$\u00a0', '')}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">Gasto total</p>
          </div>
          {cashbackEnabled && (
            <div className="bg-brand-50 rounded-2xl p-4 border border-brand-100 text-center">
              <p className="text-lg font-extrabold text-brand-600 leading-tight">
                {formatCurrency(cashback).replace('R$\u00a0', '')}
              </p>
              <p className="text-xs text-brand-400 mt-0.5">Cashback</p>
            </div>
          )}
        </motion.div>

        {/* Cashback card — only shown if restaurant has cashback enabled */}
        {cashbackEnabled && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-gradient-to-r from-brand-500 to-brand-600 rounded-2xl p-5 text-white"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-white/70 text-sm">Saldo de cashback</p>
                <p className="text-3xl font-extrabold mt-0.5">{formatCurrency(cashback)}</p>
                <p className="text-white/60 text-xs mt-1">Concedido após pagamento</p>
              </div>
              <div className="w-12 h-12 bg-white/15 rounded-2xl flex items-center justify-center">
                <Wallet size={22} className="text-white" />
              </div>
            </div>
          </motion.div>
        )}

        {/* Order history */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-gray-900">Histórico de pedidos</h2>
            {totalOrders > 0 && (
              <span className="text-xs text-gray-400">{totalOrders} {totalOrders === 1 ? 'pedido' : 'pedidos'}</span>
            )}
          </div>

          {!data?.orders.length ? (
            <div className="bg-white rounded-2xl p-8 border border-gray-100 text-center">
              <ShoppingBag size={32} className="text-gray-200 mx-auto mb-3" />
              <p className="text-gray-500 text-sm font-medium">Nenhum pedido ainda</p>
              <p className="text-gray-400 text-xs mt-1">Seus pedidos aparecerão aqui</p>
              <Link
                href={`/menu/${slug}`}
                className="mt-4 inline-block bg-brand-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl"
              >
                Ver o menu
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {data.orders.map((order, i) => {
                const status = STATUS_CONFIG[order.status]
                const itemSummary = order.items
                  .slice(0, 3)
                  .map((it) => `${it.quantity}x ${it.menuItem?.name ?? 'Item'}`)
                  .join(' · ')
                const hasMore = order.items.length > 3
                const isActive = order.status === 'PENDING' || order.status === 'PREPARING' || order.status === 'READY'

                return (
                  <motion.div
                    key={order.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.12 + i * 0.04 }}
                  >
                    <Link
                      href={`/menu/${slug}/pedido/${order.id}`}
                      className={cn(
                        'block bg-white rounded-2xl border transition-all active:scale-[0.99]',
                        isActive ? 'border-brand-200 shadow-sm' : 'border-gray-100'
                      )}
                    >
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-900 text-sm">Pedido #{order.number}</span>
                              {isActive && (
                                <span className="flex items-center gap-1 text-[10px] font-bold text-brand-600 bg-brand-50 px-1.5 py-0.5 rounded-full">
                                  Ativo
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {formatDate(order.createdAt)} às {formatTime(order.createdAt)}
                              {order.table && ` · Mesa ${order.table.label ?? order.table.number}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className={cn('w-1.5 h-1.5 rounded-full', status.dot)} />
                            <span className={cn('text-xs font-semibold', status.text)}>{status.label}</span>
                          </div>
                        </div>

                        {itemSummary && (
                          <p className="text-xs text-gray-500 mt-2.5 leading-relaxed">
                            {itemSummary}{hasMore ? ` +${order.items.length - 3} mais` : ''}
                          </p>
                        )}

                        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-50">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-gray-900 text-sm">{formatCurrency(order.total)}</span>
                            {order.cashbackEarned > 0 && (
                              <span className="flex items-center gap-1 text-xs text-brand-500 font-medium">
                                <TrendingUp size={10} />
                                +{formatCurrency(order.cashbackEarned)}
                              </span>
                            )}
                          </div>
                          <ChevronRight size={14} className="text-gray-300" />
                        </div>
                      </div>
                    </Link>
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
