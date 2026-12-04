import { sessionVersion } from './session.js'
import jwt from 'jsonwebtoken'
import { prisma } from '../config/prisma.js'

// Reload role/status so account changes apply immediately.
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required. No token provided.' },
    })
  }

  const token = authHeader.split(' ')[1]

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        passwordHash: true,
        createdAt: true,
      },
    })

    if (!user || !user.isActive || payload.version !== sessionVersion(user.passwordHash)) {
      return res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Invalid session or user account deactivated.' },
      })
    }

    const { passwordHash, ...profile } = user
    req.user = profile
    next()
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Session expired. Please log in again.' },
      })
    }
    if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
      return res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Invalid token.' },
      })
    }
    // Database outages must not invalidate a valid session.
    console.error('[Auth verification unavailable]', err.code || err.name)
    return res.status(503).json({
      error: { code: 'AUTH_UNAVAILABLE', message: 'Session verification is temporarily unavailable. Please try again when connected.' },
    })
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({
      error: { code: 'FORBIDDEN', message: 'Access denied. Administrator privileges required.' },
    })
  }
  next()
}

export function requireOwnerOrAdmin(getOwnerIdFn) {
  return async (req, res, next) => {
    try {
      const ownerId = await getOwnerIdFn(req)

      if (!ownerId) {
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Resource not found.' },
        })
      }

      if (req.user.role === 'ADMIN' || req.user.id === ownerId) {
        return next()
      }

      return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have permission to modify this resource.' },
      })
    } catch (err) {
      next(err)
    }
  }
}
