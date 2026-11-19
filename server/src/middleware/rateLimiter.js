import rateLimit from 'express-rate-limit'

// Limit auth attempts to prevent password brute-forcing (10 requests per 15 mins)
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many login attempts. Please try again after 15 minutes.',
    },
  },
})

// Limit Gemini API calls to prevent quota exhaustion (15 requests per hour)
export const diagnoseLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Diagnosis rate limit reached. Please try again later.',
    },
  },
})
