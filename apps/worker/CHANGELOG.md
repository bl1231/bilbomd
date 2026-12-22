# @bilbomd/worker

## 2.30.2

### Patch Changes

- 033f21f: Fix NERSC jobs delivering incomplete ensemble PDB files. Results are copied from Perlmutter scratch to CFS in parallel, checked, and retried if interrupted. A job whose results are incomplete is no longer packaged for download.

## 2.30.1

### Patch Changes

- 7130c72: Explain when SAXS data have no usable Guinier region instead of suggesting an Rg range of 10–10 Å. The Classic and SANS forms now show why the Rg estimate failed and let users enter Rg, Rg Min and Rg Max themselves. Auto, AlphaFold, OpenFold and BioEmu submissions (and API Classic submissions without an Rg range) are refused with the same explanation instead of running with the fallback range.

## 2.30.0

### Minor Changes

- be5f3e4: Allow OpenMM jobs to declare locally resolved ligands. The worker uses the job's SDF files to restore ligand bonds and hydrogens, skips external lookups, and reports preparation failures on local and NERSC runs.
- 296d65d: Keep declared OpenMM ligands in their binding sites during heating and MD using rigid or fixed bodies and distance restraints. Report ligands with no nearby protein or nucleic acid residues after minimization.

### Patch Changes

- 2c61c14: Stop OpenMM jobs with a cofactor-specific error when an organic cofactor's SDF download or GAFF2 parameterization fails. Previously the simulation could continue after dropping the cofactor.
- Updated dependencies [be5f3e4]
- Updated dependencies [bdf5786]
  - @bilbomd/mongodb-schema@2.17.1
  - @bilbomd/bilbomd-types@1.24.0
  - @bilbomd/md-utils@2.0.4

## 2.29.13

### Patch Changes

- d63501f: Update the web interface and molecular viewer dependencies, including React, MUI and Molstar. Refresh the HTTP, email and queue dashboard libraries used by the services.
- dca5c5c: Update Node.js to 26.15.1 in the backend, UI, worker and Scoper images.
- 05e80d6: Update the MongoDB driver and job queue dependencies to include security fixes. The worker also receives a patched WebSocket client for Kubernetes.
- 54dbcb5: Update the Redis client used by the backend, worker and Scoper to ioredis 6.2.0. Update the backend's ORCID login client to openid-client 6.9.1.
- 4602173: Limit automatic retries to NERSC requests and avoid resubmitting jobs after a lost response. Remove the deprecated axios-retry dependency from the worker and UI.
- 45889bc: Update the backend cleanup scheduler to cron 5 and the worker's result file matching to glob 15. The daily cleanup time remains 1:11 a.m. Pacific.

## 2.29.12

### Patch Changes

- 7751e4c: Fix OpenMM MD runs on large structures being OOM-killed. MD frames waiting to be written as PDB files are now spooled to a binary file in the job directory instead of held in memory as lists of OpenMM Vec3 objects, so memory no longer grows with system size or run length (previously ~3–5 GB per Rg run for a ~53k-atom system). Dmax is now computed in row blocks, so it no longer allocates a full N×N×3 array on every report.

## 2.29.11

### Patch Changes

- Updated dependencies [71d44ac]
  - @bilbomd/mongodb-schema@2.17.0
  - @bilbomd/bilbomd-types@1.23.0
  - @bilbomd/md-utils@2.0.3

## 2.29.10

### Patch Changes

- 2c80dec: Accept mmCIF uploads that lack the optional `_atom_site.occupancy` / `_atom_site.B_iso_or_equiv` columns (filled with 1.0 / 0.0) instead of failing with a Biopython KeyError. CIF conversion now runs as a visible "Convert mmCIF to PDB" (`cif2pdb`) job step, on both the beamline and NERSC paths, and reports failures as one readable line instead of a Python traceback.
- Updated dependencies [2c80dec]
  - @bilbomd/mongodb-schema@2.16.1
  - @bilbomd/bilbomd-types@1.22.3
  - @bilbomd/md-utils@2.0.2

## 2.29.9

### Patch Changes

- f294c91: Update Node.js from 26.13.0 to 26.14.0 in the backend, UI and worker images.

## 2.29.8

### Patch Changes

- 32428f4: Remove unused code from the OpenMM scripts: old Rg reporters and restraint helpers in `rgyr.py` (and the unused `weigh_by_mass` option), the pairwise rigid-body constraint function, the zero-mass fixed-body variant, and the standalone `glycam_rename.py` command-line wrapper. No change in behaviour.

## 2.29.7

### Patch Changes

- f95cfcc: OpenMM MD no longer crashes on DNA- or RNA-only models. The radius of gyration restraint and the Rg/Dmax tracking now use one atom per residue for both protein (CA) and nucleic acid (P), instead of protein CA only. Protein–DNA/RNA complexes now restrain the nucleic acid too, and a calcium ion named CA is no longer counted.

## 2.29.6

### Patch Changes

- Updated dependencies [466f47c]
- Updated dependencies [cbbba21]
  - @bilbomd/bilbomd-types@1.22.2
  - @bilbomd/md-utils@2.0.1

## 2.29.5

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

## 2.29.4

### Patch Changes

- 0bb6100: CHARMM heat and dynamics now read the uploaded constraint file at `bomlev 0` and restore `bomlev -2` afterwards. A bad constraint command now fails the job, instead of being skipped with a warning and silently leaving its fixed or rigid body out of the run. Applies to the local templates and to the NERSC Slurm templates.
- 2e61483: Fix the FoXS step sometimes staying "Running" on a completed job. Progress updates to the step were fire-and-forget, so the last one could land after the final "Success" and overwrite it. They are now written in order, and FoXS waits for them before reporting its result.
- 6d03248: Default `md_engine` to OpenMM for PDB, Auto, SANS and AlphaFold jobs when a request omits it; CHARMM now runs only when asked for. AlphaFold jobs that ask for CHARMM get a 400 at submit time unless the deployment runs on NERSC, instead of failing in the worker after waiting in the queue. Fix GA-SANS crashing with "Cannot cast array data from dtype('O')" under pandas 3.

## 2.29.3

### Patch Changes

- b556eda: Privacy: the `bilbomd_job.json` in every results download no longer contains the whole job record. It used to include the owner's email and username, the `results_token` that opens a signed-in user's results without logging in, and an anonymous submitter's `public_id` and IP hash. It now keeps only the fields that describe the run: title, engine, status and steps, timestamps, input file names, Rg settings, constraints, MD parameters, SANS/AlphaFold/OpenFold/BioEmu/Scoper settings, feedback and results. Fields not on that list stay out, including any added to the job schema later. The multi-job summary no longer includes the owner's email and username.
- Updated dependencies [9bd98a4]
- Updated dependencies [bf1937e]
  - @bilbomd/bilbomd-types@1.22.0
  - @bilbomd/md-utils@1.4.4

## 2.29.2

### Patch Changes

- Updated dependencies [33ce933]
  - @bilbomd/bilbomd-types@1.21.1
  - @bilbomd/md-utils@1.4.3

## 2.29.1

### Patch Changes

- 1df62b3: Security: CHARMM no longer streams constraint text written by users. Classic PDB, Classic CRD/PSF and SANS jobs accept constraints as JSON in a new `constraints` field. The backend validates them against the uploaded structure, then writes the only constraint file the MD engine reads: `const.inp` for CHARMM or `openmm_const.yml` for OpenMM. It also stores `md_constraints` when the job is created; previously a failure there was only logged.

  Until uploads are removed, an uploaded `inp_file` is still accepted. It is read into the same structured form, validated the same way, deleted, and replaced by a file BilboMD writes. Files with commands other than `define`, `cons fix` and `shape desc` (including `cons harm`) are now rejected.

  The worker checks that a job's `const.inp` is exactly what BilboMD writes for its stored constraints. The NERSC path no longer runs the CHARMM constraint check on an OpenMM job's `openmm_const.yml`, which made those jobs fail. `@bilbomd/bilbomd-types` adds `constraintsFromStored` and `inputFromStored`.

- 7e1ef39: Reject SANS submissions without valid per-chain deuteration fractions (at least one `deuteration_fraction_<chainId>` field, each 0–100, with an alphanumeric chain ID of 1–4 characters). Previously an empty set was saved, Mongoose dropped it, and the worker could never save the job again, so it sat at Submitted forever. The worker now marks a failed job Error without re-validating it, so an invalid job document can no longer block its own failure report.
- Updated dependencies [1df62b3]
- Updated dependencies [7e1ef39]
- Updated dependencies [e4830a2]
  - @bilbomd/bilbomd-types@1.21.0
  - @bilbomd/mongodb-schema@2.16.0
  - @bilbomd/md-utils@1.4.2

## 2.29.0

### Minor Changes

- 5e307f2: Improve the BilboMD Multi job page. Multi jobs now have FoXS Analysis and Feedback & Validation tabs. The combined runs are listed with links, job type, status and the number of conformations each contributed, and the run whose SAXS data was used is marked. The page also shows the total number of conformations pooled for MultiFoXS. The fit assessment compares the SAXS molecular-weight estimate with the model mass when the combined runs model the same system. When their masses differ (for example a monomer and a dimer), it lists each run's mass instead.

### Patch Changes

- Updated dependencies [5e307f2]
  - @bilbomd/mongodb-schema@2.15.0
  - @bilbomd/bilbomd-types@1.20.0
  - @bilbomd/md-utils@1.4.1

## 2.28.3

### Patch Changes

