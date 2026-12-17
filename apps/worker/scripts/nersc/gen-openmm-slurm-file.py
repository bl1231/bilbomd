#!/usr/bin/env python3
import json
import math
import os
import re
import shutil
import sys
from pathlib import Path

import yaml

# -----------------------------------------------------------------------------
# Argument and Environment Setup
# -----------------------------------------------------------------------------


def setup_environment(uuid):
    # Slurm and project parameters
    project = "m4659"
    queue = "regular"
    constraint = "gpu"
    nodes = 1
    walltime = "01:00:00"
    mailtype = "end,fail"
    mailuser = "sclassen@lbl.gov"

    # Determine environment (default to 'development')
    environment = os.environ.get("ENVIRONMENT", "development")
    pscratch = os.environ.get("PSCRATCH")
    cfs = os.environ.get("CFS")
    env_dir = "prod" if environment == "production" else "dev"

    # Directory paths
    cfs_base = f"{cfs}/{project}/bilbomd"
    upload_dir = f"{cfs_base}/{env_dir}/uploads/{uuid}"
    workdir = f"{pscratch}/bilbomd/{env_dir}/{uuid}"

    # Docker images
    openmm_worker = "bilbomd/bilbomd-openmm-worker:0.0.14"
    bilbomd_worker = "bilbomd/bilbomd-perlmutter-worker:0.0.32"
    af_worker = "bilbomd/bilbomd-colabfold:0.0.10"

    # Number of cores
    if constraint.startswith("gpu"):
        num_cores = 128
    elif constraint == "cpu":
        num_cores = 256
    else:
        num_cores = 128

    # Return config dictionary
    return {
        "uuid": uuid,
        "project": project,
        "queue": queue,
        "constraint": constraint,
        "nodes": nodes,
        "walltime": walltime,
        "mailtype": mailtype,
        "mailuser": mailuser,
        "environment": environment,
        "env_dir": env_dir,
        "cfs_base": cfs_base,
        "upload_dir": upload_dir,
        "workdir": workdir,
        "openmm_worker": openmm_worker,
        "bilbomd_worker": bilbomd_worker,
        "af_worker": af_worker,
        "num_cores": num_cores,
        "gpus_per_node": 4,
    }


# -----------------------------------------------------------------------------
# Input Preparation
# -----------------------------------------------------------------------------


# Scripts the Slurm steps run (job-scripts.txt), synced next to this generator
# by sync-nersc-scripts-to-cfs.sh. Each job runs its own copy from
# /bilbomd/work/.scripts, so the scripts deploy with the worker rather than
# with the container images, and a later deploy can't change a queued job.
# copy-back-to-cfs.sh copies $WORKDIR/*, which skips the hidden directory.
JOB_SCRIPTS_SRC = Path(__file__).resolve().parent / "job-scripts"


def copy_job_scripts(workdir, src=JOB_SCRIPTS_SRC):
    dest = os.path.join(workdir, ".scripts")
    shutil.rmtree(dest, ignore_errors=True)
    shutil.copytree(src, dest)


def prepare_input(workdir, upload_dir):
    # Create working directory if it doesn't exist
    Path(workdir).mkdir(parents=True, exist_ok=True)

    # Copy input files from upload_dir to workdir
    if os.path.exists(upload_dir):
        for item in os.listdir(upload_dir):
            src = os.path.join(upload_dir, item)
            dst = os.path.join(workdir, item)
            if os.path.isdir(src):
                shutil.copytree(src, dst, dirs_exist_ok=True)
            else:
                shutil.copy2(src, dst)
    else:
        print(f"Warning: Upload directory {upload_dir} does not exist.")

    # Read job parameters from params.json
    params_path = os.path.join(workdir, "params.json")
    params = {}
    if os.path.exists(params_path):
        with open(params_path, "r") as f:
            try:
                params = json.load(f)
            except Exception as e:
                print(f"Error reading params.json: {e}")
    else:
        print(f"Warning: params.json not found in {workdir}.")
    return params


# -----------------------------------------------------------------------------
# Prepare the OpenMM config yaml
# -----------------------------------------------------------------------------


# Residue names that put model_prep.py into glycoprotein (GLYCAM) mode.
# Keep in sync with CARBOHYDRATE_RESIDUES in
# packages/bilbomd-types/src/pdbResidues.ts (test_openmm_config.py checks this).
CARBOHYDRATE_RESIDUES = frozenset(
    {
        "AFL", "ALL", "ALT", "BMA", "BGC", "BOG", "FCA", "FCB", "FMF", "FUC",
        "FUL", "G4S", "GAL", "GLA", "GLB", "GLC", "GLS", "GSA", "GUL", "IDO",
        "LAK", "LAT", "MAF", "MAL", "MAN", "NAG", "NAN", "NGA", "RHM", "RIB",
        "SIA", "SLB", "TAL", "XYL", "AMA", "BGL",
    }
)  # fmt: skip

