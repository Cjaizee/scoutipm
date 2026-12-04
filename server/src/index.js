import 'dotenv/config'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { errorHandler } from './middleware/errorHandler.js'
import devMockRouter from './routes/devMock.js'
import authRouter from './routes/auth.js'
import fieldsRouter from './routes/fields.js'
import reportFollowUpsRouter from './routes/reportFollowUps.js'
import reportsRouter from './routes/reports.js'
import dashboardRouter from './routes/dashboard.js'
import adminRouter from './routes/admin.js'

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000

app.use(helmet())
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }))
app.use(express.json())

const useSandbox =
  process.env.USE_DEV_SANDBOX === 'true' ||
  !process.env.DATABASE_URL ||
  process.env.DATABASE_URL.includes('[PROJECT-REF]')

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', mode: useSandbox ? 'sandbox' : 'production', timestamp: new Date().toISOString() })
})

if (useSandbox) {
  console.log('Running in local Dev Sandbox mode (in-memory DB + real Gemini/Pinecone RAG)')
  app.use('/api', devMockRouter)
} else {
  app.use('/api/auth', authRouter)
  app.use('/api/fields', fieldsRouter)
  app.use('/api/reports', reportFollowUpsRouter, reportsRouter)
  app.use('/api/dashboard', dashboardRouter)
  app.use('/api/admin', adminRouter)
}

app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } })
})

app.use(errorHandler)

const server = app.listen(PORT, (err) => {
  if (!err) console.log(`Server running on http://localhost:${PORT} (PID ${process.pid})`)
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the old backend terminal with Ctrl+C, then run npm run dev again. Keep the configured port unchanged.`)
  } else {
    console.error('Backend could not start:', err.message)
  }
  process.exit(1)
})

export default app