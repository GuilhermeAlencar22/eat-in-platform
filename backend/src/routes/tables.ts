import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'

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