# Backbone-integrated residues in CHARMM36 but absent from AMBER19.
# SEP=phosphoserine, TPO=phosphothreonine, PTR=phosphotyrosine,
# CYM=deprotonated cysteine, CYSP=phosphocysteine
CHARMM36_BACKBONE_RESIDUES = frozenset({"SEP", "TPO", "PTR", "CYM", "CYSP"})


# Ions removed along with waters. Keep in sync with KNOWN_IONS in
# apps/worker/scripts/prep_pdb.py (test_openmm_config.py checks this).
KNOWN_IONS = frozenset(
    {
        "LI", "NA", "K", "RB", "CS",
        "MG", "CA", "SR", "BA",
        "SC", "TI", "V", "CR", "MN", "FE", "CO", "NI", "CU", "ZN", "MO", "CD", "HG",
        "AL", "GA", "IN", "SN", "PB", "B", "SE", "AS",
        "CL", "BR", "F",
        "SO4", "PO4", "NO3", "CN",
    }
)  # fmt: skip


def _insert_ter_records(lines):
    """
    pdb_segments.insert_ter_records: a TER wherever a chain holds more than
    one molecule (a segid change or a chain break), so OpenMM does not bond
    separate molecules or bond across a gap. pdb_segments.py is synced next
    to this generator in job-scripts/ (job-scripts.txt); in the worker image
    it is in /app/scripts, and in the repo in tools/python.
    """
    here = Path(__file__).resolve().parent
    for candidate in (JOB_SCRIPTS_SRC, here.parent, here.parents[3] / "tools" / "python"):
        if (candidate / "pdb_segments.py").exists():
            if str(candidate) not in sys.path:
                sys.path.insert(0, str(candidate))
            break
    from pdb_segments import insert_ter_records

    return insert_ter_records(lines)


def strip_waters_and_ions(pdb_path):
    """Remove waters and ions from the PDB in the work dir, in place, and
    add TER records between molecules (_insert_ter_records).

    The local worker does this with scripts/prep_pdb.py before it writes
    openmm_config.yaml: neither waters nor ions have a template in the
    implicit-solvent force fields, so minimize fails on them.
    """
    try:
        with open(pdb_path, "r") as f:
            lines = f.readlines()
    except OSError:
        # AlphaFold jobs have no PDB until the Slurm job has run ColabFold
        return
    unwanted = KNOWN_IONS | {"HOH"}
    kept = [
        line
        for line in lines
        if not (
            line.startswith(("ATOM", "HETATM")) and line[17:20].strip() in unwanted
        )
    ]
    kept, n_breaks = _insert_ter_records(kept)
    if len(kept) != len(lines) or n_breaks:
        with open(pdb_path, "w") as f:
            f.writelines(kept)
    print(
        f"Removed {len(lines) - len(kept) + n_breaks} water/ion record(s) from "
        f"{pdb_path}; added {n_breaks} TER record(s) between molecules or at "
        "chain breaks"
    )


def pdb_residue_names(pdb_path):
    names = set()
    try:
        with open(pdb_path, "r") as f:
            for line in f:
                if line.startswith(("ATOM", "HETATM")):
                    names.add(line[17:20].strip().upper())
    except OSError:
        # AlphaFold jobs have no PDB until the Slurm job has run ColabFold
        pass
    return names


def select_forcefield(pdb_path):
    """Pick the force field for a PDB, the same way the local worker does.

    Mirrors buildOpenMMConfigForJob in src/services/functions/openmm-functions.ts
    so a job gets the same openmm_config.yaml on Perlmutter as on Hyperion.
    """
    residue_names = pdb_residue_names(pdb_path)
    has_carbohydrates = bool(residue_names & CARBOHYDRATE_RESIDUES)
    charmm36_residues = sorted(residue_names & CHARMM36_BACKBONE_RESIDUES)
    has_charmm36_residues = bool(charmm36_residues)

    if has_carbohydrates:
        print(f"Glycoprotein detected in {pdb_path}. Using the GLYCAM force field.")
        if has_charmm36_residues:
            print(
                f"Warning: {', '.join(charmm36_residues)} found alongside glycans. "
                "GLYCAM takes priority; CHARMM36 will not be used."
            )
        forcefield = ["amber19-all.xml", "amber14/GLYCAM_06j-1.xml", "implicit/gbn2.xml"]
    elif has_charmm36_residues:
        print(
            f"{', '.join(charmm36_residues)} detected in {pdb_path}. "
            "Using the CHARMM36 force field."
        )
        forcefield = ["charmm36_2024.xml", "implicit/gbn2.xml"]
    else:
        forcefield = ["amber19-all.xml", "implicit/gbn2.xml"]

    return {
        "forcefield": forcefield,
        "has_carbohydrates": has_carbohydrates,
        "has_charmm36_residues": has_charmm36_residues,
    }


