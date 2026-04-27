import { Router } from 'express'
import { z } from 'zod'
import { Server as SocketServer } from 'socket.io'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { SOCKET_EVENTS } from '../shared'
import { toNum, round2 } from '../lib/decimal'
import { generateSessionCode } from '../lib/sessionCode'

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
          where: { paymentStatus: { not: 'PAID' }, status: { not: 'CANCELLED' } },
          orderBy: { createdAt: 'desc' },
          select: { id: true, status: true, paymentStatus: true, total: true, billRequested: true },
        },
      },
    })

    // Derive tableStatus from live order data and sync the DB column if stale
    const syncPromises: Promise<unknown>[] = []
    for (const table of tables) {
      const unpaidOrders = table.orders.filter(
        (o) => o.paymentStatus !== 'PAID' && Number(o.total) > 0
      )
      const hasBillRequest = unpaidOrders.some((o) => o.billRequested)
      const derivedStatus = unpaidOrders.length === 0
        ? 'FREE'
        : hasBillRequest
          ? 'BILL_REQUESTED'
          : 'OCCUPIED'

      if (table.tableStatus !== derivedStatus) {
        syncPromises.push(
          prisma.table.update({ where: { id: table.id }, data: { tableStatus: derivedStatus } })
        )
        table.tableStatus = derivedStatus as typeof table.tableStatus
      }
    }
    if (syncPromises.length > 0) await Promise.all(syncPromises)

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
          include: { items: { include: { menuItem: true } }, payments: true },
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
        sessionCode: generateSessionCode(),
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
        const itemPrice = toNum(item.price)
        const key = `${item.menuItemId}:${itemPrice}`
        const existing = itemMap.get(key)
        if (existing) {
          existing.quantity += item.quantity
          existing.total += itemPrice * item.quantity
        } else {
          itemMap.set(key, {
            name: item.nameSnapshot ?? item.menuItem?.name ?? 'Item removido',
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

    const subtotal = round2(items.reduce((s, i) => s + i.total, 0))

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
      method: z.enum(['CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'CASH']).optional().default('CASH'),
      tip: z.number().min(0).optional().default(0),
    }).parse(req.body)

    const io: SocketServer = req.app.get('io')

    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurantId: req.staff!.restaurantId },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const orders = await prisma.order.findMany({
      where: { tableId: table.id, status: 'DELIVERED', paymentStatus: { not: 'PAID' } },
      include: { items: true, payments: true },
    })

    const unpaidOrders = orders.filter((o) => !o.payments.some((p) => p.status === 'COMPLETED'))

    if (unpaidOrders.length === 0) {
      return res.status(400).json({ error: 'Nenhum pedido entregue sem pagamento encontrado' })
    }

    const subtotal = round2(unpaidOrders.reduce((s, o) =>
      s + o.items.reduce((is, i) => is + toNum(i.price) * i.quantity, 0), 0))
    const tipAmount = round2(tip ?? 0)
    const total = round2(subtotal + tipAmount)

    for (const order of unpaidOrders) {
      const orderSubtotal = round2(order.items.reduce((s, i) => s + toNum(i.price) * i.quantity, 0))
      const orderTip = unpaidOrders.length === 1 ? tipAmount : round2((orderSubtotal / subtotal) * tipAmount)
      const orderTotal = round2(orderSubtotal + orderTip)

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
      data: { tableStatus: 'FREE', sessionCode: null },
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

// Transfer all active orders from one table to another (staff only)
router.post('/:tableId/transfer', requireAuth, async (req, res, next) => {
  try {
    const { targetTableId } = z.object({ targetTableId: z.string() }).parse(req.body)
    const io: SocketServer = req.app.get('io')
    const restaurantId = req.staff!.restaurantId

    const [sourceTable, targetTable] = await Promise.all([
      prisma.table.findFirst({ where: { id: req.params.tableId, restaurantId } }),
      prisma.table.findFirst({ where: { id: targetTableId, restaurantId } }),
    ])

    if (!sourceTable) return res.status(404).json({ error: 'Mesa origem não encontrada' })
    if (!targetTable) return res.status(404).json({ error: 'Mesa destino não encontrada' })
    if (!targetTable.isActive) return res.status(400).json({ error: 'Mesa destino está inativa' })
    if (sourceTable.id === targetTable.id) return res.status(400).json({ error: 'Mesa origem e destino são a mesma' })
    if (targetTable.tableStatus !== 'FREE') {
      return res.status(409).json({ error: 'Mesa destino não está livre' })
    }

    // Confirm target has no unpaid/active orders (derived safety check)
    const targetActiveOrders = await prisma.order.count({
      where: {
        tableId: targetTableId,
        status: { notIn: ['CANCELLED'] },
        paymentStatus: { not: 'PAID' },
      },
    })
    if (targetActiveOrders > 0) {
      return res.status(409).json({ error: 'Mesa destino possui pedidos ativos' })
    }

    await prisma.$transaction(async (tx) => {
      // Move active orders (not cancelled, not paid)
      await tx.order.updateMany({
        where: {
          tableId: sourceTable.id,
          status: { notIn: ['CANCELLED'] },
          paymentStatus: { not: 'PAID' },
        },
        data: { tableId: targetTableId },
      })

      // Move pending waiter calls
      await tx.waiterCall.updateMany({
        where: { tableId: sourceTable.id, status: 'PENDING' },
        data: { tableId: targetTableId },
      })

      // Update table statuses
      await tx.table.update({ where: { id: sourceTable.id }, data: { tableStatus: 'FREE' } })
      await tx.table.update({ where: { id: targetTableId }, data: { tableStatus: 'OCCUPIED' } })
    })

    const payload = {
      fromTableId: sourceTable.id,
      toTableId: targetTable.id,
      toTableNumber: targetTable.number,
      toTableLabel: targetTable.label,
    }

    // Notify client on old table to stop ordering there
    io.to(`table:${sourceTable.id}`).emit(SOCKET_EVENTS.TABLE_TRANSFERRED, payload)
    // Notify restaurant dashboard
    io.to(`restaurant:${restaurantId}`).emit(SOCKET_EVENTS.TABLE_TRANSFERRED, payload)

    return res.json({ success: true, ...payload })
  } catch (err) { next(err) }
})

// Staff - reset session code for a table (generates new code, invalidates old clients)
router.post('/:tableId/reset-session', requireAuth, async (req, res, next) => {
  try {
    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurantId: req.staff!.restaurantId },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    const newCode = generateSessionCode()
    await prisma.table.update({
      where: { id: table.id },
      data: { sessionCode: newCode, tableStatus: 'OCCUPIED' },
    })

    return res.json({ success: true, sessionCode: newCode })
  } catch (err) { next(err) }
})

// Public - validate session code and join a table session
router.post('/:tableId/join', async (req, res, next) => {
  try {
    const { sessionCode } = z.object({ sessionCode: z.string() }).parse(req.body)

    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, isActive: true },
      select: { id: true, sessionCode: true, number: true, label: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })

    if (!table.sessionCode || table.sessionCode !== sessionCode) {
      return res.status(403).json({ error: 'Código inválido. Verifique o código com o garçom.' })
    }

    return res.json({ success: true, tableId: table.id })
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
