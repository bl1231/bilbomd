import { logger } from '../middleware/loggers.js'
import nodemailer from 'nodemailer'
import hbs from 'nodemailer-express-handlebars'

const user = process.env.SEND_EMAIL_USER
const name = process.env.BILBOMD_FQDN
const mailHost = process.env.BILBOMD_MAILER_HOST || 'smtp-relay.gmail.com'
const mailPort = process.env.BILBOMD_MAILER_PORT
  ? parseInt(process.env.BILBOMD_MAILER_PORT)
  : 25
const mailSecure = process.env.BILBOMD_MAILER_SECURE === 'true'
const mailUser = process.env.BILBOMD_MAILER_USER
const mailPass = process.env.BILBOMD_MAILER_PASS
const viewPath =
  process.env.BILBOMD_MAILER_TEMPLATES || '/app/dist/templates/mailer/'

const transporter = nodemailer.createTransport({
  name: name,
  host: mailHost,
  port: mailPort,
  secure: mailSecure,
  ...(mailUser && mailPass ? { auth: { user: mailUser, pass: mailPass } } : {})
})

// Register the handlebars templates once; calling use() on every send would
// add another copy of the plugin each time.
transporter.use(
  'compile',
  hbs({
    viewEngine: {
      extname: '.handlebars',
      layoutsDir: viewPath,
      defaultLayout: ''
    },
    viewPath,
    extName: '.handlebars'
  })
)

const sendVerificationEmail = (email: string, url: string, code: string) => {
  logger.info(`send verification email to ${email}`)

  const mailOptions = {
    from: user,
    to: email,
    subject: 'Verify BilboMD email',
    template: 'signup',
    context: {
      confirmationcode: code,
      url: url
    }
  }

  transporter
    .sendMail(mailOptions)
    .then(() => {
      logger.info('Verification Email sent successfully!')
    })
    .catch((error) => {
      logger.error(`Error sending Verification email ${error}`)
    })
}

const sendMagickLinkEmail = (email: string, url: string, otp: string) => {
  logger.info(`Send MagickLink email to ${email}`)

  const mailOptions = {
    from: user,
    to: email,
    subject: 'BilboMD MagickLink',
    template: 'magicklink',
    context: {
      onetimepasscode: otp,
      url: url
    }
  }

  transporter
    .sendMail(mailOptions)
    .then(() => {
      logger.info(`MagickLink Email sent to ${email} successfully!`)
    })
    .catch((error) => {
      logger.error(`Error sending MagickLink email: ${error}`)
    })
}

// Function to send OTP email using a template
const sendOtpEmail = (email: string, url: string, otp: string) => {
  logger.info(`Sending OTP email to ${email} Password is ${otp}`)

  const mailOptions = {
    from: user,
    to: email,
    subject: 'Your OTP Code',
    template: 'otp',
    context: {
      onetimepasscode: otp,
      url: url
    }
  }

  transporter
    .sendMail(mailOptions)
    .then(() => {
      logger.info(`OTP Email sent to ${email} successfully!`)
    })
    .catch((error) => {
      logger.error(`Error sending OTP email: ${error}`)
    })
}

// Function to send OTP email without using a template
// This function is used for local development
const sendOtpEmailLocal = (email: string, url: string, otp: string) => {
  logger.info(`Sending OTP email to ${email} and otp is ${otp}`)

  const mailOptions = {
    from: user,
    to: email,
    subject: 'Your OTP Code',
    text: `Your OTP is: ${otp}`
  }

  transporter
    .sendMail(mailOptions)
    .then(() => {
      logger.info(`OTP Email sent to ${email} successfully!`)
    })
    .catch((error) => {
      logger.error(`Error sending OTP email: ${error}`)
    })
}

const sendUpdatedEmailMessage = (newEmail: string, oldEmail: string) => {
  logger.info(
    `Sending updated email message to ${oldEmail}; new email is ${newEmail}`
  )

  const mailOptions = {
    from: user,
    to: oldEmail,
    subject: 'Your Email Address Has Been Updated',
    template: 'emailUpdated',
    context: {
      oldEmail: oldEmail,
      newEmail: newEmail
    }
  }

  // Send the email
  transporter
    .sendMail(mailOptions)
    .then(() => {
      logger.info(`Email update notification sent to ${oldEmail} successfully!`)
    })
    .catch((error) => {
      logger.error(`Error sending email update notification: ${error}`)
    })
}

const sendDeleteAccountSuccessEmail = (email: string, username: string) => {
  logger.info(`Sending delete account success email to ${email}`)

  const mailOptions = {
    from: user,
    to: email,
    subject: 'Account Deleted Successfully',
    template: 'deleteAccount',
    context: {
      username: username
    }
  }

  // Send the email
  transporter
    .sendMail(mailOptions)
    .then(() => {
      logger.info(`Delete account success email sent to ${email} successfully!`)
    })
    .catch((error) => {
      logger.error(`Error sending delete account success email: ${error}`)
    })
}

interface UserReportEmail {
  recipients: string[]
  kind: 'bug' | 'suggestion'
  username: string
  email: string
  body: string
  pageUrl: string
  /** One line, e.g. "Firefox 140 on macOS · 1 failed request · 0 page errors" */
  diagnostics: string
  url: string
}

// Tells staff about a bug report or suggestion; replies go to the user
const sendUserReportEmail = (report: UserReportEmail) => {
  const kindLabel = report.kind === 'bug' ? 'bug report' : 'suggestion'
  if (report.recipients.length === 0) {
    logger.warn(`No staff recipients for ${kindLabel} from ${report.username}`)
    return
  }
  const firstLine = report.body.split('\n')[0].slice(0, 60)

  const mailOptions = {
    from: user,
    to: report.recipients.join(', '),
    replyTo: report.email,
    subject: `BilboMD ${kindLabel} from ${report.username}: ${firstLine}`,
    template: 'userReport',
    context: {
      kindLabel,
      username: report.username,
      email: report.email,
      body: report.body,
      pageUrl: report.pageUrl,
      diagnostics: report.diagnostics,
      url: report.url
    }
  }

  transporter
    .sendMail(mailOptions)
    .then(() => {
      logger.info(`Sent ${kindLabel} from ${report.username} to staff`)
    })
    .catch((error) => {
      logger.error(`Error sending ${kindLabel} email: ${error}`)
    })
}

export {
  sendVerificationEmail,
  sendMagickLinkEmail,
  sendOtpEmailLocal,
  sendOtpEmail,
  sendUpdatedEmailMessage,
  sendDeleteAccountSuccessEmail,
  sendUserReportEmail
}
