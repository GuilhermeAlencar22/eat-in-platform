import { Router } from 'express'
import { z } from 'zod'
import { Server as SocketServer } from 'socket.io'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { SOCKET_EVENTS } from '@eatin/shared'

const router = Router()

// Get active orders for kitchen view (+ DELIVERED in the last 10 min for visibility)
router.get('/orders', requireAuth, async (req, res, next) => {
  try {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

    const orders = await prisma.order.findMany({
      where: {
        restaurantId: req.staff!.restaurantId,
        OR: [
          { status: { in: ['PENDING', 'PREPARING', 'READY'] } },
          { status: 'DELIVERED', updatedAt: { gte: twentyFourHoursAgo } },
        ],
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

    // Delivery orders must be paid before marking as DELIVERED
    if (order.orderType === 'DELIVERY' && status === 'DELIVERED' && order.paymentStatus !== 'PAID') {
      return res.status(400).json({ error: 'Pedido delivery precisa ser pago antes de ser marcado como entregue' })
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

// Mark delivery order as paid (restaurant confirms payment received)
router.patch('/orders/:orderId/mark-paid', requireAuth, async (req, res, next) => {
  try {
    const { method } = z
      .object({ method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'CASH']).default('CASH') })
      .parse(req.body)

    const io: SocketServer = req.app.get('io')

    const order = await prisma.order.findFirst({
      where: { id: req.params.orderId, restaurantId: req.staff!.restaurantId },
      include: { restaurant: { select: { cashbackEnabled: true, cashbackRate: true } } },
    })
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' })
    if (order.orderType !== 'DELIVERY') return res.status(400).json({ error: 'Apenas pedidos delivery' })
    if (order.paymentStatus === 'PAID') return res.status(400).json({ error: 'Pedido já pago' })

    const total = parseFloat(order.total.toString())
    const cashbackRate = parseFloat((order.restaurant?.cashbackRate ?? 0).toString())
    const cashbackEnabled = order.restaurant?.cashbackEnabled ?? false
    const cashbackEarned = cashbackEnabled && cashbackRate > 0 ? parseFloat((total * cashbackRate).toFixed(2)) : 0

    await prisma.payment.create({
      data: { orderId: order.id, method, amount: total, status: 'COMPLETED' },
    })

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { paymentStatus: 'PAID', cashbackEarned },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    if (order.customerId && cashbackEarned > 0) {
      await prisma.customer.update({
        where: { id: order.customerId },
        data: { cashback: { increment: cashbackEarned } },
      })
    }

    const payload = { orderId: updated.id, status: updated.status, order: updated }
    io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)

    return res.json(updated)
  } catch (err) { next(err) }
})

// Get active waiter calls
router.get('/waiter-calls', requireAuth, async (req, res, next) => {
  try {
    const calls = await prisma.waiterCall.findMany({
      where: {
        restaurantId: req.staff!.restaurantId,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
      },
      include: {
        table: { select: { number: true, label: true } },
      },
      orderBy: { createdAt: 'asc' },
    })

    return res.json(calls.map((c) => ({
      id: c.id,
      tableId: c.tableId,
      tableNumber: c.table.number,
      tableLabel: c.table.label,
      type: c.type,
      status: c.status,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })))
  } catch (err) { next(err) }
})

// Update waiter call status
router.patch('/waiter-calls/:callId', requireAuth, async (req, res, next) => {
  try {
    const { status } = z
      .object({ status: z.enum(['PENDING', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED']) })
      .parse(req.body)

    const io: SocketServer = req.app.get('io')

    const call = await prisma.waiterCall.findFirst({
      where: { id: req.params.callId, restaurantId: req.staff!.restaurantId },
      include: { table: { select: { number: true, label: true } } },
    })
    if (!call) return res.status(404).json({ error: 'Chamado não encontrado' })

    const updated = await prisma.waiterCall.update({
      where: { id: call.id },
      data: { status },
    })

    const payload = {
      callId: updated.id,
      tableId: updated.tableId,
      status: updated.status as any,
    }

    io.to(`table:${call.tableId}`).emit(SOCKET_EVENTS.WAITER_CALL_STATUS, payload)
    io.to(`restaurant:${call.restaurantId}`).emit(SOCKET_EVENTS.WAITER_CALL_STATUS, payload)
    io.to(`kitchen:${call.restaurantId}`).emit(SOCKET_EVENTS.WAITER_CALL_STATUS, payload)

    return res.json(updated)
  } catch (err) { next(err) }
})

export default router
