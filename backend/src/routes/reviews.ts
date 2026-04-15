import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { verifyCustomerToken } from '../lib/jwt'

const router = Router()

const reviewSchema = z.object({
  orderId: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
})

// POST /api/reviews — public, optionally authenticated
router.post('/', async (req, res, next) => {
  try {
    const data = reviewSchema.parse(req.body)

    let customerId: string | null = null
    const authHeader = req.headers.authorization
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const payload = verifyCustomerToken(authHeader.slice(7))
        customerId = payload.customerId
      } catch { /* guest */ }
    }

    const order = await prisma.order.findUnique({
      where: { id: data.orderId },
      select: { id: true, restaurantId: true, status: true, review: { select: { id: true } } },
    })

    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' })
    if (order.review) return res.status(400).json({ error: 'Pedido já avaliado' })
    if (!['DELIVERED', 'CANCELLED'].includes(order.status)) {
      return res.status(400).json({ error: 'Avalie após o consumo' })
    }

    const review = await prisma.review.create({
      data: {
        orderId: data.orderId,
        restaurantId: order.restaurantId,
        rating: data.rating,
        comment: data.comment ?? null,
        ...(customerId ? { customerId } : {}),
      },
    })

    return res.status(201).json(review)
  } catch (err) { next(err) }
})

// GET /api/reviews/:restaurantId — public summary
router.get('/:restaurantId', async (req, res, next) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { restaurantId: req.params.restaurantId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, rating: true, comment: true, createdAt: true },
    })

    const avg = reviews.length
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : null

    return res.json({ avg, total: reviews.length, reviews })
  } catch (err) { next(err) }
})

export default router
