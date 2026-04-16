import type { Order, OrderStatus } from './types'

export const SOCKET_EVENTS = {
  // Connection
  JOIN_RESTAURANT: 'join:restaurant',
  JOIN_TABLE: 'join:table',
  JOIN_KITCHEN: 'join:kitchen',

  // Orders - emit to kitchen/restaurant
  ORDER_NEW: 'order:new',
  ORDER_STATUS_UPDATED: 'order:status_updated',
  ORDER_ITEM_READY: 'order:item_ready',
  ORDER_CANCELLED: 'order:cancelled',

  // Kitchen control
  KITCHEN_ORDER_ACCEPTED: 'kitchen:order_accepted',
  KITCHEN_STATUS_CHANGE: 'kitchen:status_change',

  // Table updates (customer facing)
  TABLE_ORDER_UPDATE: 'table:order_update',
  TABLE_ORDER_READY: 'table:order_ready',

  // Waiter call
  CALL_WAITER: 'table:call_waiter',
  WAITER_CALL_STATUS: 'table:waiter_call_status',

  // Bill flow
  TABLE_BILL_REQUESTED: 'table:bill_requested',
  TABLE_BILL_CLOSED: 'table:bill_closed',

  // System
  ERROR: 'error',
} as const

export interface ServerToClientEvents {
  [SOCKET_EVENTS.ORDER_NEW]: (order: Order) => void
  [SOCKET_EVENTS.ORDER_STATUS_UPDATED]: (payload: { orderId: string; status: OrderStatus; order: Order }) => void
  [SOCKET_EVENTS.TABLE_ORDER_UPDATE]: (order: Order) => void
  [SOCKET_EVENTS.TABLE_ORDER_READY]: (order: Order) => void
  [SOCKET_EVENTS.ERROR]: (message: string) => void
}

export interface ClientToServerEvents {
  [SOCKET_EVENTS.JOIN_RESTAURANT]: (restaurantId: string) => void
  [SOCKET_EVENTS.JOIN_TABLE]: (payload: { restaurantId: string; tableId: string }) => void
  [SOCKET_EVENTS.JOIN_KITCHEN]: (restaurantId: string) => void
  [SOCKET_EVENTS.KITCHEN_STATUS_CHANGE]: (payload: { orderId: string; status: OrderStatus }) => void
}
