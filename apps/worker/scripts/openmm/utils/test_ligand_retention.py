"""Contact selection, body membership and restraint persistence across MD restarts."""

import json

import numpy as np
import pytest

pytest.importorskip("openmm")
pytest.importorskip("pdbfixer")

from openmm import Context, CustomBondForce, CustomExternalForce, Platform, System, VerletIntegrator, unit
from openmm.app import Modeller, PDBFile, Topology, element
from utils.ligand_retention import Contact, _assign, _contacts, _polymer_atoms, apply_body_constraints
from utils.local_ligands import LigandError


@pytest.mark.parametrize("first, second, flexible, winner", [
    (2, 0, 0, ""),       # at least three on the same body
    (2, 2, 0, ""),       # contacts on different bodies do not add up
    (3, 0, 3, "A"),      # equal to the flexible count qualifies
    (3, 0, 12, ""),      # predominantly flexible
    (8, 1, 2, "A"),
    (4, 4, 0, "B"),      # closer contact wins
    (3, 5, 4, "B"),
    (0, 0, 1, ""),
])
def test_body_must_meet_both_thresholds(first, second, flexible, winner):
    membership = {}
    contacts = []
    for body, count, distance in [(("rigid", "A"), first, 3.2), (("fixed", "B"), second, 2.9),
                                  (None, flexible, 3.1)]:
        for _ in range(count):
            i = len(contacts) + 1
            contacts.append(Contact(distance, 0, i))
            if body:
                membership[i] = [body]
    result = _assign("GDP A:274", contacts, membership)
    assert result.name == winner
    assert result.kind == {"A": "rigid", "B": "fixed", "": "distance"}[winner]
    assert len(result.restraints) == (0 if winner else len(contacts))


def test_closest_heavy_pair_per_residue_including_terminal_nucleotides():
    topology = Topology()
    chain = topology.addChain("A")
    ligand = topology.addResidue("LIG", chain)
    topology.addAtom("CA", element.carbon, ligand)
    topology.addAtom("H1", element.hydrogen, ligand)
    ala = topology.addResidue("ALA", chain)
    topology.addAtom("CA", element.carbon, ala)
    topology.addAtom("CB", element.carbon, ala)
    topology.addAtom("H", element.hydrogen, ala)
    topology.addAtom("C1'", element.carbon, topology.addResidue("DA", chain))
    topology.addAtom("CA", element.carbon, topology.addResidue("GLY", chain))
    topology.addAtom("O", element.oxygen, topology.addResidue("HOH", chain))
    topology.addAtom("CA", element.calcium, topology.addResidue("CA", chain))
    topology.addAtom("CA", element.carbon, topology.addResidue("LIG", chain))
    xyz = np.zeros((10, 3))
    xyz[:, 0] = [0, 1, 4, 3, 2, 4.5, 4.501, 1, 1, 1]
    polymer = list(_polymer_atoms(topology, {"LIG"}))
    assert _contacts(ligand, xyz, polymer) == [Contact(3, 0, 3), Contact(4.5, 0, 5)]


def test_exact_tie_is_independent_of_body_order():
    pairs = [Contact(3.5, 0, i) for i in range(1, 7)]
    membership = {i: [("rigid", "A" if i <= 3 else "B")] for i in range(1, 7)}
    assert _assign("LIG", pairs, membership).name == "A"
    assert _assign("LIG", pairs[::-1], membership).name == "A"


def pocket(tmp_path):
    topology = Topology()
    chain = topology.addChain("A")
    for i in range(1, 5):
        topology.addAtom("CA", element.carbon, topology.addResidue("ALA", chain, str(i)))
    for i in [5, 6]:
        topology.addAtom("C1", element.carbon, topology.addResidue("LIG", chain, str(i)))
    xyz = np.array([[3, 0, 0], [0, 3, 0], [0, 0, 3], [9, 0, 0], [0, 0, 0], [12, 0, 0]], dtype=float)
    config = {
        "input": {"ligands": [{"resname": "LIG"}]},
        "output": {"output_dir": str(tmp_path), "heat_dir": ".", "min_dir": "."},
        "steps": {"minimization": {"output_pdb": "min.pdb"}},
        "constraints": {"fixed_bodies": [], "rigid_bodies": []},
    }
    return Modeller(topology, xyz * unit.angstroms), config


def build(model, config, restart=False):
    system = System()
    for _ in model.topology.atoms():
        system.addParticle(12)
    apply_body_constraints(system, model, config, restart=restart)
    return system


@pytest.mark.parametrize("kind", ["fixed", "rigid"])
def test_each_copy_is_assigned_independently_even_inside_configured_range(tmp_path, kind):
    model, config = pocket(tmp_path)
    config["constraints"][f"{kind}_bodies"] = [
        {"name": "domain", "segments": [{"chain_id": "A", "residues": {"start": 1, "stop": 6}}]}
    ]
    system = build(model, config)
    a, b = json.loads((tmp_path / "ligand_contacts.json").read_text())
    assert (a["kind"], b["kind"]) == (kind, "distance")
    (force,) = [f for f in system.getForces() if isinstance(f, CustomBondForce)]
    i, j, values = force.getBondParameters(0)
    assert (i, j) == (5, 3)
    assert values[0] == pytest.approx(0.3)
    if kind == "fixed":
        (fixed,) = [f for f in system.getForces() if isinstance(f, CustomExternalForce)]
        assert [fixed.getParticleParameters(i)[0] for i in range(fixed.getNumParticles())] == list(range(5))
        assert fixed.getParticleParameters(0)[1][0] == pytest.approx(0.3)
    else:
        members = {i for c in range(system.getNumConstraints()) for i in system.getConstraintParameters(c)[:2]}
        members.update(i for i in range(6) if system.isVirtualSite(i))
        assert members == set(range(5))


def test_restart_reuses_minimized_anchors_even_when_heated_ligand_has_moved(tmp_path):
    model, config = pocket(tmp_path)
    with (tmp_path / "min.pdb").open("w") as f:
        PDBFile.writeFile(model.topology, model.positions, f, keepIds=True)
    with pytest.raises(LigandError, match="Rerun heating"):
        build(model, config, restart=True)
    build(model, config)
    xyz = np.array(model.positions.value_in_unit(unit.angstroms))
    xyz[5, 0] = 16  # now outside the cutoff
    model.positions = xyz * unit.angstroms
    system = build(model, config, restart=True)
    context = Context(system, VerletIntegrator(0.001), Platform.getPlatformByName("Reference"))

    def energy(x):
        xyz[5, 0] = x
        context.setPositions(xyz * unit.angstroms)
        return context.getState(getEnergy=True).getPotentialEnergy().value_in_unit(unit.kilojoule_per_mole)

    assert energy(12.4) == pytest.approx(0)     # within 0.5 Å of the target
    assert energy(13.5) == pytest.approx(10)    # 1 Å beyond the flat bottom
    assert energy(10.5) == pytest.approx(10)

    model.delete([list(model.topology.atoms())[-1]])
    with pytest.raises(LigandError, match="atom order"):
        build(model, config, restart=True)


@pytest.mark.parametrize("inputs", [{}, {"ligands": []}])
def test_legacy_or_empty_list_needs_no_binding_site_or_restart_files(tmp_path, inputs):
    model, config = pocket(tmp_path)
    config["input"] = inputs
    system = build(model, config, restart=True)
    assert not any(isinstance(f, CustomBondForce) for f in system.getForces())
    assert not list(tmp_path.iterdir())
