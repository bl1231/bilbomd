"""Tests for cif_to_pdb.py."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import cif_to_pdb as c2p  # noqa: E402

ATOM_SITE_HEADER = """data_test
#
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_alt_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.label_entity_id
_atom_site.label_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
"""

ATOMS = [
    "ATOM 1 N N  . MET A 1 1 ? 22.607 -19.284 11.700",
    "ATOM 2 C CA . MET A 1 1 ? 21.190 -19.074 11.220",
    "ATOM 3 C C  . MET A 1 1 ? 21.167 -18.213 9.971",
]


def write_cif(path: Path, with_occ_b: bool) -> Path:
    header = ATOM_SITE_HEADER
    atoms = ATOMS
    if with_occ_b:
        header += "_atom_site.occupancy\n_atom_site.B_iso_or_equiv\n"
        atoms = [f"{a} 1.00 31.53" for a in ATOMS]
    header += "_atom_site.auth_seq_id\n_atom_site.auth_asym_id\n"
    header += "_atom_site.pdbx_PDB_model_num\n"
    atoms = [f"{a} 1 A 1" for a in atoms]
    path.write_text(header + "\n".join(atoms) + "\n#\n")
    return path


def atom_lines(pdb: Path) -> list[str]:
    return [l for l in pdb.read_text().splitlines() if l.startswith("ATOM")]


class TestCifToPdb:
    @pytest.mark.parametrize("first,second", [("1_555", "2_555"), ("1_555", "1_655"), (".", "2_555")])
    def test_rejects_link_to_symmetry_copy(self, first, second):
        cif = {
            "_struct_conn.conn_type_id": ["covale"],
            "_struct_conn.ptnr1_label_comp_id": ["GDP"],
            "_struct_conn.ptnr2_label_comp_id": ["GDP"],
            "_struct_conn.ptnr1_symmetry": [first],
            "_struct_conn.ptnr2_symmetry": [second],
        }
        with pytest.raises(c2p.CifConversionError, match="Covalently bound ligand GDP"):
            c2p.check_ligand_links(cif, {"GDP"})
        cif["_struct_conn.ptnr1_symmetry"] = ["?"]
        cif["_struct_conn.ptnr2_symmetry"] = ["1_555"]
        c2p.check_ligand_links(cif, {"GDP"})

    def test_distinguishes_internal_bonds_from_links_between_ligand_copies(self):
        cif = {
            "_struct_conn.conn_type_id": ["covale"],
            "_struct_conn.ptnr1_label_comp_id": ["GDP"],
            "_struct_conn.ptnr2_label_comp_id": ["GDP"],
            "_struct_conn.ptnr1_auth_seq_id": ["274"],
            "_struct_conn.ptnr2_auth_seq_id": ["274"],
        }
        c2p.check_ligand_links(cif, {"GDP"})
        cif["_struct_conn.ptnr2_auth_seq_id"] = ["275"]
        with pytest.raises(c2p.CifConversionError, match="Covalently bound ligand GDP"):
            c2p.check_ligand_links(cif, {"GDP"})

    def test_rejects_covalent_ligands_before_links_are_lost(self, tmp_path, capsys):
        cif = write_cif(tmp_path / "in.cif", with_occ_b=True)
        with cif.open("a") as stream:
            stream.write("loop_\n_struct_conn.conn_type_id\n_struct_conn.ptnr1_label_comp_id\n"
                         "_struct_conn.ptnr2_label_comp_id\nmetalc MG GDP\ncovale MET LIG\n#\n")
        out = tmp_path / "out.pdb"
        args = ["cif_to_pdb.py", str(cif), str(out)]
        assert c2p.main([*args, "GDP", "LIG"]) == 1
        assert "Covalently bound ligand LIG" in capsys.readouterr().err
        assert not out.exists()
        assert c2p.main([*args, "GDP"]) == 0

    def test_converts_complete_file_unchanged(self, tmp_path):
        cif = write_cif(tmp_path / "in.cif", with_occ_b=True)
        out = tmp_path / "out.pdb"
        assert c2p.convert(str(cif), str(out)) == []
        lines = atom_lines(out)
        assert len(lines) == 3
        assert lines[0][54:66] == "  1.00 31.53"

    def test_fills_missing_occupancy_and_bfactor(self, tmp_path):
        cif = write_cif(tmp_path / "in.cif", with_occ_b=False)
        out = tmp_path / "out.pdb"
        added = c2p.convert(str(cif), str(out))
        assert added == ["_atom_site.occupancy", "_atom_site.B_iso_or_equiv"]
        lines = atom_lines(out)
        assert len(lines) == 3
        assert lines[1][12:26] == " CA  MET A   1"
        assert lines[1][54:66] == "  1.00  0.00"

    def test_main_reports_one_line_error_without_traceback(
        self, tmp_path, capsys
    ):
        cif = tmp_path / "bad.cif"
        cif.write_text("data_bad\n_cell.length_a 10\n")
        assert c2p.main(["cif_to_pdb.py", str(cif), str(tmp_path / "o.pdb")]) == 1
        err = capsys.readouterr().err.strip()
        assert err.startswith("bad.cif: The mmCIF file has no usable atom")
        assert "Traceback" not in err
        assert "\n" not in err

    def test_patched_file_write_failure_is_readable_and_cleaned_up(
        self, tmp_path, monkeypatch
    ):
        cif = write_cif(tmp_path / "in.cif", with_occ_b=False)
        out_dir = tmp_path / "out"
        out_dir.mkdir()

        def fail_save(self, *args, **kwargs):
            raise OSError("No space left on device")

        monkeypatch.setattr(c2p.MMCIFIO, "save", fail_save)
        try:
            c2p.convert(str(cif), str(out_dir / "out.pdb"))
        except c2p.CifConversionError as exc:
            assert "No space left on device" in str(exc)
        else:
            raise AssertionError("expected CifConversionError")
        assert list(out_dir.iterdir()) == []

    def test_main_succeeds_and_notes_filled_columns(self, tmp_path, capsys):
        cif = write_cif(tmp_path / "in.cif", with_occ_b=False)
        out = tmp_path / "out.pdb"
        assert c2p.main(["cif_to_pdb.py", str(cif), str(out)]) == 0
        stdout = capsys.readouterr().out
        assert "_atom_site.B_iso_or_equiv missing; filled with 0.0" in stdout
        assert out.exists()
