import { Router } from 'express'
import { z } from 'zod'
import { Server as SocketServer } from 'socket.io'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { verifyCustomerToken } from '../lib/jwt'
import { SOCKET_EVENTS } from '../shared'
import { toNum, round2 } from '../lib/decimal'
import { generateSessionCode } from '../lib/sessionCode'


const router = Router()

const deliveryAddressSchema = z.object({
  street: z.string().min(1),
  number: z.string().min(1),
  complement: z.string().optional(),
  zipCode: z.string().min(1),
  reference: z.string().optional(),
})

const createOrderSchema = z.object({
  tableId: z.string().optional(),
  restaurantId: z.string(),
  orderType: z.enum(['TABLE', 'DELIVERY']).optional().default('TABLE'),
  sessionCode: z.string().optional(),
  customerName: z.string().optional(),
  guestId: z.string().optional(),
  notes: z.string().optional(),
  deliveryAddress: deliveryAddressSchema.optional(),
  tip: z.number().min(0).optional().default(0),
  items: z.array(
    z.object({
      menuItemId: z.string(),
      quantity: z.number().min(1),
      notes: z.string().optional(),
      selectedOptions: z.array(z.object({
        optionId: z.string(),
        itemId: z.string(),
      })).default([]),
    })
  ).min(1),
})

