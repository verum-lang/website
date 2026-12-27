---
title: "Proof-honesty audit"
sidebar_position: 18
description: "Classify top-level axioms, theorems, lemmas and corollaries by proof-body shape with verum audit --proof-honesty."
---

# Proof-honesty audit

`verum audit --proof-honesty` classifies top-level axioms, theorems, lemmas and corollaries
by proof-body shape. It helps locate missing bodies, shallow wrappers and
concentrated dependencies. It does not type-check the reported proof terms
or establish that a formal statement faithfully expresses a source theorem.

A long body can prove the wrong proposition. A one-line term can prove the
right one. Use step counts to organize review. Certificate replay is a
separate check.

## Companion audits {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Flag | Observed evidence |
|---|---|
| `--proof-honesty` | Declaration kind and syntactic proof-body shape. |
| `--kernel-discharged-axioms` | Intrinsic annotations, diagnostic calculations and citations. |
| `--apply-graph` | Named dependencies and their resolution. |
| `--reflection-tower` | Declared universe footprints and finite reflection samples. |
| `--bridge-admits` | Registered bridge assumptions and their provenance. |
| `--framework-soundness` | Framework citation metadata and its classification. |
| `--coord-consistency` | Coordinates assigned to declarations and their dependencies. |

### Evidence, not proof authority {#evidence-not-just-a-count}

`--kernel-discharged-axioms` uses schema version 3. It reports
`proof_status: "structural_only"`, `discharge_count: 0` and a separate
`citation_count`. Its `evidence_breakdown` preserves the origin of evidence:

- `computed`: a diagnostic computation ran; this alone supplies no proof term
  for the annotated theorem.
- `cited`: a reference was recorded; its content and formal translation were
  not checked by citing it.
- `needs_structural_args`: the dispatcher lacks structural inputs needed for
  its diagnostic.

The command exits nonzero when it encounters these unverified intrinsic
obligations or malformed annotations. The historical command name does not
change this contract.

`--apply-graph` similarly reports `dependencies_resolved` separately from
`proof_status`, counts `unverified_theorems`, and fails the proof gate when
those obligations are present. A resolved name does not check an application,
its arguments, or its premises.

The common kernel verdict `StructuralOnly` preserves this boundary during
aggregation. See [Reflection tower](./reflection-tower.md) for the analogous
separation between positive samples and proof discharge.

## Standard-library proof coverage

There is no sound coverage estimate obtained by counting `theorem`
declarations or subtracting `axiom` declarations. Review each claimed result
against its mathematical statement, quantified objects, assumptions and
actual proof. A carrier accessor, numeric bound, citation year or declaration
marker can express useful metadata without proving the named theorem.

A source-level coverage inventory must distinguish an unchecked statement,
an assumed statement, a checked judgment under explicit assumptions, and a
checked judgment with a validated correspondence to its source. Keep the
assumptions and checker identities available for each accepted result.

## Quick start

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Use the result to select declarations for inspection. Run actual proof
certification separately; this command does not perform it implicitly.

### Runnable substantive contract {#runnable-substantive-contract}

Write non-vacuous postconditions that relate the output to the input so the proof-honesty checker accepts the theorem without tautology diagnostics:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Classification semantics

| Kind | What the audit found |
|---|---|
| `axiom-placeholder` | An axiom declaration, including a private one. |
| `theorem-admitted` | An `admit` or `sorry` in the body, even in a nested tactic. |
| `theorem-vacuous` | The contract check flagged the statement, for example because the conclusion repeats a premise. |
| `theorem-no-proof-body` | The declaration has no proof body. |
| `theorem-trivial-true` | The body contains no counted steps. The label says nothing about the truth of the proposition. |
| `theorem-axiom-only` | The sole proof head matches an axiom declaration in the same file. A theorem parameter with the same name takes precedence. |
| `theorem-single-application` | A single application with another target, including an unresolved name. |
| `theorem-single-step` | One other step, such as a solver tactic or a bare hypothesis. |
| `theorem-multi-step` | More than one counted step. |

The walker counts nested calls and closures in proof terms and `exact`
expressions. It counts `apply` as one tactic, including its arguments.
It visits branches even if a particular execution might skip them.
An admission takes precedence over all other body classifications.

The head is a syntactic clue. The audit cannot establish which imported
declaration a call resolves to or which axioms a certificate transitively
uses. A parameter can supply evidence, and a `requires` clause can make
the result conditional. Neither establishes that a witness exists.

## JSON schema (v3)

| Field | Content |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Files inspected and files with a usable syntax tree. |
| `parse_errors`, `parse_error_details` | Files the inventory could not read or parse, with the path and reason. |
| `rejected_files`, `source_errors`, `source_error_details` | Parsed files with blocking diagnostics, the number of diagnostics and their details. Rows from those files remain visible. |
| `totals`, `by_lineage` | Counts by kind. The path components `msfs` and `diakrisis` define the two lineage groups. |
| `rows` | File, declaration name, kind, step counts, `parameter_count` and `requires_count`. |

For a single named step, `head` gives the name and `head_origin` describes
the matching declaration or parameter. An unmatched name has origin
`unresolved`. The two fields are null when there is no single bare name.
The `review_required` flag highlights shallow or missing bodies, admissions,
contract findings and axiom declarations. A false value leaves the proof
unverified.

A failed file check produces a nonzero exit status even when the JSON
inventory contains rows. Check both the exit status and the diagnostic
arrays before using the counts.

## CI gate pattern

A project may use the inventory to reject missing proof bodies or unexpected
axiom declarations. Such checks enforce source hygiene. Do not require more
proof steps as a proxy for correctness: that rewards splitting a term into
irrelevant intermediate bindings.

For proof admission, require a matching formal statement, explicit
assumptions and successful certificate replay. Add negative controls that
change the conclusion, a premise or a bound variable and require rejection.
The syntactic inventory and the certificate gate serve different purposes.

## Promoting `axiom` to `theorem`

1. State the original mathematical claim with its full scope and assumptions.
2. Define the carriers and relations that give those words formal meaning.
3. Construct a proof term of that exact statement. Any remaining premise is
   part of the resulting conditional theorem and must remain visible.
4. Check the term, preserve its source correspondence, and verify that
   materially altered conclusions are rejected.

Replacing an assertion with an accessor returning `true`, assuming the
conclusion, or adding `apply` steps does not complete this process. A useful
abstract theorem may quantify over an interface, but applying it to a concrete
model still requires establishing that interface's conditions.

## Carrier protocols shipped in `core.math`

Modules such as `core.math.s_definable.class_s_s`,
`core.math.absolute_layer`, `core.math.strata` and
`core.math.diakrisis_primitive` provide carrier interfaces. Their names and
Boolean accessors do not certify the corresponding mathematical results.
For example, a nonnegative closure-depth field does not establish membership
in a semantic closure class without the representation and closure proofs.

## Aggregator `theorem` declarations

Combining named results requires checking the exact types and premises of
their applications. Resolving every dependency in an `apply` graph is useful,
but does not prove the aggregate conclusion. The same rule applies when
some dependencies already have valid native certificates: their judgments
must match the statements used by the aggregate proof.

## Related surfaces

- [Proof export](./proof-export.md): admitted formats and source-linked certification.
- [Framework axioms](./framework-axioms.md): explicit trust inventory.
- [Kernel module map](./kernel-module-map.md): checkers and diagnostic modules.
- [Audit protocol](../architecture-types/audit-protocol.md): per-gate evidence and exit behavior.
