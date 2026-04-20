'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  TrendingUp,
  ShoppingBag,
  LayoutGrid,
  RefreshCw,
  Clock,
  Bike,
  Banknote,
  Gift,
  CreditCard,
  Wallet,
} from 'lucide-react'
import { api } from '@/lib/api'
import { connectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import { useAuthStore } from '@/store/auth'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { OrderStatusBadge } from '@/components/customer/OrderStatusBadge'
import { formatCurrency, formatTime } from '@/lib/utils'
import type { DashboardStats, Order, OrderStatus } from '@eatin/shared'
import { cn } from '@/lib/utils'

// ─── Payment badge ────────────────────────────────────────────────────────────

const PAYMENT_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  PAID:             { label: 'Pago',      color: 'text-emerald-700', bg: 'bg-emerald-50' },
  AWAITING_PAYMENT: { label: 'Pendente',  color: 'text-amber-700',   bg: 'bg-amber-50'   },
  PARTIALLY_PAID:   { label: 'Parcial',   color: 'text-blue-700',    bg: 'bg-blue-50'    },
}

function PaymentBadge({ status }: { status: string }) {
  const cfg = PAYMENT_CONFIG[status] ?? { label: status, color: 'text-gray-600', bg: 'bg-gray-50' }
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold', cfg.bg, cfg.color)}>
      {cfg.label}
    </span>
  )
}

// ─── Order type badge ─────────────────────────────────────────────────────────

function TypeBadge({ type }: { type: string }) {
  const isDelivery = type === 'DELIVERY'
  return (
    <span className={cn(
      'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold',
      isDelivery ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'
    )}>
      {isDelivery ? <Bike size={10} /> : <LayoutGrid size={10} />}
      {isDelivery ? 'Delivery' : 'Mesa'}
    </span>
  )
}

// ─── Revenue bar chart ────────────────────────────────────────────────────────

