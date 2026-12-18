# @bilbomd/bilbomd-types

## 1.24.0

### Minor Changes

- bdf5786: Accept ligand SDFs with Classic PDB, Auto and SANS jobs. Validate each ligand against the structure, resolve known cofactors at submission when the site permits RCSB lookups, and preserve local SDFs on resubmission.

## 1.23.0

### Minor Changes

- 71d44ac: Add "Report a bug" and "Suggest an idea" buttons to the header, next to the account menu. Bug reports include browser details and this visit's failed requests and page errors, and the dialog shows exactly what will be sent first. Reports are saved in a new `userreports` collection and emailed to staff (`BILBOMD_STAFF_EMAILS`, or every active Admin when that is unset), with replies going to the user. Admins can page through, annotate, close, and reopen them in a new "User feedback" section of the Admin panel.

## 1.22.3

### Patch Changes

- 2c80dec: Accept mmCIF uploads that lack the optional `_atom_site.occupancy` / `_atom_site.B_iso_or_equiv` columns (filled with 1.0 / 0.0) instead of failing with a Biopython KeyError. CIF conversion now runs as a visible "Convert mmCIF to PDB" (`cif2pdb`) job step, on both the beamline and NERSC paths, and reports failures as one readable line instead of a Python traceback.

## 1.22.2

### Patch Changes

- 466f47c: `importConstraintsFromData`: a segment whose `residues` isn't `{ start, stop }` (e.g. `"1:10"`) is now left out with a problem, instead of being widened to the whole segment. Merging several fixed bodies into one is reported as a note rather than a problem, since nothing is lost.
- cbbba21: `importConstraintsFromData`: with the structure given, a selection by segid alone that the structure doesn't have is left out with a problem, instead of being read as the chain its name suggests (which can be the wrong chain, e.g. PROA when protein chain a is PROA and chain A is DNA).

## 1.22.1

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

## 1.22.0

### Minor Changes

- 9bd98a4: The job forms' constraints editor can start from an OpenMM constraints YAML or a constraints JSON file, as well as a `const.inp`. That covers `openmm_const.yml`, the full `openmm_config.yaml` or `bilbomd_job.json` (its `md_constraints`) from a BilboMD results download, and the `constraints` JSON the API takes. Files are read in the browser. Several fixed bodies are merged into one, since OpenMM holds all of them in place. Fields other than `chain_id`, `segid`, `residues` and `whole_segment` are left out and listed for the user. New in `@bilbomd/bilbomd-types`: `importConstraintsFromData`.

### Patch Changes

- bf1937e: Fix resubmit: starting from a job's stored constraints showed "Unknown field(s): _id". `inputFromStored` now drops the `_id`/`id` that MongoDB adds to every stored body, segment and residue range, along with the other stored metadata. Fields it doesn't recognise are still kept, so the validator still rejects them.

## 1.21.1

### Patch Changes

- 33ce933: The Classic (PDB and CRD/PSF), SANS and resubmit forms no longer upload a `const.inp`. A new constraints editor reads the chosen structure file in the browser, using the same readers as the server. It edits one fixed body and up to 20 rigid bodies as segments with residue ranges or whole segments. Constraints are checked with the server's own validator as you edit, and CHARMM jobs show a preview of the `const.inp` BilboMD will write. The form submits them as JSON in the `constraints` field.

  An existing `const.inp` can still be used as a starting point. It is read in the browser and its text is never sent: segids are matched to the structure's chains, anything other than defines, `cons fix` and `shape desc` is reported and left out, and a file with several `cons fix` commands asks which one is the fixed body. Resubmit starts from the original job's constraints. For older CRD/PSF jobs it reads the original `const.inp` instead.

  `importConstraintsFromConstInp` takes an optional `structure`, used to match segids to chains in PDB mode.

## 1.21.0

### Minor Changes

- e4830a2: Add a structured constraints model, the first step in replacing uploaded CHARMM `const.inp` files. New in `@bilbomd/bilbomd-types`:

  - `validateConstraintsInput` validates constraints sent as JSON against the uploaded structure. Structures are read by `readPdbSegments`, with segids named the way pdb2crd names them, or by `readPsfSegments`.
  - `writeConstInp` and `toOpenMMConstraints` turn the validated constraints into the CHARMM constraint file and the OpenMM constraints.
  - `importConstraintsFromConstInp` reads an old `const.inp` into the new format (for use in the browser).

  Constraint segments in `md_constraints` gain optional `segid` and `whole_segment` fields. Nothing uses these yet, so behaviour is unchanged.