def job_rg_values(params):
    """Return the job's Rg targets, the list the beamline runs.

    The backend stores them in openmm_parameters.md.rgyr (calculateRgyrRange).
    For a job without that list, rebuild it from rg_min/rg_max the same way.
    """
    rgyr = params.get("openmm_parameters", {}).get("md", {}).get("rgyr") or []
    if rgyr and isinstance(rgyr[0], list):
        rgyr = rgyr[0]
    if rgyr:
        return [int(rg) for rg in rgyr]
    rg_min, rg_max = params.get("rg_min"), params.get("rg_max")
    if rg_min is None or rg_max is None:
        return []
    # JavaScript Math.round rounds halves up, unlike Python's round()
    return [math.floor(rg_min + i * (rg_max - rg_min) / 5 + 0.5) for i in range(6)]


def prepare_openmm_config(config, params):
    # The backend converts the uploaded constraints to openmm_const.yml for
    # OpenMM jobs. Fall back to the CHARMM file, which keeps its uploaded name
    # (const_inp_file). Auto/AlphaFold jobs have neither: their constraints
    # come from the PAE matrix once the Slurm job is running.
    const_yaml_path = os.path.join(config["workdir"], "openmm_const.yml")
    const_yaml_exists = os.path.exists(const_yaml_path)
    const_inp_path = os.path.join(
        config["workdir"], params.get("const_inp_file") or "const.inp"
    )
    const_exists = not const_yaml_exists and os.path.exists(const_inp_path)
    if not const_yaml_exists and not const_exists:
        print(
            f"Warning: neither {const_yaml_path} nor {const_inp_path} found. "
            "Proceeding with empty constraints."
        )

    pdb_file = params.get("pdb_file", "input.pdb")
    pdb_path = os.path.join(config["workdir"], pdb_file)
    strip_waters_and_ions(pdb_path)

    # Build OpenMM config dictionary
    openmm_config = {
        "input": {
            "dir": "/bilbomd/work",
            "pdb_file": pdb_file,
            **select_forcefield(pdb_path),
        },
        "output": {
            "output_dir": "/bilbomd/work/openmm",
            "min_dir": "minimize",
            "heat_dir": "heat",
            "md_dir": "md",
        },
        "constraints": {"fixed_bodies": [], "rigid_bodies": []},
        "steps": {
            "minimization": {
                "parameters": {"max_iterations": 1000},
                "output_pdb": "minimized.pdb",
            },
            "heating": {
                "parameters": {
                    "start_temp": 300,
                    "final_temp": 600,
                    "nsteps": 10000,
                    "timestep": 0.001,
                },
                "output_pdb": "heated.pdb",
                "output_restart": "heated.xml",
            },
            "md": {
                "parameters": {
                    "temperature": 600,
                    "friction": 0.1,
                    "nsteps": 300000,
                    "timestep": 0.001,
                },
                "rgyr": {
                    "rg_sets": [],
                    "k_rg": 10,
                    "report_interval": 500,
                    "filename": "rgyr_dmax.csv",
                },
                "output_pdb": "md.pdb",
                "pdb_report_interval": 500,
                "output_restart": "md.xml",
                "output_dcd": "md.dcd",
            },
        },
    }

    parameters = params.get("openmm_parameters", {})
    if "ligands" in parameters:
        openmm_config["input"]["ligands"] = parameters["ligands"]

    # merge in the minimization, heating, and md parameters from params if they exist
    openmm_config["steps"]["minimization"]["parameters"]["max_iterations"] = int(
        params.get("openmm_parameters", {})
        .get("minimize", {})
        .get("max_iterations", 1000)
    )
    openmm_config["steps"]["heating"]["parameters"]["start_temp"] = int(
        params.get("openmm_parameters", {}).get("heating", {}).get("start_temp", 300)
    )
    openmm_config["steps"]["heating"]["parameters"]["final_temp"] = int(
        params.get("openmm_parameters", {}).get("heating", {}).get("final_temp", 600)
    )
    openmm_config["steps"]["heating"]["parameters"]["nsteps"] = int(
        params.get("openmm_parameters", {}).get("heating", {}).get("nsteps", 10000)
    )
    openmm_config["steps"]["heating"]["parameters"]["timestep"] = float(
        params.get("openmm_parameters", {}).get("heating", {}).get("timestep", 0.001)
    )
    openmm_config["steps"]["md"]["parameters"]["temperature"] = int(
        params.get("openmm_parameters", {}).get("md", {}).get("temperature", 600)
    )
    openmm_config["steps"]["md"]["parameters"]["friction"] = float(
        params.get("openmm_parameters", {}).get("md", {}).get("friction", 0.1)
    )
    openmm_config["steps"]["md"]["parameters"]["nsteps"] = int(
        params.get("openmm_parameters", {}).get("md", {}).get("nsteps", 300000)
    )
    openmm_config["steps"]["md"]["parameters"]["timestep"] = float(
        params.get("openmm_parameters", {}).get("md", {}).get("timestep", 0.001)
    )
    # Same keys and defaults as buildOpenMMConfigForJob (openmm-functions.ts)
    md_params = params.get("openmm_parameters", {}).get("md", {})
    openmm_config["steps"]["md"]["rgyr"]["k_rg"] = md_params.get("k_rg", 10)
    openmm_config["steps"]["md"]["rgyr"]["report_interval"] = md_params.get(
        "rg_report_interval", 500
    )
    openmm_config["steps"]["md"]["pdb_report_interval"] = md_params.get(
        "pdb_report_interval", 500
    )

    fixed_bodies = []
    rigid_bodies_dict = {}
    if const_exists:
        with open(const_inp_path, "r") as f:
            for line in f:
                line = line.strip()
                # Fixed bodies
                m_fixed = re.match(
                    r"define fixed(\d+) sele \( resid (\d+):(\d+) .and. segid (\w+) \) end",
                    line,
                )
                if m_fixed:
                    idx, start, stop, segid = m_fixed.groups()
                    fixed_bodies.append(
                        {
                            "name": f"FixedBody{idx}",
                            "segments": [
                                {
                                    "chain_id": segid[-1],
                                    "residues": {
                                        "start": int(start),
                                        "stop": int(stop),
                                    },
                                }
                            ],
                        }
                    )
                # Rigid bodies
                m_rigid = re.match(
                    r"define rigid(\d+) sele \( resid (\d+):(\d+) .and. segid (\w+) \) end",
                    line,
                )
                if m_rigid:
                    idx, start, stop, segid = m_rigid.groups()
                    name = f"RigidBody{idx}"
                    segment = {
                        "chain_id": segid[-1],
                        "residues": {"start": int(start), "stop": int(stop)},
                    }
                    if name not in rigid_bodies_dict:
                        rigid_bodies_dict[name] = {"name": name, "segments": [segment]}
                    else:
                        rigid_bodies_dict[name]["segments"].append(segment)

    rigid_bodies = list(rigid_bodies_dict.values())

    if const_yaml_exists:
        with open(const_yaml_path, "r") as f:
            const_cfg = yaml.safe_load(f) or {}
        # Wrapped ({constraints: {...}}) or flat ({fixed_bodies: [...], ...})
        const_cfg = const_cfg.get("constraints") or const_cfg
        fixed_bodies = const_cfg.get("fixed_bodies") or []
        rigid_bodies = const_cfg.get("rigid_bodies") or []

    # Merge into openmm_config
    openmm_config["constraints"]["fixed_bodies"] = fixed_bodies
    openmm_config["constraints"]["rigid_bodies"] = rigid_bodies

    # Run the job's Rg targets, as the beamline does, one per GPU: a set of up
    # to gpus_per_node values per srun wave (6 values run as 4 + 2).
    rgs = job_rg_values(params)
    if not rgs:
        print(
            "Error: no Rg values in openmm_parameters.md.rgyr or rg_min/rg_max",
            file=sys.stderr,
        )
        sys.exit(1)
    n = config["gpus_per_node"]
    openmm_config["steps"]["md"]["rgyr"]["rg_sets"] = [
        rgs[i : i + n] for i in range(0, len(rgs), n)
    ]

    # Write to config.yaml
    config_yaml_path = os.path.join(config["workdir"], "openmm_config.yaml")
    with open(config_yaml_path, "w") as f:
        yaml.dump(openmm_config, f)
    print(f"OpenMM config written to {config_yaml_path}")
    return config_yaml_path


