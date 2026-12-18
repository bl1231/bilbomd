"""Offline OpenMM ligand preparation. Generate SDFs in the job directory for each test."""

import json
import runpy
import subprocess
import sys
from collections import Counter
from io import StringIO
from pathlib import Path

import pytest

pytest.importorskip("openmm")
pytest.importorskip("pdbfixer")

import numpy as np
import yaml
from openmm.app import ForceField, Modeller, PDBFile, PDBxFile
from openmm.unit import angstroms
from rdkit import Chem
from rdkit.Chem import AllChem

from utils.local_ligands import (
    LigandError, OfflinePDBFixer, detach_ligands, local_ligand_files, prepare_ligand_bonds,
)
from utils.model_prep import (
    _load_sdf_molecule, load_restart_modeller, prepare_modeller, register_ligand_templates_for_topology,
)

HERE = Path(__file__).parent
FORCEFIELD = ["amber19-all.xml", "implicit/gbn2.xml"]
GDP = "Nc1nc2c(ncn2[C@@H]2O[C@H](CO[P@](=O)(O)OP(=O)(O)O)[C@@H](O)[C@H]2O)c(=O)[nH]1"
PEPTIDE = """ATOM      1  N   GLY A   1      14.080  10.529  12.509  1.00  0.00           N
ATOM      2  CA  GLY A   1      14.044  11.615  13.423  1.00  0.00           C
ATOM      3  C   GLY A   1      13.722  12.849  12.671  1.00  0.00           C
ATOM      4  O   GLY A   1      14.359  13.119  11.662  1.00  0.00           O
ATOM      5  N   GLY A   2      12.711  13.578  13.093  1.00  0.00           N
ATOM      6  CA  GLY A   2      12.439  14.794  12.359  1.00  0.00           C
ATOM      7  C   GLY A   2      12.987  16.044  13.034  1.00  0.00           C
ATOM      8  O   GLY A   2      13.028  16.168  14.265  1.00  0.00           O
TER
"""


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    # PDBFixer catches download exceptions, so check attempts after the test.
    calls = []

    def unexpected_lookup(url, *args, **kwargs):
        calls.append(url)
        raise OSError("offline")

    monkeypatch.setattr("pdbfixer.pdbfixer.urlopen", unexpected_lookup)
    monkeypatch.setattr("urllib.request.urlretrieve", unexpected_lookup)
    yield
    assert calls == []


def ligand(tmp_path, name="LIG", smiles="CCO", number=10):
    molecule = Chem.AddHs(Chem.MolFromSmiles(smiles))
    assert AllChem.EmbedMolecule(molecule, randomSeed=12) == 0
    with Chem.SDWriter(str(tmp_path / f"{name}.sdf")) as writer:
        writer.write(molecule)
    # Reverse atom order and translate the bound pose away from the SDF coordinates.
    pose = Chem.RemoveHs(molecule)
    pose = Chem.RenumberAtoms(pose, list(reversed(range(pose.GetNumAtoms()))))
    for i, atom in enumerate(pose.GetAtoms()):
        conf = pose.GetConformer()
        point = conf.GetAtomPosition(i)
        point.x += number
        conf.SetAtomPosition(i, point)
        atom.SetMonomerInfo(
            Chem.AtomPDBResidueInfo(
                f"{atom.GetSymbol()}{i:<3}",
                residueName=name,
                residueNumber=number,
                chainId="B",
                isHeteroAtom=True,
            )
        )
    return Chem.MolToPDBBlock(pose)


def without_bonds(pdb):
    return "".join(line for line in pdb.splitlines(keepends=True) if line.startswith("HETATM"))


def entry(name="LIG", source="user"):
    return {"resname": name, "sdf_file": f"{name}.sdf", "source": source}


def prepare(tmp_path, pdb, names, **options):
    path = tmp_path / "input.pdb"
    path.write_text(PEPTIDE + pdb)
    inputs = {"dir": str(tmp_path), "ligands": [entry(n) for n in names], **options}
    return prepare_modeller(str(path), {"input": inputs}, ForceField(*FORCEFIELD))


