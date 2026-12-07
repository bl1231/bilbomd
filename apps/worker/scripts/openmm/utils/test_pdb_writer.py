"""Tests for utils.pdb_writer.PositionCapture: how MD frames are held until written.

Frames used to be kept in memory as lists of OpenMM Vec3 objects, ~170 bytes per
atom. For a ~53k-atom system over 600 frames that was ~5 GB per Rg run, and six
concurrent runs got the prod worker OOM-killed. Frames are now spooled to disk
as float32, so memory no longer grows with the number of frames.
"""

from __future__ import annotations

import os
from types import SimpleNamespace

import numpy as np
import pytest

pytest.importorskip("openmm")

from openmm.app import PDBFile, Topology  # noqa: E402
from openmm.app.element import carbon, nitrogen, oxygen  # noqa: E402
from openmm.unit import Quantity, angstroms, nanometer  # noqa: E402
from utils.pdb_writer import PositionCapture  # noqa: E402


class FakeState:
    """Minimal stand-in for openmm.State: positions in nm, like OpenMM returns."""

    def __init__(self, positions_nm: np.ndarray):
        self._positions_nm = positions_nm

    def getPositions(self, asNumpy: bool = False):  # noqa: N802 (OpenMM API name)
        if not asNumpy:
            raise AssertionError("PositionCapture must request numpy positions")
        return Quantity(self._positions_nm, nanometer)


def make_topology(n_residues: int, chain_id: str = "A") -> Topology:
    topology = Topology()
    chain = topology.addChain(chain_id)
    for i in range(n_residues):
        residue = topology.addResidue("GLY", chain, id=str(i + 1))
        for name, element in (("N", nitrogen), ("CA", carbon), ("C", carbon), ("O", oxygen)):
            topology.addAtom(name, element, residue)
    return topology


def capture_frames(capture: PositionCapture, frames_nm: list[np.ndarray], interval: int):
    for i, positions in enumerate(frames_nm, start=1):
        capture.report(SimpleNamespace(currentStep=i * interval), FakeState(positions))


@pytest.fixture
def spool(tmp_path):
    return str(tmp_path / ".frames.f32")


def test_requests_positions_every_interval(spool):
    capture = PositionCapture(500, spool)
    try:
        assert capture.describeNextReport(None) == (500, True, False, False, False)
    finally:
        capture.discard()


def test_frames_are_float32_angstrom_arrays(spool):
    rng = np.random.default_rng(0)
    frames_nm = [rng.uniform(-5.0, 5.0, size=(40, 3)) for _ in range(2)]
    capture = PositionCapture(500, spool)
    capture_frames(capture, frames_nm, 500)

    got = list(capture.frames())

    assert [step for step, _ in got] == [500, 1000]
    for (_, frame), expected_nm in zip(got, frames_nm):
        assert frame.dtype == np.float32
        assert frame.shape == (40, 3)
        np.testing.assert_allclose(frame, expected_nm * 10.0, rtol=1e-6)
    capture.discard()


def test_frames_are_spooled_to_disk_not_memory(spool):
    n_atoms = 53_000
    capture = PositionCapture(500, spool)

    capture_frames(capture, [np.zeros((n_atoms, 3))] * 3, 500)
    capture._spool.flush()

    # 12 bytes per atom per frame, on disk; only the step numbers stay in memory.
    assert os.path.getsize(spool) == 3 * n_atoms * 12
    assert capture.steps == [500, 1000, 1500]
    capture.discard()


def test_rejects_changing_atom_count(spool):
    capture = PositionCapture(500, spool)
    capture_frames(capture, [np.zeros((4, 3))], 500)

    with pytest.raises(ValueError, match="atom count changed"):
        capture.report(SimpleNamespace(currentStep=1000), FakeState(np.zeros((5, 3))))
    capture.discard()


def test_write_frames_round_trips_to_pdb_precision(tmp_path, spool):
    topology = make_topology(5)
    rng = np.random.default_rng(1)
    # Coordinates up to ~90 Angstroms, a realistic span for a large complex.
    frames_nm = [rng.uniform(-9.0, 9.0, size=(topology.getNumAtoms(), 3)) for _ in range(3)]
    capture = PositionCapture(500, spool)
    capture_frames(capture, frames_nm, 500)

    written = capture.write_frames(topology, str(tmp_path), "md")
    capture.discard()

    assert written == 3
    names = sorted(p.name for p in tmp_path.iterdir())
    assert names == ["md_000000500.pdb", "md_000001000.pdb", "md_000001500.pdb"]
    for name, expected_nm in zip(names, frames_nm):
        pdb = PDBFile(str(tmp_path / name))
        got = np.asarray(pdb.getPositions(asNumpy=True).value_in_unit(angstroms))
        # PDB keeps 3 decimals; float32 must not cost more than that rounding.
        np.testing.assert_allclose(got, expected_nm * 10.0, atol=6e-4)


def test_write_frames_keeps_chain_ids(tmp_path, spool):
    # Not "A": OpenMM names the first chain A even without keepIds=True.
    topology = make_topology(2, chain_id="X")
    capture = PositionCapture(500, spool)
    capture_frames(capture, [np.zeros((topology.getNumAtoms(), 3))], 500)

    capture.write_frames(topology, str(tmp_path), "md")
    capture.discard()

    pdb = PDBFile(str(tmp_path / "md_000000500.pdb"))
    assert [chain.id for chain in pdb.topology.chains()] == ["X"]


def test_no_frames_writes_nothing(tmp_path, spool):
    capture = PositionCapture(500, spool)

    assert capture.write_frames(make_topology(1), str(tmp_path), "md") == 0
    capture.discard()
    assert list(tmp_path.iterdir()) == []


def test_discard_removes_spool_and_is_idempotent(spool):
    capture = PositionCapture(500, spool)
    capture_frames(capture, [np.zeros((4, 3))], 500)
    assert os.path.exists(spool)

    capture.discard()
    capture.discard()

    assert not os.path.exists(spool)