# -----------------------------------------------------------------------------
# Status File Creation
# -----------------------------------------------------------------------------


def create_status_file(workdir, params):
    status_file = os.path.join(workdir, "status.txt")

    # Base steps that are always included
    steps = [
        "minimize",
        "initfoxs",
        "heat",
        "md",
        "foxs",
        "multifoxs",
        "analysis",
    ]

    # Add pipeline-specific steps at the beginning
    pipeline_type = params.get("__t")
    if pipeline_type == "BilboMdAlphaFold":
        steps = ["alphafold", "pae", "pae2constraints", "consmerge"] + steps
    elif pipeline_type == "BilboMdAuto":
        steps = ["pae", "pae2constraints", "consmerge"] + steps

    with open(status_file, "w") as f:
        for step in steps:
            f.write(f"{step}: Waiting\n")


# -----------------------------------------------------------------------------
# Slurm Script Section Generation
# -----------------------------------------------------------------------------


def generate_slurm_header(config):
    header = f"""#!/bin/bash -l
#SBATCH --qos={config["queue"]}
#SBATCH --nodes={config["nodes"]}
#SBATCH --time={config["walltime"]}
#SBATCH --licenses=cfs,scratch
#SBATCH --constraint={config["constraint"]}
#SBATCH --account={config["project"]}
#SBATCH --output={config["workdir"]}/slurm-%j.out
#SBATCH --error={config["workdir"]}/slurm-%j.err
#SBATCH --mail-type={config["mailtype"]}
#SBATCH --mail-user={config["mailuser"]}

# OpenMP settings:
export OMP_NUM_THREADS={config["num_cores"]}
export OMP_PLACES=threads
export OMP_PROC_BIND=spread

# Global ENV variables
export UPLOAD_DIR="{config["upload_dir"]}"
export WORKDIR="{config["workdir"]}"
export STATUS_FILE="{config["workdir"]}/status.txt"

# Docker images
export OPENMM_WORKER="{config["openmm_worker"]}"
export BILBOMD_WORKER="{config["bilbomd_worker"]}"
export AF_WORKER="{config["af_worker"]}"
"""
    return header


