import path from 'path'
import { MAX_LIGANDS, MAX_SDF_BYTES } from '@bilbomd/bilbomd-types'
import multer from 'multer'

// Hard ceiling enforced while the request is streaming, before anything is
// validated. Per-field limits (e.g. 2 MB for *.dat) are still applied later by
// the yup schemas; this cap only has to cover the largest one we accept, which
// is the 120 MB AlphaFold PAE *.json (see validation/autoJobSchema.ts).
export const MAX_UPLOAD_FILE_SIZE = 120_000_000

const UPLOAD_LIMITS = {
  files: 10,
  fields: 50,
  fieldSize: 1_000_000,
  parts: 60
}

type FilenameFn = (file: Express.Multer.File) => string

interface CreateUploadOptions {
  destination: string
  allowSdfs?: boolean
  filename?: FilenameFn
  maxFileSize?: number
}

// busboy already strips client-supplied directories from upload names;
// basename again so the saved file can never land outside `destination`.
const defaultFilename: FilenameFn = (file) =>
  path.basename(file.originalname.replace(/\\/g, '/')).toLowerCase()

// SDFs have a much smaller limit than PAE files. Buffer only the bounded
// SDF payload. No client-supplied SDF name is used as a filesystem path.
const withSdfUploads = (disk: multer.StorageEngine): multer.StorageEngine => ({
  _handleFile(req, file, done) {
    if (file.fieldname !== 'sdf_files') return disk._handleFile(req, file, done)
    let size = 0
    const chunks: Buffer[] = []
    file.stream.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size <= MAX_SDF_BYTES) chunks.push(chunk)
    })
    file.stream.once('end', () => {
      if (size > MAX_SDF_BYTES)
        return done(new multer.MulterError('LIMIT_FILE_SIZE', file.fieldname))
      done(null, { size, buffer: Buffer.concat(chunks) })
    })
  },
  _removeFile(req, file, done) {
    if (file.fieldname !== 'sdf_files') return disk._removeFile(req, file, done)
    done(null)
  }
})

export const createUpload = ({
  destination,
  allowSdfs = false,
  filename = defaultFilename,
  maxFileSize = MAX_UPLOAD_FILE_SIZE
}: CreateUploadOptions) => {
  const disk = multer.diskStorage({
    destination: (req, file, cb) => cb(null, destination),
    filename: (req, file, cb) => cb(null, filename(file))
  })
  return multer({
    storage: allowSdfs ? withSdfUploads(disk) : disk,
    // Auto takes a structure, data file and PAE in addition to its SDFs.
    limits: {
      ...UPLOAD_LIMITS,
      files: allowSdfs ? MAX_LIGANDS + 3 : UPLOAD_LIMITS.files,
      fileSize: maxFileSize
    }
  })
}

interface UploadErrorResponse {
  status: number
  message: string
}

// Upload fields that once carried a CHARMM constraint file. Uploaded const.inp
// text is no longer accepted: constraints are sent as JSON and BilboMD writes
// the constraint file itself.
const REMOVED_CONSTRAINT_FIELDS = [
  'inp_file',
  'const_inp_file',
  'omm_const_file'
]

export const CONSTRAINT_FILE_REMOVED_MESSAGE =
  'Constraint files (inp_file) are no longer accepted. Send the constraints ' +
  'as JSON in the "constraints" field instead; see /api-docs for the format. ' +
  'An existing const.inp or OpenMM constraints YAML can be converted with ' +
  'the constraints editor in the BilboMD job form.'

export const getUploadErrorResponse = (err: unknown): UploadErrorResponse => {
  if (err instanceof multer.MulterError) {
    if (
      err.code === 'LIMIT_UNEXPECTED_FILE' &&
      REMOVED_CONSTRAINT_FIELDS.includes(err.field ?? '')
    ) {
      return { status: 400, message: CONSTRAINT_FILE_REMOVED_MESSAGE }
    }
    if (err.code === 'LIMIT_FILE_SIZE') {
      const which = err.field ? `File ${err.field}` : 'File'
      return {
        status: 413,
        message: `${which} exceeds the maximum upload size`
      }
    }
    return { status: 400, message: `File upload error: ${err.message}` }
  }
  return { status: 500, message: 'Failed to upload one or more files' }
}