const createPaymentSchema = z.object({
  method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'CASH']),
  tip: z.number().min(0).optional().default(0),
  cashbackToUse: z.number().min(0).optional().default(0),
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
    let customer: { id: string; name: string; cashback: import('@prisma/client').Prisma.Decimal } | null = null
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

    // Validate restaurant exists and is open
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: data.restaurantId },
      select: { id: true, isOpen: true },
    })
    if (!restaurant) return res.status(404).json({ error: 'Restaurante não encontrado' })
    if (!restaurant.isOpen) return res.status(403).json({ error: 'O restaurante está fechado no momento' })

    // Business rules: TABLE requires tableId, DELIVERY requires customerName or logged-in customer
    if (data.orderType === 'TABLE') {
      if (!data.tableId) return res.status(400).json({ error: 'Mesa é obrigatória para pedidos de mesa' })
      const table = await prisma.table.findFirst({
        where: { id: data.tableId, restaurantId: data.restaurantId, isActive: true },
        select: { id: true, sessionCode: true },
      })
      if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })
      if (!table.sessionCode || table.sessionCode !== data.sessionCode) {
        return res.status(403).json({ error: 'Código da mesa inválido. Escaneie o QR Code e informe o código.' })
      }
    }

    if (data.orderType === 'DELIVERY' && !customer && !data.customerName?.trim()) {
      return res.status(400).json({ error: 'Nome do cliente é obrigatório para pedidos delivery' })
    }

    if (data.orderType === 'DELIVERY' && !data.deliveryAddress) {
      return res.status(400).json({ error: 'Endereço de entrega é obrigatório para pedidos delivery' })
    }

    // Fetch menu items and calculate subtotal
    const menuItems = await prisma.menuItem.findMany({
      where: {
        id: { in: data.items.map((i) => i.menuItemId) },
        available: true,
        category: { restaurantId: data.restaurantId },
      },
      include: { options: { include: { items: true } } },
    })
    if (menuItems.length !== data.items.length) {
      return res.status(400).json({ error: 'Um ou mais itens estão indisponíveis' })
    }

    const menuItemMap = new Map(menuItems.map((m) => [m.id, m]))

    // Validate required options and resolve priceDelta per order item
    for (const orderItem of data.items) {
      const menuItem = menuItemMap.get(orderItem.menuItemId)!
      for (const option of menuItem.options) {
        const chosen = orderItem.selectedOptions.filter((s) => s.optionId === option.id)
        if (option.required && chosen.length === 0) {
          return res.status(400).json({ error: `Opção obrigatória não preenchida: "${option.name}" em "${menuItem.name}"` })
        }
        if (chosen.length > 1) {
          return res.status(400).json({ error: `Opção "${option.name}" aceita apenas uma escolha` })
        }
        for (const sel of chosen) {
          const optItem = option.items.find((oi) => oi.id === sel.itemId)
          if (!optItem) {
            return res.status(400).json({ error: `Item de opção inválido em "${option.name}"` })
          }
        }
      }
    }

    function getOptionsDelta(menuItemId: string, selectedOptions: { optionId?: string; itemId?: string }[]): number {
      const menuItem = menuItemMap.get(menuItemId)!
      return selectedOptions.reduce((sum, sel) => {
        const opt = menuItem.options.find((o) => o.id === sel.optionId)
        const optItem = opt?.items.find((oi) => oi.id === sel.itemId)
        return sum + (optItem ? toNum(optItem.priceDelta) : 0)
      }, 0)
    }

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
          discounted = basePrice * (1 - toNum(promo.discountValue) / 100)
        } else if (promo.discountType === 'FIXED' && promo.discountValue) {
          discounted = Math.max(0, basePrice - toNum(promo.discountValue))
        }
        if (discounted < best) best = discounted
      }
      return round2(best)
    }

    const subtotal = data.items.reduce((sum, item) => {
      const base = toNum(menuItemMap.get(item.menuItemId)!.price)
      const delta = getOptionsDelta(item.menuItemId, item.selectedOptions)
      return sum + (getDiscountedPrice(item.menuItemId, base) + delta) * item.quantity
    }, 0)

    const tip = round2(data.tip ?? 0)
    const total = round2(subtotal + tip)
    const cashbackUsed = 0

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
        // guestId only for TABLE orders from unauthenticated users
        ...(!customer?.id && data.orderType === 'TABLE' && data.guestId ? { guestId: data.guestId } : {}),
        notes: data.notes ?? null,
        total,
        tip,
        cashbackUsed,
        ...(data.deliveryAddress ? {
          deliveryStreet: data.deliveryAddress.street,
          deliveryNumber: data.deliveryAddress.number,
          deliveryComplement: data.deliveryAddress.complement ?? null,
          deliveryZipCode: data.deliveryAddress.zipCode,
          deliveryReference: data.deliveryAddress.reference ?? null,
        } : {}),
        status: 'PENDING',
        paymentStatus: 'AWAITING_PAYMENT',
        items: {
          create: data.items.map((item) => {
            const menuItem = menuItemMap.get(item.menuItemId)!
            const basePrice = toNum(menuItem.price)
            const delta = getOptionsDelta(item.menuItemId, item.selectedOptions)
            const finalPrice = round2(getDiscountedPrice(item.menuItemId, basePrice) + delta)
            return {
              menuItemId: item.menuItemId,
              quantity: item.quantity,
              price: finalPrice,
              nameSnapshot: menuItem.name,
              priceSnapshot: basePrice,
              notes: item.notes,
              selectedOptions: item.selectedOptions.length > 0 ? {
                create: item.selectedOptions.map((sel) => {
                  const opt = menuItem.options.find((o) => o.id === sel.optionId)!
                  const optItem = opt.items.find((oi) => oi.id === sel.itemId)!
                  return {
                    optionId: sel.optionId,
                    itemId: sel.itemId,
                    optionName: opt.name,
                    itemName: optItem.name,
                    priceDelta: toNum(optItem.priceDelta),
                  }
                }),
              } : undefined,
            }
          }),
        },
      },
      include: { items: { include: { menuItem: true, selectedOptions: true } }, table: true },
    })

    // Mark table as occupied and refresh activity when a table order is placed
    if (data.orderType === 'TABLE' && data.tableId) {
      await prisma.table.update({
        where: { id: data.tableId },
        data: { tableStatus: 'OCCUPIED', lastActivityAt: new Date() },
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
      paymentStatus: { not: 'PAID' },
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
        payments: { include: { splits: true } },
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
        payments: { include: { splits: true } },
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

// Customer - cancel a PENDING order
router.patch('/:orderId/cancel', async (req, res, next) => {
  try {
    const io: SocketServer = req.app.get('io')

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { items: { include: { menuItem: true } }, table: true },
    })
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' })
    if (order.status !== 'PENDING') {
      return res.status(409).json({ error: 'Só é possível cancelar pedidos com status "Novo Pedido"' })
    }

    // Ownership: must supply the tableId query param OR a valid customer token
    const { tableId } = req.query as { tableId?: string }
    const authHeader = req.headers.authorization
    let customerId: string | null = null
    if (authHeader?.startsWith('Bearer ')) {
      try { customerId = verifyCustomerToken(authHeader.slice(7)).customerId } catch { /* guest */ }
    }
    const ownsViaTable = tableId && order.tableId === tableId
    const ownsViaCustomer = customerId && order.customerId === customerId
    if (!ownsViaTable && !ownsViaCustomer) {
      return res.status(403).json({ error: 'Sem permissão para cancelar este pedido' })
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: 'CANCELLED' },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    const payload = { orderId: updated.id, status: updated.status, order: updated }
    io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    if (order.tableId) {
      io.to(`table:${order.tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, updated)
    }

    return res.json(updated)
  } catch (err) { next(err) }
})

// Customer - edit items of a PENDING order
router.patch('/:orderId/items', async (req, res, next) => {
  try {
    const io: SocketServer = req.app.get('io')

    const { items } = z.object({
      items: z.array(z.object({
        menuItemId: z.string(),
        quantity: z.number().min(1),
        notes: z.string().optional(),
        selectedOptions: z.array(z.object({
          optionId: z.string(),
          itemId: z.string(),
        })).default([]),
      })).min(1),
    }).parse(req.body)

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { items: true },
    })
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' })
    if (order.status !== 'PENDING') {
      return res.status(409).json({ error: 'Só é possível editar pedidos com status "Novo Pedido"' })
    }

    // Ownership check
    const { tableId } = req.query as { tableId?: string }
    const authHeader = req.headers.authorization
    let customerId: string | null = null
    if (authHeader?.startsWith('Bearer ')) {
      try { customerId = verifyCustomerToken(authHeader.slice(7)).customerId } catch { /* guest */ }
    }
    const ownsViaTable = tableId && order.tableId === tableId
    const ownsViaCustomer = customerId && order.customerId === customerId
    if (!ownsViaTable && !ownsViaCustomer) {
      return res.status(403).json({ error: 'Sem permissão para editar este pedido' })
    }

    // Validate menu items exist and are available
    const menuItems = await prisma.menuItem.findMany({
      where: {
        id: { in: items.map((i) => i.menuItemId) },
        available: true,
        category: { restaurantId: order.restaurantId },
      },
      include: { options: { include: { items: true } } },
    })
    if (menuItems.length !== items.length) {
      return res.status(400).json({ error: 'Um ou mais itens estão indisponíveis' })
    }
    const menuItemMap = new Map(menuItems.map((m) => [m.id, m]))

    for (const orderItem of items) {
      const menuItem = menuItemMap.get(orderItem.menuItemId)!
      for (const option of menuItem.options) {
        const chosen = orderItem.selectedOptions.filter((s) => s.optionId === option.id)
        if (option.required && chosen.length === 0) {
          return res.status(400).json({ error: `Opção obrigatória não preenchida: "${option.name}" em "${menuItem.name}"` })
        }
        if (chosen.length > 1) {
          return res.status(400).json({ error: `Opção "${option.name}" aceita apenas uma escolha` })
        }
      }
    }

    function getPatchOptionsDelta(menuItemId: string, selectedOptions: { optionId?: string; itemId?: string }[]): number {
      const menuItem = menuItemMap.get(menuItemId)!
      return selectedOptions.reduce((sum, sel) => {
        const opt = menuItem.options.find((o) => o.id === sel.optionId)
        const optItem = opt?.items.find((oi) => oi.id === sel.itemId)
        return sum + (optItem ? toNum(optItem.priceDelta) : 0)
      }, 0)
    }

    // Fetch active promotions (reuse same logic as order creation)
    const now = new Date()
    const activePromos = await prisma.event.findMany({
      where: {
        restaurantId: order.restaurantId,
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
          discounted = basePrice * (1 - toNum(promo.discountValue) / 100)
        } else if (promo.discountType === 'FIXED' && promo.discountValue) {
          discounted = Math.max(0, basePrice - toNum(promo.discountValue))
        }
        if (discounted < best) best = discounted
      }
      return round2(best)
    }

    const subtotal = items.reduce((sum, item) => {
      const base = toNum(menuItemMap.get(item.menuItemId)!.price)
      const delta = getPatchOptionsDelta(item.menuItemId, item.selectedOptions)
      return sum + (getDiscountedPrice(item.menuItemId, base) + delta) * item.quantity
    }, 0)
    const newTotal = round2(subtotal + toNum(order.tip))

    // Replace all order items in a transaction
    const updated = await prisma.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({ where: { orderId: order.id } })
      return tx.order.update({
        where: { id: order.id },
        data: {
          total: newTotal,
          items: {
            create: items.map((item) => {
              const menuItem = menuItemMap.get(item.menuItemId)!
              const basePrice = toNum(menuItem.price)
              const delta = getPatchOptionsDelta(item.menuItemId, item.selectedOptions)
              return {
                menuItemId: item.menuItemId,
                quantity: item.quantity,
                price: round2(getDiscountedPrice(item.menuItemId, basePrice) + delta),
                nameSnapshot: menuItem.name,
                priceSnapshot: basePrice,
                notes: item.notes ?? null,
                selectedOptions: item.selectedOptions.length > 0 ? {
                  create: item.selectedOptions.map((sel) => {
                    const opt = menuItem.options.find((o) => o.id === sel.optionId)!
                    const optItem = opt.items.find((oi) => oi.id === sel.itemId)!
                    return {
                      optionId: sel.optionId,
                      itemId: sel.itemId,
                      optionName: opt.name,
                      itemName: optItem.name,
                      priceDelta: toNum(optItem.priceDelta),
                    }
                  }),
                } : undefined,
              }
            }),
          },
        },
        include: { items: { include: { menuItem: true, selectedOptions: true } }, table: true },
      })
    })

    const payload = { orderId: updated.id, status: updated.status, order: updated }
    io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    if (order.tableId) {
      io.to(`table:${order.tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, updated)
    }

    return res.json(updated)
  } catch (err) { next(err) }
})

// Customer - confirm delivery received
router.post('/:orderId/confirm-delivery', async (req, res, next) => {
  try {
    const io: SocketServer = req.app.get('io')

    // Resolve customer from token
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Autenticação necessária' })
    }
    let customerId: string
    try {
      const payload = verifyCustomerToken(authHeader.slice(7))
      customerId = payload.customerId
    } catch {
      return res.status(401).json({ error: 'Token inválido' })
    }

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' })
    if (order.customerId !== customerId) return res.status(403).json({ error: 'Acesso negado' })
    if (order.orderType !== 'DELIVERY') return res.status(400).json({ error: 'Apenas pedidos delivery' })
    if (!['READY', 'PREPARING'].includes(order.status)) {
      return res.status(400).json({ error: 'Pedido não pode ser confirmado neste status' })
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: 'DELIVERED' },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    const payload = { orderId: updated.id, status: updated.status, order: updated }
    io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)
    io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, payload)

    return res.json(updated)
  } catch (err) { next(err) }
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
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    return res.json(orders)
  } catch (err) {
    next(err)
  }
})

