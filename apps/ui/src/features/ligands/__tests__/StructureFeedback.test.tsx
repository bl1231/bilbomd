import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Formik } from 'formik'
import { object } from 'yup'
import { vi } from 'vitest'
import { MAX_SDF_BYTES, type OpenMMLigandDTO } from '@bilbomd/bilbomd-types'
import { pdbOrCifResidueCheck } from 'schemas/fieldTests/fieldTests'
import { getSubmitError } from 'utils/submitError'
import { StructureFeedback } from '../StructureFeedback'
import {
  appendLigands,
  initialLigandInput,
  ligandProblem,
  validateLigands,
  type LigandForm
} from '../ligandInput'

const pdb = `ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00           C
HETATM    2  O1  LIG B   8       1.430   3.000   0.000  1.00  0.00           O
HETATM    3  C1  LIG B   8       0.000   3.000   0.000  1.00  0.00           C
HETATM    4  C1  LIG C   9       2.000   0.000   0.000  1.00  0.00           C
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
HETATM 1 P P1 GDP B 1
#
`
const model = () => new File([pdb], 'model.pdb')
const cofactor = () => new File([cif], 'model.cif')
const saved: OpenMMLigandDTO[] = [
  { resname: 'LIG', source: 'user', sdf_file: 'LIG.sdf' }
]
vi.mock('slices/jobsApiSlice', () => ({
  useGetFileByIdAndNameQuery: () => ({ currentData: pdb })
}))

const mount = (
  structure: File | string,
  {
    enabled = true,
    lookup = true,
    engine = 'openmm',
    available = true,
    message = ''
  } = {}
) => {
  const user = userEvent.setup()
  const submitted = vi.fn<(form: FormData) => void>()
  const clear = vi.fn()
  const previous =
    typeof structure === 'string'
      ? {
          jobId: 'job-1',
          saved,
          available: { LIG: available }
        }
      : {}
  const error = message
    ? getSubmitError({
        data: {
          message,
          errors: [{ path: 'sdf_files', resname: 'GDP', message }]
        }
      })
    : null
  render(
    <Formik<LigandForm>
      initialValues={{
        md_engine: engine,
        pdb_file: structure,
        ligandInput: initialLigandInput({
          enableOpenmmLigands: String(enabled),
          allowRcsbLigandLookups: String(lookup)
        })
      }}
      validate={validateLigands}
      onSubmit={async (values) => {
        const data = new FormData()
        appendLigands(data, values)
        submitted(data)
      }}
    >
      {({ handleSubmit, setFieldValue, values }) => (
        <form onSubmit={handleSubmit}>
          <StructureFeedback
            {...previous}
            error={error}
            clearError={clear}
          />
          <button
            type="button"
            onClick={() => void setFieldValue('pdb_file', model())}
          >
            Change structure
          </button>
          <button
            disabled={!!ligandProblem(values)}
            type="submit"
          >
            Submit
          </button>
        </form>
      )}
    </Formik>
  )
  const submit = screen.getByRole('button', { name: 'Submit' })
  const send = async () => {
    await user.click(submit)
    await waitFor(() => expect(submitted).toHaveBeenCalledOnce())
    return submitted.mock.calls[0]![0].getAll('sdf_files')
  }
  return { user, submit, send, clear }
}

