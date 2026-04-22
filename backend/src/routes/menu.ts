import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { deleteFromCloudinary } from '../lib/cloudinary'

const router = Router()

// ─── Protected – manage (must be before /:slug to avoid wildcard match) ──────

router.get('/manage/full', requireAuth, async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { restaurantId: req.staff!.restaurantId },
      orderBy: { position: 'asc' },
      include: { items: { orderBy: { name: 'asc' } } },
    })
    return res.json(categories)
  } catch (err) { next(err) }
})

// Categories
const categorySchema = z.object({ name: z.string().min(1).max(50) })

router.post('/manage/categories', requireAuth, async (req, res, next) => {
  try {
    const { name } = categorySchema.parse(req.body)
    const last = await prisma.category.findFirst({
      where: { restaurantId: req.staff!.restaurantId },
      orderBy: { position: 'desc' },
    })
    const category = await prisma.category.create({
      data: { name, restaurantId: req.staff!.restaurantId, position: (last?.position ?? -1) + 1 },
    })
    return res.status(201).json(category)
  } catch (err) { next(err) }
})

router.put('/manage/categories/:id', requireAuth, async (req, res, next) => {
  try {
    const { name } = categorySchema.parse(req.body)
    const cat = await prisma.category.findFirst({
      where: { id: req.params.id, restaurantId: req.staff!.restaurantId },
    })
    if (!cat) return res.status(404).json({ error: 'Categoria não encontrada' })
    const updated = await prisma.category.update({ where: { id: cat.id }, data: { name } })
    return res.json(updated)
  } catch (err) { next(err) }
})

router.delete('/manage/categories/:id', requireAuth, async (req, res, next) => {
  try {
    const cat = await prisma.category.findFirst({
      where: { id: req.params.id, restaurantId: req.staff!.restaurantId },
    })
    if (!cat) return res.status(404).json({ error: 'Categoria não encontrada' })
    await prisma.category.delete({ where: { id: cat.id } })
    return res.status(204).end()
  } catch (err) { next(err) }
})

// Items
const itemSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional().transform(v => v === '' ? undefined : v),
  price: z.coerce.number().positive(),
  categoryId: z.string(),
  image: z.string().optional().transform(v => v === '' ? undefined : v),
  available: z.boolean().optional(),
  preparationTime: z.preprocess(
    v => (v === '' || v === null ? undefined : v),
    z.coerce.number().int().positive().optional()
  ),
})

router.post('/manage/items', requireAuth, async (req, res, next) => {
  try {
    const data = itemSchema.parse(req.body)
    const cat = await prisma.category.findFirst({
      where: { id: data.categoryId, restaurantId: req.staff!.restaurantId },
    })
    if (!cat) return res.status(404).json({ error: 'Categoria não encontrada' })
    const item = await prisma.menuItem.create({ data: data as any })
    return res.status(201).json(item)
  } catch (err) { next(err) }
})

router.put('/manage/items/:id', requireAuth, async (req, res, next) => {
  try {
    const data = itemSchema.partial().parse(req.body)
    const item = await prisma.menuItem.findFirst({
      where: { id: req.params.id, category: { restaurantId: req.staff!.restaurantId } },
    })
    if (!item) return res.status(404).json({ error: 'Item não encontrado' })
    if (data.categoryId) {
      const cat = await prisma.category.findFirst({
        where: { id: data.categoryId, restaurantId: req.staff!.restaurantId },
      })
      if (!cat) return res.status(404).json({ error: 'Categoria não encontrada' })
    }
    // Deleta imagem antiga no Cloudinary se foi substituída
    if (data.image !== undefined && data.image !== item.image && item.image) {
      await deleteFromCloudinary(item.image)
    }
    const updated = await prisma.menuItem.update({ where: { id: item.id }, data })
    return res.json(updated)
  } catch (err) { next(err) }
})

router.delete('/manage/items/:id', requireAuth, async (req, res, next) => {
  try {
    const item = await prisma.menuItem.findFirst({
      where: { id: req.params.id, category: { restaurantId: req.staff!.restaurantId } },
    })
    if (!item) return res.status(404).json({ error: 'Item não encontrado' })
    await prisma.menuItem.delete({ where: { id: item.id } })
    if (item.image) await deleteFromCloudinary(item.image)
    return res.status(204).end()
  } catch (err) { next(err) }
})

router.patch('/items/:itemId/availability', requireAuth, async (req, res, next) => {
  try {
    const { available } = z.object({ available: z.boolean() }).parse(req.body)
    const item = await prisma.menuItem.findFirst({
      where: { id: req.params.itemId, category: { restaurantId: req.staff!.restaurantId } },
    })
    if (!item) return res.status(404).json({ error: 'Item não encontrado' })
    const updated = await prisma.menuItem.update({ where: { id: item.id }, data: { available } })
    return res.json(updated)
  } catch (err) { next(err) }
})

// ─── Public ───────────────────────────────────────────────────────────────────

router.get('/:slug', async (req, res, next) => {
  try {
    const now = new Date()
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug: req.params.slug },
      include: {
        categories: {
          orderBy: { position: 'asc' },
          include: {
            items: { where: { available: true }, orderBy: { name: 'asc' } },
          },
        },
        events: {
          where: { active: true, startDate: { lte: now }, endDate: { gte: now } },
          orderBy: { startDate: 'asc' },
          include: { items: { select: { menuItemId: true } } },
        },
      },
    })
    if (!restaurant) return res.status(404).json({ error: 'Restaurante não encontrado' })
    const cuisineType = (() => { try { return restaurant.cuisineType ? JSON.parse(restaurant.cuisineType) : [] } catch { return restaurant.cuisineType ? [restaurant.cuisineType] : [] } })()
    return res.json({ ...restaurant, cuisineType })
  } catch (err) { next(err) }
})

router.get('/:slug/table/:tableId', async (req, res, next) => {
  try {
    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurant: { slug: req.params.slug }, isActive: true },
      include: { restaurant: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })
    // Record QR code scan time for inactivity tracking
    await prisma.table.update({
      where: { id: table.id },
      data: { lastActivityAt: new Date() },
    })
    return res.json(table)
  } catch (err) { next(err) }
})

export default router
