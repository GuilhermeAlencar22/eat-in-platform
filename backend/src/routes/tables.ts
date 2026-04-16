import { Router } from 'express'
import { z } from 'zod'
import { Server as SocketServer } from 'socket.io'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { SOCKET_EVENTS } from '@eatin/shared'

const router = Router()

// Public: resolve table by restaurantId + tableNumber (for dev simulation)
router.get('/resolve', async (req, res, next) => {
  try {
    const { restaurantId, tableNumber } = req.query as { restaurantId?: string; tableNumber?: string }
    if (!restaurantId || !tableNumber) {
      return res.status(400).json({ error: 'restaurantId e tableNumber são obrigatórios' })
    }
    const table = await prisma.table.findFirst({
      where: {
        restaurantId,
        number: parseInt(tableNumber, 10),
        isActive: true,
      },
      include: { restaurant: { select: { slug: true } } },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })
    return res.json({ tableId: table.id, slug: table.restaurant.slug })
  } catch (err) { next(err) }
})

// List tables with active order info
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const tables = await prisma.table.findMany({
      where: { restaurantId: req.staff!.restaurantId },
      orderBy: { number: 'asc' },
      include: {
        orders: {
          where: { status: { in: ['PENDING', 'PREPARING', 'READY'] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })
    return res.json(tables)
  } catch (err) { next(err) }
})

// Get single table
router.get('/:tableId', requireAuth, async (req, res, next) => {
  try {
    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurantId: req.staff!.restaurantId },
      include: {
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { items: { include: { menuItem: true } }, payment: true },
        },
      },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })
    return res.json(table)
  } catch (err) { next(err) }
})

