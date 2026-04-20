import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { deleteFromCloudinary } from '../lib/cloudinary'

const router = Router()

const SELECT_FIELDS = {
  id: true,
  name: true,
  slug: true,
  description: true,
  logo: true,
  coverImage: true,
  address: true,
  phone: true,
  openingHours: true,
  isOpen: true,
  cuisineType: true,
  petFriendly: true,
  smokingArea: true,
  accessible: true,
  parkingType: true,
  parkingEase: true,
  cashbackEnabled: true,
  cashbackRate: true,
  cashbackExpiryDays: true,
} as const

function parseCuisineType(raw: string | null): string[] {
  if (!raw) return []
  try { return JSON.parse(raw) } catch { return [raw] }
}

router.get('/profile', requireAuth, async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: req.staff!.restaurantId },
      select: SELECT_FIELDS,
    })
    if (!restaurant) return res.status(404).json({ error: 'Restaurante não encontrado' })
    return res.json({ ...restaurant, cuisineType: parseCuisineType(restaurant.cuisineType) })
  } catch (err) { next(err) }
})

const profileSchema = z.object({
  description: z.string().max(500).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  phone: z.string().max(20).optional().nullable(),
  openingHours: z.string().max(100).optional().nullable(),
  cuisineType: z.union([
    z.array(z.string()).transform((arr) => JSON.stringify(arr)),
    z.string().max(200),
  ]).optional().nullable(),
  isOpen: z.boolean().optional(),
  petFriendly: z.boolean().optional(),
  smokingArea: z.boolean().optional(),
  accessible: z.boolean().optional(),
  parkingType: z.enum(['street', 'valet', 'none']).optional().nullable(),
  parkingEase: z.enum(['easy', 'hard']).optional().nullable(),
  logo: z.string().max(1000).optional().nullable(),
  coverImage: z.string().max(1000).optional().nullable(),
  cashbackEnabled: z.boolean().optional(),
  cashbackRate: z.union([z.number(), z.string().transform(Number)]).pipe(z.number().min(0).max(1)).optional(),
  cashbackExpiryDays: z.number().int().min(1).max(3650).optional().nullable(),
})

router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const data = profileSchema.parse(req.body)

    // Deleta imagens antigas no Cloudinary se foram substituídas
    const current = await prisma.restaurant.findUnique({
      where: { id: req.staff!.restaurantId },
      select: { logo: true, coverImage: true },
    })
    if (current) {
      if (data.logo !== undefined && data.logo !== current.logo && current.logo) {
        await deleteFromCloudinary(current.logo)
      }
      if (data.coverImage !== undefined && data.coverImage !== current.coverImage && current.coverImage) {
        await deleteFromCloudinary(current.coverImage)
      }
    }

    const restaurant = await prisma.restaurant.update({
      where: { id: req.staff!.restaurantId },
      data,
      select: SELECT_FIELDS,
    })
    return res.json(restaurant)
  } catch (err) { next(err) }
})

export default router