### Patch Changes

- 1df62b3: Security: CHARMM no longer streams constraint text written by users. Classic PDB, Classic CRD/PSF and SANS jobs accept constraints as JSON in a new `constraints` field. The backend validates them against the uploaded structure, then writes the only constraint file the MD engine reads: `const.inp` for CHARMM or `openmm_const.yml` for OpenMM. It also stores `md_constraints` when the job is created; previously a failure there was only logged.

  Until uploads are removed, an uploaded `inp_file` is still accepted. It is read into the same structured form, validated the same way, deleted, and replaced by a file BilboMD writes. Files with commands other than `define`, `cons fix` and `shape desc` (including `cons harm`) are now rejected.

  The worker checks that a job's `const.inp` is exactly what BilboMD writes for its stored constraints. The NERSC path no longer runs the CHARMM constraint check on an OpenMM job's `openmm_const.yml`, which made those jobs fail. `@bilbomd/bilbomd-types` adds `constraintsFromStored` and `inputFromStored`.

- 7e1ef39: Security: check every command in a CHARMM constraint (const.inp) file in full, not just how it starts. Each command must now be one of `define <name> sele … end`, `cons fix sele … end`, `cons harm … sele … end`, `shape desc <name> rigid sele … end` or `return`. Selections may use only the characters CHARMM selections need, with exactly one `end`, which must come last. Title lines are limited to plain text. This blocks `system`, `stream` and file I/O commands hidden after a valid command (`end; system "…"`) or joined on with a `-` continuation, plus `@`/`?` substitution tricks. The UI form, the backend upload check and the worker's pre-CHARMM guard all use this check.

## 1.20.0

### Minor Changes

- 5e307f2: Improve the BilboMD Multi job page. Multi jobs now have FoXS Analysis and Feedback & Validation tabs. The combined runs are listed with links, job type, status and the number of conformations each contributed, and the run whose SAXS data was used is marked. The page also shows the total number of conformations pooled for MultiFoXS. The fit assessment compares the SAXS molecular-weight estimate with the model mass when the combined runs model the same system. When their masses differ (for example a monomer and a dimer), it lists each run's mass instead.

## 1.19.0

### Minor Changes

- a2fd2cd: Constraint bodies that leave fewer than 2 flexible residues between them on a chain now get a warning (not an error) in the Classic, SANS and resubmit job forms and in the Inp Jiffy, so users know the linker has little room to move (#1101). The minimum is one shared constant, `MIN_FLEX_GAP` in `@bilbomd/bilbomd-types`, matching what `pae2const.py` enforces for Auto/AF/OF3 jobs. Uploads where a fixed body and a rigid body share residues are now rejected, and overlap checks now run on every route that takes a `const.inp` (Classic PDB, Classic CRD/PSF, SANS) in the upload schema and the job forms, before a job is created; before, only rigid↔rigid overlaps were checked, and only for Classic PDB. The `const.inp` checks read every accepted selection form (single residues, whole segments, several segids) and key by segid. `@bilbomd/bilbomd-types` adds `findConstInpOverlaps`, `constInpOverlapMessage` and `constInpCloseBodiesMessage`; `@bilbomd/md-utils` adds `findFixedRigidOverlaps` and `assertNoFixedRigidOverlaps` for YAML constraints.
- 79aad04: The Inp Jiffy can start from an existing `const.inp`: upload it with the PDB and its fixed and rigid bodies fill in the next step, checked against the PDB's chains. Anything it can't use (unknown chains, unreadable selections, `cons harm`, undefined names) is listed instead of dropped silently. `@bilbomd/bilbomd-types` adds `readConstInp`, which keeps each segid, reads single residues, whole segments (`segid HETA`), several segids per range and 4-letter keyword abbreviations, and reports the commands it skipped. `parseConstInp` (used for `md_constraints` and the OpenMM constraints) still reads only `resid a:b .and. segid S` defines, so its output is unchanged. New rigid bodies in the jiffy no longer reuse an ID after a delete.
- df5afc9: OpenMM Classic PDB and SANS jobs no longer run with fewer constraints than their `const.inp` asks for. The OpenMM conversion only reads `define NAME sele ( resid A:B .and. segid S ) end`, and used to drop any other selection (whole segids, single residues, several segids per range), names no define sets, and commands such as `cons harm`, with no warning. Such files are now rejected at upload, in the job forms and in the backend, with a message naming the lines. CHARMM jobs are unchanged. The worker logs a warning if an older OpenMM job's `const.inp` has lines it will not apply. `@bilbomd/bilbomd-types` adds `findOpenMMIgnoredConstInpLines` and `openmmConstInpMessage`.

## 1.18.0

### Minor Changes

- c0b6709: Show an interactive bead-and-spring schematic, with a linear chain view, of the generated const.inp in the const.inp Jiffy (Preview & Download step) and the PAE Jiffy, and behind a "Show schematic" button in the job page's MD Constraints. Every constraint view (chain track, schematic, 3D viewer's Color by Domain) now shares one palette, with a color per rigid body. In the schematic, fixed segments are pinned, each rigid body moves as one piece, and flexible linkers coil when slack and turn orange at full stretch. The const.inp parser moves from md-utils into bilbomd-types (`parseConstInp`, `segidToChainId`) so the UI and the worker share one parser; md-utils behaviour is unchanged.

