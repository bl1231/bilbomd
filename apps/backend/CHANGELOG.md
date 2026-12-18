# @bilbomd/backend

## 3.4.1

### Patch Changes

- 7130c72: Explain when SAXS data have no usable Guinier region instead of suggesting an Rg range of 10–10 Å. The Classic and SANS forms now show why the Rg estimate failed and let users enter Rg, Rg Min and Rg Max themselves. Auto, AlphaFold, OpenFold and BioEmu submissions (and API Classic submissions without an Rg range) are refused with the same explanation instead of running with the fallback range.

## 3.4.0

### Minor Changes

- bdf5786: Accept ligand SDFs with Classic PDB, Auto and SANS jobs. Validate each ligand against the structure, resolve known cofactors at submission when the site permits RCSB lookups, and preserve local SDFs on resubmission.

### Patch Changes

- 3114d01: Show detected ligands and cofactors on Classic PDB, Auto and SANS forms when enabled. Users can supply one SDF per residue name and reuse or replace saved files on resubmission. The backend reports the site setting and which saved SDFs are available.
- Updated dependencies [be5f3e4]
- Updated dependencies [bdf5786]
  - @bilbomd/mongodb-schema@2.17.1
  - @bilbomd/bilbomd-types@1.24.0
  - @bilbomd/md-utils@2.0.4

## 3.3.1

### Patch Changes

- d63501f: Update the web interface and molecular viewer dependencies, including React, MUI and Molstar. Refresh the HTTP, email and queue dashboard libraries used by the services.
- dca5c5c: Update Node.js to 26.15.1 in the backend, UI, worker and Scoper images.
- 05e80d6: Update the MongoDB driver and job queue dependencies to include security fixes. The worker also receives a patched WebSocket client for Kubernetes.
- 54dbcb5: Update the Redis client used by the backend, worker and Scoper to ioredis 6.2.0. Update the backend's ORCID login client to openid-client 6.9.1.
- 45889bc: Update the backend cleanup scheduler to cron 5 and the worker's result file matching to glob 15. The daily cleanup time remains 1:11 a.m. Pacific.

## 3.3.0

### Minor Changes

- 71d44ac: Add "Report a bug" and "Suggest an idea" buttons to the header, next to the account menu. Bug reports include browser details and this visit's failed requests and page errors, and the dialog shows exactly what will be sent first. Reports are saved in a new `userreports` collection and emailed to staff (`BILBOMD_STAFF_EMAILS`, or every active Admin when that is unset), with replies going to the user. Admins can page through, annotate, close, and reopen them in a new "User feedback" section of the Admin panel.

### Patch Changes

- Updated dependencies [71d44ac]
  - @bilbomd/mongodb-schema@2.17.0
  - @bilbomd/bilbomd-types@1.23.0
  - @bilbomd/md-utils@2.0.3

## 3.2.4

### Patch Changes

- Updated dependencies [2c80dec]
  - @bilbomd/mongodb-schema@2.16.1
  - @bilbomd/bilbomd-types@1.22.3
  - @bilbomd/md-utils@2.0.2

## 3.2.3

### Patch Changes

