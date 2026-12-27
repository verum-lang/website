---
title: Coord-consistency + framework-soundness audits
sidebar_position: 19
description: "Verum documentation: Coord-consistency + framework-soundness audits."
---

# Coord-consistency + framework-soundness audits

These subcommands inspect declaration syntax and framework metadata. They do
not prove propositions, establish consistency, or replace proof checking.

| Audit | Inputs | What it surfaces |
|---|---|---|
| `verum audit --framework-soundness` | Axiom proposition syntax and contract honesty | Literal `true` placeholders, `requires == ensures` or contradictory-precondition echoes, and parse errors |
| `verum audit --coord-consistency` | Framework citations and verification annotations | Verification annotations without recorded framework lineage, plus coordinate classifications |

Both commands support text and JSON output on standard output. Redirect JSON
when a report file is needed. The coordinate audit fails on missing-framework
rows; the framework audit fails on parse errors (unparseable `.vr` files are
never silently skipped) and reports axiom classifications without failing on
placeholders.

## Quick start {#quick-start}

Verify a transitive rank-ordering invariant representative of the consistency properties checked by `verum audit --coord-consistency`:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness`

Walks every `axiom` declaration in the project and classifies its proposition
and contract clauses via `check_axiom_honesty` and `expr_is_trivially_true`:

| Classification | JSON `totals` key | Definition | What it means |
|---|---|---|---|
| `sound` | `sound` | Non-trivial proposition without assumption echoing or contradictory preconditions | A syntax classification; truth and consistency are not established |
| `trivial-placeholder` | `trivial_placeholder` | Proposition is `true` (or an `&&`-chain of `true` literals) or flagged as a trivial contract | The proposition carries no claim beyond `true`; review its intended meaning |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (assumption echoing) or contradictory `requires` clauses | The axiom is vacuously true by contract shape; strengthen or restate it |

The implementation lives in `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` and `expr_is_trivially_true`), calling
`verum_verification::contract_honesty::check_axiom_honesty`. It does not
invoke the kernel's `AxiomRegistry::register` checks. Even literal `false`
receives the `sound` classification because it is neither a trivial `true`
expression nor an assumption echo; that label is not a proof verdict.

### Illustrative output {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON schema (v2)

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Interpreting placeholder rows

A placeholder may mark a definition, source citation or intended trust boundary.
Its name or citation does not establish the associated mathematical law. A
marker whose proposition is `true` proves only `true`. Before claiming the law,
state its actual proposition and supply checked evidence or an explicit,
reviewed assumption.

## `verum audit --coord-consistency`

In `verum audit --coord --format json` (schema 3), `frameworks[].origin` identifies the source of each label. When all cited labels come from `catalogue`, `per_theorem[].dependency_max` gives the largest cited ordinal ν as a string. `inferred_nu` also includes the `@verify` strategy in that maximum. `inferred_tau` is the conjunction of the cited τ values.

A single `unregistered` or `meta_classifier` citation sets all three fields to `null`, even with `@verify`. Each declaration in the audit contributes to just one total in `--coord-consistency`.

| Classification | Definition | What it means |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | The strategy leaves the maximum unchanged |
| `verify_lift` | `inferred_nu > dependency_max` | The strategy raises the maximum |
| `unclassified` | `unregistered` / `meta_classifier` | Informational only. Check the cited labels |
| `missing_framework` | Theorem has `@verify(...)` but **no** `@framework(...)` citation | **Violation** — the theorem's claim has no recorded framework lineage |

The metadata audit remains separate from proof checking.
`infer_with_full_context` in `crates/verum_kernel/src/infer.rs` carries the theorem
coordinate through recursive typing obligations and checks each axiom reference
when both coordinates are available. Transparent definitions retain the strongest
citation requirement of their type and body, so an alias cannot erase it.
Unannotated axioms and callers without a theorem coordinate do not receive this
coordinate policy check; an audit classification alone does not establish proof
validity.

### Illustrative output {#coord-consistency-output}

Selected fields from both reports

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

The walker exits with code 1 if any `missing_framework` rows are found.

### Reading the classifications

Each `per_theorem` row has `minimum_depth: null` and `minimum_status: "unproven"`. Certifying a minimum requires a shared witness at that depth and a proof that no earlier depth admits one.

Take any natural number `k`, a depth `n` and a Boolean `w`. Let `P(n,w) = (w = false ∨ k ≤ n)` and `Q(n,w) = (w = true)`. At depth zero, `false` satisfies P and `true` satisfies Q. A shared witness must be `true`, so the first joint depth is `k`, including when `k = 0`.

## CI gate pattern

Both audits integrate into the corpus-side `Makefile`:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` returns non-zero exit on any violation —
`make audit-coord-consistency` fails the build. `audit-framework-soundness`
emits the report but doesn't fail (the trivial-placeholder set is
expected to be nonzero on a corpus containing such markers).

## Related surfaces

* **[Proof-honesty audit](./proof-honesty.md)** — `verum audit
  --proof-honesty` walker for proof-body shape classification.
* **[`verum audit --coord`](./msfs-coord.md)** — per-theorem
  `(Framework, ν, τ)` MSFS coordinate (the substrate this audit
  validates).
* **[`verum audit --coherent`](./coherence.md)** — operational
  coherence (α-cert ⟺ ε-cert correspondence).
* **[Trusted kernel](./trusted-kernel.md)** — the LCF core +
  `K-FwAx` admission gate at the `axiom` module.
