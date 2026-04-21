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
            review: { select: { id: true, rating: true } },
            restaurant: { select: { id: true, name: true, slug: true, logo: true } },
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

// PATCH /api/customer/password — change password
router.patch('/password', requireCustomer, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(6),
    }).parse(req.body)

    const customer = await prisma.customer.findUnique({ where: { id: req.customer!.customerId } })
    if (!customer) return res.status(404).json({ error: 'Cliente não encontrado' })

    const valid = await bcrypt.compare(currentPassword, customer.password)
    if (!valid) return res.status(401).json({ error: 'Senha atual incorreta' })

    await prisma.customer.update({
      where: { id: customer.id },
      data: { password: await bcrypt.hash(newPassword, 10) },
    })
    return res.json({ ok: true })
  } catch (err) { next(err) }
})

// GET /api/customer/cashback — return authenticated customer's cashback balance
router.get('/cashback', requireCustomer, async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: req.customer!.customerId },
      select: { cashback: true },
    })
    if (!customer) return res.status(404).json({ error: 'Cliente não encontrado' })
    return res.json({ cashback: Number(customer.cashback) })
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
        cuisineType: true,
        events: {
          where: {
            active: true,
            startDate: { lte: new Date() },
            endDate: { gte: new Date() },
          },
          select: { id: true, title: true, type: true },
        },
      },
      orderBy: { name: 'asc' },
    })
    const parsed = restaurants.map((r) => ({
      ...r,
      cuisineType: (() => { try { return r.cuisineType ? JSON.parse(r.cuisineType) : [] } catch { return r.cuisineType ? [r.cuisineType] : [] } })(),
      hasActiveEvents: r.events.length > 0,
      events: undefined,
    }))
    return res.json(parsed)
  } catch (err) { next(err) }
})

export default router
