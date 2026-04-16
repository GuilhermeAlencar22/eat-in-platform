import { Router } from 'express'
import { z } from 'zod'
import { Server as SocketServer } from 'socket.io'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { verifyCustomerToken } from '../lib/jwt'
import { SOCKET_EVENTS } from '@eatin/shared'


const router = Router()

const createOrderSchema = z.object({
  tableId: z.string().optional(),
  restaurantId: z.string(),
  orderType: z.enum(['TABLE', 'DELIVERY']).optional().default('TABLE'),
  customerName: z.string().optional(),
  notes: z.string().optional(),
  useCashback: z.boolean().optional().default(false),
  tip: z.number().min(0).optional().default(0),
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
  tip: z.number().min(0).optional().default(0),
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

    // Business rules: TABLE requires tableId, DELIVERY requires customerName or logged-in customer
    if (data.orderType === 'TABLE') {
      if (!data.tableId) return res.status(400).json({ error: 'Mesa é obrigatória para pedidos de mesa' })
      const table = await prisma.table.findFirst({
        where: { id: data.tableId, restaurantId: data.restaurantId, isActive: true },
      })
      if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })
    }

    if (data.orderType === 'DELIVERY' && !customer && !data.customerName?.trim()) {
      return res.status(400).json({ error: 'Nome do cliente é obrigatório para pedidos delivery' })
    }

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

    // Fetch active promotions for this restaurant
    const now = new Date()
    const activePromos = await prisma.event.findMany({
      where: {
        restaurantId: data.restaurantId,
        type: 'PROMOTION',
        active: true,
        startDate: { lte: now },
        endDate: { gte: now },
      },
      include: { items: { select: { menuItemId: true } } },
    })

    function getDiscountedPrice(menuItemId: string, basePrice: number): number {
      let best = basePrice
      for (const promo of activePromos) {
        const applies = promo.items.length === 0 || promo.items.some((ei) => ei.menuItemId === menuItemId)
        if (!applies) continue
        let discounted = basePrice
        if (promo.discountType === 'PERCENTAGE' && promo.discountValue) {
          discounted = basePrice * (1 - promo.discountValue / 100)
        } else if (promo.discountType === 'FIXED' && promo.discountValue) {
          discounted = Math.max(0, basePrice - promo.discountValue)
        }
        if (discounted < best) best = discounted
      }
      return parseFloat(best.toFixed(2))
    }

    const subtotal = data.items.reduce((sum, item) => {
      const base = menuItemMap.get(item.menuItemId)!.price
      return sum + getDiscountedPrice(item.menuItemId, base) * item.quantity
    }, 0)

    // Fetch restaurant cashback config
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: data.restaurantId },
      select: { cashbackEnabled: true, cashbackRate: true },
    })
    const cashbackEnabled = restaurant?.cashbackEnabled ?? false

    // Apply cashback discount (only if restaurant allows it)
    let cashbackUsed = 0
    if (cashbackEnabled && data.useCashback && customer && customer.cashback > 0) {
      cashbackUsed = Math.min(customer.cashback, subtotal)
    }
    const tip = parseFloat((data.tip ?? 0).toFixed(2))
    const total = parseFloat(Math.max(0, subtotal - cashbackUsed + tip).toFixed(2))

    // Get next order number
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const lastOrder = await prisma.order.findFirst({
      where: { restaurantId: data.restaurantId, createdAt: { gte: todayStart } },
      orderBy: { number: 'desc' },
    })
    const orderNumber = (lastOrder?.number ?? 0) + 1

    const resolvedCustomerName = customer?.name ?? data.customerName?.trim() ?? null

    const order = await prisma.order.create({
      data: {
        number: orderNumber,
        orderType: data.orderType ?? 'TABLE',
        tableId: data.orderType === 'TABLE' ? (data.tableId ?? null) : null,
        restaurantId: data.restaurantId,
        ...(customer?.id ? { customerId: customer.id } : {}),
        ...(resolvedCustomerName ? { customerName: resolvedCustomerName } : {}),
        notes: data.notes ?? null,
        total,
        tip,
        cashbackUsed,
        status: 'PENDING',
        paymentStatus: 'AWAITING_PAYMENT',
        items: {
          create: data.items.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
            price: getDiscountedPrice(item.menuItemId, menuItemMap.get(item.menuItemId)!.price),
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

// Public - get active order by tableId or customerId (comanda recovery)
router.get('/active', async (req, res, next) => {
  try {
    const { tableId, customerId } = req.query as { tableId?: string; customerId?: string }

    if (!tableId && !customerId) {
      return res.status(400).json({ error: 'tableId ou customerId é obrigatório' })
    }

    // Also check customer token if no customerId provided
    let resolvedCustomerId = customerId
    if (!resolvedCustomerId) {
      const authHeader = req.headers.authorization
      if (authHeader?.startsWith('Bearer ')) {
        try {
          const payload = verifyCustomerToken(authHeader.slice(7))
          resolvedCustomerId = payload.customerId
        } catch { /* ignore */ }
      }
    }

    const where: Record<string, unknown> = {
      status: { in: ['PENDING', 'PREPARING', 'READY'] },
      payment: { is: null },
    }

    if (tableId) {
      where.tableId = tableId
    } else if (resolvedCustomerId) {
      where.customerId = resolvedCustomerId
      where.orderType = 'TABLE'
    }

    const order = await prisma.order.findFirst({
      where: where as import('@prisma/client').Prisma.OrderWhereInput,
      orderBy: { createdAt: 'desc' },
      include: {
        items: { include: { menuItem: true } },
        table: true,
        payment: { include: { splits: true } },
      },
    })

    if (!order) {
      return res.status(404).json({ error: 'Nenhuma comanda ativa encontrada' })
    }

    return res.json(order)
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

// Public - call waiter (TABLE orders only)
router.post('/:orderId/call-waiter', async (req, res, next) => {
  try {
    const io: SocketServer = req.app.get('io')
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      select: { id: true, number: true, restaurantId: true, tableId: true, orderType: true, table: { select: { number: true } } },
    })
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' })
    if (order.orderType !== 'TABLE' || !order.tableId) {
      return res.status(400).json({ error: 'Chamado de garçom disponível apenas para pedidos de mesa' })
    }

    const call = await prisma.waiterCall.create({
      data: {
        orderId: order.id,
        tableId: order.tableId,
        restaurantId: order.restaurantId,
        status: 'PENDING',
      },
    })

    const payload = {
      callId: call.id,
      orderId: order.id,
      orderNumber: order.number,
      tableNumber: order.table?.number ?? null,
      status: call.status,
    }

    io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.CALL_WAITER, payload)

    return res.json(call)
  } catch (err) { next(err) }
})

// Protected - update waiter call status
router.patch('/:orderId/call-waiter/:callId', requireAuth, async (req, res, next) => {
  try {
    const { status } = z
      .object({ status: z.enum(['PENDING', 'ATTENDING', 'DONE']) })
      .parse(req.body)

    const io: SocketServer = req.app.get('io')

    const call = await prisma.waiterCall.findFirst({
      where: { id: req.params.callId, restaurantId: req.staff!.restaurantId },
    })
    if (!call) return res.status(404).json({ error: 'Chamado não encontrado' })

    const updated = await prisma.waiterCall.update({
      where: { id: call.id },
      data: { status },
    })

    io.to(`table:${call.tableId}`).emit(SOCKET_EVENTS.WAITER_CALL_STATUS, {
      callId: updated.id,
      orderId: updated.orderId,
      status: updated.status,
    })

    return res.json(updated)
  } catch (err) { next(err) }
})

// Public - create payment for order
router.post('/:orderId/payment', async (req, res, next) => {
  try {
    const data = createPaymentSchema.parse(req.body)
    const io: SocketServer = req.app.get('io')

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { payment: true, restaurant: { select: { cashbackEnabled: true, cashbackRate: true } } },
    })

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado' })
    }

    if (order.payment) {
      return res.status(400).json({ error: 'Pedido já possui pagamento' })
    }

    // Apply tip to order total if provided at payment time
    const tip = parseFloat((data.tip ?? 0).toFixed(2))
    const orderTotalWithTip = tip > 0
      ? parseFloat((order.total + tip).toFixed(2))
      : order.total

    // Persist tip on order if provided
    if (tip > 0) {
      await prisma.order.update({
        where: { id: order.id },
        data: { tip, total: orderTotalWithTip },
      })
    }

    // Determine how much is being paid now
    const amountPaid = data.splits
      ? data.splits.reduce((s, sp) => s + sp.amount, 0)
      : orderTotalWithTip

    const isFullyPaid = parseFloat(amountPaid.toFixed(2)) >= orderTotalWithTip
    const paymentStatus = isFullyPaid ? 'PAID' : 'PARTIALLY_PAID'

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        method: data.method,
        amount: amountPaid,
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

    // Calculate and credit cashback to customer (only when fully paid and restaurant has cashback enabled)
    const restaurantCashbackEnabled = order.restaurant?.cashbackEnabled ?? false
    const restaurantCashbackRate = order.restaurant?.cashbackRate ?? 0
    const cashbackEarned = (isFullyPaid && restaurantCashbackEnabled && restaurantCashbackRate > 0)
      ? parseFloat((orderTotalWithTip * restaurantCashbackRate).toFixed(2))
      : 0

    await prisma.order.update({
      where: { id: order.id },
      data: {
        paymentStatus,
        ...(isFullyPaid ? { status: 'DELIVERED', cashbackEarned } : {}),
      },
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

// Public - get bill summary for a table (only DELIVERED order items)
router.get('/table/:tableId/bill', async (req, res, next) => {
  try {
    const { tableId } = req.params

    const table = await prisma.table.findUnique({
      where: { id: tableId },
      select: { id: true, number: true, label: true, restaurantId: true, tableStatus: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const orders = await prisma.order.findMany({
      where: {
        tableId,
        status: 'DELIVERED',
        paymentStatus: { not: 'PAID' },
      },
      include: {
        items: { include: { menuItem: { select: { id: true, name: true } } } },
        payment: true,
      },
      orderBy: { createdAt: 'asc' },
    })

    // Also fetch in-progress orders so frontend can show them as "pending delivery"
    const inProgressOrders = await prisma.order.findMany({
      where: {
        tableId,
        status: { in: ['PENDING', 'PREPARING', 'READY'] },
      },
      include: {
        items: { include: { menuItem: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    })

    // Group delivered items by menuItemId
    const itemMap = new Map<string, { name: string; quantity: number; unitPrice: number; total: number }>()
    for (const order of orders) {
      for (const item of order.items) {
        const key = `${item.menuItemId}:${item.price}`
        const existing = itemMap.get(key)
        if (existing) {
          existing.quantity += item.quantity
          existing.total += item.price * item.quantity
        } else {
          itemMap.set(key, {
            name: item.menuItem?.name ?? 'Item',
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
    const billRequested = orders.some((o) => o.billRequested) || table.tableStatus === 'BILL_REQUESTED'

    return res.json({
      tableId,
      tableNumber: table.number,
      tableLabel: table.label,
      orders,
      inProgressOrders,
      items,
      subtotal,
      tip: 0,
      total: subtotal,
      billRequested,
    })
  } catch (err) { next(err) }
})

// Public - customer requests the bill (notifies restaurant)
router.post('/table/:tableId/bill-request', async (req, res, next) => {
  try {
    const { tableId } = req.params
    const io: SocketServer = req.app.get('io')

    const table = await prisma.table.findUnique({
      where: { id: tableId },
      select: { id: true, number: true, label: true, restaurantId: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    await prisma.table.update({
      where: { id: tableId },
      data: { tableStatus: 'BILL_REQUESTED' },
    })

    // Mark all active orders for this table as billRequested
    await prisma.order.updateMany({
      where: { tableId, status: { in: ['PENDING', 'PREPARING', 'READY', 'DELIVERED'] }, paymentStatus: { not: 'PAID' } },
      data: { billRequested: true },
    })

    const payload = {
      tableId,
      tableNumber: table.number,
      tableLabel: table.label,
    }
    io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.TABLE_BILL_REQUESTED, payload)

    return res.json({ success: true, ...payload })
  } catch (err) { next(err) }
})

// Public - close the bill for a table (pay all delivered orders)
router.post('/table/:tableId/checkout', async (req, res, next) => {
  try {
    const { tableId } = req.params
    const io: SocketServer = req.app.get('io')

    const checkoutSchema = z.object({
      method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'CASH']),
      tip: z.number().min(0).optional().default(0),
    })
    const data = checkoutSchema.parse(req.body)

    // Resolve customer from token (optional, for cashback)
    let customer: { id: string; cashback: number } | null = null
    const authHeader = req.headers.authorization
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const payload = verifyCustomerToken(authHeader.slice(7))
        customer = await prisma.customer.findUnique({
          where: { id: payload.customerId },
          select: { id: true, cashback: true },
        })
      } catch { /* guest */ }
    }

    const table = await prisma.table.findUnique({
      where: { id: tableId },
      select: { id: true, number: true, restaurantId: true, restaurant: { select: { cashbackEnabled: true, cashbackRate: true } } },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const orders = await prisma.order.findMany({
      where: { tableId, status: 'DELIVERED', paymentStatus: { not: 'PAID' }, payment: { is: null } },
      include: { items: true },
    })

    if (orders.length === 0) {
      return res.status(400).json({ error: 'Nenhum pedido entregue sem pagamento encontrado' })
    }

    const subtotal = parseFloat(orders.reduce((s, o) => {
      return s + o.items.reduce((is, i) => is + i.price * i.quantity, 0)
    }, 0).toFixed(2))

    const tip = parseFloat((data.tip ?? 0).toFixed(2))
    const total = parseFloat((subtotal + tip).toFixed(2))

    const cashbackEnabled = table.restaurant?.cashbackEnabled ?? false
    const cashbackRate = table.restaurant?.cashbackRate ?? 0
    const cashbackEarned = (cashbackEnabled && cashbackRate > 0 && customer)
      ? parseFloat((total * cashbackRate).toFixed(2))
      : 0

    // Create one payment record per order and mark them PAID
    for (const order of orders) {
      const orderSubtotal = parseFloat(order.items.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2))
      // Distribute tip proportionally
      const orderTip = orders.length === 1 ? tip : parseFloat(((orderSubtotal / subtotal) * tip).toFixed(2))
      const orderTotal = parseFloat((orderSubtotal + orderTip).toFixed(2))

      await prisma.payment.create({
        data: {
          orderId: order.id,
          method: data.method,
          amount: orderTotal,
          status: 'COMPLETED',
        },
      })

      await prisma.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: 'PAID',
          tip: orderTip,
          total: orderTotal,
          cashbackEarned,
        },
      })
    }

    // Credit cashback
    if (customer && cashbackEarned > 0) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { cashback: { increment: cashbackEarned } },
      })
    }

    // Free the table
    await prisma.table.update({
      where: { id: tableId },
      data: { tableStatus: 'FREE' },
    })

    io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.TABLE_BILL_CLOSED, {
      tableId,
      tableNumber: table.number,
    })

    return res.json({ success: true, subtotal, tip, total, cashbackEarned })
  } catch (err) { next(err) }
})

export default router
