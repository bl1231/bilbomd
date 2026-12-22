"""Tests for copy-back-to-cfs.sh, run on stand-in PSCRATCH and CFS trees."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).parent / "copy-back-to-cfs.sh"
UUID = "6f0b1c1e-0000-4000-8000-000000000000"

pytestmark = pytest.mark.skipif(shutil.which("rsync") is None, reason="needs rsync")


@pytest.fixture
def job(tmp_path):
    """A finished job on scratch, with more files than one rsync is given."""
    work = tmp_path / "scratch/bilbomd/prod" / UUID
    upload = tmp_path / "cfs/m4659/bilbomd/prod/uploads" / UUID
    upload.mkdir(parents=True)
    for rg in (20, 50):
        frames = work / f"openmm/md/rg_{rg}"
        frames.mkdir(parents=True)
        for i in range(150):
            (frames / f"md_{i:09d}.pdb").write_text(f"frame {rg} {i}\nEND\n")
    (work / "my data file.dat").write_text("saxs")
    (work / "#notes.txt").write_text("odd name")
    (work / "empty").mkdir()
    (work / ".scripts").mkdir()
    (work / ".scripts/run.py").write_text("pass")
    return work, upload


def run(tmp_path, uuid=UUID, path=None):
    # Not a login shell, so the machine's own profile can't change PATH
    return subprocess.run(
        ["bash", str(SCRIPT), uuid],
        env={
            **os.environ,
            "PATH": path or os.environ["PATH"],
            "CFS": str(tmp_path / "cfs"),
            "PSCRATCH": str(tmp_path / "scratch"),
            "ENVIRONMENT": "production",
        },
        capture_output=True,
        text=True,
    )


def files(root: Path) -> dict[str, str]:
    return {
        str(p.relative_to(root)): p.read_text()
        for p in root.rglob("*")
        if p.is_file() and ".scripts" not in p.parts
    }


def fake_rsync(tmp_path, body: str) -> str:
    """PATH with an rsync wrapper; $REAL in body is the real one."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    wrapper = bin_dir / "rsync"
    wrapper.write_text(f"#!/bin/bash\nREAL={shutil.which('rsync')}\n{body}\n")
    wrapper.chmod(0o755)
    return f"{bin_dir}:{os.environ['PATH']}"


def test_copies_everything_but_the_hidden_scripts(tmp_path, job):
    work, upload = job
    result = run(tmp_path)

    assert result.returncode == 0, result.stdout + result.stderr
    assert f"DONE copying {UUID}" in result.stdout
    assert len(files(upload)) == 302
    assert files(upload) == files(work)
    assert (upload / "empty").is_dir()
    assert not (upload / ".scripts").exists()


def test_finishes_an_interrupted_copy_and_keeps_other_uploads(tmp_path, job):
    work, upload = job
    (upload / "autorg.json").write_text("{}")
    partial = upload / "openmm/md/rg_20/md_000000001.pdb"
    partial.parent.mkdir(parents=True)
    partial.write_text("fra")  # cut off mid-write by the old cp

    result = run(tmp_path)

    assert result.returncode == 0, result.stdout + result.stderr
    assert files(upload) == {**files(work), "autorg.json": "{}"}


def test_fails_when_an_rsync_fails(tmp_path, job):
    path = fake_rsync(tmp_path, '[[ "$*" == *rg_50* ]] && exit 11\nexec $REAL "$@"')

    result = run(tmp_path, path=path)

    assert result.returncode != 0
    assert "DONE" not in result.stdout


def test_fails_when_a_file_is_missing_after_the_copy(tmp_path, job):
    # The copies claim success without copying; the dry run is real
    path = fake_rsync(tmp_path, '[[ "$1" == -ltOR ]] && exit 0\nexec $REAL "$@"')

    result = run(tmp_path, path=path)

    assert result.returncode != 0
    assert "md_000000000.pdb" in result.stdout
    assert "DONE" not in result.stdout


@pytest.mark.parametrize("uuid", ["", "no-such-job"])
def test_fails_without_a_job_directory(tmp_path, job, uuid):
    result = run(tmp_path, uuid=uuid)

    assert result.returncode != 0
    assert "no such job directory" in result.stdout
