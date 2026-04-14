import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { EventController } from './event.controller'

const router = Router()

router.use(requireAuth)

router.get('/', EventController.list)
router.post('/', requireRole('OWNER', 'MANAGER'), EventController.create)
router.patch('/:id', requireRole('OWNER', 'MANAGER'), EventController.update)
router.delete('/:id', requireRole('OWNER', 'MANAGER'), EventController.remove)

export default router