function RevenueBarChart({ data }: { data: { hour: number; revenue: number }[] }) {
  const maxRevenue = Math.max(...data.map((d) => d.revenue), 1)
  const currentHour = new Date().getHours()

  return (
    <div className="flex items-end gap-1 h-36">
      {data.map((d) => {
        const height = (d.revenue / maxRevenue) * 100
        const isCurrent = d.hour === currentHour
        const hasData = d.revenue > 0

        return (
          <div key={d.hour} className="flex-1 flex flex-col items-center gap-1 group relative">
            {hasData && (
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                {formatCurrency(d.revenue)}
              </div>
            )}
            <div className="w-full flex flex-col justify-end" style={{ height: '100%' }}>
              <div
                className={cn(
                  'w-full rounded-t-sm transition-all',
                  isCurrent ? 'bg-brand-500' : hasData ? 'bg-brand-400/40' : 'bg-gray-100'
                )}
                style={{ height: `${Math.max(height, hasData ? 4 : 2)}%` }}
              />
            </div>
            {d.hour % 4 === 0 && (
              <span className="text-[9px] text-gray-400 flex-shrink-0">{d.hour}h</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [recentOrders, setRecentOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const { user } = useAuthStore()

  const fetchData = useCallback(async () => {
    try {
      const [statsRes, ordersRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/orders/recent'),
      ])
      setStats(statsRes.data)
      setRecentOrders(ordersRes.data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
    const socket = connectSocket()
    if (user?.restaurant.id) {
      socket.emit(SOCKET_EVENTS.JOIN_RESTAURANT, user.restaurant.id)
    }
    socket.on(SOCKET_EVENTS.ORDER_NEW, fetchData)
    socket.on(SOCKET_EVENTS.ORDER_STATUS_UPDATED, fetchData)
    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NEW, fetchData)
      socket.off(SOCKET_EVENTS.ORDER_STATUS_UPDATED, fetchData)
    }
  }, [fetchData, user?.restaurant.id])

  // Derived stats from recent orders
  const deliveryOrders = recentOrders.filter((o) => (o as any).orderType === 'DELIVERY')
  const totalCashbackEarned = recentOrders.reduce((s, o) => s + Number((o as any).cashbackEarned ?? 0), 0)
  const totalCashbackUsed   = recentOrders.reduce((s, o) => s + Number((o as any).cashbackUsed ?? 0), 0)

  const dash = (v: string) => loading ? '—' : v

  return (
    <RestaurantLayout>
      <div className="flex-1 overflow-y-auto bg-gray-50">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-white">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Dashboard</h1>
            <p className="text-sm text-gray-500">
              {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <button
            onClick={fetchData}
            className="w-9 h-9 bg-gray-50 border border-gray-100 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-all"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        <div className="p-6 space-y-6">

          {/* ── Seção: Pedidos ── */}
          <section>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Pedidos</p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                label="Total hoje"
                value={dash(String(stats?.totalOrders ?? 0))}
                icon={ShoppingBag}
                iconColor="text-blue-500"
                iconBg="bg-blue-50"
                sub={`${stats?.activeOrders ?? 0} ativos`}
                loading={loading}
              />
              <KpiCard
                label="Mesas ocupadas"
                value={dash(`${stats?.tablesOccupied ?? 0}/${stats?.totalTables ?? 0}`)}
                icon={LayoutGrid}
                iconColor="text-brand-500"
                iconBg="bg-brand-50"
                sub={`${stats?.totalTables ? Math.round(((stats.tablesOccupied ?? 0) / stats.totalTables) * 100) : 0}% ocupação`}
                loading={loading}
              />
              <KpiCard
                label="Delivery (recentes)"
                value={dash(String(deliveryOrders.length))}
                icon={Bike}
                iconColor="text-indigo-500"
                iconBg="bg-indigo-50"
                sub="últimos 20 pedidos"
                loading={loading}
              />
              <KpiCard
                label="Ticket médio"
                value={dash(formatCurrency(stats?.averageTicket ?? 0))}
                icon={TrendingUp}
                iconColor="text-purple-500"
                iconBg="bg-purple-50"
                sub="por pedido pago"
                loading={loading}
              />
            </div>
          </section>

          {/* ── Seção: Financeiro ── */}
          <section>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Financeiro</p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                label="Faturamento hoje"
                value={dash(formatCurrency(stats?.todayRevenue ?? 0))}
                icon={Banknote}
                iconColor="text-emerald-500"
                iconBg="bg-emerald-50"
                sub="pedidos pagos"
                loading={loading}
              />
              <KpiCard
                label="Cashback gerado"
                value={dash(formatCurrency(totalCashbackEarned))}
                icon={Gift}
                iconColor="text-rose-500"
                iconBg="bg-rose-50"
                sub="últimos 20 pedidos"
                loading={loading}
              />
              <KpiCard
                label="Cashback utilizado"
                value={dash(formatCurrency(totalCashbackUsed))}
                icon={Wallet}
                iconColor="text-amber-500"
                iconBg="bg-amber-50"
                sub="desconto aplicado"
                loading={loading}
              />
              <KpiCard
                label="Pedidos pagos"
                value={dash(String(recentOrders.filter((o) => (o as any).paymentStatus === 'PAID').length))}
                icon={CreditCard}
                iconColor="text-teal-500"
                iconBg="bg-teal-50"
                sub={`de ${recentOrders.length} recentes`}
                loading={loading}
              />
            </div>
          </section>

          {/* ── Gráfico + Top items ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-gray-100 rounded-2xl p-5">
              <p className="text-gray-900 font-semibold mb-4">Faturamento por hora</p>
              {stats?.revenueByHour && stats.revenueByHour.some((h) => h.revenue > 0) ? (
                <RevenueBarChart data={stats.revenueByHour} />
              ) : (
                <div className="h-36 flex items-center justify-center">
                  <p className="text-gray-400 text-sm">Sem dados para hoje</p>
                </div>
              )}
            </div>

            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <p className="text-gray-900 font-semibold mb-4">Mais pedidos hoje</p>
              {stats?.topItems && stats.topItems.length > 0 ? (
                <div className="space-y-3">
                  {stats.topItems.map((item, i) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-lg bg-brand-50 text-brand-600 text-xs font-bold flex items-center justify-center flex-shrink-0">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-gray-900 text-sm font-medium truncate">{item.name}</p>
                        <p className="text-gray-400 text-xs">{item.quantity}x · {formatCurrency(item.revenue)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 text-sm">Sem pedidos hoje</p>
              )}
            </div>
          </div>

          {/* ── Pedidos recentes ── */}
          <div className="bg-white border border-gray-100 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="text-gray-900 font-semibold">Pedidos recentes</p>
              <a href="/restaurant/pedidos" className="text-brand-500 text-xs font-semibold hover:text-brand-600 transition-colors">
                Ver todos →
              </a>
            </div>

            {recentOrders.length === 0 ? (
              <p className="text-gray-400 text-sm py-4 text-center">Nenhum pedido ainda</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100">
                      {['#', 'Tipo', 'Cliente', 'Itens', 'Total', 'Cashback', 'Pagamento', 'Status', 'Hora'].map((h) => (
                        <th key={h} className="text-left text-gray-400 font-medium py-2 pr-4 text-xs whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {recentOrders.map((order) => {
                      const o = order as any
                      return (
                        <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                          <td className="py-3 pr-4 font-bold text-gray-900 whitespace-nowrap">#{order.number}</td>
                          <td className="py-3 pr-4">
                            <TypeBadge type={o.orderType ?? 'TABLE'} />
                          </td>
                          <td className="py-3 pr-4 text-gray-600 max-w-[120px] truncate">
                            {order.customerName ?? (o.orderType === 'TABLE' ? `Mesa ${o.table?.number ?? '—'}` : '—')}
                          </td>
                          <td className="py-3 pr-4 text-gray-500">{order.items.length}x</td>
                          <td className="py-3 pr-4 font-semibold text-gray-900 whitespace-nowrap">{formatCurrency(order.total)}</td>
                          <td className="py-3 pr-4 text-xs text-gray-500 whitespace-nowrap">
                            {Number(o.cashbackEarned) > 0 ? (
                              <span className="text-rose-600 font-medium">+{formatCurrency(o.cashbackEarned)}</span>
                            ) : '—'}
                          </td>
                          <td className="py-3 pr-4">
                            <PaymentBadge status={o.paymentStatus ?? 'AWAITING_PAYMENT'} />
                          </td>
                          <td className="py-3 pr-4">
                            <OrderStatusBadge status={order.status as OrderStatus} />
                          </td>
                          <td className="py-3 text-gray-400 text-xs whitespace-nowrap">
                            <span className="flex items-center gap-1">
                              <Clock size={10} />
                              {formatTime(order.createdAt)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      </div>
    </RestaurantLayout>
  )
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  icon: Icon,
  iconColor,
  iconBg,
  sub,
  loading,
}: {
  label: string
  value: string
  icon: React.ElementType
  iconColor: string
  iconBg: string
  sub: string
  loading: boolean
}) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="text-gray-400 text-xs">{label}</p>
        <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center', iconBg)}>
          <Icon size={16} className={iconColor} />
        </div>
      </div>
      <p className="text-gray-900 text-2xl font-bold">{loading ? '—' : value}</p>
      <p className="text-gray-400 text-xs mt-1.5">{sub}</p>
    </div>
  )
}
