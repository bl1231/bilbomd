# @bilbomd/mongodb-schema

## 2.17.1

### Patch Changes

- be5f3e4: Allow OpenMM jobs to declare locally resolved ligands. The worker uses the job's SDF files to restore ligand bonds and hydrogens, skips external lookups, and reports preparation failures on local and NERSC runs.

## 2.17.0

### Minor Changes

- 71d44ac: Add "Report a bug" and "Suggest an idea" buttons to the header, next to the account menu. Bug reports include browser details and this visit's failed requests and page errors, and the dialog shows exactly what will be sent first. Reports are saved in a new `userreports` collection and emailed to staff (`BILBOMD_STAFF_EMAILS`, or every active Admin when that is unset), with replies going to the user. Admins can page through, annotate, close, and reopen them in a new "User feedback" section of the Admin panel.

## 2.16.1

### Patch Changes

- 2c80dec: Accept mmCIF uploads that lack the optional `_atom_site.occupancy` / `_atom_site.B_iso_or_equiv` columns (filled with 1.0 / 0.0) instead of failing with a Biopython KeyError. CIF conversion now runs as a visible "Convert mmCIF to PDB" (`cif2pdb`) job step, on both the beamline and NERSC paths, and reports failures as one readable line instead of a Python traceback.

## 2.16.0

### Minor Changes

- e4830a2: Add a structured constraints model, the first step in replacing uploaded CHARMM `const.inp` files. New in `@bilbomd/bilbomd-types`:

  - `validateConstraintsInput` validates constraints sent as JSON against the uploaded structure. Structures are read by `readPdbSegments`, with segids named the way pdb2crd names them, or by `readPsfSegments`.
  - `writeConstInp` and `toOpenMMConstraints` turn the validated constraints into the CHARMM constraint file and the OpenMM constraints.
  - `importConstraintsFromConstInp` reads an old `const.inp` into the new format (for use in the browser).

  Constraint segments in `md_constraints` gain optional `segid` and `whole_segment` fields. Nothing uses these yet, so behaviour is unchanged.

## 2.15.0

### Minor Changes

- 5e307f2: Improve the BilboMD Multi job page. Multi jobs now have FoXS Analysis and Feedback & Validation tabs. The combined runs are listed with links, job type, status and the number of conformations each contributed, and the run whose SAXS data was used is marked. The page also shows the total number of conformations pooled for MultiFoXS. The fit assessment compares the SAXS molecular-weight estimate with the model mass when the combined runs model the same system. When their masses differ (for example a monomer and a dimer), it lists each run's mass instead.

## 2.14.0

### Minor Changes

- 02e4873: Fix and restructure the SAXS fit assessment behind the Feedback & Validation tab.

  - Model molecular weight no longer drops segments that share a chain letter and residue numbers (protein–DNA complexes were under-counted).
  - The SAXS molecular weight now uses the published Rambo–Tainer volume-of-correlation method, and the comparison is advisory: a mismatch no longer replaces the fit assessment.
  - The assessment no longer fails when a model PDB is empty or missing, when the data end below q = 0.2 Å⁻¹, or with ten or more ensemble sizes.
  - `feedback.json` and `Job.feedback` gain `version`, `findings`, `regions`, `models` and `mw`; the existing fields remain, and the molecular-weight fields can now be null.

## 2.13.0

### Minor Changes

