"""Prepare noncovalent ligands from job-local SDFs, preserving the bound pose."""

from __future__ import annotations

import re
from pathlib import Path
from typing import TYPE_CHECKING

import numpy as np
from openmm.app import Modeller, element
from openmm.app.topology import Atom, Residue
from openmm.unit import angstroms
from pdbfixer import PDBFixer

from utils.logger import get_logger

if TYPE_CHECKING:
    from openff.toolkit import Molecule

logger = get_logger("local_ligands")


class LigandError(ValueError):
    """The worker surfaces the ERROR line from each OpenMM stage."""

    def __init__(self, message: str):
        super().__init__(message)
        logger.error("Ligand preparation failed: %s", message)


class OfflinePDBFixer(PDBFixer):
    # addMissingHydrogens and formal charge assignment can both request CCD files.
    def _downloadCCDDefinition(self, residueName):
        return None


def local_ligand_files(inputs: dict) -> dict[str, str] | None:
    """Only a missing list allows legacy resolution. Both sources are local files."""
    if "ligands" not in inputs:
        return None
    if not isinstance(inputs["ligands"], list):
        raise LigandError("Expected input.ligands to be a list.")
    files = {}
    for entry in inputs["ligands"]:
        if not isinstance(entry, dict) or entry.get("source") not in ("user", "rcsb"):
            raise LigandError("Each ligand must specify a source of user or rcsb.")
        name, filename = entry.get("resname"), entry.get("sdf_file")
        if not isinstance(name, str) or not re.fullmatch(r"[A-Z0-9]{1,3}", name):
            raise LigandError("Each ligand must have a valid PDB residue name.")
        if name in files:
            raise LigandError(f"Duplicate ligand definition for {name}.")
        if not isinstance(filename, str) or not re.fullmatch(r"[\w.-]+\.sdf", filename, re.IGNORECASE):
            raise LigandError(f"Expected a local SDF filename for {name}.")
        path = Path(inputs["dir"]) / filename
        if path.is_symlink() or not path.is_file():
            raise LigandError(f"Missing local SDF for {name}: {filename}.")
        files[name] = str(path)
    return files


def detach_ligands(fixer: PDBFixer, names: set[str], pdb_text: str) -> Modeller:
    """Keep ligands out of chain repair, nonstandard substitutions and GLYCAM renaming."""
    residues = [r for r in fixer.topology.residues() if r.name in names]
    missing = names - {r.name for r in residues}
    if missing:
        raise LigandError(f"Expected ligand(s) missing from structure: {', '.join(sorted(missing))}.")
    # OpenMM reads CONECT but not LINK. Ignore links to waters and ions already
    # stripped by prep_pdb, such as the Mg coordination of a GDP phosphate.
    lines = pdb_text.splitlines()
    present = {line[17:27] for line in lines if line.startswith(("ATOM  ", "HETATM"))}
    for line in lines:
        if not line.startswith("LINK  "):
            continue
        partners = {line[17:27], line[47:57]}
        if len(partners) == 2 and partners <= present:
            for partner in partners:
                if partner[:3].strip() in names:
                    raise LigandError(f"Covalently bound ligand {partner.strip()} is unsupported.")
    for residue in residues:
        if any(residue.external_bonds()):
            raise LigandError(f"Covalently bound ligand {residue.name} {residue.chain.id}:{residue.id} is unsupported.")
    _check_unrecorded_links(fixer, names)

    ligands = Modeller(fixer.topology, fixer.positions)
    ligands.delete(
        [a for a in fixer.topology.atoms() if a.residue.name not in names or a.element == element.hydrogen]
    )
    polymer = Modeller(fixer.topology, fixer.positions)
    polymer.delete(residues)
    fixer.topology, fixer.positions = polymer.topology, polymer.positions
    return ligands


def _check_unrecorded_links(fixer: PDBFixer, names: set[str]) -> None:
    """When LINK/CONECT are absent, flag heavy-atom contacts at covalent distances."""
    from rdkit import Chem

    table = Chem.GetPeriodicTable()
    atoms = [a for a in fixer.topology.atoms() if a.element and a.element.symbol in
             {"C", "N", "O", "P", "S", "Se", "B", "Si", "F", "Cl", "Br", "I"}]
    xyz = np.asarray(fixer.positions.value_in_unit(angstroms))[[a.index for a in atoms]]
    radii = np.array([table.GetRcovalent(a.element.atomic_number) for a in atoms])
    for i, atom in enumerate(atoms):
        if atom.residue.name not in names:
            continue
        distances = np.linalg.norm(xyz - xyz[i], axis=1)
        for j in np.flatnonzero(distances < radii + radii[i] + 0.15):
            other = atoms[j]
            if other.residue != atom.residue:
                raise LigandError(
                    f"Possible covalent link between {atom.residue.name} {atom.name} and "
                    f"{other.residue.name} {other.name} ({distances[j]:.2f} Å). "
                    "Covalently bound ligands are unsupported."
                )


