"""Data-format skip policy for text-content hooks.

Content-quality checkers skip known data formats while secret scanning
remains on every non-gitignored file. Text data formats are skipped only
when their leading bytes match the format; executable text renamed to a
data extension continues through the normal scan.
"""

from __future__ import annotations

from pathlib import Path

_DATA_FILE = Path(__file__).with_name("data_extensions.txt")
_HEAD_BYTES = 4096
_JSON_SUFFIXES = frozenset({".json", ".jsonl", ".ndjson", ".geojson"})
_DELIMITED = {".csv": b",", ".tsv": b"\t", ".psv": b"|"}
_BINARY_SUFFIXES = frozenset(
    {
        ".parquet",
        ".feather",
        ".arrow",
        ".avro",
        ".orc",
        ".pkl",
        ".pickle",
        ".joblib",
        ".npy",
        ".npz",
        ".h5",
        ".hdf5",
        ".mat",
        ".sqlite",
        ".sqlite3",
        ".db",
        ".duckdb",
        ".xlsx",
        ".xls",
        ".ods",
    }
)


def _load_extensions() -> frozenset[str]:
    return frozenset(
        line.strip().lower()
        for line in _DATA_FILE.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    )


DATA_EXTENSIONS = _load_extensions()


def is_data_path(rel: str) -> bool:
    return Path(rel).suffix.lower() in DATA_EXTENSIONS


def _first_nonempty_line(head: bytes) -> bytes:
    for line in head.splitlines():
        if line.strip():
            return line
    return b""


def _read_head(path: Path) -> bytes | None:
    if not path.is_file():
        return None
    with path.open("rb") as handle:
        return handle.read(_HEAD_BYTES)


def is_data_file(rel: str, root: Path) -> bool:
    suffix = Path(rel).suffix.lower()
    if suffix not in DATA_EXTENSIONS:
        return False
    head = _read_head(root / rel)
    if head is None or head.startswith(b"#!"):
        return False
    if suffix in _JSON_SUFFIXES:
        stripped = head.lstrip(b" \t\r\n")
        return stripped[:1] in (b"{", b"[")
    if suffix in _DELIMITED:
        return _DELIMITED[suffix] in _first_nonempty_line(head)
    if suffix in _BINARY_SUFFIXES:
        return True
    return bool(head) or suffix in {".log", ".lock"}
