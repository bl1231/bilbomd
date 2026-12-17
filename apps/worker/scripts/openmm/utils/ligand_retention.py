"""Assign declared ligands to bodies or restrain them to their minimized pockets."""

from __future__ import annotations

import json
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
from openmm import CustomBondForce, System
from openmm.app import Modeller, Topology
from openmm.app.topology import Atom, Residue
from openmm.unit import angstroms
from utils.fixed_bodies import apply_fixed_body_constraints
from utils.local_ligands import LigandError
from utils.logger import get_logger
from utils.model_prep import read_restart_pdb
from utils.rigid_body import create_rigid_bodies, get_body_atoms

logger = get_logger("ligand_retention")
CONTACT_ANGSTROMS = 4.5
MIN_BODY_RESIDUES = 3
Body = tuple[str, str]  # kind, configured name
Bodies = dict[Body, list[int]]


@dataclass(frozen=True, order=True)
class Contact:
    distance: float  # Å
    ligand_atom: int
    polymer_atom: int


@dataclass
class Assignment:
    ligand: str
    kind: str
    name: str
    # One pair per contacting residue, with its minimized separation in nm.
    restraints: list[tuple[int, int, float]]


def _heavy(residue: Residue) -> list[Atom]:
    return [a for a in residue.atoms() if a.element and a.element.atomic_number > 1]


def _polymer_atoms(topology: Topology, names: set[str]) -> Iterator[Atom]:
    for residue in topology.residues():
        if residue.name in names:
            continue
        atoms = _heavy(residue)
        # Include terminal nucleotides without a backbone phosphate.
        if any(a.element.symbol == "C" and a.name in {"CA", "C1'", "C1*"} for a in atoms):
            yield from atoms


def _contacts(ligand: Residue, xyz: np.ndarray, polymer: list[Atom]) -> list[Contact]:
    """Keep just the closest heavy-atom pair per distinct polymer residue."""
    nearest = {}
    coords = xyz[[a.index for a in polymer]]
    for atom in _heavy(ligand):
        distances = np.linalg.norm(coords - xyz[atom.index], axis=1)
        # Allow round-off in the conversion from OpenMM nanometers.
        for i in np.flatnonzero(distances <= CONTACT_ANGSTROMS + 1e-10):
            partner = polymer[i]
            pair = Contact(float(distances[i]), atom.index, partner.index)
            if partner.residue not in nearest or pair < nearest[partner.residue]:
                nearest[partner.residue] = pair
    return sorted(nearest.values())


def _assign(label: str, contacts: list[Contact], membership: dict[int, list[Body]]) -> Assignment:
    if not contacts:
        raise LigandError(
            f"{label} has no protein or nucleic acid contacts within {CONTACT_ANGSTROMS} Å "
            "after minimization. Check the bound pose."
        )

    by_body = defaultdict(list)
    flexible = 0
    for contact in contacts:
        owners = membership.get(contact.polymer_atom, [])
        if not owners:
            flexible += 1
        for body in owners:
            by_body[body].append(contact.distance)

    # Prefer more residues, then the closest pair. The body key breaks exact
    # ties independently of the order of segments in the config.
    candidates = [
        (-len(distances), min(distances), body)
        for body, distances in by_body.items()
        if len(distances) >= MIN_BODY_RESIDUES and len(distances) >= flexible
    ]
    if candidates:
        _, _, (kind, name) = min(candidates)
        assignment = Assignment(label, kind, name, [])
    else:
        pairs = [(c.ligand_atom, c.polymer_atom, c.distance / 10) for c in contacts]
        assignment = Assignment(label, "distance", "", pairs)
    counts = {f"{kind} {name}": len(ds) for (kind, name), ds in by_body.items()}
    chosen = f"{assignment.kind} {assignment.name}" if candidates else "distance restraints"
    logger.info("%s contacts %s, flexible=%d -> %s", label, counts, flexible, chosen)
    return assignment


