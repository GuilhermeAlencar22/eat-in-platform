import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { signToken } from '../lib/jwt'
import { requireAuth } from '../middleware/auth'

const router = Router()

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

const registerSchema = z.object({
  restaurantName: z.string().min(2).max(80),
  slug: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'Slug: apenas letras minúsculas, números e hífens'),
  ownerName: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6),
})

// POST /api/auth/register — cria restaurante + dono
router.post('/register', async (req, res, next) => {
  try {
    console.log('[register] body:', JSON.stringify(req.body))
    const data = registerSchema.parse(req.body)

    const slugInUse = await prisma.restaurant.findUnique({ where: { slug: data.slug } })
    if (slugInUse) {
      console.log('[register] slug em uso:', data.slug)
      return res.status(409).json({ error: 'Esse slug já está em uso. Escolha outro.' })
    }

    const emailInUse = await prisma.staff.findUnique({ where: { email: data.email } })
    if (emailInUse) {
      console.log('[register] email em uso:', data.email)
      return res.status(409).json({ error: 'E-mail já cadastrado.' })
    }

    const hashedPassword = await bcrypt.hash(data.password, 10)

    const restaurant = await prisma.restaurant.create({
      data: {
        name: data.restaurantName,
        slug: data.slug,
        isOpen: true,
        staff: {
          create: {
            name: data.ownerName,
            email: data.email,
            password: hashedPassword,
            role: 'OWNER',
          },
        },
        tables: {
          create: Array.from({ length: 10 }, (_, i) => ({
            number: i + 1,
            label: `Mesa ${i + 1}`,
            capacity: 4,
          })),
        },
      },
      include: {
        staff: { where: { email: data.email } },
      },
    })

    const owner = restaurant.staff[0]
    console.log('[register] criado:', restaurant.name, '| owner:', owner.email)

    const token = signToken({
      staffId: owner.id,
      restaurantId: restaurant.id,
      role: owner.role,
    })

    return res.status(201).json({
      token,
      staff: {
        id: owner.id,
        name: owner.name,
        email: owner.email,
        role: owner.role,
        restaurant: {
          id: restaurant.id,
          name: restaurant.name,
          slug: restaurant.slug,
          isOpen: restaurant.isOpen,
        },
      },
    })
  } catch (err) {
    console.error('[register] erro:', err)
    next(err)
  }
})

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body)

    const staff = await prisma.staff.findUnique({
      where: { email },
      include: { restaurant: true },
    })

    if (!staff) {
      return res.status(401).json({ error: 'Credenciais inválidas' })
    }

    const passwordMatch = await bcrypt.compare(password, staff.password)
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Credenciais inválidas' })
    }

    const token = signToken({
      staffId: staff.id,
      restaurantId: staff.restaurantId,
      role: staff.role,
    })

    return res.json({
      token,
      staff: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        restaurant: {
          id: staff.restaurant.id,
          name: staff.restaurant.name,
          slug: staff.restaurant.slug,
          isOpen: staff.restaurant.isOpen,
        },
      },
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const staff = await prisma.staff.findUnique({
      where: { id: req.staff!.staffId },
      include: { restaurant: true },
    })

    if (!staff) {
      return res.status(404).json({ error: 'Usuário não encontrado' })
    }

    return res.json({
      id: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      restaurant: {
        id: staff.restaurant.id,
        name: staff.restaurant.name,
        slug: staff.restaurant.slug,
        isOpen: staff.restaurant.isOpen,
      },
    })
  } catch (err) {
    next(err)
  }
})

export default router
