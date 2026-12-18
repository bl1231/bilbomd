import { beforeEach, afterEach, describe, test, expect, vi } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import path from 'node:path'
import fs from 'fs-extra'
import { Job } from '@bilbomd/mongodb-schema'
import { MAX_SDF_BYTES } from '@bilbomd/bilbomd-types'
import app from '../appMock.js'
import { seedApiTokenUser } from '../helpers/seedApiTokenUser.js'
import publicRoutes from '../../src/routes/public.js'

vi.mock('../../src/controllers/jobs/utils/autoRg.js', () => ({
  spawnAutoRgCalculator: vi.fn(async () => ({ rg: 30, rg_min: 25, rg_max: 35 }))
}))

app.use('/api/v1/public', publicRoutes)
const pdb = `ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00           C
ATOM      2  CA  GLY A   2       3.800   0.000   0.000  1.00  0.00           C
HETATM    3  O1  LIG B   8       1.430   3.000   0.000  1.00  0.00           O
HETATM    4  C1  LIG B   8       0.000   3.000   0.000  1.00  0.00           C
END
`
const cif = `data_model
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.auth_asym_id
_atom_site.auth_seq_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
ATOM 1 C CA ALA A 1 0 0 0
ATOM 2 C CA GLY A 2 3.8 0 0
HETATM 3 O O1 LIG B 8 1.43 3 0
HETATM 4 C C1 LIG B 8 0 3 0
#
`
const sdf = `Custom ligand
  BilboMD

  2  1  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 C   0  0  0  0  0
    1.4300    0.0000    0.0000 O   0  0  0  0  0
  1  2  1  0
M  END
$$$$
`
const constraints = JSON.stringify({
  fixed_bodies: [{ segments: [{ chain_id: 'A' }] }]
})
const meta = [{ resname: 'LIG', sdf_file: 'LIG.sdf', source: 'user' }]
const dat = path.resolve(
  __dirname,
  '../../../../test_scripts/data/sasdml3/sasdml3.dat'
)
const base = process.env.DATA_VOL!
let token: string
beforeEach(async () => {
  const user = await seedApiTokenUser({
    email: 'testuser@example.com',
    username: 'testuser'
  })
  token = user.token
  vi.stubEnv('ALLOW_RCSB_LIGAND_LOOKUPS', 'false')
})
afterEach(() => vi.unstubAllEnvs())

const submission = (mode: string, route = '/api/v1/external/jobs') => {
  const req = request(app)
    .post(route)
    .set('Authorization', 'Bearer ' + token)
    .field('title', 'Ligand job')
    .field('bilbomd_mode', mode)
    .field('rg', 30)
    .field('rg_min', 25)
    .field('rg_max', 35)
    .field('num_conf', 1)
  if (mode !== 'auto') req.field('constraints', constraints)
  if (mode === 'sans')
    req.field('d2o_fraction', 50).field('deuteration_fraction_A', 0)
  return req
}

const fresh = (mode = 'pdb', route?: string) => {
  const req = submission(mode, route).attach('dat_file', dat)
  if (mode === 'auto') {
    req.attach(
      'pae_file',
      Buffer.from('{"pae":[[0,1,2],[1,0,1],[2,1,0]]}'),
      'pae.json'
    )
    return req.attach('pdb_file', Buffer.from(cif), 'model.cif')
  }
  return req.attach('pdb_file', Buffer.from(pdb), 'model.pdb')
}

const reuse = (mode: string, id: string) => {
  const req = submission(mode)
    .field('resubmit', 'true')
    .field('original_job_id', id)
    .field('reuse_pdb_file', 'true')
    .field('reuse_dat_file', 'true')
  if (mode === 'auto') req.field('reuse_pae_file', 'true')
  return req
}

const checkSaved = async (response: request.Response, content = sdf) => {
  expect(response.status, JSON.stringify(response.body)).toBe(200)
  const job = await Job.findOne({ uuid: response.body.uuid }).lean()
  expect(job?.openmm_parameters?.ligands).toEqual(meta)
  const dir = path.join(base, job!.uuid)
  expect(await fs.readFile(path.join(dir, 'LIG.sdf'), 'utf8')).toBe(content)
  const params = await fs.readJson(path.join(dir, 'params.json'))
  expect(params.openmm_parameters.ligands).toEqual(meta)
}