// Configure table count — creates or deactivates tables to reach target
router.post('/configure', requireAuth, async (req, res, next) => {
  try {
    const { count } = z.object({ count: z.number().int().min(1).max(100) }).parse(req.body)
    const restaurantId = req.staff!.restaurantId

    const existing = await prisma.table.findMany({
      where: { restaurantId },
      orderBy: { number: 'asc' },
    })

    if (existing.length < count) {
      // Create missing tables
      const toCreate = Array.from({ length: count - existing.length }, (_, i) => ({
        number: existing.length + i + 1,
        label: `Mesa ${existing.length + i + 1}`,
        capacity: 4,
        restaurantId,
      }))
      await prisma.table.createMany({ data: toCreate })
    } else if (existing.length > count) {
      // Deactivate excess tables (keep for order history)
      const toDeactivate = existing.slice(count).map((t) => t.id)
      await prisma.table.updateMany({
        where: { id: { in: toDeactivate } },
        data: { isActive: false },
      })
      // Re-activate if increasing back
      const toActivate = existing.slice(0, count).map((t) => t.id)
      await prisma.table.updateMany({
        where: { id: { in: toActivate } },
        data: { isActive: true },
      })
    }

    const tables = await prisma.table.findMany({
      where: { restaurantId },
      orderBy: { number: 'asc' },
      include: {
        orders: {
          where: { status: { in: ['PENDING', 'PREPARING', 'READY'] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })
    return res.json(tables)
  } catch (err) { next(err) }
})

// Restaurant: get bill summary for a table (delivered, unpaid)
router.get('/:tableId/bill', requireAuth, async (req, res, next) => {
  try {
    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurantId: req.staff!.restaurantId },
      select: { id: true, number: true, label: true, restaurantId: true, tableStatus: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const deliveredOrders = await prisma.order.findMany({
      where: { tableId: table.id, status: 'DELIVERED', paymentStatus: { not: 'PAID' } },
      include: { items: { include: { menuItem: { select: { id: true, name: true } } } } },
      orderBy: { createdAt: 'asc' },
    })

    const inProgressOrders = await prisma.order.findMany({
      where: { tableId: table.id, status: { in: ['PENDING', 'PREPARING', 'READY'] } },
      include: { items: { include: { menuItem: { select: { id: true, name: true } } } } },
      orderBy: { createdAt: 'asc' },
    })

    const itemMap = new Map<string, { name: string; quantity: number; unitPrice: number; total: number }>()
    for (const order of deliveredOrders) {
      for (const item of order.items) {
        const key = `${item.menuItemId}:${item.price}`
        const existing = itemMap.get(key)
        if (existing) {
          existing.quantity += item.quantity
          existing.total += item.price * item.quantity
        } else {
          itemMap.set(key, {
            name: item.menuItem?.name ?? 'Item removido',
            quantity: item.quantity,
            unitPrice: item.price,
            total: item.price * item.quantity,
          })
        }
      }
    }

    const items = Array.from(itemMap.entries()).map(([key, v]) => ({
      menuItemId: key.split(':')[0],
      name: v.name,
      quantity: v.quantity,
      unitPrice: v.unitPrice,
      total: v.total,
    }))

    const subtotal = parseFloat(items.reduce((s, i) => s + i.total, 0).toFixed(2))

    return res.json({
      tableId: table.id,
      tableNumber: table.number,
      tableLabel: table.label,
      tableStatus: table.tableStatus,
      items,
      subtotal,
      deliveredOrders,
      inProgressOrders,
    })
  } catch (err) { next(err) }
})

// Restaurant: close table bill (mark all delivered orders paid, free table)
router.post('/:tableId/close-bill', requireAuth, async (req, res, next) => {
  try {
    const { method, tip } = z.object({
      method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'CASH']),
      tip: z.number().min(0).optional().default(0),
    }).parse(req.body)

    const io: SocketServer = req.app.get('io')

    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurantId: req.staff!.restaurantId },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const orders = await prisma.order.findMany({
      where: { tableId: table.id, status: 'DELIVERED', paymentStatus: { not: 'PAID' }, payment: { is: null } },
      include: { items: true },
    })

    if (orders.length === 0) {
      return res.status(400).json({ error: 'Nenhum pedido entregue sem pagamento encontrado' })
    }

    const subtotal = parseFloat(orders.reduce((s, o) =>
      s + o.items.reduce((is, i) => is + i.price * i.quantity, 0), 0).toFixed(2))
    const tipAmount = parseFloat((tip ?? 0).toFixed(2))
    const total = parseFloat((subtotal + tipAmount).toFixed(2))

    for (const order of orders) {
      const orderSubtotal = parseFloat(order.items.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2))
      const orderTip = orders.length === 1 ? tipAmount : parseFloat(((orderSubtotal / subtotal) * tipAmount).toFixed(2))
      const orderTotal = parseFloat((orderSubtotal + orderTip).toFixed(2))

      await prisma.payment.create({
        data: { orderId: order.id, method, amount: orderTotal, status: 'COMPLETED' },
      })
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'PAID', tip: orderTip, total: orderTotal },
      })
    }

    await prisma.table.update({
      where: { id: table.id },
      data: { tableStatus: 'FREE' },
    })

    io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.TABLE_BILL_CLOSED, {
      tableId: table.id,
      tableNumber: table.number,
    })
    io.to(`table:${table.id}`).emit(SOCKET_EVENTS.TABLE_BILL_CLOSED, {
      tableId: table.id,
      tableNumber: table.number,
    })

    return res.json({ success: true, subtotal, tip: tipAmount, total })
  } catch (err) { next(err) }
})

// Update table label/capacity
router.put('/:tableId', requireAuth, async (req, res, next) => {
  try {
    const { label, capacity } = z.object({
      label: z.string().optional(),
      capacity: z.number().int().min(1).optional(),
    }).parse(req.body)

    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurantId: req.staff!.restaurantId },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const updated = await prisma.table.update({
      where: { id: table.id },
      data: { label, capacity },
    })
    return res.json(updated)
  } catch (err) { next(err) }
})

export default router
