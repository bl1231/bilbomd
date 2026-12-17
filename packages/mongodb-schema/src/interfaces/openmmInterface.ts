interface IOpenMMLigand {
  resname: string
  sdf_file: string
  /** Provenance only. Both sources require a local file and disable worker lookups. */
  source: 'user' | 'rcsb'
}

interface IOpenMMParameters {
  /** Omitted for legacy jobs. Even an empty list disables worker lookups. */
  ligands?: IOpenMMLigand[]
  minimize?: {
    max_iterations?: number
  }
  heating?: {
    start_temp?: number
    final_temp?: number
    nsteps?: number
    timestep?: number
  }
  md?: {
    temperature?: number
    friction?: number
    nsteps?: number
    timestep?: number
    rgyr?: number[]
    k_rg?: number
    rg_report_interval?: number
    pdb_report_interval?: number
  }
}

export { IOpenMMLigand, IOpenMMParameters }
