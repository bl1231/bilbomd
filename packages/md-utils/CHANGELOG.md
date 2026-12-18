# @bilbomd/md-utils

## 2.0.4

### Patch Changes

- Updated dependencies [be5f3e4]
- Updated dependencies [bdf5786]
  - @bilbomd/mongodb-schema@2.17.1
  - @bilbomd/bilbomd-types@1.24.0

## 2.0.3

### Patch Changes

- Updated dependencies [71d44ac]
  - @bilbomd/mongodb-schema@2.17.0
  - @bilbomd/bilbomd-types@1.23.0

## 2.0.2

### Patch Changes

- Updated dependencies [2c80dec]
  - @bilbomd/mongodb-schema@2.16.1
  - @bilbomd/bilbomd-types@1.22.3

## 2.0.1

### Patch Changes

- Updated dependencies [466f47c]
- Updated dependencies [cbbba21]
  - @bilbomd/bilbomd-types@1.22.2

## 2.0.0

### Major Changes

- 5a964aa: Remove exports nothing calls any more: `buildChainSegidMap`, `convertYamlToInp`, `validateInpConstraints`, `findFixedRigidOverlaps`, `assertNoFixedRigidOverlaps` and `findRigidBodyOverlaps`. The fixed/rigid overlap check still runs inside `validateYamlConstraints`, and the rigid/rigid check inside `assertNoRigidBodyOverlaps`. `buildChainMolTypes` now classifies residues with `classifyResidue` from `@bilbomd/bilbomd-types`, which also treats the CHARMM names ADE, CYT, GUA and THY as DNA.

### Patch Changes

- Updated dependencies [5a964aa]
  - @bilbomd/bilbomd-types@1.22.1

## 1.4.4

### Patch Changes

- Updated dependencies [9bd98a4]
- Updated dependencies [bf1937e]
  - @bilbomd/bilbomd-types@1.22.0

## 1.4.3

### Patch Changes

- Updated dependencies [33ce933]
  - @bilbomd/bilbomd-types@1.21.1

## 1.4.2

### Patch Changes

- Updated dependencies [1df62b3]
- Updated dependencies [7e1ef39]
- Updated dependencies [e4830a2]
  - @bilbomd/bilbomd-types@1.21.0
  - @bilbomd/mongodb-schema@2.16.0

## 1.4.1

### Patch Changes

- Updated dependencies [5e307f2]
  - @bilbomd/mongodb-schema@2.15.0
  - @bilbomd/bilbomd-types@1.20.0

## 1.4.0

### Minor Changes

- a2fd2cd: Constraint bodies that leave fewer than 2 flexible residues between them on a chain now get a warning (not an error) in the Classic, SANS and resubmit job forms and in the Inp Jiffy, so users know the linker has little room to move (#1101). The minimum is one shared constant, `MIN_FLEX_GAP` in `@bilbomd/bilbomd-types`, matching what `pae2const.py` enforces for Auto/AF/OF3 jobs. Uploads where a fixed body and a rigid body share residues are now rejected, and overlap checks now run on every route that takes a `const.inp` (Classic PDB, Classic CRD/PSF, SANS) in the upload schema and the job forms, before a job is created; before, only rigid↔rigid overlaps were checked, and only for Classic PDB. The `const.inp` checks read every accepted selection form (single residues, whole segments, several segids) and key by segid. `@bilbomd/bilbomd-types` adds `findConstInpOverlaps`, `constInpOverlapMessage` and `constInpCloseBodiesMessage`; `@bilbomd/md-utils` adds `findFixedRigidOverlaps` and `assertNoFixedRigidOverlaps` for YAML constraints.

### Patch Changes

- Updated dependencies [a2fd2cd]
- Updated dependencies [79aad04]
- Updated dependencies [df5afc9]
  - @bilbomd/bilbomd-types@1.19.0

## 1.3.7

### Patch Changes

- c0b6709: Show an interactive bead-and-spring schematic, with a linear chain view, of the generated const.inp in the const.inp Jiffy (Preview & Download step) and the PAE Jiffy, and behind a "Show schematic" button in the job page's MD Constraints. Every constraint view (chain track, schematic, 3D viewer's Color by Domain) now shares one palette, with a color per rigid body. In the schematic, fixed segments are pinned, each rigid body moves as one piece, and flexible linkers coil when slack and turn orange at full stretch. The const.inp parser moves from md-utils into bilbomd-types (`parseConstInp`, `segidToChainId`) so the UI and the worker share one parser; md-utils behaviour is unchanged.
- Updated dependencies [c0b6709]
  - @bilbomd/bilbomd-types@1.18.0

