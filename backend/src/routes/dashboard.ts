import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/auth'
import { toNum, round2 } from '../lib/decimal'

const router = Router()

router.get('/stats', requireAuth, async (req, res, next) => {
  try {
    const restaurantId = req.staff!.restaurantId

    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const todayEnd = new Date()
    todayEnd.setHours(23, 59, 59, 999)

    const [todayOrders, paidOrders, activeOrders, totalTables, occupiedTables] = await Promise.all([
      prisma.order.findMany({
        where: {
          restaurantId,
          createdAt: { gte: todayStart, lte: todayEnd },
          status: { not: 'CANCELLED' },
        },
        include: { items: { include: { menuItem: true } } },
      }),
      prisma.order.findMany({
        where: {
          restaurantId,
          createdAt: { gte: todayStart, lte: todayEnd },
          paymentStatus: 'PAID',
        },
        select: { total: true, tip: true },
      }),
      prisma.order.count({
        where: {
          restaurantId,
          status: { in: ['PENDING', 'PREPARING', 'READY'] },
        },
      }),
      prisma.table.count({
        where: { restaurantId, isActive: true },
      }),
      prisma.table.count({
        where: {
          restaurantId,
          isActive: true,
          orders: {
            some: { status: { in: ['PENDING', 'PREPARING', 'READY'] } },
          },
        },
      }),
    ])

    const todayRevenue = round2(paidOrders.reduce((sum, o) => sum + toNum(o.total), 0))
    const averageTicket = paidOrders.length > 0 ? round2(todayRevenue / paidOrders.length) : 0

    // Revenue by hour (only PAID orders)
    const revenueByHour = Array.from({ length: 24 }, (_, hour) => {
      const hourOrders = todayOrders.filter(
        (o) => o.paymentStatus === 'PAID' && new Date(o.createdAt).getHours() === hour
      )
      return {
        hour,
        revenue: round2(hourOrders.reduce((sum, o) => sum + toNum(o.total), 0)),
      }
    })

    // Top items — use nameSnapshot as fallback for deleted items
    const itemCountMap = new Map<string, { name: string; quantity: number; revenue: number }>()
    for (const order of todayOrders) {
      for (const item of order.items) {
        const itemName = item.menuItem?.name ?? item.nameSnapshot
        if (!itemName) continue
        const key = item.menuItemId ?? `snap:${item.nameSnapshot}`
        const itemPrice = toNum(item.price)
        const existing = itemCountMap.get(key)
        if (existing) {
          existing.quantity += item.quantity
          existing.revenue += itemPrice * item.quantity
        } else {
          itemCountMap.set(key, {
            name: itemName,
            quantity: item.quantity,
            revenue: itemPrice * item.quantity,
          })
        }
      }
    }

    const topItems = Array.from(itemCountMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5)

    return res.json({
      todayRevenue,
      totalOrders: todayOrders.length,
      activeOrders,
      averageTicket,
      tablesOccupied: occupiedTables,
      totalTables,
      revenueByHour,
      topItems,
    })
  } catch (err) {
    next(err)
  }
})

// Recent orders
router.get('/orders/recent', requireAuth, async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { restaurantId: req.staff!.restaurantId },
      include: {
        items: { include: { menuItem: true } },
        table: true,
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })

    return res.json(orders)
  } catch (err) {
    next(err)
  }
})

export default router
