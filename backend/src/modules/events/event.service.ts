import { EventRepository } from './event.repository'
import type { CreateEventInput, UpdateEventInput } from './event.types'

export const EventService = {
  list(restaurantId: string) {
    return EventRepository.findAllByRestaurant(restaurantId)
  },

  async create(restaurantId: string, input: CreateEventInput) {
    return EventRepository.create(restaurantId, input)
  },

  async update(id: string, restaurantId: string, input: UpdateEventInput) {
    const event = await EventRepository.findById(id, restaurantId)
    if (!event) throw Object.assign(new Error('Evento não encontrado'), { status: 404 })
    return EventRepository.update(id, input)
  },

  async remove(id: string, restaurantId: string) {
    const event = await EventRepository.findById(id, restaurantId)
    if (!event) throw Object.assign(new Error('Evento não encontrado'), { status: 404 })
    return EventRepository.delete(id)
  },
}