## 1.3.6

### Patch Changes

- 00a7dd1: Reject constraint files in which two `shape desc` lines share a name (for example `dock1` twice). CHARMM treats the repeat as a change to the earlier rigid body, not a new one, so a copy-paste typo silently dropped a rigid body. The job forms and the backend now explain the problem and ask for unique names.
- 0362714: Handle long const.inp commands the way CHARMM reads them. CHARMM cuts input lines over 200 characters short, and the MD steps run with `bomlev -2`, so an over-long `cons fix` or `shape desc` line was skipped and its constraint silently dropped. The constraint file checks and the INP-to-YAML conversion for OpenMM now join `-` continuation lines before reading them, so files wrapped by the Inp Jiffy are accepted and parsed whole. Lines over 200 characters, or commands over 5000 once joined, are rejected with a clear message. pae2const.py, the YAML-to-INP conversion, and the Inp Jiffy now wrap long commands at word boundaries. The backend's upload rewrap of long const.inp lines now uses the same wrapper, so it keeps `-` continuations intact instead of appending `end` after them. pae2const.py fails instead of writing a command over 5000 characters, and inline `!` comments no longer leak into selections in the INP-to-YAML conversion.
- 00a7dd1: Read `const.inp` files in order, as CHARMM does, so a `define` that reuses an earlier name no longer changes rigid bodies defined before it. OpenMM jobs whose constraint files did this were simulated with the wrong rigid bodies, or failed in the heat step with "Virtual site has nonzero mass". Constraints in which two rigid bodies share residues are now rejected at submission with a clear message, and the worker checks again before the OpenMM steps start.
- Updated dependencies [00a7dd1]
- Updated dependencies [0362714]
  - @bilbomd/bilbomd-types@1.17.2

## 1.3.5

### Patch Changes

- Updated dependencies [d83a9d9]
  - @bilbomd/bilbomd-types@1.17.1

## 1.3.4

### Patch Changes

- 789e456: Share the structure and constraint file checks between the job forms and the backend upload validation, so a file the form accepts is one the backend accepts too. The checks now live in `@bilbomd/bilbomd-types` (`structureFileChecks.ts`).

  Behaviour that now matches on both sides:

  - Constraint files accept only `shape desc` lines (the form used to accept any `shape` line), and the backend now enforces the form's limit of 20 shape commands.
  - The form no longer accepts lowercase residue names (the backend already rejected them), and no longer flags a blank residue name. A supported residue written in lowercase, such as `ala`, now gets its own message on both sides asking for uppercase names, instead of "unsupported residue".
  - Only `MODEL` records count as models in the form, not other lines starting with `MODEL`.
  - The form now checks an empty structure or constraint file (and one that cannot be read) instead of passing it.

- Updated dependencies [7a201ae]
- Updated dependencies [789e456]
  - @bilbomd/bilbomd-types@1.17.0

## 1.3.3

### Patch Changes

- Updated dependencies [4722901]
  - @bilbomd/bilbomd-types@1.16.0

## 1.3.2

### Patch Changes

- Updated dependencies [02e4873]
- Updated dependencies [9c8ab24]
  - @bilbomd/mongodb-schema@2.14.0
  - @bilbomd/bilbomd-types@1.15.0

## 1.3.1

### Patch Changes

