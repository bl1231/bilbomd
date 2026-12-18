import express from 'express'
import { createApiJob } from '../controllers/external/createApiJob.js'
import { getApiJobStatus } from '../controllers/external/jobStatus.js'
import { getExternalJobResults } from '../controllers/external/getResults.js'
import { verifyAPIToken } from '../middleware/verifyAPIToken.js'
import { verifyJobOwnership } from '../middleware/verifyJobOwnership.js'
import { logApiRequest } from '../middleware/logApiRequests.js'
import {
  externalReadLimiter,
  externalSubmitLimiter
} from '../middleware/externalApiLimiter.js'

const router = express.Router()

router.use(verifyAPIToken)
router.use(logApiRequest)

// Health check or root endpoint for /external
router.get('/', externalReadLimiter, (req, res) => {
  res.json({ message: 'External API route is working.' })
})

/**
 * @swagger
 * components:
 *   schemas:
 *     LigandSdfs:
 *       type: array
 *       maxItems: 10
 *       items: { type: string, format: binary }
 *       description: Repeat sdf_files once per ligand residue name. Use a filename like LIG.sdf (1–3 alphanumeric characters, case insensitive). Maximum 1 MB per file, one connected organic molecule. The file must match every copy in the structure. Uploads override saved SDFs and known cofactor lookups. If RCSB is unavailable or disabled, supply the SDF locally.
 * /external/jobs:
 *   post:
 *     summary: Submit a new job
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             oneOf:
 *               - title: PDB Job
 *                 required: [title, bilbomd_mode, pdb_file, dat_file, constraints]
 *                 properties:
 *                   bilbomd_mode:
 *                     type: string
 *                     enum: [pdb]
 *                     description: Must be set to "pdb" for this job type.
 *                   title:
 *                     type: string
 *                     description: User-defined title for the job.
 *                   sdf_files:
 *                     $ref: '#/components/schemas/LigandSdfs'
 *                   md_engine:
 *                     type: string
 *                     enum: [OpenMM, CHARMM]
 *                     default: OpenMM
 *                     description: SDF ligands require OpenMM with an Amber-compatible force field.
 *                   pdb_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the PDB or mmCIF file with the atomic coordinates. Constraints name its chains by chain_id.
 *                   constraints:
 *                     type: string
 *                     description: |
 *                       MD constraints as JSON text (not a file): one fixed body, held in
 *                       place, and up to 20 rigid bodies, each moved as one piece. Each body
 *                       is a list of segments named by PDB chain_id, with an optional
 *                       inclusive residue range; leave out "residues" for the whole chain.
 *                       BilboMD checks them against the structure and writes the CHARMM or
 *                       OpenMM constraint file itself; constraint files (inp_file) are not
 *                       accepted. With curl: -F "constraints=<constraints.json"
 *                     example: '{"fixed_bodies":[{"segments":[{"chain_id":"A","residues":{"start":1,"stop":297}},{"chain_id":"B","residues":{"start":16,"stop":42}}]}],"rigid_bodies":[{"segments":[{"chain_id":"B","residues":{"start":67,"stop":196}}]}]}'
 *                   dat_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the experimental SAXS .dat file for fitting analysis.
 *                   q_units:
 *                     type: string
 *                     enum: [auto, A, nm]
 *                     default: auto
 *                     description: Units of q in dat_file. "A" is inverse angstroms and "nm" is inverse nanometers (converted to inverse angstroms). "auto" detects the units and rejects the file if they cannot be determined.
 *               - title: CRD/PSF Job
 *                 required: [title, bilbomd_mode, crd_file, psf_file, dat_file, constraints]
 *                 properties:
 *                   bilbomd_mode:
 *                     type: string
 *                     enum: [crd_psf]
 *                     description: Must be set to "crd_psf" for this job type.
 *                   title:
 *                     type: string
 *                     description: User-defined title for the job.
 *                   crd_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the CHARMM CRD file containing structure coordinates.
 *                   psf_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the PSF file containing topology information.
 *                   constraints:
 *                     type: string
 *                     description: |
 *                       MD constraints as JSON text (not a file), as for PDB jobs, but each
 *                       segment is named by its CHARMM segid from the PSF (e.g. PROA, HETA)
 *                       instead of chain_id. With curl: -F "constraints=<constraints.json"
 *                     example: '{"fixed_bodies":[{"segments":[{"segid":"PROA","residues":{"start":40,"stop":137}},{"segid":"DNAA"},{"segid":"DNAB"}]}]}'
 *                   dat_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the experimental SAXS .dat file for fitting.
 *                   q_units:
 *                     type: string
 *                     enum: [auto, A, nm]
 *                     default: auto
 *                     description: Units of q in dat_file. "A" is inverse angstroms and "nm" is inverse nanometers (converted to inverse angstroms). "auto" detects the units and rejects the file if they cannot be determined.
 *               - title: SANS Job
 *                 type: object
 *                 description: Include a deuteration_fraction_<chainId> field for each chain, for example deuteration_fraction_A.
 *                 required: [bilbomd_mode, title, pdb_file, dat_file, constraints, rg_min, rg_max, d2o_fraction]
 *                 properties:
 *                   bilbomd_mode: { type: string, enum: [sans] }
 *                   title: { type: string }
 *                   pdb_file: { type: string, format: binary, description: PDB or mmCIF coordinates. }
 *                   dat_file: { type: string, format: binary, description: SANS data. }
 *                   constraints: { type: string, description: JSON constraints as for a Classic PDB job. }
 *                   rg: { type: number }
 *                   rg_min: { type: integer }
 *                   rg_max: { type: integer }
 *                   d2o_fraction: { type: number, minimum: 0, maximum: 100 }
 *                   sdf_files:
 *                     $ref: '#/components/schemas/LigandSdfs'
 *                   md_engine:
 *                     type: string
 *                     enum: [OpenMM, CHARMM]
 *                     default: OpenMM
 *                     description: SDF ligands require OpenMM with an Amber-compatible force field.
 *                 patternProperties:
 *                   '^deuteration_fraction_[A-Za-z0-9]{1,4}$': { type: number, minimum: 0, maximum: 100 }
 *               - title: Auto Job
 *                 required: [title, bilbomd_mode, pdb_file, pae_file, dat_file]
 *                 properties:
 *                   bilbomd_mode:
 *                     type: string
 *                     enum: [auto]
 *                     description: Must be set to "auto" for this job type.
 *                   title:
 *                     type: string
 *                     description: User-defined title for the job.
 *                   sdf_files:
 *                     $ref: '#/components/schemas/LigandSdfs'
 *                   md_engine:
 *                     type: string
 *                     enum: [OpenMM, CHARMM]
 *                     default: OpenMM
 *                     description: SDF ligands require OpenMM with an Amber-compatible force field.
 *                   pdb_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the PDB or mmCIF file containing the full predicted structure.
 *                   pae_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the PAE (Predicted Aligned Error) matrix file from AlphaFold.
 *                   dat_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the experimental SAXS .dat file for fitting.
 *                   q_units:
 *                     type: string
 *                     enum: [auto, A, nm]
 *                     default: auto
 *                     description: Units of q in dat_file. "A" is inverse angstroms and "nm" is inverse nanometers (converted to inverse angstroms). "auto" detects the units and rejects the file if they cannot be determined.
 *               - title: AlphaFold Job
 *                 required: [title, bilbomd_mode, dat_file, entities_json]
 *                 properties:
 *                   bilbomd_mode:
 *                     type: string
 *                     enum: [alphafold]
 *                     description: Must be set to "alphafold" for this job type.
 *                   title:
 *                     type: string
 *                     description: User-defined title for the job.
 *                   dat_file:
 *                     type: string
 *                     format: binary
 *                     description: Upload the experimental SAXS .dat file for fitting.
 *                   q_units:
 *                     type: string
 *                     enum: [auto, A, nm]
 *                     default: auto
 *                     description: Units of q in dat_file. "A" is inverse angstroms and "nm" is inverse nanometers (converted to inverse angstroms). "auto" detects the units and rejects the file if they cannot be determined.
 *                   entities_json:
 *                     $ref: '#/components/schemas/EntitiesJson'
 *                     description: JSON file containing entity information for the job.
 *     responses:
 *       200:
 *         description: Job submitted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "New auto job successfully created"
 *                 jobid:
 *                   type: string
 *                   example: "680aa4ffce4a325a086cbced"
 *                 uuid:
 *                   type: string
 *                   example: "f4ba7568-369a-465a-b0d1-a78969bb816b"
 *                 saxs_warnings:
 *                   type: array
 *                   description: Changes made to the SAXS data (unit conversion, trimming to 0.005-0.45 inverse angstroms) and data-quality notes. Empty when the file was used as uploaded.
 *                   items:
 *                     type: string
 *                   example: ["41 data points above q = 0.45 Å⁻¹ are removed."]
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/UnauthorizedError'
 *       410:
 *         description: An input file from the original job is no longer available. Upload the missing file again.
 *       413:
 *         description: An uploaded file exceeded its size limit.
 *       403:
 *         $ref: '#/components/responses/ForbiddenAlphaFold'
 *       429:
 *         description: At most 20 job submissions per API token per 15 minutes
 *         content:
 *           application/json:
 *             example:
 *               message: "Too many job submissions for this API token (at most 20 per 15 minutes), please try again later."
 */
