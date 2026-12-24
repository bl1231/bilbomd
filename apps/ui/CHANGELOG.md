# @bilbomd/ui

## 2.51.2

### Patch Changes

- f01d6fc: Update es-toolkit to 1.54.0 to pick up the fix for CVE-2026-144776.

## 2.51.1

### Patch Changes

- 7130c72: Explain when SAXS data have no usable Guinier region instead of suggesting an Rg range of 10–10 Å. The Classic and SANS forms now show why the Rg estimate failed and let users enter Rg, Rg Min and Rg Max themselves. Auto, AlphaFold, OpenFold and BioEmu submissions (and API Classic submissions without an Rg range) are refused with the same explanation instead of running with the fallback range.

## 2.51.0

### Minor Changes

- 3114d01: Show detected ligands and cofactors on Classic PDB, Auto and SANS forms when enabled. Users can supply one SDF per residue name and reuse or replace saved files on resubmission. The backend reports the site setting and which saved SDFs are available.

### Patch Changes

- Updated dependencies [be5f3e4]
- Updated dependencies [bdf5786]
  - @bilbomd/mongodb-schema@2.17.1
  - @bilbomd/bilbomd-types@1.24.0

## 2.50.1

### Patch Changes

- d63501f: Update the web interface and molecular viewer dependencies, including React, MUI and Molstar. Refresh the HTTP, email and queue dashboard libraries used by the services.
- dca5c5c: Update Node.js to 26.15.1 in the backend, UI, worker and Scoper images.
- 4602173: Limit automatic retries to NERSC requests and avoid resubmitting jobs after a lost response. Remove the deprecated axios-retry dependency from the worker and UI.

## 2.50.0

### Minor Changes

- 71d44ac: Add "Report a bug" and "Suggest an idea" buttons to the header, next to the account menu. Bug reports include browser details and this visit's failed requests and page errors, and the dialog shows exactly what will be sent first. Reports are saved in a new `userreports` collection and emailed to staff (`BILBOMD_STAFF_EMAILS`, or every active Admin when that is unset), with replies going to the user. Admins can page through, annotate, close, and reopen them in a new "User feedback" section of the Admin panel.

### Patch Changes

- Updated dependencies [71d44ac]
  - @bilbomd/mongodb-schema@2.17.0
  - @bilbomd/bilbomd-types@1.23.0

## 2.49.5

### Patch Changes

- 2c80dec: Accept mmCIF uploads that lack the optional `_atom_site.occupancy` / `_atom_site.B_iso_or_equiv` columns (filled with 1.0 / 0.0) instead of failing with a Biopython KeyError. CIF conversion now runs as a visible "Convert mmCIF to PDB" (`cif2pdb`) job step, on both the beamline and NERSC paths, and reports failures as one readable line instead of a Python traceback.
- Updated dependencies [2c80dec]
  - @bilbomd/mongodb-schema@2.16.1
  - @bilbomd/bilbomd-types@1.22.3

## 2.49.4

### Patch Changes

- 5d97735: Show only the BilboMD version in the footer, without the git hash. The footer no longer waits on the config request.
- 5d97735: Make the Mol* ensemble size toggle readable in dark mode by using theme colors instead of hardcoded light ones.

## 2.49.3

### Patch Changes

- 431aeed: Validate the Rg values AutoRg fills in from a SAXS/SANS file right away, so Rg Min and Rg Max no longer show as errors until clicked

## 2.49.2

### Patch Changes

- f294c91: Update Node.js from 26.13.0 to 26.14.0 in the backend, UI and worker images.

## 2.49.1

### Patch Changes

- 6fe34f9: Security dependency updates: bump react-router to 8.5.x (CVE-2026-139995, CVE-2026-139996) and pin glob >=14.0.6 and minimatch >=11.0.7 via pnpm overrides (CVE-2026-137196, CVE-2026-118764, CVE-2026-140008).

## 2.49.0

### Minor Changes

- 0142b8c: Redesign the header's account menu and color theme control, and fix dark mode across the app.

  The account button now shows initials, name and role. Its menu holds a Light / System / Dark theme switch, the signed-in email, the account links and a red Log out. The theme choice is saved between visits, and "System" follows the OS. Signed-out headers get a compact sun/moon icon toggle.

  Dark mode no longer shows light panels with unreadable text. This covers the Privacy, Funding, Terms and Copyright pages, the Admin and API Tokens pages, the Welcome and BibTeX boxes, the Classic and Inp Jiffy example accordions, the rigid-body editor, the pale status chips, and the job page's analysis tabs. Section headers and wrapper panels now take their colors from the theme. Figures drawn for white pages sit on a white card. Light mode is unchanged.

## 2.48.0

### Minor Changes

- 0389541: Show the example data's MD constraints, read-only, on the BilboMD Classic form. A new public endpoint (`GET /api/v1/public/examples/classic/{pdb,crd}/constraints`) reads each example's const.inp against its structure, the same way an example job does, and the form shows the result with the job page's chain track and schematic.
- 466f47c: Replace the inline constraints editor on the BilboMD Classic, SANS and resubmit forms with a constraints file upload (const.inp, OpenMM constraints YAML, or bilbomd_job.json), linking to the Inp Jiffy and PAE Jiffy for making one. The file is read in the browser and checked against the structure once both files are selected; the constraints are then drawn the way the job page shows them. A file with parts that would be left out is refused rather than partly used. On resubmit, the original job's constraints are shown read-only and can be replaced with a file.
- cbbba21: The Inp Jiffy can now start from any existing constraints file: a const.inp, an OpenMM constraints YAML, or bilbomd_job.json from a BilboMD results download, picked with a "Select Constraints File" button. Its instructions no longer assume CHARMM: they describe fixed, rigid and flexible regions for either MD engine and say the const.inp it writes works for OpenMM jobs too.
- cbc43de: Inp Jiffy: the Preview step now draws the fixed and rigid bodies the way the job form and job page do, checks them the way BilboMD will, and offers both a const.inp and an openmm_const.yml download, with the file texts in collapsed sections. Step 2 calls the bodies fixed, rigid and flexible, and step 1 shows the example as both a const.inp and an openmm_const.yml. The Inp Jiffy and the PAE Jiffy each get a "Use in a new Classic job" button, which opens a new BilboMD Classic job with the structure and constraints already picked. The Inp Jiffy now ends on its Preview step: Finish and the empty last screen are gone, a Start Over button begins a new file, and the step shows as completed once a file is downloaded. A PDB file with no atom records or without chain IDs now keeps Next off (before, the error could clear and let it through), and going Back to step 1 shows the files already picked. The PAE Jiffy now shows its result the same way as the Inp Jiffy: the bodies checked against the model and drawn, the hand-off, and both a const.inp and an openmm_const.yml download. Its instructions start open and no longer tie the result to CHARMM, and up to 20 rigid bodies are allowed (it refused exactly 20 before). The constraint schematic's toggle now reads "Show/Hide dynamic schematic", and its Motion slider starts at 0.25× instead of 1×.

### Patch Changes

- 5021acb: Fix the MD constraint track, body list and schematic for CRD/PSF jobs whose segids share a chain ID (for example PROA and DNAA, both chain A). They were merged into one chain, hiding the DNA segment, labeling it as protein and misreporting the flexible ranges. Such jobs now show one track per segid, named by segid, with its molecule type read from the segid. Other jobs look as before. The "Show schematic" toggle is now an outlined button, so it stands out from the page.
- Updated dependencies [466f47c]
- Updated dependencies [cbbba21]
  - @bilbomd/bilbomd-types@1.22.2

## 2.47.1

### Patch Changes