- df5afc9: OpenMM Classic PDB and SANS jobs no longer run with fewer constraints than their `const.inp` asks for. The OpenMM conversion only reads `define NAME sele ( resid A:B .and. segid S ) end`, and used to drop any other selection (whole segids, single residues, several segids per range), names no define sets, and commands such as `cons harm`, with no warning. Such files are now rejected at upload, in the job forms and in the backend, with a message naming the lines. CHARMM jobs are unchanged. The worker logs a warning if an older OpenMM job's `const.inp` has lines it will not apply. `@bilbomd/bilbomd-types` adds `findOpenMMIgnoredConstInpLines` and `openmmConstInpMessage`.
- d1761f8: OpenMM fixed bodies now include the last residue of each range (`resid 9:108` holds 9–108), as CHARMM and the OpenMM rigid bodies already did. Before, the last residue of every fixed segment was free to move, and a single-residue fixed segment held nothing (#1101).
- Updated dependencies [a2fd2cd]
- Updated dependencies [79aad04]
- Updated dependencies [df5afc9]
  - @bilbomd/bilbomd-types@1.19.0
  - @bilbomd/md-utils@1.4.0

## 2.28.2

### Patch Changes

- Updated dependencies [c0b6709]
  - @bilbomd/bilbomd-types@1.18.0
  - @bilbomd/md-utils@1.3.7

## 2.28.1

### Patch Changes

- 4aafdbd: Perlmutter Slurm jobs use `bilbomd-perlmutter-worker:0.0.32`, built with CHARMM c51b1. The Perlmutter Dockerfile now ships CHARMM's shared library (CHARMM 51 builds `charmm` as a launcher plus `libchmm.so`) and fails the build if CHARMM can't start.

## 2.28.0

### Minor Changes

- d2e030c: Build the worker on base image 0.0.11, which has no CHARMM. The published `bilbomd-worker` image no longer contains CHARMM. epyc runs CHARMM jobs on the `bilbomd-worker-charmm` image it builds locally. Workers on the published image (Berkelium, NERSC Spin) fail CHARMM jobs at the start with a message to resubmit with OpenMM. Perlmutter's CHARMM runs are unaffected.

## 2.27.0

### Minor Changes

- 0728547: Build CHARMM on the host that runs it instead of shipping it in the published images. The worker base image (0.0.11) no longer includes CHARMM. The new `bilbomd-worker-charmm.dockerfile` adds it on top of a released worker image, from a local source tarball in `apps/worker/charmm/`, and the epyc compose files build that image on `up` (or ahead of time with `deploy-to-beamline.sh build <env>`, capped at 8 compile jobs). CHARMM jobs on a worker without CHARMM now fail at the start with a clear message instead of partway through the first CHARMM step.

## 2.26.7

### Patch Changes

- 0362714: Handle long const.inp commands the way CHARMM reads them. CHARMM cuts input lines over 200 characters short, and the MD steps run with `bomlev -2`, so an over-long `cons fix` or `shape desc` line was skipped and its constraint silently dropped. The constraint file checks and the INP-to-YAML conversion for OpenMM now join `-` continuation lines before reading them, so files wrapped by the Inp Jiffy are accepted and parsed whole. Lines over 200 characters, or commands over 5000 once joined, are rejected with a clear message. pae2const.py, the YAML-to-INP conversion, and the Inp Jiffy now wrap long commands at word boundaries. The backend's upload rewrap of long const.inp lines now uses the same wrapper, so it keeps `-` continuations intact instead of appending `end` after them. pae2const.py fails instead of writing a command over 5000 characters, and inline `!` comments no longer leak into selections in the INP-to-YAML conversion.
- 00a7dd1: Read `const.inp` files in order, as CHARMM does, so a `define` that reuses an earlier name no longer changes rigid bodies defined before it. OpenMM jobs whose constraint files did this were simulated with the wrong rigid bodies, or failed in the heat step with "Virtual site has nonzero mass". Constraints in which two rigid bodies share residues are now rejected at submission with a clear message, and the worker checks again before the OpenMM steps start.
- Updated dependencies [00a7dd1]
- Updated dependencies [0362714]
- Updated dependencies [00a7dd1]
  - @bilbomd/bilbomd-types@1.17.2
  - @bilbomd/md-utils@1.3.6

## 2.26.6

### Patch Changes

- d83a9d9: The worker now checks a job's CHARMM constraint file right before CHARMM reads it: before the heat and MD steps, and before a NERSC job's Slurm file is made. Every line must start with one of the commands the job forms already allow (`define`, `cons fix`, `cons harm`, `shape desc`, `return`, comments and titles), and the file name must be a plain name. Otherwise the step fails with a message naming the line. The backend already checks uploads; this covers the file the worker actually uses, whatever path the job took to the queue.

  `@bilbomd/bilbomd-types` exports the keyword check as `findDisallowedConstInpLine`, and `checkConstInpText` uses it. Both now split lines on CR as well as LF and CRLF, so a bare carriage return can't hide a line from the check.

- Updated dependencies [d83a9d9]
  - @bilbomd/bilbomd-types@1.17.1
  - @bilbomd/md-utils@1.3.5

## 2.26.5

### Patch Changes

- Updated dependencies [7a201ae]
- Updated dependencies [789e456]
  - @bilbomd/bilbomd-types@1.17.0
  - @bilbomd/md-utils@1.3.4

## 2.26.4

### Patch Changes

- Updated dependencies [4722901]
  - @bilbomd/bilbomd-types@1.16.0
  - @bilbomd/md-utils@1.3.3

## 2.26.3

### Patch Changes

- 02e4873: Fix and restructure the SAXS fit assessment behind the Feedback & Validation tab.

  - Model molecular weight no longer drops segments that share a chain letter and residue numbers (protein–DNA complexes were under-counted).
  - The SAXS molecular weight now uses the published Rambo–Tainer volume-of-correlation method, and the comparison is advisory: a mismatch no longer replaces the fit assessment.
  - The assessment no longer fails when a model PDB is empty or missing, when the data end below q = 0.2 Å⁻¹, or with ten or more ensemble sizes.
  - `feedback.json` and `Job.feedback` gain `version`, `findings`, `regions`, `models` and `mw`; the existing fields remain, and the molecular-weight fields can now be null.

- 9c8ab24: Compare the model's mass with the SAXS data before a job is submitted.

  - New `POST /mw-check` endpoint: takes the SAXS file and a PDB, a PSF or sequences, and returns the same molecular-weight comparison as a finished job's report.
  - The Classic (PDB and CRD/PSF), Auto, AlphaFold, OpenFold3, BioEmu2 and Scoper forms show the result above the submit button as soon as both the data and the model are present. It is advisory and never blocks submission.
  - Model mass is now counted from residues rather than listed atoms, so a structure without hydrogens is not read about 7% light. The finished-job report uses the same count.

- Updated dependencies [02e4873]
- Updated dependencies [9c8ab24]
  - @bilbomd/mongodb-schema@2.14.0
  - @bilbomd/bilbomd-types@1.15.0
  - @bilbomd/md-utils@1.3.2

## 2.26.2

### Patch Changes

- c86907d: Report unstable OpenMM MD runs clearly. When a run dies with NaN coordinates the job error now names the affected Rg targets and suggests narrowing the Rg range, instead of `md.py failed (exit 1)`. Also stop logging those failures as `Invalid OMM_RG value`.

## 2.26.1

### Patch Changes

- Updated dependencies [4dc5ad6]
  - @bilbomd/bilbomd-types@1.14.1
  - @bilbomd/md-utils@1.3.1

## 2.26.0

### Minor Changes

- 6de0d55: Superpose the members of BilboMD BioEmu2 ensembles on the rigid domain they share (bilbomd#1200). BioEmu2 writes each structure in an arbitrary orientation, so ensemble members did not line up. After polishing, the new `align_ensemble.py` finds the rigid domains from all the sampled structures (residue pairs whose distance varies by less than 1.5 Å), superposes every member on the largest one, and the ensemble PDBs in the results use those copies. When no rigid domain is found, all residues are used. The results also gain `alignment.json`, which lists the domains and carries the matrix they were found from. The fit to the SAXS data is unchanged.

## 2.25.0

### Minor Changes

- f3ff0ec: Add the BilboMD BioEmu2 pipeline (bilbomd#1200, step 1: API only, no UI form yet). Submitting sequence entities and SAXS data to `POST /jobs/bilbomd-bioemu` runs AutoRg, then Rg-steered BioEmu2 sampling in the new `bioemu2-service` in place of MD, then FoXS and MultiFoXS. The members of the best ensembles are then polished with a restrained OpenMM minimization. The pipeline is behind `ENABLE_BILBOMD_BIOEMU` and open to Admins only, with a system-size limit (`BIOEMU_MAX_TOKENS`, default 1,000).

### Patch Changes

- Updated dependencies [f3ff0ec]
- Updated dependencies [f3ff0ec]
  - @bilbomd/mongodb-schema@2.13.0
  - @bilbomd/bilbomd-types@1.14.0
  - @bilbomd/md-utils@1.3.0

## 2.24.1

### Patch Changes

- 3a549bd: Glycoprotein (OpenMM) jobs no longer fail with "Template match failed for residue: 0MA" when a glycosidic bond in the input is slightly stretched. A sugar C1 within 2.4 Å of exactly one acceptor is now treated as bonded, with a warning in `glycam_rename.log`. A sugar that still can't be linked fails with a message naming the residue, its nearest acceptor and the distance. The GLYCAM rename and the OpenMM topology repair now share one bond-picking rule, so they always agree on which sugars are linked.
- Updated dependencies [c14e583]
  - @bilbomd/bilbomd-types@1.13.1
  - @bilbomd/md-utils@1.2.5

## 2.24.0

### Minor Changes

- 23b4bb8: OpenFold3: new optional `OF3_MSA_SERVER_URL` setting that points OF3's MSA searches at a ColabFold-compatible server (e.g. the self-hosted `msa-service`) instead of the public api.colabfold.com. Unset keeps the current behaviour.

## 2.23.1

### Patch Changes

- 3e98614: NERSC OpenMM jobs now run on the `bilbomd-openmm-worker:0.0.14` image on Perlmutter: OpenMM 8.6.1 (was 8.5.1), still compiled from source against CUDA 12.9, with the image's conda CUDA libraries pinned to 13.2 to match Perlmutter's driver. The image is built and migrated on Perlmutter; the build steps are now in `apps/worker/README.md`.
- bb17d69: Fix OpenMM running on the CPU instead of the GPU in worker 2.23.0. Base image 0.0.9 had picked up CUDA 13.5 libraries for OpenMM, newer than the GPU drivers on epyc (CUDA 13.3) and Berkelium (13.2) support, so OpenMM could not create a CUDA context: minimize and heat silently ran on the CPU, and MD logged `BILBOMD_CPU_FALLBACK`. The worker now builds on base image 0.0.10 (#1222), which pins OpenMM's CUDA libraries to 13.2 and updates OpenMM to 8.6.1.

## 2.23.0

### Minor Changes

- ce5f2ca: Optional GPU FoXS (#1157). With `FOXS_GPU=auto`, the FoXS step runs dina-lab3D's standalone FoXS (`foxs-gpu`, now in worker base image 0.0.9) on the GPU, 50 PDBs per call and 8 calls at once (`FOXS_GPU_BATCH_SIZE`, `FOXS_GPU_CONCURRENCY`). The #1157 benchmark measured it 8–10× faster than IMP FoXS with the same profiles and ensembles. When no GPU is visible, all files run on IMP FoXS. A batch that fails, or that skips some profiles, is rerun on IMP FoXS for just those files. The default is `off`, so nothing changes until a deployment opts in.
- 605b43d: AlphaFold and OpenFold jobs on the Kubernetes backend (Berkelium) now run their structure-prediction service as a sidecar in the job's own pod. ColabFold or OpenFold3 shares the pod's GPU, so no GPU sits idle between jobs. Configure the images with `K8S_COLABFOLD_IMAGE` and `K8S_OF3_IMAGE`; without them a job gets no sidecar. Sidecar resources, `/dev/shm` size and the subPath that holds the OpenFold3 weights are configurable too. If the sidecar's image fails to pull, or the sidecar runs out of memory, the job now reports that.

### Patch Changes

- 436a53a: FoXS now runs one process per available CPU instead of 80% of them. FoXS is single-threaded and nothing else runs during the step, so the step is about 1.4× faster (#1157 benchmark).

## 2.22.1

### Patch Changes

- 0649219: Fix worker 2.22.0 failing every job with "Operation `jobs.findOne()` buffering timed out". Its new Kubernetes client brought in `socks`, an optional peer of `mongodb`, so the worker and `@bilbomd/mongodb-schema` got two copies of mongoose and the models were registered on the one the worker never connected. `@bilbomd/mongodb-schema` now takes mongoose as a peer dependency, so its models always use the app's mongoose.
- Updated dependencies [0649219]
  - @bilbomd/mongodb-schema@2.12.1
  - @bilbomd/md-utils@1.2.4

## 2.22.0

### Minor Changes

- 57d5366: Add `EXECUTION_BACKEND` (`local` or `nersc`) to choose where the worker runs pipelines; `USE_NERSC` still works when it is unset. The NERSC environment variables are now only required for the `nersc` backend. Add an `ENABLE_MOVIES` switch (default on) and a `run-job` entrypoint (`node dist/run-job.js <bilbomd|multimd> <bullmq-job-id>`) that runs one queued job in its own process and exits, the pod side of the upcoming Kubernetes backend.
- 0871094: Add the `k8s` execution backend. With `EXECUTION_BACKEND=k8s` the worker runs each BilboMD or Multi job as a Kubernetes Job in its own namespace (`node dist/run-job.js` in the worker image) and waits for it. BullMQ concurrency (`K8S_MAX_JOBS`) caps how many run at once, OpenMM jobs get a GPU through a ResourceClaimTemplate, cancelling a job deletes its Kubernetes Job, and a restarted worker adopts Jobs that are still running. Out-of-memory kills, deadlines, image pull errors and evictions fail the job with that reason. The Berkelium Helm chart gets a dispatcher Deployment and the `bilbomd-gpu` ResourceClaimTemplate.

### Patch Changes

- 57d5366: Add `flush()` to the job event notifier, which publishes events still held back by the throttle. `run-job` now publishes job events (as the worker does) and flushes them before it exits, and SIGTERM stops its MongoDB connection retries, so a job cancelled before it starts exits as cancelled. Job emails are now awaited, so a failed send is caught and recorded on the email step instead of becoming an unhandled rejection, and `run-job` can't exit in the middle of one.
- Updated dependencies [57d5366]
  - @bilbomd/bilbomd-types@1.13.0
  - @bilbomd/md-utils@1.2.3

## 2.21.7

### Patch Changes

- 7de4c08: Update `glob` to 14.0.3 to resolve an AbortSignal cancellation bypass advisory

## 2.21.6

### Patch Changes

- 6538e77: Run Node.js 26.13.0 in all container images, including the worker's NodeSource runtime install and the Scoper base image (0.0.5)
- 099bac2: Update `body-parser`, `follow-redirects`, `qs`, `fast-uri`, and `ip-address` to patched versions to resolve security advisories

## 2.21.5

### Patch Changes

- 79acdbc: Resolve open Dependabot security alerts: bump vite to 8.3.5 (three launch-editor advisories, including arbitrary command execution) and update transitive follow-redirects to 1.16.1 (two advisories where credential headers could leak on cross-origin redirects).
- e4d96c2: Pin Node.js to 26.12.1 (October 2026 security release) in all container images and `.nvmrc`

## 2.21.4

### Patch Changes

- 22dad6d: Resolve open Dependabot security alerts: bump handlebars to 4.7.10 (three JavaScript-injection advisories), and update transitive proxy-addr (IP spoofing), compression (DoS memory leak), source-map-js (event-loop DoS), and shell-quote (command injection) to their patched releases.

## 2.21.3

### Patch Changes

- 96fa54d: Record `md_constraints` and `openmm_forcefield` for NERSC jobs. The beamline pipelines write them while running, but a NERSC job runs those steps on Perlmutter, so the fields were never saved and the MD constraint track stayed empty for NERSC Auto and AlphaFold jobs. The NERSC job monitor now reads them from the files the Slurm job writes (`openmm_config.yaml` for OpenMM, `const.inp` for CHARMM): through the NERSC API from the PSCRATCH work dir as soon as status.txt shows the constraint step finished, so the track appears while MD runs as on the beamline, and again from the files copied back to CFS when the job completes. CHARMM Auto/AlphaFold jobs are also pointed at their generated `const.inp` so it is included in the results.
- Updated dependencies [fa30a7b]
  - @bilbomd/bilbomd-types@1.12.0
  - @bilbomd/md-utils@1.2.2

## 2.21.2

### Patch Changes

- 7ee1094: NERSC CHARMM jobs now fail instead of reporting Success when a step silently went wrong:

  - every CHARMM step (meld, minimize, heat, md, dcd2pdb) fails if its output says a file "cannot be opened". CHARMM only warns about this under `bomlev -2` and exits 0, which is how CRD jobs ran without their constraint file.
  - meld's exit code is now checked.
  - PDB remediation fails when dcd2pdb produced no PDB files, instead of exiting 0 and ending the Slurm job as COMPLETED with no results.
  - `run-foxs-after-charmm.py` exits 1 when no FoXS profile was produced. As on the beamline, a few failed conformers are only a warning.

- a8e8251: NERSC CHARMM jobs now run `conformational_sampling` MD runs per Rg value, as the beamline does. The generator used `charmm_parameters.md.nsteps / 100000`, which matches only when the job doesn't send its own `charmm_md_nsteps`; a job with `num_conf=2` and `charmm_md_nsteps=300000` ran 2 runs per Rg on the beamline and 3 on NERSC. Jobs without `conformational_sampling` still fall back to `nsteps`.
- 43fec50: NERSC jobs now run their helper and MD scripts (FoXS/MultiFoXS helpers, `merge_constraints.py`, `pae2const.py`, `pdb2crd.py`, and the OpenMM `minimize`/`heat`/`md`/`plot_rgyrs` scripts) from a copy that deploys with the worker, instead of the copies baked into the `bilbomd-perlmutter-worker` and `bilbomd-openmm-worker` images. `sync-nersc-scripts-to-cfs.sh` copies the scripts listed in `job-scripts.txt` to CFS next to the generators, and each generator snapshots them into the job's workdir (`.scripts`), so script fixes reach NERSC with a normal deploy and a queued job keeps the scripts it was prepared with. The images now only provide the runtime (Python envs, CHARMM, OpenMM, FoXS).
- 9ca8711: NERSC OpenMM jobs now run their helper steps (PAE to constraints, initial FoXS, FoXS, MultiFoXS, Rg plot) in `bilbomd-perlmutter-worker:0.0.31`. The helper scripts baked into `0.0.30` dated from April: `pae2const.py` now includes the OpenFold3 support and the AlphaFold3 pLDDT recovery from the PAE JSON (#876) that the beamline already uses, and `plot_rgyrs.py` reads the current Rgyr CSV column name (#1126). The image also moves to Python 3.12 and IMP/FoXS 2.25.0.
- db7d90e: NERSC OpenMM jobs now run the same Rg restraints as the beamline. The Slurm generator ignored the job's `openmm_parameters.md` and used 8 Rg targets spread over `rg_min`–`rg_max` with a hardcoded `k_rg` of 1, while the beamline runs the job's 6 targets with its `k_rg` (default 10). The generator now uses the job's Rg list, `k_rg`, `rg_report_interval` and `pdb_report_interval`, runs the 6 targets as GPU waves of 4 + 2, and fails at prep instead of skipping MD when a job has no Rg values.
- 43fec50: NERSC OpenMM jobs handle two inputs the way the beamline does:

  - An mmCIF upload (Classic PDB or Auto) is converted to PDB on the worker before the Slurm script is generated, with the same `cif_to_pdb.py` step the beamline runs. The generator reads the PDB on a login node to strip waters/ions and pick the force field, and couldn't read a CIF.
  - The FoXS step no longer fails the whole job when a few conformers fail; MultiFoXS only uses the profiles that succeeded. It still fails when no profile was produced, and now also when there are no `rg_*` directories to run.

- 6377cab: NERSC CRD (CHARMM) jobs now use `bilbomd-perlmutter-worker:0.0.31`, which has the same force field as the beamline. `0.0.30` predated #630 and still read the old repo-managed toppar (CHARMM36, CGenFF 3.1) instead of the CHARMM c49b2 bundled files (CHARMM36m, CGenFF 4.6). The new image also carries the current `run-foxs-after-charmm.py`. The Perlmutter worker Dockerfile no longer updates conda from Anaconda's `defaults` channel and installs its Python packages into a dedicated Python 3.12 env, since the old setup no longer solved with the latest Miniforge.

## 2.21.1

### Patch Changes

- 9cb3657: NERSC CHARMM templates now deploy with the generator. `sync-nersc-scripts-to-cfs.sh` copies `bilbomd-templates/` next to `gen-charmm-slurm-file.py` on CFS, and the generator reads them from there instead of the hand-maintained `$CFS/.../templates` directory. The generator now supplies the `../../` and `charmm/md/` paths that were hand-edited into the CFS copies, so the rendered CHARMM inputs are unchanged. `dcd2pdb` now uses `bomlev -2` like the beamline (#640), so ligand-containing systems no longer abort on the CGenFF NBFIX warning.
- 96d065e: NERSC CRD jobs now apply their uploaded constraint file. The CHARMM generator hardcoded `const.inp`, so CHARMM could not open the user's file (for example `example-const.inp`), only warned under `bomlev -2`, and ran heat and MD without constraints while the job still reported Success. The generator now uses `const_inp_file` from `params.json` for CRD and PDB jobs and fails at prep time if that file is missing. Auto and AlphaFold jobs keep the `const.inp` written by `pae2const.py`.

## 2.21.0

### Minor Changes

- 91155ad: Show step timing for NERSC jobs. The generated Slurm script now records when each step starts and finishes in `status.txt`, and the job monitor copies those times into the job, so the job page shows how long each step took, as it does for beamline jobs. The copy-results, results and email steps are timed as well, and the NERSC job step shows how long the Slurm job ran.

### Patch Changes

- b70183e: Fix NERSC OpenMM jobs that failed on glycoproteins and were reported as "Cancelled". The Perlmutter Slurm generator now picks the force field the same way the local worker does (GLYCAM for glycans, CHARMM36 for phosphorylated residues, Amber19 otherwise) reads the uploaded constraints from `openmm_const.yml` instead of dropping them, and strips waters and ions from the input PDB as the local worker does. A failed step now fails the Slurm job rather than cancelling it, so the owner gets a failure email, and the monitor stops polling jobs that are Failed or Cancelled. Requires the `bilbomd-openmm-worker:0.0.13` image on Perlmutter.
- ae2e5d6: Fix the NERSC OpenMM `analysis` step, which failed every job with `KeyError: 'Radius_of_Gyration_nm'` because `plot_rgyrs.py` still read the old column name while `rgyr.py` writes `Rgyr_A`. The Rg plot is not used by the results, so a failure there no longer fails the Slurm job.
- 21c984d: Reject PDB uploads in which two residues share a chain and residue number, such as a glycan numbered inside the protein's range. These files failed later in OpenMM minimization with an unhelpful template error; the upload now explains which residues collide and how to renumber them. The GLYCAM renaming step also stops with a clear message if it meets such a file.
- Updated dependencies [4b10be0]
  - @bilbomd/bilbomd-types@1.11.0
  - @bilbomd/md-utils@1.2.1

## 2.20.0

### Minor Changes

- 5831537: Show each chain's molecule type (PRO, DNA, RNA or CARB) in the MD Constraints display. New jobs record the types alongside their constraints; older jobs show no type chip. The public results page now receives the MD constraints too, so it shows the same display.

### Patch Changes

- Updated dependencies [5831537]
  - @bilbomd/md-utils@1.2.0
  - @bilbomd/mongodb-schema@2.12.0
  - @bilbomd/bilbomd-types@1.10.0

## 2.19.4

### Patch Changes

- Updated dependencies [4e58989]
  - @bilbomd/mongodb-schema@2.11.0
  - @bilbomd/md-utils@1.1.31

## 2.19.3

### Patch Changes

- 2a77e90: Refresh transitive dependencies to patched releases: fast-uri 3.1.8, ip-address 10.7.2, js-yaml 4.3.2, moment 2.31.0, qs 6.16.0 (plus dev-only undici and brace-expansion).
- 6e605be: Upgrade nodemailer to 10.0.12. Replace @types/nodemailer-express-handlebars with local types that match nodemailer 10's bundled types, and add tests that render every mailer template through the real nodemailer and handlebars plugin.

## 2.19.2

### Patch Changes

- b20a07b: Keep per-step timing (`started_at`, `completed_at`, `duration_ms`) after later job saves, so finished steps show their duration on the job page.

## 2.19.1

### Patch Changes

- Updated dependencies [7b71a98]
  - @bilbomd/bilbomd-types@1.9.0
  - @bilbomd/md-utils@1.1.30

## 2.19.0

### Minor Changes

- c6e8f02: Let users turn off job emails. Settings → Preferences now has a switch, saved as `User.emailNotifications` (on by default, including for existing users), with new `GET`/`PATCH /users/me/preferences` endpoints. The worker and SCOPER skip job complete/failed emails for users who turned them off. Email footers no longer link to the nonexistent `bilbomd.als.lbl.gov` host or to the account-deletion page: job emails link to `{{url}}/settings/preferences`, account emails (sign-in codes, magic links, sign-up) drop the "Unsubscribe" link since they are always sent, and "contact support" links go to bilbomd@lbl.gov.
- 09e7477: Report failed jobs: once BullMQ stops retrying a failed BilboMD or Multi job, the worker marks it Error, records a `job_failed` usage event (with the failing step and error), and emails the owner. Cancelled jobs record `job_cancelled` instead. NERSC Slurm failures now email the owner too, and the NERSC monitor records started/failed/cancelled events once per status change instead of on every pass. SCOPER records `job_failed` on its last attempt and no longer tries to email anonymous job owners. Failure emails use a "BilboMD Job Failed" subject.

### Patch Changes

- 509572a: Read NERSC Slurm (sacct) start and end times as Perlmutter's Pacific local time instead of UTC. They were stored 7–8 hours early, so the Jobs table showed "Invalid" queue times and run times hours too long for NERSC jobs.
- Updated dependencies [c6e8f02]
  - @bilbomd/mongodb-schema@2.10.0
  - @bilbomd/md-utils@1.1.29

## 2.18.6

### Patch Changes

- e6fe229: Fix NERSC job progress staying at 0% while the job runs. The monitor now counts completed steps correctly on Mongoose job documents.
- 32390a8: Remove unused NERSC monitoring code (`monitorJobAtNERSC`, `updateStatus`, `calculateProgress`, `getSlurmOutFile`) and the constants and type only it used. No change in behavior.

## 2.18.5

### Patch Changes

- 3e770df: Fix NERSC jobs staying Pending in BilboMD after Slurm ran them. The job monitor now asks Slurm for job state directly (`cached=false`) instead of the Superfacility API's cached job database, which was returning no data for our jobs.

## 2.18.4

### Patch Changes

- f52eca1: Fix the PAE step staying "Running" on NERSC OpenMM jobs after it finished. The generated Slurm script now marks the PAE step as Success, or as Error if constraint generation fails.

## 2.18.3

### Patch Changes

- 5c6f01d: Workers now start taking jobs again after Redis restarts. With bullmq 6.1.1, an idle worker never resumed after any Redis outage, even one of 10 seconds. It logged no errors but stopped picking up jobs until its container was restarted. Upgrading to bullmq 6.3.9 fixes this (taskforcesh/bullmq#4586). The worker's BilboMD, movie and MultiMD workers and the backend's delete worker now log Redis errors instead of printing raw stack traces.
- d81e6c1: Update dotenv to 18. Nothing we use changed: `import 'dotenv/config'` and `dotenv.config()` work the same. dotenv 18 removed `.env.vault` and `node -r dotenv/config` preloading, which BilboMD doesn't use.
- 8ba0237: The email template plugin is now registered once when each mailer module loads. Before, every email sent registered another copy on the shared transporter, so the plugin list kept growing and each email was rendered once per earlier registration.
- afb7a97: Update npm dependencies to their latest minor and patch releases, including mongoose 9.10, MUI 9.4, React 19.3, react-router 8.4, vite 8.3, axios 1.20 and bull-board 9.10. jsdom stays on 30.0.x because vitest 4 can't handle jsdom 30.1's `FormData` internals.
- Updated dependencies [afb7a97]
  - @bilbomd/md-utils@1.1.28
  - @bilbomd/mongodb-schema@2.9.1

## 2.18.2

### Patch Changes

- e2a8e17: Support Redis authentication. When `REDIS_PASSWORD` is set, the backend (queues, sessions, and the Bull Board admin view), worker, and SCOPER send it to Redis. When it's unset, clients connect without a password as before.

## 2.18.1

### Patch Changes

- 9ea1c49: Fix two job-event bugs found on Spin dev. Anonymous jobs were published with an owner id of `"{}"` instead of none: their `user` is an empty nested object, which `jobEventOwnerId` stringified. It now accepts only a real 24-character ObjectId. And the NERSC job monitor published an event for every NERSC job on every pass, because rewriting a step with unchanged content gives it a new subdocument `_id`. Change detection now compares only each step's status and message.
- Updated dependencies [9ea1c49]
  - @bilbomd/bilbomd-types@1.8.1
  - @bilbomd/md-utils@1.1.27

## 2.18.0

### Minor Changes

- a785312: Deleting a job now stops it. The backend's delete worker removes any not-yet-started BullMQ entries for the job and publishes a cancel message on `JOB_CANCEL_CHANNEL`; the worker running it aborts the job's AbortSignal, which kills its current external process (TERM, then KILL) and makes any further tool calls fail immediately. Cancelled jobs fail with an `UnrecoverableError`, so BullMQ doesn't retry them, and deleting a job also cancels its movie renders.

  In the worker, each job runs in an `AsyncLocalStorage` context holding its signal and `runProcess` uses it by default, so no pipeline or step signatures change. BullMQ's own processor signal is honoured too. NERSC (Slurm) jobs and running SCOPER jobs are not cancelled yet.

- 910d809: Push job updates to the browser instead of relying on polling. The worker publishes a small "job changed" event on Redis (`JOB_EVENTS_CHANNEL`) whenever a job's status, a step, or its progress changes, throttled to about one event per second per job. The backend forwards those events to logged-in browsers over Server-Sent Events at `GET /api/v1/jobs/events`, filtered by the same access rule as the job endpoints, with a 25s heartbeat. The UI keeps one stream per tab and invalidates the changed jobs' RTK Query tags in batches, so the job page and the Jobs list refresh within a couple of seconds. While the stream is connected, pages poll only every 2 minutes as a safety net; if it drops they go back to their old intervals.

  Deleting a job no longer removes it from the list optimistically, or refetches right after the request. The request only queues the deletion, so the row shows "Deleting" with its actions disabled until the server confirms. The delete worker announces `deleted` once the document is gone, or `delete_failed` after its last attempt. The UI nginx config gets an unbuffered, uncached location for the stream.

- b4e670f: Run every external tool through the shared `runProcess` helper: CHARMM (all steps and pdb2crd), FoXS (initial and per-file), MultiFoXS, Pepsi-SANS, GA-SANS, PyMOL movies, ffmpeg, and the Python helper scripts (feedback, rgyr/Dmax, AutoRg, pae2const, pdb2crd, prep_pdb, cif_to_pdb, strip_cofactors).

  - Every process now has a timeout, configurable per tool via `PROCESS_TIMEOUT_*` (see `infra/.env.example`); defaults are ~3-4x the longest runs seen in production.
  - Fixes processes that could hang forever on a full stdio pipe: per-file FoXS and Pepsi-SANS and the ffmpeg poster/thumbnail calls never read their output. `runProcess` now ignores stdout nobody consumes and always drains stderr.
  - Failures report what happened plus the last stderr lines ("MultiFoXS exited with code 2", "CHARMM md_rg25.inp timed out after 21600s", "GA-SANS failed to start: … ENOENT") instead of generic messages. CHARMM failures show only the CHARMM error lines, not the whole output. GA-SANS no longer crashes the worker when its interpreter is missing.
  - pae2const's timeout goes from a hard 5 min SIGKILL to 15 min with a TERM grace period.

### Patch Changes

- 757b0b4: Refactor the six local BilboMD pipelines (pdb, crd, auto, alphafold, openfold, sans) onto a shared declarative runner (`runPipeline`) and reusable step sequences (`pipelines/steps.ts`). Pipelines shrink from ~1,100 to ~250 lines. Behaviour is unchanged (pinned by new characterization tests) except that the CRD pipeline now logs its MD engine and runs its steps through `runPipelineStep` like the others, so a failing CRD step marks the job and step as Error in the same way.
- ce062e3: Publish job update events from the rest of the job lifecycle, so pages that rely on the event stream stay current for every job type. The NERSC job monitor publishes one event per job whose status, progress, steps or NERSC state changed during a monitoring pass, and none for jobs that didn't change. The multi pipeline publishes when it starts, saves progress, fails or completes. SCOPER publishes from its step, progress and results updates and when a job starts or completes. The throttled publisher moves into `@bilbomd/bilbomd-types` as `createJobEventNotifier`, shared by the worker and SCOPER, and the SCOPER image now builds that package.
- b04d274: New jobs and MD movie progress now reach the browser without polling. The backend announces each newly submitted job (a `created` event), so the owner's job list, and every Admin's and Manager's, picks it up right away. The movie enqueuer and movie worker publish a `movies` event when movies are queued, start rendering, become ready or fail, and the job page refreshes its movies from it. While the stream is connected the job page polls movies only every 2 minutes instead of every 15 seconds.
- 1ca40e5: Fix multi jobs reporting success when MultiFoXS or results gathering fails. Those steps used to swallow their errors: the step was marked Error, but the job carried on, was marked Completed, and the user got a success email. A failing step now fails the job. The job's status is set to Error, no completion email is sent, and BullMQ records the run as failed. A failure in any other multi step (e.g. building the `.dat` file list) also marks the job as Error, where before it stayed at Running.
- 1e77e9e: Record per-step timing. `IStepStatus` gains optional `started_at`, `completed_at` and `duration_ms`, stamped server-side (`$$NOW`) by the new `buildStepStatusUpdate()` pipeline builder whenever a step moves to Running / Success / Error. Parallel runs that share a step (e.g. per-Rg MD) keep the first start and the last finish. The worker and scoper `updateStepStatus`/`handleStepError` and the worker's FoXS progress updates now use it, so no call sites change. Existing jobs are unaffected; NERSC jobs, whose steps are rebuilt from the remote status file, are not timed yet.
- fc2a58a: Tidy the NERSC and multi pipelines, the last part of the worker module split. `bilbomd-step-functions-nersc.ts` is renamed `nersc-slurm.ts` and loses its unused `copyBilboMDResults` / `sendBilboMDEmail` (the NERSC monitor uses the versions in `job-monitor-functions.ts`). The monitor now uses the shared `prepareBilboMDResults` from `prepare-results.ts` instead of its own copy, so a NERSC job's results step is recorded the same way as on the local pipelines, with timing, and OpenFold jobs are accepted. The NERSC submission and multi pipelines share one helper each for building their usage events. Both pipelines are pinned by new characterization tests.
- 98afea6: Add a shared `runProcess` / `spawnProcess` helper for running external tools: output streamed to log files (flushed before the promise settles) and/or line callbacks, a stderr tail for error messages, TERM→KILL timeouts, AbortSignal cancellation and an optional heartbeat. `runPythonStep` is now a thin wrapper over it with an unchanged contract. OpenMM timeouts move to `config.processTimeouts` and can be overridden with `PROCESS_TIMEOUT_OPENMM_SETUP_MS` (default 1h, unchanged) and `PROCESS_TIMEOUT_OPENMM_MD_MS`; the per-run MD default rises from 2h to 4h, based on a longest observed production run of ~63 min.
- 759485f: Split the worker's two catch-all step modules into domain modules. `bilbomd-step-functions.ts` becomes `charmm-md.ts` (minimize/heat/dynamics), `pae-constraints.ts`, `autorg.ts` and `multifoxs.ts`, with `runPdb2Crd` moving into `pdb-to-crd.ts`. `bilbomd-sans-functions.ts` becomes `sans-trajectory.ts`, `sans-pepsisans.ts`, `sans-gasans.ts` and `sans-results.ts`. The local pipelines' `prepareBilboMDResults` step moves from the NERSC module to `prepare-results.ts`, the job type guards move to `job-type-guards.ts`, and SANS reuses the classic `writeSegidToChainid` instead of keeping a copy. Function bodies are moved unchanged, so no behaviour changes.
- Updated dependencies [a785312]
- Updated dependencies [c335b0e]
- Updated dependencies [ce062e3]
- Updated dependencies [b04d274]
- Updated dependencies [910d809]
- Updated dependencies [1e77e9e]
  - @bilbomd/bilbomd-types@1.8.0
  - @bilbomd/mongodb-schema@2.9.0
  - @bilbomd/md-utils@1.1.26

## 2.17.5

### Patch Changes

- 9328bc8: Force `podman-hpc run` to use `slirp4netns` networking in all NERSC Slurm generators. The default `pasta` helper intermittently fails its netlink handshake on Perlmutter compute nodes (`pasta failed with exit code 1: netlink: Unexpected sequence number`), which made `srun` exit 126 and caused the batch script to cancel the whole job at a random step. Fixes #1022.

## 2.17.4

### Patch Changes

- 1058a76: Retry MongoDB connections indefinitely with capped exponential backoff instead of giving up after 5 attempts. Previously, a MongoDB outage longer than ~25 seconds at worker startup exhausted the retry budget and the resulting unhandled rejection killed the worker process. The worker now keeps retrying (5s doubling to a 60s cap) and connects as soon as MongoDB is reachable, matching the backend's connection behavior.

## 2.17.3

### Patch Changes

- 443c838: Fix false "Failed to fetch NERSC job state" error shown briefly after Slurm submission. When the Superfacility API returns empty accounting data for a job whose stored state is still PENDING (sacct propagation lag), the monitor now reports a benign "Waiting for job to appear in Slurm accounting..." status instead of an Error step.

## 2.17.2

### Patch Changes

- Updated dependencies [b337546]
  - @bilbomd/bilbomd-types@1.7.0
  - @bilbomd/md-utils@1.1.25

## 2.17.1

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

## 2.17.0

### Minor Changes

- 9ae70fe: Job-complete emails now link directly to a results page that works without logging in (#978). Every new job gets an unguessable `results_token`, the unauthenticated `/results/:publicId` endpoints accept it alongside anonymous `public_id`s, and the worker/scoper emails link to `/results/<token>` (falling back to the dashboard link for jobs created before the token existed).

### Patch Changes

- Updated dependencies [9ae70fe]
  - @bilbomd/mongodb-schema@2.8.0
  - @bilbomd/md-utils@1.1.24

## 2.16.1

### Patch Changes

- ceda104: Update all non-major pnpm dependencies. Notable runtime bumps: mongoose 9.8.1 → 9.9.2, nodemailer 9.0.3 → 9.0.5, redis 6.1.0 → 6.2.1, express-rate-limit 8.6.1 → 8.6.2, openid-client 6.8.4 → 6.8.5, @bull-board 8.4.0 → 8.6.1, and MUI 9.2.0 → 9.3.1. Tooling bumps include vite 8.1.5 → 8.2.1, turbo 2.10.7 → 2.10.10 and typescript-eslint 8.65.0 → 8.67.0. No source changes were required.
- Updated dependencies [ceda104]
  - @bilbomd/mongodb-schema@2.7.6
  - @bilbomd/md-utils@1.1.23

## 2.16.0

### Minor Changes

- f70bc38: Changes the writeConfigFile() number_generation and fitting_algorithm parameters.

## 2.15.1

### Patch Changes

- 27739a6: Update dependencies to their latest compatible versions (bullmq 5.81.3, ioredis 5.11.1, mongoose 9.8.1, axios 1.19.0, @bull-board 8.4.0, @mui/x-data-grid 9.10.1, molstar 5.11.0, react 19.2.8, react-router 8.3.0, recharts 3.10.1, vite 8.1.5, eslint 10.8.0, typescript-eslint 8.65.0, prettier 3.9.6, turbo 2.10.7, and others).

  Major upgrades: connect-redis 10 (only breaking change is dropping Node 18/20 support; the store API is unchanged), jsdom 30 and @testing-library/jest-dom 7 (both test-only).

  ioredis is pinned to exact 5.11.1 to match the exact version required by bullmq 5.81.3. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

  Removed react-dropzone from @bilbomd/ui — it was declared but never imported anywhere in the source or the built bundle.

  Fixed the HeaderBox style assertion: jsdom 30 resolves `rem` to absolute px in `getComputedStyle` (jsdom 29 did not), so the expected padding is now `16px 8px` rather than `16px 0.5rem`.

- Updated dependencies [27739a6]
  - @bilbomd/md-utils@1.1.22
  - @bilbomd/mongodb-schema@2.7.5

## 2.15.0

### Minor Changes

- 3aef74d: Fix OpenMM glycoprotein preparation for branched and complex N-glycans. Previously, glycoprotein jobs failed during energy minimization with `Template match failed for residue: NLN` because the GLYCAM-renamed glycan was imported without any glycosidic linkages or sugar-skeleton bonds, and branched/reducing-end sugars were assigned incorrect GLYCAM residue names.

  - `glycam_rename.py`: derive the full set of substituted hydroxyls for every sugar and map it to the correct GLYCAM linkage prefix (including branched letter codes such as `VMB`, `XMA`), so reducing-end and branch-point sugars are named correctly (e.g. an O4-linked reducing GlcNAc is now `4YB`, not `0YB`).
  - `model_prep.py`: recognize letter-prefixed GLYCAM codes; rebuild sugar intra-residue bonds from the GLYCAM templates; and add protein→sugar and sugar→sugar glycosidic bonds by geometry.

  Verified end-to-end on a previously failing high-mannose glycoprotein job (minimization now completes successfully). Adds Python test coverage for the new naming and bond-repair logic.

### Patch Changes

- 1f118bf: Add Python tests to the CI pipeline. The worker image now bundles `pytest` in its OpenMM environment so the image is self-testable, and CI gains two gated jobs: a fast "Python tests (light)" job for the OpenMM-free tests (tools/python + stdlib worker scripts) and a "Worker Python tests (in image)" job that runs the OpenMM-dependent tests inside the built worker image. Pytest configuration is centralized in a root `pyproject.toml`, and OpenMM-dependent tests self-skip where the stack is unavailable.

## 2.14.13

### Patch Changes

- e04ad77: Update dependencies to their latest compatible versions (bullmq 5.79.3, mongoose 9.7.4, nodemailer 9.0.3, @bull-board 8.1.2, redis 6.1.0, MUI 9.2.0, @mui/x-data-grid 9.8.0, react-router 8.2.0, recharts 3.9.2, vite 8.1.4, vitest 4.1.10, eslint 10.6.0, typescript-eslint 8.63.0, prettier 3.9.5, turbo 2.10.4, and others).

  ioredis is pinned to 5.10.1 to match the exact version required by bullmq. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

- Updated dependencies [e04ad77]
  - @bilbomd/md-utils@1.1.21
  - @bilbomd/mongodb-schema@2.7.4

## 2.14.12

### Patch Changes

- cd7b271: Update Node.js to 26.4.0 and bump dependencies to latest (axios, mongoose, @mui/material, @mui/system, recharts, vite, @vitejs/plugin-react, globals, typescript-eslint). ioredis remains pinned to 5.10.1 to match bullmq's exact requirement.
- Updated dependencies [cd7b271]
  - @bilbomd/mongodb-schema@2.7.3
  - @bilbomd/md-utils@1.1.20

## 2.14.11

### Patch Changes

- 4693180: Add unit test coverage for previously untested worker modules: usage-events (context building, event recording), NERSC API token caching/refresh logic, and the rgyr/dmax and feedback python-script spawn wrappers. Extend config tests to cover env-var parsing, validation, and boolean/default helpers. Extend job-utils tests to cover the CHARMM spawn wrapper (spawnCharmm), the writeInputFile failure path, an additional handleError branch, and the invalid-user and missing-email notification paths. Raises worker coverage from ~65% to ~72% statements (43% to 51% branches).

## 2.14.10

### Patch Changes

- 6284830: Update dependencies to latest: bullmq, mongoose, nodemailer, uuid, @bull-board/\*, @mui/x-data-grid, react-router 8, and root tooling (@types/node 26, lint-staged). Pin ioredis to 5.10.1 to match the version bundled with bullmq and avoid duplicate-package type conflicts.
- Updated dependencies [6284830]
  - @bilbomd/md-utils@1.1.19
  - @bilbomd/mongodb-schema@2.7.2

## 2.14.9

### Patch Changes

- 7daa4c7: Update dependencies: form-data 4.0.6 (CVE fix), nodemailer 9.0.1, bullmq 5.78.1, axios 1.18.0, MUI 9.1.1/x-data-grid 9.5.0, react-router 7.18.0, molstar 5.10.1, multer 2.2.0. ioredis remains pinned at 5.10.1 per bullmq requirement.

## 2.14.8

### Patch Changes

- 6e4baf7: Auto jobs: recover per-residue pLDDT from the AlphaFold3-style PAE JSON (`atom_plddts`) when the uploaded structure's B-factor column is all zeros. Previously, structures that lost their pLDDT during preparation (e.g. protonation) silently produced no fixed_bodies or rigid_bodies, leaving the model un-flexed. pae2const.py now aligns `atom_plddts` to the structure's heavy atoms and logs the recovery, with a clear warning when neither the B-factor column nor the JSON carry pLDDT.
- c2ba6c5: Update npm dependencies to latest versions (axios, bullmq, morgan, concurrently, @mui/x-data-grid, react, react-dom, react-router, vite, vitest, typescript-eslint, and related). ioredis intentionally held at 5.10.1 for BullMQ compatibility.
- Updated dependencies [c2ba6c5]
  - @bilbomd/md-utils@1.1.18

## 2.14.7

### Patch Changes

- 005482b: Update dependencies to latest within range: bullmq, mongoose, nodemailer, date-fns, react-router, type-fest, eslint, lint-staged, and turbo. ioredis intentionally kept pinned at 5.10.1 to match BullMQ's exact ioredis dependency.
- Updated dependencies [005482b]
  - @bilbomd/mongodb-schema@2.7.1
  - @bilbomd/md-utils@1.1.17

## 2.14.6

### Patch Changes

- 4dafc05: Recover NERSC jobs stuck at "Submitted" that were submitted before the nersc
  persistence fix. The monitor now reconstructs the missing `nersc` sub-document
  from the successful submission step (parsing the NERSC JobID from the step
  message) so these jobs resume status tracking (#858).

## 2.14.5

### Patch Changes

- 347cae2: Fix NERSC JobID and Status not appearing in the Jobs table. The worker now
  persists the `nersc` sub-document to MongoDB immediately after Slurm submission,
  so the NERSC job monitor can track and display job status (#855).

## 2.14.4

### Patch Changes

- 35f62cc: Fix intermittent `ParallelSaveError` in the MD step by persisting step status via an atomic field update instead of a full-document save. Concurrent OpenMM per-Rg MD runs previously called `job.save()` on the same document instance simultaneously, throwing "Can't save() the same doc multiple times in parallel".

## 2.14.3

### Patch Changes

- 93f907f: Mark jobs and the specific failing step as 'Error' in MongoDB when any pipeline step throws. Previously, a partial OpenMM MD failure (e.g. one Rg target diverging with "Particle coordinate is NaN") left the job stuck as 'Running' with the MD step showing "5/6 completed". Pipeline steps in all OpenMM-capable pipelines (pdb, auto, alphafold, openfold, sans) are now wrapped with a shared `runPipelineStep` helper that invokes `handleError` so failures are surfaced clearly to the user.

## 2.14.2

### Patch Changes

- 5c15d8a: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).
- 6f17ac5: Display a warning alert on the single job page and public job page when MD ran on CPU due to CUDA being unavailable.
- Updated dependencies [5c15d8a]
- Updated dependencies [e2d4125]
  - @bilbomd/md-utils@1.1.16
  - @bilbomd/mongodb-schema@2.7.0

## 2.14.1

### Patch Changes

- 29200d1: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).
- Updated dependencies [29200d1]
  - @bilbomd/md-utils@1.1.15

## 2.14.0

### Minor Changes

- eb6a7c3: Add structured start/completed log messages with job UUID to all pipeline steps.

  Every step now emits `Starting <step> for job <uuid>` and `Completed <step> for job <uuid>` to the worker log, making it straightforward to extract per-step timing from log files. Steps covered: OpenMM minimize/heat/MD, CHARMM minimize/heat/MD, FoXS, MultiFoXS, pdb2crd, pae2const, autorg.

  Also adds `tools/parse_job_timing.py` — a standalone Python script (no dependencies) that parses the winston JSON worker log and reports a timing breakdown for a given job UUID, including OpenMM platform detection and MD simulation speed.

## 2.13.2

### Patch Changes

- 844bd2d: Replace print() with Python logging in all OpenMM scripts, add a post-minimization energy gate, and surface OpenMM stderr errors to the UI job status pages.

  All OpenMM Python scripts (minimize.py, heat.py, md.py, plot_rgyrs.py and all utils) now use a shared `utils/logger.py` logger. INFO-level output goes to stdout (visible as `[step][stdout]` in worker logs); WARNING and ERROR go to stderr (`[step][stderr]`), matching the log levels already applied by the Node.js worker.

  A post-minimization energy gate in minimize.py checks potential energy after `minimizeEnergy()` completes and exits with code 1 if the value is NaN/Inf or exceeds 1,000,000 kJ/mol — catching severe atom-clash failures at the correct step rather than as an opaque NaN crash during heating.

  The heating loop in heat.py now reports potential energy alongside temperature at each 1000-step checkpoint and includes NaN position detection with an early abort.

  A pre-minimization clash detection step (clash_check.py) was added to identify severe atom overlaps before minimization begins.

  The UI (SingleJobPage and PublicJobPage) now displays the stderr error message from the failed step in the job failure alert, giving users actionable feedback instead of a generic error message.

## 2.13.1

### Patch Changes

- c302402: Add CIF file support to the BilboMD SANS job form. Users can now upload _.cif (mmCIF) structure files in addition to _.pdb files, matching the capability of other BilboMD pipeline forms.

## 2.13.0

### Minor Changes

- 5a042dc: Enable parallel OpenMM MD runs on a single GPU via CUDA process sharing. Set `OPENMM_MD_CONCURRENCY` env var to run multiple Rg-constrained MD simulations concurrently on one A100, significantly reducing total MD wall time.

### Patch Changes

- 9e056e4: Fix OF3 and AlphaFold pipelines timing out after 5 minutes due to undici's default headersTimeout. Switch callOf3Service and callColabFoldService from native fetch to axios, which does not impose a headers-level timeout separate from the overall request timeout. Also adds BullMQ heartbeat to callColabFoldService to match the OF3 implementation.
- 5a042dc: Move OpenMM MD PDB frame writing to after simulation completes, eliminating GPU stalls per Rg run caused by inline text-format writes blocking the trajectory.
- 5a042dc: Buffer RgyrDmax rows in memory and write CSV after simulation, eliminating per-step disk flushes. Add CUDA MPS pipe mount to Epyc dev compose for GPU-sharing experiment.

## 2.12.0

### Minor Changes

- e664424: Add Dmax computation to OpenMM reporter and fix null Rgyr/Dmax in consolidated_rgyr_dmax_data.json for OpenMM jobs.

  Renames `RadiusOfGyrationReporter` to `RgyrDmaxReporter` (backward-compatible alias kept) and extends it to also compute and write Dmax alongside Rgyr, using CA atoms only — consistent with the CHARMM dcd2pdb pipeline. The combined CSV is now named `rgyr_dmax.csv` (previously `rgyr.csv` locally, `rgyr_report.csv` on NERSC).

  Updates `rgyr_v_dmax_analysis.py` to read `rgyr_dmax.csv` files from `openmm/md/rg_*/` directories when building `consolidated_rgyr_dmax_data.json`, so OpenMM jobs now have non-null `rgyr` and `dmax` values instead of `null`.

### Patch Changes

- ab9a1dd: Update BilboMD citation to the published NAR 2026 paper. Worker README files now include the new citation and a BibTeX entry. UI pages (Home, About, Help, Acknowledgments) now show a copyable BibTeX block alongside the citation.
- Updated dependencies [6a693d2]
  - @bilbomd/bilbomd-types@1.6.1
  - @bilbomd/md-utils@1.1.14

## 2.11.1

### Patch Changes

- 8b284ab: Refactor results-gathering utilities to eliminate duplication across pipelines.
  - Extract `copyFiles`, `writeJsonFile`, and `createResultsArchive` as shared exports from `prepare-results.ts`; remove local copies from `bilbomd-sans-functions.ts` and `bilbomd-multi-functions.ts`
  - Unify three separate `createReadmeFile` implementations into the shared `create-readme-file.ts`, now supporting all job types (PDB, CRD, Auto, AlphaFold, OpenFold, SANS, Multi)
  - Move `bilbomd_job.json` write to after the feedback script runs so the snapshot reflects any feedback fields saved back to MongoDB

- 475dd8d: Improve results.tar.gz contents across standard, SANS, and Multi pipelines.
  - Copy `consolidated_rgyr_dmax_data.json` and `multi_foxs.log` into results for all standard pipelines (PDB, CRD, Auto, AlphaFold, OpenFold)
  - Fix SANS minimized PDB lookup to use the same three-path fallback as standard pipelines (OpenMM → new CHARMM layout → legacy root)
  - Add minimized PDB DAT file to SANS results
  - Include the primary SAXS data file and `multi_foxs.log` in Multi results

## 2.11.0

### Minor Changes

- d82f306: Add CHARMM36 force field fallback for non-standard backbone residues (SEP, TPO, PTR, CYM, CYSP).

  Previously, backbone-integrated non-standard residues were incorrectly treated as standalone GAFF2 ligands, causing a crash when OpenMM tried to match the backbone of the adjacent standard residue. CHARMM36 (`charmm36_2024.xml`) ships with full backbone-aware templates for phosphoserine (SEP), phosphothreonine (TPO), phosphotyrosine (PTR), deprotonated cysteine (CYM), and phosphocysteine (CYSP).

  The worker now detects these residues in the input PDB and automatically selects `charmm36_2024.xml + implicit/gbn2.xml` instead of the default AMBER19 force field. Backbone bonds missing after PDBFixer parsing are repaired before the system is built. If OpenMM still cannot resolve a residue, the unrecognized residue name and index are captured and surfaced in the job error message.

### Patch Changes

- d82f306: Fix OpenMM template matching failure for CHARMM36 phospho-residues (TPO, SEP, PTR).

  Three root causes were identified and fixed in `model_prep.py`:
  1. **Wrong H atom names from PDBFixer**: PDBFixer adds CCD-based H atoms to TPO/SEP/PTR with names incompatible with the CHARMM36 template (e.g. `H`/`H2` instead of `HN`, `HOP2`/`HOP3` instead of `H3T`). These are now stripped and re-added with correct CHARMM36 names via full hydrogen definitions.
  2. **Missing intra-residue bonds**: PDBFixer leaves TPO/SEP/PTR residues with no internal bond connectivity, causing OpenMM's graph-based template matcher to fail. New function `_add_charmm36_intra_bonds()` reads bonds directly from the CHARMM36 ForceField templates and adds them before `addHydrogens()` is called.
  3. **Phosphate oxygen name mismatch**: Some PDB files use PDB standard `OP1`/`OP2`/`OP3` while the CHARMM36 template requires `O1P`/`O2P`/`O3P`. New function `_rename_charmm36_atoms()` normalises these names. The `pdbNames.xml` alias only applies to Nucleic residues, not protein-context phospho-residues.

- d82f306: Add openmm_forcefield field to job documents to record the OpenMM force field
  files selected at runtime (e.g. AMBER19, CHARMM36, GLYCAM).
- 8f4e257: Log the underlying cause of fetch errors in handleError so failures like TimeoutError or ECONNREFUSED are visible in logs instead of just "fetch failed".
- Updated dependencies [d82f306]
  - @bilbomd/mongodb-schema@2.6.1
  - @bilbomd/md-utils@1.1.13

## 2.10.0

### Minor Changes

- c2137eb: Add BilboMD OF3 pipeline using OpenFold3 for structure prediction.

  OpenFold3 replaces ColabFold as the structure predictor and supports Protein,
  DNA, and RNA chains simultaneously. The downstream OpenMM MD + FoXS + MultiFoXS
  pipeline is identical to BilboMD AF. Input is a JSON query file; the best sample
  is selected by `sample_ranking_score` from OpenFold3 confidence outputs.

- c2137eb: Replace docker socket spawning with HTTP sidecars for OpenFold3 and ColabFold.

  The worker no longer requires `/var/run/docker.sock` to be mounted. OpenFold3 and
  ColabFold now run as dedicated long-lived HTTP microservice containers
  (`bilbomd-of3-service`, `bilbomd-colabfold-service`) that the worker calls over the
  internal Docker network. This eliminates the root-equivalent host access that the
  docker socket granted and was the vector exploited in the recent security breach.

### Patch Changes

- b9c8a64: Update all npm/pnpm dependencies to latest versions within semver ranges.

  Notable updates: mongoose 9.4→9.6, molstar 5.8→5.9, react-router 7.14→7.15, vite 8.0.7→8.0.11, bullmq 5.73→5.76, msw 2.13→2.14, MUI 9.0.0→9.0.1, react/react-dom 19.2.5→19.2.6.

- Updated dependencies [c2137eb]
  - @bilbomd/bilbomd-types@1.6.0
  - @bilbomd/mongodb-schema@2.6.0
  - @bilbomd/md-utils@1.1.12

## 2.9.4

### Patch Changes

- 6ca5249: Harden Docker Compose deployments: remove Docker socket mount from worker, add no-new-privileges to all services, set read_only root filesystem on worker containers with /tmp tmpfs, and drop all Linux capabilities from worker. Addresses F-7 pen test finding (Docker socket privilege escalation).
- b41b107: Add custom seccomp profile blocking AF_ALG sockets (CVE-2026-31431) and other dangerous syscalls not needed by BilboMD containers. Profile applied to all services in all Docker Compose environments. Addresses F-6 pen test finding.
- be7f034: Strip all SUID/SGID bits from container filesystems before dropping to non-root user. Added to backend, ui, worker-base, worker, scoper-base, and scoper Dockerfiles. Addresses F-6 pen test finding (SUID binary privilege escalation).
- Updated dependencies [e4aa0b3]
- Updated dependencies [24b6dc2]
  - @bilbomd/md-utils@1.1.11
  - @bilbomd/mongodb-schema@2.5.5

## 2.9.3

### Patch Changes

- a5fd493: Add PDB preparation step (strip waters and ions) to SANS OpenMM pipeline. Rename strip_ions.py → prep_pdb.py and runStripIons → runPrepPdb for accuracy — the script has always removed both HOH waters and metal/polyatomic ions.

  Add GAFF2/metal cofactor alerts to the SANS new job form, matching the behaviour already present on the Classic PDB and Auto forms.

## 2.9.2

### Patch Changes

- 964095e: Surface step progress messages on the public job page. The FoXS step now writes periodic progress text (e.g. "FoXS: 1800/3600 (50%)") to the MongoDB step message alongside the BullMQ update. The public job API now includes steps data, and the public job progress box displays the latest step message below the progress bar.
- Updated dependencies [964095e]
  - @bilbomd/bilbomd-types@1.5.4
  - @bilbomd/md-utils@1.1.10

## 2.9.1

### Patch Changes

- 04bd25d: Add Molstar viewer support for SANS jobs.

  Worker: fix SANS ensemble PDB files to use proper MODEL N / ENDMDL formatting so Molstar can load each conformation as a separate assembly. Populate results.sans.ensembles in MongoDB after each SANS job completes.

  UI: enable the Molstar viewer for completed SANS jobs in SingleJobPage. Viewer.tsx now routes SANS jobs through the same ensemble loading path as classic/auto/alphafold jobs.

## 2.9.0

### Minor Changes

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

## 2.8.0

### Minor Changes

- 5739029: Switch OpenMM base force field from CHARMM36+HCT to Amber19SB+GBn2. Add carbohydrate detection for glycoprotein PDB inputs; when detected, the job fails early with an actionable error directing users to the CHARMM engine until full GLYCAM preprocessing support is implemented (see #655).
- 5739029: Add GLYCAM glycoprotein support for PDB + OpenMM pipeline (issue #655 Phase 2).

  Glycosylated PDB inputs submitted with the OpenMM engine are now processed correctly instead of failing with an error. Key changes:
  - New `strip_cofactors.py` strips FAD, HEM, PCA, and other cofactors that have no bundled Amber parameters before MD; writes `stripped_cofactors.json` so the pipeline can surface a user warning.
  - New `utils/glycam_rename.py` (importable) and `glycam_rename.py` (CLI) convert standard PDB residue names to GLYCAM format before PDBFixer runs: ASN→NLN (N-linked), THR→OLT and SER→OLS (O-linked); sugar residues renamed to GLYCAM codes (0NB for terminal GlcNAc, 0MA/0MB for terminal mannose, etc.). Anomer determined from 3D geometry.
  - `minimize.py` calls GLYCAM rename when `has_carbohydrates: true` in config, and skips `PDBFixer.addMissingAtoms()` for glycoprotein inputs (PDBFixer has no carbohydrate templates).
  - `openmm-functions.ts` no longer throws for glycoproteins; sets `has_carbohydrates` in the config YAML and adds `amber14/GLYCAM_06j-1.xml` to the force field list when carbs are detected.
  - `bilbomd-pdb.ts` runs the cofactor-strip step in the OpenMM branch before config preparation.

- beb5e69: Show non-protein entities (glycans, ligands, metal ions) in trajectory movies. Previously, PyMOL's cartoon representation left these atoms invisible; organic entities now render as sticks and inorganic atoms as spheres, both colored by element.

### Patch Changes

- ab80931: Fix non-protein atoms (glycans, FAD, cofactors) being reassigned to Chain B in OpenMM output PDB files. Added `keepIds=True` to all `PDBFile.writeFile` calls in heat.py, md.py, and pdb_writer.py so chain IDs from the input structure are preserved throughout the pipeline.
- Updated dependencies [d0504b0]
  - @bilbomd/bilbomd-types@1.5.3
  - @bilbomd/md-utils@1.1.9

## 2.7.5

### Patch Changes

- 2c512bc: Normalize CHARMM-style DNA residue names (ADE/GUA/CYT) to standard PDB names (DA/DG/DC) before PDBFixer runs. OpenMM's pdbNames.xml maps ADE/GUA/CYT to RNA residues, causing PDBFixer to add spurious O2' atoms to DNA chains. DNA is detected by absence of the O2' ribose atom.

## 2.7.4

### Patch Changes

- 9289689: Fix OpenMM minimize crash for DNA/RNA complexes by stripping all H atoms before calling addHydrogens. PDBFixer can partially hydrogenate DNA/RNA residues, leaving them in a state that fails forcefield template matching. Stripping all H first lets addHydrogens place them correctly from forcefield templates.

## 2.7.3

### Patch Changes

- 682fd84: Fix DNA/RNA residue handling in both CHARMM and OpenMM pipelines.

  OpenMM: `minimize.py` now calls `Modeller.addHydrogens(forcefield)` after PDBFixer so that DNA/RNA residues get all required hydrogen atoms (PDBFixer alone misses some, causing a "No template found" crash at system creation).

  CHARMM: `constraintUtils.ts` segment-ID mapping now correctly handles DNA/RNA chains. `parseInpConstraints` strips the mol-type prefix (PRO/DNA/RNA/CAR/CAL) to extract the real chain ID from pdb2crd segids (e.g. `DNAD` → `D`). `generateInpFromConstraints`/`convertYamlToInp` accept an optional `chainSegidMap` built by the new `buildChainSegidMap` utility, so YAML→INP conversion emits the correct segid for each chain instead of always defaulting to `PRO{chain}`.

- Updated dependencies [682fd84]
  - @bilbomd/md-utils@1.1.8

## 2.7.2

### Patch Changes

- 298405b: Fix dcd2pdb CHARMM scripts failing with fatal NBFIX error when reading CGenFF parameter files. Set bomlev -2 in dcd2pdb and dcd2pdb-sans templates to match the other MD step templates.

## 2.7.1

### Patch Changes

- a0acc15: build docker image from ghcr.io/bl1231/bilbomd-worker-base:0.0.8-dev5

## 2.7.0

### Minor Changes

- 33ec715: Replace legacy toppar directory with CHARMM-bundled toppar from the c49b2 build stage. Switch protein force field from CHARMM36 to CHARMM36m (par_all36m_prot.prm). Replace CGenFF auto-generated FAD parameters with peer-reviewed cofactors stream (Aleksandrov, J. Comput. Chem. 2019). No custom topology files remain in the repository.

## 2.6.5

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

- 08cdf90: Strip metal ions (ZN, MG, CA, FE, etc.) from PDB chains before CHARMM pdb2crd conversion. Fixes job failure when PDB/CIF files contain ions that CHARMM's standard topology does not recognise. Ion-only chains are silently skipped rather than passed to CHARMM.

## 2.6.1

### Patch Changes

- ec69fcd: Replace hard-coded Python binary paths with configurable environment variables. `OPENMM_PYTHON_BIN` (default: `/opt/envs/openmm/bin/python`) and `BASE_PYTHON_BIN` (default: `/opt/envs/base/bin/python`) can now be set to override paths without rebuilding the container.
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

## 2.5.2

### Patch Changes

- d9a702d: Update all dependencies. Patch/minor bumps across the board: bullmq, dotenv, mongoose, eslint, molstar, react-router, msw, vite, sass-embedded, @types/node, turbo. Bump @types/nodemailer from ^7 to ^8 to match the already-upgraded nodemailer v8 runtime.
- Updated dependencies [d9a702d]
  - @bilbomd/md-utils@1.1.4
  - @bilbomd/mongodb-schema@2.5.1

## 2.5.1

### Patch Changes

- eeb1eed: Fix Dependabot PRs failing CI due to pnpm frozen lockfile mismatch. CI now skips --frozen-lockfile when the PR author is dependabot[bot].
- 48dfcdc: Fix three related bugs in the NERSC job submission and monitoring path.
  1. `makeBilboMDSlurm` was silently swallowing errors, allowing the pipeline to proceed to Slurm submission even when the batch file was never prepared.
  2. `submitBilboMDSlurm` was not validating the NERSC-returned job ID, writing `nersc.jobid = null` to MongoDB and marking the BullMQ job as completed — causing jobs to appear permanently stuck.
  3. The job monitor was calling `updateJobStepsFromSlurmStatusFile` for PENDING jobs, but `status.txt` does not exist until the Slurm job starts running, causing the monitor to mark healthy jobs as Error on every cycle.

- Updated dependencies [fc1be50]
  - @bilbomd/bilbomd-types@1.4.1

## 2.5.0

### Minor Changes

- 8849e8b: Standardize MD engine output directory layout across all pipelines and deployments.

  All OpenMM steps now write to `openmm/minimize/`, `openmm/heat/`, and `openmm/md/` (previously used a flat `minimize/`, `heat/`, `md/` layout locally, and `openmm/minimization/`, `openmm/heating/`, `openmm/md/` at NERSC). CHARMM layout (`charmm/minimize/`, `charmm/heat/`, `charmm/md/`) is unchanged.

  Also fixes a bug in `prepare-results.ts` where the NERSC OpenMM DAT file fallback path was identical to the local OpenMM path and would never find the NERSC file.

- 474cef7: Add results_ready flag to track results packaging outcome independently of job status.

  Jobs that complete all MD science steps but fail during final tar.gz creation now remain
  Completed rather than Failed. A new results_ready boolean field (false by default) is set
  to true only after a successful archive is created, making the packaging outcome observable.

  The UI disables the Download Results button and shows a warning when results_ready is false,
  and surfaces download errors to the user via an Alert instead of silently logging to console.

### Patch Changes

- Updated dependencies [474cef7]
  - @bilbomd/mongodb-schema@2.5.0
  - @bilbomd/bilbomd-types@1.4.0
  - @bilbomd/md-utils@1.1.3

## 2.4.4

### Patch Changes

- 0537640: Upgrade major npm dependencies: TypeScript 6.0, Vite 8, @vitejs/plugin-react 6, jsdom 29, @types/supertest 7.
  - Update `vite.config.ts` to use `rolldownOptions` (renamed from `rollupOptions` in Vite 8)
  - Fix `vi.mock` factory JSX hoisting incompatibility introduced by @vitejs/plugin-react 6
  - Update eslint-config peer dependency to accept TypeScript 5 or 6

- Updated dependencies [0537640]
  - @bilbomd/md-utils@1.1.2

## 2.4.3

### Patch Changes

- be1e0a5: Make SMTP mail settings fully configurable via environment variables. Adds support for `BILBOMD_MAILER_SECURE` (TLS toggle) and optional `BILBOMD_MAILER_USER`/`BILBOMD_MAILER_PASS` (SMTP auth) in all three apps. Worker and Scoper now respect `BILBOMD_MAILER_HOST` and `BILBOMD_MAILER_PORT` from env instead of hard-coded values. Existing deployments are unaffected — all new vars default to current behavior.

## 2.4.2

### Patch Changes

- 976468f: Fix OpenMM base dat file path so the minimized PDB FoXS result is correctly found and copied to results/. This restores the 1-state ensemble model in the FoXS Ensemble Chi² residuals chart for OpenMM jobs.

## 2.4.1

### Patch Changes

- c14c67c: Fix OpenMM base dat file path so the minimized PDB FoXS result is correctly found and copied to results/. This restores the 1-state ensemble model in the FoXS Ensemble Chi² residuals chart for OpenMM jobs.

## 2.4.0

### Minor Changes

- eab35ef: Improve worker code quality, maintainability, and performance. Consolidate duplicated progress tracking into a reusable helper function (reducing ~178 lines of code). Refactor handler switch statements to use configuration-driven approach for better maintainability. Remove module-level mutable state in favor of BullMQ's built-in metrics API. Parallelize NERSC job monitoring with concurrency limit of 10 for up to 10x performance improvement when processing multiple jobs.
- 5248e04: Enhance worker code quality with centralized configuration and comprehensive test coverage. Extract all magic numbers to config/constants.ts (worker concurrency, polling intervals, retry settings, progress calculation). Consolidate duplicated error handling into shared helpers/errors.ts utility. Add 100% test coverage for mongo-utils.ts and workerControl.ts, plus 63% coverage for job-utils.ts (39 new tests total). Improve runPythonStep.ts coverage from 88% to 92%. Remove dead/commented code across worker files.

### Patch Changes

- 5c22961: Improve worker reliability and error handling. Add graceful shutdown handling for SIGTERM/SIGINT signals to properly close workers and Redis connections. Implement connection retry logic for MongoDB (5 attempts with 5s delay) to handle transient connection failures. Add startup validation for required environment variables to fail-fast on misconfiguration. Include multimdWorker in pause/resume logic for NERSC token validation. Make error throwing explicit in all job handlers (bilboMd, multiMd, movie) to ensure BullMQ correctly marks failed jobs. Add comprehensive test coverage for config validation and worker handlers.

## 2.3.8

### Patch Changes

- a8a0abb: Add test coverage display to README
  - Add json-summary reporter to backend and worker vitest configs
  - Add json-summary reporter to UI vite config
  - Create coverage update script for GitHub Actions
  - Add coverage-report job to CI workflow
  - Add test coverage table to README with automatic updates on main branch pushes

- cebfddb: bump nodejs to v24.13.1
- 624082c: Fix TypeScript build errors related to schema type inference and ObjectId type handling. Added explicit type annotations to assetsSchema and resultsSchema to resolve BSON dependency issues. Updated worker and backend to properly handle user field as either ObjectId or populated IUser object.
- Updated dependencies [cebfddb]
- Updated dependencies [624082c]
- Updated dependencies [190fe68]
  - @bilbomd/mongodb-schema@2.4.1
  - @bilbomd/md-utils@1.1.1

## 2.3.7

### Patch Changes

- 4dab2a7: Update NERSC slurm python scripts to use `bilbomd-perlmutter-worker:0.0.29`

## 2.3.6

### Patch Changes

- e53e045: Hopefully fixed the pdb2crd upper/lowercase CAR CAL bug
- 7eeef80: changing MW_ERR_CUTOFF for the feedback script
- e497ffc: Apparently Python sets have non-deterministic iteration order. This was makign our `pdb2crd.py` script produce inconsistent results.

## 2.3.5

### Patch Changes

- 296a257: Make sure we use the full `pdb2crd_chain_` prefix

## 2.3.4

### Patch Changes

- 4a7803a: Fix bug where uppercase carbohydrate chain IDs were being treated as lowercase durin PDB to CRD conversion.

## 2.3.3

### Patch Changes

- 0e38e5a: Fix the dcd2pdb logic for BilboMD SANS jobs to look in `charmm/md` for `*.dcd` files.
- f4f450d: Fix initfox step to look in proper place for `minimization_output.pdb` file.
- d1823f6: Adjust workers to use new CHARMM subdirectory organization

## 2.3.2

### Patch Changes

- 55965cf: Fix error when trying to send email for anonymous jobs
  Add extra redundent `pae` step for slurm-generated `status.txt` files

## 2.3.1

### Patch Changes

- 4efba67: patch to handle both absolute Docker paths and relative paths
- c541a29: Update dependencies
- 27e0b76: Refactor the slurm gen scripts to create pipeline-specific `status.txt` files

## 2.3.0

### Minor Changes

- 6ce0ac6: Refactor NERSC Slurm prep script from bash to Python

### Patch Changes

- f34ba14: Add PDB remediate step for CHARMM jobs run on NERSC
- 8dd6c75: prepareResults now finds files in CHARMM subdirectories
- 92f78b0: Skip email for anonymous jobs on NERSC

## 2.2.1

### Patch Changes

- 340fb56: Fix bug #333 (AF outputs not preppped properly for pae2const)

## 2.2.0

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

## 2.1.5

### Patch Changes

- a0c6ed3: Add a docker base image for the worker.
- 1d0c4f5: Update nodejs
  Update pnpm
  Update all deps
  Fix some typescript errors that surfaced.
- Updated dependencies [1d0c4f5]
  - @bilbomd/mongodb-schema@2.3.5
  - @bilbomd/md-utils@1.0.20

## 2.1.4

### Patch Changes

- 0daf2a4: improved cicd pipeline
- Updated dependencies [0daf2a4]
  - @bilbomd/bilbomd-types@1.3.3
  - @bilbomd/md-utils@1.0.19
  - @bilbomd/mongodb-schema@2.3.4

## 2.1.3

### Patch Changes

- 34ef235: Update all dependencies with minor or patch level bumps
- 690bed9: Update mongoose from v8 to v9.
  Split `backend` tests into unit and integration
- Updated dependencies [34ef235]
- Updated dependencies [690bed9]
  - @bilbomd/md-utils@1.0.18
  - @bilbomd/bilbomd-types@1.3.2
  - @bilbomd/mongodb-schema@2.3.3

## 2.1.2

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

- Updated dependencies [16f7879]
  - @bilbomd/mongodb-schema@2.3.2
  - @bilbomd/bilbomd-types@1.3.1
  - @bilbomd/md-utils@1.0.17

## 2.1.1

### Patch Changes

- da97649: Refresh dependencies across the workspace to pick up recent bug fixes and minor improvements. No schema/API changes and no expected breaking changes.
  - Backend/Worker/Scoper: `bullmq@5.66`, `mongoose@8.20.3`, `winston@3.19`, `cron@4.4`
  - UI: `react@19.2.3`, `react-dom@19.2.3`, `@mui/x-data-grid@8.22`, `recharts@3.6`, `molstar@5.4.2`
  - Tooling: `vite@7.3`, `@vitejs/plugin-react@5.1.2`, `vite-tsconfig-paths@6.0.1`, `jsdom@27.3`, `sass-embedded@1.96`, `eslint@9.39.2`, `@typescript-eslint@8.50`, `@types/node@25`
  - Lint/tests: small cleanups to silence unused vars/imports in a few UI tests; no behavioral changes.

- Updated dependencies [da97649]
  - @bilbomd/mongodb-schema@2.3.1
  - @bilbomd/md-utils@1.0.16

## 2.1.0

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

## 2.0.9

### Patch Changes

- Updated dependencies [53937de]
  - @bilbomd/mongodb-schema@2.2.0
  - @bilbomd/md-utils@1.0.14

## 2.0.8

### Patch Changes

- 1c71d30: Update npm dependencies
- Updated dependencies [1c71d30]
  - @bilbomd/mongodb-schema@2.1.2
  - @bilbomd/md-utils@1.0.13

## 2.0.7

### Patch Changes

- b107fdb: Manually trigger patch to all packages
- Updated dependencies [b107fdb]
  - @bilbomd/md-utils@1.0.12
  - @bilbomd/mongodb-schema@2.1.1

## 2.0.6

### Patch Changes

- 3b0da23: Add Example Data option for Alphafold jobs
  Adjust all `config.ts` to support boolean toggles for pipeline availability
- 89c7d7b: [BUG] NERSC Alphafold jobs were using the wrong container

## 2.0.5

### Patch Changes

- 2ff4c96: Refactor `Scoper` results and steps to align with new DTO mindset
- Updated dependencies [bdc6d1d]
- Updated dependencies [2ff4c96]
  - @bilbomd/mongodb-schema@2.1.0
  - @bilbomd/md-utils@1.0.11

## 2.0.4

### Patch Changes

- a4082e0: update for CVE-2025-64756
- Updated dependencies [a4082e0]
  - @bilbomd/mongodb-schema@2.0.2
  - @bilbomd/md-utils@1.0.10

## 2.0.3

### Patch Changes

- 1d9457e: Add script to automatically sync the NERSC scripts from `bilbomd-worker` to CFS when SPIN image starts.

## 2.0.2

### Patch Changes

- 91ce282: Update the NERSC Slurm generation bash script.

## 2.0.1

### Patch Changes

- c417040: Update all pnpm dependencies
- Updated dependencies [c417040]
  - @bilbomd/mongodb-schema@2.0.1
  - @bilbomd/md-utils@1.0.9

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
  - @bilbomd/md-utils@1.0.8

## 1.24.3

### Patch Changes

- 2335ee6: Update license as per IPO
- 9f102df: fix the path logic when parsing `ensemble_size_N.txt` files (bug #199)
  consolodate `prepareResults` functions for several workflows
- Updated dependencies [2335ee6]
  - @bilbomd/md-utils@1.0.7
  - @bilbomd/mongodb-schema@1.12.2

## 1.24.2

### Patch Changes

- 3bad4a2: Use versioned OpenMM (v8.4.0) instead of `master` branch
  Pin CUDA to v12 for NERSC `bilbomd-openmm-worker` Docker image
- fce115a: Update nodejs and dependencies
- Updated dependencies [fce115a]
  - @bilbomd/md-utils@1.0.6

## 1.24.1

### Patch Changes

- 93da9d9: Use versioned OpenMM (v8.4.0) instead of `master` branch
- 578d870: Add LBL license
- Updated dependencies [578d870]
  - @bilbomd/md-utils@1.0.5
  - @bilbomd/mongodb-schema@1.12.1

## 1.24.0

### Minor Changes

- 3091aeb: Remove dedicated BullMQ queue to process PDB to CRD conversion.
  Add extra step in the worker to do conversion instead.

## 1.23.0

### Minor Changes

- 6c1e84e: Add OpenMM config and constraint files to results dir
  Reorganize pipeline functions

### Patch Changes

- 3e2f5b4: Update pnpm and dependencies
- Updated dependencies [3e2f5b4]
  - @bilbomd/md-utils@1.0.4

## 1.22.1

### Patch Changes

- 267faf5: Adjust alpha factor for MW estimation in `mw_bayes.py`
- d51af33: Make sure we reserve GPUs for our workers on machines with GPUs.

## 1.22.0

### Minor Changes

- e110840: Add ability to make mp4 movies from Molecular Dynamics trajectory file (`*.dcd` files)
  Creates one mp4 moview per DCD file. Only implemented for OpenMM.
  Add movie gallery and viewer to Jobs result page in UI.
  Add PyMOL to the `bilbomd-worker-base` image

### Patch Changes

- 258ac41: Use `set` to update `md_constraints` in mongo ratehr than direct assignment of YAML values.
- Updated dependencies [e110840]
  - @bilbomd/mongodb-schema@1.12.0
  - @bilbomd/md-utils@1.0.3

## 1.21.0

### Minor Changes

- 9d755b6: Add OpenMM params to MongoDB Job Schema
  Remove all `OMM_*` env variables from `.env.example`
  Remove all `OMM_*` env variables from `infra/helm/templates/bilbomd-configmaps.yaml`

### Patch Changes

- ef6ace8: Fix CLI arg for `pae2const.py` in the NERSC slurm prep script `apps/worker/scripts/nersc/gen-openmm-slurm-file.py`.
  Add a new `README.md` with instructions on building `bilbomd-worker-base` Docker image
  Bump CHARMM to `c49b2`
- 5abfc4f: bump `bilbomd-worker-base` to `v0.0.3`
- Updated dependencies [9d755b6]
  - @bilbomd/mongodb-schema@1.11.0
  - @bilbomd/md-utils@1.0.2

## 1.20.0

### Minor Changes

- 1cfa2b1: Store `md_constraints` in mongodb

### Patch Changes

- 1bfa7ef: Implement p-limit for faster **FoXS** calculations
- Updated dependencies [1cfa2b1]
- Updated dependencies [02969d1]
  - @bilbomd/mongodb-schema@1.10.0
  - @bilbomd/md-utils@1.0.1

## 1.19.2

### Patch Changes

- d2152d8: Remove `environment.yml` from apps/worker
- 54283b0: Make sure largest rigid body becomes fixed.
- 361341d: Fix **BilboMD Auto** pipeline on hyperion when md_engine is `OpenMM`.
- 1574fa3: Add OpenMM ENV variables for runtime configuration of md settings

## 1.19.1

### Patch Changes

- 3a61d44: Update pnpm dependencies
- Updated dependencies [3a61d44]
  - @bilbomd/mongodb-schema@1.9.4

## 1.19.0

### Minor Changes

- 8cba652: Complete refactor of `pae_ratios.py`
  - Renamed to `pae2const.py`.
  - Added numerous CLI arguments to adjust the clustering behavior.
  - Improved ability to detect "weak" off-diagonal regions in the PAE matrix.

### Patch Changes

- 34c6f21: Update all deps
- Updated dependencies [34c6f21]
  - @bilbomd/mongodb-schema@1.9.3

## 1.18.6

### Patch Changes

- f17071f: move python `pae_ratios.py` script to tools/python
  move python `pdb2crd.py` script to tools/python
  move segid mol type util functions to `pdb_utils.py` script in tools/python

## 1.18.5

### Patch Changes

- 5e867df: remove CHARMM NTER patch

## 1.18.4

### Patch Changes

- a37ac24: Cleanup some of the Typescript errors encountered when turning on 'strict' is true.
- db8ebb2: Refactor `spawnPaeToConst` to handle new `pae_ratios.py` command line args/
  Adjust `apps/worker/scripts/nersc/gen-bilbomd-slurm-file.sh` to handle new `pa_ratios.py` command line args.

## 1.18.3

### Patch Changes

- dbe5618: Cleanup the node mailer code

## 1.18.2

### Patch Changes

- fb148b1: Fixes to `multi_foxs` steps for the NERSC deployment
  - adjust backend `getFoxsBilboData` to look in the `openmm/md` directory for results
  - adjust the worker `run-multifoxs.py` script to accept various command line args.
- 4e3b5a9: Fix nodemailer `defaultLayout` which should be a string NOT a boolean, but also must be defined otherwise you get `main` as your email template. So it seems we need to define it as an empty string so that we can override it later with our custom template.

## 1.18.1

### Patch Changes

- 8cc2f8f: fix a bug in the mailer that was hardcoding a boolean `false` as tthe literal template name for all emails. yuck!

## 1.18.0

### Minor Changes

- 05fc856: Refactoring to support `OpenMM` as th` `md_engine`.
  In particular this PR includes improvments to the Python script that runs on NERSC to prepare Slurm batch files.

### Patch Changes

- 76784b5: fix paths in `gen-openmm-slurm-file.py` script.

## 1.17.2

### Patch Changes

- 0c52175: Refactor `backend` job handlers to accept `md_engine` (CHARMM or OpenMM) and handle it appropriately.
  - Classic/PDB - accepts and adjusts steps accordingly
  - Classic/CRD - rejects and informs caller
  - Auto - accepts and adjusts steps accordingly
  - AF - accepts and adjusts steps accordingly

  Refactor `worker` pipeline code to handle `md_engine`
  - `apps/worker/src/services/pipelines/bilbomd-auto.ts` now accepts OpenMM
  - `apps/worker/src/services/functions/openmm-functions.ts` allows both `IBilboMDPDBJob` and `IBilboMDAutoJob` Job types.

- 88234e0: Add tests for helper functions. This required some changes to mailer and runPythonStep code

## 1.17.1

### Patch Changes

- 3158ff6: testing GitHub Action CI pipeline and teh ability to tag images with semver value.
- Updated dependencies [3158ff6]
  - @bilbomd/mongodb-schema@1.9.2

## 1.17.0

### Minor Changes

- d494d1f: This PR resulting in complete removal of BioXTAS and ATSAS as dependencies
