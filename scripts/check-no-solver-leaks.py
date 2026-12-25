#!/usr/bin/env python3
"""Reject Z3/CVC5 and obsolete solver-vendor leaks in public website content.

Z3 and CVC5 are compiler internals; Verum's public documentation, config
references, and UI components must stay solver-agnostic and avoid obsolete
keys (`smt_timeout_ms`, `smtSolver`) or broken `smt-backend` tokens.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCAN_DIRS = ("docs", "pages", "src")
SCAN_EXTS = {".md", ".mdx", ".pdx", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".json"}

RULES: list[tuple[str, re.Pattern[str]]] = [
    (
        "Z3 vendor reference",
        re.compile(r"(?<![A-Za-z0-9])(?:lib)?z3(?![0-9])", re.IGNORECASE),
    ),
    (
        "CVC5 vendor reference",
        re.compile(r"(?<![A-Za-z0-9])cvc5(?![0-9])", re.IGNORECASE),
    ),
    (
        "obsolete smt_timeout_ms key",
        re.compile(r"(?<![A-Za-z0-9_])smt_timeout_ms(?![A-Za-z0-9_])", re.IGNORECASE),
    ),
    (
        "obsolete smtSolver key",
        re.compile(r"(?<![A-Za-z0-9_])smtsolver(?![A-Za-z0-9_])", re.IGNORECASE),
    ),
    (
        "invalid smt-backend token",
        re.compile(
            r"(?<![A-Za-z0-9_-])smt-backend(?![A-Za-z0-9])|smt-backend-(?:version|query|ffi)"
        ),
    ),
]


def scan_text(text: str) -> list[tuple[int, str, str]]:
    """Return (line_number, rule_label, matched_snippet) findings for text."""
    hits: list[tuple[int, str, str]] = []
    for lineno, line in enumerate(text.splitlines(), 1):
        for label, pattern in RULES:
            for match in pattern.finditer(line):
                hits.append((lineno, label, match.group(0)))
    return hits


def run_self_test() -> None:
    positive_cases = [
        ("[verify.solver.z3]", "Z3 vendor reference"),
        ("verum_smt::z3_backend::Z3Config", "Z3 vendor reference"),
        ("verify_triple_z3", "Z3 vendor reference"),
        ("link libz3 statically", "Z3 vendor reference"),
        ("[verify.solver.cvc5]", "CVC5 vendor reference"),
        ("Cvc5Backend::new and cvc5-sys", "CVC5 vendor reference"),
        ("| `smt_timeout_ms` | `100` |", "obsolete smt_timeout_ms key"),
        ('"verum.lsp.smtSolver": "auto"', "obsolete smtSolver key"),
        ("@verify(smt-backend)", "invalid smt-backend token"),
        ("[verify.solver.smt-backend]", "invalid smt-backend token"),
        ("smt-backend-version = \"4.12.2\"", "invalid smt-backend token"),
        ("[verify] clamp (formal/smt-backend, 6 ms)", "invalid smt-backend token"),
        ("smt-backend::set_global_param(k, v)", "invalid smt-backend token"),
        ("--features smt-backend-ffi", "invalid smt-backend token"),
    ]
    for sample, expected_label in positive_cases:
        found = scan_text(sample)
        assert any(label == expected_label for _, label, _ in found), (
            f"expected {expected_label!r} for {sample!r}, got {found!r}"
        )

    negative_cases = [
        "clz(x) / clz32(x)  ctz(x) / ctz32(x)",
        "solver_timeout_ms = 10_000",
        '"verum.lsp.verificationEngine": "auto"',
        '"verum.lsp.verificationTimeout": 50',
        "Das SMT-Backend entlädt die Verifikationsverpflichtung statisch.",
        "verum verify --smt-proof-preference verum-native",
        "@verify(formal)",
    ]
    for sample in negative_cases:
        found = scan_text(sample)
        assert not found, f"unexpected violation for {sample!r}: {found!r}"


def run_check(root: Path, en_only: bool = False) -> list[str]:
    translated_locales = {
        "ru", "uk", "es", "fr", "de", "ja", "zh",
        "pt-br", "ko", "zh-tw", "pl", "it", "tr", "vi", "id",
    }
    errors: list[str] = []
    files_scanned = 0
    for dirname in SCAN_DIRS:
        base = root / dirname
        if not base.exists():
            continue
        for path in sorted(base.rglob("*")):
            if not path.is_file() or path.is_symlink():
                continue
            if path.suffix.lower() not in SCAN_EXTS:
                continue
            rel = path.relative_to(root)
            if en_only and dirname in {"docs", "pages"} and len(rel.parts) >= 2 and rel.parts[1] in translated_locales:
                continue
            files_scanned += 1
            text = path.read_text(encoding="utf-8")
            for lineno, label, snippet in scan_text(text):
                errors.append(f"{rel}:{lineno}: {label} ({snippet!r})")
    print(f"check-no-solver-leaks: {files_scanned} files scanned; {len(errors)} violation(s)")
    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--self-test", action="store_true", help="Run built-in positive and negative controls")
    parser.add_argument("--check", action="store_true", help="Scan docs/, pages/, and src/ for solver leaks")
    parser.add_argument("--en-only", action="store_true", help="Scan only English docs/pages plus src/")
    args = parser.parse_args(argv)

    if not args.self_test and not args.check:
        args.check = True

    if args.self_test:
        run_self_test()
        print("check-no-solver-leaks: self-tests passed")

    if args.check:
        errors = run_check(ROOT, en_only=args.en_only)
        for err in errors:
            print(err, file=sys.stderr)
        if errors:
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
