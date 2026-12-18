import { apiSlice } from 'app/api/apiSlice'

export interface ConfigResponse {
  useNersc?: string
  enableBilboMdAlphaFold?: string
  enableBilboMdOpenfold?: string
  enableBilboMdBioEmu?: string
  bioemuMaxTokens?: string
  enableCharmmEngine?: string
  enableOpenmmLigands?: string
  allowRcsbLigandLookups?: string
  orcidAuthEnabled?: string
  [key: string]: string | undefined
}

export const configApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getConfigs: builder.query<ConfigResponse, unknown>({
      query: () => ({
        url: '/configs',
        method: 'GET'
      }),
      providesTags: ['Config']
    })
  })
})

export const { useGetConfigsQuery } = configApiSlice
