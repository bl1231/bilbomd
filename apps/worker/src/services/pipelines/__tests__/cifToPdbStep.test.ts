import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Job as BullMQJob } from 'bullmq'
import type { IBilboMDSANSJob } from '@bilbomd/mongodb-schema'

const { runCifToPdb, updateStepStatus } = vi.hoisted(() => ({
  runCifToPdb: vi.fn(),
  updateStepStatus: vi.fn()
}))

vi.mock('../../functions/pdb-to-crd.js', () => ({
  runCifToPdb,
  runPdb2Crd: vi.fn(),
  runPrepPdb: vi.fn()
}))
vi.mock('../../functions/mongo-utils.js', () => ({ updateStepStatus }))
vi.mock('../../functions/charmm-md.js', () => ({
  runMinimize: vi.fn(),
  runHeat: vi.fn(),
  runMolecularDynamics: vi.fn()
}))
vi.mock('../../functions/multifoxs.js', () => ({}))
vi.mock('../../functions/pae-constraints.js', () => ({}))
vi.mock('../../functions/openmm-functions.js', () => ({
  runOmmMinimize: vi.fn(),
  runOmmHeat: vi.fn(),
  runOmmMD: vi.fn()
}))
vi.mock('../../functions/bilbomd-functions.js', () => ({}))
vi.mock('../../functions/foxs-functions.js', () => ({}))
vi.mock('../../functions/foxs-analysis.js', () => ({}))
vi.mock('../../functions/prepare-results.js', () => ({}))
vi.mock('../../functions/movie-enqueuer.js', () => ({}))
vi.mock('../../../config/config.js', () => ({ config: {} }))

import { cifToPdbStep } from '../steps.js'

const makeCtx = (pdb_file: string) => {
  const job = { uuid: 'u1', pdb_file } as unknown as IBilboMDSANSJob
  return {
    MQjob: {} as BullMQJob,
    job,
    engine: 'OpenMM' as const
  }
}

beforeEach(() => {
  runCifToPdb.mockReset()
  updateStepStatus.mockReset()
})

describe('cifToPdbStep', () => {
  const step = cifToPdbStep<IBilboMDSANSJob>()

  it('reports errors under the cif2pdb step', () => {
    expect(step.stepKey).toBe('cif2pdb')
  })

  it('runs only for mmCIF uploads', () => {
    expect(step.when?.(makeCtx('model.CIF'))).toBe(true)
    expect(step.when?.(makeCtx('model.pdb'))).toBe(false)
  })

  it('marks the step Running then Success and points the job at the PDB', async () => {
    runCifToPdb.mockResolvedValue('model.pdb')
    const ctx = makeCtx('model.cif')
    ctx.job.openmm_parameters = {
      ligands: [{ resname: 'GDP', sdf_file: 'GDP.sdf', source: 'rcsb' }]
    }

    await step.run(ctx)

    expect(runCifToPdb).toHaveBeenCalledWith({
      uuid: 'u1',
      pdb_file: 'model.cif',
      ligand_resnames: ['GDP']
    })
    expect(ctx.job.pdb_file).toBe('model.pdb')
    expect(updateStepStatus.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [
        'cif2pdb',
        { status: 'Running', message: 'Converting model.cif to PDB format.' }
      ],
      [
        'cif2pdb',
        { status: 'Success', message: 'Converted model.cif to model.pdb.' }
      ]
    ])
  })

  it('leaves the job on the CIF and rethrows when conversion fails', async () => {
    runCifToPdb.mockRejectedValue(new Error('cif_to_pdb.py exited with code 1'))
    const ctx = makeCtx('model.cif')

    await expect(step.run(ctx)).rejects.toThrow('exited with code 1')

    expect(ctx.job.pdb_file).toBe('model.cif')
    expect(updateStepStatus).toHaveBeenCalledOnce()
  })
})