- f3ff0ec: Add the BilboMD BioEmu2 pipeline (bilbomd#1200, step 1: API only, no UI form yet). Submitting sequence entities and SAXS data to `POST /jobs/bilbomd-bioemu` runs AutoRg, then Rg-steered BioEmu2 sampling in the new `bioemu2-service` in place of MD, then FoXS and MultiFoXS. The members of the best ensembles are then polished with a restrained OpenMM minimization. The pipeline is behind `ENABLE_BILBOMD_BIOEMU` and open to Admins only, with a system-size limit (`BIOEMU_MAX_TOKENS`, default 1,000).

## 2.12.1

### Patch Changes

- 0649219: Fix worker 2.22.0 failing every job with "Operation `jobs.findOne()` buffering timed out". Its new Kubernetes client brought in `socks`, an optional peer of `mongodb`, so the worker and `@bilbomd/mongodb-schema` got two copies of mongoose and the models were registered on the one the worker never connected. `@bilbomd/mongodb-schema` now takes mongoose as a peer dependency, so its models always use the app's mongoose.

## 2.12.0

### Minor Changes

- 5831537: Show each chain's molecule type (PRO, DNA, RNA or CARB) in the MD Constraints display. New jobs record the types alongside their constraints; older jobs show no type chip. The public results page now receives the MD constraints too, so it shows the same display.

## 2.11.0

### Minor Changes

- 4e58989: Bring all account settings into one place. Settings now has Profile, Notifications, Email, API Tokens and Delete account sections. Notifications was hidden from the menu before, and the change-email and delete-account forms only lived on `/dashboard/account`, which now redirects to `/settings` (the header menu's "Account" item is now "Settings"). ORCID users see a note instead of the change-email form, because ORCID sign-in finds accounts by the email on the ORCID record.

  Deleting an account now deactivates it instead of removing it, so usage stats keep a record of every account. The user record gets a new `deletedAt` field; the username and email are replaced with `deleted-<id>` placeholders; names, sign-in links, refresh tokens and API tokens are cleared; and the copies of the username and email stored on jobs and usage events are replaced too. Deleted accounts are left out of the admin user list. Users can delete their account once no jobs are queued or running. Before, any job history at all blocked deletion. ORCID sign-in and API-token checks now refuse deactivated accounts too, as email sign-in already did.

## 2.10.0

### Minor Changes

- c6e8f02: Let users turn off job emails. Settings → Preferences now has a switch, saved as `User.emailNotifications` (on by default, including for existing users), with new `GET`/`PATCH /users/me/preferences` endpoints. The worker and SCOPER skip job complete/failed emails for users who turned them off. Email footers no longer link to the nonexistent `bilbomd.als.lbl.gov` host or to the account-deletion page: job emails link to `{{url}}/settings/preferences`, account emails (sign-in codes, magic links, sign-up) drop the "Unsubscribe" link since they are always sent, and "contact support" links go to bilbomd@lbl.gov.

## 2.9.1

### Patch Changes

- afb7a97: Update npm dependencies to their latest minor and patch releases, including mongoose 9.10, MUI 9.4, React 19.3, react-router 8.4, vite 8.3, axios 1.20 and bull-board 9.10. jsdom stays on 30.0.x because vitest 4 can't handle jsdom 30.1's `FormData` internals.

## 2.9.0

### Minor Changes

- 1e77e9e: Record per-step timing. `IStepStatus` gains optional `started_at`, `completed_at` and `duration_ms`, stamped server-side (`$$NOW`) by the new `buildStepStatusUpdate()` pipeline builder whenever a step moves to Running / Success / Error. Parallel runs that share a step (e.g. per-Rg MD) keep the first start and the last finish. The worker and scoper `updateStepStatus`/`handleStepError` and the worker's FoXS progress updates now use it, so no call sites change. Existing jobs are unaffected; NERSC jobs, whose steps are rebuilt from the remote status file, are not timed yet.

## 2.8.0

### Minor Changes

- 9ae70fe: Job-complete emails now link directly to a results page that works without logging in (#978). Every new job gets an unguessable `results_token`, the unauthenticated `/results/:publicId` endpoints accept it alongside anonymous `public_id`s, and the worker/scoper emails link to `/results/<token>` (falling back to the dashboard link for jobs created before the token existed).

## 2.7.6

### Patch Changes

- ceda104: Update all non-major pnpm dependencies. Notable runtime bumps: mongoose 9.8.1 → 9.9.2, nodemailer 9.0.3 → 9.0.5, redis 6.1.0 → 6.2.1, express-rate-limit 8.6.1 → 8.6.2, openid-client 6.8.4 → 6.8.5, @bull-board 8.4.0 → 8.6.1, and MUI 9.2.0 → 9.3.1. Tooling bumps include vite 8.1.5 → 8.2.1, turbo 2.10.7 → 2.10.10 and typescript-eslint 8.65.0 → 8.67.0. No source changes were required.

## 2.7.5

### Patch Changes

- 27739a6: Update dependencies to their latest compatible versions (bullmq 5.81.3, ioredis 5.11.1, mongoose 9.8.1, axios 1.19.0, @bull-board 8.4.0, @mui/x-data-grid 9.10.1, molstar 5.11.0, react 19.2.8, react-router 8.3.0, recharts 3.10.1, vite 8.1.5, eslint 10.8.0, typescript-eslint 8.65.0, prettier 3.9.6, turbo 2.10.7, and others).

  Major upgrades: connect-redis 10 (only breaking change is dropping Node 18/20 support; the store API is unchanged), jsdom 30 and @testing-library/jest-dom 7 (both test-only).

  ioredis is pinned to exact 5.11.1 to match the exact version required by bullmq 5.81.3. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

  Removed react-dropzone from @bilbomd/ui — it was declared but never imported anywhere in the source or the built bundle.

  Fixed the HeaderBox style assertion: jsdom 30 resolves `rem` to absolute px in `getComputedStyle` (jsdom 29 did not), so the expected padding is now `16px 8px` rather than `16px 0.5rem`.

## 2.7.4

### Patch Changes

- e04ad77: Update dependencies to their latest compatible versions (bullmq 5.79.3, mongoose 9.7.4, nodemailer 9.0.3, @bull-board 8.1.2, redis 6.1.0, MUI 9.2.0, @mui/x-data-grid 9.8.0, react-router 8.2.0, recharts 3.9.2, vite 8.1.4, vitest 4.1.10, eslint 10.6.0, typescript-eslint 8.63.0, prettier 3.9.5, turbo 2.10.4, and others).

  ioredis is pinned to 5.10.1 to match the exact version required by bullmq. TypeScript is intentionally held at v6 because typescript-eslint does not yet support TypeScript 7 (peer range `<6.1.0`).

## 2.7.3

### Patch Changes

- cd7b271: Update Node.js to 26.4.0 and bump dependencies to latest (axios, mongoose, @mui/material, @mui/system, recharts, vite, @vitejs/plugin-react, globals, typescript-eslint). ioredis remains pinned to 5.10.1 to match bullmq's exact requirement.

## 2.7.2

### Patch Changes

- 6284830: Update dependencies to latest: bullmq, mongoose, nodemailer, uuid, @bull-board/\*, @mui/x-data-grid, react-router 8, and root tooling (@types/node 26, lint-staged). Pin ioredis to 5.10.1 to match the version bundled with bullmq and avoid duplicate-package type conflicts.

## 2.7.1

### Patch Changes

- 005482b: Update dependencies to latest within range: bullmq, mongoose, nodemailer, date-fns, react-router, type-fest, eslint, lint-staged, and turbo. ioredis intentionally kept pinned at 5.10.1 to match BullMQ's exact ioredis dependency.

## 2.7.0

### Minor Changes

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

## 2.6.1

### Patch Changes

- d82f306: Add openmm_forcefield field to job documents to record the OpenMM force field
  files selected at runtime (e.g. AMBER19, CHARMM36, GLYCAM).

## 2.6.0

### Minor Changes

- c2137eb: Add BilboMD OF3 pipeline using OpenFold3 for structure prediction.

  OpenFold3 replaces ColabFold as the structure predictor and supports Protein,
  DNA, and RNA chains simultaneously. The downstream OpenMM MD + FoXS + MultiFoXS
  pipeline is identical to BilboMD AF. Input is a JSON query file; the best sample
  is selected by `sample_ranking_score` from OpenFold3 confidence outputs.

## 2.5.5

### Patch Changes

- 24b6dc2: Add per-account OTP attempt counter to prevent brute-force of magic link tokens. After 5 failed attempts (expired OTP submissions), the OTP is nulled and the user must request a new magic link. Addresses F-1 pen test finding (per-account rate limiting).

## 2.5.4

### Patch Changes

- 57f8495: Bump non-major npm dependencies (bullmq, vite, vitest, react-router, openid-client, prettier, typescript, and others).

## 2.5.3

### Patch Changes

- e24f1c6: Remove stale GitHub Actions workflows left over from when mongodb-schema was a standalone repo. These files (`publish.yml`, `publish-dev.yml`, `dependabot.yml`) were nested inside `src/.github/` and were never executed by GitHub Actions in the monorepo. The monorepo CI already handles building and versioning this package.

## 2.5.2

### Patch Changes

- 82d0bf4: Remove md_engine from base job schema for scoper jobs. Scoper uses KGSRNA for
  conformational sampling, not CHARMM or OpenMM. Moving md_engine to only the
  discriminator schemas that use an MD engine (pdb, crd, auto, alphafold, sans).
  Also adds md_engine explicitly to the SANS discriminator schema where it was
  previously relying on the base schema default. The md_engine field is now
  optional in BaseJobDTO and AnonJobResponse.

## 2.5.1

### Patch Changes

- d9a702d: Update all dependencies. Patch/minor bumps across the board: bullmq, dotenv, mongoose, eslint, molstar, react-router, msw, vite, sass-embedded, @types/node, turbo. Bump @types/nodemailer from ^7 to ^8 to match the already-upgraded nodemailer v8 runtime.

## 2.5.0

### Minor Changes

- 474cef7: Add results_ready flag to track results packaging outcome independently of job status.

  Jobs that complete all MD science steps but fail during final tar.gz creation now remain
  Completed rather than Failed. A new results_ready boolean field (false by default) is set
  to true only after a successful archive is created, making the packaging outcome observable.

  The UI disables the Download Results button and shows a warning when results_ready is false,
  and surfaces download errors to the user via an Alert instead of silently logging to console.

## 2.4.1

### Patch Changes

- cebfddb: bump nodejs to v24.13.1
- 624082c: Fix TypeScript build errors related to schema type inference and ObjectId type handling. Added explicit type annotations to assetsSchema and resultsSchema to resolve BSON dependency issues. Updated worker and backend to properly handle user field as either ObjectId or populated IUser object.

## 2.4.0

### Minor Changes

- 673e173: Bump Node.js from v22 to v24

### Patch Changes

- 72f4ea4: Update dependencies.
  Improve pipeline instructions.
  Update instructions to reference OpenMM in addition to CHARMM.

## 2.3.5

### Patch Changes

- 1d0c4f5: Update nodejs
  Update pnpm
  Update all deps
  Fix some typescript errors that surfaced.

## 2.3.4

### Patch Changes

- 0daf2a4: improved cicd pipeline

## 2.3.3

### Patch Changes

- 690bed9: Update mongoose from v8 to v9.
  Split `backend` tests into unit and integration

## 2.3.2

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

## 2.3.1

### Patch Changes

- da97649: Refresh dependencies across the workspace to pick up recent bug fixes and minor improvements. No schema/API changes and no expected breaking changes.
  - Backend/Worker/Scoper: `bullmq@5.66`, `mongoose@8.20.3`, `winston@3.19`, `cron@4.4`
  - UI: `react@19.2.3`, `react-dom@19.2.3`, `@mui/x-data-grid@8.22`, `recharts@3.6`, `molstar@5.4.2`
  - Tooling: `vite@7.3`, `@vitejs/plugin-react@5.1.2`, `vite-tsconfig-paths@6.0.1`, `jsdom@27.3`, `sass-embedded@1.96`, `eslint@9.39.2`, `@typescript-eslint@8.50`, `@types/node@25`
  - Lint/tests: small cleanups to silence unused vars/imports in a few UI tests; no behavioral changes.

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

## 2.2.0

### Minor Changes

- 53937de: Add optional charmm params to mongo job schema
  Add helper function in backend to calculate Rg range for md runs
  Replace the per-job Rg range calculation with the pre-calculated Rg range from Mongo Job document
  Enhance the `BilboMDJobDTO` to support richer information for MongoDB Detail component

## 2.1.2

### Patch Changes

- 1c71d30: Update npm dependencies

## 2.1.1

### Patch Changes

- b107fdb: Manually trigger patch to all packages

## 2.1.0

### Minor Changes

- bdc6d1d: Implement structured Data Transfer Object (DTO) to decouple mongodb entries from frontend logic.
  Added a new package for shared types `bilbomd-types`.
  Added `results` to MongoDB Job schema.
  Extensive refactoring of `ui` React components.

### Patch Changes

- 2ff4c96: Refactor `Scoper` results and steps to align with new DTO mindset

## 2.0.2

### Patch Changes

- a4082e0: update for CVE-2025-64756

## 2.0.1

### Patch Changes

- c417040: Update all pnpm dependencies

## 2.0.0

### Major Changes

- f514114: Allow public unauthenticated BilboMD job submission
  Add new public endpoints to `bilbomd-backend`
  Add Help component
  Add Cookie consent
  Add PublicJobPage to display job results for unauthenticated users
  Add Privacy Policy Component
  Add new shared `bilbomd-types` package for Typescript types/interfaces

## 1.12.2

### Patch Changes

- 2335ee6: Update license as per IPO

## 1.12.1

### Patch Changes

- 578d870: Add LBL license

## 1.12.0

### Minor Changes

- e110840: Add ability to make mp4 movies from Molecular Dynamics trajectory file (`*.dcd` files)
  Creates one mp4 moview per DCD file. Only implemented for OpenMM.
  Add movie gallery and viewer to Jobs result page in UI.
  Add PyMOL to the `bilbomd-worker-base` image

## 1.11.0

### Minor Changes

- 9d755b6: Add OpenMM params to MongoDB Job Schema
  Remove all `OMM_*` env variables from `.env.example`
  Remove all `OMM_*` env variables from `infra/helm/templates/bilbomd-configmaps.yaml`

## 1.10.0

### Minor Changes

- 1cfa2b1: Store `md_constraints` in mongodb

## 1.9.4

### Patch Changes

- 3a61d44: Update pnpm dependencies

## 1.9.3

### Patch Changes

- 34c6f21: Update all deps

## 1.9.2

### Patch Changes

- 3158ff6: testing GitHub Action CI pipeline and teh ability to tag images with semver value.
