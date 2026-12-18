export interface FileCheckResult {
  ligand_files?: Record<string, boolean>
  psf_file?: boolean
  crd_file?: boolean
  pdb_file?: boolean
  inp_file?: boolean
  dat_file?: boolean
  pae_file?: boolean
  fasta_file?: boolean
}
