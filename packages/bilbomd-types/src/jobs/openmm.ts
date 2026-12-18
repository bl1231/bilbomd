export interface OpenMMMinimizeParamsDTO {
  max_iterations: number
}

export interface OpenMMHeatingParamsDTO {
  start_temp: number
  final_temp: number
  nsteps: number
  timestep: number
}

export interface OpenMMMDParamsDTO {
  temperature: number
  friction: number
  nsteps: number
  timestep: number
  rgyr: number[]
  k_rg: number
  rg_report_interval: number
  pdb_report_interval: number
}

export interface OpenMMLigandDTO {
  resname: string
  sdf_file: string
  source: 'user' | 'rcsb'
}

export interface OpenMMParametersDTO {
  ligands?: OpenMMLigandDTO[]
  minimize?: OpenMMMinimizeParamsDTO
  heating?: OpenMMHeatingParamsDTO
  md?: OpenMMMDParamsDTO
}