router.post('/', externalSubmitLimiter, createApiJob)

/**
 * @swagger
 * /external/jobs/{id}/status:
 *   get:
 *     summary: Get job status
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The MongoDB job ID
 *     responses:
 *       200:
 *         description: Job status returned
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/JobStatusResponse'
 *       400:
 *         description: Invalid job ID
 *         content:
 *           application/json:
 *             example:
 *               message: "Invalid job ID format"
 *       404:
 *         description: Job not found
 *         content:
 *           application/json:
 *             example:
 *               message: "No job found with ID: 680aa4ffce4a325a086cbced"
 *       401:
 *         $ref: '#/components/responses/UnauthorizedError'
 *       429:
 *         description: At most 300 status and results requests per API token per 15 minutes. Poll job status every 30-60 seconds.
 *       500:
 *         description: Server error retrieving job status
 *         content:
 *           application/json:
 *             example:
 *               message: "Failed to retrieve job status"
 */
router.get('/:id/status', externalReadLimiter, getApiJobStatus)

/**
 * @swagger
 * /external/jobs/{id}/results:
 *   get:
 *     summary: Download job results as a tarball archive
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ID of the job (either Job or MultiJob)
 *     responses:
 *       200:
 *         description: A tarball archive containing the job results
 *         content:
 *           application/gzip:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             examples:
 *               MissingID:
 *                 summary: Missing job ID
 *                 value:
 *                   message: Job ID required.
 *               NotCompleted:
 *                 summary: Job not yet completed
 *                 value:
 *                   message: "Job is not complete (status: Running). You may only download results for a job that has completed successfully."
 *               NullDoc:
 *                 summary: Job document is null or undefined
 *                 value:
 *                   message: Job document is null or undefined.
 *       404:
 *         description: Job or result file not found
 *         content:
 *           application/json:
 *             examples:
 *               NoJob:
 *                 summary: Job not found
 *                 value:
 *                   message: "No job matches ID 680aa4ffce4a325a086cbced."
 *               NoResultsFile:
 *                 summary: Results file missing
 *                 value:
 *                   message: Results file not found.
 *       401:
 *         $ref: '#/components/responses/UnauthorizedError'
 *       429:
 *         description: At most 300 status and results requests per API token per 15 minutes. Poll job status every 30-60 seconds.
 *       500:
 *         description: Server error
 *         content:
 *           application/json:
 *             examples:
 *               DownloadError:
 *                 summary: Error during file download
 *                 value:
 *                   message: "Could not download the file: ENOENT: no such file or directory"
 *               Unexpected:
 *                 summary: Unexpected server error
 *                 value:
 *                   message: An error occurred while processing your request.
 */
router.get(
  '/:id/results',
  externalReadLimiter,
  verifyJobOwnership,
  getExternalJobResults
)

export default router
