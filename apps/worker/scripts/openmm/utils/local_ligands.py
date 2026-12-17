"""Prepare noncovalent ligands from job-local SDFs, preserving the bound pose."""

from __future__ import annotations

import re
from itertools import product
from pathlib import Path
from string import ascii_uppercase, digits
from typing import TYPE_CHECKING

import numpy as np
from openmm.app import Modeller, Topology, element
from openmm.app.topology import Atom, Residue
from openmm.unit import angstroms
from pdbfixer import PDBFixer

from utils.logger import get_logger

if TYPE_CHECKING:
    from openff.toolkit import Molecule

logger = get_logger("local_ligands")
_OBSTACLE = "__ligand__"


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
    forcefield = inputs.get("forcefield", [])
    uses_charmm36 = any(Path(xml).name.lower().startswith("charmm36") for xml in forcefield)
    if not forcefield:
        uses_charmm36 = inputs.get("has_charmm36_residues") and not inputs.get("has_carbohydrates")
    if inputs["ligands"] and uses_charmm36:
        raise LigandError(
            "CHARMM36 backbone parameters cannot be combined with GAFF2 ligands "
            "because their 1-4 scaling differs. Use an Amber-compatible model. "
            "A built-in template with the same name may have different chemistry."
        )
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


def mask_ligand_names(pdb_text: str, names: set[str]) -> tuple[str, dict[str, str]]:
    """Shield declared residues from both CHARMM normalization and OpenMM's PDB aliases."""
    if not names:
        return pdb_text, {}
    lines = pdb_text.splitlines(keepends=True)
    records = ("ATOM  ", "HETATM")
    used = {line[17:20] for line in lines if line.startswith(records)}
    codes = ("~" + a + b for a, b in product(ascii_uppercase + digits, repeat=2))
    free = (code for code in codes if code not in used)
    masks = dict(zip(sorted(names), free))
    if len(masks) != len(names):
        raise LigandError("Too many distinct ligand names for the PDB reader.")
    for i, line in enumerate(lines):
        if line.startswith(records) and (mask := masks.get(line[17:20].strip())):
            lines[i] = line[:17] + mask + line[20:]
    return "".join(lines), {mask: name for name, mask in masks.items()}


def restore_ligand_names(topology: Topology, originals: dict[str, str]) -> None:
    for residue in topology.residues():
        if residue.name in originals:
            residue.name = originals[residue.name]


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
        first, second = line[17:27], line[47:57]
        if first not in present or second not in present:
            continue
        # A blank symmetry field denotes the identity operator (1_555).
        sym1, sym2 = (field.strip().replace("_", "").lstrip("0") or "1555"
                      for field in (line[59:65], line[66:72]))
        if first == second and sym1 == sym2:
            continue
        for partner in (first, second):
            if partner[:3].strip() in names:
                raise LigandError(f"Covalently bound ligand {partner.strip()} is unsupported.")
    for residue in residues:
        if any(residue.external_bonds()):
            raise LigandError(f"Covalently bound ligand {residue.name} {residue.chain.id}:{residue.id} is unsupported.")
    check_ligand_contacts(fixer, names)

    ligands = Modeller(fixer.topology, fixer.positions)
    ligands.delete(
        [a for a in fixer.topology.atoms() if a.residue.name not in names or a.element == element.hydrogen]
    )
    polymer = Modeller(fixer.topology, fixer.positions)
    polymer.delete(residues)
    fixer.topology, fixer.positions = polymer.topology, polymer.positions
    return ligands