describe('OpenMM ligand submission', () => {
  it('keeps metal warnings separate and requests only the missing custom SDF', async () => {
    const mixed = pdb
      .replace('LIG C', 'GDP C')
      .concat(
        'HETATM    5  FE  HEM D  10       2.000   0.000   0.000  1.00  0.00          FE\n'
      )
    const { user, submit, send } = mount(new File([mixed], 'mixed.pdb'))
    expect(await screen.findByText(/HEM will be removed/)).toBeInTheDocument()
    expect(screen.getByText('1 SDF required')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Use my own SDF for GDP' })
    ).toBeEnabled()
    expect(screen.queryByLabelText('SDF for HEM')).not.toBeInTheDocument()
    expect(submit).toBeDisabled()
    await user.upload(
      screen.getByLabelText('SDF for LIG'),
      new File(['local'], 'custom.sdf')
    )
    expect(await send()).toMatchObject([{ name: 'LIG.sdf' }])
  })

  it('groups copies, names the multipart file by residue, and forgets it on a new structure', async () => {
    const { user, submit, send } = mount(model())
    expect(
      await screen.findByText(/Custom ligand · 2 copies/)
    ).toBeInTheDocument()
    expect(submit).toBeDisabled()
    const input = screen.getByLabelText('SDF for LIG')
    await user.upload(input, new File(['molecule'], 'my-ligand.sdf'))
    expect(await screen.findByText('my-ligand.sdf')).toBeInTheDocument()
    const uploads = await send()
    expect(uploads).toHaveLength(1)
    expect(uploads[0]).toMatchObject({ name: 'LIG.sdf', size: 8 })
    await user.click(screen.getByRole('button', { name: 'Change structure' }))
    expect(await screen.findByText('1 SDF required')).toBeInTheDocument()
    expect(submit).toBeDisabled()
  })

  it('defaults FAD to RCSB and restores that default when an override is removed', async () => {
    const fad = new File([pdb.replaceAll('LIG', 'FAD')], 'model.pdb')
    const { user, submit, send } = mount(fad)
    const message = 'BilboMD will fetch FAD from RCSB when you submit.'
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(submit).toBeEnabled()
    expect(screen.queryByText('Choose SDF')).not.toBeInTheDocument()
    expect(screen.queryByText(/Maximum size/)).not.toBeInTheDocument()
    const input = screen.getByLabelText('SDF for FAD')
    const open = vi.fn()
    input.addEventListener('click', open)
    const override = screen.getByRole('button', {
      name: 'Use my own SDF for FAD'
    })
    await user.tab()
    expect(override).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'A Structure Data File (SDF) describes a molecule’s atoms and bonds. Choose one that matches FAD in your structure.'
    )
    await user.click(override)
    expect(open).toHaveBeenCalledOnce()
    await user.upload(input, new File(['my FAD'], 'protonated.sdf'))
    expect(screen.getByText('protonated.sdf')).toBeInTheDocument()
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove SDF for FAD' }))
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(await send()).toEqual([])
  })

  it('offers a direct upload when mmCIF cofactor lookup fails', async () => {
    const message =
      'Could not retrieve GDP from RCSB. Upload GDP.sdf to continue.'
    const { user, clear, submit, send } = mount(cofactor(), { message })
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(
      screen.getByRole('button', { name: 'Choose SDF for GDP' })
    ).toBeEnabled()
    expect(screen.queryByText('Use my own SDF')).not.toBeInTheDocument()
    expect(submit).toBeEnabled()
    await user.upload(
      screen.getByLabelText('SDF for GDP'),
      new File(['custom'], 'override.sdf')
    )
    expect(clear).toHaveBeenCalledOnce()
    expect(await send()).toMatchObject([{ name: 'GDP.sdf' }])
  })

  it('requires a local SDF even for GDP with external lookup disabled', async () => {
    const { submit } = mount(cofactor(), { lookup: false })
    expect(await screen.findByText(/RCSB lookups are off/)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Choose SDF for GDP' })
    ).toBeEnabled()
    expect(submit).toBeDisabled()
  })

  it('reuses an available file and permits removing a replacement', async () => {
    const { user, send } = mount('model.pdb')
    expect(
      await screen.findByText('Reuse the original upload')
    ).toBeInTheDocument()
    await user.upload(
      screen.getByLabelText('SDF for LIG'),
      new File(['new'], 'new.sdf')
    )
    await user.click(screen.getByRole('button', { name: 'Remove SDF for LIG' }))
    expect(await send()).toEqual([])
  })

  it('requires replacement of an expired original', async () => {
    const { submit } = mount('model.pdb', { available: false })
    expect(
      await screen.findByText(/saved file has expired/)
    ).toBeInTheDocument()
    expect(submit).toBeDisabled()
  })

  it('rejects an empty, misnamed, or oversized override before submission', async () => {
    const { submit } = mount(cofactor())
    const input = await screen.findByLabelText('SDF for GDP')
    expect(submit).toBeEnabled()
    for (const [file, problem] of [
      [new File([], 'a.sdf'), /empty/],
      [new File(['data'], 'a.dat'), /extension/],
      [new File([new Uint8Array(MAX_SDF_BYTES + 1)], 'a.sdf'), /1 MB or less/]
    ] as const) {
      fireEvent.change(input, { target: { files: [file] } })
      expect(await screen.findByRole('alert')).toHaveTextContent(problem)
      expect(submit).toBeDisabled()
    }
  })

  it.each([
    [pdb, 'charmm', /require OpenMM/],
    [pdb + 'CONECT    1    2\n', 'openmm', /Covalently bound/],
    [pdb.replace('ALA', 'SEP'), 'openmm', /CHARMM36 backbone/]
  ] as const)(
    'blocks incompatible structures (case %#)',
    async (text, engine, problem) => {
      const { submit } = mount(new File([text], 'model.pdb'), { engine })
      expect(await screen.findByRole('alert')).toHaveTextContent(problem)
      expect(submit).toBeDisabled()
    }
  )

  it('retains the existing cofactor notice when the feature is off', async () => {
    expect(initialLigandInput({})).toBeUndefined()
    mount(new File([pdb.replaceAll('LIG', 'FAD')], 'model.pdb'), {
      enabled: false
    })
    expect(await screen.findByText(/parameterize FAD/)).toBeInTheDocument()
    expect(screen.queryByLabelText('SDF for FAD')).not.toBeInTheDocument()
  })

  it('relaxes validation only for detected ligands on opted-in forms', async () => {
    const check = object({ pdb_file: pdbOrCifResidueCheck() })
    const parent = {
      ligandInput: initialLigandInput({ enableOpenmmLigands: 'true' })
    }
    await expect(check.validate({ pdb_file: model() })).rejects.toThrow(/LIG/)
    expect(await check.isValid({ ...parent, pdb_file: model() })).toBe(true)
    const polymer = new File(
      [pdb.replaceAll('HETATM', 'ATOM  ')],
      'polymer.pdb'
    )
    await expect(
      check.validate({ ...parent, pdb_file: polymer })
    ).rejects.toThrow(/LIG/)
  })
})
