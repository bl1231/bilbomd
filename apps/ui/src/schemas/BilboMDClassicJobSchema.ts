import { mixed, number, object, string } from 'yup'
import {
  requiredFile,
  fileExtTest,
  fileSizeTest,
  fileNameLengthTest,
  noSpacesTest,
  saxsCheck,
  qUnitsField,
  psfCheck,
  crdCheck,
  pdbLineStartCheck,
  singleModelCheck,
  pdbOrCifExtTest,
  pdbOrCifChainIdCheck,
  pdbOrCifResidueCheck
} from './fieldTests/fieldTests'
import { titleSchema } from './titleSchema'

const BilboMDClassicJobSchema = object().shape({
  bilbomd_mode: string().required('Selection is required'),
  md_engine: string()
    .oneOf(['charmm', 'openmm'], 'Invalid MD engine')
    .required('Please select an MD engine'),
  title: titleSchema('BilboMD Job'),
  psf_file: mixed().when('bilbomd_mode', {
    is: 'crd_psf',
    then: () =>
      requiredFile('A PSF file is required')
        .concat(fileSizeTest(30_000_000))
        .concat(fileExtTest('psf'))
        .concat(noSpacesTest())
        .concat(fileNameLengthTest())
        .concat(psfCheck()),
    otherwise: () => mixed().notRequired()
  }),
  crd_file: mixed().when('bilbomd_mode', {
    is: 'crd_psf',
    then: () =>
      requiredFile('A CRD file is required')
        .concat(fileSizeTest(20_000_000))
        .concat(fileExtTest('crd'))
        .concat(noSpacesTest())
        .concat(fileNameLengthTest())
        .concat(crdCheck()),
    otherwise: () => mixed().notRequired()
  }),
  pdb_file: mixed().when('bilbomd_mode', {
    is: 'pdb',
    then: () =>
      requiredFile('A PDB or CIF file is required')
        .concat(pdbOrCifChainIdCheck())
        .concat(pdbOrCifExtTest())
        .concat(fileSizeTest(10_000_000))
        .concat(noSpacesTest())
        .concat(fileNameLengthTest())
        .concat(pdbLineStartCheck())
        .concat(singleModelCheck())
        .concat(pdbOrCifResidueCheck()),
    otherwise: () => mixed().notRequired()
  }),
  // Constraints are checked against the structure by ConstraintsFileField
  q_units: qUnitsField(),
  dat_file: mixed()
    .concat(requiredFile('A SAXS data file is required'))
    .concat(fileSizeTest(2_000_000))
    .concat(fileExtTest('dat'))
    .concat(saxsCheck())
    .concat(noSpacesTest())
    .concat(fileNameLengthTest()),
  num_conf: number()
    .integer()
    .oneOf([1, 2, 3, 4])
    .required(
      'Please select a number of Conformations to sample during CHARMM dynamics step'
    ),
  // Set by AutoRg; typed by the user when AutoRg cannot estimate it
  rg: number()
    .typeError('Please provide an Rg value')
    .integer()
    .min(10, 'Rg must be between 10 and 100')
    .max(100, 'Rg must be between 10 and 100')
    .required('Please provide an Rg value'),
  rg_min: number()
    .integer()
    .positive()
    .min(10)
    .max(100)
    .required('Please provide a Minimum Rg value'),
  rg_max: number()
    .integer()
    .positive()
    .min(10)
    .max(100)
    .required('Please provide a Maximum Rg value')
    .test(
      'is-greater',
      'Rg Maximum must be at least 1 Å greater than Rg Minimum',
      function (value) {
        const { rg_min } = this.parent
        return value > rg_min
      }
    )
})

export { BilboMDClassicJobSchema }