describe('multipart ligand submission', () => {
  test('a signed-in SANS owner can check which SDFs can be reused', async () => {
    const owner = { username: 'testuser', email: 'testuser@example.com' }
    const accessToken = jwt.sign(
      { UserInfo: { ...owner, roles: ['User'] } },
      process.env.ACCESS_TOKEN_SECRET!,
      { expiresIn: '15m' }
    )
    const res = await fresh('sans', '/api/v1/jobs/bilbomd-sans')
      .set('Authorization', 'Bearer ' + accessToken)
      .attach('sdf_files', Buffer.from(sdf), 'LIG.sdf')
    await checkSaved(res)
    const job = await Job.findOne({ uuid: res.body.uuid }).lean()
    expect(job?.user).toMatchObject(owner)

    const check = () =>
      request(app)
        .get('/api/v1/jobs/' + res.body.jobid + '/check-files')
        .set('Authorization', 'Bearer ' + accessToken)
        .expect(200)
    expect((await check()).body).toMatchObject({
      pdb_file: true,
      dat_file: true,
      ligand_files: { LIG: true }
    })
    await fs.unlink(path.join(base, res.body.uuid, 'LIG.sdf'))
    expect((await check()).body.ligand_files).toEqual({ LIG: false })
  })

  test('stores an explicit empty list for a ligand-free OpenMM structure', async () => {
    const res = await submission('pdb')
      .attach('dat_file', dat)
      .attach(
        'pdb_file',
        Buffer.from(pdb.split('HETATM')[0] + 'END\n'),
        'model.pdb'
      )
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const job = await Job.findOne({ uuid: res.body.uuid }).lean()
    expect(job?.openmm_parameters?.ligands).toEqual([])
    const params = await fs.readJson(
      path.join(base, res.body.uuid, 'params.json')
    )
    expect(params.openmm_parameters.ligands).toEqual([])
  })

  test('rejects an oversized SDF during multipart upload', async () => {
    const res = await fresh().attach(
      'sdf_files',
      Buffer.alloc(MAX_SDF_BYTES + 1),
      'LIG.sdf'
    )
    expect(res.status).toBe(413)
    expect(res.body.message).toContain('sdf_files')
    expect(await Job.countDocuments()).toBe(0)
  })
  test.each(['pdb', 'auto', 'sans'])(
    'persists trusted metadata in MongoDB and params.json for %s',
    async (mode) => {
      const res = await fresh(mode).attach(
        'sdf_files',
        Buffer.from(sdf),
        'lig.SDF'
      )
      await checkSaved(res)
    }
  )

  test.each([
    ['pdb', '/api/v1/public'],
    ['sans', '/api/v1/public/sans']
  ])('supports anonymous %s jobs', async (mode, route) => {
    const res = await fresh(mode, route).attach(
      'sdf_files',
      Buffer.from(sdf),
      'LIG.sdf'
    )
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const job = await Job.findOne({ access_mode: 'anonymous' }).lean()
    expect(job?.openmm_parameters?.ligands).toEqual(meta)
  })

  test('rejects mmCIF covalent links before an Auto submission is saved', async () => {
    const linked =
      cif +
      `loop_
_struct_conn.conn_type_id
_struct_conn.ptnr1_label_comp_id
_struct_conn.ptnr2_label_comp_id
metalc MG LIG
covale ALA LIG
#
`
    const res = await submission('auto')
      .attach('pdb_file', Buffer.from(linked), 'linked.cif')
      .attach('sdf_files', Buffer.from(sdf), 'LIG.sdf')
    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/Covalently bound ligand LIG/)
    expect(await Job.countDocuments()).toBe(0)
  })
  test('does not accept a request-body ligand list in place of files', async () => {
    const res = await fresh().field('ligands', JSON.stringify(meta))
    expect(res.status).toBe(400)
    expect(await Job.countDocuments()).toBe(0)
  })

  test('rejects missing, duplicate and mismatched SDFs before saving', async () => {
    const missing = await fresh()
    expect(missing.status).toBe(400)
    expect(missing.body.errors[0]).toMatchObject({
      path: 'sdf_files',
      resname: 'LIG'
    })
    const duplicate = await fresh()
      .attach('sdf_files', Buffer.from(sdf), 'lig.sdf')
      .attach('sdf_files', Buffer.from(sdf), 'LIG.sdf')
    expect(duplicate.status).toBe(400)
    const mismatch = await fresh().attach(
      'sdf_files',
      Buffer.from(sdf.replace(' O  ', ' N  ')),
      'lig.sdf'
    )
    expect(mismatch.status).toBe(400)
    expect(await Job.countDocuments()).toBe(0)
  })

  test.each(['pdb', 'auto', 'sans'])(
    'reuses the original SDF on %s resubmission',
    async (mode) => {
      const first = await fresh(mode).attach(
        'sdf_files',
        Buffer.from(sdf),
        'LIG.sdf'
      )
      await checkSaved(first)
      const next = await reuse(mode, first.body.jobid)
      await checkSaved(next)
      const job = await Job.findOne({ uuid: next.body.uuid }).lean()
      expect(job?.resubmitted_from?.toString()).toBe(first.body.jobid)
    }
  )

  test('a different account cannot reuse the original ligand', async () => {
    const first = await fresh().attach('sdf_files', Buffer.from(sdf), 'LIG.sdf')
    await checkSaved(first)
    const other = await seedApiTokenUser({
      email: 'second@example.com',
      username: 'second',
      token: 'test-token-for-second-user'
    })
    const res = await reuse('pdb', first.body.jobid).set(
      'Authorization',
      'Bearer ' + other.token
    )
    expect(res.status).toBe(404)
    expect(await Job.countDocuments()).toBe(1)
  })

  test('replacement uploads take precedence even after the original expires', async () => {
    const first = await fresh().attach('sdf_files', Buffer.from(sdf), 'LIG.sdf')
    await checkSaved(first)
    const resubmit = () => reuse('pdb', first.body.jobid)
    const replacement = sdf.replace('Custom ligand', 'Replacement')
    await checkSaved(
      await resubmit().attach('sdf_files', Buffer.from(replacement), 'LIG.sdf'),
      replacement
    )
    await fs.unlink(path.join(base, first.body.uuid, 'LIG.sdf'))
    const expired = await resubmit()
    expect(expired.status).toBe(410)
    await checkSaved(
      await resubmit().attach('sdf_files', Buffer.from(sdf), 'LIG.sdf')
    )
  })
})
