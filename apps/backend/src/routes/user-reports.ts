import express from 'express'
import { verifyJWT } from '../middleware/verifyJWT.js'
import { verifyRoles } from '../middleware/verifyRoles.js'
import { userReportLimiter } from '../middleware/userReportLimiter.js'
import {
  listUserReports,
  submitUserReport,
  updateUserReport
} from '../controllers/userReports/userReportsController.js'

const router = express.Router()
router.use(verifyJWT)

// Any signed-in user can send a bug report or suggestion
router.post('/', userReportLimiter, submitUserReport)

// Only Admins read and triage them
router.get('/', verifyRoles('Admin'), listUserReports)
router.patch('/:id', verifyRoles('Admin'), updateUserReport)

export default router
