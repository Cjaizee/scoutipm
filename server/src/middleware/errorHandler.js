// Global error handler — registered last in index.js.
// Normalizes all errors to: { error: { code, message } }
// AppError is for intentional errors thrown by controllers.

export function errorHandler(err, _req, res, _next) {
  console.error(`[ERROR] ${err.message}`, err.stack)

  if (err.name === 'ZodError') {
    return res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input.',
        details: (err.issues || err.errors || []).map((e) => ({ field: e.path.join('.'), message: e.message })),
      },
    })
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token.' },
    })
  }

  // P2002 — unique constraint (e.g. duplicate email)
  if (err.code === 'P2002') {
    const field = err.meta?.target?.[0] || 'field'
    return res.status(422).json({
      error: { code: 'VALIDATION_ERROR', message: `${field} is already taken.` },
    })
  }

  // P2025 — record not found (update/delete on non-existent ID)
  if (err.code === 'P2025') {
    return res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Resource not found.' },
    })
  }

  if (err.statusCode) {
    return res.status(err.statusCode).json({
      error: { code: err.code || 'APP_ERROR', message: err.message },
    })
  }

  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' },
  })
}

// Usage: throw new AppError(404, 'NOT_FOUND', 'Report not found.')
export class AppError extends Error {
  constructor(statusCode, code, message) {
    super(message)
    this.statusCode = statusCode
    this.code = code
  }
}
