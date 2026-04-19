import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { signCustomerToken } from '../lib/jwt'
import { requireCustomer } from '../middleware/auth'

const router = Router()

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

// POST /api/customer/register
router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body)
    const exists = await prisma.customer.findUnique({ where: { email: data.email } })
    if (exists) return res.status(409).json({ error: 'E-mail já cadastrado' })

    const password = await bcrypt.hash(data.password, 10)
    const customer = await prisma.customer.create({
      data: { name: data.name, email: data.email, password, phone: data.phone },
    })

    const token = signCustomerToken(customer.id)
    return res.status(201).json({
      token,
      customer: {
        id: customer.id, name: customer.name, email: customer.email, cashback: customer.cashback,
        deliveryStreet: null, deliveryNumber: null, deliveryZipCode: null,
        deliveryComplement: null, deliveryReference: null,
      },
    })
  } catch (err) { next(err) }
})

// POST /api/customer/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body)
    const customer = await prisma.customer.findUnique({ where: { email } })
    if (!customer || !(await bcrypt.compare(password, customer.password))) {
      return res.status(401).json({ error: 'Credenciais inválidas' })
    }
    const token = signCustomerToken(customer.id)
    return res.json({
      token,
      customer: {
        id: customer.id, name: customer.name, email: customer.email, cashback: customer.cashback,
        deliveryStreet: customer.deliveryStreet, deliveryNumber: customer.deliveryNumber,
        deliveryZipCode: customer.deliveryZipCode, deliveryComplement: customer.deliveryComplement,
        deliveryReference: customer.deliveryReference,
      },
    })
  } catch (err) { next(err) }
})

// GET /api/customer/me
router.get('/me', requireCustomer, async (req, res, next) => {
  try {
    const customerId = req.customer!.customerId
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            items: { include: { menuItem: true } },
            table: true,
            payments: true,
          },
        },
      },
    })
    if (!customer) return res.status(404).json({ error: 'Cliente não encontrado' })
    const { password: _, ...safe } = customer
    return res.json(safe)
  } catch (err) { next(err) }
})

// PATCH /api/customer/address — save delivery address
router.patch('/address', requireCustomer, async (req, res, next) => {
  try {
    const data = z.object({
      deliveryStreet: z.string().min(1),
      deliveryNumber: z.string().min(1),
      deliveryZipCode: z.string().min(1),
      deliveryComplement: z.string().optional().nullable(),
      deliveryReference: z.string().optional().nullable(),
    }).parse(req.body)

    const customer = await prisma.customer.update({
      where: { id: req.customer!.customerId },
      data,
      select: {
        id: true, name: true, email: true, cashback: true,
        deliveryStreet: true, deliveryNumber: true, deliveryZipCode: true,
        deliveryComplement: true, deliveryReference: true,
      },
    })
    return res.json(customer)
  } catch (err) { next(err) }
})

// GET /api/customer/restaurants — public list for client dashboard
router.get('/restaurants', async (req, res, next) => {
  try {
    const { search } = req.query
    const restaurants = await prisma.restaurant.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: String(search), mode: 'insensitive' } },
              { description: { contains: String(search), mode: 'insensitive' } },
            ],
          }
        : undefined,
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        logo: true,
        coverImage: true,
        address: true,
        openingHours: true,
        isOpen: true,
        cashbackEnabled: true,
      },
      orderBy: { name: 'asc' },
    })
    return res.json(restaurants)
  } catch (err) { next(err) }
})

export default router
