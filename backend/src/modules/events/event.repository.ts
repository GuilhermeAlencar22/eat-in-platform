import { prisma } from '../../lib/prisma'
import type { CreateEventInput, UpdateEventInput } from './event.types'

export const EventRepository = {
  findAllByRestaurant(restaurantId: string) {
    return prisma.event.findMany({
      where: { restaurantId },
      orderBy: { startDate: 'asc' },
    })
  },

  findById(id: string, restaurantId: string) {
    return prisma.event.findFirst({ where: { id, restaurantId } })
  },

  create(restaurantId: string, data: CreateEventInput) {
    return prisma.event.create({
      data: { ...data, restaurantId },
    })
  },

  update(id: string, data: UpdateEventInput) {
    return prisma.event.update({ where: { id }, data })
  },

  delete(id: string) {
    return prisma.event.delete({ where: { id } })
  },
}
