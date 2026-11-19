import { Router } from 'express'
import { register, login, getMe } from '../controllers/authController.js'
import { requireAuth } from '../middleware/auth.js'
import { loginLimiter } from '../middleware/rateLimiter.js'

const router = Router()

router.post('/register', register)
router.post('/login', loginLimiter, login)
router.get('/me', requireAuth, getMe)

export default router