def add_helper_functions():
    section = """
# Updates a step's line in status.txt and records when it started and finished,
# so BilboMD can show how long each step took. A line reads
#   <step>: <status> [<started> [<completed> [<error message>]]]
# with both times in seconds since the epoch.
update_status() {
  local step=$1
  local status=$2
  local now
  now=$(date +%s)
  echo "Update $step status: $status"
  STEP_DETAIL="${3:-}" awk -v step="$step" -v status="$status" -v now="$now" '
    index($0, step ": ") == 1 {
      started = ($3 ~ /^[0-9]+$/) ? $3 : now
      if (status == "Running") print step ": " status " " started
      else if (status == "Success" || status == "Error") {
        detail = ENVIRON["STEP_DETAIL"]
        print step ": " status " " started " " now (detail == "" ? "" : " " detail)
      }
      else print step ": " status
      next
    }
    { print }
  ' "$STATUS_FILE" > "$STATUS_FILE.tmp" && mv "$STATUS_FILE.tmp" "$STATUS_FILE"
}

# Check exit code and fail the SLURM job if non-zero. Exiting non-zero makes
# Slurm record FAILED; scancel would record CANCELLED, as if a user stopped it.
check_exit_code() {
  local exit_code=$1
  local step=$2
  if [ $exit_code -ne 0 ]; then
    echo "Process in $step failed with exit code $exit_code. Failing SLURM job."
    local detail=""
    local log="$WORKDIR/slurm-$SLURM_JOB_ID.err"
    if [ -r "$log" ]; then
      detail=$(awk '/^ERROR: (Cannot prepare cofactor |Ligand preparation failed: )/ { print substr($0, 8, 500); exit }' "$log")
    fi
    update_status "$step" Error "$detail"
    exit $exit_code
  fi
  }
"""
    return section


def generate_alphafold_section(config):
    section = """
# --------------------------------------------------------------------------------------
# Run ColabFoldLocal (i.e AlphaFold)
update_status alphafold Running
echo "Running AlphaFold..."
srun --gpus=4 \\
     --job-name alphafold \\
     podman-hpc run --network slirp4netns --rm --gpu \\
        -v $WORKDIR:/bilbomd/work \\
        -v $UPLOAD_DIR:/cfs \\
        $AF_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work/ &&
            colabfold_batch --num-models=3 --amber --use-gpu-relax --num-recycle=4 af-entities.fasta alphafold
        "
AF_EXIT=$?
check_exit_code $AF_EXIT alphafold
echo "AlphaFold Done."
update_status alphafold Success
"""
    return section


def select_best_alphafold_model(config):
    section = """
# --------------------------------------------------------------------------------------
# Prepare input files for PAE2Const from AlphaFold output
echo "Selecting best AlphaFold model..."

# Find the best ranked relaxed PDB model (rank_001)
echo "Looking for best AlphaFold PDB model in $WORKDIR/alphafold/"
pdb_files=($(find $WORKDIR/alphafold -name "*_relaxed_rank_001_*.pdb" -type f))
if [ ${#pdb_files[@]} -eq 0 ]; then
    echo "ERROR: No rank_001 relaxed PDB files found in alphafold output directory"
    update_status alphafold Error
    exit 1
elif [ ${#pdb_files[@]} -gt 1 ]; then
    echo "WARNING: Multiple rank_001 PDB files found, using first one:"
    for pdb in "${pdb_files[@]}"; do
        echo "  - $(basename "$pdb")"
    done
    echo "Selected: $(basename "${pdb_files[0]}")"
else
    echo "Found single rank_001 PDB file: $(basename "${pdb_files[0]}")"
fi
cp "${pdb_files[0]}" $WORKDIR/af-rank1.pdb
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to copy PDB file"
    update_status alphafold Error
    exit 1
fi

# Find the corresponding PAE scores file
echo "Looking for corresponding PAE scores file..."
pae_files=($(find $WORKDIR/alphafold -name "*_scores_rank_001_*.json" -type f))
if [ ${#pae_files[@]} -eq 0 ]; then
    echo "ERROR: No rank_001 PAE scores files found in alphafold output directory"
    update_status alphafold Error
    exit 1
elif [ ${#pae_files[@]} -gt 1 ]; then
    echo "WARNING: Multiple rank_001 PAE files found, using first one:"
    for pae in "${pae_files[@]}"; do
        echo "  - $(basename "$pae")"
    done
    echo "Selected: $(basename "${pae_files[0]}")"
else
    echo "Found single rank_001 PAE file: $(basename "${pae_files[0]}")"
fi
cp "${pae_files[0]}" $WORKDIR/af-pae.json
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to copy PAE file"
    update_status alphafold Error
    exit 1
fi

# Verify the copied files exist and are non-empty
if [ ! -s $WORKDIR/af-rank1.pdb ]; then
    echo "ERROR: af-rank1.pdb is missing or empty"
    update_status alphafold Error
    exit 1
fi

if [ ! -s $WORKDIR/af-pae.json ]; then
    echo "ERROR: af-pae.json is missing or empty"
    update_status alphafold Error
    exit 1
fi

echo "Successfully selected and copied AlphaFold model and PAE files:"
echo "  PDB: $(basename "${pdb_files[0]}") -> af-rank1.pdb"
echo "  PAE: $(basename "${pae_files[0]}") -> af-pae.json"

# Update the OpenMM config file to use the AlphaFold model
echo "Updating openmm_config.yaml to use af-rank1.pdb..."
if [ -f $WORKDIR/openmm_config.yaml ]; then
    # Use sed to update the pdb_file line in the YAML
    sed -i 's/pdb_file: .*/pdb_file: af-rank1.pdb/' $WORKDIR/openmm_config.yaml
    if [ $? -eq 0 ]; then
        echo "Successfully updated OpenMM config to use af-rank1.pdb"
    else
        echo "ERROR: Failed to update openmm_config.yaml"
        update_status alphafold Error
        exit 1
    fi
else
    echo "ERROR: openmm_config.yaml not found in $WORKDIR"
    update_status alphafold Error
    exit 1
fi

"""
    return section


