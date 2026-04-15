import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'

const router = Router()

router.get('/profile', requireAuth, async (req, res, next) => {
  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: req.staff!.restaurantId },
      select: {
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
      },
    })
    if (!restaurant) return res.status(404).json({ error: 'Restaurante não encontrado' })
    return res.json(restaurant)
  } catch (err) { next(err) }
})

const profileSchema = z.object({
  description: z.string().max(500).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  phone: z.string().max(20).optional().nullable(),
  openingHours: z.string().max(100).optional().nullable(),
  cuisineType: z.string().max(50).optional().nullable(),
  isOpen: z.boolean().optional(),
  petFriendly: z.boolean().optional(),
  smokingArea: z.boolean().optional(),
  accessible: z.boolean().optional(),
  parkingType: z.enum(['street', 'valet', 'none']).optional().nullable(),
  parkingEase: z.enum(['easy', 'hard']).optional().nullable(),
  logo: z.string().max(500).optional().nullable(),
  coverImage: z.string().max(500).optional().nullable(),
})

router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const data = profileSchema.parse(req.body)
    const restaurant = await prisma.restaurant.update({
      where: { id: req.staff!.restaurantId },
      data,
      select: {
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
      },
    })
    return res.json(restaurant)
  } catch (err) { next(err) }
})

export default router
