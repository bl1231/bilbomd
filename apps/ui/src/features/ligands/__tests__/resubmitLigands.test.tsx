import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { vi } from 'vitest'
import ResubmitClassic from 'features/jobs/ResubmitJobForm'
import ResubmitAuto from 'features/autojob/ResubmitAutoJobForm'
import ResubmitSANS from 'features/sansjob/ResubmitSANSJobForm'

const structure =
  Array.from(
    { length: 30 },
    (_, index) =>
      'ATOM      1  CA  ALA A' +
      String(index + 1).padStart(4) +
      '       1.000   2.000   3.000  1.00  0.00           C'
  ).join('\n') +
  '\nHETATM   31  C1  LIG A  40       0.000   3.000   0.000  1.00  0.00           C\n'
const original = {
  id: 'job-1',
  title: 'Previous',
  jobType: 'sans',
  md_engine: 'OpenMM',
  pdb_file: 'model.pdb',
  data_file: 'data.dat',
  pae_file: 'pae.json',
  openmm_parameters: {
    ligands: [{ resname: 'LIG', sdf_file: 'LIG.sdf', source: 'user' }]
  },
  rg: 30,
  rg_min: 25,
  rg_max: 35,
  conformational_sampling: 1,
  d2o_fraction: 60,
  deuteration_fractions: [{ label: 'A', fraction: 35 }],
  md_constraints: {
    fixed_bodies: [
      {
        name: 'FixedBody1',
        segments: [
          { chain_id: 'A', segid: 'PROA', residues: { start: 5, stop: 20 } }
        ]
      }
    ]
  }
}
const files = {
  pdb_file: true,
  dat_file: true,
  pae_file: true,
  ligand_files: { LIG: false }
}
const submit = vi.fn((_form: FormData) => ({
  unwrap: async () => ({ jobid: 'job-2' })
}))
vi.mock('slices/jobsApiSlice', () => ({
  useGetJobByIdQuery: () => ({
    data: { mongo: original },
    currentData: { mongo: original }
  }),
  useCheckJobFilesQuery: () => ({ data: files, currentData: files }),
  useGetFileByIdAndNameQuery: (_arg: unknown, options?: { skip?: boolean }) =>
    options?.skip ? {} : { data: structure, currentData: structure },
  useCalculateAutoRgMutation: () => [vi.fn(), {}],
  useAddNewJobMutation: () => [submit, {}],
  useAddNewAutoJobMutation: () => [submit, {}],
  useAddNewSANSJobMutation: () => [submit, {}]
}))
vi.mock('slices/publicJobsApiSlice', () => ({
  useAddNewPublicSANSJobMutation: () => [vi.fn(), {}]
}))
vi.mock('slices/configsApiSlice', () => ({
  useGetConfigsQuery: () => ({
    data: {
      useNersc: 'false',
      enableOpenmmLigands: 'true',
      enableBilboMdSANS: 'true'
    }
  })
}))

describe('resubmitting an OpenMM job', () => {
  beforeEach(() => vi.clearAllMocks())
  it.each([
    ['pdb', ResubmitClassic],
    ['auto', ResubmitAuto],
    ['sans', ResubmitSANS]
  ] as const)(
    'reuses %s inputs and sends one replacement for an expired SDF',
    async (mode, Component) => {
      const user = userEvent.setup()
      original.jobType = mode
      render(
        <MemoryRouter initialEntries={['/resubmit/job-1']}>
          <Routes>
            <Route
              path="/resubmit/:id"
              element={<Component />}
            />
            <Route
              path="/dashboard/jobs/:id"
              element={<p>Submitted</p>}
            />
          </Routes>
        </MemoryRouter>
      )
      expect(
        await screen.findByText(/saved file has expired/)
      ).toBeInTheDocument()
      const button = screen.getByRole('button', { name: 'Submit' })
      expect(button).toBeDisabled()
      await user.upload(
        screen.getByLabelText('SDF for LIG'),
        new File(['new molecule'], 'replacement.sdf')
      )
      await waitFor(() => expect(button).toBeEnabled())
      await user.click(button)
      await waitFor(() => expect(submit).toHaveBeenCalledOnce())
      const form = submit.mock.calls[0]![0]
      expect(form.get('resubmit')).toBe('true')
      expect(form.get('original_job_id')).toBe('job-1')
      expect(form.get('reuse_pdb_file')).toBe('true')
      expect(form.get('reuse_dat_file')).toBe('true')
      expect(form.getAll('sdf_files')).toMatchObject([{ name: 'LIG.sdf' }])
      if (mode === 'auto') expect(form.get('reuse_pae_file')).toBe('true')
      else expect(form.get('constraints')).toContain('fixed_bodies')
      if (mode === 'sans') {
        expect(form.get('deuteration_fraction_A')).toBe('35')
        expect(form.get('d2o_fraction')).toBe('60')
      }
    }
  )
})