- Updated dependencies [4dc5ad6]
  - @bilbomd/bilbomd-types@1.14.1

## 1.3.0

### Minor Changes

- f3ff0ec: Add the BilboMD BioEmu2 pipeline (bilbomd#1200, step 1: API only, no UI form yet). Submitting sequence entities and SAXS data to `POST /jobs/bilbomd-bioemu` runs AutoRg, then Rg-steered BioEmu2 sampling in the new `bioemu2-service` in place of MD, then FoXS and MultiFoXS. The members of the best ensembles are then polished with a restrained OpenMM minimization. The pipeline is behind `ENABLE_BILBOMD_BIOEMU` and open to Admins only, with a system-size limit (`BIOEMU_MAX_TOKENS`, default 1,000).

### Patch Changes

- Updated dependencies [f3ff0ec]
- Updated dependencies [f3ff0ec]
  - @bilbomd/mongodb-schema@2.13.0
  - @bilbomd/bilbomd-types@1.14.0

## 1.2.5

### Patch Changes

- Updated dependencies [c14e583]
  - @bilbomd/bilbomd-types@1.13.1

## 1.2.4

### Patch Changes

- Updated dependencies [0649219]
  - @bilbomd/mongodb-schema@2.12.1

## 1.2.3

### Patch Changes

- Updated dependencies [57d5366]
  - @bilbomd/bilbomd-types@1.13.0

## 1.2.2

### Patch Changes

- Updated dependencies [fa30a7b]
  - @bilbomd/bilbomd-types@1.12.0

## 1.2.1

### Patch Changes

- Updated dependencies [4b10be0]
  - @bilbomd/bilbomd-types@1.11.0

## 1.2.0

### Minor Changes

- 5831537: Show each chain's molecule type (PRO, DNA, RNA or CARB) in the MD Constraints display. New jobs record the types alongside their constraints; older jobs show no type chip. The public results page now receives the MD constraints too, so it shows the same display.

### Patch Changes

- Updated dependencies [5831537]
  - @bilbomd/mongodb-schema@2.12.0
  - @bilbomd/bilbomd-types@1.10.0

## 1.1.31

### Patch Changes

- Updated dependencies [4e58989]
  - @bilbomd/mongodb-schema@2.11.0

## 1.1.30

### Patch Changes

- Updated dependencies [7b71a98]
  - @bilbomd/bilbomd-types@1.9.0

## 1.1.29

### Patch Changes

- Updated dependencies [c6e8f02]
  - @bilbomd/mongodb-schema@2.10.0

## 1.1.28

### Patch Changes

- afb7a97: Update npm dependencies to their latest minor and patch releases, including mongoose 9.10, MUI 9.4, React 19.3, react-router 8.4, vite 8.3, axios 1.20 and bull-board 9.10. jsdom stays on 30.0.x because vitest 4 can't handle jsdom 30.1's `FormData` internals.
- Updated dependencies [afb7a97]
  - @bilbomd/mongodb-schema@2.9.1

## 1.1.27

### Patch Changes

- Updated dependencies [9ea1c49]
  - @bilbomd/bilbomd-types@1.8.1

## 1.1.26

### Patch Changes

- Updated dependencies [a785312]
- Updated dependencies [c335b0e]
- Updated dependencies [ce062e3]
- Updated dependencies [b04d274]
- Updated dependencies [910d809]
- Updated dependencies [1e77e9e]
  - @bilbomd/bilbomd-types@1.8.0
  - @bilbomd/mongodb-schema@2.9.0

## 1.1.25

### Patch Changes

- Updated dependencies [b337546]
  - @bilbomd/bilbomd-types@1.7.0

## 1.1.24

### Patch Changes

- Updated dependencies [9ae70fe]
  - @bilbomd/mongodb-schema@2.8.0

## 1.1.23

### Patch Changes

- Updated dependencies [ceda104]
  - @bilbomd/mongodb-schema@2.7.6

## 1.1.22

### Patch Changes

- 27739a6: Update dependencies to their latest compatible versions (bullmq 5.81.3, ioredis 5.11.1, mongoose 9.8.1, axios 1.19.0, @bull-board 8.4.0, @mui/x-data-grid 9.10.1, molstar 5.11.0, react 19.2.8, react-router 8.3.0, recharts 3.10.1, vite 8.1.5, eslint 10.8.0, typescript-eslint 8.65.0, prettier 3.9.6, turbo 2.10.7, and others).

  Major upgrades: connect-redis 10 (only breaking change is dropping Node 18/20 support; the store API is unchanged), jsdom 30 and @testing-library/jest-dom 7 (both test-only).

  ioredis is pinned to exact 5.11.1 to match the exact version required by bullmq 5.81.3. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

  Removed react-dropzone from @bilbomd/ui — it was declared but never imported anywhere in the source or the built bundle.

  Fixed the HeaderBox style assertion: jsdom 30 resolves `rem` to absolute px in `getComputedStyle` (jsdom 29 did not), so the expected padding is now `16px 8px` rather than `16px 0.5rem`.

- Updated dependencies [27739a6]
  - @bilbomd/mongodb-schema@2.7.5

## 1.1.21

### Patch Changes

- e04ad77: Update dependencies to their latest compatible versions (bullmq 5.79.3, mongoose 9.7.4, nodemailer 9.0.3, @bull-board 8.1.2, redis 6.1.0, MUI 9.2.0, @mui/x-data-grid 9.8.0, react-router 8.2.0, recharts 3.9.2, vite 8.1.4, vitest 4.1.10, eslint 10.6.0, typescript-eslint 8.63.0, prettier 3.9.5, turbo 2.10.4, and others).

  ioredis is pinned to 5.10.1 to match the exact version required by bullmq. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

- Updated dependencies [e04ad77]
  - @bilbomd/mongodb-schema@2.7.4

## 1.1.20

### Patch Changes

- Updated dependencies [cd7b271]
  - @bilbomd/mongodb-schema@2.7.3

## 1.1.19

### Patch Changes

- 6284830: Update dependencies to latest: bullmq, mongoose, nodemailer, uuid, @bull-board/\*, @mui/x-data-grid, react-router 8, and root tooling (@types/node 26, lint-staged). Pin ioredis to 5.10.1 to match the version bundled with bullmq and avoid duplicate-package type conflicts.
- Updated dependencies [6284830]
  - @bilbomd/mongodb-schema@2.7.2

## 1.1.18

### Patch Changes

- c2ba6c5: Update npm dependencies to latest versions (axios, bullmq, morgan, concurrently, @mui/x-data-grid, react, react-dom, react-router, vite, vitest, typescript-eslint, and related). ioredis intentionally held at 5.10.1 for BullMQ compatibility.

## 1.1.17

### Patch Changes

- 005482b: Update dependencies to latest within range: bullmq, mongoose, nodemailer, date-fns, react-router, type-fest, eslint, lint-staged, and turbo. ioredis intentionally kept pinned at 5.10.1 to match BullMQ's exact ioredis dependency.
- Updated dependencies [005482b]
  - @bilbomd/mongodb-schema@2.7.1

## 1.1.16

### Patch Changes

- 5c15d8a: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).
- Updated dependencies [e2d4125]
  - @bilbomd/mongodb-schema@2.7.0