## 1.17.2

### Patch Changes

- 00a7dd1: Reject constraint files in which two `shape desc` lines share a name (for example `dock1` twice). CHARMM treats the repeat as a change to the earlier rigid body, not a new one, so a copy-paste typo silently dropped a rigid body. The job forms and the backend now explain the problem and ask for unique names.
- 0362714: Handle long const.inp commands the way CHARMM reads them. CHARMM cuts input lines over 200 characters short, and the MD steps run with `bomlev -2`, so an over-long `cons fix` or `shape desc` line was skipped and its constraint silently dropped. The constraint file checks and the INP-to-YAML conversion for OpenMM now join `-` continuation lines before reading them, so files wrapped by the Inp Jiffy are accepted and parsed whole. Lines over 200 characters, or commands over 5000 once joined, are rejected with a clear message. pae2const.py, the YAML-to-INP conversion, and the Inp Jiffy now wrap long commands at word boundaries. The backend's upload rewrap of long const.inp lines now uses the same wrapper, so it keeps `-` continuations intact instead of appending `end` after them. pae2const.py fails instead of writing a command over 5000 characters, and inline `!` comments no longer leak into selections in the INP-to-YAML conversion.

## 1.17.1

### Patch Changes

- d83a9d9: The worker now checks a job's CHARMM constraint file right before CHARMM reads it: before the heat and MD steps, and before a NERSC job's Slurm file is made. Every line must start with one of the commands the job forms already allow (`define`, `cons fix`, `cons harm`, `shape desc`, `return`, comments and titles), and the file name must be a plain name. Otherwise the step fails with a message naming the line. The backend already checks uploads; this covers the file the worker actually uses, whatever path the job took to the queue.

  `@bilbomd/bilbomd-types` exports the keyword check as `findDisallowedConstInpLine`, and `checkConstInpText` uses it. Both now split lines on CR as well as LF and CRLF, so a bare carriage return can't hide a line from the check.

## 1.17.0

### Minor Changes

