import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Link,
  Paper,
  Stack,
  Typography
} from '@mui/material'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import { useFormikContext } from 'formik'
import type { OpenMMLigandDTO } from '@bilbomd/bilbomd-types'
import {
  detectGaffCofactors,
  detectMetalCofactors,
  isPlddtColumnAllZero
} from 'schemas/ValidationFunctions'
import { useGetFileByIdAndNameQuery } from 'slices/jobsApiSlice'
import type { SubmitError } from 'utils/submitError'
import {
  fileProblem,
  inspectStructure,
  needsUpload,
  type LigandForm,
  type LigandRow
} from './ligandInput'

interface Props {
  auto?: boolean
  jobId?: string
  saved?: OpenMMLigandDTO[]
  available?: Record<string, boolean>
  error: SubmitError | null
  clearError: () => void
}

const MetalWarning = ({ names }: { names: string[] }) =>
  names.length ? (
    <Alert severity="warning">
      {names.join(', ')} will be removed before MD. These metal-containing
      cofactors have no OpenMM parameters here. To retain them, prepare CRD and
      PSF files with{' '}
      <Link
        href="https://charmm-gui.org/"
        target="_blank"
        rel="noopener noreferrer"
      >
        CHARMM-GUI
      </Link>{' '}
      and submit a Classic CHARMM job.
    </Alert>
  ) : null

const StructureWarnings = ({
  file,
  auto,
  legacy
}: {
  file: File
  auto?: boolean
  legacy: boolean
}) => {
  const [warnings, setWarnings] = useState<{
    file: File
    gaff: string[]
    metals: string[]
    lowConfidence: boolean
  }>()
  useEffect(() => {
    let current = true
    void Promise.all([
      legacy ? detectGaffCofactors(file) : [],
      legacy ? detectMetalCofactors(file) : [],
      auto ? isPlddtColumnAllZero(file) : false
    ])
      .then(([gaff, metals, lowConfidence]) => {
        if (current) setWarnings({ file, gaff, metals, lowConfidence })
      })
      .catch(() => {
        /* File read errors are reported by structure validation. */
      })
    return () => {
      current = false
    }
  }, [file, auto, legacy])
  if (warnings?.file !== file) return null
  return (
    <>
      {warnings.gaff.length > 0 && (
        <Alert severity="info">
          OpenMM will attempt to parameterize {warnings.gaff.join(', ')} using
          GAFF2.
        </Alert>
      )}
      <MetalWarning names={warnings.metals} />
      {warnings.lowConfidence && (
        <Alert severity="warning">
          All B-factor (pLDDT) values in this structure are zero. BilboMD will
          try to recover per-atom pLDDT from an AlphaFold 3 PAE file. If it
          cannot, no rigid bodies will be defined. Choose a structure that
          retains pLDDT in the B-factor column.
        </Alert>
      )}
    </>
  )
}

const description = (row: LigandRow, lookup: boolean) => {
  if (row.file) return row.file.name
  if (row.saved === 'expired')
    return 'The saved file has expired. Upload it again.'
  if (row.saved)
    return row.saved === 'rcsb'
      ? 'Reuse the saved RCSB file'
      : 'Reuse the original upload'
  if (!row.known)
    return row.copies === 1
      ? 'Upload an SDF.'
      : 'Upload one SDF for all copies.'
  return lookup
    ? `BilboMD will fetch ${row.name} from RCSB when you submit.`
    : 'RCSB lookups are off. Upload an SDF.'
}

const LigandField = ({
  row,
  allowLookups,
  problem,
  isSubmitting,
  replace
}: {
  row: LigandRow
  allowLookups: boolean
  problem?: string
  isSubmitting: boolean
  replace: (name: string, file?: File) => void
}) => {
  const fileInput = useRef<HTMLInputElement>(null)
  const automatic =
    row.known && allowLookups && !row.file && !row.saved && !problem
  const openPicker = () => fileInput.current?.click()
  const label =
    row.file || (row.saved && row.saved !== 'expired')
      ? 'Replace SDF'
      : 'Choose SDF'
  return (
    <Box>
      <Divider />
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        sx={{
          p: 2,
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          gap: 1
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center' }}
          >
            <Typography
              component="strong"
              sx={{ fontWeight: 700 }}
            >
              {row.name}
            </Typography>
            <Typography variant="body2">
              {row.known ? 'Known cofactor' : 'Custom ligand'} · {row.copies}{' '}
              {row.copies === 1 ? 'copy' : 'copies'}
            </Typography>
          </Stack>
          {(!problem || row.file) && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ overflowWrap: 'anywhere' }}
            >
              {description(row, allowLookups)}
            </Typography>
          )}
          {problem && (
            <Typography
              role="alert"
              variant="body2"
              color="error"
            >
              {problem}
            </Typography>
          )}
        </Box>
        <Stack
          direction="row"
          sx={{ alignItems: 'center', gap: 0.5 }}
        >
          {(row.file || row.error) && (
            <Button
              disabled={isSubmitting}
              aria-label={'Remove SDF for ' + row.name}
              size="small"
              onClick={() => replace(row.name)}
            >
              Remove
            </Button>
          )}
          {automatic ? (
            <Link
              component="button"
              type="button"
              variant="body2"
              underline="hover"
              aria-label={'Use my own SDF for ' + row.name}
              disabled={isSubmitting}
              onClick={openPicker}
              sx={{ whiteSpace: 'nowrap' }}
            >
              Use my own SDF
            </Link>
          ) : (
            <Button
              aria-label={label + ' for ' + row.name}
              onClick={openPicker}
              variant="outlined"
              disabled={isSubmitting}
              size="small"
              startIcon={<UploadFileIcon />}
              sx={{ whiteSpace: 'nowrap' }}
            >
              {label}
            </Button>
          )}
          <input
            ref={fileInput}
            hidden
            disabled={isSubmitting}
            type="file"
            accept=".sdf"
            aria-label={'SDF for ' + row.name}
            onChange={(event) => {
              const next = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (next) replace(row.name, next)
            }}
          />
        </Stack>
      </Stack>
    </Box>
  )
}