## 1.1.15

### Patch Changes

- 29200d1: Upgrade Node.js runtime from v24 to v26. Updated all package engines fields and dependency versions accordingly. Fixed UI test setup to provide an explicit in-memory Web Storage mock, working around Node.js v26's experimental localStorage global (which returns undefined without --localstorage-file).

## 1.1.14

### Patch Changes

- Updated dependencies [6a693d2]
  - @bilbomd/bilbomd-types@1.6.1

## 1.1.13

### Patch Changes

- Updated dependencies [d82f306]
  - @bilbomd/mongodb-schema@2.6.1

## 1.1.12

### Patch Changes

- c2137eb: Add BilboMD OF3 pipeline using OpenFold3 for structure prediction.

  OpenFold3 replaces ColabFold as the structure predictor and supports Protein,
  DNA, and RNA chains simultaneously. The downstream OpenMM MD + FoXS + MultiFoXS
  pipeline is identical to BilboMD AF. Input is a JSON query file; the best sample
  is selected by `sample_ranking_score` from OpenFold3 confidence outputs.

- Updated dependencies [c2137eb]
  - @bilbomd/bilbomd-types@1.6.0
  - @bilbomd/mongodb-schema@2.6.0

## 1.1.11

### Patch Changes

- e4aa0b3: Add keyword allowlist to validateInpConstraints to block CHARMM directives like 'system', 'open', 'read', etc. that could execute OS commands or perform file I/O. Mirrors the existing backend isValidConstInpFile allowlist, closing the gap on the worker-side validator. Addresses F-4 pen test finding.
- Updated dependencies [24b6dc2]
  - @bilbomd/mongodb-schema@2.5.5

