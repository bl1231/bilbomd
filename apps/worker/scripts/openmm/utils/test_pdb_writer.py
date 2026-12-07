"""Tests for utils.pdb_writer.PositionCapture: how MD frames are held in memory.

Frames used to be kept as lists of OpenMM Vec3 objects, ~170 bytes per atom.
For a ~53k-atom system over 600 frames that was ~5 GB per Rg run, and six
concurrent runs got the prod worker OOM-killed. Frames are now float32 arrays.
"""

from __future__ import annotations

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


def make_topology(n_residues: int) -> Topology:
    topology = Topology()
    chain = topology.addChain("A")
    for i in range(n_residues):
        residue = topology.addResidue("GLY", chain, id=str(i + 1))
        for name, element in (("N", nitrogen), ("CA", carbon), ("C", carbon), ("O", oxygen)):
            topology.addAtom(name, element, residue)
    return topology


def capture_frames(capture: PositionCapture, frames_nm: list[np.ndarray], interval: int):
    for i, positions in enumerate(frames_nm, start=1):
        capture.report(SimpleNamespace(currentStep=i * interval), FakeState(positions))


def test_requests_positions_every_interval():
    assert PositionCapture(500).describeNextReport(None) == (500, True, False, False, False)


def test_frames_are_float32_angstrom_arrays():
    rng = np.random.default_rng(0)
    positions_nm = rng.uniform(-5.0, 5.0, size=(40, 3))
    capture = PositionCapture(500)

    capture_frames(capture, [positions_nm], 500)

    step, frame = capture.frames[0]
    assert step == 500
    assert isinstance(frame, np.ndarray)
    assert frame.dtype == np.float32
    assert frame.shape == (40, 3)
    np.testing.assert_allclose(frame, positions_nm * 10.0, rtol=1e-6)


def test_frame_memory_is_12_bytes_per_atom():
    n_atoms = 53_000
    capture = PositionCapture(500)

    capture_frames(capture, [np.zeros((n_atoms, 3))] * 3, 500)

    assert all(frame.nbytes == n_atoms * 12 for _, frame in capture.frames)


def test_write_frames_round_trips_to_pdb_precision(tmp_path):
    topology = make_topology(5)
    rng = np.random.default_rng(1)
    # Coordinates up to ~90 Angstroms, a realistic span for a large complex.
    frames_nm = [rng.uniform(-9.0, 9.0, size=(topology.getNumAtoms(), 3)) for _ in range(3)]
    capture = PositionCapture(500)
    capture_frames(capture, frames_nm, 500)

    written = capture.write_frames(topology, str(tmp_path), "md")

    assert written == 3
    names = sorted(p.name for p in tmp_path.iterdir())
    assert names == ["md_000000500.pdb", "md_000001000.pdb", "md_000001500.pdb"]
    for name, expected_nm in zip(names, frames_nm):
        pdb = PDBFile(str(tmp_path / name))
        got = np.asarray(pdb.getPositions(asNumpy=True).value_in_unit(angstroms))
        # PDB keeps 3 decimals; float32 must not cost more than that rounding.
        np.testing.assert_allclose(got, expected_nm * 10.0, atol=6e-4)


def test_write_frames_keeps_chain_ids(tmp_path):
    topology = make_topology(2)
    capture = PositionCapture(500)
    capture_frames(capture, [np.zeros((topology.getNumAtoms(), 3))], 500)

    capture.write_frames(topology, str(tmp_path), "md")

    pdb = PDBFile(str(tmp_path / "md_000000500.pdb"))
    assert [chain.id for chain in pdb.topology.chains()] == ["A"]
