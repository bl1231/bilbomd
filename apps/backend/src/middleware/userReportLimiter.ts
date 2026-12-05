import rateLimit from 'express-rate-limit'

// Generous for a person, but stops a script from flooding staff inboxes.
// Runs after verifyJWT, so it counts per user rather than per IP.
const userReportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => `user-report:${req.user ?? 'unknown'}`,
  message: {
    message: 'You have sent a lot of reports this hour. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
})

export { userReportLimiter }