## 1.1.10

### Patch Changes

- Updated dependencies [964095e]
  - @bilbomd/bilbomd-types@1.5.4

## 1.1.9

### Patch Changes

- Updated dependencies [d0504b0]
  - @bilbomd/bilbomd-types@1.5.3

## 1.1.8

### Patch Changes

- 682fd84: Fix DNA/RNA residue handling in both CHARMM and OpenMM pipelines.

  OpenMM: `minimize.py` now calls `Modeller.addHydrogens(forcefield)` after PDBFixer so that DNA/RNA residues get all required hydrogen atoms (PDBFixer alone misses some, causing a "No template found" crash at system creation).

  CHARMM: `constraintUtils.ts` segment-ID mapping now correctly handles DNA/RNA chains. `parseInpConstraints` strips the mol-type prefix (PRO/DNA/RNA/CAR/CAL) to extract the real chain ID from pdb2crd segids (e.g. `DNAD` → `D`). `generateInpFromConstraints`/`convertYamlToInp` accept an optional `chainSegidMap` built by the new `buildChainSegidMap` utility, so YAML→INP conversion emits the correct segid for each chain instead of always defaulting to `PRO{chain}`.

## 1.1.7

### Patch Changes

- 57f8495: Bump non-major npm dependencies (bullmq, vite, vitest, react-router, openid-client, prettier, typescript, and others).
- Updated dependencies [57f8495]
  - @bilbomd/mongodb-schema@2.5.4

## 1.1.6

### Patch Changes

- Updated dependencies [e24f1c6]
  - @bilbomd/mongodb-schema@2.5.3

## 1.1.5

### Patch Changes

- Updated dependencies [82d0bf4]
  - @bilbomd/mongodb-schema@2.5.2

## 1.1.4

### Patch Changes

- d9a702d: Update all dependencies. Patch/minor bumps across the board: bullmq, dotenv, mongoose, eslint, molstar, react-router, msw, vite, sass-embedded, @types/node, turbo. Bump @types/nodemailer from ^7 to ^8 to match the already-upgraded nodemailer v8 runtime.
- Updated dependencies [d9a702d]
  - @bilbomd/mongodb-schema@2.5.1

## 1.1.3

### Patch Changes

- Updated dependencies [474cef7]
  - @bilbomd/mongodb-schema@2.5.0

## 1.1.2

### Patch Changes

- 0537640: Upgrade major npm dependencies: TypeScript 6.0, Vite 8, @vitejs/plugin-react 6, jsdom 29, @types/supertest 7.
  - Update `vite.config.ts` to use `rolldownOptions` (renamed from `rollupOptions` in Vite 8)
  - Fix `vi.mock` factory JSX hoisting incompatibility introduced by @vitejs/plugin-react 6
  - Update eslint-config peer dependency to accept TypeScript 5 or 6

## 1.1.1

### Patch Changes

