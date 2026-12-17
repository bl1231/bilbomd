# Working on BilboMD

BilboMD models molecular structures using small-angle scattering data. The classic workflow uses CHARMM or OpenMM for molecular dynamics, FoXS for scattering curves and MultiFoXS for ensemble fitting. See the [shared job types](packages/bilbomd-types/src/jobs/jobs.ts) for the current set of workflows.

This pnpm workspace uses Turborepo to build and test the apps and shared packages. Run commands from the repository root unless otherwise specified. See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and examples.

## Branches and pull requests

1. Check `git status -sb` before working. Preserve existing edits. For a new task, fetch `origin/main` and branch from it unless the user specifies a different base. For follow-up work on a PR, use its existing branch.
2. Use a short kebab-case branch name with a `feature/`, `fix/`, `refactor/`, `docs/`, `test/`, `chore/`, `perf/` or `ci/` prefix. An app scope or issue number is optional. Examples include `feature/ui/job-filters` and `fix/job-timeout`.
3. Keep changes focused. Check the [release policy](#versioning-and-changesets) and run the [relevant checks](#verification). Resolve failures before committing or pushing. Report any checks that remain blocked.
4. When asked to publish, stage only the intended files, review `git diff --cached` and run `git diff --cached --check`. Use a descriptive conventional commit such as `fix(worker): handle missing results`. Push the branch and open a PR against `main` with a summary, test results and release impact.
5. Leave PRs open for the maintainer to merge manually, including **Version Packages** PRs.

## Toolchain

- Use `nvm install` or `nvm use` at the root to select the Node.js version in [`.nvmrc`](.nvmrc). Keep it aligned with `engines.node` in the root [package.json](package.json). Use the exact pnpm release in `packageManager`. Check `node --version` and `pnpm --version`.
- Run `pnpm install --frozen-lockfile` for a normal checkout. When changing dependencies, use pnpm to regenerate [the lockfile](pnpm-lock.yaml), review the diff, then check a frozen install and `pnpm peers check`. Review [workspace overrides](pnpm-workspace.yaml) before removing pins.
- TypeScript 7 builds the project. The root `typescript7` alias supplies `tsc`. The `typescript` alias points to `@typescript/typescript6` for the API used by `typescript-eslint`. Keep the aliases aligned. Installing regular TypeScript 6 in an app can shadow the build compiler. Verify with `pnpm exec tsc --version` and `pnpm exec tsc6 --version`.
- Use ESM, explicit types and generics. Avoid `any`. Prefer functional code and arrow functions. Follow [the Prettier config](.prettierrc). The pre-commit hook formats staged files. Keep Prettier upgrades and their formatting changes in a dedicated PR.

## Verification

- Run `pnpm format:check` and `git diff --check`. For documentation-only work, also verify links and examples.
- For code changes, run lint, build and tests for affected packages. Turbo builds their prerequisites. For example, use `pnpm exec turbo run lint build test --filter=@bilbomd/worker`. Repeat `--filter` for additional packages. For workspace-wide changes, run `pnpm lint`, `pnpm build` and `pnpm test`.
- Check [CI](.github/workflows/ci.yml) for additional suites, including worker Python tests. Report failures or skips separately from passing tests.
- Add Vitest coverage for new behavior and regression tests for fixes. Put tests in a module's `__tests__` directory, as in [getJobs.test.ts](apps/backend/src/controllers/jobs/__tests__/getJobs.test.ts). Import `vi` from `vitest`. Avoid `--reporter=verbose`.
- Keep tests focused. Mock dependencies at module boundaries with `vi.mock`, clear mocks between tests and restore real timers after fake timers. In React Testing Library, assert visible behavior using roles and labels. Use `findBy*` or `waitFor` for asynchronous updates. Reserve `data-testid` for cases without a suitable semantic query.

## Versioning and Changesets

Choose the bump for each affected BilboMD package based on its own public behavior. An upstream dependency's major version alone does not determine our bump.

| Bump         | When to use it                                                                                                                |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Patch        | Bug fixes, small compatible improvements, internal refactors and compatible runtime dependency or image updates               |
| Minor        | Backward-compatible features or substantial improvements                                                                      |
| Major        | Breaking changes that require users or consumers to adapt                                                                     |
| No Changeset | Documentation, tests, formatting, CI or development tooling alone, with no change to shipped behavior or runtime dependencies |

Use `pnpm changeset` interactively. Without a TTY, write a new `.changeset/<descriptive-kebab-case-name>.md` with YAML front matter and a brief impact summary. Use exact package names from their manifests. One file can cover multiple packages with different bumps.

A worker-only fix could use the following entry.

```markdown
---
'@bilbomd/worker': patch
---

Retry interrupted result downloads.
```

For a new UI feature backed by a compatible backend fix, list both packages.

```markdown
---
'@bilbomd/ui': minor
'@bilbomd/backend': patch
---

Add job status filters to the UI and fix missing status values in the job list.
```

Stage the new file before running `pnpm exec changeset status --since=origin/main`. The [Changesets configuration](.changeset/config.json) sets `updateInternalDependencies` to `patch`. Check the release plan for any dependent packages that also need a bump. Keep unrelated pending Changesets intact.

After a merge to `main`, the [release workflow](.github/workflows/changesets-release-pr.yml) opens or updates **Version Packages** when Changesets are pending. It runs `pnpm run changeset:version` to update versions, changelogs and image tags in Compose and Helm. Leave those generated edits to the release PR. When version bumps land on `main`, CI tags the corresponding images with their package versions.

## Architecture and operational details

- `apps/ui` uses React, Material UI and Redux Toolkit. [The jobs API slice](apps/ui/src/slices/jobsApiSlice.ts) uses RTK Query and an entity adapter. [The jobs view](apps/ui/src/features/jobs/Jobs.tsx) combines live updates with fallback polling. Use `@bilbomd/mongodb-schema/frontend` in the UI. The full package includes server-only code.
- `apps/backend` serves the Express API and uses MongoDB and Redis. Use the [DTO mappers](apps/backend/src/controllers/jobs/utils/jobDTOMapper.ts) for frontend responses. The [UI API layer](apps/ui/src/app/api/apiSlice.ts) handles access token refresh.
- Preserve the role checks in [getJobs.ts](apps/backend/src/controllers/jobs/getJobs.ts). Admins and managers can list all jobs. For other users, match both stored user IDs and embedded `user._id` values across `Job` and `MultiJob`.
- `apps/worker` processes BullMQ jobs, records progress in MongoDB and prepares downloadable results. Local and NERSC execution differ. See the [NERSC pipeline](apps/worker/src/services/pipelines/bilbomd-nersc.ts), [job monitor](apps/worker/src/workers/bilboMdNerscJobMonitor.ts) and [token management](apps/worker/src/services/functions/nersc-api-token-functions.ts).
- For local Docker development, copy `infra/.env.example` to `infra/.env.local` if missing. From `infra/`, run `./deploy-to-beamline.sh pull local` and `./deploy-to-beamline.sh up local`. Keep secrets and local environment files out of Git.
- See [infra/README.md](infra/README.md) for deployment targets. The beamline uses epyc for GPU work and Hyperion for `apps/scoper`. NERSC uses Spin and Perlmutter via `infra/nersc.sh`. For Berkelium use `infra/berkelium.sh`. A bare `helm upgrade` could target the active NERSC context.
