# bilbomd-worker

## OpenMM ligand inputs

For new jobs, the local worker and the NERSC generator copy `openmm_parameters.ligands` into `openmm_config.yaml` under `input`. Each entry describes all occurrences of one residue name. For example, a job directory could contain `model.pdb`, `GDP.sdf` and `custom.sdf`.

```yaml
input:
  dir: .
  pdb_file: model.pdb
  forcefield: [amber19-all.xml, implicit/gbn2.xml]
  ligands:
    - resname: GDP
      sdf_file: GDP.sdf
      source: rcsb
    - resname: LIG
      sdf_file: custom.sdf
      source: user
```

`source` records where the SDF came from. Both `user` and `rcsb` require an existing file in the job directory. The worker disables RCSB lookups, including PDBFixer lookups, whenever the list is present. An empty list requests offline preparation without organic ligands. Omit the key to retain legacy resolution for queued jobs.

Submission should uppercase `resname` and reject nonempty ligand lists when the selected force field is CHARMM36. GAFF2 uses different 1–4 scaling, and substituting a built-in template by name can change the SDF's protonation or charge. The worker rejects that combination even when CHARMM36 has a template for the residue.

The worker compares the bound pose with the SDF by element and connectivity. For multiple possible mappings it groups chemically equivalent atoms, uses SDF bond orders and observed bond lengths to distinguish assignments, and checks hydrogen attachments on restart. Unresolved ambiguity stops the job.

Explicit links to another residue or symmetry copy are unsupported. A heavy-atom contact closer than the sum of the covalent radii plus 0.15 Å triggers a separate warning about a possible missed link or clash and stops preparation. PDBFixer treats ligand heavy atoms as fixed obstacles during repair. A remaining binding-site clash below 1.5 Å stops the job before minimization.

### Ligand retention during heating and MD

For each declared ligand copy, heating identifies contacts in the **minimized** structure. A protein or nucleic acid residue counts once if any of its heavy atoms is within 4.5 Å of a ligand heavy atom. A contacting residue outside all configured bodies counts as flexible.

- A rigid or fixed body qualifies when the ligand contacts at least three distinct residues in that body and at least as many as in the flexible region. The body with the most contacts wins. The closest atom pair breaks ties, followed by body kind and name for exact ties. A rigid ligand moves with its body. A fixed ligand receives the same positional restraints as the body.
- If no body qualifies, the worker restrains the closest heavy-atom pair for each contacting residue. Each distance can vary by ±0.5 Å from its minimized value before a harmonic penalty applies (2,000 kJ/mol/nm²).
- If there are no contacts, heating stops with the ligand identity and cutoff in the error message.

For example, three contacts with a rigid body and three flexible contacts qualify the ligand for that body. Three rigid and twelve flexible contacts call for distance restraints.

Heating writes `ligand_contacts.json` beside the heated restart. All MD trajectories reuse those assignments and the minimized reference geometry. Keep the minimized PDB, heated PDB, restart XML and contact file together when resuming MD. Jobs with an omitted or empty ligand list require no contact file.

## Docker images

We build a custom `bilbomd-worker-base` image to include all the scientific software, libraries, and dependencies (like CUDA, OpenMM, IMP, and Conda environments) needed for molecular modeling and analysis. This base image is shared and reused, so we don’t have to reinstall these heavy dependencies every time we build the main worker image.

The main `bilbomd-worker` image then builds on top of this base, adding only the application code and Node.js runtime. This approach makes builds faster, keeps images smaller, and ensures consistency across deployments.

### `bilbomd-worker-base` and `bilbomd-worker` (epyc, hyperion, Berkelium)

Both are built by CI and pushed to `ghcr.io/bl1231`:

- `bilbomd-worker-base` (`bilbomd-worker-base.dockerfile`): the `worker-base-image` workflow builds it on a merge to `main` that changes `base-image-version`, tags it with that version and runs `scripts/smoke_test.sh` against it.
- `bilbomd-worker` (`bilbomd-worker.dockerfile`): built by CI on every push to `main`, and tagged with its version when a Version Packages merge bumps it. Point `BASE_IMAGE` at a new base version only after that base image is in the registry, in a separate PR.

Neither contains CHARMM. Published images only carry software we can share, so CHARMM is compiled on the host that runs it from a source tarball in `charmm/` (gitignored, see [`charmm/README.md`](charmm/README.md)):

- `bilbomd-worker-charmm` (`bilbomd-worker-charmm.dockerfile`): the released `bilbomd-worker` plus CHARMM. The epyc compose files build it on `deploy-to-beamline.sh up` (`pull_policy: build`) and it is never pushed. Run `deploy-to-beamline.sh build <env>` first to compile CHARMM without touching the running stack; `up` then reuses the cached build. The compile is capped at 8 parallel jobs (`CHARMM_MAKE_JOBS`) so it leaves CPU to running MD jobs. The Version Packages release keeps its `WORKER_IMAGE` build arg in step with the worker version.
- Berkelium's per-job pods run the published image, so they fail CHARMM jobs at the start with a message to resubmit with OpenMM. NERSC Spin also runs the published image but never runs CHARMM itself: its NERSC backend sends every CHARMM step to Slurm jobs on Perlmutter, which use `bilbomd-perlmutter-worker` (below).

