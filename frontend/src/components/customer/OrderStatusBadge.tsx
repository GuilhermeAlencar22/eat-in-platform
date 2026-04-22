import type { OrderStatus } from '@eatin/shared'
import { cn } from '@/lib/utils'

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; bg: string; dot: string }> = {
  PENDING: {
    label: 'Novo pedido',
    color: 'text-amber-700',
    bg: 'bg-amber-50',
    dot: 'bg-amber-400',
  },
  PREPARING: {
    label: 'Preparando',
    color: 'text-blue-700',
    bg: 'bg-blue-50',
    dot: 'bg-blue-500',
  },
  READY: {
    label: 'Pronto!',
    color: 'text-emerald-700',
    bg: 'bg-emerald-50',
    dot: 'bg-emerald-500',
  },
  DELIVERED: {
    label: 'Entregue',
    color: 'text-gray-600',
    bg: 'bg-gray-50',
    dot: 'bg-gray-400',
  },
  CANCELLED: {
    label: 'Cancelado',
    color: 'text-red-700',
    bg: 'bg-red-50',
    dot: 'bg-red-400',
  },
}

interface OrderStatusBadgeProps {
  status: OrderStatus
  className?: string
}

export function OrderStatusBadge({ status, className }: OrderStatusBadgeProps) {
  const config = STATUS_CONFIG[status]
  const isAnimated = status === 'PENDING' || status === 'PREPARING'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold',
        config.bg,
        config.color,
        className
      )}
    >
      <span className={cn('w-2 h-2 rounded-full', config.dot, isAnimated && 'animate-pulse-dot')} />
      {config.label}
    </span>
  )
}

export function getStatusConfig(status: OrderStatus) {
  return STATUS_CONFIG[status]
}