@pytest.mark.parametrize("invalid", [
    None, "LIG", ["LIG"], [entry("../")], [entry(source="web")],
    [{**entry(), "sdf_file": "../LIG.sdf"}], [entry(), entry()],
])
def test_invalid_opt_in_cannot_fall_back_to_lookups(tmp_path, invalid):
    (tmp_path / "LIG.sdf").touch()
    with pytest.raises(LigandError):
        local_ligand_files({"dir": str(tmp_path), "ligands": invalid})


def test_legacy_job_still_uses_download_fallback(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(
        "utils.model_prep._find_organic_ligand_sdfs", lambda directory, names: calls.append(names) or {}
    )
    topology = PDBFile(StringIO(ligand(tmp_path))).topology
    register_ligand_templates_for_topology(topology, ForceField(), str(tmp_path))
    assert calls == [["LIG"]]


def test_empty_list_rejects_undeclared_organic_ligand(tmp_path):
    with pytest.raises(LigandError, match="Missing local ligand definition for LIG"):
        prepare(tmp_path, without_bonds(ligand(tmp_path)), [])


@pytest.mark.parametrize("failure", ["missing", "invalid", "multiple", "gaff"])
def test_local_sdf_failures_are_fatal(tmp_path, monkeypatch, failure):
    pdb = without_bonds(ligand(tmp_path))
    sdf = tmp_path / "LIG.sdf"
    if failure == "missing":
        sdf.unlink()
    elif failure == "invalid":
        sdf.write_text("invalid")
    elif failure == "multiple":
        sdf.write_text(sdf.read_text() * 2)
    else:

        def fail(*args):
            raise RuntimeError("antechamber failed")

        monkeypatch.setattr(
            "openmmforcefields.generators.GAFFTemplateGenerator.generate_residue_template", fail
        )
    expected = "Missing local SDF for LIG" if failure == "missing" else "Cannot prepare cofactor LIG"
    with pytest.raises((LigandError, RuntimeError), match=expected):
        prepare(tmp_path, pdb, ["LIG"])


def test_user_ligand_keeps_each_pose_without_ccd_or_conect(tmp_path):
    first = without_bonds(ligand(tmp_path))
    second = without_bonds(ligand(tmp_path, number=20)).replace("C1 ", "CX ")
    model = prepare(tmp_path, first + second, ["LIG"], has_carbohydrates=True)
    copies = [r for r in model.topology.residues() if r.name == "LIG"]
    assert [r.id for r in copies] == ["10", "20"]
    for residue in copies:
        assert len(list(residue.internal_bonds())) == 8
    expected = PDBFile(StringIO(first + second))
    heavy = [a for r in copies for a in r.atoms() if a.element.symbol != "H"]
    actual = [model.positions[a.index].value_in_unit(angstroms) for a in heavy]
    np.testing.assert_allclose(actual, expected.positions.value_in_unit(angstroms))


def test_rejects_a_mismatched_second_copy_with_the_same_elements(tmp_path):
    second = without_bonds(ligand(tmp_path, smiles="COC", number=20))
    first = without_bonds(ligand(tmp_path))
    with pytest.raises(LigandError, match="LIG to B:20"):
        prepare(tmp_path, first + second, ["LIG"])


def test_missing_ligand_and_covalent_links_fail(tmp_path):
    (tmp_path / "GDP.sdf").touch()
    with pytest.raises(LigandError, match="missing from structure: GDP"):
        prepare(tmp_path, "", ["GDP"])
    pdb = without_bonds(ligand(tmp_path)).replace("HETATM    1", "HETATM   11")
    with pytest.raises(LigandError, match="Covalently bound ligand LIG"):
        prepare(tmp_path, pdb + "CONECT   11    6\n", ["LIG"])
    link = "LINK         CA  GLY A   2                 O0  LIG B  10 \n"
    with pytest.raises(LigandError, match="Covalently bound ligand LIG"):
        prepare(tmp_path, link + pdb, ["LIG"])
    # A contact at C-O bond distance when connectivity records are absent.
    near_ca = pdb[:30] + "  10.999  14.794  12.359" + pdb[54:]
    with pytest.raises(LigandError, match="Close contact.*LIG B:10 O0.*GLY A:2 CA.*relax"):
        prepare(tmp_path, near_ca, ["LIG"])


@pytest.mark.parametrize("sym1,sym2", [("1555", "2555"), ("1555", "1655"), ("", "2555")])
def test_link_to_symmetry_copy_is_external(tmp_path, sym1, sym2):
    pdb = without_bonds(ligand(tmp_path))
    link = "LINK         O0  LIG B  10                 C1  LIG B  10 ".ljust(59)
    fixer = OfflinePDBFixer(pdbfile=StringIO(PEPTIDE + pdb))
    with pytest.raises(LigandError, match="Covalently bound ligand LIG"):
        detach_ligands(fixer, {"LIG"}, f"{link}{sym1:>6} {sym2:>6}\n{pdb}")
    # A missing identity operator is equivalent to 1555.
    detach_ligands(fixer, {"LIG"}, f"{link}{'':>6} {'1555':>6}\n{pdb}")


@pytest.mark.parametrize("name", ["GDP", "LIG"])
def test_charmm36_rejected_before_native_template_or_gaff_lookup(tmp_path, name):
    inputs = {"dir": str(tmp_path), "ligands": [entry(name)], "forcefield": ["charmm36_2024.xml"]}
    with pytest.raises(LigandError, match="CHARMM36.*GAFF2.*1-4 scaling"):
        local_ligand_files(inputs)
    assert local_ligand_files({**inputs, "ligands": []}) == {}


@pytest.mark.parametrize("glycam", [False, True])
def test_repair_sees_ligand_as_fixed_atoms_and_reports_a_rebuilt_clash(tmp_path, monkeypatch, glycam):
    pose = without_bonds(ligand(tmp_path))
    path = tmp_path / "input.pdb"
    # Change GLY to ALA to force PDBFixer to rebuild the missing CB.
    path.write_text(PEPTIDE.replace("GLY A   1", "ALA A   1") + pose)
    original_repair = OfflinePDBFixer.addMissingAtoms
    expected = PDBFile(StringIO(pose)).positions.value_in_unit(angstroms)

    def repair_with_clash(fixer):
        obstacles = [a for a in fixer.topology.atoms() if a.residue.name not in {"ALA", "GLY"}]
        actual = [fixer.positions[a.index].value_in_unit(angstroms) for a in obstacles]
        np.testing.assert_allclose(actual, expected)
        original_repair(fixer)
        cb = next(a for a in fixer.topology.atoms() if a.name == "CB")
        # Simulate a repair that still overlaps the pocket despite repulsion.
        fixer.positions[cb.index] = PDBFile(StringIO(pose)).positions[0]

    monkeypatch.setattr(OfflinePDBFixer, "addMissingAtoms", repair_with_clash)
    inputs = {"dir": str(tmp_path), "ligands": [entry()], "has_carbohydrates": glycam}
    with pytest.raises(LigandError, match="Binding-site clash after repair.*LIG B:10.*ALA A:1 CB"):
        prepare_modeller(str(path), {"input": inputs}, ForceField(*FORCEFIELD))


@pytest.mark.parametrize("name", ["ADE", "GUA", "CYT"])
def test_ligand_alias_and_restart_hydrogens(tmp_path, name):
    model = prepare(tmp_path, without_bonds(ligand(tmp_path, name)), [name])
    (residue,) = [r for r in model.topology.residues() if r.name == name]
    hydrogen = next(a for a in residue.atoms() if a.element.symbol == "H")
    hydrogen.name = "HX"
    inputs = {"dir": str(tmp_path), "ligands": [entry(name)]}
    path = tmp_path / "restart.pdb"

    def restart():
        with path.open("w") as out:
            PDBFile.writeFile(model.topology, model.positions, out, keepIds=True)
        return load_restart_modeller(str(path), ForceField(*FORCEFIELD), inputs)

    restored = restart()
    (copy,) = [r for r in restored.topology.residues() if r.name == name]
    assert [a.name for a in copy.atoms()] == [a.name for a in residue.atoms()]
    assert len(list(copy.internal_bonds())) == 8
    model.delete([hydrogen])
    with pytest.raises(LigandError, match=f"Cannot map {name}.*expected 9 atoms.*got 8"):
        restart()


@pytest.mark.parametrize("smiles", ["OC(c1ccccc1)C1CCCCC1", "CCN(CC)CCOC(=O)C(O)(c1ccccc1)C1CCCCC1"])
@pytest.mark.parametrize("conect", [True, False])
def test_atom_order_cannot_swap_phenyl_and_cyclohexyl_hydrogens(tmp_path, smiles, conect):
    pdb = ligand(tmp_path, smiles=smiles)
    molecule = _load_sdf_molecule(str(tmp_path / "LIG.sdf"), strict=True)
    records = without_bonds(pdb).splitlines(keepends=True)
    bonds = "".join(l for l in pdb.splitlines(keepends=True) if l.startswith("CONECT")) if conect else ""
    # ligand() reverses the SDF heavy atoms before assigning the pose names.
    original = list(reversed(Chem.MolFromSmiles(smiles).GetAtoms()))
    expected = Counter({f"{a.GetSymbol()}{i}": a.GetTotalNumHs() for i, a in enumerate(original)})
    rng = np.random.default_rng(42)
    for _ in range(12):
        rng.shuffle(records)
        pose = PDBFile(StringIO("".join(records) + bonds))
        model = Modeller(pose.topology, pose.positions)
        (hydrogens,) = prepare_ligand_bonds(model, {"LIG": molecule})
        assert Counter(parent for _, parent in hydrogens) == expected


def test_indistinguishable_carboxyl_oxygens_are_not_assigned_arbitrarily(tmp_path):
    pdb = ligand(tmp_path, smiles="OC=O")
    molecule = _load_sdf_molecule(str(tmp_path / "LIG.sdf"), strict=True)
    pose = PDBFile(StringIO(pdb))
    model = Modeller(pose.topology, pose.positions)
    model.positions = np.array([[1.25, 0, 0], [0, 0, 0], [0, 1.25, 0]]) * angstroms
    with pytest.raises(LigandError, match="ambiguous atom mapping"):
        prepare_ligand_bonds(model, {"LIG": molecule})


def place_gdp_by_peptide(path):
    # Two glycines have no real binding pocket. Translate the minimized GDP
    # intact to a reproducible 3.5 Å contact before testing heat and MD.
    pdb = PDBFile(str(path))
    xyz = np.array(pdb.positions.value_in_unit(angstroms))
    ligand = [a.index for a in pdb.topology.atoms() if a.residue.name == "GDP"]
    heavy = [a for a in pdb.topology.atoms() if a.element.symbol != "H"]
    high = max((a.index for a in heavy if a.index in ligand), key=lambda i: xyz[i, 1])
    low = min((a.index for a in heavy if a.index not in ligand), key=lambda i: xyz[i, 1])
    xyz[ligand] += xyz[low] - xyz[high] - [0, 3.5, 0]
    with path.open("w") as stream:
        PDBFile.writeFile(pdb.topology, xyz * angstroms, stream, keepIds=True)


@pytest.mark.parametrize("source", ["pdb", "no_conect", "mmcif", "unbound"])
def test_gdp_through_openmm_stages(tmp_path, monkeypatch, source):
    pdb = ligand(tmp_path, "GDP", GDP)
    # Write the complex with distinct atom serials before format conversion.
    peptide = PDBFile(StringIO(PEPTIDE))
    model = Modeller(peptide.topology, peptide.positions)
    gdp = PDBFile(StringIO(pdb))
    model.add(gdp.topology, gdp.positions)
    path = tmp_path / "input.pdb"
    if source == "mmcif":
        # The worker image installs Biopython in its base environment.
        python = Path("/opt/envs/base/bin/python")
        if not python.exists():
            pytest.importorskip("Bio")
            python = Path(sys.executable)
        cif = tmp_path / "input.cif"
        with cif.open("w") as stream:
            PDBxFile.writeFile(model.topology, model.positions, stream, keepIds=True)
        subprocess.run([python, HERE.parent / "cif_to_pdb.py", cif, path, "GDP"], check=True)
        assert "CONECT" not in path.read_text()
    elif source == "no_conect":
        path.write_text(PEPTIDE + without_bonds(pdb))
    else:
        with path.open("w") as stream:
            PDBFile.writeFile(model.topology, model.positions, stream, keepIds=True)
        assert "CONECT" in path.read_text()

    config = {
        "input": {
            "dir": str(tmp_path),
            "pdb_file": path.name,
            "forcefield": FORCEFIELD,
            "ligands": [entry("GDP", source="rcsb" if source == "pdb" else "user")],
        },
        "output": {"output_dir": str(tmp_path), "min_dir": "min", "heat_dir": "heat", "md_dir": "md"},
        "constraints": {"fixed_bodies": [], "rigid_bodies": []},
        "steps": {
            "minimization": {"output_pdb": "min.pdb"},
            "heating": {
                "output_pdb": "heat.pdb",
                "output_restart": "heat.xml",
                "parameters": {"start_temp": 300, "final_temp": 600, "nsteps": 2, "timestep": 0.001},
            },
            "md": {
                "output_pdb": "md.pdb",
                "output_restart": "md.xml",
                "output_dcd": "md.dcd",
                "parameters": {"nsteps": 4, "timestep": 0.001},
                "pdb_report_interval": 2,
                "rgyr": {"rg_sets": [[2]], "k_rg": 10, "report_interval": 2, "filename": "rg.csv"},
            },
        },
    }
    cfg = tmp_path / "config.yaml"
    cfg.write_text(yaml.safe_dump(config))
    monkeypatch.delenv("OMM_RG", raising=False)
    monkeypatch.setenv("SLURM_PROCID", "0")
    expected = {frozenset((a.name, b.name)) for a, b in gdp.topology.bonds()}
    initial_bonds = None
    for stage, output in [("minimize", "min/min.pdb"), ("heat", "heat/heat.pdb"), ("md", "md/rg_2/md.pdb")]:
        script = str(HERE / f"{stage}.py")
        monkeypatch.setattr(sys, "argv", [script, str(cfg)])
        if source == "unbound" and stage == "heat":
            with pytest.raises(LigandError, match="GDP B:10 has no .*contacts within 4.5 Å"):
                runpy.run_path(script, run_name="__main__")
            return
        runpy.run_path(script, run_name="__main__")
        result = tmp_path / output
        bonds = assert_gdp_geometry(result, expected)
        if initial_bonds is None:
            initial_bonds = bonds
        assert bonds == initial_bonds
        if stage == "minimize" and source != "unbound":
            place_gdp_by_peptide(result)
        if source == "no_conect" and stage != "md":
            # Exercise SDF bond recovery on both restarts, preserving atom order.
            lines = result.read_text().splitlines(keepends=True)
            result.write_text("".join(line for line in lines if not line.startswith("CONECT")))

    (site,) = json.loads((tmp_path / "heat/ligand_contacts.json").read_text())
    assert site["kind"] == "distance"
    assert site["restraints"]
    frames = sorted((tmp_path / "md/rg_2").glob("md_*.pdb"))
    assert len(frames) == 2
    for frame in frames:
        assert assert_gdp_geometry(frame, expected) == initial_bonds
        xyz = np.array(PDBFile(str(frame)).positions.value_in_unit(angstroms))
        for i, j, target_nm in site["restraints"]:
            assert abs(np.linalg.norm(xyz[i] - xyz[j]) - 10 * target_nm) < 1.0


def assert_gdp_geometry(path, expected_heavy_bonds):
    structure = PDBFile(str(path))
    xyz = np.array(structure.positions.value_in_unit(angstroms))
    assert np.isfinite(xyz).all()
    (residue,) = [r for r in structure.topology.residues() if r.name == "GDP"]
    assert len({a.name for a in residue.atoms()}) == 43
    assert not list(residue.external_bonds())
    bonds = set()
    for a, b in residue.internal_bonds():
        distance = np.linalg.norm(xyz[a.index] - xyz[b.index])
        if "H" in (a.element.symbol, b.element.symbol):
            assert 0.8 < distance < 1.2
        else:
            assert 1.0 < distance < 1.95
        bonds.add(frozenset((a.name, b.name)))
    assert len(bonds) == 45
    assert expected_heavy_bonds <= bonds
    return bonds
