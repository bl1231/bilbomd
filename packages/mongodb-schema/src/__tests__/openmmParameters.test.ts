import { describe, expect, it } from 'vitest'
import { Job } from '../models/Job.js'

describe('OpenMM ligand resolution', () => {
  it('keeps older jobs on legacy resolution when hydrated', () => {
    const job = Job.hydrate({ openmm_parameters: { md: { nsteps: 1000 } } })
    expect(job.toObject().openmm_parameters).not.toHaveProperty('ligands')
  })

  it('persists ligand files and provenance without adding subdocument IDs', () => {
    const entries = [
      { resname: 'GDP', sdf_file: 'GDP.sdf', source: 'rcsb' },
      { resname: 'LIG', sdf_file: 'custom.sdf', source: 'user' }
    ]
    for (const ligands of [[], entries]) {
      const job = new Job({ openmm_parameters: { ligands } })
      expect(job.toObject().openmm_parameters?.ligands).toEqual(ligands)
    }
  })
})
