import { apiSlice } from 'app/api/apiSlice'
import type {
  UserReportCreate,
  UserReportDTO,
  UserReportKind,
  UserReportPage,
  UserReportStatus,
  UserReportSubmitted,
  UserReportUpdate
} from '@bilbomd/bilbomd-types'

interface UserReportFilter {
  kind?: UserReportKind
  status?: UserReportStatus
  /** Counts from 1 */
  page?: number
  pageSize?: number
}

export const userReportsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    submitUserReport: builder.mutation<UserReportSubmitted, UserReportCreate>({
      query: (report) => ({
        url: '/user-reports',
        method: 'POST',
        body: report
      }),
      invalidatesTags: [{ type: 'UserReport', id: 'LIST' }]
    }),
    getUserReports: builder.query<UserReportPage, UserReportFilter>({
      query: ({ kind, status, page, pageSize }) => ({
        url: '/user-reports',
        params: {
          ...(kind && { kind }),
          ...(status && { status }),
          ...(page && { page }),
          ...(pageSize && { pageSize })
        }
      }),
      providesTags: (result) => [
        { type: 'UserReport', id: 'LIST' },
        ...(result?.reports ?? []).map(({ id }) => ({
          type: 'UserReport' as const,
          id
        }))
      ]
    }),
    updateUserReport: builder.mutation<
      UserReportDTO,
      UserReportUpdate & { id: string }
    >({
      query: ({ id, ...update }) => ({
        url: `/user-reports/${id}`,
        method: 'PATCH',
        body: update
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'UserReport', id },
        { type: 'UserReport', id: 'LIST' }
      ]
    })
  })
})

export const {
  useSubmitUserReportMutation,
  useGetUserReportsQuery,
  useUpdateUserReportMutation
} = userReportsApiSlice
