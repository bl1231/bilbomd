import { useState, type FormEvent, type ReactNode } from 'react'
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  TextField,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material'
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined'
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined'
import {
  USER_REPORT_LIMITS,
  type UserReportDiagnostics,
  type UserReportKind
} from '@bilbomd/bilbomd-types'
import { useSubmitUserReportMutation } from 'slices/userReportsApiSlice'
import { collectDiagnostics } from 'utils/diagnostics'
import { getErrorMessage } from 'utils/apiError'

const MAX_LENGTH = USER_REPORT_LIMITS.body

interface KindCopy {
  title: string
  tooltip: string
  icon: ReactNode
  intro: string
  label: string
  empty: string
  submit: string
  sentTitle: string
}

const COPY: Record<UserReportKind, KindCopy> = {
  bug: {
    title: 'Report a bug',
    tooltip: 'Report a bug',
    icon: <BugReportOutlinedIcon />,
    intro:
      'Tell the BilboMD team what went wrong. If it involves a job, include its title or ID. They can reply to you by email.',
    label: 'What went wrong?',
    empty: 'Describe what went wrong',
    submit: 'Send report',
    sentTitle: 'Report sent'
  },
  suggestion: {
    title: 'Suggest an idea',
    tooltip: 'Suggest an idea or improvement',
    icon: <LightbulbOutlinedIcon />,
    intro:
      'Have an idea for a new feature, or for making BilboMD easier to use? Tell the BilboMD team. They can reply to you by email.',
    label: 'Your idea',
    empty: 'Describe your idea',
    submit: 'Send suggestion',
    sentTitle: 'Suggestion sent'
  }
}

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`

const codeSx = {
  fontFamily: 'monospace',
  fontSize: '0.8125rem',
  wordBreak: 'break-all'
} as const

interface Snapshot {
  page_url: string
  diagnostics?: UserReportDiagnostics
}

/** Lists what a bug report carries, so nobody sends more than they expect. */
const WhatIsSent = ({ snapshot }: { snapshot: Snapshot }) => {
  if (!snapshot.diagnostics) {
    return (
      <Typography
        variant="caption"
        color="text.secondary"
        component="p"
      >
        Sent with your username and email address, and this page’s address:{' '}
        <Box
          component="span"
          sx={codeSx}
        >
          {snapshot.page_url}
        </Box>
      </Typography>
    )
  }
  const { client, failed_requests, js_errors } = snapshot.diagnostics
  const browser = [client.browser, client.browser_version]
    .filter(Boolean)
    .join(' ')
  return (
    <Box>
      <Typography variant="subtitle2">What this report includes</Typography>
      <Box
        component="ul"
        sx={{ my: 0.5, pl: 3, typography: 'body2' }}
      >
        <li>What you write above</li>
        <li>Your username and email address, from your account</li>
        <li>
          This page’s address:{' '}
          <Box
            component="span"
            sx={codeSx}
          >
            {snapshot.page_url}
          </Box>
        </li>
        <li>
          Your browser and system
          {browser && ` (${browser} on ${client.os ?? 'unknown'})`}, language,
          time zone, screen and window size, and color theme
        </li>
        <li>
          {plural(failed_requests.length, 'failed request')} from this visit
        </li>
        <li>{plural(js_errors.length, 'page error')} from this visit</li>
      </Box>
      <details>
        <Typography
          component="summary"
          variant="body2"
          color="primary"
          sx={{ cursor: 'pointer' }}
        >
          Show exactly what this page sends
        </Typography>
        <Box
          component="pre"
          sx={{
            ...codeSx,
            mt: 1,
            p: 1,
            maxHeight: 240,
            overflow: 'auto',
            bgcolor: 'action.hover',
            borderRadius: 1
          }}
        >
          {JSON.stringify(
            // The browser sends this header itself, and the server keeps it
            {
              user_agent: navigator.userAgent.slice(
                0,
                USER_REPORT_LIMITS.userAgent
              ),
              ...snapshot
            },
            null,
            2
          )}
        </Box>
      </details>
    </Box>
  )
}

interface UserReportButtonProps {
  kind: UserReportKind
}

/** Header button for signed-in users: opens a dialog that sends the BilboMD
 * team a bug report (with browser diagnostics) or a suggestion. */
const UserReportButton = ({ kind }: UserReportButtonProps) => {
  const copy = COPY[kind]
  const theme = useTheme()
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [touched, setTouched] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [submit, { isLoading, error, reset }] = useSubmitUserReportMutation()

  const titleId = `user-report-${kind}-title`
  const blank = body.trim() === ''

  const handleOpen = () => {
    setSnapshot({
      page_url: window.location.href.slice(0, USER_REPORT_LIMITS.url),
      ...(kind === 'bug' && {
        diagnostics: collectDiagnostics(theme.palette.mode)
      })
    })
    setOpen(true)
  }

  // A draft survives closing by accident; only a report that went out is cleared
  const handleClose = () => {
    if (isLoading) return
    setOpen(false)
    reset()
    if (sent) {
      setSent(null)
      setBody('')
      setTouched(false)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setTouched(true)
    if (blank || !snapshot) return
    try {
      const result = await submit({ kind, body, ...snapshot }).unwrap()
      setSent(result.message)
    } catch {
      // Shown from the mutation's error state
    }
  }

  return (
    <>
      <Tooltip title={copy.tooltip}>
        <IconButton
          color="inherit"
          onClick={handleOpen}
          aria-label={copy.title}
          aria-haspopup="dialog"
        >
          {copy.icon}
        </IconButton>
      </Tooltip>
      <Dialog
        open={open}
        onClose={handleClose}
        aria-labelledby={titleId}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle id={titleId}>{copy.title}</DialogTitle>
        {sent ? (
          <>
            <DialogContent>
              <Alert severity="success">
                <AlertTitle>{copy.sentTitle}</AlertTitle>
                {sent}
              </Alert>
            </DialogContent>
            <DialogActions>
              <Button onClick={handleClose}>Close</Button>
            </DialogActions>
          </>
        ) : (
          <Box
            component="form"
            noValidate
            onSubmit={handleSubmit}
          >
            <DialogContent
              sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 0 }}
            >
              <Typography variant="body2">{copy.intro}</Typography>
              <TextField
                label={copy.label}
                required
                autoFocus
                multiline
                minRows={4}
                maxRows={10}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                onBlur={() => setTouched(true)}
                error={touched && blank}
                helperText={
                  touched && blank
                    ? copy.empty
                    : `${(MAX_LENGTH - body.length).toLocaleString()} characters left`
                }
                slotProps={{ htmlInput: { maxLength: MAX_LENGTH } }}
              />
              <Divider />
              {snapshot && <WhatIsSent snapshot={snapshot} />}
              {error && (
                <Alert severity="error">
                  {getErrorMessage(error, 'Could not send. Please try again.')}
                </Alert>
              )}
            </DialogContent>
            <DialogActions>
              <Button
                onClick={handleClose}
                disabled={isLoading}
              >
                Close
              </Button>
              <Button
                type="submit"
                variant="contained"
                loading={isLoading}
              >
                {copy.submit}
              </Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </>
  )
}

export const BugReportButton = () => <UserReportButton kind="bug" />
export const SuggestionButton = () => <UserReportButton kind="suggestion" />

export default UserReportButton
