import { Router } from 'express'
import { requireAuth } from '../../middleware/auth'
import { EventController } from './event.controller'

const router = Router()

router.use(requireAuth)

router.get('/', EventController.list)
router.post('/', EventController.create)
router.patch('/:id', EventController.update)
router.delete('/:id', EventController.remove)

export default router