def generate_pae2const_section(config, params):
    pae_file = params.get("pae_file", "af-pae.json")
    pdb_file = params.get("pdb_file", "af-rank1.pdb")
    section = f"""
# --------------------------------------------------------------------------------------
# Generate constraints.yaml from PAE/PDB
update_status pae2constraints Running
update_status pae Running
echo "Generating constraints.yaml from PAE..."
srun --ntasks=1 \\
     --cpus-per-task={config["num_cores"]} \\
     --cpu-bind=cores \\
     --job-name pae2constraints \\
     podman-hpc run --network slirp4netns --rm \\
        -v $WORKDIR:/bilbomd/work \\
        $BILBOMD_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work
            python /bilbomd/work/.scripts/pae2const.py {pae_file} \\
                --pdb_file {pdb_file} \\
                --openmm-const-file constraints.yaml \\
                --no-const
    "
PAE2CONS_EXIT=$?
if [ $PAE2CONS_EXIT -ne 0 ]; then
    update_status pae Error
fi
check_exit_code $PAE2CONS_EXIT pae2constraints
update_status pae2constraints Success
update_status pae Success

# --------------------------------------------------------------------------------------
# Merge constraints into openmm_config.yaml
update_status consmerge Running
srun --ntasks=1 \\
     --cpus-per-task=1 \\
     --job-name consmerge \\
     podman-hpc run --network slirp4netns --rm \\
        -v $WORKDIR:/bilbomd/work \\
        $BILBOMD_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work
            python /bilbomd/work/.scripts/nersc/merge_constraints.py openmm_config.yaml constraints.yaml openmm_config.yaml
    "
CONS_EXIT=$?
check_exit_code $CONS_EXIT consmerge
update_status consmerge Success
"""
    return section


def generate_minimize_section(config):
    section = f"""
# --------------------------------------------------------------------------------------
# OpenMM Minimization
update_status minimize Running
echo "Running OpenMM Minimization..."
srun --ntasks=1 \\
     --cpus-per-task={config["num_cores"]} \\
     --gpus-per-task=1 \\
     --cpu-bind=cores \\
     --job-name minimize \\
     podman-hpc run --network slirp4netns --rm --gpu \\
        -v $WORKDIR:/bilbomd/work \\
        -v $UPLOAD_DIR:/cfs \\
        $OPENMM_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work/ &&
            python /bilbomd/work/.scripts/openmm/minimize.py openmm_config.yaml
        "
MIN_EXIT=$?
check_exit_code $MIN_EXIT minimize
echo "OpenMM Minimization complete"
update_status minimize Success
"""
    return section


def num_saxs_data_points(saxs_file):
    count = 0
    with open(saxs_file, "r") as f:
        for line in f:
            trimmed = line.strip()
            # Skip empty lines and lines starting with '#'
            if trimmed and not trimmed.startswith("#"):
                count += 1
    # Adjust count by subtracting 1
    count -= 1
    return count