def repair_missing_atoms(fixer: PDBFixer, ligands: Modeller | None) -> None:
    """Expose fixed ligand heavy atoms to PDBFixer's steric repulsion during repair."""
    if ligands is not None:
        # An unknown chain is excluded from templates, but addMissingAtoms()
        # includes its heavy atoms as massless particles. Append it after
        # sequence alignment so the polymer chain indices stay unchanged.
        chain = fixer.topology.addChain()
        for residue in ligands.topology.residues():
            obstacle = fixer.topology.addResidue(_OBSTACLE, chain)
            for atom in residue.atoms():
                fixer.topology.addAtom(atom.name, atom.element, obstacle)
                fixer.positions.append(ligands.positions[atom.index])
    fixer.findMissingAtoms()
    fixer.addMissingAtoms()
    if ligands is not None:
        # Repair can replace the entire topology, including the obstacle chain.
        repaired = Modeller(fixer.topology, fixer.positions)
        repaired.delete([res for res in fixer.topology.residues() if res.name == _OBSTACLE])
        fixer.topology, fixer.positions = repaired.topology, repaired.positions


def check_ligand_contacts(model: PDBFixer | Modeller, names: set[str], *, after_repair: bool = False) -> None:
    """Report close contacts separately from explicit LINK/CONECT evidence."""
    from rdkit import Chem

    def label(a: Atom) -> str:
        r = a.residue
        return f"{r.name} {r.chain.id}:{r.id} {a.name}"

    table = Chem.GetPeriodicTable()
    elements = {"C", "N", "O", "P", "S", "Se", "B", "Si", "F", "Cl", "Br", "I"}
    atoms = [a for a in model.topology.atoms() if a.element and a.element.symbol in elements]
    xyz = np.asarray(model.positions.value_in_unit(angstroms))[[a.index for a in atoms]]
    radii = np.array([table.GetRcovalent(a.element.atomic_number) for a in atoms])
    for i, atom in enumerate(atoms):
        if atom.residue.name not in names:
            continue
        distances = np.linalg.norm(xyz - xyz[i], axis=1)
        cutoff = 1.5 if after_repair else radii + radii[i] + 0.15
        for j in np.flatnonzero(distances < cutoff):
            other = atoms[j]
            if other.residue != atom.residue:
                problem = "Binding-site clash after repair" if after_repair else "Close contact"
                raise LigandError(
                    f"{problem} between {label(atom)} and {label(other)} ({distances[j]:.2f} Å). "
                    "Check for an unrecorded covalent link or relax the clashing input pose."
                )


def _choose_mapping(sdf, heavy: list[int], pose, xyz: np.ndarray, matches, include_h: bool) -> dict[int, int]:
    """Resolve chemical assignments, ignoring permutations of equivalent atoms."""
    from rdkit import Chem

    # Canonical ranks use the actual aromaticity, bond orders, charges and
    # hydrogens of the SDF. The connectivity query alone loses all of these.
    ranks = Chem.CanonicalRankAtoms(sdf, breakTies=False, includeAtomMaps=False)
    sdf_h = {i: [a.GetIdx() for a in sdf.GetAtomWithIdx(i).GetNeighbors()
                 if a.GetAtomicNum() == 1] for i in heavy}
    pose_h = {a.GetIdx(): [n.GetIdx() for n in a.GetNeighbors() if n.GetAtomicNum() == 1]
              for a in pose.GetAtoms() if a.GetAtomicNum() != 1}
    if include_h and any(a.GetDegree() != 1 for a in pose.GetAtoms() if a.GetAtomicNum() == 1):
        raise ValueError("restart hydrogens must each have one parent")

    assignments = {}
    for match in matches:
        mapping = dict(zip(heavy, match))
        if include_h and any(len(sdf_h[i]) != len(pose_h[j]) for i, j in mapping.items()):
            continue
        key = tuple(sorted((j, ranks[i]) for i, j in mapping.items()))
        assignments.setdefault(key, mapping)
    if not assignments:
        raise ValueError("atom elements, connectivity or hydrogen counts do not match")

    if len(assignments) == 1:
        mapping = next(iter(assignments.values()))
    else:
        # Higher bond orders give shorter bonds between the same elements.
        # Only edges whose order changes across the graph automorphisms affect
        # the ranking. Never infer valences on a pose missing its hydrogens.
        multiple = [(b.GetBeginAtomIdx(), b.GetEndAtomIdx(), b.GetBondTypeAsDouble() - 1)
                    for b in sdf.GetBonds() if b.GetBondTypeAsDouble() > 1]

        def score(candidate):
            return sum(weight * np.linalg.norm(xyz[candidate[i]] - xyz[candidate[j]])
                       for i, j, weight in multiple)

        ordered = sorted(assignments.values(), key=score)
        mapping = ordered[0]
        # OpenMM matches templates by connectivity including H, so it cannot
        # enforce two different GAFF2 assignments with the same H pattern.
        def hydrogen_pattern(candidate):
            return {j: len(sdf_h[i]) for i, j in candidate.items()}

        pattern = hydrogen_pattern(mapping)
        # Differences below the PDB coordinate precision are ties.
        if (score(ordered[1]) - score(mapping) < 0.001 or
                any(hydrogen_pattern(other) == pattern for other in ordered[1:])):
            raise ValueError("ambiguous atom mapping: cannot uniquely assign ligand chemistry")

    # Match restart H atoms by parent rather than name. Enumerating all
    # permutations of equivalent hydrogens quickly becomes intractable.
    if include_h:
        for i in heavy:
            mapping.update(zip(sdf_h[i], pose_h[mapping[i]]))
    return mapping


