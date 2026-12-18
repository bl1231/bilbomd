# tools/python/test_autorg.py
import json
import sys
import tempfile

import numpy as np

import tools.python.autorg as autorg


def test_auto_guinier_wraps_guinier_scan(monkeypatch):
    """Ensure _auto_guinier correctly calls guinier_scan and repacks the result."""
    called = {}

    def fake_scan(q, intensity, sigma, **kwargs):
        called.update(q=q, intensity=intensity, sigma=sigma, kwargs=kwargs)
        return {
            "Rg": 50.0,
            "I0": 100.0,
            "qmin": 0.01,
            "qmax": 0.1,
            "i": 0,
            "j": 5,
            "r2": 0.99,
        }

    monkeypatch.setattr(autorg, "guinier_scan", fake_scan)
    q, i, s = [1, 2, 3], [4, 5, 6], [0.1, 0.1, 0.1]
    result = autorg._auto_guinier(q, i, s)

    # Check that the mock was called with expected args
    assert called["q"] == q
    assert isinstance(result, tuple)
    # Rg and I0 should match fake_scan output
    assert result[0] == 50.0
    assert result[1] == 100.0


def test_calculate_rg_writes_expected_json(monkeypatch):
    """Test calculate_rg writes expected values to a JSON file."""
    # Mock load_profile to produce predictable q, intensity, sigma
    monkeypatch.setattr(
        autorg, "load_profile", lambda fp: ([1, 2, 3], [10, 20, 30], [1, 1, 1])
    )
    # Mock _auto_guinier to return a fixed Guinier fit:
    # (rg, izero, rg_err, izero_err, qmin, qmax, qrg_min, qrg_max,
    #  idx_min, idx_max, r_sqr)
    monkeypatch.setattr(
        autorg,
        "_auto_guinier",
        lambda q, i, s: (40.4, 1234.5, 0, 0, 0.012, 0.032, 0.48, 1.29, 0, 0, 0.99),
    )

    with tempfile.NamedTemporaryFile("r+", delete=False) as tmp:
        autorg.calculate_rg("dummy_input.dat", tmp.name)
        tmp.seek(0)
        data = json.load(tmp)

    assert "rg" in data and "rg_min" in data and "rg_max" in data
    assert 10 <= data["rg_min"] <= 100
    assert 10 <= data["rg_max"] <= 100
    # rg is rounded for MD setup; rg_exact preserves the fit value
    assert data["rg"] == 40
    assert data["rg_exact"] == 40.4
    # Guinier fit values needed for dimensionless Kratky normalization
    assert data["i0"] == 1234.5
    assert data["r2"] == 0.99
    assert data["qmin"] == 0.012
    assert data["qmax"] == 0.032
    assert data["qrg_min"] == 0.48
    assert data["qrg_max"] == 1.29


def test_calculate_rg_handles_exceptions(monkeypatch, capsys, tmp_path):
    """If load_profile raises, report invalid_data instead of raising."""

    def bad_load_profile(_):
        raise IOError("boom")

    monkeypatch.setattr(autorg, "load_profile", bad_load_profile)
    out = tmp_path / "out.json"
    code = autorg.calculate_rg("foo", str(out))

    assert code == autorg.EXIT_INVALID_DATA
    assert "boom" in capsys.readouterr().err
    assert json.loads(out.read_text()) == {"error": "invalid_data", "message": "boom"}


def test_calculate_rg_reports_missing_guinier_region(monkeypatch, tmp_path):
    """guinier_scan's fallback (r2 = 0) must not be reported as an Rg."""
    monkeypatch.setattr(
        autorg, "load_profile", lambda fp: ([1, 2, 3], [10, 20, 30], [1, 1, 1])
    )
    monkeypatch.setattr(
        autorg,
        "_auto_guinier",
        lambda q, i, s: (0.0, 0.098, 0, 0, 0.005, 0.006, 0.0, 0.0, 0, 9, 0.0),
    )
    out = tmp_path / "out.json"

    assert autorg.calculate_rg("x.dat", str(out)) == autorg.EXIT_NO_GUINIER_REGION
    data = json.loads(out.read_text())
    assert data["error"] == "no_guinier_region"
    assert "Guinier" in data["message"]
    assert "rg" not in data


def test_calculate_rg_flat_profile_has_no_guinier_region(tmp_path):
    """A flat, noisy curve (no Guinier decay) is reported, not fitted."""
    rng = np.random.default_rng(0)
    q = np.linspace(0.005, 0.3, 300)
    sigma = np.full_like(q, 0.02)
    intensity = 0.1 + rng.normal(0, 0.02, q.size)
    dat = tmp_path / "flat.dat"
    np.savetxt(dat, np.column_stack([q, intensity, sigma]))
    out = tmp_path / "out.json"

    assert autorg.calculate_rg(str(dat), str(out)) == autorg.EXIT_NO_GUINIER_REGION
    assert json.loads(out.read_text())["error"] == "no_guinier_region"


def test_calculate_rg_real_guinier_profile(tmp_path):
    """A clean Guinier curve still yields an Rg and exit code 0."""
    q = np.linspace(0.005, 0.3, 300)
    rg = 30.0
    intensity = 100.0 * np.exp(-((q * rg) ** 2) / 3)
    sigma = intensity * 0.01 + 1e-6
    dat = tmp_path / "guinier.dat"
    np.savetxt(dat, np.column_stack([q, intensity, sigma]))
    out = tmp_path / "out.json"

    assert autorg.calculate_rg(str(dat), str(out)) == autorg.EXIT_OK
    data = json.loads(out.read_text())
    assert data["rg"] == 30
    assert data["rg_min"] < data["rg"] < data["rg_max"]


def test_parse_args(monkeypatch):
    """Ensure parse_args reads positional arguments correctly."""
    test_args = ["autorg.py", "input.dat", "output.json"]
    monkeypatch.setattr(sys, "argv", test_args)
    args = autorg.parse_args()
    assert args.file_path == "input.dat"
    assert args.output_file == "output.json"
