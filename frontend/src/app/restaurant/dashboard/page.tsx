'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  TrendingUp,
  ShoppingBag,
  Users,
  LayoutGrid,
  RefreshCw,
  ArrowUpRight,
  Clock,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { api } from '@/lib/api'
import { connectSocket } from '@/lib/socket'
import { SOCKET_EVENTS } from '@eatin/shared'
import { useAuthStore } from '@/store/auth'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { OrderStatusBadge } from '@/components/customer/OrderStatusBadge'
import { formatCurrency, formatTime } from '@/lib/utils'
import type { DashboardStats, Order, OrderStatus } from '@eatin/shared'
import { cn } from '@/lib/utils'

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

    socket.on(SOCKET_EVENTS.ORDER_NEW, () => fetchData())
    socket.on(SOCKET_EVENTS.ORDER_STATUS_UPDATED, () => fetchData())

    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NEW)
      socket.off(SOCKET_EVENTS.ORDER_STATUS_UPDATED)
    }
  }, [fetchData, user?.restaurant.id])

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
            className="w-9 h-9 bg-white/[0.05] rounded-xl flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-all"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Faturamento hoje',
                value: formatCurrency(stats?.todayRevenue ?? 0),
                icon: TrendingUp,
                color: 'text-emerald-400',
                bg: 'bg-emerald-400/10',
                change: '+12%',
              },
              {
                label: 'Pedidos hoje',
                value: String(stats?.totalOrders ?? 0),
                icon: ShoppingBag,
                color: 'text-blue-400',
                bg: 'bg-blue-400/10',
                change: `${stats?.activeOrders ?? 0} ativos`,
              },
              {
                label: 'Ticket médio',
                value: formatCurrency(stats?.averageTicket ?? 0),
                icon: ArrowUpRight,
                color: 'text-purple-400',
                bg: 'bg-purple-400/10',
                change: 'por pedido',
              },
              {
                label: 'Mesas ocupadas',
                value: `${stats?.tablesOccupied ?? 0}/${stats?.totalTables ?? 0}`,
                icon: LayoutGrid,
                color: 'text-brand-400',
                bg: 'bg-brand-400/10',
                change: `${stats?.totalTables ? Math.round(((stats.tablesOccupied ?? 0) / stats.totalTables) * 100) : 0}% ocupação`,
              },
            ].map((card, i) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className="bg-white border border-gray-100 rounded-2xl p-5"
              >
                <div className="flex items-center justify-between mb-3">
                  <p className="text-gray-400 text-xs">{card.label}</p>
                  <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center', card.bg)}>
                    <card.icon size={16} className={card.color} />
                  </div>
                </div>
                <p className="text-gray-900 text-2xl font-bold">
                  {loading ? '—' : card.value}
                </p>
                <p className={cn('text-xs mt-1.5 font-medium', card.color)}>{card.change}</p>
              </motion.div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Revenue chart */}
            <div className="lg:col-span-2 bg-white border border-gray-100 rounded-2xl p-5">
              <p className="text-gray-900 font-semibold mb-4">Faturamento por hora</p>
              {stats?.revenueByHour && stats.revenueByHour.some((h) => h.revenue > 0) ? (
                <RevenueBarChart data={stats.revenueByHour} />
              ) : (
                <div className="h-40 flex items-center justify-center">
                  <p className="text-gray-600 text-sm">Sem dados para hoje</p>
                </div>
              )}
            </div>

            {/* Top items */}
            <div className="bg-white border border-gray-100 rounded-2xl p-5">
              <p className="text-gray-900 font-semibold mb-4">Mais pedidos hoje</p>
              {stats?.topItems && stats.topItems.length > 0 ? (
                <div className="space-y-3">
                  {stats.topItems.map((item, i) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-lg bg-brand-100 text-brand-600 text-xs font-bold flex items-center justify-center flex-shrink-0">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-gray-900 text-sm font-medium truncate">{item.name}</p>
                        <p className="text-gray-500 text-xs">{item.quantity}x • {formatCurrency(item.revenue)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-600 text-sm">Sem pedidos hoje</p>
              )}
            </div>
          </div>

          {/* Recent orders */}
          <div className="bg-white border border-gray-100 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="text-gray-900 font-semibold">Pedidos recentes</p>
              <a href="/restaurant/pedidos" className="text-brand-400 text-xs font-semibold hover:text-brand-300 transition-colors">
                Ver todos →
              </a>
            </div>

            {recentOrders.length === 0 ? (
              <p className="text-gray-600 text-sm py-4 text-center">Nenhum pedido ainda</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100">
                      {['Pedido', 'Mesa', 'Cliente', 'Itens', 'Total', 'Status', 'Horário'].map((h) => (
                        <th key={h} className="text-left text-gray-500 font-medium py-2 pr-4 text-xs">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {recentOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 pr-4 font-bold text-gray-900">#{order.number}</td>
                        <td className="py-3 pr-4 text-gray-700">Mesa {order.table?.number}</td>
                        <td className="py-3 pr-4 text-gray-600">{order.customerName ?? '—'}</td>
                        <td className="py-3 pr-4 text-gray-600">{order.items.length} item(s)</td>
                        <td className="py-3 pr-4 font-semibold text-gray-900">{formatCurrency(order.total)}</td>
                        <td className="py-3 pr-4">
                          <OrderStatusBadge status={order.status as OrderStatus} />
                        </td>
                        <td className="py-3 text-gray-500 text-xs">
                          <span className="flex items-center gap-1">
                            <Clock size={10} />
                            {formatTime(order.createdAt)}
                          </span>
                        </td>
                      </tr>
                    ))}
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

function RevenueBarChart({ data }: { data: { hour: number; revenue: number }[] }) {
  const maxRevenue = Math.max(...data.map((d) => d.revenue), 1)
  const activeBars = data.filter((d) => d.revenue > 0)
  const currentHour = new Date().getHours()

  return (
    <div className="flex items-end gap-1 h-40">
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
                  'w-full rounded-t-md transition-all',
                  isCurrent ? 'bg-brand-500' : hasData ? 'bg-brand-500/40' : 'bg-white/[0.04]'
                )}
                style={{ height: `${Math.max(height, hasData ? 4 : 2)}%` }}
              />
            </div>
            {(d.hour % 3 === 0) && (
              <span className="text-[9px] text-gray-600 flex-shrink-0">{d.hour}h</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
