import { Request, Response } from 'express'
import { logger } from '../middleware/loggers.js'
import axios from 'axios'
import { bioemuMaxTokens } from '../validation/bioemuSchema.js'
import { bioemuEnabled } from './jobs/utils/bioemuAvailability.js'
import { rcsbLigandLookupsEnabled } from '../services/ligands/resolveLigands.js'

export const getConfigsStuff = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const workerPromise = axios.get(
      `${process.env.WORKER_SERVICE_URL || 'http://worker'}:${
        process.env.WORKER_SERVICE_PORT || 3000
      }/config`,
      { timeout: 3000 }
    )

    const uiPromise = axios.get(
      `${process.env.UI_SERVICE_URL || 'http://ui'}:${
        process.env.UI_SERVICE_PORT || 80
      }/version-info`,
      { timeout: 3000 }
    )

    const [workerResult, uiResult] = await Promise.allSettled([
      workerPromise,
      uiPromise
    ])

    const workerInfo =
      workerResult.status === 'fulfilled'
        ? workerResult.value.data
        : { version: 'unavailable', gitHash: 'unavailable' }

    const uiInfo =
      uiResult.status === 'fulfilled'
        ? uiResult.value.data
        : { version: 'unavailable', gitHash: 'unavailable' }

    if (workerResult.status === 'rejected') {
      logger.warn(
        `Worker service unavailable: ${workerResult.reason?.message || workerResult.reason}. ` +
          `Status: ${workerResult.reason?.response?.status || 'unknown'}. ` +
          `Stack: ${workerResult.reason?.stack || 'not available'}.`
      )
    }
    if (uiResult.status === 'rejected') {
      logger.warn(
        `UI service unavailable: ${uiResult.reason?.message || uiResult.reason}. ` +
          `Status: ${uiResult.reason?.response?.status || 'unknown'}. ` +
          `Stack: ${uiResult.reason?.stack || 'not available'}.`
      )
    }

    // Log environment variables for debugging.
    const envVars = [
      'USE_NERSC',
      'NERSC_PROJECT',
      'SENDMAIL_USER',
      'BILBOMD_BACKEND_GIT_HASH',
      'BILBOMD_BACKEND_VERSION',
      'BILBOMD_ENV',
      'WORKER_SERVICE_URL',
      'WORKER_SERVICE_PORT',
      'ENABLE_BILBOMD_SANS',
      'ENABLE_BILBOMD_MULTI',
      'ENABLE_BILBOMD_ALPHAFOLD',
      'ENABLE_BILBOMD_OPENFOLD',
      'ENABLE_BILBOMD_BIOEMU',
      'ENABLE_BILBOMD_SCOPER',
      'ENABLE_HOME_PAGE_ALERT',
      'ENABLE_CHARMM_ENGINE',
      'ORCID_AUTH_ENABLED'
    ]

    envVars.forEach((envVar) => {
      logger.debug(`${envVar}: ${process.env[envVar]}`)
    })

    // Construct the response object
    const configs = {
      mode: process.env.BILBOMD_ENV || '',
      deploySite: process.env.BILBOMD_DEPLOY_SITE || '',
      useNersc: process.env.USE_NERSC || 'false',
      nerscProject: process.env.NERSC_PROJECT || 'm1234',
      sendMailUser: process.env.SENDMAIL_USER || 'bilbomd@lbl.gov',
      enableBilboMdSANS: process.env.ENABLE_BILBOMD_SANS || 'false',
      enableBilboMdMulti: process.env.ENABLE_BILBOMD_MULTI || 'false',
      enableBilboMdAlphaFold: process.env.ENABLE_BILBOMD_ALPHAFOLD || 'false',
      enableBilboMdOpenfold: process.env.ENABLE_BILBOMD_OPENFOLD || 'false',
      // Off where the worker cannot run it, so the UI hides the form there
      enableBilboMdBioEmu: bioemuEnabled() ? 'true' : 'false',
      // Same limit the backend enforces at submission
      bioemuMaxTokens: String(bioemuMaxTokens()),
      enableBilboMdScoper: process.env.ENABLE_BILBOMD_SCOPER || 'false',
      enableHomePageAlert: process.env.ENABLE_HOME_PAGE_ALERT || 'false',
      enableCharmmEngine: process.env.ENABLE_CHARMM_ENGINE || 'true',
      enableOpenmmLigands: process.env.ENABLE_OPENMM_LIGANDS || 'false',
      allowRcsbLigandLookups: String(rcsbLigandLookupsEnabled()),
      orcidAuthEnabled: process.env.ORCID_AUTH_ENABLED || 'false',
      backendVersion: process.env.BILBOMD_BACKEND_VERSION || '0.0.0',
      backendGitHash: process.env.BILBOMD_BACKEND_GIT_HASH || 'abc123',
      workerVersion: workerInfo.version || '0.0.0',
      workerGitHash: workerInfo.gitHash || 'abc123',
      uiVersion: uiInfo.version || '0.0.0',
      uiGitHash: uiInfo.gitHash || 'abc123'
    }

    res.json(configs)
  } catch (error) {
    logger.error(`Error fetching worker info or processing request: ${error}`)
    res.status(500).json({
      message: 'Failed to retrieve configuration information',
      error: error
    })
  }
}
