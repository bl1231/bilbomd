import type { LigandInput } from 'features/ligands/ligandInput'
import type { ConstraintsInput, QUnits } from '@bilbomd/bilbomd-types'

export type BilboMDClassicJobFormValues = {
  ligandInput?: LigandInput
  bilbomd_mode: 'pdb' | 'crd_psf'
  title: string
  psf_file: File | string
  crd_file: File | string
  pdb_file: File | string
  constraints: ConstraintsInput | null
  dat_file: File | string
  q_units: QUnits
  num_conf: string
  rg: string
  rg_min: string
  rg_max: string
  md_engine: 'charmm' | 'openmm'
}
