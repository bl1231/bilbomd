import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import axios from 'axios'
import { Molecule } from 'openchemlib'
import { resolveLigands } from '../resolveLigands.js'
import { MAX_SDF_BYTES } from '@bilbomd/bilbomd-types'

vi.mock('axios', () => ({ default: { get: vi.fn() } }))

// Atom order is O, C, C in the pose and C, C, O in the SDF.
const pose = (name = 'LIG', id = 8) =>
  [
    'HETATM    1  O1  LIG B   8       2.940   0.000   0.000  1.00  0.00           O',
    'HETATM    2  C1  LIG B   8       0.000   0.000   0.000  1.00  0.00           C',
    'HETATM    3  C2  LIG B   8       1.500   0.000   0.000  1.00  0.00           C'
  ]
    .map((line) => line.replace('LIG B   8', name + ' B   ' + id))
    .join('\n')
const sdf = (smiles = 'CCO') =>
  Molecule.fromSmiles(smiles).toMolfile() + '\n$$$$\n'

describe('resolveLigands', () => {
  let jobDir: string
  const upload = (originalname = 'lig.sdf', data = sdf()) => {
    const buffer = Buffer.from(data)
    return { originalname, buffer, size: buffer.length } as Express.Multer.File
  }
  const submit = async (
    text: string,
    uploads: Express.Multer.File[] = [],
    engine: 'CHARMM' | 'OpenMM' = 'OpenMM'
  ) => {
    const file = path.join(jobDir, 'model.pdb')
    await fs.writeFile(file, text)
    return resolveLigands({
      jobDir,
      structure: {
        originalname: 'model.pdb',
        path: file
      } as Express.Multer.File,
      uploads,
      engine
    })
  }
  beforeEach(async () => {
    vi.clearAllMocks()
    vi.stubEnv('ALLOW_RCSB_LIGAND_LOOKUPS', undefined)
    jobDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ligand-test-'))
  })
  afterEach(async () => {
    vi.unstubAllEnvs()
    await fs.rm(jobDir, { recursive: true, force: true })
  })

  it('accepts a V3000 molecule with a matching heavy-atom graph', async () => {
    const data = Molecule.fromSmiles('CCO').toMolfileV3() + '\n$$$$\n'
    await expect(
      submit(pose(), [upload('LIG.sdf', data)])
    ).resolves.toHaveLength(1)
  })
  it('uses the uploaded SDF for every copy and never queries a custom name', async () => {
    const source = upload('lig.SDF')
    expect(await submit(pose() + '\n' + pose('LIG', 9), [source])).toEqual([
      { resname: 'LIG', sdf_file: 'LIG.sdf', source: 'user' }
    ])
    expect(await fs.readFile(path.join(jobDir, 'LIG.sdf'), 'utf8')).toEqual(
      sdf()
    )
    expect(axios.get).not.toHaveBeenCalled()
  })
  it('checks every copy even when its element counts agree but its bonds differ', async () => {
    const other = pose('LIG', 9)
      .replace('2.940', '1.440')
      .replace('1.500', '2.880')
    await expect(submit(pose() + '\n' + other, [upload()])).rejects.toThrow(
      /LIG at B:9/
    )
  })
  it('rejects a free base sharing a name with a polymer residue', async () => {
    const nucleotide = pose('ADE', 9).replaceAll('HETATM', 'ATOM  ')
    await expect(
      submit(nucleotide + '\n' + pose('ADE'), [upload('ADE.sdf')])
    ).rejects.toThrow(/distinct name/)
    expect(axios.get).not.toHaveBeenCalled()
  })
  it('checks identical chain and residue numbers in separate PDB segments independently', async () => {
    const segment = (id: string) =>
      pose()
        .split('\n')
        .map((line) => line.slice(0, 72) + id + line.slice(76))
        .join('\n')
    await expect(
      submit(segment('SEG1') + '\n' + segment('SEG2'), [upload()])
    ).resolves.toHaveLength(1)
  })
  it.each([
    'CONECT    4    2',
    'CONECT    2    4',
    'LINK'.padEnd(17) + 'ALA A   1 '.padEnd(30) + 'GDP B   8 '
  ])('rejects a covalent attachment before lookup for %s', async (record) => {
    const protein =
      'ATOM      4  CA  ALA A   1       1.400   0.000   0.000  1.00  0.00           C'
    await expect(
      submit([protein, pose('GDP'), record].join('\n'))
    ).rejects.toThrow(/Covalently bound ligand GDP/)
    expect(axios.get).not.toHaveBeenCalled()
  })
  it('ignores CONECT and LINK to removed ions', async () => {
    const magnesium =
      'HETATM    4 MG    MG A   1       1.400   0.000   0.000  1.00  0.00          MG'
    const link = 'LINK'.padEnd(17) + ' MG A   1 '.padEnd(30) + 'GDP B   8 '
    const structure = [magnesium, pose('GDP'), link, 'CONECT    4    2'].join(
      '\n'
    )
    await expect(submit(structure, [upload('GDP.sdf')])).resolves.toHaveLength(
      1
    )
  })
  it('matches complete CONECT data without guessing from distances', async () => {
    const structure =
      pose().replace('2.940', '9.000') +
      '\nCONECT    1    3\nCONECT    3    1    2'
    await expect(submit(structure, [upload()])).resolves.toHaveLength(1)
  })
  it('uses uploaded known cofactors first and only fetches the remaining known names', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({ data: sdf() })
    const files = await submit(pose('GDP') + '\n' + pose('GNP', 9), [
      upload('gdp.sdf')
    ])
    expect(files.map((x) => x.source)).toEqual(['user', 'rcsb'])
    expect(axios.get).toHaveBeenCalledExactlyOnceWith(
      'https://files.rcsb.org/ligands/download/GNP_ideal.sdf',
      expect.objectContaining({
        maxContentLength: MAX_SDF_BYTES,
        maxRedirects: 0,
        timeout: 5000
      })
    )
    expect(await fs.readFile(path.join(jobDir, 'GNP.sdf'), 'utf8')).toEqual(
      sdf()
    )
  })
  it('requires an SDF for custom names before fetching any known cofactors', async () => {
    await expect(submit(pose('GDP') + '\n' + pose('LIG', 9))).rejects.toThrow(
      'Upload LIG.sdf'
    )
    expect(axios.get).not.toHaveBeenCalled()
  })
  it('disables all lookups for an offline site', async () => {
    vi.stubEnv('ALLOW_RCSB_LIGAND_LOOKUPS', 'false')
    await expect(submit(pose('GDP'))).rejects.toThrow('Upload GDP.sdf')
    await expect(
      submit(pose('GDP'), [upload('GDP.sdf')])
    ).resolves.toHaveLength(1)
    expect(axios.get).not.toHaveBeenCalled()
  })
  it('allows retry with a local file on RCSB failure', async () => {
    vi.mocked(axios.get).mockRejectedValueOnce(new Error('timeout'))
    await expect(submit(pose('GDP'))).rejects.toThrow(/RCSB.*Upload GDP.sdf/)
  })
  it('checks downloaded SDF contents before storing them', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({
      data: '<html>not found</html>'
    })
    await expect(submit(pose('GDP'))).rejects.toThrow(/GDP.sdf/)
    await expect(fs.stat(path.join(jobDir, 'GDP.sdf'))).rejects.toThrow()
  })
  it.each([
    '../LIG.sdf',
    'dir\\LIG.sdf',
    'LIG.pdb',
    'LIG.x.sdf',
    'LONG.sdf',
    'foo bar.sdf'
  ])('rejects invalid name %s', async (name) => {
    await expect(submit(pose(), [upload(name)])).rejects.toThrow(
      /Name each SDF/
    )
  })
  it('rejects duplicates after normalization, extra files, and oversized SDFs', async () => {
    await expect(submit(pose(), [upload(), upload('LIG.SDF')])).rejects.toThrow(
      /only one SDF/
    )
    await expect(submit(pose(), [upload('ABC.sdf')])).rejects.toThrow(
      /No matching/
    )
    await expect(
      submit(pose(), [upload('LIG.sdf', 'x'.repeat(MAX_SDF_BYTES + 1))])
    ).rejects.toMatchObject({ status: 413 })
  })
  it.each([
    'not an sdf',
    sdf() + sdf(),
    sdf().split('$$$$')[0] + sdf(),
    sdf('CC.O'),
    sdf('COC'),
    sdf('CCN'),
    sdf('CC')
  ])('rejects malformed or incompatible SDFs', async (data) => {
    await expect(submit(pose(), [upload('LIG.sdf', data)])).rejects.toThrow(
      /LIG/
    )
  })
  it('rejects CHARMM and CHARMM36 before retrieval and respects GLYCAM priority', async () => {
    await expect(submit(pose('GDP'), [], 'CHARMM')).rejects.toThrow(/OpenMM/)
    await expect(submit(pose('SEP') + '\n' + pose('GDP'))).rejects.toThrow(
      /CHARMM36/
    )
    await expect(
      submit(pose('SEP') + '\n' + pose('NAG') + '\n' + pose(), [upload()])
    ).resolves.toHaveLength(1)
    expect(axios.get).not.toHaveBeenCalled()
  })
  it('writes an explicit empty list for structures without free ligands', async () => {
    expect(
      await submit(
        ['HOH', 'HEM', 'PCA', 'NAG', 'ALA'].map((n) => pose(n)).join('\n')
      )
    ).toEqual([])
    expect(axios.get).not.toHaveBeenCalled()
  })
})