def generate_initial_foxs_analysis_section(config, params):
    saxs_data = os.path.join(config["workdir"], params.get("data_file"))
    profile_size = num_saxs_data_points(saxs_data)
    min_c1 = 0.99
    max_c1 = 1.05
    min_c2 = -0.50
    max_c2 = 2.00
    minimized_pdb = os.path.join(".", "openmm/minimize/minimized.pdb")
    saxs_data_in_container = os.path.join(".", params.get("data_file"))

    # build foxs args as a list, each argument separate
    foxs_args = [
        "--offset",
        f"--min_c1={min_c1}",
        f"--max_c1={max_c1}",
        f"--min_c2={min_c2}",
        f"--max_c2={max_c2}",
        f"--profile_size={profile_size}",
        minimized_pdb,
        saxs_data_in_container,
    ]

    # join with line continuations for readability
    foxs_args_wrapped = " \\\n                ".join(foxs_args)

    section = f"""

# --------------------------------------------------------------------------------------
# Initial FoXS analysis on input structure
update_status initfoxs Running
echo "Running initial FoXS analysis on minimized structure..."
srun --ntasks=1 \\
     --cpus-per-task={config["num_cores"]} \\
     --cpu-bind=cores \\
     --job-name initfoxs \\
     podman-hpc run --network slirp4netns --rm \\
        -v $WORKDIR:/bilbomd/work \\
        $BILBOMD_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work/ &&
            foxs \\
                {foxs_args_wrapped} \\
                > initial_foxs_analysis.log \\
                2> initial_foxs_analysis_error.log
        "
INITFOXS_EXIT=$?
check_exit_code $INITFOXS_EXIT initfoxs
echo "Initial FoXS analysis complete"
update_status initfoxs Success
"""
    return section


def generate_heat_section(config):
    section = f"""
# --------------------------------------------------------------------------------------
# OpenMM Heating
update_status heat Running
echo "Running OpenMM Heating..."
srun --ntasks=1 \\
     --cpus-per-task={config["num_cores"]} \\
     --gpus-per-task=1 \\
     --cpu-bind=cores \\
     --job-name heat \\
     podman-hpc run --network slirp4netns --rm --gpu \\
        -v $WORKDIR:/bilbomd/work \\
        $OPENMM_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work/ &&
            python /bilbomd/work/.scripts/openmm/heat.py openmm_config.yaml
        "
HEAT_EXIT=$?
check_exit_code $HEAT_EXIT heat
echo "OpenMM Heating complete"
update_status heat Success
"""
    return section


def generate_md_section(config):
    # Read rg_sets from openmm_config.yaml
    config_yaml_path = os.path.join(config["workdir"], "openmm_config.yaml")
    with open(config_yaml_path, "r") as f:
        openmm_config = yaml.safe_load(f)
    rg_sets = openmm_config["steps"]["md"]["rgyr"].get("rg_sets", [])
    num_sets = len(rg_sets)

    # One GPU and an equal share of the node's cores per Rg value
    cores_per_task = config["num_cores"] // config["gpus_per_node"]
    print(
        f"MD section: {num_sets} Rg sets {rg_sets}, {cores_per_task} cores per task"
    )

    section = """
# --------------------------------------------------------------------------------------
# OpenMM Molecular Dynamics (concurrent runs with each Rg set)
update_status md Running
"""
    section += "echo 'Running OpenMM MD for all Rg sets...'\n"
    for i in range(num_sets):
        rg_values = rg_sets[i]
        section += f"echo 'Running MD for rg_set {i}: Rg values {rg_values}'\n"
        section += f"""srun --ntasks={len(rg_values)} \\
     --cpus-per-task={cores_per_task} \\
     --gpus-per-node=4 \\
     --cpu-bind=cores \\
     --gpu-bind=map_gpu:0,1,2,3 \\
     --job-name md_rgset{i} \\
     podman-hpc run --network slirp4netns --rm --gpu \\
         --env SLURM_JOB_ID \\
         --env SLURM_STEP_ID \\
         --env SLURM_PROCID \\
         --env SLURM_NTASKS \\
         --env CUDA_VISIBLE_DEVICES \\
         -v $WORKDIR:/bilbomd/work \\
         $OPENMM_WORKER /bin/bash -c "
            set -e
            export OMP_NUM_THREADS=$SLURM_CPUS_PER_TASK
            cd /bilbomd/work/ &&
            python /bilbomd/work/.scripts/openmm/md.py openmm_config.yaml --rg-set {i}
         "
"""
        section += "MD_EXIT=$?\ncheck_exit_code $MD_EXIT md\n"
    section += "echo 'OpenMM MD complete'\nupdate_status md Success\n"
    return section


def generate_foxs_section(config):
    section = f"""
# --------------------------------------------------------------------------------------
# Run FoXS on all MD PDB files
update_status foxs Running
echo "Running FoXS on all MD PDB files..."

PDB_DIR=$WORKDIR/openmm/md
FOXSDIR=$WORKDIR/foxs
mkdir -p $FOXSDIR
srun --ntasks=1 \\
     --cpus-per-task={config["num_cores"]} \\
     --cpu-bind=cores \\
     --job-name foxs \\
     podman-hpc run --network slirp4netns --rm \\
        -v $WORKDIR:/bilbomd/work \\
        $BILBOMD_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work/openmm/md &&
            python /bilbomd/work/.scripts/nersc/run-foxs-after-openmm.py --root .
        "
FOXS_EXIT=$?
check_exit_code $FOXS_EXIT foxs
echo "FoXS analysis complete"
update_status foxs Success
"""
    return section