// Public - call waiter from table (no orderId needed)
router.post('/table/:tableId/waiter-call', async (req, res, next) => {
  try {
    const { type } = z
      .object({ type: z.enum(['GENERAL', 'BILL', 'HELP']).default('GENERAL') })
      .parse(req.body)

    const io: SocketServer = req.app.get('io')

    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, isActive: true },
      select: { id: true, number: true, label: true, restaurantId: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    // Prevent duplicate active calls
    const existing = await prisma.waiterCall.findFirst({
      where: { tableId: table.id, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    })
    if (existing) return res.status(409).json({ error: 'Já existe uma chamada ativa para esta mesa' })

    const call = await prisma.waiterCall.create({
      data: {
        tableId: table.id,
        restaurantId: table.restaurantId,
        type,
        status: 'PENDING',
      },
    })

    const payload = {
      callId: call.id,
      tableId: table.id,
      tableNumber: table.number,
      tableLabel: table.label,
      type: call.type,
      status: call.status,
      createdAt: call.createdAt.toISOString(),
    }

    io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.CALL_WAITER, payload)
    io.to(`kitchen:${table.restaurantId}`).emit(SOCKET_EVENTS.CALL_WAITER, payload)

    return res.json(call)
  } catch (err) { next(err) }
})

// Public - customer cancels their waiter call
router.patch('/table/:tableId/waiter-call/:callId/cancel', async (req, res, next) => {
  try {
    const io: SocketServer = req.app.get('io')

    const call = await prisma.waiterCall.findFirst({
      where: { id: req.params.callId, tableId: req.params.tableId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    })
    if (!call) return res.status(404).json({ error: 'Chamado não encontrado ou já finalizado' })

    const updated = await prisma.waiterCall.update({
      where: { id: call.id },
      data: { status: 'CANCELLED' },
    })

    const payload = { callId: updated.id, tableId: updated.tableId, status: 'CANCELLED' as const }
    io.to(`restaurant:${call.restaurantId}`).emit(SOCKET_EVENTS.WAITER_CALL_CANCELLED, payload)
    io.to(`kitchen:${call.restaurantId}`).emit(SOCKET_EVENTS.WAITER_CALL_CANCELLED, payload)

    return res.json(updated)
  } catch (err) { next(err) }
})

// Public - create payment for order
router.post('/:orderId/payment', async (req, res, next) => {
  try {
    const data = createPaymentSchema.parse(req.body)
    const io: SocketServer = req.app.get('io')

    // Resolve customer from token (needed for cashback)
    let customer: { id: string; cashback: import('@prisma/client').Prisma.Decimal } | null = null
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

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { payments: true, restaurant: { select: { cashbackEnabled: true, cashbackRate: true } } },
    })

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado' })
    }

    const existingPayment = order.payments.find((p) => p.status === 'COMPLETED')
    if (existingPayment && order.paymentStatus === 'PAID') {
      return res.status(400).json({ error: 'Pedido já pago' })
    }

    // Apply tip to order total if provided at payment time
    const tip = round2(data.tip ?? 0)
    const orderTotalWithTip = tip > 0
      ? round2(toNum(order.total) + tip)
      : toNum(order.total)

    // Validate cashback redemption
    const requestedCashbackToUse = round2(data.cashbackToUse ?? 0)
    const customerBalance = customer ? toNum(customer.cashback) : 0
    const cashbackToUse = (customer && requestedCashbackToUse > 0)
      ? Math.min(round2(requestedCashbackToUse), round2(customerBalance), round2(orderTotalWithTip))
      : 0

    if (requestedCashbackToUse > 0 && !customer) {
      return res.status(400).json({ error: 'Você precisa estar logado para usar cashback' })
    }
    if (requestedCashbackToUse > customerBalance + 0.001) {
      return res.status(400).json({ error: 'Saldo de cashback insuficiente' })
    }

    // Persist tip on order if provided
    if (tip > 0) {
      await prisma.order.update({
        where: { id: order.id },
        data: { tip, total: orderTotalWithTip },
      })
    }

    // Net amount after cashback discount
    const netTotal = round2(orderTotalWithTip - cashbackToUse)

    // Determine how much is being paid now
    const amountPaid = data.splits
      ? data.splits.reduce((s, sp) => s + sp.amount, 0)
      : netTotal

    const isFullyPaid = parseFloat(amountPaid.toFixed(2)) >= netTotal - 0.01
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

    // Calculate cashback earned on the net amount actually paid (not on the discounted cashback portion)
    const restaurantCashbackEnabled = order.restaurant?.cashbackEnabled ?? false
    const restaurantCashbackRate = toNum(order.restaurant?.cashbackRate)
    const cashbackEarned = (isFullyPaid && restaurantCashbackEnabled && restaurantCashbackRate > 0)
      ? round2(netTotal * restaurantCashbackRate)
      : 0

    const isDeliveryOrder = order.orderType === 'DELIVERY'

    await prisma.order.update({
      where: { id: order.id },
      data: {
        paymentStatus,
        cashbackUsed: cashbackToUse,
        ...(!isDeliveryOrder && isFullyPaid ? { status: 'DELIVERED', cashbackEarned } : {}),
        ...(isDeliveryOrder && isFullyPaid ? { cashbackEarned } : {}),
      },
    })

    // Debit used cashback and credit earned cashback in a single update
    if (customer && (cashbackToUse > 0 || cashbackEarned > 0)) {
      const delta = round2(cashbackEarned - cashbackToUse)
      await prisma.customer.update({
        where: { id: customer.id },
        data: { cashback: { increment: delta } },
      })
    }

    const updatedOrder = await prisma.order.findUnique({
      where: { id: order.id },
      include: { items: { include: { menuItem: true } }, table: true },
    })

    io.to(`restaurant:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, {
      orderId: order.id,
      status: updatedOrder!.status,
      order: updatedOrder,
    })
    io.to(`kitchen:${order.restaurantId}`).emit(SOCKET_EVENTS.ORDER_STATUS_UPDATED, {
      orderId: order.id,
      status: updatedOrder!.status,
      order: updatedOrder,
    })

    return res.json({ ...payment, cashbackEarned, cashbackUsed: cashbackToUse })
  } catch (err) {
    next(err)
  }
})

// Public - get bill summary for a table (only DELIVERED order items)
router.get('/table/:tableId/bill', async (req, res, next) => {
  try {
    const { tableId } = req.params

    const table = await prisma.table.findFirst({
      where: { id: tableId, isActive: true },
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
        payments: true,
        customer: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    }) as any[]

    // Also fetch in-progress orders so frontend can show them as "pending delivery"
    const inProgressOrders = await prisma.order.findMany({
      where: {
        tableId,
        status: { in: ['PENDING', 'PREPARING', 'READY'] },
      },
      include: {
        items: { include: { menuItem: { select: { id: true, name: true } } } },
        customer: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    })

    // Group delivered items by menuItemId (all items, for backward compatibility)
    const itemMap = new Map<string, { name: string; quantity: number; unitPrice: number; total: number }>()
    for (const order of orders) {
      for (const item of order.items) {
        const itemPrice = toNum(item.price)
        const key = `${item.menuItemId}:${itemPrice}`
        const existing = itemMap.get(key)
        if (existing) {
          existing.quantity += item.quantity
          existing.total += itemPrice * item.quantity
        } else {
          itemMap.set(key, {
            name: item.nameSnapshot ?? item.menuItem?.name ?? 'Item',
            quantity: item.quantity,
            unitPrice: itemPrice,
            total: itemPrice * item.quantity,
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

    // Group delivered orders by customer
    const customerGroupMap = new Map<string, {
      customerId: string | null
      guestId: string | null
      customerName: string
      items: { menuItemId: string; name: string; quantity: number; unitPrice: number; total: number }[]
      subtotal: number
    }>()

    for (const order of orders) {
      const customerId = order.customerId ?? null
      const guestId = order.guestId ?? null
      const customerName = order.customer?.name ?? order.customerName ?? 'Convidado'
      // Group by customerId (authenticated) or guestId (guest with UUID) — never by name
      const groupKey = customerId ?? guestId ?? `anon:${order.id}`

      if (!customerGroupMap.has(groupKey)) {
        customerGroupMap.set(groupKey, { customerId, guestId, customerName, items: [], subtotal: 0 })
      }
      const group = customerGroupMap.get(groupKey)!

      for (const item of order.items) {
        const itemPrice = toNum(item.price)
        const key = `${item.menuItemId}:${itemPrice}`
        const existing = group.items.find((i) => `${i.menuItemId}:${i.unitPrice}` === key)
        if (existing) {
          existing.quantity += item.quantity
          existing.total += itemPrice * item.quantity
        } else {
          group.items.push({
            menuItemId: item.menuItemId,
            name: item.nameSnapshot ?? item.menuItem?.name ?? 'Item',
            quantity: item.quantity,
            unitPrice: itemPrice,
            total: itemPrice * item.quantity,
          })
        }
        group.subtotal = parseFloat((group.subtotal + itemPrice * item.quantity).toFixed(2))
      }
    }

    const customerGroups = Array.from(customerGroupMap.values())

    const subtotal = parseFloat(items.reduce((s, i) => s + i.total, 0).toFixed(2))
    const billRequested = orders.some((o) => o.billRequested) || table.tableStatus === 'BILL_REQUESTED'

    return res.json({
      tableId,
      tableNumber: table.number,
      tableLabel: table.label,
      restaurantId: table.restaurantId,
      orders,
      inProgressOrders,
      items,
      customerGroups,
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

    const table = await prisma.table.findFirst({
      where: { id: tableId, isActive: true },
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

// Public - pay only the orders belonging to a specific customer at the table
router.post('/table/:tableId/checkout/customer', async (req, res, next) => {
  try {
    const { tableId } = req.params
    const io: SocketServer = req.app.get('io')

    const checkoutSchema = z.object({
      // Authenticated user paying their own orders
      customerId: z.string().optional(),
      // Guest paying by their stable UUID (never by name)
      guestId: z.string().optional(),
      method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'CASH']),
      tip: z.number().min(0).optional().default(0),
    })
    const data = checkoutSchema.parse(req.body)

    if (!data.customerId && !data.guestId) {
      return res.status(400).json({ error: 'customerId ou guestId é obrigatório' })
    }

    // Resolve customer from token
    let customer: { id: string; cashback: import('@prisma/client').Prisma.Decimal } | null = null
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

    // Security: authenticated user can only pay their own orders
    if (data.customerId && customer && data.customerId !== customer.id) {
      return res.status(403).json({ error: 'Você só pode pagar seus próprios pedidos' })
    }
    // Authenticated users must not pay via guestId (that identity belongs to a guest session)
    if (data.guestId && customer) {
      return res.status(403).json({ error: 'Você só pode pagar seus próprios pedidos' })
    }

    const table = await prisma.table.findFirst({
      where: { id: tableId, isActive: true },
      select: { id: true, number: true, restaurantId: true, restaurant: { select: { cashbackEnabled: true, cashbackRate: true } } },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const cashbackEnabled = table.restaurant?.cashbackEnabled ?? false
    const cashbackRate = toNum(table.restaurant?.cashbackRate)

    // Find delivered, unpaid orders for this specific customer — inside transaction to prevent race conditions
    const whereClause: any = {
      tableId,
      status: 'DELIVERED',
      paymentStatus: { not: 'PAID' },
    }
    if (data.customerId) {
      whereClause.customerId = data.customerId
    } else {
      whereClause.guestId = data.guestId
    }

    let tableFreed = false
    let subtotal = 0
    let cashbackEarned = 0
    const tip = round2(data.tip ?? 0)

    await prisma.$transaction(async (tx) => {
      const orders = await tx.order.findMany({
        where: whereClause,
        include: { items: true },
      })

      if (orders.length === 0) {
        throw new Error('NO_ORDERS')
      }

      subtotal = round2(orders.reduce((s, o) => {
        return s + o.items.reduce((is, i) => is + toNum(i.price) * i.quantity, 0)
      }, 0))

      const total = round2(subtotal + tip)
      cashbackEarned = (cashbackEnabled && cashbackRate > 0 && customer)
        ? round2(total * cashbackRate)
        : 0

      for (const order of orders) {
        const orderSubtotal = round2(order.items.reduce((s, i) => s + toNum(i.price) * i.quantity, 0))
        const orderTip = orders.length === 1 ? tip : round2((orderSubtotal / subtotal) * tip)
        const orderTotal = round2(orderSubtotal + orderTip)
        const orderCashbackEarned = (cashbackEnabled && cashbackRate > 0 && customer)
          ? round2(orderTotal * cashbackRate)
          : 0

        await tx.payment.create({
          data: {
            orderId: order.id,
            method: data.method,
            amount: orderTotal,
            status: 'COMPLETED',
          },
        })

        await tx.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: 'PAID',
            tip: orderTip,
            total: orderTotal,
            cashbackEarned: orderCashbackEarned,
          },
        })
      }

      // Credit cashback
      if (customer && cashbackEarned > 0) {
        await tx.customer.update({
          where: { id: customer.id },
          data: { cashback: { increment: cashbackEarned } },
        })
      }

      // Re-check inside transaction: are all table orders now PAID or CANCELLED?
      const remaining = await tx.order.findMany({
        where: {
          tableId,
          status: { not: 'CANCELLED' },
          paymentStatus: { not: 'PAID' },
        },
        select: { id: true },
      })

      tableFreed = remaining.length === 0

      if (tableFreed) {
        await tx.table.update({
          where: { id: tableId },
          data: { tableStatus: 'FREE', sessionCode: null },
        })
      }
    }, { isolationLevel: 'Serializable' })

    // Emit socket events outside transaction
    if (tableFreed) {
      io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.TABLE_BILL_CLOSED, {
        tableId,
        tableNumber: table.number,
      })
      // Notify all clients on this table so they see "conta fechada"
      io.to(`table:${tableId}`).emit(SOCKET_EVENTS.TABLE_BILL_CLOSED, {
        tableId,
        tableNumber: table.number,
      })
    } else {
      // Notify all clients that the bill was updated (someone paid their part)
      io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, { tableId })
      io.to(`table:${tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, { tableId })
    }

    return res.json({ success: true, subtotal, tip, total: round2(subtotal + tip), cashbackEarned, tableFreed })
  } catch (err: any) {
    if (err?.message === 'NO_ORDERS') {
      return res.status(400).json({ error: 'Nenhum pedido entregue sem pagamento encontrado para este cliente' })
    }
    next(err)
  }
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
    let customer: { id: string; cashback: import('@prisma/client').Prisma.Decimal } | null = null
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

    const table = await prisma.table.findFirst({
      where: { id: tableId, isActive: true },
      select: { id: true, number: true, restaurantId: true, restaurant: { select: { cashbackEnabled: true, cashbackRate: true } } },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const orders = await prisma.order.findMany({
      where: { tableId, status: 'DELIVERED', paymentStatus: { not: 'PAID' } },
      include: { items: true },
    })

    if (orders.length === 0) {
      return res.status(400).json({ error: 'Nenhum pedido entregue sem pagamento encontrado' })
    }

    const subtotal = round2(orders.reduce((s, o) => {
      return s + o.items.reduce((is, i) => is + toNum(i.price) * i.quantity, 0)
    }, 0))

    const tip = round2(data.tip ?? 0)
    const total = round2(subtotal + tip)

    const cashbackEnabled = table.restaurant?.cashbackEnabled ?? false
    const cashbackRate = toNum(table.restaurant?.cashbackRate)
    const cashbackEarned = (cashbackEnabled && cashbackRate > 0 && customer)
      ? round2(total * cashbackRate)
      : 0

    // Create one payment record per order and mark them PAID
    for (const order of orders) {
      const orderSubtotal = round2(order.items.reduce((s, i) => s + toNum(i.price) * i.quantity, 0))
      // Distribute tip proportionally across orders
      const orderTip = orders.length === 1 ? tip : round2((orderSubtotal / subtotal) * tip)
      const orderTotal = round2(orderSubtotal + orderTip)
      // Cashback earned per order, proportional to its share of the total
      const orderCashbackEarned = (cashbackEnabled && cashbackRate > 0 && customer)
        ? round2(orderTotal * cashbackRate)
        : 0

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
          cashbackEarned: orderCashbackEarned,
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

    // Only free the table if ALL orders are now PAID or CANCELLED
    const remaining = await prisma.order.findMany({
      where: {
        tableId,
        status: { not: 'CANCELLED' },
        paymentStatus: { not: 'PAID' },
      },
      select: { id: true },
    })

    const tableFreedCheckout = remaining.length === 0

    if (tableFreedCheckout) {
      await prisma.table.update({
        where: { id: tableId },
        data: { tableStatus: 'FREE', sessionCode: null },
      })
    }

    if (tableFreedCheckout) {
      io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.TABLE_BILL_CLOSED, {
        tableId,
        tableNumber: table.number,
      })
      io.to(`table:${tableId}`).emit(SOCKET_EVENTS.TABLE_BILL_CLOSED, {
        tableId,
        tableNumber: table.number,
      })
    } else {
      io.to(`restaurant:${table.restaurantId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, { tableId })
      io.to(`table:${tableId}`).emit(SOCKET_EVENTS.TABLE_ORDER_UPDATE, { tableId })
    }

    return res.json({ success: true, subtotal, tip, total, cashbackEarned, tableFreed: tableFreedCheckout })
  } catch (err) { next(err) }
})

export default router
