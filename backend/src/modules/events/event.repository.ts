import { prisma } from '../../lib/prisma'
import type { CreateEventInput, UpdateEventInput } from './event.types'

const WITH_ITEMS = { items: { select: { menuItemId: true } } }

export const EventRepository = {
  findAllByRestaurant(restaurantId: string) {
    return prisma.event.findMany({ where: { restaurantId }, orderBy: { startDate: 'asc' }, include: WITH_ITEMS })
  },

  findById(id: string, restaurantId: string) {
    return prisma.event.findFirst({ where: { id, restaurantId }, include: WITH_ITEMS })
  },

  async create(restaurantId: string, data: CreateEventInput) {
    const { itemIds, ...rest } = data
    return prisma.event.create({
      data: {
        ...rest,
        restaurantId,
        ...(itemIds?.length ? { items: { createMany: { data: itemIds.map((menuItemId) => ({ menuItemId })) } } } : {}),
      } as any,
      include: WITH_ITEMS,
    })
  },

  async update(id: string, data: UpdateEventInput) {
    const { itemIds, ...rest } = data
    return prisma.$transaction(async (tx) => {
      if (itemIds !== undefined) {
        await tx.eventItem.deleteMany({ where: { eventId: id } })
        if (itemIds.length > 0) {
          await tx.eventItem.createMany({ data: itemIds.map((menuItemId) => ({ eventId: id, menuItemId })) })
        }
      }
      return tx.event.update({ where: { id }, data: rest, include: WITH_ITEMS })
    })
  },

  delete(id: string) {
    return prisma.event.delete({ where: { id } })
  },
}
