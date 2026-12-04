"""Convert an mmCIF file to PDB format using biopython.

Usage:
    python cif_to_pdb.py <input.cif> <output.pdb>

Some tools write mmCIF files without the optional _atom_site.occupancy and
_atom_site.B_iso_or_equiv columns, which Biopython's MMCIFParser requires.
Those columns are filled in (occupancy 1.0, B-factor 0.0) before parsing.

On failure a single readable line is printed to stderr (it becomes the job's
step error message) and the script exits with code 1.
"""

from __future__ import annotations

import os
import sys
import tempfile

from Bio.PDB import MMCIFParser, PDBIO
from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.PDB.mmcifio import MMCIFIO

# Optional _atom_site columns Biopython needs, with the value used when absent
DEFAULT_ATOM_SITE_COLUMNS = {
    "_atom_site.occupancy": "1.0",
    "_atom_site.B_iso_or_equiv": "0.0",
}

# Columns without which there is no structure to convert
REQUIRED_ATOM_SITE_COLUMNS = [
    "_atom_site.id",
    "_atom_site.label_atom_id",
    "_atom_site.label_comp_id",
    "_atom_site.Cartn_x",
    "_atom_site.Cartn_y",
    "_atom_site.Cartn_z",
]


class CifConversionError(Exception):
    """A problem with the input file, reported to the user as-is."""


def as_list(value: str | list[str]) -> list[str]:
    # MMCIF2Dict gives a list for looped values, a string for a single atom
    return value if isinstance(value, list) else [value]


def fill_missing_columns(cif: dict) -> list[str]:
    """Add missing optional _atom_site columns in place; return their names."""
    missing = [c for c in REQUIRED_ATOM_SITE_COLUMNS if c not in cif]
    if missing:
        raise CifConversionError(
            "The mmCIF file has no usable atom coordinates "
            f"(missing {', '.join(missing)})"
        )
    n_atoms = len(as_list(cif["_atom_site.id"]))
    added = []
    for column, default in DEFAULT_ATOM_SITE_COLUMNS.items():
        if column not in cif:
            cif[column] = [default] * n_atoms
            added.append(column)
    return added


def convert(input_cif: str, output_pdb: str) -> list[str]:
    """Convert input_cif to output_pdb; return the columns that were filled in."""
    try:
        cif = MMCIF2Dict(input_cif)
    except Exception as exc:
        raise CifConversionError(f"Could not read the mmCIF file: {exc}") from exc

    added = fill_missing_columns(cif)

    source = input_cif
    tmp_path = None
    try:
        if added:
            # Re-write the patched dictionary next to the output, then parse that
            fd, tmp_path = tempfile.mkstemp(
                suffix=".cif", dir=os.path.dirname(os.path.abspath(output_pdb))
            )
            os.close(fd)
            writer = MMCIFIO()
            writer.set_dict(cif)
            writer.save(tmp_path)
            source = tmp_path

        structure = MMCIFParser(QUIET=True).get_structure("structure", source)
        if not any(True for _ in structure.get_atoms()):
            raise CifConversionError("The mmCIF file contains no atoms")
        io = PDBIO()
        io.set_structure(structure)
        io.save(output_pdb)
    except CifConversionError:
        raise
    except Exception as exc:
        raise CifConversionError(
            f"Could not convert the mmCIF file to PDB: {type(exc).__name__}: {exc}"
        ) from exc
    finally:
        if tmp_path:
            os.unlink(tmp_path)
    return added


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("Usage: cif_to_pdb.py <input.cif> <output.pdb>", file=sys.stderr)
        return 1
    input_cif, output_pdb = argv[1], argv[2]
    try:
        added = convert(input_cif, output_pdb)
    except CifConversionError as exc:
        print(f"{os.path.basename(input_cif)}: {exc}", file=sys.stderr)
        return 1
    for column in added:
        default = DEFAULT_ATOM_SITE_COLUMNS[column]
        print(f"{column} missing; filled with {default}")
    print(f"Converted {input_cif} -> {output_pdb}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
