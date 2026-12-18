import { StructureFeedback } from 'features/ligands/StructureFeedback'
import {
  initialLigandInput,
  appendLigands,
  validateLigands,
  ligandProblem
} from 'features/ligands/ligandInput'
import { useRef, useState } from 'react'
import type { FileCheckResult } from 'types/jobCheckResults'
import { ResubmitConstraints } from 'features/jobs/ResubmitConstraints'
import { parseCifAtomSite, type BilboMDSANSDTO } from '@bilbomd/bilbomd-types'
import {
  Box,
  Button,
  TextField,
  Typography,
  Alert,
  Paper,
  Slider,
  Chip
} from '@mui/material'
import Grid from '@mui/material/Grid'
import { Form, Formik, Field } from 'formik'
import FileSelect from 'features/jobs/FileSelect'
import { ConstraintsFileField } from 'features/constraints/ConstraintsFileField'
import {
  useAddNewSANSJobMutation,
  useCalculateAutoRgMutation
} from 'slices/jobsApiSlice'
import { useAddNewPublicSANSJobMutation } from 'slices/publicJobsApiSlice'
import SendIcon from '@mui/icons-material/Send'
import { TITLE_MAX_LENGTH } from 'schemas/titleSchema'
import { BilboMDSANSJobSchema } from 'schemas/BilboMDSANSJobSchema'
import { sansExpdataSchema } from 'schemas/ExpdataSchema'
import { Debug } from 'components/Debug'
import LinearProgress from '@mui/material/LinearProgress'
import HeaderBox from 'components/HeaderBox'
import TitleField from 'components/TitleField'
import useTitle from 'hooks/useTitle'
import { NewSANSJobFormValues } from '../../types/sansForm'
import NewSANSJobFormInstructions from './NewSANSJobFormInstructions'
import NerscStatusChecker from 'features/nersc/NerscStatusChecker'
import { useGetConfigsQuery } from 'slices/configsApiSlice'
import ChainDeuterationSlider from './ChainDeuterationSlider'
import PublicJobSuccessAlert from 'features/public/PublicJobSuccessAlert'
import JobSuccessAlert from 'features/jobs/JobSuccessAlert'
import SANSPipelineSchematic from './SANSPipelineSchematic'
import { logger } from 'utils/logger'
import { getSubmitError, type SubmitError } from 'utils/submitError'
import { autoRgAlert, type AutoRgAlert } from 'features/jobs/autoRgAlert'
import SubmitErrorAlert from 'components/SubmitErrorAlert'

type NewJobFormProps = {
  mode?: 'authenticated' | 'anonymous'
  original?: BilboMDSANSDTO
  files?: FileCheckResult
  savedStructure?: string
}

const PipelineSchematic = () => (
  <Grid size={{ xs: 12 }}>
    <HeaderBox>
      <Typography>BilboMD SANS Schematic</Typography>
    </HeaderBox>
    <Paper sx={{ p: 2 }}>
      <SANSPipelineSchematic />
    </Paper>
  </Grid>
)

const parsePDBFile = (fileContent: string): string[] => {
  const lines = fileContent.split('\n')
  const chainIdsSet: Set<string> = new Set()
  lines.forEach((line) => {
    if (line.startsWith('ATOM') || line.startsWith('HETATM')) {
      const chainId = line.substring(21, 22).trim()
      if (chainId) chainIdsSet.add(chainId)
    }
  })
  return Array.from(chainIdsSet)
}

const parseCIFFile = (fileContent: string): string[] => {
  const parsed = parseCifAtomSite(fileContent)
  if (!parsed) return []
  const auth = parsed.columnNames.indexOf('auth_asym_id')
  const idx = auth === -1 ? parsed.columnNames.indexOf('label_asym_id') : auth
  if (idx === -1) return []
  const chainIds = new Set<string>()
  for (const row of parsed.dataRows) {
    const val = row[idx]
    if (val && val !== '.' && val !== '?') chainIds.add(val)
  }
  return Array.from(chainIds)
}

const chainIdsFrom = (filename: string, text: string) =>
  /\.cif$/i.test(filename) ? parseCIFFile(text) : parsePDBFile(text)