- 7a201ae: The job forms now run two structure checks that only the backend ran before, so users see these problems when they pick their files instead of after they submit:

  - A PDB with residues that share a chain and residue number (for example, a glycan numbered inside the protein's range) is rejected, with the same message as the backend. This applies to the Classic, Auto and SANS forms.
  - On the Auto form (new and resubmit), a PAE matrix whose size doesn't match the structure's residue count is rejected, with the same message as the backend. Each PAE and structure file is read and parsed once, not on every form change.

  The residue counting, PAE parsing and both messages moved from the backend into `@bilbomd/bilbomd-types`, so the form and the backend use the same code.

- 789e456: Share the structure and constraint file checks between the job forms and the backend upload validation, so a file the form accepts is one the backend accepts too. The checks now live in `@bilbomd/bilbomd-types` (`structureFileChecks.ts`).

  Behaviour that now matches on both sides:

  - Constraint files accept only `shape desc` lines (the form used to accept any `shape` line), and the backend now enforces the form's limit of 20 shape commands.
  - The form no longer accepts lowercase residue names (the backend already rejected them), and no longer flags a blank residue name. A supported residue written in lowercase, such as `ala`, now gets its own message on both sides asking for uppercase names, instead of "unsupported residue".
  - Only `MODEL` records count as models in the form, not other lines starting with `MODEL`.
  - The form now checks an empty structure or constraint file (and one that cannot be read) instead of passing it.

## 1.16.0

### Minor Changes

- 4722901: Stop showing a MultiFoXS ensemble as the "Original Model" on the FoXS Analysis tab.

  - Each entry in the FoXS data response now has a `kind`: `original`, `ensemble` or `scoper`.
  - BioEmu2 jobs have no starting model, so the UI used to show the 1-state ensemble as the "Original Model" (with c1/c2 `unk`) and leave it out of the ensemble charts. Those jobs now show no Original Model chart. The ensemble charts take the full width and include every ensemble size.
  - The Dimensionless Kratky legend and the Fit quality table also use `kind` to decide which curve is the original model.

## 1.15.0

### Minor Changes

- 02e4873: Fix and restructure the SAXS fit assessment behind the Feedback & Validation tab.

  - Model molecular weight no longer drops segments that share a chain letter and residue numbers (protein–DNA complexes were under-counted).
  - The SAXS molecular weight now uses the published Rambo–Tainer volume-of-correlation method, and the comparison is advisory: a mismatch no longer replaces the fit assessment.
  - The assessment no longer fails when a model PDB is empty or missing, when the data end below q = 0.2 Å⁻¹, or with ten or more ensemble sizes.
  - `feedback.json` and `Job.feedback` gain `version`, `findings`, `regions`, `models` and `mw`; the existing fields remain, and the molecular-weight fields can now be null.

- 9c8ab24: Compare the model's mass with the SAXS data before a job is submitted.

  - New `POST /mw-check` endpoint: takes the SAXS file and a PDB, a PSF or sequences, and returns the same molecular-weight comparison as a finished job's report.
  - The Classic (PDB and CRD/PSF), Auto, AlphaFold, OpenFold3, BioEmu2 and Scoper forms show the result above the submit button as soon as both the data and the model are present. It is advisory and never blocks submission.
  - Model mass is now counted from residues rather than listed atoms, so a structure without hydrogens is not read about 7% light. The finished-job report uses the same count.

## 1.14.1

### Patch Changes

- 4dc5ad6: Show the submitted sequences in the "Inputs & parameters" section of the job page for AlphaFold, OpenFold3 and BioEmu2 jobs: name, type, copies and length per molecule, the sequence in numbered blocks of ten, copy buttons (one sequence, or everything as FASTA) and the total size counting copies. Shared results pages show them too.

## 1.14.0

### Minor Changes

- f3ff0ec: Add the BilboMD BioEmu2 pipeline (bilbomd#1200, step 1: API only, no UI form yet). Submitting sequence entities and SAXS data to `POST /jobs/bilbomd-bioemu` runs AutoRg, then Rg-steered BioEmu2 sampling in the new `bioemu2-service` in place of MD, then FoXS and MultiFoXS. The members of the best ensembles are then polished with a restrained OpenMM minimization. The pipeline is behind `ENABLE_BILBOMD_BIOEMU` and open to Admins only, with a system-size limit (`BIOEMU_MAX_TOKENS`, default 1,000).
- f3ff0ec: Show BilboMD BioEmu2 jobs on the job page (bilbomd#1200): the BioEmu2 job type, its Rg targets and structure counts, the `bioemu` and `polish` steps in pipeline order, and FoXS and feedback tabs (no movies, since BioEmu2 samples aren't a trajectory). There is no submission form yet.

## 1.13.1

### Patch Changes

- c14e583: Reject Auto job submissions whose PAE matrix size doesn't match the structure's residue count, with a message giving both numbers. Previously these jobs were queued and failed on the worker in the `pae` step. Residues are counted the same way `pae2const.py` counts them (#1232).

  `parseCifAtomSite` now reads `_atom_site` values the way mmCIF readers do: records may wrap across lines or share a line, quoted values are unquoted, and `;` text fields and comments are handled.

## 1.13.0

### Minor Changes

- 57d5366: Add `flush()` to the job event notifier, which publishes events still held back by the throttle. `run-job` now publishes job events (as the worker does) and flushes them before it exits, and SIGTERM stops its MongoDB connection retries, so a job cancelled before it starts exits as cancelled. Job emails are now awaited, so a failed send is caught and recorded on the email step instead of becoming an unhandled rejection, and `run-job` can't exit in the middle of one.

## 1.12.0

### Minor Changes

- fa30a7b: Harden the admin users API. `GET /users` and `GET /users/:id` now return an explicit allowlist of fields instead of the raw user document, so refresh tokens, API token hashes, OTP and confirmation codes, and OAuth ids never leave the server. The response also gains the read-only fields the admin UI needs: `status`, `lastAccess`, `jobCount`, `oauthProviders`, and `emailNotifications`. `PATCH /users` refuses to let an Admin or Manager deactivate their own account or drop their own admin role, and `last_access` is now recorded on login and token refresh.

## 1.11.0

### Minor Changes

- 4b10be0: Validate and normalize experimental SAXS data the same way in the UI and the backend, so interactive and API-submitted jobs are treated equally. A single shared analyzer (`analyzeSaxsData`) now:

  - Detects data in nm⁻¹ (from the file header, the q range and the Guinier Rg) and converts q to Å⁻¹; files whose units cannot be determined are rejected with a request to state them.
  - Trims points below q = 0.005 Å⁻¹ and above q = 0.45 Å⁻¹ with a warning.
  - Warns, but no longer rejects, when fewer than 100 points remain.

  Job forms gain a "q units" selector (auto / Å⁻¹ / nm⁻¹) and show what will change in the file before submission. The API accepts the same `q_units` field and returns `saxs_warnings` with the job. Converted or trimmed files are rewritten in the job directory with the original kept as `<name>.orig`. SANS jobs are unchanged.

## 1.10.0

### Minor Changes

- 5831537: Show each chain's molecule type (PRO, DNA, RNA or CARB) in the MD Constraints display. New jobs record the types alongside their constraints; older jobs show no type chip. The public results page now receives the MD constraints too, so it shows the same display.

## 1.9.0

### Minor Changes

- 7b71a98: Job step types now include each step's start time, finish time and duration, plus the steps they were missing (openfold, reduce, rnaview, kgs, ionnet, scoper). The public job status response now also returns the job title and a whitelisted set of inputs (input file names, MD parameters, Rg range and so on), which the redesigned job page will use. No user details are exposed.

## 1.8.1

### Patch Changes

- 9ea1c49: Fix two job-event bugs found on Spin dev. Anonymous jobs were published with an owner id of `"{}"` instead of none: their `user` is an empty nested object, which `jobEventOwnerId` stringified. It now accepts only a real 24-character ObjectId. And the NERSC job monitor published an event for every NERSC job on every pass, because rewriting a step with unchanged content gives it a new subdocument `_id`. Change detection now compares only each step's status and message.

## 1.8.0

### Minor Changes

- a785312: Deleting a job now stops it. The backend's delete worker removes any not-yet-started BullMQ entries for the job and publishes a cancel message on `JOB_CANCEL_CHANNEL`; the worker running it aborts the job's AbortSignal, which kills its current external process (TERM, then KILL) and makes any further tool calls fail immediately. Cancelled jobs fail with an `UnrecoverableError`, so BullMQ doesn't retry them, and deleting a job also cancels its movie renders.

  In the worker, each job runs in an `AsyncLocalStorage` context holding its signal and `runProcess` uses it by default, so no pipeline or step signatures change. BullMQ's own processor signal is honoured too. NERSC (Slurm) jobs and running SCOPER jobs are not cancelled yet.

- c335b0e: Add χ²free (Rambo & Tainer 2013) and volatility of ratio, Vr (Hura et al. 2013), to the FoXS fit results (beta). The backend computes both for the original model and every ensemble size from the fit curves it already serves, so existing completed jobs get them too. The UI shows a new "Fit quality" table with χ², χ²free and Vr per fit. Dmax is estimated as 3 × the Guinier Rg (there is no P(r) step yet), χ²free is the median over 1000 seeded random one-point-per-Shannon-channel subsets, and Vr uses q ≤ 0.3 Å⁻¹.
- ce062e3: Publish job update events from the rest of the job lifecycle, so pages that rely on the event stream stay current for every job type. The NERSC job monitor publishes one event per job whose status, progress, steps or NERSC state changed during a monitoring pass, and none for jobs that didn't change. The multi pipeline publishes when it starts, saves progress, fails or completes. SCOPER publishes from its step, progress and results updates and when a job starts or completes. The throttled publisher moves into `@bilbomd/bilbomd-types` as `createJobEventNotifier`, shared by the worker and SCOPER, and the SCOPER image now builds that package.
- b04d274: New jobs and MD movie progress now reach the browser without polling. The backend announces each newly submitted job (a `created` event), so the owner's job list, and every Admin's and Manager's, picks it up right away. The movie enqueuer and movie worker publish a `movies` event when movies are queued, start rendering, become ready or fail, and the job page refreshes its movies from it. While the stream is connected the job page polls movies only every 2 minutes instead of every 15 seconds.
- 910d809: Push job updates to the browser instead of relying on polling. The worker publishes a small "job changed" event on Redis (`JOB_EVENTS_CHANNEL`) whenever a job's status, a step, or its progress changes, throttled to about one event per second per job. The backend forwards those events to logged-in browsers over Server-Sent Events at `GET /api/v1/jobs/events`, filtered by the same access rule as the job endpoints, with a 25s heartbeat. The UI keeps one stream per tab and invalidates the changed jobs' RTK Query tags in batches, so the job page and the Jobs list refresh within a couple of seconds. While the stream is connected, pages poll only every 2 minutes as a safety net; if it drops they go back to their old intervals.

  Deleting a job no longer removes it from the list optimistically, or refetches right after the request. The request only queues the deletion, so the row shows "Deleting" with its actions disabled until the server confirms. The delete worker announces `deleted` once the document is gone, or `delete_failed` after its last attempt. The UI nginx config gets an unbuffered, uncached location for the stream.

## 1.7.0

### Minor Changes

- b337546: Add a dimensionless Kratky plot to the FoXS analysis panel. autorg.py now emits i0, rg_exact, r2, and qrg bounds alongside the existing Rg values; the backend attaches the Guinier fit (Rg, I0, fit window) to FoXS analysis responses, computing it on demand via autorg.py and caching the result as autorg.json in the job directory so existing completed jobs benefit without reprocessing. The UI renders a dimensionless Kratky chart ((qRg)²·I(q)/I(0) vs qRg) below the I(q) plots, overlaying the experimental curve with the original model and ensemble model curves, with reference crosshairs at the globular peak position (√3, 1.104).

## 1.6.1

### Patch Changes

- 6a693d2: Fix DNA representation consistency in Molstar viewer and add domain-based coloring.
  - #768: DNA now renders consistently as cartoon (tube/slab) for both CHARMM and OpenMM pipelines. The fix uses a residue-name-based selection that recognises standard PDB names (DA, DT, DG, DC) and CHARMM names (ADE, GUA, CYT, THY) explicitly.
  - #769: Add "Color by Domain" toggle button above the Molstar viewport. When active, fixed-body regions are colored blue and rigid-body regions orange, matching the PyMol movie scheme; flexible linkers retain the default chain coloring. The button appears whenever MD constraint data is available, independent of ensemble count.

## 1.6.0

### Minor Changes

- c2137eb: Add BilboMD OF3 pipeline using OpenFold3 for structure prediction.

  OpenFold3 replaces ColabFold as the structure predictor and supports Protein,
  DNA, and RNA chains simultaneously. The downstream OpenMM MD + FoXS + MultiFoXS
  pipeline is identical to BilboMD AF. Input is a JSON query file; the best sample
  is selected by `sample_ranking_score` from OpenFold3 confidence outputs.

## 1.5.4

### Patch Changes

- 964095e: Surface step progress messages on the public job page. The FoXS step now writes periodic progress text (e.g. "FoXS: 1800/3600 (50%)") to the MongoDB step message alongside the BullMQ update. The public job API now includes steps data, and the public job progress box displays the latest step message below the progress bar.

## 1.5.3

### Patch Changes

- d0504b0: Fix UI cofactor alerts to reflect GAFF2 support for organic small molecules. Split STRIPPABLE_COFACTORS into GAFF_COFACTORS (organic, now parameterized via GAFF2) and METAL_COFACTORS (heme/porphyrins, still removed). FAD and similar molecules now show a blue info alert instead of a yellow warning.

## 1.5.2

### Patch Changes

- 57f8495: Bump non-major npm dependencies (bullmq, vite, vitest, react-router, openid-client, prettier, typescript, and others).

## 1.5.1

### Patch Changes

- 82d0bf4: Remove md_engine from base job schema for scoper jobs. Scoper uses KGSRNA for
  conformational sampling, not CHARMM or OpenMM. Moving md_engine to only the
  discriminator schemas that use an MD engine (pdb, crd, auto, alphafold, sans).
  Also adds md_engine explicitly to the SANS discriminator schema where it was
  previously relying on the base schema default. The md_engine field is now
  optional in BaseJobDTO and AnonJobResponse.

## 1.5.0

### Minor Changes

- f3ca090: Add support for mmCIF (.cif) file uploads in Classic/pdb and Auto job types.

  Users can now upload AlphaFold 3 (or any standard mmCIF) files directly into BilboMD without manual conversion. The frontend and backend validate chain IDs and residue names from the `_atom_site` loop block using the same `SUPPORTED_PDB_RESIDUES` allowlist used for PDB validation. The worker converts CIF to PDB at pipeline start using biopython before CHARMM or OpenMM processing.

## 1.4.1

### Patch Changes

- fc1be50: Move the supported PDB residue list to a single constant (`SUPPORTED_PDB_RESIDUES`) in `@bilbomd/bilbomd-types`, shared by both the backend validator and the frontend `hasAllowedResiduesOnly` check. Eliminates the risk of the two lists diverging silently. Also adds common ions (MG, CA, ZN, etc.) and HSD to the allowed set, and adds the missing `pdbCheck()` to the Auto job form schema.

## 1.4.0

### Minor Changes

- 474cef7: Add results_ready flag to track results packaging outcome independently of job status.

  Jobs that complete all MD science steps but fail during final tar.gz creation now remain
  Completed rather than Failed. A new results_ready boolean field (false by default) is set
  to true only after a successful archive is created, making the packaging outcome observable.

  The UI disables the Download Results button and shows a warning when results_ready is false,
  and surfaces download errors to the user via an Alert instead of silently logging to console.

## 1.3.3

### Patch Changes

- 0daf2a4: improved cicd pipeline

## 1.3.2

### Patch Changes

- 690bed9: Update mongoose from v8 to v9.
  Split `backend` tests into unit and integration

## 1.3.1

### Patch Changes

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

## 1.3.0

### Minor Changes

- 53937de: Add optional charmm params to mongo job schema
  Add helper function in backend to calculate Rg range for md runs
  Replace the per-job Rg range calculation with the pre-calculated Rg range from Mongo Job document
  Enhance the `BilboMDJobDTO` to support richer information for MongoDB Detail component

## 1.2.1

### Patch Changes

- b107fdb: Manually trigger patch to all packages

## 1.2.0

### Minor Changes

- bdc6d1d: Implement structured Data Transfer Object (DTO) to decouple mongodb entries from frontend logic.
  Added a new package for shared types `bilbomd-types`.
  Added `results` to MongoDB Job schema.
  Extensive refactoring of `ui` React components.

### Patch Changes

- 2ff4c96: Refactor `Scoper` results and steps to align with new DTO mindset

## 1.1.0

### Minor Changes

- f514114: Allow public unauthenticated BilboMD job submission
  Add new public endpoints to `bilbomd-backend`
  Add Help component
  Add Cookie consent
  Add PublicJobPage to display job results for unauthenticated users
  Add Privacy Policy Component
  Add new shared `bilbomd-types` package for Typescript types/interfaces
