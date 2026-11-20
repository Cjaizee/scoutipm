import { Router } from 'express'
import { register, login, getMe } from '../controllers/authController.js'
import { requireAuth } from '../middleware/auth.js'
import { loginLimiter } from '../middleware/rateLimiter.js'
import { getSettings } from '../config/settingsStore.js'

const router = Router()
router.get('/config', (_req, res) => {
  const { allowRegistrations, defaultInterfaceLang } = getSettings()
  res.json({ allowRegistrations, defaultInterfaceLang })
})

router.post('/register', (req, res, next) => {
  if (!getSettings().allowRegistrations) {
    return res.status(403).json({
      error: { code: 'REGISTRATION_DISABLED', message: 'Self-registration is disabled. Contact your administrator.' },
    })
  }
  return register(req, res, next)
})

router.post('/register', register)
router.post('/login', loginLimiter, login)
router.get('/me', requireAuth, getMe)

export default router
