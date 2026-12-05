import { useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Link,
  Pagination,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  USER_REPORT_LIMITS,
  USER_REPORT_PAGE_SIZE,
  type UserReportDTO,
  type UserReportKind,
  type UserReportStatus
} from '@bilbomd/bilbomd-types'
import {
  useGetUserReportsQuery,
  useUpdateUserReportMutation
} from 'slices/userReportsApiSlice'
import { formatDateSafe } from 'utils/dates'
import { getErrorMessage } from 'utils/apiError'

type StatusFilter = UserReportStatus | 'all'

const KIND_LABEL: Record<UserReportKind, string> = {
  bug: 'Bug reports',
  suggestion: 'Suggestions'
}

const monoSx = {
  fontFamily: 'monospace',
  fontSize: '0.8125rem',
  wordBreak: 'break-all'
} as const

const Diagnostics = ({ report }: { report: UserReportDTO }) => {
  const { diagnostics } = report
  if (!diagnostics) return null
  const { client, failed_requests, js_errors } = diagnostics
  return (
    <Stack spacing={1.5}>
      <Typography variant="body2">
        <strong>Browser:</strong>{' '}
        {[client.browser, client.browser_version].filter(Boolean).join(' ') ||
          'unknown'}{' '}
        on {client.os ?? 'unknown'}
        {client.mobile && ' (mobile)'} · window {client.viewport.width}×
        {client.viewport.height} · {client.color_scheme ?? '?'} theme (
        {client.theme_setting ?? '?'}) · {client.timezone ?? '?'} ·{' '}
        {client.languages.join(', ')}
      </Typography>
      {failed_requests.length > 0 && (
        <Box>
          <Typography variant="subtitle2">Failed requests</Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Method</TableCell>
                <TableCell>Path</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {failed_requests.map((request, i) => (
                <TableRow key={i}>
                  <TableCell>
                    {formatDateSafe(request.at, 'HH:mm:ss')}
                  </TableCell>
                  <TableCell>{request.method}</TableCell>
                  <TableCell sx={monoSx}>{request.path}</TableCell>
                  <TableCell>{request.status ?? 'no answer'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      {js_errors.length > 0 && (
        <Box>
          <Typography variant="subtitle2">Page errors</Typography>
          {js_errors.map((pageError, i) => (
            <details key={i}>
              <Typography
                component="summary"
                variant="body2"
                sx={monoSx}
              >
                {formatDateSafe(pageError.at, 'HH:mm:ss')} {pageError.message}
              </Typography>
              <Box
                component="pre"
                sx={{ ...monoSx, whiteSpace: 'pre-wrap' }}
              >
                {[pageError.source, pageError.stack].filter(Boolean).join('\n')}
              </Box>
            </details>
          ))}
        </Box>
      )}
    </Stack>
  )
}

export const ReportItem = ({ report }: { report: UserReportDTO }) => {
  const [note, setNote] = useState(report.staff_note)
  // The note as last received. When a refetch brings someone else's newer
  // note, take it unless this admin has edited the field, so Close/Reopen
  // never sends a stale note back as if it were an edit.
  const [receivedNote, setReceivedNote] = useState(report.staff_note)
  if (report.staff_note !== receivedNote) {
    setReceivedNote(report.staff_note)
    if (note === receivedNote) setNote(report.staff_note)
  }
  const [update, { isLoading, error }] = useUpdateUserReportMutation()
  const closed = report.status === 'closed'
  const firstLine = report.body.split('\n')[0]
  const subject = `Re: your BilboMD ${report.kind === 'bug' ? 'bug report' : 'suggestion'}`

  return (
    <Accordion disableGutters>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}
        >
          <Chip
            size="small"
            label={report.status}
            color={closed ? 'default' : 'warning'}
          />
          <Typography
            variant="body2"
            sx={{ whiteSpace: 'nowrap' }}
          >
            {formatDateSafe(report.createdAt, 'yyyy-MM-dd HH:mm')}
          </Typography>
          <Typography
            variant="body2"
            sx={{ fontWeight: 600 }}
          >
            {report.user.username}
          </Typography>
          <Typography
            variant="body2"
            noWrap
            sx={{ minWidth: 0 }}
          >
            {firstLine}
          </Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2}>
          <Typography
            variant="body2"
            sx={{ whiteSpace: 'pre-wrap' }}
          >
            {report.body}
          </Typography>
          <Typography variant="body2">
            <strong>From:</strong> {report.user.username} (
            <Link
              href={`mailto:${report.user.email}?subject=${encodeURIComponent(subject)}`}
            >
              {report.user.email}
            </Link>
            )
            <br />
            <strong>Page:</strong>{' '}
            <Box
              component="span"
              sx={monoSx}
            >
              {report.page_url}
            </Box>
            {report.user_agent && (
              <>
                <br />
                <strong>User agent:</strong>{' '}
                <Box
                  component="span"
                  sx={monoSx}
                >
                  {report.user_agent}
                </Box>
              </>
            )}
            {closed && report.closed_by && (
              <>
                <br />
                <strong>Closed:</strong> by {report.closed_by}{' '}
                {formatDateSafe(report.closed_at, 'yyyy-MM-dd HH:mm')}
              </>
            )}
          </Typography>
          <Diagnostics report={report} />
          <TextField
            label="Staff note"
            size="small"
            multiline
            minRows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            slotProps={{
              htmlInput: { maxLength: USER_REPORT_LIMITS.staffNote }
            }}
          />
          {error && (
            <Alert severity="error">
              {getErrorMessage(error, 'Could not save')}
            </Alert>
          )}
          <Stack
            direction="row"
            spacing={1}
            sx={{ justifyContent: 'flex-end' }}
          >
            <Button
              disabled={isLoading || note === report.staff_note}
              onClick={() => update({ id: report.id, staff_note: note })}
            >
              Save note
            </Button>
            <Button
              variant="contained"
              loading={isLoading}
              onClick={() =>
                update({
                  id: report.id,
                  status: closed ? 'open' : 'closed',
                  ...(note !== report.staff_note && { staff_note: note })
                })
              }
            >
              {closed ? 'Reopen' : 'Close'}
            </Button>
          </Stack>
        </Stack>
      </AccordionDetails>
    </Accordion>
  )
}

/** Admins read and triage the bug reports and suggestions users send. */
const UserReportsPanel = () => {
  const [kind, setKind] = useState<UserReportKind>('bug')
  const [status, setStatus] = useState<StatusFilter>('open')
  const [page, setPage] = useState(1)
  const { data, isLoading, isFetching, error } = useGetUserReportsQuery({
    kind,
    ...(status !== 'all' && { status }),
    page,
    pageSize: USER_REPORT_PAGE_SIZE
  })
  const pageCount = data ? Math.ceil(data.total / data.pageSize) : 0
  // Closing the last open report on the last page leaves that page empty
  if (data && page > 1 && page > pageCount && !isFetching) {
    setPage(Math.max(pageCount, 1))
  }

  return (
    <Box sx={{ p: 2 }}>
      <Typography
        variant="h6"
        sx={{ mb: 1 }}
      >
        User feedback
      </Typography>
      <Stack
        direction="row"
        spacing={2}
        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}
      >
        <Tabs
          value={kind}
          onChange={(_event, value) => {
            setKind(value)
            setPage(1)
          }}
        >
          <Tab
            value="bug"
            label={KIND_LABEL.bug}
          />
          <Tab
            value="suggestion"
            label={KIND_LABEL.suggestion}
          />
        </Tabs>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={status}
          onChange={(_event, value: StatusFilter | null) => {
            if (!value) return
            setStatus(value)
            setPage(1)
          }}
          aria-label="Filter by status"
        >
          <ToggleButton value="open">Open</ToggleButton>
          <ToggleButton value="closed">Closed</ToggleButton>
          <ToggleButton value="all">All</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      {isLoading ? (
        <CircularProgress />
      ) : error ? (
        <Alert severity="error">
          {getErrorMessage(
            error,
            `Failed to load ${KIND_LABEL[kind].toLowerCase()}`
          )}
        </Alert>
      ) : !data || data.reports.length === 0 ? (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ py: 2 }}
        >
          No {status === 'all' ? '' : `${status} `}
          {KIND_LABEL[kind].toLowerCase()}.
        </Typography>
      ) : (
        <Box sx={{ opacity: isFetching ? 0.6 : 1 }}>
          {data.reports.map((report) => (
            <ReportItem
              key={report.id}
              report={report}
            />
          ))}
          {pageCount > 1 && (
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', justifyContent: 'flex-end', mt: 1 }}
            >
              <Typography
                variant="body2"
                color="text.secondary"
              >
                {(page - 1) * data.pageSize + 1}–
                {(page - 1) * data.pageSize + data.reports.length} of{' '}
                {data.total}
              </Typography>
              <Pagination
                count={pageCount}
                page={page}
                onChange={(_event, value) => setPage(value)}
                size="small"
              />
            </Stack>
          )}
        </Box>
      )}
    </Box>
  )
}

export default UserReportsPanel
