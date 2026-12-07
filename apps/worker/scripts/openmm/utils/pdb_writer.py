import os

import numpy as np
from openmm.app import PDBFile
from openmm.unit import Quantity, angstroms


class PositionCapture:
    """
    Captures (step, positions) in memory during MD for post-simulation PDB writing.
    Use instead of PDBFrameWriter to avoid GPU stalls from inline text-format writes
    blocking the trajectory at each report interval.

    Each frame is stored as an (N, 3) float32 array in Angstroms: 12 bytes per
    atom. A list of OpenMM Vec3 objects costs ~170 bytes per atom, which for a
    ~53k-atom system over 600 frames came to ~5 GB per Rg run, and six concurrent
    runs got the worker OOM-killed. float32 loses nothing a PDB keeps (3 decimals
    in Angstroms), and the DCD trajectory is float32 as well.
    """

    def __init__(self, interval: int):
        self._interval = interval
        self.frames: list[tuple[int, np.ndarray]] = []

    def describeNextReport(self, simulation):
        return (self._interval, True, False, False, False)

    def report(self, simulation, state):
        positions = state.getPositions(asNumpy=True).value_in_unit(angstroms)
        self.frames.append((simulation.currentStep, np.asarray(positions, dtype=np.float32)))

    def write_frames(self, topology, directory: str, base_name: str) -> int:
        """Write each captured frame to <directory>/<base_name>_<step>.pdb; return the count."""
        for step, positions in self.frames:
            out_path = os.path.join(directory, f"{base_name}_{int(step):09d}.pdb")
            with open(out_path, "w", encoding="utf-8") as fh:
                PDBFile.writeFile(topology, Quantity(positions, angstroms), fh, keepIds=True)
        return len(self.frames)


class PDBFrameWriter:
    """
    Write a single-model PDB to an individual file every report interval.
    Filenames are of the form: <base>_<step>.pdb
    """

    def __init__(self, directory: str, base_name: str, reportInterval: int = 10):
        self._reportInterval = int(reportInterval)
        self._dir = directory
        self._base = base_name
        self._count = 0
        os.makedirs(self._dir, exist_ok=True)

    def describeNextReport(self, simulation):
        # (steps, positions, velocities, forces, energies)
        return (self._reportInterval, True, False, False, False)

    def report(self, simulation, state):
        # Try to get the actual MD step from the State if available.
        step = None
        try:
            step = state.getStepCount()
        except Exception:
            pass
        if step is None:
            # Fallback: compute from count * interval; increment afterwards.
            step = (self._count + 1) * self._reportInterval
        fname = f"{self._base}_{int(step):09d}.pdb"
        out_path = os.path.join(self._dir, fname)
        with open(out_path, "w", encoding="utf-8") as fh:
            PDBFile.writeFile(simulation.topology, state.getPositions(), fh, keepIds=True)
        self._count += 1
