import { z } from 'zod'

const eventBaseSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(1000).optional(),
  type: z.enum(['EVENT', 'PROMOTION']),
  discountType: z.enum(['PERCENTAGE', 'FIXED', 'COMBO']).optional(),
  discountValue: z.coerce.number().positive().optional(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  active: z.boolean().optional().default(true),
  itemIds: z.array(z.string()).optional(),
})

export const createEventSchema = eventBaseSchema.refine(
  (d) => new Date(d.endDate) > new Date(d.startDate),
  { message: 'endDate deve ser posterior a startDate', path: ['endDate'] }
).refine(
  (d) => d.type !== 'PROMOTION' || d.discountType !== undefined,
  { message: 'discountType é obrigatório para promoções', path: ['discountType'] }
)

export const updateEventSchema = eventBaseSchema.partial().superRefine((d, ctx) => {
  if (d.startDate && d.endDate && new Date(d.endDate) <= new Date(d.startDate)) {
    ctx.addIssue({ code: 'custom', message: 'endDate deve ser posterior a startDate', path: ['endDate'] })
  }
  if (d.type === 'PROMOTION' && d.discountType === undefined) {
    ctx.addIssue({ code: 'custom', message: 'discountType é obrigatório para promoções', path: ['discountType'] })
  }
})

export type CreateEventInput = z.infer<typeof createEventSchema>
export type UpdateEventInput = z.infer<typeof updateEventSchema>