- 5a964aa: Fix how CHARMM jobs build segments and read coordinates (#1331).

  - **Separate molecules and chain breaks are no longer bonded.** `pdb2crd.py` starts a new CHARMM segment after a TER record, when the segid changes, or at a chain break: consecutive residues that are not bonded (protein C–N over 2 Å, or CA–CA over 4.5 Å when C or N is missing; nucleic O3′–P over 2.5 Å). Before, every chain ID was built as one polymer. Two DNA strands under one chain ID were bonded together, and the two sides of a missing loop were joined by a stretched bond that minimization pulled closed. A segment that ends at a chain break gets no C-terminal patch.
  - **OpenMM gets the same molecules.** OpenMM bonded consecutive residues of a chain whatever the distance (a 31 Å C–N bond across a missing loop), and PDBFixer added a phosphate to the first residue of a second strand and bonded it to the first. `prep_pdb.py`, and `gen-openmm-slurm-file.py` on NERSC, now add a TER record at each boundary pdb2crd uses, and OpenMM starts a new chain at each TER. The CHARMM36 and GLYCAM backbone repairs in `model_prep.py` only bond residues within a chain. The rules live in a new standard-library-only `pdb_segments.py`, shared by pdb2crd, prep_pdb and the NERSC generator, which gets it through `job-scripts.txt`.
  - **Coordinates are read by residue number.** The segment inputs used `read coor pdb ... offset`, which assigns coordinates by position in the sequence. In any PDB with a numbering gap, every residue after the gap got another residue's coordinates, and the residues at the end were dropped. They now use `read coor pdb ... resid`, with the CHARMM segid written to columns 73–76 of each segment PDB.
  - **Segment naming.** A chain's first segment keeps its name (`DNAD`). A later one gets its own type and letter if that name is free (`CARA` for a glycan after protein chain A), otherwise its input segid's letter (`DNAB`), otherwise the first letter no chain uses. Segments with no recognized residue are `HET` + letter (was `UNKNOWN` + chain ID, too long for the PDB segid field). A segment's type is its first recognized residue, so a protein starting with PCA is still `PROA`. The Python residue lists now match `pdbResidues.ts` (adding `HSD` and ten carbohydrates), and a test checks they stay in sync. Only the first model of a multi-model file is read.
  - **Constraints.** `readPdbSegments` and `readCifSegments` predict the same segments, and mark the ones that start at a chain break. The validator warns about each chain break (the two sides aren't bonded and can move apart; model any missing residues first). In PDB mode, constraint segments carry their segid wherever it's known (the editor, resubmits, const.inp and data imports). For a chain that is several segments, the validator picks the segment by segid or residue range, and rejects a whole-chain selection or a range that crosses segments, saying how to fix it.
  - **Selections saved before the split are fitted to it.** A resubmit, a job snapshot or OpenMM file import, or a const.inp import that selects residues of a chain now built as several segments (a whole chain A saved as PROA 1–203, now PROA and PROB) selects every piece the saved range covers, instead of silently keeping only PROA. The editor says when it did this. Ranges that can't be told apart (strands that share a chain ID and numbering) are left for the user to pick, and the editor no longer guesses the chain's first segment for them.
  - **OpenMM selections must be unambiguous.** `openmm_const.yml` names residues by chain ID and number only, so for OpenMM jobs the validator rejects a selection whose residues are also in another segment with the same chain ID, instead of constraining both.
  - **PAE constraints follow the segments.** `pae2const.py` writes each rigid domain against the segments `pdb2crd.py` builds (through a new `build_segments`/`charmm_segments`), split across PROA and PROB where a domain covers a chain break, instead of naming every residue of chain A as PROA.

- 893df97: Pin the UI image's nginx base to `nginx:1.31.9-alpine` to pick up the fixes for CVE-2026-123007, CVE-2026-123633, CVE-2026-123634, CVE-2026-113425 and CVE-2026-121810. The UI's nginx config (plain HTTP/1.1 on :80, no `resolver`, no mail module) doesn't reach the affected code, but the previous 1.31.8 base was in the vulnerable range.
- Updated dependencies [5a964aa]
  - @bilbomd/bilbomd-types@1.22.1

## 2.47.0

### Minor Changes

- 9bd98a4: The job forms' constraints editor can start from an OpenMM constraints YAML or a constraints JSON file, as well as a `const.inp`. That covers `openmm_const.yml`, the full `openmm_config.yaml` or `bilbomd_job.json` (its `md_constraints`) from a BilboMD results download, and the `constraints` JSON the API takes. Files are read in the browser. Several fixed bodies are merged into one, since OpenMM holds all of them in place. Fields other than `chain_id`, `segid`, `residues` and `whole_segment` are left out and listed for the user. New in `@bilbomd/bilbomd-types`: `importConstraintsFromData`.

### Patch Changes

- 6f63678: **Breaking:** constraint files are no longer accepted. Classic PDB, Classic CRD/PSF and SANS jobs, through the job forms, the anonymous public routes and the external API, take their MD constraints only as JSON in the `constraints` form field. BilboMD writes the CHARMM `const.inp` or the OpenMM constraints itself, so text written by users never reaches CHARMM.

  - An `inp_file` upload (or `const_inp_file`/`omm_const_file`) gets a 400 explaining the change. It points to the `constraints` field, `/api-docs`, and the job form's constraints editor, which can convert an existing `const.inp` or OpenMM YAML.
  - A resubmission asking to reuse the original constraint file (`reuse_inp_file`) gets the same 400. The resubmit form sends the constraints as JSON.
  - Example data still works. The example's own `const.inp` is converted on the server like any other input and replaced by a file BilboMD writes. Constraints sent along with example data replace the example's.
  - The API docs describe the `constraints` field, with examples for PDB (by `chain_id`) and CRD/PSF (by `segid`). They no longer list a constraint file or wrongly require `crd_file` for PDB jobs.
  - The UI's Classic form instructions and pipeline diagrams describe setting up constraints in the form instead of uploading a `const.inp`.

- bf1937e: Fix resubmit: starting from a job's stored constraints showed "Unknown field(s): _id". `inputFromStored` now drops the `_id`/`id` that MongoDB adds to every stored body, segment and residue range, along with the other stored metadata. Fields it doesn't recognise are still kept, so the validator still rejects them.
- Updated dependencies [9bd98a4]
- Updated dependencies [bf1937e]
  - @bilbomd/bilbomd-types@1.22.0

## 2.46.0

### Minor Changes

- 33ce933: The Classic (PDB and CRD/PSF), SANS and resubmit forms no longer upload a `const.inp`. A new constraints editor reads the chosen structure file in the browser, using the same readers as the server. It edits one fixed body and up to 20 rigid bodies as segments with residue ranges or whole segments. Constraints are checked with the server's own validator as you edit, and CHARMM jobs show a preview of the `const.inp` BilboMD will write. The form submits them as JSON in the `constraints` field.

  An existing `const.inp` can still be used as a starting point. It is read in the browser and its text is never sent: segids are matched to the structure's chains, anything other than defines, `cons fix` and `shape desc` is reported and left out, and a file with several `cons fix` commands asks which one is the fixed body. Resubmit starts from the original job's constraints. For older CRD/PSF jobs it reads the original `const.inp` instead.

  `importConstraintsFromConstInp` takes an optional `structure`, used to match segids to chains in PDB mode.

### Patch Changes

- Updated dependencies [33ce933]
  - @bilbomd/bilbomd-types@1.21.1

## 2.45.1

### Patch Changes

- Updated dependencies [1df62b3]
- Updated dependencies [7e1ef39]
- Updated dependencies [e4830a2]
  - @bilbomd/bilbomd-types@1.21.0
  - @bilbomd/mongodb-schema@2.16.0

## 2.45.0

### Minor Changes

- 5e307f2: Improve the BilboMD Multi job page. Multi jobs now have FoXS Analysis and Feedback & Validation tabs. The combined runs are listed with links, job type, status and the number of conformations each contributed, and the run whose SAXS data was used is marked. The page also shows the total number of conformations pooled for MultiFoXS. The fit assessment compares the SAXS molecular-weight estimate with the model mass when the combined runs model the same system. When their masses differ (for example a monomer and a dimer), it lists each run's mass instead.

### Patch Changes

- Updated dependencies [5e307f2]
  - @bilbomd/mongodb-schema@2.15.0
  - @bilbomd/bilbomd-types@1.20.0

## 2.44.1

### Patch Changes

- 7055b41: Inp Jiffy upload step: the "Select const.inp" button no longer wraps and clips its label, file names keep their case, and the file-name/error boxes and Remove button are as tall as the buttons. Picking a const.inp before a PDB no longer flags the untouched PDB picker.

## 2.44.0

### Minor Changes

- a2fd2cd: Constraint bodies that leave fewer than 2 flexible residues between them on a chain now get a warning (not an error) in the Classic, SANS and resubmit job forms and in the Inp Jiffy, so users know the linker has little room to move (#1101). The minimum is one shared constant, `MIN_FLEX_GAP` in `@bilbomd/bilbomd-types`, matching what `pae2const.py` enforces for Auto/AF/OF3 jobs. Uploads where a fixed body and a rigid body share residues are now rejected, and overlap checks now run on every route that takes a `const.inp` (Classic PDB, Classic CRD/PSF, SANS) in the upload schema and the job forms, before a job is created; before, only rigid↔rigid overlaps were checked, and only for Classic PDB. The `const.inp` checks read every accepted selection form (single residues, whole segments, several segids) and key by segid. `@bilbomd/bilbomd-types` adds `findConstInpOverlaps`, `constInpOverlapMessage` and `constInpCloseBodiesMessage`; `@bilbomd/md-utils` adds `findFixedRigidOverlaps` and `assertNoFixedRigidOverlaps` for YAML constraints.
- 79aad04: The Inp Jiffy can start from an existing `const.inp`: upload it with the PDB and its fixed and rigid bodies fill in the next step, checked against the PDB's chains. Anything it can't use (unknown chains, unreadable selections, `cons harm`, undefined names) is listed instead of dropped silently. `@bilbomd/bilbomd-types` adds `readConstInp`, which keeps each segid, reads single residues, whole segments (`segid HETA`), several segids per range and 4-letter keyword abbreviations, and reports the commands it skipped. `parseConstInp` (used for `md_constraints` and the OpenMM constraints) still reads only `resid a:b .and. segid S` defines, so its output is unchanged. New rigid bodies in the jiffy no longer reuse an ID after a delete.

### Patch Changes

- df5afc9: OpenMM Classic PDB and SANS jobs no longer run with fewer constraints than their `const.inp` asks for. The OpenMM conversion only reads `define NAME sele ( resid A:B .and. segid S ) end`, and used to drop any other selection (whole segids, single residues, several segids per range), names no define sets, and commands such as `cons harm`, with no warning. Such files are now rejected at upload, in the job forms and in the backend, with a message naming the lines. CHARMM jobs are unchanged. The worker logs a warning if an older OpenMM job's `const.inp` has lines it will not apply. `@bilbomd/bilbomd-types` adds `findOpenMMIgnoredConstInpLines` and `openmmConstInpMessage`.
- Updated dependencies [a2fd2cd]
- Updated dependencies [79aad04]
- Updated dependencies [df5afc9]
  - @bilbomd/bilbomd-types@1.19.0

## 2.43.0

### Minor Changes

- c0b6709: Show an interactive bead-and-spring schematic, with a linear chain view, of the generated const.inp in the const.inp Jiffy (Preview & Download step) and the PAE Jiffy, and behind a "Show schematic" button in the job page's MD Constraints. Every constraint view (chain track, schematic, 3D viewer's Color by Domain) now shares one palette, with a color per rigid body. In the schematic, fixed segments are pinned, each rigid body moves as one piece, and flexible linkers coil when slack and turn orange at full stretch. The const.inp parser moves from md-utils into bilbomd-types (`parseConstInp`, `segidToChainId`) so the UI and the worker share one parser; md-utils behaviour is unchanged.

### Patch Changes

- Updated dependencies [c0b6709]
  - @bilbomd/bilbomd-types@1.18.0

## 2.42.3

### Patch Changes

- 00a7dd1: The example `const.inp` in the constraint builder now gives each `define` its own name (`rigid1`, `rigid2`), and the CHARMM documentation links on the job form and constraint builder point to CHARMM c51b1.
- 0362714: Handle long const.inp commands the way CHARMM reads them. CHARMM cuts input lines over 200 characters short, and the MD steps run with `bomlev -2`, so an over-long `cons fix` or `shape desc` line was skipped and its constraint silently dropped. The constraint file checks and the INP-to-YAML conversion for OpenMM now join `-` continuation lines before reading them, so files wrapped by the Inp Jiffy are accepted and parsed whole. Lines over 200 characters, or commands over 5000 once joined, are rejected with a clear message. pae2const.py, the YAML-to-INP conversion, and the Inp Jiffy now wrap long commands at word boundaries. The backend's upload rewrap of long const.inp lines now uses the same wrapper, so it keeps `-` continuations intact instead of appending `end` after them. pae2const.py fails instead of writing a command over 5000 characters, and inline `!` comments no longer leak into selections in the INP-to-YAML conversion.
- Updated dependencies [00a7dd1]
- Updated dependencies [0362714]
  - @bilbomd/bilbomd-types@1.17.2

## 2.42.2

### Patch Changes

- 09802c7: Refresh an expired access token before the Molstar viewer fetches the model PDBs, and show an error with a Retry button instead of a blank viewer when they can't be loaded.

## 2.42.1

### Patch Changes

- 722f45d: Fix the FoXS "Ensemble Models - I vs. q" chart rendering empty when a MultiFoXS ensemble curve goes negative at high q. Non-positive model values are now left out of the log-scale series instead of being set to 0, and the residuals use the real model values.
- Updated dependencies [d83a9d9]
  - @bilbomd/bilbomd-types@1.17.1

## 2.42.0

### Minor Changes

- 7a201ae: The job forms now run two structure checks that only the backend ran before, so users see these problems when they pick their files instead of after they submit:

  - A PDB with residues that share a chain and residue number (for example, a glycan numbered inside the protein's range) is rejected, with the same message as the backend. This applies to the Classic, Auto and SANS forms.
  - On the Auto form (new and resubmit), a PAE matrix whose size doesn't match the structure's residue count is rejected, with the same message as the backend. Each PAE and structure file is read and parsed once, not on every form change.

  The residue counting, PAE parsing and both messages moved from the backend into `@bilbomd/bilbomd-types`, so the form and the backend use the same code.

### Patch Changes

- 263d3db: Validate SANS job uploads on the backend, as the other job types already do. The new `sansJobSchema` runs the same file checks as the SANS job form (structure, constraint file, file names and sizes) and checks the Rg range and D2O percentage. A failing upload gets a 400 with the list of errors, in the same format as the Classic job endpoints.

  The constraint file's segment ID rule now runs on the backend too. Each job schema names its input mode (Classic PDB and SANS use the PDB rule, Classic CRD/PSF the 4-letter rule), where before the backend read the mode from a validation context the handlers never set. The SANS job form also applies the PDB rule now.

- 789e456: Share the structure and constraint file checks between the job forms and the backend upload validation, so a file the form accepts is one the backend accepts too. The checks now live in `@bilbomd/bilbomd-types` (`structureFileChecks.ts`).

  Behaviour that now matches on both sides:

  - Constraint files accept only `shape desc` lines (the form used to accept any `shape` line), and the backend now enforces the form's limit of 20 shape commands.
  - The form no longer accepts lowercase residue names (the backend already rejected them), and no longer flags a blank residue name. A supported residue written in lowercase, such as `ala`, now gets its own message on both sides asking for uppercase names, instead of "unsupported residue".
  - Only `MODEL` records count as models in the form, not other lines starting with `MODEL`.
  - The form now checks an empty structure or constraint file (and one that cannot be read) instead of passing it.

- Updated dependencies [7a201ae]
- Updated dependencies [789e456]
  - @bilbomd/bilbomd-types@1.17.0

## 2.41.1

### Patch Changes

- 4722901: Stop showing a MultiFoXS ensemble as the "Original Model" on the FoXS Analysis tab.

  - Each entry in the FoXS data response now has a `kind`: `original`, `ensemble` or `scoper`.
  - BioEmu2 jobs have no starting model, so the UI used to show the 1-state ensemble as the "Original Model" (with c1/c2 `unk`) and leave it out of the ensemble charts. Those jobs now show no Original Model chart. The ensemble charts take the full width and include every ensemble size.
  - The Dimensionless Kratky legend and the Fit quality table also use `kind` to decide which curve is the original model.

- Updated dependencies [4722901]
  - @bilbomd/bilbomd-types@1.16.0

## 2.41.0

### Minor Changes

- a3e1542: Redesign the Feedback & Validation tab and surface model/data mismatches on the job page.

  - The tab leads with a verdict, three headline tiles (fit quality, molecular weight, data), a residuals plot of the assessed model, the findings, and tables by q-region and ensemble size.
  - A banner above the analysis tabs appears when the model's mass and the SAXS estimate differ, with a button that opens the tab.
  - The tab label carries a warning icon when the assessment found a warning or a problem.
  - Jobs assessed before the molecular-weight fix are shown without their molecular-weight comparison.

- 9c8ab24: Compare the model's mass with the SAXS data before a job is submitted.

  - New `POST /mw-check` endpoint: takes the SAXS file and a PDB, a PSF or sequences, and returns the same molecular-weight comparison as a finished job's report.
  - The Classic (PDB and CRD/PSF), Auto, AlphaFold, OpenFold3, BioEmu2 and Scoper forms show the result above the submit button as soon as both the data and the model are present. It is advisory and never blocks submission.
  - Model mass is now counted from residues rather than listed atoms, so a structure without hydrogens is not read about 7% light. The finished-job report uses the same count.

### Patch Changes

- 02e4873: Fix and restructure the SAXS fit assessment behind the Feedback & Validation tab.

  - Model molecular weight no longer drops segments that share a chain letter and residue numbers (protein–DNA complexes were under-counted).
  - The SAXS molecular weight now uses the published Rambo–Tainer volume-of-correlation method, and the comparison is advisory: a mismatch no longer replaces the fit assessment.
  - The assessment no longer fails when a model PDB is empty or missing, when the data end below q = 0.2 Å⁻¹, or with ten or more ensemble sizes.
  - `feedback.json` and `Job.feedback` gain `version`, `findings`, `regions`, `models` and `mw`; the existing fields remain, and the molecular-weight fields can now be null.

- 8424028: Rename the job page's "Feedback" analysis tab to "Feedback & Validation".
- Updated dependencies [02e4873]
- Updated dependencies [9c8ab24]
  - @bilbomd/mongodb-schema@2.14.0
  - @bilbomd/bilbomd-types@1.15.0

## 2.40.0

### Minor Changes

- f65e6bc: "Color by Domain" in the Molstar viewer now works for BilboMD BioEmu2 jobs: it colors each ensemble member by the rigid domains found in the sampled structures, in the same colors as the Rigid Domains tab. The button is hidden when no rigid domain was found. The Molstar viewer header no longer carries the "experimental" tag.
- 4dc5ad6: Show the submitted sequences in the "Inputs & parameters" section of the job page for AlphaFold, OpenFold3 and BioEmu2 jobs: name, type, copies and length per molecule, the sequence in numbered blocks of ten, copy buttons (one sequence, or everything as FASTA) and the total size counting copies. Shared results pages show them too.

### Patch Changes

- 3536795: Show "BioEmu2" as the engine of BilboMD BioEmu2 jobs in the jobs list and on the job page. They showed "OpenMM", which only polishes the final ensemble members. The submission confirmation no longer says the job will use OpenMM for a Molecular Dynamics step.
- Updated dependencies [4dc5ad6]
  - @bilbomd/bilbomd-types@1.14.1

## 2.39.0

### Minor Changes

- 6de0d55: Add a "Rigid Domains" analysis tab to BilboMD BioEmu2 job pages. It shows how much every residue-pair distance varies across the sampled structures, the rigid domains found from that matrix, and which domain the ensemble members were superposed on.

## 2.38.0

### Minor Changes

- 7a2042e: Show the Molstar 3D viewer on BilboMD BioEmu2 job pages. The viewer loads the job's ensemble models (the polished members) with the ensemble toggles and the per-conformation weights panel, like the other pipelines. There is no "starting model" toggle, because BioEmu2 samples from sequence and has no input model.

### Patch Changes

- 937fa59: Fix "Download Results" failing on a job page that has been open for a few minutes. The download is made outside RTK Query, so an expired access token was never refreshed and the request returned 403. The download now refreshes the token and retries once.

## 2.37.0

### Minor Changes

- f3ff0ec: Show BilboMD BioEmu2 jobs on the job page (bilbomd#1200): the BioEmu2 job type, its Rg targets and structure counts, the `bioemu` and `polish` steps in pipeline order, and FoXS and feedback tabs (no movies, since BioEmu2 samples aren't a trajectory). There is no submission form yet.
- f3ff0ec: Add the BilboMD BioEmu2 job form at /dashboard/jobs/bioemu (bilbomd#1200), for Admins while the pipeline is being validated: sequence entities (Protein, DNA) with copies, SAXS data, instructions and a pipeline schematic. The size limit comes from the backend's new `bioemuMaxTokens` config value, so the form and the server agree. The OpenFold3 form's entity editor moved to a shared component; it looks and works the same.

### Patch Changes

- Updated dependencies [f3ff0ec]
- Updated dependencies [f3ff0ec]
  - @bilbomd/mongodb-schema@2.13.0
  - @bilbomd/bilbomd-types@1.14.0

## 2.36.1

### Patch Changes

- Updated dependencies [c14e583]
  - @bilbomd/bilbomd-types@1.13.1

## 2.36.0

### Minor Changes

- 9573610: The header shows the Berkelium logo and name on BilboMD deployed to Berkelium (`BILBOMD_DEPLOY_SITE=berkelium`), in the spot where NERSC deployments show the NERSC logo. The site badge (NERSC, Berkelium, BL12.3.1, LOCAL) is now one shared `DeploySite` component used by both the main and anonymous headers.

## 2.35.7

### Patch Changes

- Updated dependencies [0649219]
  - @bilbomd/mongodb-schema@2.12.1

## 2.35.6

### Patch Changes

- Updated dependencies [57d5366]
  - @bilbomd/bilbomd-types@1.13.0

## 2.35.5

### Patch Changes

- 6fac78b: The UI's nginx now also listens on IPv6 (`[::]:80`) when the container has an IPv6 stack, so the UI is reachable on IPv6-only Kubernetes clusters such as Berkelium. Deployments without IPv6 keep the IPv4-only listener.

## 2.35.4

### Patch Changes

- 6538e77: Run Node.js 26.13.0 in all container images, including the worker's NodeSource runtime install and the Scoper base image (0.0.5)

## 2.35.3

### Patch Changes

- 94ecb75: Failed SCOPER jobs are now marked Error instead of staying "Running" forever. The scoper reports failures from the BullMQ `failed` event, using the attempts the backend enqueued the job with. It marks the step it stopped in, records `job_failed` and emails the owner. SCOPER uploads with more than one model (e.g. NMR ensembles, which KGSrna can't read) are now rejected at submit time.

## 2.35.2

### Patch Changes

- 79acdbc: Resolve open Dependabot security alerts: bump vite to 8.3.5 (three launch-editor advisories, including arbitrary command execution) and update transitive follow-redirects to 1.16.1 (two advisories where credential headers could leak on cross-origin redirects).
- e4d96c2: Pin Node.js to 26.12.1 (October 2026 security release) in all container images and `.nvmrc`

## 2.35.1

### Patch Changes

- 22dad6d: Resolve open Dependabot security alerts: bump handlebars to 4.7.10 (three JavaScript-injection advisories), and update transitive proxy-addr (IP spoofing), compression (DoS memory leak), source-map-js (event-loop DoS), and shell-quote (command injection) to their patched releases.

## 2.35.0

### Minor Changes

- 40b2425: Redesign the Admin users pages. The users list now has a search box that matches name, username, email, and role, a "show inactive" toggle, flex-width columns with name, role chips, a status chip (Active / Inactive / Pending email), job count, last seen, and created date, and clicking a row opens the user. The edit page shows who is being edited with an identity card (sign-in method with ORCID link, last seen, email notifications, UUID) and a recent-jobs list, uses a checkbox group for roles and a switch for active, keeps Save disabled until something changes, confirms saves and deletes with a snackbar, blocks you from deactivating or demoting yourself, moves Delete into a danger zone that is disabled while the user still has jobs, and shows a clear "user not found" state for a bad id.

### Patch Changes

- Updated dependencies [fa30a7b]
  - @bilbomd/bilbomd-types@1.12.0

## 2.34.1

### Patch Changes

- 08bbbce: Fix the account menu's Dashboard item, the breadcrumb Home link, and the anonymous header logo sending logged-in users to `/welcome`, which is claimed by the anonymous route tree and rendered them in the logged-out layout. Authenticated entry points now land on `/dashboard`.
- c39c52d: Remove the unreachable `Home` component and its index route from `LoginRoutes`. The anonymous route tree already owns `/`, and session restore is handled by `PersistLogin` and `SoftPersistLogin`.
- d846c6f: Restore a logged-in session on public pages. A returning user who hard-reloads or follows a link to `/`, `/welcome`, `/help`, `/about`, or an anonymous job form now gets the dashboard chrome instead of the anonymous header. A cold `/` or `/welcome` sends them to `/dashboard`, and the anonymous job form URLs redirect to their authenticated equivalents so a shared link never submits an anonymous job for a logged-in user. First-time visitors are unaffected.

## 2.34.0

### Minor Changes

- 4b10be0: Validate and normalize experimental SAXS data the same way in the UI and the backend, so interactive and API-submitted jobs are treated equally. A single shared analyzer (`analyzeSaxsData`) now:

  - Detects data in nm⁻¹ (from the file header, the q range and the Guinier Rg) and converts q to Å⁻¹; files whose units cannot be determined are rejected with a request to state them.
  - Trims points below q = 0.005 Å⁻¹ and above q = 0.45 Å⁻¹ with a warning.
  - Warns, but no longer rejects, when fewer than 100 points remain.

  Job forms gain a "q units" selector (auto / Å⁻¹ / nm⁻¹) and show what will change in the file before submission. The API accepts the same `q_units` field and returns `saxs_warnings` with the job. Converted or trimmed files are rewritten in the job directory with the original kept as `<name>.orig`. SANS jobs are unchanged.

### Patch Changes

- 09ccb6a: Remove the duplicate "Runtime" column from the Jobs table on NERSC. It sat next to the Slurm-based "Run Time" column and was always empty there, because NERSC jobs have no job-level start time.
- Updated dependencies [4b10be0]
  - @bilbomd/bilbomd-types@1.11.0

## 2.33.0

### Minor Changes

- 5831537: Show each chain's molecule type (PRO, DNA, RNA or CARB) in the MD Constraints display. New jobs record the types alongside their constraints; older jobs show no type chip. The public results page now receives the MD constraints too, so it shows the same display.

### Patch Changes

- Updated dependencies [5831537]
  - @bilbomd/mongodb-schema@2.12.0
  - @bilbomd/bilbomd-types@1.10.0

## 2.32.2

### Patch Changes

- cfa529a: Clearer error when a SAXS .dat file's first q value is out of range. The message now says only the starting point is checked, suggests dividing q by 10 for nm⁻¹ data, and tells users to keep their full q-range instead of trimming it.

## 2.32.1

### Patch Changes

- f118ff4: Job submission forms now list the reasons a job was rejected (for example, too few SAXS data points) under "Validation failed", instead of showing only "Validation failed". The SANS form now shows submission errors at all; it used to show nothing.

## 2.32.0

### Minor Changes

- 4e58989: Bring all account settings into one place. Settings now has Profile, Notifications, Email, API Tokens and Delete account sections. Notifications was hidden from the menu before, and the change-email and delete-account forms only lived on `/dashboard/account`, which now redirects to `/settings` (the header menu's "Account" item is now "Settings"). ORCID users see a note instead of the change-email form, because ORCID sign-in finds accounts by the email on the ORCID record.

  Deleting an account now deactivates it instead of removing it, so usage stats keep a record of every account. The user record gets a new `deletedAt` field; the username and email are replaced with `deleted-<id>` placeholders; names, sign-in links, refresh tokens and API tokens are cleared; and the copies of the username and email stored on jobs and usage events are replaced too. Deleted accounts are left out of the admin user list. Users can delete their account once no jobs are queued or running. Before, any job history at all blocked deletion. ORCID sign-in and API-token checks now refuse deactivated accounts too, as email sign-in already did.

### Patch Changes

- Updated dependencies [4e58989]
  - @bilbomd/mongodb-schema@2.11.0

## 2.31.1

### Patch Changes

- 0f363c6: Fix Scoper step status and timing: RNAView, KGS and IonNet now go Running before Success so their durations are recorded, steps are marked done when the next stage starts rather than when they start, FoXS no longer has its duration stretched by the final combined-model FoXS run, and the job page lists IonNet after FoXS to match the pipeline order (#1106).

## 2.31.0

### Minor Changes

- b1b8dec: Show each step's run time as a stopwatch chip in an aligned column to the left of the step chip in the job page's step details, and show MD constraints as a per-chain residue track with fixed (blue), rigid (orange) and flexible (light green) regions, plus one line per body listing its residue ranges and a line listing the flexible ranges. The UUID and constraint-file chips, and the jobs list Details and More Actions buttons, are now readable in dark mode.

## 2.30.0

### Minor Changes

- 73bbdbc: Show the PAE matrix on Auto, AlphaFold and OpenFold job pages. A new PAE analysis tab displays the raw PAE heatmap next to the rigid-body clusters used to build the MD constraints, for owners and public results links.

## 2.29.0

### Minor Changes

- e0cca91: Load the Molstar 3D viewer on demand. Job pages no longer download and parse every model PDB on load; a "Load 3D Viewer" button mounts the viewer, with an optional per-browser setting to load it automatically.

### Patch Changes

- 11741d0: Fix job resubmission for Classic (PDB/CRD) and Auto jobs: the Resubmit action is enabled again in the jobs list, the form opens the new job after submitting and shows backend errors, and the backend honours newly uploaded replacement files, reuses only the original files the form asks for (with a clear error if they have been cleaned up), limits reuse to the requester's own jobs, and processes constraint files the same way as a new submission.

## 2.28.0

### Minor Changes

- ecf1ef7: Owners and public results links now share one job page. It has a summary header, a progress card with a compact step strip (status icons with tooltips, the running step highlighted, per-step durations and a "Show details" list), a Job Failed panel with the error message and job UUID, and the analysis, Molstar and results sections. Input files and parameters move to a collapsed "Inputs & parameters" section at the bottom. Owners can now also resubmit or delete a failed job from its page. The in-page Register prompts are gone, and the MongoDB ID is no longer shown.

### Patch Changes

- Updated dependencies [7b71a98]
  - @bilbomd/bilbomd-types@1.9.0

## 2.27.1

### Patch Changes

- d7d1d55: Logged-in users who open a results link from a job email are now taken to the job's page in their dashboard, the same page they get from the Jobs list. The public results page now restores the session from the refresh cookie. Logged-in users viewing a job they don't own see the public results page inside the logged-in layout. Anonymous visitors see no change.

## 2.27.0

### Minor Changes

- c6e8f02: Let users turn off job emails. Settings → Preferences now has a switch, saved as `User.emailNotifications` (on by default, including for existing users), with new `GET`/`PATCH /users/me/preferences` endpoints. The worker and SCOPER skip job complete/failed emails for users who turned them off. Email footers no longer link to the nonexistent `bilbomd.als.lbl.gov` host or to the account-deletion page: job emails link to `{{url}}/settings/preferences`, account emails (sign-in codes, magic links, sign-up) drop the "Unsubscribe" link since they are always sent, and "contact support" links go to bilbomd@lbl.gov.

### Patch Changes

- Updated dependencies [c6e8f02]
  - @bilbomd/mongodb-schema@2.10.0

## 2.26.2

### Patch Changes

- afb7a97: Update npm dependencies to their latest minor and patch releases, including mongoose 9.10, MUI 9.4, React 19.3, react-router 8.4, vite 8.3, axios 1.20 and bull-board 9.10. jsdom stays on 30.0.x because vitest 4 can't handle jsdom 30.1's `FormData` internals.
- Updated dependencies [afb7a97]
  - @bilbomd/mongodb-schema@2.9.1

## 2.26.1

### Patch Changes

- 74f1f40: Three fixes from dev testing:
  - The MagickLink sign-in page now says why sign-in failed. It had checked for the error shape of the wrong HTTP library, so every failure showed "No Server Response2". "Too many attempts" (with the server's own message), an invalid or expired link, and an unreachable server each get their own message.
  - A job whose deletion is pending now shows its "Deleting" status in red, in the jobs table and on mobile cards.
  - A queue with no workers stands out: its Workers count turns red and a warning explains that its jobs will wait. SCOPER is warned about only when it's enabled. The SCOPER job form warns before you submit when no SCOPER worker is running (for signed-in users).
- 0ace80b: Share one job event stream between all of a browser's tabs. Over HTTP/1.1 a browser keeps at most 6 connections open per site across all tabs, and each open event stream holds one, so with a stream per tab a sixth BilboMD tab left no connection for anything else and hung. The tabs now elect one leader with a Web Lock; it holds the stream and rebroadcasts events over a BroadcastChannel, and another tab takes over when it closes. Logged-in tabs share one stream per user, and public job pages one per job. Browsers without Web Locks or BroadcastChannel keep a stream per tab.
- Updated dependencies [9ea1c49]
  - @bilbomd/bilbomd-types@1.8.1

## 2.26.0

### Minor Changes

- c335b0e: Add χ²free (Rambo & Tainer 2013) and volatility of ratio, Vr (Hura et al. 2013), to the FoXS fit results (beta). The backend computes both for the original model and every ensemble size from the fit curves it already serves, so existing completed jobs get them too. The UI shows a new "Fit quality" table with χ², χ²free and Vr per fit. Dmax is estimated as 3 × the Guinier Rg (there is no P(r) step yet), χ²free is the median over 1000 seeded random one-point-per-Shannon-channel subsets, and Vr uses q ≤ 0.3 Å⁻¹.
- b04d274: New jobs and MD movie progress now reach the browser without polling. The backend announces each newly submitted job (a `created` event), so the owner's job list, and every Admin's and Manager's, picks it up right away. The movie enqueuer and movie worker publish a `movies` event when movies are queued, start rendering, become ready or fail, and the job page refreshes its movies from it. While the stream is connected the job page polls movies only every 2 minutes instead of every 15 seconds.
- efe535e: The public job page now updates live. `GET /api/v1/public/jobs/:publicId/events` streams changes to that one job, using the same access rule as the public job page (an anonymous job's `public_id` or a results token). Each client may hold up to 10 of these streams open at once. The page refreshes the job, and its MD movies, which previously never refreshed, when events arrive, and while connected polls every 2 minutes instead of every 10 seconds.
- 910d809: Push job updates to the browser instead of relying on polling. The worker publishes a small "job changed" event on Redis (`JOB_EVENTS_CHANNEL`) whenever a job's status, a step, or its progress changes, throttled to about one event per second per job. The backend forwards those events to logged-in browsers over Server-Sent Events at `GET /api/v1/jobs/events`, filtered by the same access rule as the job endpoints, with a 25s heartbeat. The UI keeps one stream per tab and invalidates the changed jobs' RTK Query tags in batches, so the job page and the Jobs list refresh within a couple of seconds. While the stream is connected, pages poll only every 2 minutes as a safety net; if it drops they go back to their old intervals.

  Deleting a job no longer removes it from the list optimistically, or refetches right after the request. The request only queues the deletion, so the row shows "Deleting" with its actions disabled until the server confirms. The delete worker announces `deleted` once the document is gone, or `delete_failed` after its last attempt. The UI nginx config gets an unbuffered, uncached location for the stream.

### Patch Changes

- b029dd1: Enforce upload limits while requests stream instead of after files land on disk. All multer uploads now go through a shared `createUpload()` factory with per-file (120 MB, 2 MB for AutoRg), file-count, and field limits; oversize files return 413 and the job directory is cleaned up on any upload error. JSON/urlencoded body limits drop from 150 MB to 1 MB since uploads are multipart.

  The unauthenticated `POST /autorg` and `POST /af2pae` endpoints are now rate limited (20 requests per 10 minutes per IP, each endpoint counted separately).

  Raise the UI nginx `/api` body limit (80M → 140M) and the Helm ingress `proxy-body-size` (100m → 140m) so AlphaFold submissions with PAE files up to the 120 MB validation limit are no longer rejected by the proxies.

- Updated dependencies [a785312]
- Updated dependencies [c335b0e]
- Updated dependencies [ce062e3]
- Updated dependencies [b04d274]
- Updated dependencies [910d809]
- Updated dependencies [1e77e9e]
  - @bilbomd/bilbomd-types@1.8.0
  - @bilbomd/mongodb-schema@2.9.0

## 2.25.1

### Patch Changes

- 67949c5: Improve job title input UX across all job forms. The Title box now caps typing at 30 characters and shows a live character counter (e.g. `12/30`) that switches to the validation message once the field is touched, so users get immediate feedback instead of only discovering the limit on submit. The title input and its Yup validation were factored into a shared `TitleField` component and `titleSchema` helper, and the Classic job's inconsistent 24-character cap was normalized to 30 to match every other job type. Fixes #1010.

## 2.25.0

### Minor Changes

- fc97e4b: Display per-conformation weights beneath the Molstar viewer for multi-state ensembles. When a 2+ state ensemble is toggled visible, the viewer now shows each contributing conformation of the best-fit model with its weight (value plus a proportion bar), sourced from the MultiFoXS results already included in the job data.

  Add a "Starting Model" toggle to the Molstar viewer that overlays the original minimized input structure (rendered semi-transparent light green) independently of the ensemble selection, so users can compare the best N-state ensemble models against the starting model. The toggle only appears when a starting model is available for the job.

  Make the ensemble size selector in the Molstar viewer exclusive: exactly one ensemble is displayed at a time, so selecting a "Size N" button now hides the others (the "Show All / Hide All" button is removed).

  Add a "Color by Conformation" button to the Molstar viewer that colors each ensemble member structure a distinct color, with matching color swatches shown next to each conformation in the weights panel so color, structure, and weight line up. For jobs with a multi-member ensemble this coloring is now the default when the viewer loads. This is independent of the existing "Color by Domain" button (fixed/rigid/flexible domains from the MD constraints); the two are mutually exclusive and each toggles back to the standard per-structure coloring.

## 2.24.0

### Minor Changes

- b337546: Add a dimensionless Kratky plot to the FoXS analysis panel. autorg.py now emits i0, rg_exact, r2, and qrg bounds alongside the existing Rg values; the backend attaches the Guinier fit (Rg, I0, fit window) to FoXS analysis responses, computing it on demand via autorg.py and caching the result as autorg.json in the job directory so existing completed jobs benefit without reprocessing. The UI renders a dimensionless Kratky chart ((qRg)²·I(q)/I(0) vs qRg) below the I(q) plots, overlaying the experimental curve with the original model and ensemble model curves, with reference crosshairs at the globular peak position (√3, 1.104).

### Patch Changes

- Updated dependencies [b337546]
  - @bilbomd/bilbomd-types@1.7.0

## 2.23.1

### Patch Changes

- 98f6cef: Update bullmq to v6 and ioredis to v6.

  Both are major bumps. Almost no source changes were required — the APIs removed
  in bullmq v6 (legacy repeatable jobs, `Queue#client`/`Worker#blockingClient`,
  `Job#discard()`, the `debounce` option) are not used here, and the calls that
  did change semantics were already compatible: `Worker#resume()` is now async
  and was already awaited in `worker.ts` and `workerControl.ts`.

  The one user-visible change: bullmq v6 removes the `paused` job state, so
  `Queue#getJobCounts()` no longer returns a `paused` count. The admin Queue
  Overview grid had a "Paused" column bound to it, which would have rendered
  blank, so the column and its now-dead type field are removed. Queue-level pause
  state is unaffected — it still comes from `isPaused` and its toggle control.

  ioredis v6 negotiates RESP3 by default but keeps `replyMapping: "legacy"`, so
  reply shapes remain v5-compatible; the existing `RedisOptions` need no
  `protocol: 2` override. `@bull-board` 8.6.1 already declares
  `bullmq: "^5.79.2 || ^6.0.0"`.

## 2.23.0

### Minor Changes

- 37521ef: Improve UI for mobile devices (#967, part 4: de-breaking pass). All job forms (Classic, Auto, AF, OF3, SANS, Scoper, Multi, resubmit variants, PAE Jiffy) replace hardcoded 520px/400px widths with fluid max-widths, title rows and AF/OF3 entity rows wrap on small screens, and the Help page stacks its pipelines section, scroll-contains its tabs, and wraps the BibTeX block. The inp Jiffy and PAE Jiffy nav items are hidden from the mobile drawer (still available on desktop and by URL). Every page now renders with zero horizontal overflow at phone widths; desktop rendering is unchanged.
- 37521ef: Improve UI for mobile devices (#967, part 2: jobs list). Below the md breakpoint the jobs DataGrid is replaced by a tappable status card list: each card shows a color-coded status chip, title, pipeline/engine/relative-time metadata, and a progress bar for running jobs. Active jobs sort first and tapping a card opens the job detail page. Also fixes the mobile hamburger button to toggle (not just open) the nav drawer. The BullMQ status panel wraps its queue stats instead of overflowing on narrow screens, with compact count chips below the sm breakpoint so all three stats fit on one line on real phones (e.g. iPhone 15 Pro at 393px). Desktop keeps the full DataGrid.
- 37521ef: Improve UI for mobile devices (#967, part 5: public/anonymous results page). The public job status page (`/results/:publicId`) now fits phone screens: the Public Job ID and Results Permalink rows wrap with ellipsized copyable chips, the Progress row wraps instead of crushing the progress bar, and the Analysis tabs scroll when they don't fit. The SAXS feedback chart (Chi²/Residuals vs. Q ranges) is now responsive via ResponsiveContainer instead of a fixed 600px width, movie gallery cards truncate long titles instead of pushing the Download button out of the card, and all three layout footers wrap on narrow screens (fixing the "GitHub" link rendering one letter per line). The job metadata (job type, MD engine, submitted date, public ID, permalink) is now presented as an aligned key-value list with a compact date format instead of a row of outlined chips. Desktop rendering is otherwise unchanged.
- 37521ef: Improve UI for mobile devices (#967, part 1: layout shell). The sidebar now collapses into a hamburger-menu drawer below the md breakpoint, shared between MainLayout and AnonLayout via a new NavDrawer component. Headers adapt on small screens (compact logo, icon-only dark-mode toggle, hidden version/username badges) and the main content area gains overflow guards so wide pages no longer break the layout. Desktop layout is unchanged.
- 37521ef: Improve UI for mobile devices (#967, part 3: single job page). FoXS analysis charts (Classic and Scoper) stack full-width below the md breakpoint instead of being crushed into half-width columns, and the ensemble model table no longer overflows. The Molstar viewer shrinks to 420px tall on small screens and gains a tap-to-enable overlay so its canvas no longer hijacks page scrolling on touch devices (also applies to the public results page). The separate Nav/Back panel is replaced by a back arrow inline with the job title (desktop and mobile). The Steps and Details accordions are decrowded: step chips keep their full labels with messages wrapping beneath, detail rows wrap instead of overflowing, and the UUID chip ellipsizes so its copy button stays reachable.

### Patch Changes

- Updated dependencies [9ae70fe]
  - @bilbomd/mongodb-schema@2.8.0

## 2.22.3

### Patch Changes

- aaea286: Fix Chi² / C1 / C2 values being hidden behind the residual trace on the "Chi² residuals" plots (#971). The values now render as a larger, theme-aware header line above the plot instead of as fixed-position SVG text inside the plot area. The ensemble/multi-state plot gains a matching row of colour-keyed Chi² chips for each visible ensemble, and the ensemble results table uses a larger font.
- ceda104: Update all non-major pnpm dependencies. Notable runtime bumps: mongoose 9.8.1 → 9.9.2, nodemailer 9.0.3 → 9.0.5, redis 6.1.0 → 6.2.1, express-rate-limit 8.6.1 → 8.6.2, openid-client 6.8.4 → 6.8.5, @bull-board 8.4.0 → 8.6.1, and MUI 9.2.0 → 9.3.1. Tooling bumps include vite 8.1.5 → 8.2.1, turbo 2.10.7 → 2.10.10 and typescript-eslint 8.65.0 → 8.67.0. No source changes were required.
- Updated dependencies [ceda104]
  - @bilbomd/mongodb-schema@2.7.6

## 2.22.2

### Patch Changes

- 27739a6: Update dependencies to their latest compatible versions (bullmq 5.81.3, ioredis 5.11.1, mongoose 9.8.1, axios 1.19.0, @bull-board 8.4.0, @mui/x-data-grid 9.10.1, molstar 5.11.0, react 19.2.8, react-router 8.3.0, recharts 3.10.1, vite 8.1.5, eslint 10.8.0, typescript-eslint 8.65.0, prettier 3.9.6, turbo 2.10.7, and others).

  Major upgrades: connect-redis 10 (only breaking change is dropping Node 18/20 support; the store API is unchanged), jsdom 30 and @testing-library/jest-dom 7 (both test-only).

  ioredis is pinned to exact 5.11.1 to match the exact version required by bullmq 5.81.3. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

  Removed react-dropzone from @bilbomd/ui — it was declared but never imported anywhere in the source or the built bundle.

  Fixed the HeaderBox style assertion: jsdom 30 resolves `rem` to absolute px in `getComputedStyle` (jsdom 29 did not), so the expected padding is now `16px 8px` rather than `16px 0.5rem`.

- Updated dependencies [27739a6]
  - @bilbomd/mongodb-schema@2.7.5

## 2.22.1

### Patch Changes

- e04ad77: Update dependencies to their latest compatible versions (bullmq 5.79.3, mongoose 9.7.4, nodemailer 9.0.3, @bull-board 8.1.2, redis 6.1.0, MUI 9.2.0, @mui/x-data-grid 9.8.0, react-router 8.2.0, recharts 3.9.2, vite 8.1.4, vitest 4.1.10, eslint 10.6.0, typescript-eslint 8.63.0, prettier 3.9.5, turbo 2.10.4, and others).

  ioredis is pinned to 5.10.1 to match the exact version required by bullmq. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

- Updated dependencies [e04ad77]
  - @bilbomd/mongodb-schema@2.7.4

## 2.22.0

### Minor Changes

- 6f514cb: Show the Superfacility API token expiration live instead of from a hand-maintained value. The backend adds an authenticated `/sfapi/account/clients` endpoint that reads the configured client's `expiresAt` directly from NERSC, and the UI TokenExpirationChip now sources its date from that endpoint. The static `SFAPI_TOKEN_EXPIRES` config value (and the `sfapi.token_expires` Helm value / configmap entry) is removed, so the expiration display can no longer drift out of date.

### Patch Changes

- 4ed54e3: Remove vestigial `VITE_*` configuration that was never read at runtime. Deletes the unused `apps/ui/.env`, the dead `bilbomd-ui-config` ConfigMap and its `envFrom` mount in the UI deployment, and the stale `VITE_BILBOMD_BACKEND_PORT` type declaration. Runtime UI configuration (including the Superfacility token expiry) flows through the backend `/configs` endpoint, not these build-time variables.

## 2.21.5

### Patch Changes

- cd7b271: Update Node.js to 26.4.0 and bump dependencies to latest (axios, mongoose, @mui/material, @mui/system, recharts, vite, @vitejs/plugin-react, globals, typescript-eslint). ioredis remains pinned to 5.10.1 to match bullmq's exact requirement.
- Updated dependencies [cd7b271]
  - @bilbomd/mongodb-schema@2.7.3

## 2.21.4

### Patch Changes

- 538d4f7: Fix Admin "Edit User" failing with "Invalid username format" when changing a user's roles. The backend no longer requires (or changes) the username on update — admins edit roles, active status, and email only. The username is now shown read-only in the form. Added real client-side validation (valid email, at least one role) and a friendly duplicate-email check on the backend.

## 2.21.3

### Patch Changes

- e81b638: Fix the `Prefetch` component so it dispatches into the real app store via `useAppDispatch` instead of creating a throw-away store with `setupStore()`. Previously every prefetch request went out without an Authorization header (the throw-away store had no auth state) and silently 401'd, so the component did no useful caching. Also skip prefetching the user list for non-Manager/Admin users since they can't view it.

  Close backend authorization gaps on the `/users` routes. Administrative endpoints (`GET /users`, `PATCH /users`, `GET /users/:id`, `DELETE /users/:id`) now require the Manager/Admin role via `verifyRoles` — previously any authenticated user could list all users, edit arbitrary users (including escalating their own roles to Admin), or delete users. Self-service endpoints (`DELETE /users/delete-user-by-username/:username`, `POST /users/change-email`, `/verify-otp`, `/resend-otp`) now enforce account ownership via a new `verifyAccountOwnership` middleware, so callers can only act on their own account.

## 2.21.2

### Patch Changes

- 6284830: Update dependencies to latest: bullmq, mongoose, nodemailer, uuid, @bull-board/\*, @mui/x-data-grid, react-router 8, and root tooling (@types/node 26, lint-staged). Pin ioredis to 5.10.1 to match the version bundled with bullmq and avoid duplicate-package type conflicts.
- Updated dependencies [6284830]
  - @bilbomd/mongodb-schema@2.7.2

## 2.21.1

### Patch Changes

- 3d05507: Fix the UI nginx clobbering `X-Forwarded-Proto` so `Secure` session cookies work behind a TLS-terminating proxy. The inner nginx listens on :80 and previously forwarded `X-Forwarded-Proto: $scheme` (always `http`), so the backend saw `req.secure === false` and express-session silently dropped the `Secure` `bilbomd-session` cookie — breaking the cookie-based auth used for MD movie/poster streaming on HTTPS deployments (beamline via Cloudflare and NERSC/SPIN via the nginx ingress). nginx now preserves the real upstream protocol (falling back to `$scheme` for direct/local HTTP), so `Secure` cookies can be used without the `COOKIE_SECURE=false` workaround. See issue #911.

## 2.21.0

### Minor Changes

- 3f1f331: Enrich the admin analytics overview: move the pipeline pie chart into the "Usage per pipeline" card with a color-coded chip legend, add a "Jobs by status" donut, and add an "Overall success rate" card derived from the summary counts. Extract reusable PipelinePie and BreakdownCard components.

### Patch Changes

- f8ad484: Admin dashboard cleanup: remove the deprecated "BilboMD Job Statistics" panel and the legacy `/stats` endpoint (which relied on inaccurate denormalized user counters). Recreate the jobs-by-type pie chart in the Analytics section backed by accurate aggregation of the jobs collection, and add an all-time "Total Submitted" KPI sourced from the usage-event log.
- 7daa4c7: Update dependencies: form-data 4.0.6 (CVE fix), nodemailer 9.0.1, bullmq 5.78.1, axios 1.18.0, MUI 9.1.1/x-data-grid 9.5.0, react-router 7.18.0, molstar 5.10.1, multer 2.2.0. ioredis remains pinned at 5.10.1 per bullmq requirement.

## 2.20.4

### Patch Changes

- c2ba6c5: Update npm dependencies to latest versions (axios, bullmq, morgan, concurrently, @mui/x-data-grid, react, react-dom, react-router, vite, vitest, typescript-eslint, and related). ioredis intentionally held at 5.10.1 for BullMQ compatibility.
- 6e4baf7: Auto job forms: warn when an uploaded PDB/CIF structure has an all-zero B-factor (pLDDT) column. The non-blocking warning explains that AlphaFold3-style PAE JSON will let BilboMD recover pLDDT automatically, and otherwise no rigid bodies will be defined. Applies to both the new and resubmit auto-job forms.

## 2.20.3

### Patch Changes

- 005482b: Update dependencies to latest within range: bullmq, mongoose, nodemailer, date-fns, react-router, type-fest, eslint, lint-staged, and turbo. ioredis intentionally kept pinned at 5.10.1 to match BullMQ's exact ioredis dependency.
- Updated dependencies [005482b]
  - @bilbomd/mongodb-schema@2.7.1

## 2.20.2

### Patch Changes

- 8d28405: Clean up unguarded `console.*` calls in the UI (#851). Removed stray debugging
  `console.log` statements and dead commented-out console lines, and routed genuine
  diagnostics through a new `utils/logger` abstraction whose `log`/`debug`/`info`
  are no-ops in production builds while `warn`/`error` still surface. Added a
  `no-console` ESLint rule (with a test-file exception) to prevent regressions.
- f3cfd32: Fix usePersist hook crashing on corrupted localStorage data. The hook now safely falls back to `false` when the stored `persist` value is not valid JSON, instead of throwing a SyntaxError during render.

## 2.20.1

### Patch Changes

- 93f907f: Warn users on the Classic job form when the chosen Rg Max is more than 2× the measured Rg. Targets far above the measured Rg can cause numerical instability that crashes the MD simulation. The non-blocking warning shows the ratio, the AutoRg-suggested value, and a recommended Rg Max.

## 2.20.0

### Minor Changes

- 97529b6: Add `ORCID_AUTH_ENABLED` feature flag (default `false`) that gates the ORCID OAuth login flow. When disabled, the backend does not register the `/api/v1/auth/orcid/*` routes and skips OIDC discovery on startup, and the UI `/login` page redirects to `/magicklink`. ORCID will stay disabled in production until the hardening work tracked in issue #817 is complete.
- e2d4125: ORCID data hygiene & UX (PR 3 of issue #817). Separates the internal `username` (an opaque, URL-safe identifier) from the human-readable `displayName`, removes dead OAuth-token storage, and aligns the sign-in UI with ORCID's official branding guidelines.

  **Option A: separate internal ID from display label**
  - ORCID accounts now get an opaque `username = orcid-${orcidId}` (e.g., `orcid-0000-0002-1234-5678`). Deterministic, unique by construction, URL-safe, and decoupled from any human name.
  - New backend helper `userDisplayName()` derives a display label from `firstName + lastName`, falling back to `username` for legacy users with no name fields populated.
  - Access-token JWT payload now includes a `displayName` claim, computed at sign time. The UI `useAuth` hook exposes it; legacy tokens without the claim fall back to `username`.
  - UI display sites (`Breadcrumbs`, `Settings` → `UserAvatar`) now show `displayName` instead of `username`. URL routes, job-ownership filters, and admin-edit forms still use `username`.
  - Admin-edit username regex relaxed from `[a-zA-Z0-9_]+` to `[a-zA-Z0-9_-]+` so ORCID-derived usernames pass validation.

  **H3: stop persisting ORCID access/refresh tokens**
  - Dropped `accessToken`, `refreshToken`, `tokenType`, `scope`, and `expiresIn` from the User schema `oauth[]` subdocument and from the OAuth session profile. We never call ORCID APIs on the user's behalf after sign-in, so persisting the bearer token only enlarged the blast radius if the database were leaked. Existing data on old user docs is harmless and will fall off on next login.

  **H4: confirmation page becomes read-only**
  - `OrcidConfirmation` is no longer a misleading editable form — Formik + Yup + `TextField` are gone. Replaced with read-only display rows that surface First Name, Last Name, Email, ORCID iD, the derived BilboMD display name, and the opaque BilboMD account ID. Clicking "Confirm and Continue" calls finalize with an empty body (the backend has always trusted the session profile, not the request body).

  **L4: branding text**
  - `Login.tsx` heading and button updated from "Sign in with ORCID" to "Sign in with ORCID iD" per ORCID's official sign-in guidelines.

  **L5: ORCID brand asset**
  - The existing `apps/ui/src/assets/orcid.png` is the ORCID wordmark. ORCID's sign-in guidelines call for the circular green iD icon on sign-in buttons; the wordmark is for "about" contexts. Flagged for replacement before the production-credential review demo.

### Patch Changes

- 5c15d8a: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).
- 5c15d8a: Enable `noUncheckedIndexedAccess` TypeScript compiler option in apps/ui.

  Array and object index access now returns `T | undefined` instead of `T`, catching potential out-of-bounds access at compile time. Fixed 175 type errors across 35 files by adding non-null assertions on bounds-checked loops, typed constant tuples, and explicit `??` fallbacks where undefined is a real possibility.

- b94577a: Security hardening for the ORCID OAuth login flow (PR 2 of issue #817).
  - **Account-takeover guard.** The callback and the finalize endpoints now both refuse to issue JWTs when the verified ORCID email matches an existing BilboMD account that is not already linked to this ORCID iD. Users are redirected to `/auth/orcid-error?reason=email_already_registered` and pointed at a BilboMD administrator to link their account. Previously the flow would silently sign the user in as the pre-existing (e.g., legacy magic-link) account.
  - **Require a primary, verified ORCID email.** The email-selection fallback that accepted any verified email — and then any email at all — has been removed. If an ORCID profile has no `primary && verified` email, the user is redirected to `/auth/orcid-error?reason=no_primary_verified` with instructions to update their ORCID profile. Closes the related "Pending status" dead code in the finalize handler.
  - **Verify the ID token and check the nonce.** The hand-rolled axios `POST /oauth/token` is replaced with `openid-client.authorizationCodeGrant`, which validates the ID-token signature against the discovered JWKS, the `iss`/`aud` claims, the `nonce` (matched to the cookie set in `handleOrcidLogin`), and the `state`. Identity claims (`sub`, `given_name`, `family_name`, `name`) now come from the verified ID token rather than from a separate unauthenticated API call. The Public-API call is kept only for the email (not returned by the `openid` scope).
  - **Tighten state/nonce cookies.** `handleOrcidLogin` cookies switched from `SameSite=None` to `SameSite=Lax` (ORCID redirects back to the same origin) and gained a 5-minute `maxAge` so abandoned sign-in flows cannot leave state behind.
  - **Friendlier error page.** `OrcidError.tsx` now renders human-readable explanations for `no_primary_verified`, `email_already_registered`, `token_exchange`, `missing_id_token`, `userinfo_fetch`, `finalize`, and `session` reasons.

- 6f17ac5: Display a warning alert on the single job page and public job page when MD ran on CPU due to CUDA being unavailable.
- Updated dependencies [e2d4125]
  - @bilbomd/mongodb-schema@2.7.0

## 2.19.2

### Patch Changes

- 29200d1: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).

## 2.19.1

### Patch Changes

- a5da1c8: Hide BilboMD OF3 nav item and Queued column when deployed to NERSC. Queue Time is shown instead of Queued on NERSC.

## 2.19.0

### Minor Changes

- c1e6adb: Split job timing into separate Queued and Runtime columns. Runtime now shows time from when processing started (time_started) to completion, excluding queue wait. The new Queued column shows time from submission until processing began (or until now for pending/submitted jobs).

### Patch Changes

- 844bd2d: Replace print() with Python logging in all OpenMM scripts, add a post-minimization energy gate, and surface OpenMM stderr errors to the UI job status pages.

  All OpenMM Python scripts (minimize.py, heat.py, md.py, plot_rgyrs.py and all utils) now use a shared `utils/logger.py` logger. INFO-level output goes to stdout (visible as `[step][stdout]` in worker logs); WARNING and ERROR go to stderr (`[step][stderr]`), matching the log levels already applied by the Node.js worker.

  A post-minimization energy gate in minimize.py checks potential energy after `minimizeEnergy()` completes and exits with code 1 if the value is NaN/Inf or exceeds 1,000,000 kJ/mol — catching severe atom-clash failures at the correct step rather than as an opaque NaN crash during heating.

  The heating loop in heat.py now reports potential energy alongside temperature at each 1000-step checkpoint and includes NaN position detection with an early abort.

  A pre-minimization clash detection step (clash_check.py) was added to identify severe atom overlaps before minimization begins.

  The UI (SingleJobPage and PublicJobPage) now displays the stderr error message from the failed step in the job failure alert, giving users actionable feedback instead of a generic error message.

## 2.18.0

### Minor Changes

- c302402: Add CIF file support to the BilboMD SANS job form. Users can now upload _.cif (mmCIF) structure files in addition to _.pdb files, matching the capability of other BilboMD pipeline forms.

### Patch Changes

- 73c535c: Fix OF3 pipeline issues and add Jobs runtime column.
  - Correct the OpenFold3 GitHub link in the OF3 job form instructions to point to the right repository (aqlaboratory/openfold-3)
  - Add "Experimental - Please report problems to Scott" label to the OF3 job form header
  - Fix 404 error on the OF3 "Download Example Data" button by wiring up the missing backend route and handler
  - Add a Runtime column to the Jobs table showing wall-clock duration from submission to completion for all job types (live for running jobs)

## 2.17.0

### Minor Changes

- d48216a: Replace all static PNG pipeline schematics with inline SVG React components. The SVGs scale cleanly at any resolution, respond to MUI dark/light theme automatically, and eliminate the need for separate dark-mode PNG files. Pipelines covered: AF + OpenMM, AF + CHARMM, Classic PDB + OpenMM, Classic PDB + CHARMM, Classic CRD/PSF, Auto + OpenMM, Auto + CHARMM, OpenFold3, and SANS.

## 2.16.2

### Patch Changes

- 6502a18: Fix OF3 "Load Example Data" to populate the correct protein-DNA complex example: a 203-aa protein plus two 24-nt DNA strands, matching the actual files in `example-data/of3/`. Previously a different, unrelated 823-aa single-protein sequence was hard-coded.

## 2.16.1

### Patch Changes

- 3ae2172: Fix Color by Domain preset in Molstar viewer for Classic CRD jobs.

  Two-phase component creation prevents "Could not find node" errors when coloring ensemble structures. Also stores `md_constraints` in MongoDB for Classic CRD jobs so the domain-coloring preset has the constraint data it needs.

## 2.16.0

### Minor Changes

- 6a693d2: Fix DNA representation consistency in Molstar viewer and add domain-based coloring.
  - #768: DNA now renders consistently as cartoon (tube/slab) for both CHARMM and OpenMM pipelines. The fix uses a residue-name-based selection that recognises standard PDB names (DA, DT, DG, DC) and CHARMM names (ADE, GUA, CYT, THY) explicitly.
  - #769: Add "Color by Domain" toggle button above the Molstar viewport. When active, fixed-body regions are colored blue and rigid-body regions orange, matching the PyMol movie scheme; flexible linkers retain the default chain coloring. The button appears whenever MD constraint data is available, independent of ensemble count.

### Patch Changes

- ab9a1dd: Update BilboMD citation to the published NAR 2026 paper. Worker README files now include the new citation and a BibTeX entry. UI pages (Home, About, Help, Acknowledgments) now show a copyable BibTeX block alongside the citation.
- Updated dependencies [6a693d2]
  - @bilbomd/bilbomd-types@1.6.1

## 2.15.2

### Patch Changes

- 9c48e1a: Fix NaN SVG errors in scoper job FoXS chart. Guard against NaN/Infinity error values in residuals calculation and handle fewer than 2 FoXS entries gracefully.

## 2.15.1

### Patch Changes

- 5922e9d: Allow admins to delete jobs stuck in Running or Submitted state. A warning is shown in the confirmation dialog explaining that the underlying simulation process may continue running.
- 655c59b: Fix OF3 job type display and add Rg/conformations to all MD pipelines. Corrects "Unknown Job Type" for OF3 jobs, fixes a runtime error when rendering OF3 job details, and makes the sans, alphafold, and of3 handlers consistent with pdb/crd/auto by showing Number of MD Runs, Rg values, and Number of conformations.
- Updated dependencies [d82f306]
  - @bilbomd/mongodb-schema@2.6.1

## 2.15.0

### Minor Changes

- c2137eb: Add BilboMD OF3 pipeline using OpenFold3 for structure prediction.

  OpenFold3 replaces ColabFold as the structure predictor and supports Protein,
  DNA, and RNA chains simultaneously. The downstream OpenMM MD + FoXS + MultiFoXS
  pipeline is identical to BilboMD AF. Input is a JSON query file; the best sample
  is selected by `sample_ranking_score` from OpenFold3 confidence outputs.

### Patch Changes

- b9c8a64: Update all npm/pnpm dependencies to latest versions within semver ranges.

  Notable updates: mongoose 9.4→9.6, molstar 5.8→5.9, react-router 7.14→7.15, vite 8.0.7→8.0.11, bullmq 5.73→5.76, msw 2.13→2.14, MUI 9.0.0→9.0.1, react/react-dom 19.2.5→19.2.6.

- Updated dependencies [c2137eb]
  - @bilbomd/bilbomd-types@1.6.0
  - @bilbomd/mongodb-schema@2.6.0

## 2.14.6

### Patch Changes

- 6ca5249: Harden Docker Compose deployments: remove Docker socket mount from worker, add no-new-privileges to all services, set read_only root filesystem on worker containers with /tmp tmpfs, and drop all Linux capabilities from worker. Addresses F-7 pen test finding (Docker socket privilege escalation).
- b41b107: Add custom seccomp profile blocking AF_ALG sockets (CVE-2026-31431) and other dangerous syscalls not needed by BilboMD containers. Profile applied to all services in all Docker Compose environments. Addresses F-6 pen test finding.
- be7f034: Strip all SUID/SGID bits from container filesystems before dropping to non-root user. Added to backend, ui, worker-base, worker, scoper-base, and scoper Dockerfiles. Addresses F-6 pen test finding (SUID binary privilege escalation).
- e1cead2: Add CHARMM keyword allowlist to frontend const.inp validation. Dangerous directives like `system`, `open`, and `read` are now rejected client-side before upload, giving immediate feedback and layering the defence already present on the backend.
- Updated dependencies [24b6dc2]
  - @bilbomd/mongodb-schema@2.5.5

## 2.14.5

### Patch Changes

- a5fd493: Add PDB preparation step (strip waters and ions) to SANS OpenMM pipeline. Rename strip_ions.py → prep_pdb.py and runStripIons → runPrepPdb for accuracy — the script has always removed both HOH waters and metal/polyatomic ions.

  Add GAFF2/metal cofactor alerts to the SANS new job form, matching the behaviour already present on the Classic PDB and Auto forms.

## 2.14.4

### Patch Changes

- f2032ce: Fix stuck step message on job pages and add adaptive polling. Step messages now reflect the currently Running step instead of relying on iteration order, which caused stale messages from earlier completed steps to persist. SingleJobPage now polls at 10s while a job is Running, stops polling on terminal states, and falls back to 30s for other states.

## 2.14.3

### Patch Changes

- 964095e: Surface step progress messages on the public job page. The FoXS step now writes periodic progress text (e.g. "FoXS: 1800/3600 (50%)") to the MongoDB step message alongside the BullMQ update. The public job API now includes steps data, and the public job progress box displays the latest step message below the progress bar.
- Updated dependencies [964095e]
  - @bilbomd/bilbomd-types@1.5.4

## 2.14.2

### Patch Changes

- b5d24dd: Improve error message on failed job page: logged-in users see their job UUID for support reference; anonymous users see a prompt to create an account for personalized support.
- 04bd25d: Add Molstar viewer support for SANS jobs.

  Worker: fix SANS ensemble PDB files to use proper MODEL N / ENDMDL formatting so Molstar can load each conformation as a separate assembly. Populate results.sans.ensembles in MongoDB after each SANS job completes.

  UI: enable the Molstar viewer for completed SANS jobs in SingleJobPage. Viewer.tsx now routes SANS jobs through the same ensemble loading path as classic/auto/alphafold jobs.

## 2.14.1

### Patch Changes

- ff2b1f4: Fix MD movies not appearing without manual page refresh for SANS and OpenMM jobs by using RTK Query's built-in pollingInterval instead of a broken manual setInterval.

## 2.14.0

### Minor Changes

- c764232: Enforce engine-driven input mode across all job forms. Classic form: MD engine selection now drives input format (CHARMM requires CRD/PSF from CHARMM-GUI, OpenMM accepts PDB/CIF). Auto, AlphaFold, and SANS forms: CHARMM engine option hidden, defaulting to OpenMM. Prevents PDB-to-CRD/PSF conversion failures with non-standard residues. Metal cofactor warning now suggests CHARMM-GUI with inline link button. Fix Classic form regressions: Conformations per Rg defaults to 600 for OpenMM, auto-Rg validation no longer requires manual field interaction. Fix Help page pipeline schematic images for dark mode support.

### Patch Changes

- 26b85b8: Update BilboMD citation to the published NAR 2026 paper. Replaces the Pelikan et al. 2009 Gen Physiol Biophys reference with Classen et al. 2026 Nucleic Acids Research (doi: 10.1093/nar/gkag377) across the Home, About, Help, and Acknowledgments pages.

## 2.13.1

### Patch Changes

- d0504b0: Fix UI cofactor alerts to reflect GAFF2 support for organic small molecules. Split STRIPPABLE_COFACTORS into GAFF_COFACTORS (organic, now parameterized via GAFF2) and METAL_COFACTORS (heme/porphyrins, still removed). FAD and similar molecules now show a blue info alert instead of a yellow warning.
- cde25c7: Fix Molstar viewer not showing glycans, cofactors, and ions on initial load. Apply StructurePreset to all ensemble structures and add branched entity support to display presets.
- Updated dependencies [d0504b0]
  - @bilbomd/bilbomd-types@1.5.3

## 2.13.0

### Minor Changes

- d2e967c: Upgrade MUI core packages to v9 and MUI X Data Grid to v9. Migrate system props (`alignItems`, `justifyContent`, `direction`, `display`, `mt`, `mb`, `mx`, `fontWeight`, `textAlign`, etc.) to `sx` prop across 41 components. Update deprecated icon imports (`Outline` → `Outlined`). Migrate `MenuProps.PaperProps` to `slotProps.paper`. Remove legacy `@emotion/core` dependency.

## 2.12.0

### Minor Changes

- e99111b: Add admin-only BullMQ dashboard access. Admins can now open the bull-board queue dashboard via a new sidebar link. Protected by nginx auth_request using the session cookie, so no unauthenticated access is possible.

### Patch Changes

- 57f8495: Bump non-major npm dependencies (bullmq, vite, vitest, react-router, openid-client, prettier, typescript, and others).
- Updated dependencies [57f8495]
  - @bilbomd/bilbomd-types@1.5.2
  - @bilbomd/mongodb-schema@2.5.4

## 2.11.3

### Patch Changes

- Updated dependencies [e24f1c6]
  - @bilbomd/mongodb-schema@2.5.3

## 2.11.2

### Patch Changes

- 54ad7a0: Fix NaN crash in Scoper FoXS plots by guarding against zero error values in residual calculation and empty/non-finite domain values in Y-axis — mirrors the same fix applied to FoXSAnalysis in #573.

## 2.11.1

### Patch Changes

- bf1837b: Replace npm-run-all with pnpm && chaining in all build scripts. Removes an unnecessary dependency that called npm run internally rather than pnpm run.

## 2.11.0

### Minor Changes

- afa3f90: Enhance SAXS Data Preview plot with green Guinier region and low-SNR warning bands. The Guinier fit region is now highlighted in green, and any q-ranges where σ(q) > I(q) (SNR < 1) are highlighted in red so users can see at a glance which portions of their experimental data may be unreliable.

## 2.10.1

### Patch Changes

- f01ad72: Fix FoXS plot visual break caused by low-SNR data points (#572).
  - Filter data points where error ≥ intensity (SNR < 1) before plotting; these
    points produce negative lower error-bar bounds that break log-scale rendering
  - Display a count of hidden low-SNR points as a caption below the chart title
  - Add Recharts ErrorBar to the experimental-intensity line so data uncertainty
    is visible for the remaining points
  - Replace `domain={['auto','auto']}` on log-scale Y-axes with an explicit
    floor-of-log10 domain function to prevent Recharts auto-domain artifacts
  - Add `hasSaxsQualityIssues()` to ValidationFunctions for future per-form
    data-quality warnings (infrastructure only; per-form integration is a
    follow-up task)

## 2.10.0

### Minor Changes

- ba1931f: Add SAXS curve preview with Guinier region highlight to the Classic job submission form.

### Patch Changes

- 3a11ee6: Show KGSRNA in the Engine column for Scoper jobs in the Jobs table.

## 2.9.1

### Patch Changes

- a392327: Fix Molstar viewer not displaying Mg2+ ions for Scoper job results. Apply StructurePreset for Scoper structures so the polymer (cartoon) and ions (spacefill) are both rendered correctly.
- e182790: Show KGSRNA instead of CHARMM as the MD Engine for Scoper jobs in the job details panel.
- 7d8ebdc: Update all npm dependencies to latest minor/patch versions. Includes axios 1.15, bullmq 5.73.1, @bull-board 6.21, nodemailer 8.0.5, react 19.2.5, vite 8.0.7, vitest 4.1.3, turbo 2.9.5, and MUI 7.3.10.
- Updated dependencies [82d0bf4]
  - @bilbomd/mongodb-schema@2.5.2
  - @bilbomd/bilbomd-types@1.5.1

## 2.9.0

### Minor Changes

- f3ca090: Add support for mmCIF (.cif) file uploads in Classic/pdb and Auto job types.

  Users can now upload AlphaFold 3 (or any standard mmCIF) files directly into BilboMD without manual conversion. The frontend and backend validate chain IDs and residue names from the `_atom_site` loop block using the same `SUPPORTED_PDB_RESIDUES` allowlist used for PDB validation. The worker converts CIF to PDB at pipeline start using biopython before CHARMM or OpenMM processing.

### Patch Changes

- d936a9e: Reject PDB files containing multiple MODEL/ENDMDL records on form submission. Affects Classic, Auto, and SANS job forms.
- Updated dependencies [f3ca090]
  - @bilbomd/bilbomd-types@1.5.0

## 2.8.2

### Patch Changes

- d9a702d: Update all dependencies. Patch/minor bumps across the board: bullmq, dotenv, mongoose, eslint, molstar, react-router, msw, vite, sass-embedded, @types/node, turbo. Bump @types/nodemailer from ^7 to ^8 to match the already-upgraded nodemailer v8 runtime.
- Updated dependencies [d9a702d]
  - @bilbomd/mongodb-schema@2.5.1

## 2.8.1

### Patch Changes

- eeb1eed: Fix Dependabot PRs failing CI due to pnpm frozen lockfile mismatch. CI now skips --frozen-lockfile when the PR author is dependabot[bot].
- fc1be50: Move the supported PDB residue list to a single constant (`SUPPORTED_PDB_RESIDUES`) in `@bilbomd/bilbomd-types`, shared by both the backend validator and the frontend `hasAllowedResiduesOnly` check. Eliminates the risk of the two lists diverging silently. Also adds common ions (MG, CA, ZN, etc.) and HSD to the allowed set, and adds the missing `pdbCheck()` to the Auto job form schema.
- Updated dependencies [fc1be50]
  - @bilbomd/bilbomd-types@1.4.1

## 2.8.0

### Minor Changes

- 408a810: Add toggle buttons to show/hide ensemble structures in the Molstar viewer. A dedicated panel above the 3D canvas renders one button per ensemble size (e.g. "Size 1", "Size 2", "Size 3"), allowing users to independently show or hide each ensemble. Closes #251.
- 474cef7: Add results_ready flag to track results packaging outcome independently of job status.

  Jobs that complete all MD science steps but fail during final tar.gz creation now remain
  Completed rather than Failed. A new results_ready boolean field (false by default) is set
  to true only after a successful archive is created, making the packaging outcome observable.

  The UI disables the Download Results button and shows a warning when results_ready is false,
  and surfaces download errors to the user via an Alert instead of silently logging to console.

### Patch Changes

- ada4522: Remove eslint-plugin-react dependency. With the automatic JSX transform (`react-jsx`) and TypeScript, the plugin's rules are unnecessary — the two rules it provided (`react/react-in-jsx-scope`, `react/prop-types`) were already disabled. Hook linting is retained via eslint-plugin-react-hooks.
- Updated dependencies [474cef7]
  - @bilbomd/mongodb-schema@2.5.0
  - @bilbomd/bilbomd-types@1.4.0

## 2.7.1

### Patch Changes

- f7f8268: Fix React error #130 caused by Vite 8/Rolldown auto-splitting vendor deps into 130+ micro-chunks, producing broken cross-chunk default export resolution. Restored a correct pnpm-aware `manualChunks` implementation that consolidates all vendor deps into a stable `vendor` chunk and isolates the 3 MB Molstar library into its own `vendor-molstar` chunk. MolstarViewer is lazily imported in SingleJobPage and PublicJobPage to ensure it loads on demand.
- cd8cdb8: Fix two Vite build warnings: replace vite-tsconfig-paths plugin with Vite's native resolve.tsconfigPaths option, and convert About component to lazy import in AnonRoutes to resolve ineffective dynamic import warning.
- 6e67e04: Resolve react-refresh lint warning in FoXSEnsembleCharts component.
- 1e4e745: Remove broken manualChunks configuration and let Vite 8 handle automatic code splitting. The previous manualChunks function collapsed all pnpm dependencies into a single 4.7MB chunk; automatic splitting now correctly defers the large Molstar library to a lazy chunk loaded only when viewing job results.

## 2.7.0

### Minor Changes

- 0537640: Upgrade major npm dependencies: TypeScript 6.0, Vite 8, @vitejs/plugin-react 6, jsdom 29, @types/supertest 7.
  - Update `vite.config.ts` to use `rolldownOptions` (renamed from `rollupOptions` in Vite 8)
  - Fix `vi.mock` factory JSX hoisting incompatibility introduced by @vitejs/plugin-react 6
  - Update eslint-config peer dependency to accept TypeScript 5 or 6

## 2.6.5

### Patch Changes

- 267894b: Refactor sidebar nav to use group-based dividers. Dividers are now structural separators between item groups (navigation, job forms, utilities, info) rather than properties on individual items, so filtering items like Scoper, SANS, or Multi no longer removes adjacent dividers.

## 2.6.4

### Patch Changes

- 32a084e: Disable CRD/PSF input toggle when CHARMM engine is disabled. When ENABLE_CHARMM_ENGINE=false, the CRD/PSF mode checkbox is now greyed out alongside the CHARMM md_engine option since CRD/PSF inputs are only used with CHARMM.
- 906e57a: Hide Scoper sidebar item when ENABLE_BILBOMD_SCOPER is false.

## 2.6.3

### Patch Changes

- 8a65390: Add `ENABLE_CHARMM_ENGINE` env var to allow deployments to disable the CHARMM md_engine option in all job forms. When set to `false`, the CHARMM radio button is disabled and forms default to OpenMM.

## 2.6.2

### Patch Changes

- 6414ada: Fix FoXS Analysis tab not displaying 1-state ensemble correctly. Backend now sorts multi_state_model files numerically before serving, so filesystem order no longer affects the result. Frontend now derives ensemble size labels from the filename instead of the array index.

## 2.6.1

### Patch Changes

- 0b7440c: Add comprehensive test coverage for Phase 1 critical business logic (API slices and state management). Achieves 100% coverage on authSlice, alphafoldPaeVizSlice, sfapiSlice, and bullmqApiSlice, plus 95.65% on apiSlice including base query reauth logic.
- 0b7440c: Add test coverage for Phase 2 job management components (partial). Achieves 100% coverage on JobDBDisplayProperties, JobError, and JobSuccessAlert components with comprehensive unit and integration tests.
- 0b7440c: Add test coverage for additional Phase 2 job management components. Achieves 100% coverage on JobDetails, BilboMDStep, and NewJobFormInstructions with comprehensive user interaction and accessibility tests.
- 0b7440c: Add comprehensive test coverage for Phase 2 job management components (batch 4). Achieves 256 total tests across 11 files with high coverage on JobActionsMenu (100%), FoXSAnalysis (94.28%), BilboMDNerscSteps (100%), BilboMDMongoSteps (100%), and BilboMDNerscStep (71.87%). Tests cover NERSC step workflows, FoXS data processing, job action menus, and complex data transformations.

## 2.6.0

### Minor Changes

- 45825fb: Add comprehensive TypeScript types to RTK Query endpoints. Previously, 36 out of 69 RTK Query endpoints (52%) lacked explicit type parameters, causing result types to default to `any` and bypass TypeScript's type safety. This change adds proper generic type parameters `<ResultType, ArgType>` to all untyped endpoints across authApiSlice, configsApiSlice, statsApiSlice, adminApiSlice, usersApiSlice, and jobsApiSlice. Benefits include compile-time type safety, better IDE autocomplete, and self-documenting API contracts.

### Patch Changes

- f8df12b: Fix job submission error by correcting API response type handling. The job creation endpoints return a flat response structure with jobid, uuid, and md_engine fields, but the frontend was expecting a nested BilboMDJobDTO structure. Added JobCreationResponse interface and updated all job form components to handle the correct response structure.

## 2.5.4

### Patch Changes

- 4128024: Remove dead code and debug statements to improve code quality. Removed unused nerscAdapter and initialState, active debug console.log statements, and commented-out console.log statements across multiple components.

## 2.5.3

### Patch Changes

- a8a0abb: Add test coverage display to README
  - Add json-summary reporter to backend and worker vitest configs
  - Add json-summary reporter to UI vite config
  - Create coverage update script for GitHub Actions
  - Add coverage-report job to CI workflow
  - Add test coverage table to README with automatic updates on main branch pushes

- cebfddb: bump nodejs to v24.13.1
- 40504d9: Fix bug with NERSC Run Time showing invalid
- 4917c41: Fix React Fast Refresh linting warnings in Molstar Viewport by separating component exports from non-component exports into separate files
- Updated dependencies [cebfddb]
- Updated dependencies [624082c]
  - @bilbomd/mongodb-schema@2.4.1

## 2.5.2

### Patch Changes

- cbf125a: Display the NERSC System Status rather than Notes in the tooltip

## 2.5.1

### Patch Changes

- c541a29: Update dependencies
- bbb3c2e: Fix bug in NERSC Queue Time and Run Time calculations that was resulting in negative values

## 2.5.0

### Minor Changes

- 673e173: Bump Node.js from v22 to v24

### Patch Changes

- 72f4ea4: Update dependencies.
  Improve pipeline instructions.
  Update instructions to reference OpenMM in addition to CHARMM.
- Updated dependencies [72f4ea4]
- Updated dependencies [673e173]
  - @bilbomd/mongodb-schema@2.4.0

## 2.4.7

### Patch Changes

- 3ac5725: Update Terms and Conditions, Privacy, and Copyright as per LBNL IPO.
- 1d0c4f5: Update nodejs
  Update pnpm
  Update all deps
  Fix some typescript errors that surfaced.
- Updated dependencies [1d0c4f5]
  - @bilbomd/mongodb-schema@2.3.5

## 2.4.6

### Patch Changes

- 0daf2a4: improved cicd pipeline
- Updated dependencies [0daf2a4]
  - @bilbomd/bilbomd-types@1.3.3
  - @bilbomd/mongodb-schema@2.3.4

## 2.4.5

### Patch Changes

- 34ef235: Update all dependencies with minor or patch level bumps
- 690bed9: Update mongoose from v8 to v9.
  Split `backend` tests into unit and integration
- Updated dependencies [690bed9]
  - @bilbomd/bilbomd-types@1.3.2
  - @bilbomd/mongodb-schema@2.3.3

## 2.4.4

### Patch Changes

- cec10f2: Add `md_engine` to the Jobs table.

## 2.4.3

### Patch Changes

- 955c712: Add tests for RTK Query

## 2.4.2

### Patch Changes

- f3afd62: Fix `Rg` validation issue for example data. `rg` must be defined.

## 2.4.1

### Patch Changes

- fe076f2: Prevent users from selecting values from `num_conf` pulldown when `OpenMM` is the `md_engine`

## 2.4.0

### Minor Changes

- 16f7879: # Usage Analytics & Admin Dashboard

  **Branch:** `238-store-job-stats-in-mongodb`
  **Target:** `main`

  ## 🎯 Core Feature: Usage Analytics & Admin Dashboard

  Added comprehensive usage analytics infrastructure across the BilboMD stack:
  - **📊 Analytics Dashboard:** New admin UI with interactive charts and KPI cards displaying job success rates, pipeline trends, duration statistics, and access mode splits
  - **📝 Usage Event Tracking:** Job lifecycle events (submitted/started/completed/failed) stored in MongoDB with user context, IP hashing, and NERSC metadata
  - **🔌 Backend Analytics API:** Protected endpoints for aggregating usage statistics with role-based access control (Admin/Manager only)
  - **⚡ Worker Pipeline Integration:** All job pipelines (auto/crd/pdb/sans/multi/scoper) now emit structured usage events

  ## 🏗️ Technical Implementation

  ### Database & Schema
  - New `UsageEvent` MongoDB collection with optimized indexes for analytics queries
  - Usage event interfaces and DTOs in shared packages

  ### Backend
  - 9 new analytics controller endpoints under `/admin/analytics`
  - Usage event service for centralized event recording
  - Job submission tracking for both authenticated and anonymous users

  ### Frontend
  - New RTK Query `analyticsApiSlice` for data fetching
  - Responsive analytics dashboard with time-range filtering
  - Complete test coverage for all analytics components

  ### Worker & Services
  - Usage event emission across all pipeline services
  - NERSC job monitoring with status tracking

  ## 🧪 Testing & Quality
  - **Comprehensive test suite** for all new analytics components
  - **Unit tests** for utility functions (dates, PDB utilities)
  - **Component tests** using Vitest with proper mocking patterns
  - **Follows project standards** with functional components and TypeScript strict typing

  ## 📚 Documentation
  - Usage analytics aggregation guide with MongoDB pipeline examples
  - Updated Copilot instructions with testing best practices
  - Detailed changeset documentation for future reference

### Patch Changes

- Updated dependencies [16f7879]
  - @bilbomd/mongodb-schema@2.3.2
  - @bilbomd/bilbomd-types@1.3.1

## 2.3.2

### Patch Changes

- 9ab656e: Enforce `CHARMM` for BilboMD Classic with CRD/PSF inputs

## 2.3.1

### Patch Changes

- da97649: Refresh dependencies across the workspace to pick up recent bug fixes and minor improvements. No schema/API changes and no expected breaking changes.
  - Backend/Worker/Scoper: `bullmq@5.66`, `mongoose@8.20.3`, `winston@3.19`, `cron@4.4`
  - UI: `react@19.2.3`, `react-dom@19.2.3`, `@mui/x-data-grid@8.22`, `recharts@3.6`, `molstar@5.4.2`
  - Tooling: `vite@7.3`, `@vitejs/plugin-react@5.1.2`, `vite-tsconfig-paths@6.0.1`, `jsdom@27.3`, `sass-embedded@1.96`, `eslint@9.39.2`, `@typescript-eslint@8.50`, `@types/node@25`
  - Lint/tests: small cleanups to silence unused vars/imports in a few UI tests; no behavioral changes.

- a572783: Improved layout and feedback for jobs submitted anonymously.
- 321d808: Remove @ant-design/colors dependency from UI
- Updated dependencies [da97649]
  - @bilbomd/mongodb-schema@2.3.1

## 2.3.0

### Minor Changes

- 5145c75: **Add comprehensive OpenMM support with MD engine selection across the platform.**

  ## Frontend (UI)
  - Add `MdEngineField` component with CHARMM/OpenMM radio button selector
  - Integrate MD engine selection into all job forms: Classic PDB/CRD, Auto, AlphaFold, and SANS
  - Update form schemas with `md_engine` validation (Yup schema enforcement)
  - Add TypeScript types for `md_engine` field across all job form interfaces
  - Include comprehensive unit tests for MD engine selector component and form integration
  - Fix Vitest coverage configuration with setup file and proper Turbo integration

  ## Backend
  - Extend job controllers to handle `md_engine` parameter and route to appropriate parameter builders
  - Add OpenMM and CHARMM parameter building utilities for SANS jobs
  - Update job DTO mapping to include MD engine information
  - Add comprehensive test coverage for new job handling logic

  ## Worker
  - Enhance SANS pipeline to support both CHARMM and OpenMM execution paths
  - Update SANS functions with engine-specific parameter handling and execution logic
  - Implement OpenMM-specific molecular dynamics simulation workflows

  ## Schema & Types
  - Create dedicated SANS job interface (`IBilboMDSANSJob`) with engine-specific parameters
  - Add `md_engine` field to base job interfaces and MongoDB schema
  - Support for both `charmm_parameters` and `openmm_parameters` in job documents
  - Include deuteration fraction handling and SANS-specific fields

  ## Infrastructure
  - Update Helm production values for deployment configuration
  - Add comprehensive test fixtures and validation for new functionality

  This enables users to choose between CHARMM and OpenMM molecular dynamics engines across all BilboMD job types, with full backend processing support and comprehensive test coverage.

### Patch Changes

- Updated dependencies [5145c75]
  - @bilbomd/mongodb-schema@2.3.0

## 2.2.0

### Minor Changes

- 53937de: Add optional charmm params to mongo job schema
  Add helper function in backend to calculate Rg range for md runs
  Replace the per-job Rg range calculation with the pre-calculated Rg range from Mongo Job document
  Enhance the `BilboMDJobDTO` to support richer information for MongoDB Detail component

### Patch Changes

- Updated dependencies [53937de]
  - @bilbomd/mongodb-schema@2.2.0
  - @bilbomd/bilbomd-types@1.3.0

## 2.1.3

### Patch Changes

- 1c71d30: Update npm dependencies
- Updated dependencies [1c71d30]
  - @bilbomd/mongodb-schema@2.1.2

## 2.1.2

### Patch Changes

- b107fdb: Manually trigger patch to all packages
- Updated dependencies [b107fdb]
  - @bilbomd/bilbomd-types@1.2.1
  - @bilbomd/mongodb-schema@2.1.1

## 3.0.0

### Major Changes

- 3b0da23: Add Example Data option for Alphafold jobs
  Adjust all `config.ts` to support boolean toggles for pipeline availability

### Patch Changes

- 6611da5: Add nginx config for proper ip address tracking in req.headers

## 2.1.0

### Minor Changes

- bdc6d1d: Implement structured Data Transfer Object (DTO) to decouple mongodb entries from frontend logic.
  Added a new package for shared types `bilbomd-types`.
  Added `results` to MongoDB Job schema.
  Extensive refactoring of `ui` React components.

### Patch Changes

- 2ff4c96: Refactor `Scoper` results and steps to align with new DTO mindset
- Updated dependencies [bdc6d1d]
- Updated dependencies [2ff4c96]
  - @bilbomd/mongodb-schema@2.1.0
  - @bilbomd/bilbomd-types@1.2.0

## 2.0.6

### Patch Changes

- a4082e0: update for CVE-2025-64756
- Updated dependencies [a4082e0]
  - @bilbomd/mongodb-schema@2.0.2

## 2.0.5

### Patch Changes

- 6846821: Remove some deprecated Typescript config settings in prep for Typescript 6.x
  This required a bit of fiddling with `bilbomd-ui` types and interfaces

## 2.0.4

### Patch Changes

- a591ec7: Use `bilbomd@lbl.gov` support email.
  Fix some broken tests
  Enable a bare bones minimal `/settings/safety` landing page for users to request account deletion.

## 2.0.3

### Patch Changes

- c417040: Update all pnpm dependencies
- Updated dependencies [c417040]
  - @bilbomd/mongodb-schema@2.0.1

## 2.0.2

### Patch Changes

- 0ccfbb3: Add `Help` to the main layout/routes
  Added a Back button to User Settings Nav drawer

## 2.0.1

### Patch Changes

- 899b5ce: Added pipeline figures to the Help page.

## 2.0.0

### Major Changes

- f514114: Allow public unauthenticated BilboMD job submission
  Add new public endpoints to `bilbomd-backend`
  Add Help component
  Add Cookie consent
  Add PublicJobPage to display job results for unauthenticated users
  Add Privacy Policy Component
  Add new shared `bilbomd-types` package for Typescript types/interfaces

### Patch Changes

- Updated dependencies [f514114]
  - @bilbomd/mongodb-schema@2.0.0
  - @bilbomd/bilbomd-types@1.1.0

## 1.24.5

### Patch Changes

- dcad9a1: Update GitHub link in footer of UI
- 2335ee6: Update license as per IPO
- Updated dependencies [2335ee6]
  - @bilbomd/mongodb-schema@1.12.2

## 1.24.4

### Patch Changes

- fce115a: Update nodejs and dependencies

## 1.24.3

### Patch Changes

- 578d870: Add LBL license
- Updated dependencies [578d870]
  - @bilbomd/mongodb-schema@1.12.1

## 1.24.2

### Patch Changes

- ef1f18f: Add simple component to display `md_constraints` if present
  Adjust CSS FlexBox for SingleJobPage
  Adjust CSS for cluster checkboxes in PAE Jiffy

## 1.24.1

### Patch Changes

- 3e2f5b4: Update pnpm and dependencies

## 1.24.0

### Minor Changes

- e110840: Add ability to make mp4 movies from Molecular Dynamics trajectory file (`*.dcd` files)
  Creates one mp4 moview per DCD file. Only implemented for OpenMM.
  Add movie gallery and viewer to Jobs result page in UI.
  Add PyMOL to the `bilbomd-worker-base` image

### Patch Changes

- dc30f9c: Make BilboMD Job step names more generic in order to support **CHARMM** and **OpenMM** equally
- Updated dependencies [e110840]
  - @bilbomd/mongodb-schema@1.12.0

## 1.23.5

### Patch Changes

- Updated dependencies [9d755b6]
  - @bilbomd/mongodb-schema@1.11.0

## 1.23.4

### Patch Changes

- 02969d1: update deps and try to sort out typescript issues
- Updated dependencies [1cfa2b1]
  - @bilbomd/mongodb-schema@1.10.0

## 1.23.3

### Patch Changes

- Updated dependencies [3a61d44]
  - @bilbomd/mongodb-schema@1.9.4

## 1.23.2

### Patch Changes

- 32d385f: Added a pLDDT plot to the PAE Jiffy visualization component
  improved the performance by memoizing the PAE matrix canvas
  Implemented a few improvements to the cluster toggle overlay visualizations
- 8aa0093: Add pae_cutoff and leiden_resolution to PAE Jiffy

## 1.23.1

### Patch Changes

- 35cf6b9: The new `pae2const.py` does not support `--pae-power` so we will hide it.
- d5c73d2: Add `PAEMatrixPlotExplanation` with structured educational content to help users interpret teh PAE matrix.
- 34c6f21: Update all deps
- Updated dependencies [34c6f21]
  - @bilbomd/mongodb-schema@1.9.3

## 1.23.0

### Minor Changes

- 156f701: Added a visual feedback to PAE Jiffy.
  - Add new af2pae routes and controllers to the backend
  - Add new RTK Querys and slices to the frontend
  - Add new React Component to display the PAE matrix and the calculated const rigid/fixed regions.

## 1.22.2

### Patch Changes

- a56cf6a: Make backend and ui more resilient to missing FoXS data files.
  Added a utility bash script for fetching the latest semver tags for all the bilbomd apps.

## 1.22.1

### Patch Changes

- 3158ff6: testing GitHub Action CI pipeline and teh ability to tag images with semver value.
- Updated dependencies [3158ff6]
  - @bilbomd/mongodb-schema@1.9.2

## 1.22.0

### Minor Changes

- d494d1f: This PR resulting in complete removal of BioXTAS and ATSAS as dependencies
