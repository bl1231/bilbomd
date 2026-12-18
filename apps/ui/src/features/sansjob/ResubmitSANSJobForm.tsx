import { Alert, LinearProgress } from '@mui/material'
import { useParams } from 'react-router'
import type { BilboMDSANSDTO } from '@bilbomd/bilbomd-types'
import {
  useCheckJobFilesQuery,
  useGetJobByIdQuery,
  useGetFileByIdAndNameQuery
} from 'slices/jobsApiSlice'
import NewSANSJob from './NewSANSJobForm'

const ResubmitSANSJob = () => {
  const { id = '' } = useParams()
  const job = useGetJobByIdQuery(id, { skip: !id })
  const mongo = job.currentData?.mongo
  const original =
    mongo?.jobType === 'sans' ? (mongo as BilboMDSANSDTO) : undefined
  const files = useCheckJobFilesQuery(original?.id ?? '', {
    skip: !original,
    refetchOnMountOrArgChange: true
  })
  // Older jobs may have no saved chain percentages. Recover the IDs from
  // the same cached file used for constraints and ligand detection.
  const structure = useGetFileByIdAndNameQuery(
    { id, filename: original?.pdb_file ?? '' },
    {
      skip:
        !files.currentData?.pdb_file ||
        !!original?.deuteration_fractions?.length
    }
  )
  if (
    job.isLoading ||
    files.isLoading ||
    files.isFetching ||
    structure.isLoading
  )
    return <LinearProgress />
  if (!original || !files.currentData) {
    return (
      <Alert severity="error">
        The original SANS job or its file list could not be loaded.
      </Alert>
    )
  }
  return (
    <NewSANSJob
      key={id}
      original={original}
      savedStructure={structure.currentData}
      files={files.currentData}
    />
  )
}
export default ResubmitSANSJob