const NewSANSJob = ({
  mode = 'authenticated',
  original,
  savedStructure,
  files
}: NewJobFormProps) => {
  useTitle(
    mode === 'anonymous'
      ? 'BilboMD: New SANS Job (anonymous)'
      : original
        ? 'BilboMD: Resubmit SANS Job'
        : 'BilboMD: New SANS Job'
  )

  const [addNewSANSJob, { isSuccess: isAuthSuccess, data: authJobResponse }] =
    useAddNewSANSJobMutation()
  const [
    addNewPublicSANSJob,
    { isSuccess: isAnonSuccess, data: anonJobResponse }
  ] = useAddNewPublicSANSJobMutation()
  const isSuccess = mode === 'anonymous' ? isAnonSuccess : isAuthSuccess

  // Transform responses to expected shape
  const publicJobResponse =
    anonJobResponse && mode === 'anonymous'
      ? {
          resultUrl: anonJobResponse.resultUrl,
          publicId: anonJobResponse.publicId,
          md_engine: anonJobResponse.md_engine
        }
      : undefined

  const authSuccessResponse =
    authJobResponse && mode === 'authenticated'
      ? {
          message: authJobResponse.message || 'Job submitted successfully',
          jobid: authJobResponse.jobid,
          uuid: authJobResponse.uuid,
          md_engine: authJobResponse.md_engine
        }
      : undefined

  const [calculateAutoRg, { isLoading }] = useCalculateAutoRgMutation()
  const [isPerlmutterUnavailable, setIsPerlmutterUnavailable] = useState(false)
  const selectedStructure = useRef<File | null>(null)
  const [chainIds, setChainIds] = useState<string[]>(() =>
    original && savedStructure
      ? chainIdsFrom(original.pdb_file, savedStructure)
      : (original?.deuteration_fractions?.map((entry) => entry.label) ?? [])
  )
  const [autoRgError, setAutoRgError] = useState<AutoRgAlert | null>(null)
  const [submitError, setSubmitError] = useState<SubmitError | null>(null)

  const {
    data: config,
    error: configError,
    isLoading: configIsLoading
  } = useGetConfigsQuery('configData')

  if (configIsLoading) return <LinearProgress />

  if (configError)
    return <Alert severity="error">Error loading configuration</Alert>
  if (!config)
    return <Alert severity="error">Configuration not available</Alert>

  const useNersc = config.useNersc?.toLowerCase() === 'true'

  const handleStatusCheck = (isUnavailable: boolean) => {
    setIsPerlmutterUnavailable(isUnavailable)
  }

  const initialValues: NewSANSJobFormValues = {
    title: original
      ? ('resubmit_' + original.title).slice(0, TITLE_MAX_LENGTH)
      : '',
    pdb_file: files?.pdb_file && original ? original.pdb_file : '',
    dat_file: files?.dat_file && original ? original.data_file : '',
    rg: original?.rg ?? 0,
    rg_min: original?.rg_min ?? 0,
    rg_max: original?.rg_max ?? 0,
    constraints: null,
    d2o_fraction: original?.d2o_fraction ?? 100,
    md_engine: 'openmm',
    ligandInput: initialLigandInput(config)
  }

  for (const entry of original?.deuteration_fractions ?? []) {
    initialValues[`deuteration_fraction_${entry.label}`] = entry.fraction
  }
  const onSubmit = async (values: NewSANSJobFormValues) => {
    setSubmitError(null)
    const form = new FormData()
    form.append('title', values.title)
    if (original) {
      form.append('resubmit', 'true')
      form.append('original_job_id', original.id)
    }
    for (const field of ['pdb_file', 'dat_file'] as const) {
      const selected = values[field]
      if (selected instanceof File) form.append(field, selected)
      else if (original && files?.[field]) form.append('reuse_' + field, 'true')
    }
    form.append('rg', values.rg.toString())
    form.append('rg_min', values.rg_min.toString())
    form.append('rg_max', values.rg_max.toString())
    if (values.constraints) {
      form.append('constraints', JSON.stringify(values.constraints))
    }
    form.append('d2o_fraction', values.d2o_fraction.toString())
    form.append('bilbomd_mode', 'sans')
    form.append('md_engine', values.md_engine)
    appendLigands(form, values)

    chainIds.forEach((chainId) => {
      const key =
        `deuteration_fraction_${chainId}` as keyof NewSANSJobFormValues
      form.append(key, String(values[key] ?? 0))
    })

    try {
      await (mode === 'anonymous'
        ? addNewPublicSANSJob(form).unwrap()
        : addNewSANSJob(form).unwrap())
    } catch (error) {
      logger.error('rejected', error)
      setSubmitError(getSubmitError(error))
    }
  }

  const isFormValid = (values: NewSANSJobFormValues) => {
    const hasValidDeuteration = chainIds.every(
      (chainId) =>
        (values[`deuteration_fraction_${chainId}`] ?? 0) >= 0 &&
        (values[`deuteration_fraction_${chainId}`] ?? 0) <= 100
    )

    return (
      !ligandProblem(values) &&
      !isPerlmutterUnavailable &&
      values.title !== '' &&
      values.pdb_file !== '' &&
      values.dat_file !== '' &&
      values.constraints !== null &&
      chainIds.length > 0 &&
      values.d2o_fraction >= 0 &&
      values.d2o_fraction <= 100 &&
      hasValidDeuteration
    )
  }

  const content = (
    <Grid
      container
      spacing={2}
    >
      <NewSANSJobFormInstructions />

      <PipelineSchematic />

      <Grid size={{ xs: 12 }}>
        <HeaderBox>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Typography>
              {original ? 'Resubmit BilboMD SANS Job' : 'BilboMD SANS Job Form'}
            </Typography>
            <Typography
              component="span"
              sx={{ color: 'yellow', ml: 1 }}
            >
              *Experimental - Please report problems to Scott
            </Typography>
          </Box>
        </HeaderBox>
        <Paper sx={{ p: 2 }}>
          {isSuccess ? (
            mode === 'anonymous' && publicJobResponse ? (
              <PublicJobSuccessAlert
                jobResponse={publicJobResponse}
                jobType="SANS"
              />
            ) : authSuccessResponse ? (
              <JobSuccessAlert
                jobResponse={authSuccessResponse}
                jobType="SANS"
              />
            ) : null
          ) : (
            <Formik<NewSANSJobFormValues>
              initialValues={initialValues}
              validate={validateLigands}
              validationSchema={BilboMDSANSJobSchema}
              onSubmit={onSubmit}
            >
              {({
                values,
                errors,
                touched,
                isValid,
                isSubmitting,
                handleChange,
                handleBlur,
                setFieldValue,
                setFieldTouched,
                setValues
              }) => (
                <Form>
                  <Grid
                    container
                    sx={{ flexDirection: 'column' }}
                  >
                    {useNersc && (
                      <NerscStatusChecker
                        systemName="perlmutter"
                        onStatusCheck={handleStatusCheck}
                      />
                    )}

                    {/* Title */}
                    <Grid sx={{ my: 2, width: '100%', maxWidth: '520px' }}>
                      <TitleField />
                    </Grid>

                    {/* PDB file */}
                    <Grid>
                      <Field
                        name="pdb_file"
                        id="pdb-file-upload"
                        existingFileName={
                          files?.pdb_file ? original?.pdb_file : undefined
                        }
                        as={FileSelect}
                        title="Select File"
                        disabled={isSubmitting}
                        setFieldValue={setFieldValue}
                        setFieldTouched={setFieldTouched}
                        error={errors.pdb_file && touched.pdb_file}
                        errorMessage={errors.pdb_file ? errors.pdb_file : ''}
                        fileType="Starting PDB or CIF file *.pdb, *.cif"
                        fileExt=".pdb,.cif"
                        onFileChange={(selectedFile: File) => {
                          selectedStructure.current = selectedFile
                          setChainIds([])
                          setSubmitError(null)
                          void selectedFile
                            .text()
                            .then((text) => {
                              if (selectedStructure.current === selectedFile)
                                setChainIds(
                                  chainIdsFrom(selectedFile.name, text)
                                )
                            })
                            .catch(() => {
                              // File validation displays the read error.
                            })
                        }}
                      />
                      <StructureFeedback
                        jobId={original?.id}
                        saved={original?.openmm_parameters?.ligands}
                        available={files?.ligand_files}
                        error={submitError}
                        clearError={() => setSubmitError(null)}
                      />
                    </Grid>

                    {/* SANS dat file */}
                    <Grid>
                      <Field
                        name="dat_file"
                        id="dat-file-upload"
                        existingFileName={
                          files?.dat_file ? original?.data_file : undefined
                        }
                        as={FileSelect}
                        title="Select File"
                        disabled={isSubmitting || isLoading}
                        setFieldValue={setFieldValue}
                        setFieldTouched={setFieldTouched}
                        error={errors.dat_file && touched.dat_file}
                        errorMessage={errors.dat_file ? errors.dat_file : ''}
                        fileType="experimental SANS data"
                        fileExt=".dat"
                        onFileChange={async (selectedFile: File) => {
                          setAutoRgError(null)
                          const isExpdataValid =
                            await sansExpdataSchema.isValid(selectedFile)
                          if (isExpdataValid) {
                            const formData = new FormData()
                            formData.append('dat_file', selectedFile)
                            try {
                              const { rg, rg_min, rg_max } =
                                await calculateAutoRg(formData).unwrap()
                              // One update, so validation sees all three:
                              // Formik validates each setFieldValue against
                              // the last rendered values
                              void setValues((prev) => ({
                                ...prev,
                                rg: rg ?? prev.rg,
                                rg_min: rg_min ?? prev.rg_min,
                                rg_max: rg_max ?? prev.rg_max
                              }))
                            } catch (error) {
                              setAutoRgError(autoRgAlert(error))
                              void setFieldValue('rg', '')
                              void setFieldValue('rg_min', '')
                              void setFieldValue('rg_max', '')
                            }
                          } else {
                            setAutoRgError({
                              severity: 'error',
                              message:
                                'Invalid *.dat file format. Please check the file format and try again.'
                            })
                            void setFieldValue('rg_min', '')
                            void setFieldValue('rg_max', '')
                          }
                        }}
                      />
                    </Grid>
                    <Grid
                      sx={{ display: 'flex', width: '100%', maxWidth: '520px' }}
                    >
                      <Alert severity="info">
                        <Typography>
                          <b>Rg Min</b> and <b>Rg Max</b> will be calculated
                          automatically from the selected SANS data file. Feel
                          free to change the suggested values.
                        </Typography>
                      </Alert>
                    </Grid>
                    {isLoading && (
                      <Box sx={{ my: 1, width: '100%', maxWidth: '520px' }}>
                        <LinearProgress />
                      </Box>
                    )}
                    {autoRgError && (
                      <Box sx={{ my: 1, width: '100%', maxWidth: '520px' }}>
                        <Alert severity={autoRgError.severity}>
                          {autoRgError.message}
                        </Alert>
                      </Box>
                    )}
                    {/* AutoRg could not estimate Rg, so the user types it */}
                    {(autoRgError !== null ||
                      Boolean(errors.rg && touched.rg)) && (
                      <Grid
                        sx={{
                          my: 2,
                          display: 'flex',
                          width: '100%',
                          maxWidth: '520px'
                        }}
                      >
                        <Field
                          label="Rg"
                          fullWidth
                          id="rg"
                          name="rg"
                          type="number"
                          disabled={isSubmitting || isLoading}
                          as={TextField}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          error={errors.rg && touched.rg}
                          helperText={
                            errors.rg && touched.rg
                              ? errors.rg
                              : 'Your Rg estimate in Å (between 10 and 100)'
                          }
                        />
                      </Grid>
                    )}
                    {/* Rg Min */}
                    <Grid
                      sx={{
                        my: 2,
                        display: 'flex',
                        width: '100%',
                        maxWidth: '520px'
                      }}
                    >
                      <Field
                        label="Rg Min"
                        fullWidth
                        id="rg_min"
                        name="rg_min"
                        type="number"
                        disabled={isSubmitting || isLoading}
                        as={TextField}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        error={errors.rg_min && touched.rg_min}
                        helperText={
                          errors.rg_min && touched.rg_min
                            ? errors.rg_min
                            : 'Min value of Rg ...(between 10 and 100)'
                        }
                        slotProps={{ htmlInput: { min: 10, max: 100 } }}
                      />
                    </Grid>

                    {/* rRg Max */}
                    <Grid
                      sx={{
                        my: 2,
                        display: 'flex',
                        width: '100%',
                        maxWidth: '520px'
                      }}
                    >
                      <Field
                        label="Rg Max"
                        fullWidth
                        id="rg_max"
                        name="rg_max"
                        type="number"
                        disabled={isSubmitting || isLoading}
                        as={TextField}
                        error={errors.rg_max && touched.rg_max}
                        helperText={
                          errors.rg_max && touched.rg_max
                            ? errors.rg_max
                            : 'Max value of Rg ...(between 10 and 100)'
                        }
                        onChange={handleChange}
                        onBlur={handleBlur}
                        slotProps={{ htmlInput: { min: 0, max: 100 } }}
                      />
                    </Grid>

                    {/* MD constraints, checked against the structure */}
                    <Box sx={{ width: '100%', maxWidth: '760px' }}>
                      <Typography
                        variant="subtitle1"
                        sx={{ mb: 1 }}
                      >
                        MD constraints
                      </Typography>
                      {original ? (
                        <ResubmitConstraints
                          jobId={original.id}
                          mode="pdb"
                          structure={values.pdb_file}
                          constFileName={original.const_inp_file}
                          mdConstraints={original.md_constraints}
                          engine={values.md_engine}
                          disabled={isSubmitting}
                        />
                      ) : (
                        <ConstraintsFileField
                          name="constraints"
                          jiffyLinks={
                            mode === 'anonymous' ? 'public' : 'dashboard'
                          }
                          mode="pdb"
                          structureFile={values.pdb_file}
                          engine={values.md_engine}
                          disabled={isSubmitting}
                        />
                      )}
                    </Box>

                    {/* D2O Fraction Slider */}
                    <Grid sx={{ my: 2, width: '100%', maxWidth: '520px' }}>
                      <Typography
                        id="d2o-fraction-slider"
                        gutterBottom
                      >
                        Solvent D<sub>2</sub>O Fraction
                      </Typography>
                      <Grid
                        container
                        spacing={2}
                        sx={{ alignItems: 'center' }}
                      >
                        <Grid>
                          <Chip
                            label={`${values.d2o_fraction}%`}
                            variant="outlined"
                            color="success"
                            sx={{
                              width: 60, // Set a fixed width
                              justifyContent: 'center' // Center the label
                            }}
                          />
                        </Grid>
                        <Grid sx={{ flex: 1 }}>
                          <Slider
                            aria-labelledby="d2o-fraction-slider"
                            name="d2o_fraction"
                            value={values.d2o_fraction}
                            onChange={(_event, value) => {
                              void setFieldValue('d2o_fraction', value)
                            }}
                            min={0}
                            max={100}
                            step={1}
                            valueLabelDisplay="off"
                            disabled={isSubmitting}
                            track={false}
                          />
                        </Grid>
                        {errors.d2o_fraction && touched.d2o_fraction ? (
                          <Typography color="error">
                            {errors.d2o_fraction}
                          </Typography>
                        ) : null}
                      </Grid>
                    </Grid>

                    {/* Dynamic Deuteration Fraction Sliders */}
                    {chainIds.length > 0 && (
                      <div style={{ display: 'none' }}>
                        <ChainDeuterationSlider
                          chainIds={chainIds}
                          values={values}
                          errors={errors}
                          touched={touched}
                          isSubmitting={isSubmitting}
                          setFieldValue={setFieldValue}
                        />
                      </div>
                    )}

                    {/* Progress Bar */}
                    {isSubmitting && (
                      <Box sx={{ my: 1, width: '100%', maxWidth: '520px' }}>
                        <LinearProgress />
                      </Box>
                    )}

                    <SubmitErrorAlert
                      error={submitError}
                      sx={{ my: 1, width: '100%', maxWidth: '520px' }}
                    />

                    {/* Submit Button */}
                    <Grid sx={{ mt: 2 }}>
                      <Button
                        type="submit"
                        disabled={
                          !isValid || isSubmitting || !isFormValid(values)
                        }
                        loading={isSubmitting}
                        endIcon={<SendIcon />}
                        loadingPosition="end"
                        variant="contained"
                        sx={{ width: '110px' }}
                      >
                        Submit
                      </Button>
                    </Grid>
                  </Grid>
                  {import.meta.env.MODE === 'development' ? <Debug /> : ''}
                </Form>
              )}
            </Formik>
          )}
        </Paper>
      </Grid>
    </Grid>
  )

  return content
}

export default NewSANSJob
