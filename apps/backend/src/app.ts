import 'dotenv/config'
import express, { Express, Request, Response } from 'express'
import path from 'path'
import cors from 'cors'
import { corsOptions } from './config/corsOptions.js'
import { corsOptionsPublic } from './config/corsOptionsPublic.js'
import { externalApiLimiter } from './middleware/externalApiLimiter.js'
import { logger, requestLogger, assignRequestId } from './middleware/loggers.js'
import cookieParser from 'cookie-parser'
import session from 'express-session'
import { RedisStore } from 'connect-redis'
import { sessionRedis } from './queues/sessionRedisConn.js'
import { router as adminRoutes } from './routes/admin.js'
import { bullmqAuthCheck } from './controllers/admin/bullmqAuthCheck.js'
import mongoose from 'mongoose'
import { connectDB } from './config/dbConn.js'
import { initOrcidClient } from './controllers/auth/orcidClientConfig.js'
import { CronJob } from 'cron'
import { deleteOldJobs } from './middleware/jobCleaner.js'
import { config, getEnvVar, isCookieSecure } from './config/config.js'
import sfapiRoutes from './routes/sfapi.js'
import registerRoutes from './routes/register.js'
import verifyRoutes from './routes/verify.js'
import magicklinkRoutes from './routes/magicklink.js'
import authRoutes from './routes/auth.js'
import jobsRoutes from './routes/jobs.js'
import usersRoutes from './routes/users.js'
import af2paeRoutes from './routes/af2pae.js'
import autorgRoutes from './routes/autorg.js'
import mwCheckRoutes from './routes/mwCheck.js'
import bullmqRoutes from './routes/bullmq.js'
import configsRoutes from './routes/configs.js'
import adminAnalyticsRoutes from './routes/admin-analytics.js'
import externalRoutes from './routes/external.js'
import adminApiRoutes from './routes/admin-api.js'
import publicJobsRoutes from './routes/public.js'
import exampleData from './routes/examples.js'
import userReportRoutes from './routes/user-reports.js'
import './workers/deleteBilboMDJobsWorker.js'
import swaggerUi from 'swagger-ui-express'
import swaggerSpec from './openapi/swagger.js'
import logPublicJobIPs from './middleware/logPublicJobIPs.js'

// Instantiate the app
const app: Express = express()

const environment: string = process.env.NODE_ENV || 'development'

const viewsPath = '/app/views'

logger.info(`Starting in ${environment} mode`)

// Trust exactly 2 proxies: Cloudflare and Docker host
app.set('trust proxy', 2)

// Prevent MongoDB operator injection in all Mongoose queries
mongoose.set('sanitizeFilter', true)

// Connect to MongoDB
connectDB()

// Initialize the ORCID client configuration only when ORCID auth is enabled.
// See https://github.com/bl1231/bilbomd/issues/817 — ORCID is gated behind a
// feature flag until the hardening work is complete.
if (config.orcidAuthEnabled) {
  await initOrcidClient()
  logger.info('ORCID auth enabled')
} else {
  logger.info('ORCID auth disabled (ORCID_AUTH_ENABLED is not true)')
}

// custom middleware logger
app.use(assignRequestId)
app.use(requestLogger)

// Cross Origin Resource Sharing
// prevents unwanted clients from accessing our backend API.
app.use(cors(corsOptions))

// built-in middleware to handle urlencoded FORM data
// File uploads are multipart and go through multer (middleware/upload.ts),
// so these parsers only ever see small payloads.
app.use(express.urlencoded({ extended: true, limit: '1mb' }))

// built-in middleware for JSON
app.use(express.json({ limit: '1mb' }))

// middleware for COOKIES
app.use(cookieParser())

// Session management — Redis-backed so sessions survive restarts and are
// shared across replicas. The ORCID flow uses req.session.orcidProfile as
// the bridge between /orcid/callback and /orcid/finalize; an in-memory
// store would strand mid-OAuth users on the confirmation page.
// connect-redis@9 requires the official redis@5 client API (not ioredis).
await sessionRedis.connect()

