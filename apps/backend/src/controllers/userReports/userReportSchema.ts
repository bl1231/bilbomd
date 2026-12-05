import * as yup from 'yup'
import {
  USER_REPORT_KINDS,
  USER_REPORT_LIMITS as LIMIT,
  USER_REPORT_STATUSES
} from '@bilbomd/bilbomd-types'

const nullableString = (max: number) =>
  yup.string().max(max).nullable().defined()

const clientSchema = yup
  .object({
    browser: nullableString(64),
    browser_version: nullableString(32),
    os: nullableString(64),
    mobile: yup.boolean().required(),
    languages: yup.array(yup.string().max(64).required()).max(20).required(),
    timezone: nullableString(64),
    screen: yup
      .object({
        width: yup.number().required(),
        height: yup.number().required()
      })
      .required(),
    viewport: yup
      .object({
        width: yup.number().required(),
        height: yup.number().required()
      })
      .required(),
    device_pixel_ratio: yup.number().required(),
    color_scheme: nullableString(32),
    theme_setting: nullableString(32)
  })
  .noUnknown()
  .required()

const failedRequestSchema = yup
  .object({
    at: yup.string().max(64).required(),
    method: yup.string().max(16).required(),
    path: yup.string().max(LIMIT.url).required(),
    status: yup
      .mixed<number | string>()
      .test(
        'status',
        'status must be a number, a short string or null',
        (value) =>
          value === null ||
          value === undefined ||
          typeof value === 'number' ||
          (typeof value === 'string' && value.length <= 32)
      )
      .nullable()
  })
  .noUnknown()

const pageErrorSchema = yup
  .object({
    at: yup.string().max(64).required(),
    // defined(), not required(): `Promise.reject(new Error())` has an empty
    // message, and one such entry must not block every later report
    message: yup.string().max(LIMIT.message).defined(),
    source: nullableString(LIMIT.url),
    stack: nullableString(LIMIT.stack)
  })
  .noUnknown()

const diagnosticsSchema = yup
  .object({
    client: clientSchema,
    failed_requests: yup
      .array(failedRequestSchema.required())
      .max(LIMIT.entries)
      .required(),
    js_errors: yup
      .array(pageErrorSchema.required())
      .max(LIMIT.entries)
      .required()
  })
  .noUnknown()
  .default(undefined)

export const userReportCreateSchema = yup
  .object({
    kind: yup.string().oneOf(USER_REPORT_KINDS).required(),
    body: yup
      .string()
      .trim()
      .required('Please describe it')
      .max(LIMIT.body, `Keep it under ${LIMIT.body} characters`),
    page_url: yup.string().max(LIMIT.url).required(),
    diagnostics: diagnosticsSchema.when('kind', {
      is: 'bug',
      then: (schema) => schema.required(),
      otherwise: (schema) => schema.strip()
    })
  })
  .noUnknown()

export const userReportUpdateSchema = yup
  .object({
    status: yup.string().oneOf(USER_REPORT_STATUSES),
    staff_note: yup.string().max(LIMIT.staffNote)
  })
  .noUnknown()
  .test(
    'something',
    'Nothing to update',
    (value) => value.status !== undefined || value.staff_note !== undefined
  )
