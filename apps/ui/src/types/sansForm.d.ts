import type { LigandInput } from 'features/ligands/ligandInput'
export interface NewSANSJobFormValues {
  ligandInput?: LigandInput
  title: string
  pdb_file: File | string
  dat_file: File | string
  rg: number
  rg_min: number
  rg_max: number
  constraints: import('@bilbomd/bilbomd-types').ConstraintsInput | null
  d2o_fraction: number
  md_engine: 'charmm' | 'openmm'
  [key: `deuteration_fraction_${string}`]: number
}