- 89d15b7: Leave MultiFoXS ensembles out of the `GET /jobs` list response, which cuts it from ~47 MB to a few MB for 246 jobs and speeds up the Jobs page. The job detail endpoint still returns them (#1362).

## 3.2.2

### Patch Changes

- f294c91: Update Node.js from 26.13.0 to 26.14.0 in the backend, UI and worker images.

## 3.2.1

### Patch Changes

- 6fe34f9: Security dependency updates: bump react-router to 8.5.x (CVE-2026-139995, CVE-2026-139996) and pin glob >=14.0.6 and minimatch >=11.0.7 via pnpm overrides (CVE-2026-137196, CVE-2026-118764, CVE-2026-140008).

## 3.2.0

### Minor Changes

- 0389541: Show the example data's MD constraints, read-only, on the BilboMD Classic form. A new public endpoint (`GET /api/v1/public/examples/classic/{pdb,crd}/constraints`) reads each example's const.inp against its structure, the same way an example job does, and the form shows the result with the job page's chain track and schematic.

### Patch Changes

- Updated dependencies [466f47c]
- Updated dependencies [cbbba21]
  - @bilbomd/bilbomd-types@1.22.2
  - @bilbomd/md-utils@2.0.1

## 3.1.1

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

- Updated dependencies [5a964aa]
- Updated dependencies [5a964aa]
  - @bilbomd/md-utils@2.0.0
  - @bilbomd/bilbomd-types@1.22.1

## 3.1.0

### Minor Changes

- 6d03248: Default `md_engine` to OpenMM for PDB, Auto, SANS and AlphaFold jobs when a request omits it; CHARMM now runs only when asked for. AlphaFold jobs that ask for CHARMM get a 400 at submit time unless the deployment runs on NERSC, instead of failing in the worker after waiting in the queue. Fix GA-SANS crashing with "Cannot cast array data from dtype('O')" under pandas 3.

## 3.0.0

### Major Changes

- 6f63678: **Breaking:** constraint files are no longer accepted. Classic PDB, Classic CRD/PSF and SANS jobs, through the job forms, the anonymous public routes and the external API, take their MD constraints only as JSON in the `constraints` form field. BilboMD writes the CHARMM `const.inp` or the OpenMM constraints itself, so text written by users never reaches CHARMM.

  - An `inp_file` upload (or `const_inp_file`/`omm_const_file`) gets a 400 explaining the change. It points to the `constraints` field, `/api-docs`, and the job form's constraints editor, which can convert an existing `const.inp` or OpenMM YAML.
  - A resubmission asking to reuse the original constraint file (`reuse_inp_file`) gets the same 400. The resubmit form sends the constraints as JSON.
  - Example data still works. The example's own `const.inp` is converted on the server like any other input and replaced by a file BilboMD writes. Constraints sent along with example data replace the example's.
  - The API docs describe the `constraints` field, with examples for PDB (by `chain_id`) and CRD/PSF (by `segid`). They no longer list a constraint file or wrongly require `crd_file` for PDB jobs.
  - The UI's Classic form instructions and pipeline diagrams describe setting up constraints in the form instead of uploading a `const.inp`.

### Patch Changes

- Updated dependencies [9bd98a4]
- Updated dependencies [bf1937e]
  - @bilbomd/bilbomd-types@1.22.0
  - @bilbomd/md-utils@1.4.4

## 2.24.1

### Patch Changes

- Updated dependencies [33ce933]
  - @bilbomd/bilbomd-types@1.21.1
  - @bilbomd/md-utils@1.4.3

## 2.24.0

### Minor Changes

- 1df62b3: Security: CHARMM no longer streams constraint text written by users. Classic PDB, Classic CRD/PSF and SANS jobs accept constraints as JSON in a new `constraints` field. The backend validates them against the uploaded structure, then writes the only constraint file the MD engine reads: `const.inp` for CHARMM or `openmm_const.yml` for OpenMM. It also stores `md_constraints` when the job is created; previously a failure there was only logged.

  Until uploads are removed, an uploaded `inp_file` is still accepted. It is read into the same structured form, validated the same way, deleted, and replaced by a file BilboMD writes. Files with commands other than `define`, `cons fix` and `shape desc` (including `cons harm`) are now rejected.

  The worker checks that a job's `const.inp` is exactly what BilboMD writes for its stored constraints. The NERSC path no longer runs the CHARMM constraint check on an OpenMM job's `openmm_const.yml`, which made those jobs fail. `@bilbomd/bilbomd-types` adds `constraintsFromStored` and `inputFromStored`.

### Patch Changes

- 7e1ef39: Reject SANS submissions without valid per-chain deuteration fractions (at least one `deuteration_fraction_<chainId>` field, each 0–100, with an alphanumeric chain ID of 1–4 characters). Previously an empty set was saved, Mongoose dropped it, and the worker could never save the job again, so it sat at Submitted forever. The worker now marks a failed job Error without re-validating it, so an invalid job document can no longer block its own failure report.
- Updated dependencies [1df62b3]
- Updated dependencies [7e1ef39]
- Updated dependencies [e4830a2]
  - @bilbomd/bilbomd-types@1.21.0
  - @bilbomd/mongodb-schema@2.16.0
  - @bilbomd/md-utils@1.4.2

## 2.23.1

### Patch Changes

- 6c2298e: Fix the BilboMD Multi job page failing to load. The lookup of the combined runs was rejected by the backend's query sanitizing.

## 2.23.0

### Minor Changes

- 5e307f2: Improve the BilboMD Multi job page. Multi jobs now have FoXS Analysis and Feedback & Validation tabs. The combined runs are listed with links, job type, status and the number of conformations each contributed, and the run whose SAXS data was used is marked. The page also shows the total number of conformations pooled for MultiFoXS. The fit assessment compares the SAXS molecular-weight estimate with the model mass when the combined runs model the same system. When their masses differ (for example a monomer and a dimer), it lists each run's mass instead.

### Patch Changes

- Updated dependencies [5e307f2]
  - @bilbomd/mongodb-schema@2.15.0
  - @bilbomd/bilbomd-types@1.20.0
  - @bilbomd/md-utils@1.4.1

## 2.22.2

### Patch Changes

- a2fd2cd: Constraint bodies that leave fewer than 2 flexible residues between them on a chain now get a warning (not an error) in the Classic, SANS and resubmit job forms and in the Inp Jiffy, so users know the linker has little room to move (#1101). The minimum is one shared constant, `MIN_FLEX_GAP` in `@bilbomd/bilbomd-types`, matching what `pae2const.py` enforces for Auto/AF/OF3 jobs. Uploads where a fixed body and a rigid body share residues are now rejected, and overlap checks now run on every route that takes a `const.inp` (Classic PDB, Classic CRD/PSF, SANS) in the upload schema and the job forms, before a job is created; before, only rigid↔rigid overlaps were checked, and only for Classic PDB. The `const.inp` checks read every accepted selection form (single residues, whole segments, several segids) and key by segid. `@bilbomd/bilbomd-types` adds `findConstInpOverlaps`, `constInpOverlapMessage` and `constInpCloseBodiesMessage`; `@bilbomd/md-utils` adds `findFixedRigidOverlaps` and `assertNoFixedRigidOverlaps` for YAML constraints.
- df5afc9: OpenMM Classic PDB and SANS jobs no longer run with fewer constraints than their `const.inp` asks for. The OpenMM conversion only reads `define NAME sele ( resid A:B .and. segid S ) end`, and used to drop any other selection (whole segids, single residues, several segids per range), names no define sets, and commands such as `cons harm`, with no warning. Such files are now rejected at upload, in the job forms and in the backend, with a message naming the lines. CHARMM jobs are unchanged. The worker logs a warning if an older OpenMM job's `const.inp` has lines it will not apply. `@bilbomd/bilbomd-types` adds `findOpenMMIgnoredConstInpLines` and `openmmConstInpMessage`.
- Updated dependencies [a2fd2cd]
- Updated dependencies [79aad04]
- Updated dependencies [df5afc9]
  - @bilbomd/bilbomd-types@1.19.0
  - @bilbomd/md-utils@1.4.0

## 2.22.1

### Patch Changes

- Updated dependencies [c0b6709]
  - @bilbomd/bilbomd-types@1.18.0
  - @bilbomd/md-utils@1.3.7

## 2.22.0

### Minor Changes

- 16ae42c: Rate-limit the external API per API token, with separate budgets: 20 job submissions and 300 status/results requests per 15 minutes. A looser per-IP limit (300 per 15 minutes) still applies before the token check. Previously all external API requests shared 10 per 15 minutes per IP.

### Patch Changes

- 0362714: Handle long const.inp commands the way CHARMM reads them. CHARMM cuts input lines over 200 characters short, and the MD steps run with `bomlev -2`, so an over-long `cons fix` or `shape desc` line was skipped and its constraint silently dropped. The constraint file checks and the INP-to-YAML conversion for OpenMM now join `-` continuation lines before reading them, so files wrapped by the Inp Jiffy are accepted and parsed whole. Lines over 200 characters, or commands over 5000 once joined, are rejected with a clear message. pae2const.py, the YAML-to-INP conversion, and the Inp Jiffy now wrap long commands at word boundaries. The backend's upload rewrap of long const.inp lines now uses the same wrapper, so it keeps `-` continuations intact instead of appending `end` after them. pae2const.py fails instead of writing a command over 5000 characters, and inline `!` comments no longer leak into selections in the INP-to-YAML conversion.
- 00a7dd1: Read `const.inp` files in order, as CHARMM does, so a `define` that reuses an earlier name no longer changes rigid bodies defined before it. OpenMM jobs whose constraint files did this were simulated with the wrong rigid bodies, or failed in the heat step with "Virtual site has nonzero mass". Constraints in which two rigid bodies share residues are now rejected at submission with a clear message, and the worker checks again before the OpenMM steps start.
- Updated dependencies [00a7dd1]
- Updated dependencies [0362714]
- Updated dependencies [00a7dd1]
  - @bilbomd/bilbomd-types@1.17.2
  - @bilbomd/md-utils@1.3.6

## 2.21.3

### Patch Changes

- a2fe57e: `GET /public/jobs/:publicId/results/:filename` now serves only the files the public job page loads by name: the ensemble and starting models for Mol* (`ensemble_size_<N>_model.pdb`, `minimization_output.pdb`, `scoper_combined_*.pdb`), the PAE tab images (`pae.png`, `viz.png`) and the BioEmu2 `alignment.json`. Any other name gets the same 404 as a missing file, before the job is looked up. Inputs, `params.json`, logs and intermediate files in the job dir are no longer reachable through this route; the full results stay available as the `/results` tarball.
- Updated dependencies [d83a9d9]
  - @bilbomd/bilbomd-types@1.17.1
  - @bilbomd/md-utils@1.3.5

## 2.21.2

### Patch Changes

- 7a201ae: The job forms now run two structure checks that only the backend ran before, so users see these problems when they pick their files instead of after they submit:

  - A PDB with residues that share a chain and residue number (for example, a glycan numbered inside the protein's range) is rejected, with the same message as the backend. This applies to the Classic, Auto and SANS forms.
  - On the Auto form (new and resubmit), a PAE matrix whose size doesn't match the structure's residue count is rejected, with the same message as the backend. Each PAE and structure file is read and parsed once, not on every form change.

  The residue counting, PAE parsing and both messages moved from the backend into `@bilbomd/bilbomd-types`, so the form and the backend use the same code.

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
  - @bilbomd/md-utils@1.3.4

## 2.21.1

### Patch Changes

- 4722901: Stop showing a MultiFoXS ensemble as the "Original Model" on the FoXS Analysis tab.

  - Each entry in the FoXS data response now has a `kind`: `original`, `ensemble` or `scoper`.
  - BioEmu2 jobs have no starting model, so the UI used to show the 1-state ensemble as the "Original Model" (with c1/c2 `unk`) and leave it out of the ensemble charts. Those jobs now show no Original Model chart. The ensemble charts take the full width and include every ensemble size.
  - The Dimensionless Kratky legend and the Fit quality table also use `kind` to decide which curve is the original model.

- Updated dependencies [4722901]
  - @bilbomd/bilbomd-types@1.16.0
  - @bilbomd/md-utils@1.3.3

## 2.21.0

### Minor Changes

- 9c8ab24: Compare the model's mass with the SAXS data before a job is submitted.

  - New `POST /mw-check` endpoint: takes the SAXS file and a PDB, a PSF or sequences, and returns the same molecular-weight comparison as a finished job's report.
  - The Classic (PDB and CRD/PSF), Auto, AlphaFold, OpenFold3, BioEmu2 and Scoper forms show the result above the submit button as soon as both the data and the model are present. It is advisory and never blocks submission.
  - Model mass is now counted from residues rather than listed atoms, so a structure without hydrogens is not read about 7% light. The finished-job report uses the same count.

### Patch Changes

- Updated dependencies [02e4873]
- Updated dependencies [9c8ab24]
  - @bilbomd/mongodb-schema@2.14.0
  - @bilbomd/bilbomd-types@1.15.0
  - @bilbomd/md-utils@1.3.2

## 2.20.1

### Patch Changes

- 4dc5ad6: Show the submitted sequences in the "Inputs & parameters" section of the job page for AlphaFold, OpenFold3 and BioEmu2 jobs: name, type, copies and length per molecule, the sequence in numbered blocks of ten, copy buttons (one sequence, or everything as FASTA) and the total size counting copies. Shared results pages show them too.
- Updated dependencies [4dc5ad6]
  - @bilbomd/bilbomd-types@1.14.1
  - @bilbomd/md-utils@1.3.1

## 2.20.0

### Minor Changes

- f3ff0ec: Add the BilboMD BioEmu2 pipeline (bilbomd#1200, step 1: API only, no UI form yet). Submitting sequence entities and SAXS data to `POST /jobs/bilbomd-bioemu` runs AutoRg, then Rg-steered BioEmu2 sampling in the new `bioemu2-service` in place of MD, then FoXS and MultiFoXS. The members of the best ensembles are then polished with a restrained OpenMM minimization. The pipeline is behind `ENABLE_BILBOMD_BIOEMU` and open to Admins only, with a system-size limit (`BIOEMU_MAX_TOKENS`, default 1,000).

### Patch Changes

- f3ff0ec: Add the BilboMD BioEmu2 job form at /dashboard/jobs/bioemu (bilbomd#1200), for Admins while the pipeline is being validated: sequence entities (Protein, DNA) with copies, SAXS data, instructions and a pipeline schematic. The size limit comes from the backend's new `bioemuMaxTokens` config value, so the form and the server agree. The OpenFold3 form's entity editor moved to a shared component; it looks and works the same.
- Updated dependencies [f3ff0ec]
- Updated dependencies [f3ff0ec]
  - @bilbomd/mongodb-schema@2.13.0
  - @bilbomd/bilbomd-types@1.14.0
  - @bilbomd/md-utils@1.3.0

## 2.19.8

### Patch Changes

- c14e583: Reject Auto job submissions whose PAE matrix size doesn't match the structure's residue count, with a message giving both numbers. Previously these jobs were queued and failed on the worker in the `pae` step. Residues are counted the same way `pae2const.py` counts them (#1232).

  `parseCifAtomSite` now reads `_atom_site` values the way mmCIF readers do: records may wrap across lines or share a line, quoted values are unquoted, and `;` text fields and comments are handled.

- Updated dependencies [c14e583]
  - @bilbomd/bilbomd-types@1.13.1
  - @bilbomd/md-utils@1.2.5

## 2.19.7

### Patch Changes

- Updated dependencies [0649219]
  - @bilbomd/mongodb-schema@2.12.1
  - @bilbomd/md-utils@1.2.4

## 2.19.6

### Patch Changes

- Updated dependencies [57d5366]
  - @bilbomd/bilbomd-types@1.13.0
  - @bilbomd/md-utils@1.2.3

## 2.19.5

### Patch Changes

- 7de4c08: Update `glob` to 14.0.3 to resolve an AbortSignal cancellation bypass advisory

## 2.19.4

### Patch Changes

- 6538e77: Run Node.js 26.13.0 in all container images, including the worker's NodeSource runtime install and the Scoper base image (0.0.5)
- 099bac2: Update `body-parser`, `follow-redirects`, `qs`, `fast-uri`, and `ip-address` to patched versions to resolve security advisories

## 2.19.3

### Patch Changes

- 94ecb75: Failed SCOPER jobs are now marked Error instead of staying "Running" forever. The scoper reports failures from the BullMQ `failed` event, using the attempts the backend enqueued the job with. It marks the step it stopped in, records `job_failed` and emails the owner. SCOPER uploads with more than one model (e.g. NMR ensembles, which KGSrna can't read) are now rejected at submit time.

## 2.19.2

### Patch Changes

- 79acdbc: Resolve open Dependabot security alerts: bump vite to 8.3.5 (three launch-editor advisories, including arbitrary command execution) and update transitive follow-redirects to 1.16.1 (two advisories where credential headers could leak on cross-origin redirects).
- e4d96c2: Pin Node.js to 26.12.1 (October 2026 security release) in all container images and `.nvmrc`

## 2.19.1

### Patch Changes

- 22dad6d: Resolve open Dependabot security alerts: bump handlebars to 4.7.10 (three JavaScript-injection advisories), and update transitive proxy-addr (IP spoofing), compression (DoS memory leak), source-map-js (event-loop DoS), and shell-quote (command injection) to their patched releases.

## 2.19.0

### Minor Changes

- fa30a7b: Harden the admin users API. `GET /users` and `GET /users/:id` now return an explicit allowlist of fields instead of the raw user document, so refresh tokens, API token hashes, OTP and confirmation codes, and OAuth ids never leave the server. The response also gains the read-only fields the admin UI needs: `status`, `lastAccess`, `jobCount`, `oauthProviders`, and `emailNotifications`. `PATCH /users` refuses to let an Admin or Manager deactivate their own account or drop their own admin role, and `last_access` is now recorded on login and token refresh.

### Patch Changes

- Updated dependencies [fa30a7b]
  - @bilbomd/bilbomd-types@1.12.0
  - @bilbomd/md-utils@1.2.2

## 2.18.1

### Patch Changes

- fed84bf: Fix 500 on the admin Users list and on self-service account deletion. With mongoose `sanitizeFilter` enabled, the `deletedAt: { $exists: false }` and `status: { $in: [...] }` filters were mangled into `$eq` literals and failed to cast; they are now wrapped in `mongoose.trusted()` (#1146).

## 2.18.0

### Minor Changes

- 4b10be0: Validate and normalize experimental SAXS data the same way in the UI and the backend, so interactive and API-submitted jobs are treated equally. A single shared analyzer (`analyzeSaxsData`) now:

  - Detects data in nm⁻¹ (from the file header, the q range and the Guinier Rg) and converts q to Å⁻¹; files whose units cannot be determined are rejected with a request to state them.
  - Trims points below q = 0.005 Å⁻¹ and above q = 0.45 Å⁻¹ with a warning.
  - Warns, but no longer rejects, when fewer than 100 points remain.

  Job forms gain a "q units" selector (auto / Å⁻¹ / nm⁻¹) and show what will change in the file before submission. The API accepts the same `q_units` field and returns `saxs_warnings` with the job. Converted or trimmed files are rewritten in the job directory with the original kept as `<name>.orig`. SANS jobs are unchanged.

### Patch Changes

- 21c984d: Reject PDB uploads in which two residues share a chain and residue number, such as a glycan numbered inside the protein's range. These files failed later in OpenMM minimization with an unhelpful template error; the upload now explains which residues collide and how to renumber them. The GLYCAM renaming step also stops with a clear message if it meets such a file.
- Updated dependencies [4b10be0]
  - @bilbomd/bilbomd-types@1.11.0
  - @bilbomd/md-utils@1.2.1

## 2.17.0

### Minor Changes

- 5831537: Show each chain's molecule type (PRO, DNA, RNA or CARB) in the MD Constraints display. New jobs record the types alongside their constraints; older jobs show no type chip. The public results page now receives the MD constraints too, so it shows the same display.

### Patch Changes

- Updated dependencies [5831537]
  - @bilbomd/md-utils@1.2.0
  - @bilbomd/mongodb-schema@2.12.0
  - @bilbomd/bilbomd-types@1.10.0

## 2.16.0

### Minor Changes

- 4e58989: Bring all account settings into one place. Settings now has Profile, Notifications, Email, API Tokens and Delete account sections. Notifications was hidden from the menu before, and the change-email and delete-account forms only lived on `/dashboard/account`, which now redirects to `/settings` (the header menu's "Account" item is now "Settings"). ORCID users see a note instead of the change-email form, because ORCID sign-in finds accounts by the email on the ORCID record.

  Deleting an account now deactivates it instead of removing it, so usage stats keep a record of every account. The user record gets a new `deletedAt` field; the username and email are replaced with `deleted-<id>` placeholders; names, sign-in links, refresh tokens and API tokens are cleared; and the copies of the username and email stored on jobs and usage events are replaced too. Deleted accounts are left out of the admin user list. Users can delete their account once no jobs are queued or running. Before, any job history at all blocked deletion. ORCID sign-in and API-token checks now refuse deactivated accounts too, as email sign-in already did.

### Patch Changes

- Updated dependencies [4e58989]
  - @bilbomd/mongodb-schema@2.11.0
  - @bilbomd/md-utils@1.1.31

## 2.15.3

### Patch Changes

- 0541e01: Log the real error when a deleted job's directory can't be removed, instead of retrying and reporting "No Job or MultiJob found"

## 2.15.2

### Patch Changes

- 2a77e90: Refresh transitive dependencies to patched releases: fast-uri 3.1.8, ip-address 10.7.2, js-yaml 4.3.2, moment 2.31.0, qs 6.16.0 (plus dev-only undici and brace-expansion).
- 6e605be: Upgrade nodemailer to 10.0.12. Replace @types/nodemailer-express-handlebars with local types that match nodemailer 10's bundled types, and add tests that render every mailer template through the real nodemailer and handlebars plugin.

## 2.15.1

### Patch Changes

- 11741d0: Fix job resubmission for Classic (PDB/CRD) and Auto jobs: the Resubmit action is enabled again in the jobs list, the form opens the new job after submitting and shows backend errors, and the backend honours newly uploaded replacement files, reuses only the original files the form asks for (with a clear error if they have been cleaned up), limits reuse to the requester's own jobs, and processes constraint files the same way as a new submission.
- 85c7dae: Tighten how job submissions resolve their input files: handlers only use uploaded files or files the server itself placed in the job directory (example data, resubmission), upload names are always stored inside the job directory, and the CRD pipeline prepares its constraint file only after validation.

## 2.15.0

### Minor Changes

- 7b71a98: Job step types now include each step's start time, finish time and duration, plus the steps they were missing (openfold, reduce, rnaview, kgs, ionnet, scoper). The public job status response now also returns the job title and a whitelisted set of inputs (input file names, MD parameters, Rg range and so on), which the redesigned job page will use. No user details are exposed.

### Patch Changes

- Updated dependencies [7b71a98]
  - @bilbomd/bilbomd-types@1.9.0
  - @bilbomd/md-utils@1.1.30

## 2.14.0

### Minor Changes

- c6e8f02: Let users turn off job emails. Settings → Preferences now has a switch, saved as `User.emailNotifications` (on by default, including for existing users), with new `GET`/`PATCH /users/me/preferences` endpoints. The worker and SCOPER skip job complete/failed emails for users who turned them off. Email footers no longer link to the nonexistent `bilbomd.als.lbl.gov` host or to the account-deletion page: job emails link to `{{url}}/settings/preferences`, account emails (sign-in codes, magic links, sign-up) drop the "Unsubscribe" link since they are always sent, and "contact support" links go to bilbomd@lbl.gov.

### Patch Changes

- Updated dependencies [c6e8f02]
  - @bilbomd/mongodb-schema@2.10.0
  - @bilbomd/md-utils@1.1.29

## 2.13.3

### Patch Changes

- 5c6f01d: Workers now start taking jobs again after Redis restarts. With bullmq 6.1.1, an idle worker never resumed after any Redis outage, even one of 10 seconds. It logged no errors but stopped picking up jobs until its container was restarted. Upgrading to bullmq 6.3.9 fixes this (taskforcesh/bullmq#4586). The worker's BilboMD, movie and MultiMD workers and the backend's delete worker now log Redis errors instead of printing raw stack traces.
- d81e6c1: Update dotenv to 18. Nothing we use changed: `import 'dotenv/config'` and `dotenv.config()` work the same. dotenv 18 removed `.env.vault` and `node -r dotenv/config` preloading, which BilboMD doesn't use.
- 8ba0237: The email template plugin is now registered once when each mailer module loads. Before, every email sent registered another copy on the shared transporter, so the plugin list kept growing and each email was rendered once per earlier registration.
- afb7a97: Update npm dependencies to their latest minor and patch releases, including mongoose 9.10, MUI 9.4, React 19.3, react-router 8.4, vite 8.3, axios 1.20 and bull-board 9.10. jsdom stays on 30.0.x because vitest 4 can't handle jsdom 30.1's `FormData` internals.
- Updated dependencies [afb7a97]
  - @bilbomd/md-utils@1.1.28
  - @bilbomd/mongodb-schema@2.9.1

## 2.13.2

### Patch Changes

- 0058fef: The Bull Board admin view now shows the real SCOPER queue (`scoper`). It was pointed at a `bilbomd-scoper` queue that nothing uses, so SCOPER jobs never appeared there.
- e2a8e17: Support Redis authentication. When `REDIS_PASSWORD` is set, the backend (queues, sessions, and the Bull Board admin view), worker, and SCOPER send it to Redis. When it's unset, clients connect without a password as before.

## 2.13.1

### Patch Changes

- Updated dependencies [9ea1c49]
  - @bilbomd/bilbomd-types@1.8.1
  - @bilbomd/md-utils@1.1.27

## 2.13.0

### Minor Changes

- a785312: Deleting a job now stops it. The backend's delete worker removes any not-yet-started BullMQ entries for the job and publishes a cancel message on `JOB_CANCEL_CHANNEL`; the worker running it aborts the job's AbortSignal, which kills its current external process (TERM, then KILL) and makes any further tool calls fail immediately. Cancelled jobs fail with an `UnrecoverableError`, so BullMQ doesn't retry them, and deleting a job also cancels its movie renders.

  In the worker, each job runs in an `AsyncLocalStorage` context holding its signal and `runProcess` uses it by default, so no pipeline or step signatures change. BullMQ's own processor signal is honoured too. NERSC (Slurm) jobs and running SCOPER jobs are not cancelled yet.

- c335b0e: Add χ²free (Rambo & Tainer 2013) and volatility of ratio, Vr (Hura et al. 2013), to the FoXS fit results (beta). The backend computes both for the original model and every ensemble size from the fit curves it already serves, so existing completed jobs get them too. The UI shows a new "Fit quality" table with χ², χ²free and Vr per fit. Dmax is estimated as 3 × the Guinier Rg (there is no P(r) step yet), χ²free is the median over 1000 seeded random one-point-per-Shannon-channel subsets, and Vr uses q ≤ 0.3 Å⁻¹.
- b04d274: New jobs and MD movie progress now reach the browser without polling. The backend announces each newly submitted job (a `created` event), so the owner's job list, and every Admin's and Manager's, picks it up right away. The movie enqueuer and movie worker publish a `movies` event when movies are queued, start rendering, become ready or fail, and the job page refreshes its movies from it. While the stream is connected the job page polls movies only every 2 minutes instead of every 15 seconds.
- efe535e: The public job page now updates live. `GET /api/v1/public/jobs/:publicId/events` streams changes to that one job, using the same access rule as the public job page (an anonymous job's `public_id` or a results token). Each client may hold up to 10 of these streams open at once. The page refreshes the job, and its MD movies, which previously never refreshed, when events arrive, and while connected polls every 2 minutes instead of every 10 seconds.
- 910d809: Push job updates to the browser instead of relying on polling. The worker publishes a small "job changed" event on Redis (`JOB_EVENTS_CHANNEL`) whenever a job's status, a step, or its progress changes, throttled to about one event per second per job. The backend forwards those events to logged-in browsers over Server-Sent Events at `GET /api/v1/jobs/events`, filtered by the same access rule as the job endpoints, with a 25s heartbeat. The UI keeps one stream per tab and invalidates the changed jobs' RTK Query tags in batches, so the job page and the Jobs list refresh within a couple of seconds. While the stream is connected, pages poll only every 2 minutes as a safety net; if it drops they go back to their old intervals.

  Deleting a job no longer removes it from the list optimistically, or refetches right after the request. The request only queues the deletion, so the row shows "Deleting" with its actions disabled until the server confirms. The delete worker announces `deleted` once the document is gone, or `delete_failed` after its last attempt. The UI nginx config gets an unbuffered, uncached location for the stream.

### Patch Changes

- 54f1ae6: Add a shared `clientIp` helper (CF-Connecting-IP, falling back to `req.ip`) and use it wherever the backend identifies a client: the login, external API, upload-utility and public-job rate limiters, and the public job quota. All per-client limits now identify clients the same way.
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
  - @bilbomd/md-utils@1.1.26

## 2.12.2

### Patch Changes

- 6e628ae: Retry MongoDB connections with capped exponential backoff instead of giving up after one failed attempt. Previously, if MongoDB was unreachable when the backend started (e.g. during a deploy or an NFS lock-recovery window), the backend stayed up but permanently wedged — every DB operation buffered and timed out until the pod was manually restarted. The backend now keeps retrying (5s doubling to a 60s cap) and recovers as soon as MongoDB is reachable, while /healthcheck continues to report 503 until connected.

## 2.12.1

### Patch Changes

- dcd00f4: Retry Redis connections with capped backoff instead of crashing at startup. Previously a Redis outage during a rolling deploy (e.g. while the redis image pulls on NERSC Spin) caused an uncaught ECONNREFUSED that crash-looped the backend and stalled the Helm upgrade. Both the session client (redis) and BullMQ client (ioredis) now log connection errors and reconnect automatically, and the delete-jobs worker reuses the shared Redis connection instead of a hardcoded host.

## 2.12.0

### Minor Changes

- b337546: Add a dimensionless Kratky plot to the FoXS analysis panel. autorg.py now emits i0, rg_exact, r2, and qrg bounds alongside the existing Rg values; the backend attaches the Guinier fit (Rg, I0, fit window) to FoXS analysis responses, computing it on demand via autorg.py and caching the result as autorg.json in the job directory so existing completed jobs benefit without reprocessing. The UI renders a dimensionless Kratky chart ((qRg)²·I(q)/I(0) vs qRg) below the I(q) plots, overlaying the experimental curve with the original model and ensemble model curves, with reference crosshairs at the globular peak position (√3, 1.104).

### Patch Changes

- Updated dependencies [b337546]
  - @bilbomd/bilbomd-types@1.7.0
  - @bilbomd/md-utils@1.1.25

## 2.11.2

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

## 2.11.1

### Patch Changes

- 1a6ae2c: Security: enforce job ownership on all `/jobs/:id*` routes and `/external/jobs/:id/results`. A new `verifyJobOwnership` middleware returns 404 unless the requester owns the job or holds the Admin/Manager role, closing an IDOR where any authenticated user could read, download, or delete any job by id. Also sanitizes the PDB filename in `downloadPDB`. Fixes #981.

## 2.11.0

### Minor Changes

- 9ae70fe: Job-complete emails now link directly to a results page that works without logging in (#978). Every new job gets an unguessable `results_token`, the unauthenticated `/results/:publicId` endpoints accept it alongside anonymous `public_id`s, and the worker/scoper emails link to `/results/<token>` (falling back to the dashboard link for jobs created before the token existed).

### Patch Changes

- Updated dependencies [9ae70fe]
  - @bilbomd/mongodb-schema@2.8.0
  - @bilbomd/md-utils@1.1.24

## 2.10.3

### Patch Changes

- ceda104: Update all non-major pnpm dependencies. Notable runtime bumps: mongoose 9.8.1 → 9.9.2, nodemailer 9.0.3 → 9.0.5, redis 6.1.0 → 6.2.1, express-rate-limit 8.6.1 → 8.6.2, openid-client 6.8.4 → 6.8.5, @bull-board 8.4.0 → 8.6.1, and MUI 9.2.0 → 9.3.1. Tooling bumps include vite 8.1.5 → 8.2.1, turbo 2.10.7 → 2.10.10 and typescript-eslint 8.65.0 → 8.67.0. No source changes were required.
- Updated dependencies [ceda104]
  - @bilbomd/mongodb-schema@2.7.6
  - @bilbomd/md-utils@1.1.23

## 2.10.2

### Patch Changes

- 27739a6: Update dependencies to their latest compatible versions (bullmq 5.81.3, ioredis 5.11.1, mongoose 9.8.1, axios 1.19.0, @bull-board 8.4.0, @mui/x-data-grid 9.10.1, molstar 5.11.0, react 19.2.8, react-router 8.3.0, recharts 3.10.1, vite 8.1.5, eslint 10.8.0, typescript-eslint 8.65.0, prettier 3.9.6, turbo 2.10.7, and others).

  Major upgrades: connect-redis 10 (only breaking change is dropping Node 18/20 support; the store API is unchanged), jsdom 30 and @testing-library/jest-dom 7 (both test-only).

  ioredis is pinned to exact 5.11.1 to match the exact version required by bullmq 5.81.3. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

  Removed react-dropzone from @bilbomd/ui — it was declared but never imported anywhere in the source or the built bundle.

  Fixed the HeaderBox style assertion: jsdom 30 resolves `rem` to absolute px in `getComputedStyle` (jsdom 29 did not), so the expected padding is now `16px 8px` rather than `16px 0.5rem`.

- Updated dependencies [27739a6]
  - @bilbomd/md-utils@1.1.22
  - @bilbomd/mongodb-schema@2.7.5

## 2.10.1

### Patch Changes

- e04ad77: Update dependencies to their latest compatible versions (bullmq 5.79.3, mongoose 9.7.4, nodemailer 9.0.3, @bull-board 8.1.2, redis 6.1.0, MUI 9.2.0, @mui/x-data-grid 9.8.0, react-router 8.2.0, recharts 3.9.2, vite 8.1.4, vitest 4.1.10, eslint 10.6.0, typescript-eslint 8.63.0, prettier 3.9.5, turbo 2.10.4, and others).

  ioredis is pinned to 5.10.1 to match the exact version required by bullmq. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

- Updated dependencies [e04ad77]
  - @bilbomd/md-utils@1.1.21
  - @bilbomd/mongodb-schema@2.7.4

## 2.10.0

### Minor Changes

- 6f514cb: Show the Superfacility API token expiration live instead of from a hand-maintained value. The backend adds an authenticated `/sfapi/account/clients` endpoint that reads the configured client's `expiresAt` directly from NERSC, and the UI TokenExpirationChip now sources its date from that endpoint. The static `SFAPI_TOKEN_EXPIRES` config value (and the `sfapi.token_expires` Helm value / configmap entry) is removed, so the expiration display can no longer drift out of date.

## 2.9.14

### Patch Changes

- cd7b271: Update Node.js to 26.4.0 and bump dependencies to latest (axios, mongoose, @mui/material, @mui/system, recharts, vite, @vitejs/plugin-react, globals, typescript-eslint). ioredis remains pinned to 5.10.1 to match bullmq's exact requirement.
- Updated dependencies [cd7b271]
  - @bilbomd/mongodb-schema@2.7.3
  - @bilbomd/md-utils@1.1.20

## 2.9.13

### Patch Changes

- 538d4f7: Fix Admin "Edit User" failing with "Invalid username format" when changing a user's roles. The backend no longer requires (or changes) the username on update — admins edit roles, active status, and email only. The username is now shown read-only in the form. Added real client-side validation (valid email, at least one role) and a friendly duplicate-email check on the backend.

## 2.9.12

### Patch Changes

- e81b638: Fix the `Prefetch` component so it dispatches into the real app store via `useAppDispatch` instead of creating a throw-away store with `setupStore()`. Previously every prefetch request went out without an Authorization header (the throw-away store had no auth state) and silently 401'd, so the component did no useful caching. Also skip prefetching the user list for non-Manager/Admin users since they can't view it.

  Close backend authorization gaps on the `/users` routes. Administrative endpoints (`GET /users`, `PATCH /users`, `GET /users/:id`, `DELETE /users/:id`) now require the Manager/Admin role via `verifyRoles` — previously any authenticated user could list all users, edit arbitrary users (including escalating their own roles to Admin), or delete users. Self-service endpoints (`DELETE /users/delete-user-by-username/:username`, `POST /users/change-email`, `/verify-otp`, `/resend-otp`) now enforce account ownership via a new `verifyAccountOwnership` middleware, so callers can only act on their own account.

## 2.9.11

### Patch Changes

- 6284830: Update dependencies to latest: bullmq, mongoose, nodemailer, uuid, @bull-board/\*, @mui/x-data-grid, react-router 8, and root tooling (@types/node 26, lint-staged). Pin ioredis to 5.10.1 to match the version bundled with bullmq and avoid duplicate-package type conflicts.
- Updated dependencies [6284830]
  - @bilbomd/md-utils@1.1.19
  - @bilbomd/mongodb-schema@2.7.2

## 2.9.10

### Patch Changes

- 6819d5e: Fix MD movie playback failing with "Video access attempt without valid session". Native `<video>` requests authenticate via the `bilbomd-session` cookie (they can't carry the JWT), but the cookie expired 15 minutes after creation while the 7-day refresh token kept the app working — so movies 401'd after a short idle. The session is now `rolling` (expiry slides forward on each request) with a `maxAge` matching the 7-day refresh-token lifetime. See issue #911.

## 2.9.9

### Patch Changes

- f8ad484: Admin dashboard cleanup: remove the deprecated "BilboMD Job Statistics" panel and the legacy `/stats` endpoint (which relied on inaccurate denormalized user counters). Recreate the jobs-by-type pie chart in the Analytics section backed by accurate aggregation of the jobs collection, and add an all-time "Total Submitted" KPI sourced from the usage-event log.
- 7daa4c7: Update dependencies: form-data 4.0.6 (CVE fix), nodemailer 9.0.1, bullmq 5.78.1, axios 1.18.0, MUI 9.1.1/x-data-grid 9.5.0, react-router 7.18.0, molstar 5.10.1, multer 2.2.0. ioredis remains pinned at 5.10.1 per bullmq requirement.

## 2.9.8

### Patch Changes

- cc9498f: Avoid deriving an invalid CORS origin when `BILBOMD_URL` already includes an explicit port. Previously the allowed-origins list always appended `:BILBOMD_UI_PORT`, producing junk entries like `http://localhost:3001:3001` for no-proxy installs that set `BILBOMD_URL=http://localhost:3001`. The port is now only appended when `BILBOMD_URL` has no port of its own.
- cc9498f: Add a `COOKIE_SECURE` environment variable to control the `Secure` attribute on auth and session cookies. Browsers silently drop `Secure` cookies over plain HTTP, which broke login, token refresh, and ORCID for installs accessed via `http://` (e.g. `http://localhost:3001` with no TLS-terminating proxy). The flag defaults to the previous behavior (`Secure` when `BILBOMD_ENV=production`); set `COOKIE_SECURE=false` to allow cookies over HTTP. This also unifies the secure-cookie logic across the refresh-token, session, and ORCID cookies, which previously read inconsistent env vars (`BILBOMD_ENV` vs `NODE_ENV`).

## 2.9.7

### Patch Changes

- 03df572: reduce logging levels for teh getJobs controller

## 2.9.6

### Patch Changes

- a4900d0: Skip the non-fatal Swagger JSON archival write in production. The hardened container runs with a read-only root filesystem, so the write always failed with EACCES and logged a warning on every startup. The in-memory OpenAPI spec served at runtime is unaffected; the snapshot is now only written outside production.

## 2.9.5

### Patch Changes

- c2ba6c5: Update npm dependencies to latest versions (axios, bullmq, morgan, concurrently, @mui/x-data-grid, react, react-dom, react-router, vite, vitest, typescript-eslint, and related). ioredis intentionally held at 5.10.1 for BullMQ compatibility.
- Updated dependencies [c2ba6c5]
  - @bilbomd/md-utils@1.1.18

## 2.9.4

### Patch Changes

- eae412e: Fix HTTP 500 on user registration (and other broken queries) caused by mongoose `sanitizeFilter`. With `sanitizeFilter` enabled globally, any `{ $op: ... }` filter value is wrapped in `$eq` to block operator injection, which then fails to cast against the field's type. This broke the registration previous-email lookup (`$in`), the `deleteOldJobs` cron (`$lt`), and the anonymous job-quota checks (`$in`). Developer-built operator filters are now either rewritten to scalar matches or wrapped in `mongoose.trusted()`. Added regression tests that exercise real mongoose casting under `sanitizeFilter`.

## 2.9.3

### Patch Changes

- 005482b: Update dependencies to latest within range: bullmq, mongoose, nodemailer, date-fns, react-router, type-fest, eslint, lint-staged, and turbo. ioredis intentionally kept pinned at 5.10.1 to match BullMQ's exact ioredis dependency.
- Updated dependencies [005482b]
  - @bilbomd/mongodb-schema@2.7.1
  - @bilbomd/md-utils@1.1.17

## 2.9.2

### Patch Changes

- 55fb36b: Fix OS command injection vulnerability in scoper worker and add filename validation.

  The scoper's `runFoXS` function used `exec()` with a shell-interpolated template literal to copy files, allowing shell metacharacters in user-supplied filenames to execute arbitrary commands. Replaced with `fs.copyFile()` which never invokes a shell.

  Added `noShellMetacharsTest` filename validator to the backend validation helpers and a new `scoperJobSchema` that applies it to PDB and DAT file uploads, rejecting filenames containing `;`, `&`, `|`, backticks, `$`, `<`, `>`, `(`, `)`, `{`, `}`, or `!` before the job is queued.

## 2.9.1

### Patch Changes

- 844e9f9: Fix Redis syntax error in session store by using the official redis@5 client for connect-redis.

  connect-redis@9 expects the redis@5 client API (set with options object), but an ioredis client was being passed, causing ERR syntax error on every session write.

## 2.9.0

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

- 937f5a9: Production-readiness hardening for the ORCID OAuth login flow (PR 1 of issue #817).
  - **Require ORCID env vars (no silent sandbox fallbacks).** `ORCID_CLIENT_ID`, `ORCID_CLIENT_SECRET`, `ORCID_REDIRECT_URI`, `ORCID_ISSUER`, `ORCID_BASE_URL`, and `ORCID_PUBLIC_API_URL` are now read with `getEnvVar()` and validated at the top of `initOrcidClient()`. Startup fails fast if any is missing when `ORCID_AUTH_ENABLED=true`. The previous defaults that fell back to `https://sandbox.orcid.org` while `ORCID_ISSUER` defaulted to `https://orcid.org` could silently split a deployment across sandbox and production endpoints. The `.env.example` now lists a PRODUCTION block as the default and a commented SANDBOX block for dev/staging.
  - **Redis-backed express-session store.** Sessions now persist in Redis via `connect-redis` (reusing the existing BullMQ `ioredis` connection) instead of the default in-memory store, so the `req.session.orcidProfile` bridge between `/orcid/callback` and `/orcid/finalize` survives backend restarts and works across replicas.
  - **Redact tokens in logs.** Added a `redactTokens()` helper used by the ORCID callback and confirmation handlers so OAuth `access_token` / `refresh_token` / `id_token` values are no longer written to logs.

- b94577a: Security hardening for the ORCID OAuth login flow (PR 2 of issue #817).
  - **Account-takeover guard.** The callback and the finalize endpoints now both refuse to issue JWTs when the verified ORCID email matches an existing BilboMD account that is not already linked to this ORCID iD. Users are redirected to `/auth/orcid-error?reason=email_already_registered` and pointed at a BilboMD administrator to link their account. Previously the flow would silently sign the user in as the pre-existing (e.g., legacy magic-link) account.
  - **Require a primary, verified ORCID email.** The email-selection fallback that accepted any verified email — and then any email at all — has been removed. If an ORCID profile has no `primary && verified` email, the user is redirected to `/auth/orcid-error?reason=no_primary_verified` with instructions to update their ORCID profile. Closes the related "Pending status" dead code in the finalize handler.
  - **Verify the ID token and check the nonce.** The hand-rolled axios `POST /oauth/token` is replaced with `openid-client.authorizationCodeGrant`, which validates the ID-token signature against the discovered JWKS, the `iss`/`aud` claims, the `nonce` (matched to the cookie set in `handleOrcidLogin`), and the `state`. Identity claims (`sub`, `given_name`, `family_name`, `name`) now come from the verified ID token rather than from a separate unauthenticated API call. The Public-API call is kept only for the email (not returned by the `openid` scope).
  - **Tighten state/nonce cookies.** `handleOrcidLogin` cookies switched from `SameSite=None` to `SameSite=Lax` (ORCID redirects back to the same origin) and gained a 5-minute `maxAge` so abandoned sign-in flows cannot leave state behind.
  - **Friendlier error page.** `OrcidError.tsx` now renders human-readable explanations for `no_primary_verified`, `email_already_registered`, `token_exchange`, `missing_id_token`, `userinfo_fetch`, `finalize`, and `session` reasons.

### Patch Changes

- 5c15d8a: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).
- Updated dependencies [5c15d8a]
- Updated dependencies [e2d4125]
  - @bilbomd/md-utils@1.1.16
  - @bilbomd/mongodb-schema@2.7.0

## 2.8.6

### Patch Changes

- 29200d1: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).
- Updated dependencies [29200d1]
  - @bilbomd/md-utils@1.1.15

## 2.8.5

### Patch Changes

- 73c535c: Fix OF3 pipeline issues and add Jobs runtime column.
  - Correct the OpenFold3 GitHub link in the OF3 job form instructions to point to the right repository (aqlaboratory/openfold-3)
  - Add "Experimental - Please report problems to Scott" label to the OF3 job form header
  - Fix 404 error on the OF3 "Download Example Data" button by wiring up the missing backend route and handler
  - Add a Runtime column to the Jobs table showing wall-clock duration from submission to completion for all job types (live for running jobs)

## 2.8.4

### Patch Changes

- 6502a18: Fix OF3 and AlphaFold job submission failure caused by entity validation schema incorrectly requiring an `id` field. The `id` field is UI-only and not part of `IOpenFoldEntity` or `IAlphaFoldEntity`, so it was never present in the parsed form data, causing all submissions to fail backend validation with a 400 error.

## 2.8.3

### Patch Changes

- 3ae2172: Fix Color by Domain preset in Molstar viewer for Classic CRD jobs.

  Two-phase component creation prevents "Could not find node" errors when coloring ensemble structures. Also stores `md_constraints` in MongoDB for Classic CRD jobs so the domain-coloring preset has the constraint data it needs.

## 2.8.2

### Patch Changes

- Updated dependencies [6a693d2]
  - @bilbomd/bilbomd-types@1.6.1
  - @bilbomd/md-utils@1.1.14

## 2.8.1

### Patch Changes

- Updated dependencies [d82f306]
  - @bilbomd/mongodb-schema@2.6.1
  - @bilbomd/md-utils@1.1.13

## 2.8.0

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
  - @bilbomd/md-utils@1.1.12

## 2.7.8

### Patch Changes

- 6ca5249: Harden Docker Compose deployments: remove Docker socket mount from worker, add no-new-privileges to all services, set read_only root filesystem on worker containers with /tmp tmpfs, and drop all Linux capabilities from worker. Addresses F-7 pen test finding (Docker socket privilege escalation).
- 24b6dc2: Add per-account OTP attempt counter to prevent brute-force of magic link tokens. After 5 failed attempts (expired OTP submissions), the OTP is nulled and the user must request a new magic link. Addresses F-1 pen test finding (per-account rate limiting).
- b41b107: Add custom seccomp profile blocking AF_ALG sockets (CVE-2026-31431) and other dangerous syscalls not needed by BilboMD containers. Profile applied to all services in all Docker Compose environments. Addresses F-6 pen test finding.
- be7f034: Strip all SUID/SGID bits from container filesystems before dropping to non-root user. Added to backend, ui, worker-base, worker, scoper-base, and scoper Dockerfiles. Addresses F-6 pen test finding (SUID binary privilege escalation).
- Updated dependencies [e4aa0b3]
- Updated dependencies [24b6dc2]
  - @bilbomd/md-utils@1.1.11
  - @bilbomd/mongodb-schema@2.5.5

## 2.7.7

### Patch Changes

- 0b03fac: Fix critical security vulnerabilities: NoSQL injection in OTP auth flow and CHARMM system directive RCE.

  Cast `email` and `otp` inputs to string before Mongoose queries to prevent MongoDB operator injection. Enable `mongoose.set('sanitizeFilter', true)` globally as defence-in-depth. Add keyword allowlist to `isValidConstInpFile` to reject CHARMM directives (`system`, `open`, etc.) that could execute arbitrary OS commands when the constraint file is STREAMed by the worker.

## 2.7.6

### Patch Changes

- 964095e: Surface step progress messages on the public job page. The FoXS step now writes periodic progress text (e.g. "FoXS: 1800/3600 (50%)") to the MongoDB step message alongside the BullMQ update. The public job API now includes steps data, and the public job progress box displays the latest step message below the progress bar.
- Updated dependencies [964095e]
  - @bilbomd/bilbomd-types@1.5.4
  - @bilbomd/md-utils@1.1.10

## 2.7.5

### Patch Changes

- 8dac70d: Fix admin/manager access to MD Movies from other users' jobs. Admins and Managers can now stream movie files and fetch movie metadata for any job, consistent with their ability to view all jobs. Regular users are still restricted to their own jobs.

## 2.7.4

### Patch Changes

- ccdad28: Enable BilboMD AlphaFold pipeline on local GPU hosts (initial target: epyc, 2× NVIDIA A100) and implement the OpenMM engine path for the SANS pipeline.

  ### AlphaFold pipeline (local GPU)

  Adds `processBilboMDAlphaFoldJob` — a new worker pipeline that runs ColabFold in a
  sibling Docker container via the host Docker socket, then continues through the existing
  OpenMM minimize / heat / md / FoXS / MultiFoXS path. `bilboMdHandler` now routes
  `alphafold` jobs to this local pipeline when `USE_NERSC=false`; CHARMM AlphaFold
  remains NERSC-only.

  New env vars (see `infra/.env.example`):
  - `HOST_UPLOAD_DIR` — host-side path that backs DATA_VOL inside the worker
  - `HOST_COLABFOLD_CACHE` — host-side path for the ~50GB ColabFold weights cache
  - `COLABFOLD_IMAGE` — overridable image tag (default `bl1231/bilbomd-colabfold:latest`)
  - `COLABFOLD_TIMEOUT_MS` — per-AF-run timeout in ms (default 1h)
  - `DOCKER_GID` — host docker group GID; added to the worker container via `group_add`
    so the non-root `bilbo` user can access `/var/run/docker.sock`

  ### Bug fixes
  - **Docker socket permissions**: worker's non-root user (`bilbo`) now gets the host
    docker group added via `group_add` in both epyc Compose files, fixing
    "permission denied on /var/run/docker.sock" when spawning sibling containers.
  - **ColabFold working directory**: added `--workdir /bilbomd/work` to the `docker run`
    args so `colabfold_batch` resolves the relative `af-entities.fasta` path correctly
    against the mounted volume.
  - **AutoRg step display**: AlphaFold jobs now initialize the `autorg` step as `Success`
    (with computed Rg values) at submission time rather than `Waiting`, since AutoRg runs
    as a submission precondition and is never re-run by the worker pipeline.

  ### OpenMM SANS pipeline

  Previously all OpenMM function calls in `bilbomd-sans.ts` were commented out, causing
  OpenMM SANS jobs to skip MD entirely and fail at Pepsi-SANS with no PDB files. Now wires
  up `prepareOpenMMConfig`, `runOmmMinimize`, `runOmmHeat`, `runOmmMD`, and a new
  `mirrorOmmMdToPepsiSANS` step that symlinks PDB frames from `openmm/md/rg_{N}/` into
  `pepsisans/rg{N}/` for Pepsi-SANS to consume. `remediatePDBFiles` is correctly skipped
  for OpenMM since its PDBs already use standard chain IDs.

  ### Operator setup on epyc
  1. Find the host docker GID: `getent group docker | cut -d: -f3`
  2. Add `DOCKER_GID=<value>` to `.env.prod`.
  3. Pre-create `/bilbomd/colabfold-cache` on the host.
  4. Pull and prime the ColabFold weights:
     ```
     docker pull $COLABFOLD_IMAGE
     docker run --rm -v /bilbomd/colabfold-cache:/cache $COLABFOLD_IMAGE \
       colabfold_batch --download-only
     ```
  5. Set `ENABLE_BILBOMD_ALPHAFOLD=true` and `USE_NERSC=false` in `.env.prod`.

## 2.7.3

### Patch Changes

- Updated dependencies [d0504b0]
  - @bilbomd/bilbomd-types@1.5.3
  - @bilbomd/md-utils@1.1.9

## 2.7.2

### Patch Changes

- 682fd84: Fix DNA/RNA residue handling in both CHARMM and OpenMM pipelines.

  OpenMM: `minimize.py` now calls `Modeller.addHydrogens(forcefield)` after PDBFixer so that DNA/RNA residues get all required hydrogen atoms (PDBFixer alone misses some, causing a "No template found" crash at system creation).

  CHARMM: `constraintUtils.ts` segment-ID mapping now correctly handles DNA/RNA chains. `parseInpConstraints` strips the mol-type prefix (PRO/DNA/RNA/CAR/CAL) to extract the real chain ID from pdb2crd segids (e.g. `DNAD` → `D`). `generateInpFromConstraints`/`convertYamlToInp` accept an optional `chainSegidMap` built by the new `buildChainSegidMap` utility, so YAML→INP conversion emits the correct segid for each chain instead of always defaulting to `PRO{chain}`.

- Updated dependencies [682fd84]
  - @bilbomd/md-utils@1.1.8

## 2.7.1

### Patch Changes

- 0fda064: CORS allowed origins are now derived at runtime from `BILBOMD_URL` and `BILBOMD_UI_PORT`, fixing CORS errors for external users installing BilboMD on their own hardware. An optional `CORS_ALLOWED_ORIGINS` env var (comma-separated) is also supported for additional origins.

## 2.7.0

### Minor Changes

- e99111b: Add admin-only BullMQ dashboard access. Admins can now open the bull-board queue dashboard via a new sidebar link. Protected by nginx auth_request using the session cookie, so no unauthenticated access is possible.

### Patch Changes

- 57f8495: Bump non-major npm dependencies (bullmq, vite, vitest, react-router, openid-client, prettier, typescript, and others).
- Updated dependencies [57f8495]
  - @bilbomd/bilbomd-types@1.5.2
  - @bilbomd/md-utils@1.1.7
  - @bilbomd/mongodb-schema@2.5.4

## 2.6.4

### Patch Changes

- Updated dependencies [e24f1c6]
  - @bilbomd/mongodb-schema@2.5.3
  - @bilbomd/md-utils@1.1.6

## 2.6.3

### Patch Changes

- bf1837b: Replace npm-run-all with pnpm && chaining in all build scripts. Removes an unnecessary dependency that called npm run internally rather than pnpm run.

## 2.6.2

### Patch Changes

- ba1931f: Add SAXS curve preview with Guinier region highlight to the Classic job submission form.

## 2.6.1

### Patch Changes

- 4923ccb: Add structured logging with JSON file output and request context propagation.

  File transports now emit JSON for machine-parseable log ingestion (Loki, Elasticsearch, etc.). Console output remains colorized human-readable text.

  Backend gains `AsyncLocalStorage`-based request context: every log line within an HTTP request automatically includes `requestId` without threading `req` through callers. Key controller call sites migrated from string interpolation to structured object fields.

- 7d8ebdc: Update all npm dependencies to latest minor/patch versions. Includes axios 1.15, bullmq 5.73.1, @bull-board 6.21, nodemailer 8.0.5, react 19.2.5, vite 8.0.7, vitest 4.1.3, turbo 2.9.5, and MUI 7.3.10.
- Updated dependencies [82d0bf4]
  - @bilbomd/mongodb-schema@2.5.2
  - @bilbomd/bilbomd-types@1.5.1
  - @bilbomd/md-utils@1.1.5

## 2.6.0

### Minor Changes

- f3ca090: Add support for mmCIF (.cif) file uploads in Classic/pdb and Auto job types.

  Users can now upload AlphaFold 3 (or any standard mmCIF) files directly into BilboMD without manual conversion. The frontend and backend validate chain IDs and residue names from the `_atom_site` loop block using the same `SUPPORTED_PDB_RESIDUES` allowlist used for PDB validation. The worker converts CIF to PDB at pipeline start using biopython before CHARMM or OpenMM processing.

### Patch Changes

- Updated dependencies [f3ca090]
  - @bilbomd/bilbomd-types@1.5.0

## 2.5.13

### Patch Changes

- d9a702d: Update all dependencies. Patch/minor bumps across the board: bullmq, dotenv, mongoose, eslint, molstar, react-router, msw, vite, sass-embedded, @types/node, turbo. Bump @types/nodemailer from ^7 to ^8 to match the already-upgraded nodemailer v8 runtime.
- Updated dependencies [d9a702d]
  - @bilbomd/md-utils@1.1.4
  - @bilbomd/mongodb-schema@2.5.1

## 2.5.12

### Patch Changes

- eeb1eed: Fix Dependabot PRs failing CI due to pnpm frozen lockfile mismatch. CI now skips --frozen-lockfile when the PR author is dependabot[bot].
- fc1be50: Add PDB residue validation to reject unsupported residues at job submission time. PDB files containing residue names not handled by pdb2crd.py now return a clear error message listing the offending residues, rather than silently failing during job processing.
- fc1be50: Move the supported PDB residue list to a single constant (`SUPPORTED_PDB_RESIDUES`) in `@bilbomd/bilbomd-types`, shared by both the backend validator and the frontend `hasAllowedResiduesOnly` check. Eliminates the risk of the two lists diverging silently. Also adds common ions (MG, CA, ZN, etc.) and HSD to the allowed set, and adds the missing `pdbCheck()` to the Auto job form schema.
- Updated dependencies [fc1be50]
  - @bilbomd/bilbomd-types@1.4.1

## 2.5.11

### Patch Changes

- 474cef7: Add results_ready flag to track results packaging outcome independently of job status.

  Jobs that complete all MD science steps but fail during final tar.gz creation now remain
  Completed rather than Failed. A new results_ready boolean field (false by default) is set
  to true only after a successful archive is created, making the packaging outcome observable.

  The UI disables the Download Results button and shows a warning when results_ready is false,
  and surfaces download errors to the user via an Alert instead of silently logging to console.

- Updated dependencies [474cef7]
  - @bilbomd/mongodb-schema@2.5.0
  - @bilbomd/bilbomd-types@1.4.0
  - @bilbomd/md-utils@1.1.3

## 2.5.10

### Patch Changes

- 0537640: Upgrade major npm dependencies: TypeScript 6.0, Vite 8, @vitejs/plugin-react 6, jsdom 29, @types/supertest 7.
  - Update `vite.config.ts` to use `rolldownOptions` (renamed from `rollupOptions` in Vite 8)
  - Fix `vi.mock` factory JSX hoisting incompatibility introduced by @vitejs/plugin-react 6
  - Update eslint-config peer dependency to accept TypeScript 5 or 6

- Updated dependencies [0537640]
  - @bilbomd/md-utils@1.1.2

## 2.5.9

### Patch Changes

- be1e0a5: Make SMTP mail settings fully configurable via environment variables. Adds support for `BILBOMD_MAILER_SECURE` (TLS toggle) and optional `BILBOMD_MAILER_USER`/`BILBOMD_MAILER_PASS` (SMTP auth) in all three apps. Worker and Scoper now respect `BILBOMD_MAILER_HOST` and `BILBOMD_MAILER_PORT` from env instead of hard-coded values. Existing deployments are unaffected — all new vars default to current behavior.
- 8a65390: Add `ENABLE_CHARMM_ENGINE` env var to allow deployments to disable the CHARMM md_engine option in all job forms. When set to `false`, the CHARMM radio button is disabled and forms default to OpenMM.

## 2.5.8

### Patch Changes

- 2cb627a: Fix two startup crashes: use `ipKeyGenerator` helper in `publicJobLimiter` to satisfy express-rate-limit v8 IPv6 validation, and demote swagger JSON write failure from fatal (`process.exit`) to a non-fatal warning (the file is not used at runtime).

## 2.5.7

### Patch Changes

- 976468f: Fix OpenMM base dat file path so the minimized PDB FoXS result is correctly found and copied to results/. This restores the 1-state ensemble model in the FoXS Ensemble Chi² residuals chart for OpenMM jobs.
- 976468f: Refactor FoXS data layer: split downloadController into foxsController + foxsDataService + foxsParser, decouple business logic from HTTP, eliminate duplicate type definitions, add unit tests.

## 2.5.6

### Patch Changes

- c14c67c: Fix OpenMM base dat file path so the minimized PDB FoXS result is correctly found and copied to results/. This restores the 1-state ensemble model in the FoXS Ensemble Chi² residuals chart for OpenMM jobs.

## 2.5.5

### Patch Changes

- bb4c436: fix FoXS Analysis bug where the 1-state model is not being displayed.

## 2.5.4

### Patch Changes

- 6414ada: Fix FoXS Analysis tab not displaying 1-state ensemble correctly. Backend now sorts multi_state_model files numerically before serving, so filesystem order no longer affects the result. Frontend now derives ensemble size labels from the filename instead of the array index.

## 2.5.3

### Patch Changes

- bb0acc6: Fix critical security vulnerabilities and improve code quality. Replace unsafe environment variable fallbacks with getEnvVar() to prevent empty JWT/session secrets. Update all console.log statements to use winston logger for consistent structured logging. Remove JWT error exposure in API responses and fix inefficient code patterns.

## 2.5.2

### Patch Changes

- c4a1f47: Add comprehensive unit tests for verifyJWT and jobCleaner middleware functions
  - Add 9 tests for verifyJWT middleware covering authentication flows, error handling, and token validation
  - Add 9 tests for jobCleaner middleware covering database cleanup, filesystem operations, and error handling
  - Achieve 98.46% statement coverage and 87.5% branch coverage for middleware
  - All tests use proper TypeScript types with zero `any` usage

- a8a0abb: Add test coverage display to README
  - Add json-summary reporter to backend and worker vitest configs
  - Add json-summary reporter to UI vite config
  - Create coverage update script for GitHub Actions
  - Add coverage-report job to CI workflow
  - Add test coverage table to README with automatic updates on main branch pushes

- 73bde5f: Convert promise chains to async/await for better readability
  - Converted `.then()` chains to async/await in job controller files
  - Updated createJob.ts: replaced Promise.all().then() with separate await and reduce
  - Updated sansJobController.ts: replaced Promise.all().then() with separate await and reduce
  - Added comprehensive tests for job quota checking logic (6 tests, 100% passing)
  - Improves code readability by using modern async/await patterns instead of promise chaining

- cebfddb: bump nodejs to v24.13.1
- 624082c: Fix TypeScript build errors related to schema type inference and ObjectId type handling. Added explicit type annotations to assetsSchema and resultsSchema to resolve BSON dependency issues. Updated worker and backend to properly handle user field as either ObjectId or populated IUser object.
- 654aa2c: Refactor getJobs.ts to remove duplicate code and improve test coverage
  - Removed duplicate resolveUsername helper function (was defined twice in the same file)
  - Replaced console.log with proper logger.error in error handling
  - Added comprehensive test coverage for getAllJobs and getJobById functions (22 tests, 87% line coverage)
  - Fixed TypeScript type safety in test mocks

- Updated dependencies [cebfddb]
- Updated dependencies [624082c]
- Updated dependencies [190fe68]
  - @bilbomd/mongodb-schema@2.4.1
  - @bilbomd/md-utils@1.1.1

## 2.5.1

### Patch Changes

- c541a29: Update dependencies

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
  - @bilbomd/md-utils@1.1.0

## 2.4.3

### Patch Changes

- 1d0c4f5: Update nodejs
  Update pnpm
  Update all deps
  Fix some typescript errors that surfaced.
- Updated dependencies [1d0c4f5]
  - @bilbomd/mongodb-schema@2.3.5
  - @bilbomd/md-utils@1.0.20

## 2.4.2

### Patch Changes

- 0daf2a4: improved cicd pipeline
- Updated dependencies [0daf2a4]
  - @bilbomd/bilbomd-types@1.3.3
  - @bilbomd/md-utils@1.0.19
  - @bilbomd/mongodb-schema@2.3.4

## 2.4.1

### Patch Changes

- 34ef235: Update all dependencies with minor or patch level bumps
- 690bed9: Update mongoose from v8 to v9.
  Split `backend` tests into unit and integration
- 5570492: Update mongodb-memory-server to v11
- Updated dependencies [34ef235]
- Updated dependencies [690bed9]
  - @bilbomd/md-utils@1.0.18
  - @bilbomd/bilbomd-types@1.3.2
  - @bilbomd/mongodb-schema@2.3.3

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
  - @bilbomd/md-utils@1.0.17

## 2.3.1

### Patch Changes

- da97649: Refresh dependencies across the workspace to pick up recent bug fixes and minor improvements. No schema/API changes and no expected breaking changes.
  - Backend/Worker/Scoper: `bullmq@5.66`, `mongoose@8.20.3`, `winston@3.19`, `cron@4.4`
  - UI: `react@19.2.3`, `react-dom@19.2.3`, `@mui/x-data-grid@8.22`, `recharts@3.6`, `molstar@5.4.2`
  - Tooling: `vite@7.3`, `@vitejs/plugin-react@5.1.2`, `vite-tsconfig-paths@6.0.1`, `jsdom@27.3`, `sass-embedded@1.96`, `eslint@9.39.2`, `@typescript-eslint@8.50`, `@types/node@25`
  - Lint/tests: small cleanups to silence unused vars/imports in a few UI tests; no behavioral changes.

- Updated dependencies [da97649]
  - @bilbomd/mongodb-schema@2.3.1
  - @bilbomd/md-utils@1.0.16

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
  - @bilbomd/md-utils@1.0.15

## 2.2.0

### Minor Changes

- 53937de: Add optional charmm params to mongo job schema
  Add helper function in backend to calculate Rg range for md runs
  Replace the per-job Rg range calculation with the pre-calculated Rg range from Mongo Job document
  Enhance the `BilboMDJobDTO` to support richer information for MongoDB Detail component

### Patch Changes

- 03f9762: Add helper functions to resolve usernames of all jobs
- Updated dependencies [53937de]
  - @bilbomd/mongodb-schema@2.2.0
  - @bilbomd/bilbomd-types@1.3.0
  - @bilbomd/md-utils@1.0.14

## 2.1.4

### Patch Changes

- 9dbaa93: Fix bug in backend job filtering for non-admin users

## 2.1.3

### Patch Changes

- 1c71d30: Update npm dependencies
- Updated dependencies [1c71d30]
  - @bilbomd/mongodb-schema@2.1.2
  - @bilbomd/md-utils@1.0.13

## 2.1.2

### Patch Changes

- b107fdb: Manually trigger patch to all packages
- Updated dependencies [b107fdb]
  - @bilbomd/bilbomd-types@1.2.1
  - @bilbomd/md-utils@1.0.12
  - @bilbomd/mongodb-schema@2.1.1

## 2.1.1

### Patch Changes

- 3b0da23: Add Example Data option for Alphafold jobs
  Adjust all `config.ts` to support boolean toggles for pipeline availability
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
  - @bilbomd/md-utils@1.0.11

## 2.0.6

### Patch Changes

- a4082e0: update for CVE-2025-64756
- Updated dependencies [a4082e0]
  - @bilbomd/mongodb-schema@2.0.2
  - @bilbomd/md-utils@1.0.10

## 2.0.5

### Patch Changes

- 744b0d5: Fix bug in public SANS jobs where ip_hash not getting added to mongodb entry

## 2.0.4

### Patch Changes

- 009fac1: Bump `backend` to include tsconfig changes

## 2.0.3

### Patch Changes

- a591ec7: Use `bilbomd@lbl.gov` support email.
  Fix some broken tests
  Enable a bare bones minimal `/settings/safety` landing page for users to request account deletion.

## 2.0.2

### Patch Changes

- c417040: Update all pnpm dependencies
- Updated dependencies [c417040]
  - @bilbomd/mongodb-schema@2.0.1
  - @bilbomd/md-utils@1.0.9

## 2.0.1

### Patch Changes

- be9ac82: Change default prod cookie `sameSite` from `none` to `lax`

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
  - @bilbomd/md-utils@1.0.8

## 1.28.3

### Patch Changes

- 2335ee6: Update license as per IPO
- Updated dependencies [2335ee6]
  - @bilbomd/md-utils@1.0.7
  - @bilbomd/mongodb-schema@1.12.2

## 1.28.2

### Patch Changes

- fce115a: Update nodejs and dependencies
- Updated dependencies [fce115a]
  - @bilbomd/md-utils@1.0.6

## 1.28.1

### Patch Changes

- 578d870: Add LBL license
- Updated dependencies [578d870]
  - @bilbomd/md-utils@1.0.5
  - @bilbomd/mongodb-schema@1.12.1

## 1.28.0

### Minor Changes

- 3091aeb: Remove dedicated BullMQ queue to process PDB to CRD conversion.
  Add extra step in the worker to do conversion instead.

## 1.27.3

### Patch Changes

- 06d26e3: Purge old BilboMD Multi jobs
- 3e2f5b4: Update pnpm and dependencies
- Updated dependencies [3e2f5b4]
  - @bilbomd/md-utils@1.0.4

## 1.27.2

### Patch Changes

- Updated dependencies [e110840]
  - @bilbomd/mongodb-schema@1.12.0
  - @bilbomd/md-utils@1.0.3

## 1.27.1

### Patch Changes

- Updated dependencies [9d755b6]
  - @bilbomd/mongodb-schema@1.11.0
  - @bilbomd/md-utils@1.0.2

## 1.27.0

### Minor Changes

- 1cfa2b1: Store `md_constraints` in mongodb

### Patch Changes

- 8ad9b70: Implement charmm const to openmm const conversion & validation
  Implement openmm const to charmm const conversion & validation
- Updated dependencies [1cfa2b1]
- Updated dependencies [02969d1]
  - @bilbomd/mongodb-schema@1.10.0
  - @bilbomd/md-utils@1.0.1

## 1.26.3

### Patch Changes

- 54283b0: Make sure largest rigid body becomes fixed.
- 361341d: Fix **BilboMD Auto** pipeline on hyperion when md_engine is `OpenMM`.

## 1.26.2

### Patch Changes

- 3a61d44: Update pnpm dependencies
- Updated dependencies [3a61d44]
  - @bilbomd/mongodb-schema@1.9.4

## 1.26.1

### Patch Changes

- 8aa0093: Add pae_cutoff and leiden_resolution to PAE Jiffy

## 1.26.0

### Minor Changes

- 8cba652: Complete refactor of `pae_ratios.py`
  - Renamed to `pae2const.py`.
  - Added numerous CLI arguments to adjust the clustering behavior.
  - Improved ability to detect "weak" off-diagonal regions in the PAE matrix.

### Patch Changes

- aa20f7f: For got to add a changeset for removing --pae-power
- 3a183a5: Fixed `autorg.py` so it will handle SAXS dat files with extra stuff at the beginning or end.
- 34c6f21: Update all deps
- Updated dependencies [34c6f21]
  - @bilbomd/mongodb-schema@1.9.3

## 1.25.0

### Minor Changes

- 156f701: Added a visual feedback to PAE Jiffy.
  - Add new af2pae routes and controllers to the backend
  - Add new RTK Querys and slices to the frontend
  - Add new React Component to display the PAE matrix and the calculated const rigid/fixed regions.

## 1.24.2

### Patch Changes

- 67e9cb5: add biopython to backend docker image

## 1.24.1

### Patch Changes

- f17071f: move python `pae_ratios.py` script to tools/python
  move python `pdb2crd.py` script to tools/python
  move segid mol type util functions to `pdb_utils.py` script in tools/python

## 1.24.0

### Minor Changes

- c787560: Refactor the af2pae route and controller to use `pae_ratios.py` directly instead of queing to run the pdb2crd code in worker.

## 1.23.6

### Patch Changes

- dbe5618: Cleanup the node mailer code

## 1.23.5

### Patch Changes

- fb148b1: Fixes to `multi_foxs` steps for the NERSC deployment
  - adjust backend `getFoxsBilboData` to look in the `openmm/md` directory for results
  - adjust the worker `run-multifoxs.py` script to accept various command line args.
- 4e3b5a9: Fix nodemailer `defaultLayout` which should be a string NOT a boolean, but also must be defined otherwise you get `main` as your email template. So it seems we need to define it as an empty string so that we can override it later with our custom template.

## 1.23.4

### Patch Changes

- 8cc2f8f: fix a bug in the mailer that was hardcoding a boolean `false` as tthe literal template name for all emails. yuck!

## 1.23.3

### Patch Changes

- a56cf6a: Make backend and ui more resilient to missing FoXS data files.
  Added a utility bash script for fetching the latest semver tags for all the bilbomd apps.

## 1.23.2

### Patch Changes

- 0c52175: Refactor `backend` job handlers to accept `md_engine` (CHARMM or OpenMM) and handle it appropriately.
  - Classic/PDB - accepts and adjusts steps accordingly
  - Classic/CRD - rejects and informs caller
  - Auto - accepts and adjusts steps accordingly
  - AF - accepts and adjusts steps accordingly

  Refactor `worker` pipeline code to handle `md_engine`
  - `apps/worker/src/services/pipelines/bilbomd-auto.ts` now accepts OpenMM
  - `apps/worker/src/services/functions/openmm-functions.ts` allows both `IBilboMDPDBJob` and `IBilboMDAutoJob` Job types.

## 1.23.1

### Patch Changes

- 3158ff6: testing GitHub Action CI pipeline and teh ability to tag images with semver value.
- Updated dependencies [3158ff6]
  - @bilbomd/mongodb-schema@1.9.2

## 1.23.0

### Minor Changes

- d494d1f: This PR resulting in complete removal of BioXTAS and ATSAS as dependencies
