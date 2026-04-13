import { Server, Socket } from 'socket.io'
import { SOCKET_EVENTS } from '@eatin/shared'
import { prisma } from '../lib/prisma'

export function registerSocketHandlers(io: Server) {
  io.on('connection', (socket: Socket) => {
    console.log(`Socket connected: ${socket.id}`)

    // Customer joins their table room
    socket.on(SOCKET_EVENTS.JOIN_TABLE, ({ restaurantId, tableId }: { restaurantId: string; tableId: string }) => {
      socket.join(`table:${tableId}`)
      socket.join(`restaurant:${restaurantId}`)
      console.log(`Customer joined table:${tableId}`)
    })

    // Staff joins restaurant room
    socket.on(SOCKET_EVENTS.JOIN_RESTAURANT, (restaurantId: string) => {
      socket.join(`restaurant:${restaurantId}`)
      console.log(`Staff joined restaurant:${restaurantId}`)
    })

    // Kitchen staff joins kitchen room
    socket.on(SOCKET_EVENTS.JOIN_KITCHEN, (restaurantId: string) => {
      socket.join(`kitchen:${restaurantId}`)
      socket.join(`restaurant:${restaurantId}`)
      console.log(`Kitchen joined kitchen:${restaurantId}`)
    })

    // Kitchen updates order status via socket (alternative to REST)
    socket.on(
      SOCKET_EVENTS.KITCHEN_STATUS_CHANGE,
      async ({ orderId, status }: { orderId: string; status: string }) => {
        try {
          const order = await prisma.order.update({
            where: { id: orderId },
            data: { status: status as any },
            include: {
              items: { include: { menuItem: true } },
              table: true,
            },
          })

          const payload = { orderId: order.id, status: order.status, order }

          io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
          io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
          io.to(`table:${order.tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, order)

          if (status === 'READY') {
            io.to(`table:${order.tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_READY, order)
          }
        } catch (err) {
          socket.emit(SOCKET_EVENTS.ERROR, 'Erro ao atualizar status do pedido')
        }
      }
    )

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`)
    })
  })
}