def _map_pose(residue: Residue, positions, molecule: Molecule, *, include_h: bool) -> dict[int, Atom]:
    """Find heavy-atom correspondences, then check the full SDF chemistry."""
    from rdkit import Chem
    from rdkit.Chem import rdDetermineBonds

    atoms = list(residue.atoms())
    sdf = molecule.to_rdkit()
    heavy = [a.GetIdx() for a in sdf.GetAtoms() if a.GetAtomicNum() > 1]
    expected = sdf.GetNumAtoms() if include_h else len(heavy)
    if len(atoms) != expected or any(atom.element is None for atom in atoms):
        raise ValueError(f"expected {expected} atoms with known elements, got {len(atoms)}")
    if len({atom.name for atom in atoms}) != len(atoms):
        raise ValueError("atom names must be unique")

    # Search by connectivity first, since PDB records need not give bond orders.
    reference = Chem.RWMol()
    indices = {i: reference.AddAtom(Chem.Atom(sdf.GetAtomWithIdx(i).GetAtomicNum())) for i in heavy}
    for bond in molecule.bonds:
        if bond.atom1_index in indices and bond.atom2_index in indices:
            reference.AddBond(indices[bond.atom1_index], indices[bond.atom2_index], Chem.BondType.SINGLE)

    pose = Chem.RWMol()
    xyz = np.array([positions[a.index].value_in_unit(angstroms) for a in atoms])
    if not np.isfinite(xyz).all():
        raise ValueError("non-finite ligand coordinates")
    local = {a.index: pose.AddAtom(Chem.Atom(a.element.atomic_number)) for a in atoms}
    existing = [(local[a.index], local[b.index]) for a, b in residue.internal_bonds()]
    expected_bonds = sdf.GetNumBonds() if include_h else reference.GetNumBonds()
    if len(existing) == expected_bonds:
        for i, j in existing:
            pose.AddBond(i, j, Chem.BondType.SINGLE)
    else:
        conformer = Chem.Conformer(len(atoms))
        for i, point in enumerate(xyz):
            conformer.SetAtomPosition(i, point)
        pose.AddConformer(conformer)
        rdDetermineBonds.DetermineConnectivity(pose)
        if any(pose.GetBondBetweenAtoms(i, j) is None for i, j in existing):
            raise ValueError("CONECT records conflict with the bound pose")

    if pose.GetNumBonds() != expected_bonds:
        raise ValueError("atom elements or connectivity do not match")
    # Never pick a winner from a truncated set of candidates.
    limit = 1024
    matches = pose.GetSubstructMatches(reference, uniquify=False, maxMatches=limit + 1)
    if len(matches) > limit:
        raise ValueError("ambiguous atom mapping: too many possible assignments")
    mapped = _choose_mapping(sdf, heavy, pose, xyz, matches, include_h)
    return {i: atoms[j] for i, j in mapped.items()}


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
