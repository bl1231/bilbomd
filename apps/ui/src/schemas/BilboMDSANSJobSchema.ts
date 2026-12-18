import { object, string, number } from 'yup'
import {
  requiredFile,
  pdbOrCifExtTest,
  pdbOrCifChainIdCheck,
  pdbOrCifResidueCheck,
  singleModelCheck,
  fileSizeTest,
  fileNameLengthTest,
  noSpacesTest,
  sansCheck,
  fileExtTest
} from './fieldTests/fieldTests'
import { titleSchema } from './titleSchema'

const BilboMDSANSJobSchema = object().shape({
  md_engine: string()
    .oneOf(['charmm', 'openmm'], 'Invalid MD engine')
    .required('Please select an MD engine'),
  title: titleSchema('BilboMD SANS Job'),
  pdb_file: requiredFile('A PDB or CIF file is required')
    .concat(pdbOrCifChainIdCheck())
    .concat(singleModelCheck())
    .concat(pdbOrCifResidueCheck())
    .concat(pdbOrCifExtTest())
    .concat(fileSizeTest(20_000_000))
    .concat(noSpacesTest())
    .concat(fileNameLengthTest()),
  dat_file: requiredFile('Experimental SANS data is required')
    .concat(sansCheck())
    .concat(fileExtTest('dat'))
    .concat(fileSizeTest(2_000_000))
    .concat(noSpacesTest())
    .concat(fileNameLengthTest()),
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
    ),
  // Constraints are checked against the structure by ConstraintsFileField
  d2o_fraction: number()
    .min(0, 'D2O Fraction cannot be less than 0')
    .max(100, 'D2O Fraction cannot be more than 100')
    .required('D2O Fraction is required')
})

export { BilboMDSANSJobSchema }
