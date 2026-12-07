import os

import numpy as np
from openmm.app import PDBFile
from openmm.unit import Quantity, angstroms


class PositionCapture:
    """
    Captures positions during MD and writes them as PDB files afterwards.
    Use instead of PDBFrameWriter to avoid GPU stalls from inline text-format writes
    blocking the trajectory at each report interval.

    Frames are spooled to a binary file as raw (N, 3) float32 arrays in
    Angstroms, so memory stays flat however many frames a run produces.
    Holding them in memory as lists of OpenMM Vec3 objects (~170 bytes per atom)
    came to ~5 GB per Rg run for a ~53k-atom system over 600 frames, and six
    concurrent runs got the worker OOM-killed. A binary write per report costs
    about what DCDReporter already does; it was formatting PDB text that stalled
    the GPU. float32 loses nothing a PDB keeps (3 decimals in Angstroms), and the
    DCD trajectory is float32 as well.

    Call write_frames() after the simulation, and discard() in a finally block
    so a failed run doesn't leave the spool file behind.
    """

    def __init__(self, interval: int, spool_path: str):
        self._interval = interval
        self.spool_path = spool_path
        self._spool = open(spool_path, "wb")
        self._n_atoms: int | None = None
        self.steps: list[int] = []

    def describeNextReport(self, simulation):
        return (self._interval, True, False, False, False)

    def report(self, simulation, state):
        positions = np.asarray(
            state.getPositions(asNumpy=True).value_in_unit(angstroms), dtype=np.float32
        )
        if self._n_atoms is None:
            self._n_atoms = positions.shape[0]
        elif positions.shape[0] != self._n_atoms:
            raise ValueError(f"atom count changed from {self._n_atoms} to {positions.shape[0]}")
        self._spool.write(np.ascontiguousarray(positions).tobytes())
        self.steps.append(simulation.currentStep)

    def frames(self):
        """Yield (step, (N, 3) float32 Angstrom array), reading one frame at a time."""
        self._close()
        if not self.steps:
            return
        data = np.memmap(
            self.spool_path, dtype=np.float32, mode="r", shape=(len(self.steps), self._n_atoms, 3)
        )
        try:
            for step, positions in zip(self.steps, data):
                yield step, positions
        finally:
            del data

    def write_frames(self, topology, directory: str, base_name: str) -> int:
        """Write each captured frame to <directory>/<base_name>_<step>.pdb; return the count."""
        for step, positions in self.frames():
            out_path = os.path.join(directory, f"{base_name}_{int(step):09d}.pdb")
            with open(out_path, "w", encoding="utf-8") as fh:
                PDBFile.writeFile(topology, Quantity(positions, angstroms), fh, keepIds=True)
        return len(self.steps)

    def discard(self) -> None:
        """Close and delete the spool file. Safe to call more than once."""
        self._close()
        try:
            os.remove(self.spool_path)
        except FileNotFoundError:
            pass

    def _close(self) -> None:
        if not self._spool.closed:
            self._spool.close()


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