Versions inside the base image are pinned in the Dockerfile's `ARG`s (`OPENMM_VERSION`, `OPENMM_CUDA_VERSION`, …). Keep `OPENMM_CUDA_VERSION` at or below the CUDA version the GPU hosts' drivers support: OpenMM compiles its kernels at run time, and a newer NVRTC makes it fall back to the CPU (#1222).

### NERSC images (Perlmutter)

Slurm jobs on Perlmutter use images that live only in NERSC's podman-hpc store. They are built by hand on a Perlmutter login node (building them in CI is issue #1138). The tags are hard-coded in `scripts/nersc/gen-openmm-slurm-file.py` and `scripts/nersc/gen-charmm-slurm-file.py`.

| image                               | Dockerfile                             | used for                                                    |
| ----------------------------------- | -------------------------------------- | ----------------------------------------------------------- |
| `bilbomd/bilbomd-openmm-worker`     | `bilbomd-openmm.dockerfile`            | OpenMM steps (OpenMM built from source against CUDA 12.9)   |
| `bilbomd/bilbomd-perlmutter-worker` | `bilbomd-perlmutter-worker.dockerfile` | CHARMM, FoXS and helper steps (needs `charmm/<ver>.tar.gz`) |

(`scripts/nersc/build-perlmutter-worker.sh` is out of date — it clones the old `bilbomd-worker` repo — don't use it.)

1. Push the branch with the Dockerfile change, then on Perlmutter update the clone in `~/projects/bilbomd` (read-only deploy key) and check it out:

   ```bash
   ssh perlmutter
   hostname        # note the login node, e.g. login12
   cd ~/projects/bilbomd && git fetch origin && git checkout <branch>
   ```

   The build cache and any image that isn't migrated yet exist only on that login node. Do every later step on the same node (`ssh login12` from another login node).

   For `bilbomd-perlmutter-worker`, also put the CHARMM source tarball named by `CHARMM_VER` in the Dockerfile into `apps/worker/charmm/` (gitignored; see its README). It never leaves the login node's build cache: only the compiled binary, library and toppar reach the image.

   ```bash
   # from a machine that can reach both hosts
   scp -3 epyc:projects/bilbomd/apps/worker/charmm/c51b1.tar.gz \
     perlmutter:projects/bilbomd/apps/worker/charmm/
   ```

2. Build from the repo root. Use an explicit version tag, **never `latest`**:

   ```bash
   podman-hpc build --network slirp4netns \
     -t bilbomd/bilbomd-openmm-worker:<version> \
     -f apps/worker/bilbomd-openmm.dockerfile .
   ```

   ```bash
   podman-hpc build --network slirp4netns --build-arg USER_ID=$UID \
     --build-arg CHARMM_MAKE_JOBS=8 \
     -t bilbomd/bilbomd-perlmutter-worker:<version> \
     -f apps/worker/bilbomd-perlmutter-worker.dockerfile .
   ```

   `--network slirp4netns` is needed for network access during the build on login nodes. A source build of OpenMM takes a while, so run it under `nohup … > build.log 2>&1 &`. `CHARMM_MAKE_JOBS` keeps the CHARMM compile from taking every core of a shared login node; the build fails if CHARMM can't start in the final image.

3. Test on the login node's GPU. Check that the CUDA platform passes, not just CPU:

   ```bash
   podman-hpc run --rm --gpu bilbomd/bilbomd-openmm-worker:<version> python -m openmm.testInstallation
   ```

   For `bilbomd-perlmutter-worker`, run its smoke test (CHARMM, FoXS, MultiFoXS and the Python packages):

   ```bash
   podman-hpc run --rm bilbomd/bilbomd-perlmutter-worker:<version> smoke_test.sh
   ```

4. Migrate the image to the shared store so Slurm jobs on compute nodes can use it:

   ```bash
   podman-hpc migrate bilbomd/bilbomd-openmm-worker:<version>
   ```

   Don't migrate a `latest` tag. A second image with the same name in the read-only store (`$SCRATCH/storage/overlay-images/images.json`) breaks every podman-hpc command on every node, Slurm jobs included.

5. Bump the tag in the Slurm generator script(s) in the same PR, plus a changeset for `@bilbomd/worker`. NERSC picks the new tag up when that worker release is deployed to Spin (`infra/nersc.sh`), which syncs the generators to CFS (`scripts/nersc/sync-nersc-scripts-to-cfs.sh`).
