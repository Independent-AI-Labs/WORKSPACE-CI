"""Canonical form for PEP 508 environment markers.

uv writes lockfile markers flattened with single quotes; ``packaging``
renders them with double quotes and keeps the declared grouping. Literal
string comparison therefore reports drift for equivalent markers. This
module normalizes both sides to a sorted disjunctive normal form so the
comparison is structural, not textual.
"""

from __future__ import annotations

import json

from packaging.markers import InvalidMarker, Marker, MarkerList

__all__ = ["canonical_marker"]

_ATOM_PARTS = 3


def _split(nodes: MarkerList, operator: str) -> list[MarkerList]:
    """Split a marker node list on a top-level boolean operator."""
    groups: list[MarkerList] = [[]]
    for node in nodes:
        if isinstance(node, str) and node == operator:
            groups.append([])
        else:
            groups[-1].append(node)
    return groups


def _atom(node: object) -> str:
    if not isinstance(node, tuple) or len(node) != _ATOM_PARTS:
        msg = f"Unsupported marker node: {node!r}"
        raise InvalidMarker(msg)
    variable, op, value = node
    return f"{variable} {op} {json.dumps(str(value))}"


def _part_clauses(part: MarkerList) -> list[frozenset[str]]:
    if len(part) == 1:
        node = part[0]
        if isinstance(node, tuple):
            return [frozenset({_atom(node)})]
        if isinstance(node, list):
            return _disjunctions(node)
    return _disjunctions(part)


def _conjunctions(nodes: MarkerList) -> list[frozenset[str]]:
    """Distribute AND over nested groups, returning conjunction clauses."""
    acc: list[frozenset[str]] = [frozenset()]
    for part in _split(nodes, "and"):
        acc = [clause | other for clause in acc for other in _part_clauses(part)]
    return acc


def _disjunctions(nodes: MarkerList) -> list[frozenset[str]]:
    clauses: list[frozenset[str]] = []
    for group in _split(nodes, "or"):
        clauses.extend(_conjunctions(group))
    return clauses


def canonical_marker(text: str) -> str:
    """Return a deterministic DNF rendering, or an empty string for no marker.

    Raises InvalidMarker for text that is not a valid PEP 508 marker.
    """
    if not text:
        return ""
    clauses = {frozenset(clause) for clause in _disjunctions(Marker(text)._markers)}
    ordered = sorted(clauses, key=lambda clause: tuple(sorted(clause)))
    return " or ".join(" and ".join(sorted(clause)) for clause in ordered)