def _identity(residue: Residue) -> str:
    return f"{residue.name} {residue.chain.id}:{residue.id}{residue.insertionCode.strip()}"


def _atom_order(topology: Topology):
    # Hydrogen aliases can change on a PDB round trip. Restraints only target
    # heavy atoms, and rigid bodies include all atoms of a residue.
    return [(_identity(a.residue), "H" if a.element and a.element.atomic_number == 1 else a.name)
            for a in topology.atoms()]


def _retain_ligands(system: System, modeller: Modeller, config: dict, bodies: Bodies, restart: bool):
    names = {entry["resname"] for entry in config["input"]["ligands"]}
    ligands = [r for r in modeller.topology.residues() if r.name in names]
    # A broad chain range must not assign ligand copies ahead of the contact rule.
    indices = {a.index for r in ligands for a in r.atoms()}
    for body in list(bodies):
        bodies[body] = [i for i in bodies[body] if i not in indices]
        if not bodies[body]:
            del bodies[body]

    output = config["output"]
    root = Path(output["output_dir"])
    path = root / output["heat_dir"] / "ligand_contacts.json"
    if restart:
        # Rigid virtual sites and the four particles carrying their mass must
        # be identical when the heated positions and velocities are restored.
        pdb_path = root / output["min_dir"] / config["steps"]["minimization"]["output_pdb"]
        reference = read_restart_pdb(str(pdb_path), names)
        if _atom_order(reference.topology) != _atom_order(modeller.topology):
            raise LigandError("Restart atom order differs from the minimized structure.")
        positions = reference.positions
        if not path.exists():
            raise LigandError("Missing ligand_contacts.json from heating. Rerun heating before MD.")
        assignments = [Assignment(**entry) for entry in json.loads(path.read_text())]
        if [a.ligand for a in assignments] != [_identity(r) for r in ligands]:
            raise LigandError("Saved binding sites do not match the heated ligands.")
    else:
        positions = modeller.positions
        xyz = np.asarray(positions.value_in_unit(angstroms))
        polymer = list(_polymer_atoms(modeller.topology, names))
        membership = defaultdict(list)
        for body, members in bodies.items():
            for i in members:
                membership[i].append(body)
        assignments = [_assign(_identity(r), _contacts(r, xyz, polymer), membership) for r in ligands]
        path.write_text(json.dumps([asdict(a) for a in assignments], indent=2) + "\n")

    # Flat-bottom distance restraints allow ±0.5 Å of motion about the
    # minimized distance, then apply a harmonic penalty in kJ/mol/nm².
    force = CustomBondForce("0.5*k_pocket*max(0,abs(r-r0)-0.05)^2")
    force.addGlobalParameter("k_pocket", 2000.0)
    force.addPerBondParameter("r0")
    for ligand, assignment in zip(ligands, assignments):
        if assignment.kind == "distance":
            for i, j, distance in assignment.restraints:
                force.addBond(i, j, [distance])
        else:
            if (assignment.kind, assignment.name) not in bodies:
                raise LigandError(f"Saved body for {assignment.ligand} is missing from the MD configuration.")
            bodies[assignment.kind, assignment.name].extend(a.index for a in ligand.atoms())
    if force.getNumBonds():
        system.addForce(force)
    return positions


def apply_body_constraints(system: System, modeller: Modeller, config: dict, *, restart: bool) -> None:
    """Use the same ligand assignments during heating and every MD trajectory."""
    bodies = {
        (kind, name): atoms
        for kind in ("fixed", "rigid")
        for name, atoms in get_body_atoms(modeller, config["constraints"][f"{kind}_bodies"]).items()
    }
    positions = modeller.positions
    if config["input"].get("ligands"):
        positions = _retain_ligands(system, modeller, config, bodies, restart)

    fixed = [ids for (kind, _), ids in bodies.items() if kind == "fixed"]
    rigid = [ids for (kind, _), ids in bodies.items() if kind == "rigid"]
    apply_fixed_body_constraints(system, positions, fixed)
    create_rigid_bodies(system, positions, rigid)