const LigandPanel = ({
  file,
  saved,
  available,
  error,
  clearError
}: Props & { file?: File }) => {
  const { values, setFieldValue, isSubmitting } = useFormikContext<LigandForm>()
  const { pdb_file: structure, ligandInput: input } = values
  const allowLookups = input?.allowLookups ?? false
  useEffect(() => {
    let current = true
    const load = async () => {
      try {
        if (!file) throw new Error()
        const result = await inspectStructure(file)
        if (!current) return
        const rows = result.rows.map((row) => {
          const previous = saved?.find((entry) => entry.resname === row.name)
          const source =
            available?.[row.name] === false ? 'expired' : previous?.source
          return { ...row, saved: source }
        })
        await setFieldValue('ligandInput', {
          ...result,
          structure,
          rows,
          allowLookups
        })
      } catch {
        if (current)
          await setFieldValue('ligandInput', {
            structure,
            rows: [],
            metals: [],
            allowLookups,
            problem: 'The structure could not be read. Select the file again.'
          })
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [file, structure, saved, available, allowLookups, setFieldValue])

  if (!input || input.structure !== structure)
    return (
      <Typography
        role="status"
        variant="body2"
      >
        Checking the structure for ligands…
      </Typography>
    )
  if (input.problem) return <Alert severity="error">{input.problem}</Alert>
  if (input.rows.length && values.md_engine !== 'openmm')
    return (
      <Alert severity="error">
        Ligands require OpenMM. Select the OpenMM engine to continue.
      </Alert>
    )

  const replace = (name: string, chosen?: File) => {
    if (error?.ligand === name) clearError()
    const rows = input.rows.map((row) => {
      if (row.name !== name) return row
      const issue = chosen && fileProblem(chosen)
      return { ...row, file: issue ? undefined : chosen, error: issue }
    })
    void setFieldValue('ligandInput', { ...input, rows })
  }
  const required = input.rows.filter((row) =>
    needsUpload(row, allowLookups)
  ).length
  const showUploadHelp =
    required > 0 ||
    input.rows.some(
      (row) => row.file || row.error || error?.ligand === row.name
    )
  return (
    <>
      {input.rows.length > 0 && (
        <Paper
          component="section"
          aria-label="Ligands and cofactors"
          variant="outlined"
          sx={{ my: 1, overflow: 'hidden' }}
        >
          <Stack
            direction="row"
            sx={{
              px: 2,
              pt: 1.5,
              pb: showUploadHelp ? 0 : 1.5,
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1
            }}
          >
            <Typography
              variant="subtitle1"
              component="h3"
            >
              Ligands and cofactors
            </Typography>
            {required > 0 && (
              <Chip
                size="small"
                color="warning"
                variant="outlined"
                label={
                  required === 1
                    ? '1 SDF required'
                    : required + ' SDFs required'
                }
              />
            )}
          </Stack>
          {showUploadHelp && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ px: 2, pb: 1.5 }}
            >
              Each SDF must match every copy of the residue. OpenMM uses GAFF2
              to prepare these molecules. Maximum size is 1 MB per file.
            </Typography>
          )}
          {input.rows.map((row) => (
            <LigandField
              key={row.name}
              row={row}
              allowLookups={allowLookups}
              problem={
                row.error ||
                (error?.ligand === row.name ? error.message : undefined)
              }
              isSubmitting={isSubmitting}
              replace={replace}
            />
          ))}
        </Paper>
      )}
      <MetalWarning names={input.metals} />
    </>
  )
}

const ReusedStructure = ({
  filename,
  jobId,
  ...props
}: Props & { filename: string; jobId: string }) => {
  const original = useGetFileByIdAndNameQuery({ id: jobId, filename })
  const file = useMemo(
    () =>
      original.currentData === undefined
        ? undefined
        : new File([original.currentData], filename),
    [original.currentData, filename]
  )
  if (original.isLoading)
    return <Typography role="status">Reading the saved structure…</Typography>
  return (
    <LigandPanel
      {...props}
      file={file}
    />
  )
}

export const StructureFeedback = (props: Props) => {
  const { values } = useFormikContext<LigandForm>()
  const structure = values.pdb_file
  const previous = useRef(structure)
  const { error, clearError } = props
  useEffect(() => {
    if (previous.current !== structure && error?.ligand) clearError()
    previous.current = structure
  }, [structure, error, clearError])
  if (!structure || values.bilbomd_mode === 'crd_psf') return null
  return (
    <Stack
      spacing={1}
      sx={{ width: '100%', maxWidth: 600, my: 1 }}
    >
      {structure instanceof File &&
        values.md_engine === 'openmm' &&
        (!values.ligandInput || props.auto) && (
          <StructureWarnings
            file={structure}
            auto={props.auto}
            legacy={!values.ligandInput}
          />
        )}
      {values.ligandInput &&
        (structure instanceof File ? (
          <LigandPanel
            {...props}
            file={structure}
          />
        ) : (
          props.jobId && (
            <ReusedStructure
              {...props}
              filename={structure}
              jobId={props.jobId}
            />
          )
        ))}
    </Stack>
  )
}