def _map_pose(residue: Residue, positions, molecule: Molecule, *, include_h: bool) -> dict[int, Atom]:
    """Match element-labelled graphs. Coordinates only establish candidate connectivity."""
    from rdkit import Chem
    from rdkit.Chem import rdDetermineBonds

    atoms = list(residue.atoms())
    sdf_atoms = [a for a in molecule.atoms if include_h or a.atomic_number > 1]
    if len(atoms) != len(sdf_atoms) or any(atom.element is None for atom in atoms):
        raise ValueError(f"expected {len(sdf_atoms)} atoms with known elements, got {len(atoms)}")
    if len({atom.name for atom in atoms}) != len(atoms):
        raise ValueError("atom names must be unique")

    # Both graphs use single bonds since the PDB need not specify bond orders.
    reference = Chem.RWMol()
    indices = {a.molecule_atom_index: reference.AddAtom(Chem.Atom(a.atomic_number)) for a in sdf_atoms}
    for bond in molecule.bonds:
        if bond.atom1_index in indices and bond.atom2_index in indices:
            reference.AddBond(indices[bond.atom1_index], indices[bond.atom2_index], Chem.BondType.SINGLE)

    pose = Chem.RWMol()
    local = {a.index: pose.AddAtom(Chem.Atom(a.element.atomic_number)) for a in atoms}
    existing = [(local[a.index], local[b.index]) for a, b in residue.internal_bonds()]
    if len(existing) == reference.GetNumBonds():
        for i, j in existing:
            pose.AddBond(i, j, Chem.BondType.SINGLE)
    else:
        conformer = Chem.Conformer(len(atoms))
        for i, atom in enumerate(atoms):
            conformer.SetAtomPosition(i, positions[atom.index].value_in_unit(angstroms))
        pose.AddConformer(conformer)
        rdDetermineBonds.DetermineConnectivity(pose)
        if any(pose.GetBondBetweenAtoms(i, j) is None for i, j in existing):
            raise ValueError("CONECT records conflict with the bound pose")

    match = pose.GetSubstructMatch(reference)
    if not match or pose.GetNumBonds() != reference.GetNumBonds():
        raise ValueError("atom elements or connectivity do not match")
    return {index: atoms[match[i]] for index, i in indices.items()}


def prepare_ligand_bonds(
    modeller: Modeller, molecules: dict[str, Molecule], *, include_h: bool = False
) -> list[list[tuple[str, str]] | None]:
    """Restore SDF bonds and specify hydrogens per instance, even with different atom names."""
    variants: list[list[tuple[str, str]] | None] = [None] * modeller.topology.getNumResidues()
    for residue in modeller.topology.residues():
        if residue.name not in molecules:
            continue
        molecule = molecules[residue.name]
        try:
            mapped = _map_pose(residue, modeller.positions, molecule, include_h=include_h)
        except Exception as exc:
            raise LigandError(
                f"Cannot map {residue.name} to {residue.chain.id}:{residue.id}: {exc}"
            ) from exc
        existing = {frozenset(bond) for bond in residue.internal_bonds()}
        hydrogens = []
        used_names = {atom.name for atom in mapped.values()}
        hydrogen_names = (f"H{i}" for i in range(1, 1000) if f"H{i}" not in used_names)
        for bond in molecule.bonds:
            a, b = mapped.get(bond.atom1_index), mapped.get(bond.atom2_index)
            if a is None or b is None:
                parent = a or b
                name = next(hydrogen_names, None)
                if parent is None or name is None:
                    raise LigandError(f"Cannot assign PDB hydrogens for {residue.name}.")
                hydrogens.append((name, parent.name))
            elif frozenset((a, b)) not in existing:
                modeller.topology.addBond(a, b, order=bond.bond_order)
        variants[residue.index] = hydrogens
    return variants