- cebfddb: bump nodejs to v24.13.1
- 190fe68: Update dependencies and fix ESLint preserve-caught-error rule violations by adding error cause to re-thrown errors
- Updated dependencies [cebfddb]
- Updated dependencies [624082c]
  - @bilbomd/mongodb-schema@2.4.1

## 1.1.0

### Minor Changes

- 673e173: Bump Node.js from v22 to v24

### Patch Changes

- 72f4ea4: Update dependencies.
  Improve pipeline instructions.
  Update instructions to reference OpenMM in addition to CHARMM.
- Updated dependencies [72f4ea4]
- Updated dependencies [673e173]
  - @bilbomd/mongodb-schema@2.4.0

## 1.0.20

### Patch Changes

- 1d0c4f5: Update nodejs
  Update pnpm
  Update all deps
  Fix some typescript errors that surfaced.
- Updated dependencies [1d0c4f5]
  - @bilbomd/mongodb-schema@2.3.5

## 1.0.19

### Patch Changes

- 0daf2a4: improved cicd pipeline
- Updated dependencies [0daf2a4]
  - @bilbomd/mongodb-schema@2.3.4

## 1.0.18

### Patch Changes

- 34ef235: Update all dependencies with minor or patch level bumps
- 690bed9: Update mongoose from v8 to v9.
  Split `backend` tests into unit and integration
- Updated dependencies [690bed9]
  - @bilbomd/mongodb-schema@2.3.3

## 1.0.17

### Patch Changes

- Updated dependencies [16f7879]
  - @bilbomd/mongodb-schema@2.3.2

## 1.0.16

### Patch Changes

- Updated dependencies [da97649]
  - @bilbomd/mongodb-schema@2.3.1

## 1.0.15

### Patch Changes

- Updated dependencies [5145c75]
  - @bilbomd/mongodb-schema@2.3.0

## 1.0.14

### Patch Changes

- Updated dependencies [53937de]
  - @bilbomd/mongodb-schema@2.2.0

## 1.0.13

### Patch Changes

- 1c71d30: Update npm dependencies
- Updated dependencies [1c71d30]
  - @bilbomd/mongodb-schema@2.1.2

## 1.0.12

### Patch Changes

- b107fdb: Manually trigger patch to all packages
- Updated dependencies [b107fdb]
  - @bilbomd/mongodb-schema@2.1.1

## 1.0.11

### Patch Changes

- Updated dependencies [bdc6d1d]
- Updated dependencies [2ff4c96]
  - @bilbomd/mongodb-schema@2.1.0

## 1.0.10

### Patch Changes

- a4082e0: update for CVE-2025-64756
- Updated dependencies [a4082e0]
  - @bilbomd/mongodb-schema@2.0.2

## 1.0.9

### Patch Changes

- c417040: Update all pnpm dependencies
- Updated dependencies [c417040]
  - @bilbomd/mongodb-schema@2.0.1

## 1.0.8

### Patch Changes

- Updated dependencies [f514114]
  - @bilbomd/mongodb-schema@2.0.0

## 1.0.7

### Patch Changes

- 2335ee6: Update license as per IPO
- Updated dependencies [2335ee6]
  - @bilbomd/mongodb-schema@1.12.2

## 1.0.6

### Patch Changes

- fce115a: Update nodejs and dependencies

## 1.0.5

### Patch Changes

- 578d870: Add LBL license
- Updated dependencies [578d870]
  - @bilbomd/mongodb-schema@1.12.1

## 1.0.4

### Patch Changes

- 3e2f5b4: Update pnpm and dependencies

## 1.0.3

### Patch Changes

- Updated dependencies [e110840]
  - @bilbomd/mongodb-schema@1.12.0

## 1.0.2

### Patch Changes

- Updated dependencies [9d755b6]
  - @bilbomd/mongodb-schema@1.11.0

## 1.0.1

### Patch Changes

- 1cfa2b1: Store `md_constraints` in mongodb
- 02969d1: update deps and try to sort out typescript issues
- Updated dependencies [1cfa2b1]
  - @bilbomd/mongodb-schema@1.10.0