def generate_multifoxs_section(config, params):
    section = f"""
# --------------------------------------------------------------------------------------
# Run MultiFoXS on FoXS results
update_status multifoxs Running
echo "Running MultiFoXS..."

MFOXSDIR=$WORKDIR/multifoxs
mkdir -p $MFOXSDIR
srun --ntasks=1 \\
     --cpus-per-task={config["num_cores"]} \\
     --cpu-bind=cores \\
     --job-name multifoxs \\
     podman-hpc run --network slirp4netns --rm \\
         -v $WORKDIR:/bilbomd/work \\
         $BILBOMD_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work/multifoxs &&
            python /bilbomd/work/.scripts/nersc/run-multifoxs.py \\
                --foxs-list ../openmm/md/foxs_dat_files.txt \\
                --prefix ../openmm/md \\
                --saxs-data ../{params.get("data_file")} \\
                --out-list ./foxs_dat_files_for_multifoxs.txt \\
                --log ./multi_foxs.log
        "
MFOXS_EXIT=$?
check_exit_code $MFOXS_EXIT multifoxs
echo "MultiFoXS processing complete."
update_status multifoxs Success
"""
    return section


def generate_analysis_section(config):
    section = f"""
# --------------------------------------------------------------------------------------
# Additional Analysis
update_status analysis Running
echo "Running additional analysis..."
ANALYSIS_DIR=$WORKDIR/analysis
mkdir -p $ANALYSIS_DIR
srun --ntasks=1 \\
     --cpus-per-task={config["num_cores"]} \\
     --cpu-bind=cores \\
     --job-name analysis \\
     podman-hpc run --network slirp4netns --rm \\
        -v $WORKDIR:/bilbomd/work \\
        -v $UPLOAD_DIR:/cfs \\
        $BILBOMD_WORKER /bin/bash -c "
            set -e
            cd /bilbomd/work/analysis &&
            python /bilbomd/work/.scripts/openmm/plot_rgyrs.py /bilbomd/work/openmm/md
        "
ANALYSIS_EXIT=$?
# The Rg plot is not used by the results step, so a failure here is logged and
# the job carries on; the plot_rgyrs.py in $BILBOMD_WORKER may lag utils/rgyr.py.
if [ $ANALYSIS_EXIT -ne 0 ]; then
    echo "WARNING: plot_rgyrs.py failed with exit code $ANALYSIS_EXIT; continuing without the Rg plot."
    update_status analysis Error
else
    echo "Additional analysis complete."
    update_status analysis Success
fi
"""
    return section


def generate_end_matters(config):
    section = f"""
# --------------------------------------------------------------------------------------
# End of processing
echo "All steps completed successfully."
echo DONE processing {config["uuid"]}
sleep 20
sacct --format=JobID,JobName,Account,AllocCPUS,State,Elapsed,ExitCode,DerivedExitCode,Start,End -j $SLURM_JOB_ID
"""
    return section


# -----------------------------
# Main Assembly
# -----------------------------
def main():
    if len(sys.argv) != 2:
        print(f"Usage: {sys.argv[0]} <UUID>")
        sys.exit(1)
    uuid = sys.argv[1]

    # Step 1: Setup environment
    config = setup_environment(uuid)

    # Step 2: Prepare input and read the job params
    params = prepare_input(config["workdir"], config["upload_dir"])
    copy_job_scripts(config["workdir"])

    # Step 3: Create status file
    create_status_file(config["workdir"], params)

    # Step 4: Prepare OpenMM config file
    prepare_openmm_config(config, params)

    # Step 5: Generate Slurm script sections
    slurm_sections = []
    slurm_sections.append(generate_slurm_header(config))
    slurm_sections.append(add_helper_functions())
    if params.get("__t") == "BilboMdAlphaFold":
        slurm_sections.append(generate_alphafold_section(config))
        slurm_sections.append(select_best_alphafold_model(config))
        slurm_sections.append(generate_pae2const_section(config, params))
    if params.get("__t") == "BilboMdAuto":
        slurm_sections.append(generate_pae2const_section(config, params))
    slurm_sections.append(generate_minimize_section(config))
    slurm_sections.append(generate_initial_foxs_analysis_section(config, params))
    slurm_sections.append(generate_heat_section(config))
    slurm_sections.append(generate_md_section(config))
    slurm_sections.append(generate_foxs_section(config))
    slurm_sections.append(generate_multifoxs_section(config, params))
    slurm_sections.append(generate_analysis_section(config))
    # slurm_sections.append(generate_copy_section(config))
    slurm_sections.append(generate_end_matters(config))

    # Step 6: Write final Slurm file
    slurm_file = Path(config["workdir"]) / "bilbomd.slurm"
    with open(slurm_file, "w") as f:
        for section in slurm_sections:
            if section:
                f.write(section)
                f.write("\n")
    print(f"Slurm batch file written to {slurm_file}")


if __name__ == "__main__":
    main()
