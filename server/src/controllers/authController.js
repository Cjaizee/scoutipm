import { sessionVersion } from '../middleware/session.js'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../config/prisma.js'
import { registerSchema, loginSchema } from '../validators/authValidator.js'

// Generates 1-day session token with user ID in sub claim
function createToken(userId, passwordHash) {
  return jwt.sign({ sub: userId, version: sessionVersion(passwordHash) }, process.env.JWT_SECRET, { expiresIn: '1d' })
}

// POST /api/auth/register
export async function register(req, res, next) {
  try {
    const { name, email, password } = registerSchema.parse(req.body)

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      return res.status(422).json({
        error: { code: 'VALIDATION_ERROR', message: 'Email address is already registered.' },
      })
    }

    const passwordHash = await bcrypt.hash(password, 10)

    // Public registration always assigns USER role
    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: 'USER',
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    })

    const token = createToken(user.id, passwordHash)
    res.status(201).json({ token, user })
  } catch (err) {
    next(err)
  }
}

// POST /api/auth/login
export async function login(req, res, next) {
  try {
    const { email, password } = loginSchema.parse(req.body)
    const user = await prisma.user.findUnique({ where: { email } })

    // Generic error to prevent user enumeration
    const genericAuthError = {
      error: { code: 'UNAUTHORIZED', message: 'Invalid email or password.' },
    }

    if (!user || !user.isActive) {
      return res.status(401).json(genericAuthError)
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash)
    if (!isMatch) {
      return res.status(401).json(genericAuthError)
    }

    const token = createToken(user.id, user.passwordHash)
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    })
  } catch (err) {
    next(err)
  }
}

// GET /api/auth/me - Returns authenticated user profile
export async function getMe(req, res) {
  res.json({ user: req.user })
}
