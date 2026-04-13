import { Request, Response, NextFunction } from 'express'
import { EventService } from './event.service'
import { createEventSchema, updateEventSchema } from './event.types'

export const EventController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const events = await EventService.list(req.staff!.restaurantId)
      return res.json(events)
    } catch (err) { next(err) }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createEventSchema.parse(req.body)
      const event = await EventService.create(req.staff!.restaurantId, input)
      return res.status(201).json(event)
    } catch (err) { next(err) }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const input = updateEventSchema.parse(req.body)
      const event = await EventService.update(req.params.id, req.staff!.restaurantId, input)
      return res.json(event)
    } catch (err) {
      const e = err as Error & { status?: number }
      if (e.status === 404) return res.status(404).json({ error: e.message })
      next(err)
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      await EventService.remove(req.params.id, req.staff!.restaurantId)
      return res.status(204).end()
    } catch (err) {
      const e = err as Error & { status?: number }
      if (e.status === 404) return res.status(404).json({ error: e.message })
      next(err)
    }
  },
}
