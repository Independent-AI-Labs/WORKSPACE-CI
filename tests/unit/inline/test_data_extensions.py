"""Tests for default data-file skips and banned-word budget fail-closed paths."""

import runpy
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from ci.banned_scan import classify, engine, model
from ci.data_extensions import is_data_file


def _policy(tmp_path: Path, rules: list[dict], exceptions=()) -> model.Policy:
    import yaml

    doc = {"version": "5.0.0", "rules": rules, "exceptions": list(exceptions)}
    (tmp_path / "banned_words.yaml").write_text(yaml.safe_dump(doc), encoding="utf-8")
    return model.load_universal(tmp_path)


def _classes() -> classify.Classifications:
    return classify.Classifications({}, (), (), ())


TOKEN_RULE = {
    "id": "tok-zonk3",
    "mode": "normalized-token",
    "case": "fold",
    "pattern": "zonk3",
    "reason": "test token",
}


def test_finding_budget_fails_closed(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(engine, "MAX_FINDINGS_PER_RULE", 1)
    policy = _policy(tmp_path, [TOKEN_RULE])
    (tmp_path / "many.txt").write_text("zonk3\nzonk3\nzonk3\n", encoding="utf-8")
    with pytest.raises(
        engine.BudgetError,
        match=r"rule tok-zonk3: exceeded 1 findings \(budget\)",
    ):
        engine.scan_file("many.txt", tmp_path, policy, {}, _classes())


def test_check_banned_words_turns_budget_error_into_fail_closed(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
):
    _policy(tmp_path, [TOKEN_RULE])
    (tmp_path / "a.txt").write_text("x\n", encoding="utf-8")
    monkeypatch.setenv("CI_SCAN_ROOT", str(tmp_path))
    monkeypatch.setenv("CI_CONFIG_DIR", str(tmp_path))

    def _budget_error(*_args, **_kwargs):
        raise engine.BudgetError("rule tok-zonk3: exceeded 1 findings (budget)")

    monkeypatch.setattr(engine, "scan_file", _budget_error)
    checker = Path(__file__).resolve().parents[3] / "lib" / "check_banned_words.py"
    module = runpy.run_path(str(checker), run_name="check_banned_words_under_test")
    assert module["main"](["a.txt"]) == 1
    err = capsys.readouterr().err
    assert "exceeded 1 findings (budget)" in err
    assert "fail closed on budget exceeded" in err


def test_data_extension_negative_controls_still_scanned(tmp_path: Path):
    policy = _policy(tmp_path, [TOKEN_RULE])
    cases = {
        "plain.txt": "zonk3\n",
        "renamed.json": "#!/bin/sh\nzonk3\n",
        "leading_text.json": "\n\nzonk3\n",
    }
    results = []
    for rel, text in cases.items():
        (tmp_path / rel).write_text(text, encoding="utf-8")
        hits = engine.scan_file(rel, tmp_path, policy, {}, _classes())
        results.append([(h.rule.id, h.matched) for h in hits])
    assert results[0] == results[1] == results[2] != []
    (tmp_path / "blank.json").write_text(" \n\n", encoding="utf-8")
    assert not is_data_file("blank.json", tmp_path)
    assert engine.scan_file("blank.json", tmp_path, policy, {}, _classes()) == []


def test_data_file_skip_suppresses_findings_with_non_data_control(tmp_path: Path):
    policy = _policy(tmp_path, [TOKEN_RULE])
    json_text = '{"zonk3": 1}\n'
    (tmp_path / "data.json").write_text(json_text, encoding="utf-8")
    (tmp_path / "control_json.txt").write_text(json_text, encoding="utf-8")
    assert engine.scan_file("data.json", tmp_path, policy, {}, _classes()) == []
    assert len(engine.scan_file("control_json.txt", tmp_path, policy, {}, _classes())) == 1

    csv_text = "a,b\nzonk3,x\n"
    (tmp_path / "data.csv").write_text(csv_text, encoding="utf-8")
    (tmp_path / "control_csv.txt").write_text(csv_text, encoding="utf-8")
    assert engine.scan_file("data.csv", tmp_path, policy, {}, _classes()) == []
    assert len(engine.scan_file("control_csv.txt", tmp_path, policy, {}, _classes())) == 1


def test_is_data_file_heuristics(tmp_path: Path):
    (tmp_path / "shebang.json").write_text("#!/bin/sh\n{}\n", encoding="utf-8")
    assert not is_data_file("shebang.json", tmp_path)

    (tmp_path / "object.json").write_text(' \n\t{"x": 1}\n', encoding="utf-8")
    assert is_data_file("object.json", tmp_path)
    (tmp_path / "array.json").write_text("\n[1]\n", encoding="utf-8")
    assert is_data_file("array.json", tmp_path)

    (tmp_path / "table.csv").write_text("\n\n a,b \n", encoding="utf-8")
    assert is_data_file("table.csv", tmp_path)
    (tmp_path / "table.tsv").write_text("\n x\ty\n", encoding="utf-8")
    assert is_data_file("table.tsv", tmp_path)
    (tmp_path / "table.psv").write_text("\n x|y\n", encoding="utf-8")
    assert is_data_file("table.psv", tmp_path)
    (tmp_path / "not_delimited.csv").write_text("\n\n no comma\n", encoding="utf-8")
    assert not is_data_file("not_delimited.csv", tmp_path)

    (tmp_path / "binary.parquet").write_bytes(b"PAR1")
    assert is_data_file("binary.parquet", tmp_path)
    (tmp_path / "unknown.txt").write_text('{"x": 1}\n', encoding="utf-8")
    assert not is_data_file("unknown.txt", tmp_path)
    assert not is_data_file("missing.json", tmp_path)


def test_data_skip_metamorphic_new_report_paths_and_boundaries(tmp_path: Path):
    """REQ §14.9: new arbitrary/nested data-file reports are skipped by
    content-quality checks, while identical forbidden content at non-data,
    renamed, root-level, and alternate-extension paths is reported identically.
    Data-extension content beginning with `#!` must still be reported. Secret
    scanning remains outside this engine and is unchanged."""
    policy = _policy(tmp_path, [TOKEN_RULE])
    data_paths = [
        "data/reports/new-minute-20261219/state.json",
        "data/reports/arbitrary/new/deep/nested/run.jsonl",
    ]
    data_text = '{"zonk3": 1}\n'
    for rel in data_paths:
        target = tmp_path / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(data_text, encoding="utf-8")
        assert engine.scan_file(rel, tmp_path, policy, {}, _classes()) == []

    csv_rel = "data/reports/new-minute-20261219/result.csv"
    csv_file = tmp_path / csv_rel
    csv_file.write_text("a,b\nzonk3,x\n", encoding="utf-8")
    assert engine.scan_file(csv_rel, tmp_path, policy, {}, _classes()) == []

    expected = [("tok-zonk3", "zonk3")]
    control_paths = [
        "report.txt",
        "new-directory/renamed.txt",
        "new-directory/deep/no_extension",
        "report.yaml",
    ]
    results = []
    for rel in control_paths:
        target = tmp_path / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(data_text, encoding="utf-8")
        hits = engine.scan_file(rel, tmp_path, policy, {}, _classes())
        results.append([(h.rule.id, h.matched) for h in hits])
    assert results == [expected] * len(control_paths)

    shebang_rel = "data/reports/new-minute-20261219/state.json"
    (tmp_path / shebang_rel).write_text('#!/bin/sh\n{"zonk3": 1}\n', encoding="utf-8")
    assert engine.scan_file(shebang_rel, tmp_path, policy, {}, _classes())[0].matched == "zonk3"
