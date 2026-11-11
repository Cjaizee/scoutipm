import 'dotenv/config'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { errorHandler } from './middleware/errorHandler.js'

// import authRouter      from './routes/auth.js'
// import fieldsRouter    from './routes/fields.js'
// import reportsRouter   from './routes/reports.js'
// import dashboardRouter from './routes/dashboard.js'
// import usersRouter     from './routes/users.js'   // admin — pending team approval

const app = express()
const PORT = process.env.PORT || 3000

// ── Global Middleware ─────────────────────────────────────
app.use(helmet())                                              // secure HTTP headers
app.use(cors({ origin: process.env.CLIENT_ORIGIN, credentials: true }))  // allow only the React client
app.use(express.json())

// ── Routes ────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// app.use('/api/auth',      authRouter)
// app.use('/api/fields',    fieldsRouter)
// app.use('/api/reports',   reportsRouter)
// app.use('/api/dashboard', dashboardRouter)
// app.use('/api/users',     usersRouter)

// ── Fallbacks ─────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } })
})

app.use(errorHandler)   // must be last

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})

export default app