app.use(
  session({
    store: new RedisStore({ client: sessionRedis, prefix: 'bilbomd-sess:' }),
    name: 'bilbomd-session',
    secret: getEnvVar('SESSION_SECRET'),
    resave: false,
    saveUninitialized: false,
    // `rolling` slides the expiry forward on every request so an active user's
    // session never lapses mid-use. This matters for MD movie playback: native
    // <video> requests can't carry the JWT, so they authenticate via this
    // cookie (see middleware/videoAuth.ts). Without rolling + a long maxAge the
    // cookie expired 15 min after creation while the 7-day refresh token kept
    // the app working, so movies 401'd with "Video access attempt without valid
    // session". maxAge now matches the refresh-token lifetime. See issue #911.
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: isCookieSecure(), // HTTPS-only unless COOKIE_SECURE=false
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days, matches refresh-token lifetime
    }
  })
)

// Serve static files
app.use('/', express.static('public'))

app.get('/api/v1/admin/bullmq-auth', bullmqAuthCheck)

app.use('/admin/bullmq', adminRoutes)

app.use('/sfapi', sfapiRoutes)

// Group version 1 routes under /api/v1
const v1Router = express.Router()

// Register our v1 routes
v1Router.use('/register', registerRoutes)
v1Router.use('/verify', verifyRoutes)
v1Router.use('/magicklink', magicklinkRoutes)
v1Router.use('/auth', authRoutes)
v1Router.use('/jobs', jobsRoutes)
v1Router.use('/users', usersRoutes)
v1Router.use('/user-reports', userReportRoutes)
v1Router.use('/af2pae', af2paeRoutes)
v1Router.use('/autorg', autorgRoutes)
v1Router.use('/mw-check', mwCheckRoutes)
v1Router.use('/bullmq', bullmqRoutes)
v1Router.use('/configs', configsRoutes)
v1Router.use(
  '/external/jobs',
  cors(corsOptionsPublic),
  externalApiLimiter,
  externalRoutes
)
v1Router.use('/admin', adminApiRoutes)
v1Router.use('/admin/analytics', adminAnalyticsRoutes)
v1Router.use('/public/jobs', logPublicJobIPs, publicJobsRoutes)
v1Router.use('/public/examples', exampleData)

// Apply v1Router under /api/v1
app.use('/api/v1', v1Router)

// Route to dynamically serve our Swagger API documentation
app.use(
  '/api-docs',
  cors(corsOptionsPublic),
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec)
)

// Serve the Swagger docs in JSON format
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  res.status(200).json(swaggerSpec)
})

// Health check route
// Define the possible MongoDB connection states
const mongoConnectionStates: { [key: number]: string } = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
}

// Health check route
app.get('/healthcheck', (req: Request, res: Response) => {
  const mongoState: number = mongoose.connection.readyState

  const healthStatus = {
    app: 'healthy',
    mongo: mongoConnectionStates[mongoState] || 'unknown'
  }

  if (mongoState !== 1) {
    res.status(503).json(healthStatus) // Return 503 if MongoDB is not connected
  } else {
    res.status(200).json(healthStatus) // Return 200 if everything is healthy
  }
})

CronJob.from({
  cronTime: '11 1 * * *',
  timeZone: 'America/Los_Angeles',
  onTick: deleteOldJobs,
  start: true
})

app.all(/.*/, (req, res) => {
  res.status(404)
  if (req.accepts('html')) {
    res.sendFile(path.join(viewsPath, '404.html'))
  } else if (req.accepts('json')) {
    res.json({ error: '404 Not Found' })
  } else {
    res.type('txt').send('404 Not Found')
  }
})

mongoose.connection.on('error', (err) => {
  logger.error('mongoose connection error', {
    no: err.no,
    code: err.code,
    syscall: err.syscall,
    hostname: err.hostname
  })
})

export default app
