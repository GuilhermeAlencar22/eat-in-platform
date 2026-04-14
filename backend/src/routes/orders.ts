import { Router } from 'express'
import { z } from 'zod'
import { Server as SocketServer } from 'socket.io'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { verifyCustomerToken } from '../lib/jwt'
import { SOCKET_EVENTS } from '@eatin/shared'

const CASHBACK_RATE = 0.02 // 2% cashback

const router = Router()

const createOrderSchema = z.object({
  tableId: z.string(),
  restaurantId: z.string(),
  customerName: z.string().optional(),
  notes: z.string().optional(),
  useCashback: z.boolean().optional().default(false),
  items: z.array(
    z.object({
      menuItemId: z.string(),
      quantity: z.number().min(1),
      notes: z.string().optional(),
    })
  ).min(1),
})

const createPaymentSchema = z.object({
  method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'CASH']),
  splits: z.array(
    z.object({
      name: z.string(),
      amount: z.number().min(0.01),
    })
  ).optional(),
})

// Public - create order (customer)
router.post('/', async (req, res, next) => {
  try {
    const data = createOrderSchema.parse(req.body)
    const io: SocketServer = req.app.get('io')

    // Resolve customer from token (optional)
    let customer: { id: string; name: string; cashback: number } | null = null
    const authHeader = req.headers.authorization
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const payload = verifyCustomerToken(authHeader.slice(7))
        customer = await prisma.customer.findUnique({
          where: { id: payload.customerId },
          select: { id: true, name: true, cashback: true },
        })
      } catch { /* guest */ }
    }

    // Validate table
    const table = await prisma.table.findFirst({
      where: { id: data.tableId, restaurantId: data.restaurantId, isActive: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    // Fetch menu items and calculate subtotal
    const menuItems = await prisma.menuItem.findMany({
      where: {
        id: { in: data.items.map((i) => i.menuItemId) },
        available: true,
        category: { restaurantId: data.restaurantId },
      },
    })
    if (menuItems.length !== data.items.length) {
      return res.status(400).json({ error: 'Um ou mais itens estão indisponíveis' })
    }

    const menuItemMap = new Map(menuItems.map((m) => [m.id, m]))
    const subtotal = data.items.reduce((sum, item) => {
      return sum + menuItemMap.get(item.menuItemId)!.price * item.quantity
    }, 0)

    // Apply cashback discount
    let cashbackUsed = 0
    if (data.useCashback && customer && customer.cashback > 0) {
      cashbackUsed = Math.min(customer.cashback, subtotal)
      if (cashbackUsed < customer.cashback) {
        // deduct used cashback from customer
      }
    }
    const total = Math.max(0, subtotal - cashbackUsed)

    // Get next order number
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const lastOrder = await prisma.order.findFirst({
      where: { restaurantId: data.restaurantId, createdAt: { gte: todayStart } },
      orderBy: { number: 'desc' },
    })
    const orderNumber = (lastOrder?.number ?? 0) + 1

    const order = await prisma.order.create({
      data: {
        number: orderNumber,
        tableId: data.tableId,
        restaurantId: data.restaurantId,
        customerId: customer?.id,
        customerName: customer ? customer.name : data.customerName,
        notes: data.notes,
        total,
        cashbackUsed,
        status: 'PENDING',
        items: {
          create: data.items.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
            price: menuItemMap.get(item.menuItemId)!.price,
            notes: item.notes,
          })),
        },
      },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    // Deduct used cashback from customer
    if (customer && cashbackUsed > 0) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { cashback: { decrement: cashbackUsed } },
      })
    }

    io.to(`restaurant:${data.restaurantId}`).emit(SOCKET_EVENTS.ORDER_NEW, order)
    io.to(`kitchen:${data.restaurantId}`).emit(SOCKET_EVENTS.ORDER_NEW, order)

    return res.status(201).json(order)
  } catch (err) { next(err) }
})

// Public - get order by ID (customer tracking)
router.get('/:orderId', async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: {
        items: { include: { menuItem: true } },
        table: true,
        payment: { include: { splits: true } },
      },
    })

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado' })
    }

    return res.json(order)
  } catch (err) {
    next(err)
  }
})

// Protected - get all orders for restaurant
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const { status, tableId, date } = req.query

    const where: Record<string, unknown> = {
      restaurantId: req.staff!.restaurantId,
    }

    if (status && typeof status === 'string') {
      where.status = status
    }

    if (tableId && typeof tableId === 'string') {
      where.tableId = tableId
    }

    if (date && typeof date === 'string') {
      const start = new Date(date)
      start.setHours(0, 0, 0, 0)
      const end = new Date(date)
      end.setHours(23, 59, 59, 999)
      where.createdAt = { gte: start, lte: end }
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: { include: { menuItem: true } },
        table: true,
        payment: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    return res.json(orders)
  } catch (err) {
    next(err)
  }
})

// Public - create payment for order
router.post('/:orderId/payment', async (req, res, next) => {
  try {
    const data = createPaymentSchema.parse(req.body)
    const io: SocketServer = req.app.get('io')

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { payment: true },
    })

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado' })
    }

    if (order.payment) {
      return res.status(400).json({ error: 'Pedido já possui pagamento' })
    }

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        method: data.method,
        amount: order.total,
        status: 'COMPLETED',
        splits: data.splits
          ? {
              create: data.splits.map((s) => ({
                name: s.name,
                amount: s.amount,
                paid: true,
              })),
            }
          : undefined,
      },
      include: { splits: true },
    })

    // Calculate and credit cashback to customer
    const cashbackEarned = parseFloat((order.total * CASHBACK_RATE).toFixed(2))
    await prisma.order.update({
      where: { id: order.id },
      data: { status: 'DELIVERED', cashbackEarned },
    })

    if (order.customerId && cashbackEarned > 0) {
      await prisma.customer.update({
        where: { id: order.customerId },
        data: { cashback: { increment: cashbackEarned } },
      })
    }

    io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, {
      orderId: order.id,
      status: 'DELIVERED',
    })

    return res.json({ ...payment, cashbackEarned })
  } catch (err) {
    next(err)
  }
})

export default router
