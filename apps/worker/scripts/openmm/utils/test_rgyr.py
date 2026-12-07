"""Tests for utils.rgyr Rg/Dmax capture.

Dmax used to be computed from a full N x N x 3 difference array (~265 MB for
3,300 restraint atoms) on every report in every concurrent Rg run. It is now
computed in row blocks; these tests check the blocked result matches brute force.
"""

from __future__ import annotations

from types import SimpleNamespace

import numpy as np
import pytest

pytest.importorskip("openmm")

from openmm.unit import Quantity, nanometer  # noqa: E402
from utils.rgyr import RgyrDmaxCapture, rg_and_dmax  # noqa: E402


def brute_force(coords: np.ndarray) -> tuple[float, float]:
    com = coords.mean(axis=0)
    rg = np.sqrt(np.mean(np.sum((coords - com) ** 2, axis=1)))
    diff = coords[:, None, :] - coords[None, :, :]
    return float(rg), float(np.max(np.sqrt(np.sum(diff**2, axis=-1))))


@pytest.mark.parametrize("n_atoms, block_rows", [(1, 4), (7, 4), (8, 4), (300, 64), (300, 1000)])
def test_rg_and_dmax_matches_brute_force(n_atoms, block_rows):
    coords = np.random.default_rng(n_atoms).uniform(-50.0, 50.0, size=(n_atoms, 3))

    rg, dmax = rg_and_dmax(coords, block_rows=block_rows)

    expected_rg, expected_dmax = brute_force(coords)
    assert rg == pytest.approx(expected_rg)
    assert dmax == pytest.approx(expected_dmax)


def test_dmax_pair_in_last_partial_block():
    # Blocks of 4 over 10 rows: [0-3], [4-7], [8-9]. Both endpoints are in the
    # last, partial block, so earlier blocks only see 40 (origin to row 9).
    coords = np.zeros((10, 3))
    coords[8] = [-30.0, 0.0, 0.0]
    coords[9] = [40.0, 0.0, 0.0]

    _, dmax = rg_and_dmax(coords, block_rows=4)

    assert dmax == pytest.approx(70.0)


@pytest.mark.parametrize("nan_row", [0, 9])
def test_nan_coordinates_give_nan_dmax_not_zero(nan_row):
    coords = np.random.default_rng(2).uniform(-50.0, 50.0, size=(10, 3))
    coords[nan_row, 1] = np.nan

    _, dmax = rg_and_dmax(coords, block_rows=4)

    assert np.isnan(dmax)


def test_capture_uses_only_restraint_atoms_in_angstroms():
    positions_nm = np.zeros((6, 3))
    positions_nm[1] = [0.0, 0.0, 0.0]
    positions_nm[3] = [3.0, 4.0, 0.0]  # 5 nm = 50 Angstroms from atom 1
    positions_nm[5] = [100.0, 0.0, 0.0]  # far away, but not a restraint atom
    state = SimpleNamespace(getPositions=lambda asNumpy=False: Quantity(positions_nm, nanometer))
    capture = RgyrDmaxCapture([1, 3], reportInterval=500)

    capture.report(SimpleNamespace(currentStep=1000), state)

    step, rg, dmax = capture.rows[0]
    assert step == 1000
    assert rg == pytest.approx(25.0)
    assert dmax == pytest.approx(50.0)


def test_write_csv(tmp_path):
    capture = RgyrDmaxCapture([0], reportInterval=500)
    capture.rows = [(500, 12.5, 40.0), (1000, 13.0, 41.5)]
    out = tmp_path / "rgyr_dmax.csv"

    capture.write_csv(str(out))

    assert out.read_text().splitlines() == ["Step,Rgyr_A,Dmax_A", "500,12.5,40.0", "1000,13.0,41.5"]
