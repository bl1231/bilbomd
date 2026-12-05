import { apiSlice } from 'app/api/apiSlice'
import type {
  UserReportCreate,
  UserReportDTO,
  UserReportKind,
  UserReportStatus,
  UserReportSubmitted,
  UserReportUpdate
} from '@bilbomd/bilbomd-types'

interface UserReportFilter {
  kind?: UserReportKind
  status?: UserReportStatus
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
    getUserReports: builder.query<UserReportDTO[], UserReportFilter>({
      query: ({ kind, status }) => ({
        url: '/user-reports',
        params: { ...(kind && { kind }), ...(status && { status }) }
      }),
      providesTags: (result) => [
        { type: 'UserReport', id: 'LIST' },
        ...(result ?? []).map(({ id }) => ({ type: 'UserReport' as const, id }))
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
