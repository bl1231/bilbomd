import { Job as BullMQJob } from 'bullmq'
import { Job as MongoDBJob, User, IOpenMMLigand } from '@bilbomd/mongodb-schema'
import { Request, Response } from 'express'

export type BilboMDSteps = {
  pae?: string
  autorg?: string
  minimize: string
  heat: string
  md: string
  foxs: string
  multifoxs: string
  results: string
  email: string
  numEnsembles: number
}

export type BilboMDAlphaFoldResults = {
  numEnsembles: number
}

export type BilboMDScoperSteps = {
  reduce: string
  rnaview: string
  kgs: string
  kgsConformations: number
  kgsFiles: number
  foxs: string
  foxsProgress: number
  foxsTopFile: string
  foxsTopScore: number
  createdFeatures: boolean
  IonNet: string
  predictionThreshold: number
  multifoxs: string
  multifoxsEnsembleSize: number
  multifoxsScore: number
  scoperPdb: string
  scoper: string
  results: string
  email: string
}

export type BullMQData = {
  type: string
  title: string
  uuid: string
  jobid: string
}

export type BilboMDBullMQ = {
  position: number | string
  queuePosition: string
  bilbomdStep: BilboMDSteps | BilboMDScoperSteps
  bilbomdLastStep: string
  bullmq: BullMQJob
}

export type BilboMDJob = {
  id: string
  username?: string
  mongo: MongoDBJob
  bullmq?: BilboMDBullMQ
  scoper?: BilboMDScoperSteps
  classic?: BilboMDSteps
  auto?: BilboMDSteps
  alphafold?: BilboMDAlphaFoldResults
}

export type AutoRgResults = {
  rg: number
  rg_min: number
  rg_max: number
  qmin: number
  qmax: number
  // Optional fields emitted by newer autorg.py versions (absent in cached
  // results produced before they were added)
  rg_exact?: number
  i0?: number
  r2?: number
  qrg_min?: number
  qrg_max?: number
}

export type DispatchUser = {
  _id: string
  username: string
  email: string
}

export type BilboMDDispatchContext = {
  ligands?: IOpenMMLigand[]
  req: Request
  res: Response
  bilbomd_mode: string
  UUID: string
  user?: User
  accessMode: 'user' | 'anonymous'
  publicId?: string
  client_ip_hash?: string
}
