import { Router } from 'express'
import { z } from 'zod'
import { Server as SocketServer } from 'socket.io'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { SOCKET_EVENTS } from '@eatin/shared'

const router = Router()

// Get active orders for kitchen view
router.get('/orders', requireAuth, async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: {
        restaurantId: req.staff!.restaurantId,
        status: { in: ['PENDING', 'PREPARING', 'READY'] },
      },
      include: {
        items: { include: { menuItem: true } },
        table: true,
      },
      orderBy: { createdAt: 'asc' },
    })

    return res.json(orders)
  } catch (err) {
    next(err)
  }
})

// Update order status
router.patch('/orders/:orderId/status', requireAuth, async (req, res, next) => {
  try {
    const { status } = z
      .object({ status: z.enum(['PENDING', 'PREPARING', 'READY', 'DELIVERED', 'CANCELLED']) })
      .parse(req.body)

    const io: SocketServer = req.app.get('io')

    const order = await prisma.order.findFirst({
      where: {
        id: req.params.orderId,
        restaurantId: req.staff!.restaurantId,
      },
      include: {
        items: { include: { menuItem: true } },
        table: true,
      },
    })

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado' })
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status },
      include: {
        items: { include: { menuItem: true } },
        table: true,
      },
    })

    const payload = {
      orderId: updated.id,
      status: updated.status,
      order: updated,
    }

    // Emit to all relevant rooms
    io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    io.to(`table:${order.tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, updated)

    if (status === 'READY') {
      io.to(`table:${order.tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_READY, updated)
    }

    return res.json(updated)
  } catch (err) {
    next(err)
  }
})

export default router
