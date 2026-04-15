// env must be loaded before any other local import
import { env } from './config/env'
import express from 'express'
import { createServer } from 'http'
import path from 'path'
import { Server as SocketServer } from 'socket.io'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import { errorHandler } from './middleware/error'
import { registerSocketHandlers } from './socket/handlers'
import authRouter from './routes/auth'
import menuRouter from './routes/menu'
import ordersRouter from './routes/orders'
import tablesRouter from './routes/tables'
import kitchenRouter from './routes/kitchen'
import dashboardRouter from './routes/dashboard'
import uploadRouter from './routes/upload'
import eventRouter from './modules/events/event.router'
import customerRouter from './routes/customer'
import reviewsRouter from './routes/reviews'
import restaurantProfileRouter from './routes/restaurantProfile'

const app = express()
const httpServer = createServer(app)

const io = new SocketServer(httpServer, {
  cors: {
    origin: env.CORS_ORIGIN,
    methods: ['GET', 'POST'],
  },
})

// Make io available in route handlers
app.set('io', io)

// Middleware
app.use(helmet({ contentSecurityPolicy: false }))
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }))
app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'))
app.use(express.json())
app.use('/uploads', express.static(path.join(process.cwd(), 'public/uploads')))

// Routes
app.use('/api/auth', authRouter)
app.use('/api/menu', menuRouter)
app.use('/api/orders', ordersRouter)
app.use('/api/tables', tablesRouter)
app.use('/api/kitchen', kitchenRouter)
app.use('/api/dashboard', dashboardRouter)
app.use('/api/upload', uploadRouter)
app.use('/api/events', eventRouter)
app.use('/api/customer', customerRouter)
app.use('/api/reviews', reviewsRouter)
app.use('/api/restaurant', restaurantProfileRouter)

app.get('/', (_, res) => res.json({ name: 'Eat In API', status: 'ok' }))

app.get('/api/health', (_, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// Error handler (must be last)
app.use(errorHandler)

// Socket.io handlers
registerSocketHandlers(io)

httpServer.listen(env.PORT, () => {
  console.log(`\n🚀 Eat In API running on http://localhost:${env.PORT}`)
  console.log(`📡 WebSocket server ready`)
  console.log(`🌍 Environment: ${env.NODE_ENV}\n`)
})
