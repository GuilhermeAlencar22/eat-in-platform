import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { deleteFromCloudinary } from '../lib/cloudinary'

const router = Router()

function serializeOptions(item: any) {
  if (!item?.options) return item
  return {
    ...item,
    price: item.price != null ? parseFloat(item.price) : item.price,
    options: item.options.map((opt: any) => ({
      ...opt,
      items: opt.items.map((oi: any) => ({
        ...oi,
        priceDelta: parseFloat(oi.priceDelta ?? '0'),
      })),
    })),
  }
}

function serializeCategory(cat: any) {
  if (!cat?.items) return cat
  return { ...cat, items: cat.items.map(serializeOptions) }
}

// ─── Protected – manage (must be before /:slug to avoid wildcard match) ──────

router.get('/manage/full', requireAuth, async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { restaurantId: req.staff!.restaurantId },
      orderBy: { position: 'asc' },
      include: {
        items: {
          orderBy: { name: 'asc' },
          include: { options: { orderBy: { position: 'asc' }, include: { items: { orderBy: { position: 'asc' } } } } },
        },
      },
    })
    return res.json(categories.map(serializeCategory))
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

// ─── Options (product variants) ──────────────────────────────────────────────

const optionSchema = z.object({
  name: z.string().min(1).max(100),
  required: z.boolean().optional().default(false),
  position: z.number().int().optional(),
  items: z.array(z.object({
    id: z.string().optional(),
    name: z.string().min(1).max(100),
    priceDelta: z.coerce.number().default(0),
    position: z.number().int().optional(),
  })).optional().default([]),
})

// PUT replaces all options for a menu item
router.put('/manage/items/:id/options', requireAuth, async (req, res, next) => {
  try {
    const options = z.array(optionSchema).parse(req.body)
    const item = await prisma.menuItem.findFirst({
      where: { id: req.params.id, category: { restaurantId: req.staff!.restaurantId } },
    })
    if (!item) return res.status(404).json({ error: 'Item não encontrado' })

    // Replace all options in a transaction
    const result = await prisma.$transaction(async (tx) => {
      await tx.productOption.deleteMany({ where: { menuItemId: item.id } })
      for (let i = 0; i < options.length; i++) {
        const opt = options[i]
        await tx.productOption.create({
          data: {
            menuItemId: item.id,
            name: opt.name,
            required: opt.required,
            position: opt.position ?? i,
            items: {
              create: opt.items.map((oi, j) => ({
                name: oi.name,
                priceDelta: oi.priceDelta,
                position: oi.position ?? j,
              })),
            },
          },
        })
      }
      return tx.menuItem.findUnique({
        where: { id: item.id },
        include: { options: { orderBy: { position: 'asc' }, include: { items: { orderBy: { position: 'asc' } } } } },
      })
    })
    return res.json(serializeOptions(result))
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
            items: {
              where: { available: true },
              orderBy: { name: 'asc' },
              include: { options: { orderBy: { position: 'asc' }, include: { items: { orderBy: { position: 'asc' } } } } },
            },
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
    const categories = restaurant.categories.map(serializeCategory)
    return res.json({ ...restaurant, categories, cuisineType })
  } catch (err) { next(err) }
})

router.get('/:slug/table/:tableId', async (req, res, next) => {
  try {
    const table = await prisma.table.findFirst({
      where: { id: req.params.tableId, restaurant: { slug: req.params.slug }, isActive: true },
      include: { restaurant: true },
    })
    if (!table) return res.status(404).json({ error: 'Mesa não encontrada' })
    // Return table info without exposing sessionCode; client must call /join to validate
    const { sessionCode: _sc, ...safeTable } = table
    return res.json({ ...safeTable, requiresCode: true })
  } catch (err) { next(err) }
})

export default router
