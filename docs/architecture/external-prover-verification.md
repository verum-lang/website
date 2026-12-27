---
sidebar_position: 10
title: External-Prover Verification
description: Scope, assumptions and backend coverage of the exported kernel rule schemas.
---

# External-Prover Verification

Verum exports an abstract typing judgment for external review. Lean and Coq
can check that a rule's conclusion follows from its stated premises by applying
the corresponding constructor of that judgment. For example, the application
rule takes evidence that the function has a dependent function type and that
its argument has the domain type. It concludes that the application has the
codomain with the argument substituted for the binder.

This result concerns the definition of typing in the exported file. Showing
that Rust checks those premises requires a correspondence proof for the
executable checker. Relating the judgment to Verum source also requires a
justification of parsing and elaboration. [Verification pipeline](./verification-pipeline.md)

## Quick start {#quick-start}

Verify a sound monotonicity claim locally through Verum's SMT pipeline before running the external-prover audit battery:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Rule coverage

The Rust rule registry and the Verum inventory at
`core/verify/kernel_soundness/` describe 38 rule identifiers.

| Inventory status | Rules | Meaning |
|---|---:|---|
| `Proved` | 21 | The Lean and Coq models have a local derivation of the declared rule from its premises. |
| `UnverifiedFrameworkReference` | 7 | A structural rule has a local schema derivation and a separate citation. The applicability of the cited result remains unverified. |
| `Unsupported` | 5 | The executable kernel refuses the operation or has no rule authorizing the stated inference. The export omits the inference rule. |
| `ModelUnavailable` | 5 | The native check requires information absent from the model. The export omits the inference rule. |
| `Admitted` | 0 | The exporter records the reason for the unresolved obligation and omits its theorem. |

The seven references accompany dependent function formation, lambda introduction,
application, dependent pair type formation, pairing, and the two projections.
The associated Lean and Coq rule lemmas use local constructors. A proof checker
listing dependencies of those lemmas sees the declarations they use. The
framework identifiers and bibliographic citations are available in the trust
report. [Framework axioms](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

The five `Unsupported` entries cover distinct refusals.

| Rules | Reason for omission |
|---|---|
| `K_HComp`, `K_Glue` | The native checker refuses composition and gluing because their boundary and coherence checks are unavailable. |
| `K_Smt` | An opaque solver envelope supplies no checked reconstruction. The kernel refuses it even when it recognizes the solver tag. |
| `K_Eps_Mu`, `K_Round_Trip` | No native rule authorizes transferring an arbitrary type from an enactment to an articulation or assigning a recovered type solely on a round-trip claim. |

For `ModelUnavailable`, the distinction is visible at the native entry point.
An axiom reference obtains its type from the axiom registry. Inductive formation
needs the declaration registry and parameter checks. Positivity needs an analysis
of constructor arguments, and elimination checks branches against the registered
declaration. Omega refinement formation checks an ordinal bound on modal depth.
The model lacks those judgments for `K_FwAx`, `K_Inductive`, `K_Pos`,
`K_Elim` and `K_Refine_Omega`. Omitting an inference rule still permits the
export to describe term syntax for that operation.

## What each backend checks

| Backend | Scope |
|---|---|
| Lean 4 | Encodes the supported schemas as an inductive `Typing` relation. The per-rule lemmas apply its constructors. |
| Coq / Rocq | Encodes the supported schemas as an inductive `Typing` relation and checks constructor proofs of the corresponding lemmas. |
| Isabelle/HOL | Checks the nine structural rules for variables, universes, dependent functions and dependent pairs. Its proof coverage ends at that fragment. |
| Cubical Agda | Represents the rule inventory and records citations and omissions. It supplies no per-rule typing proofs. |

For refinement introduction, the declared premises include a witness of the
predicate instantiated at the proposed value. For quotient elimination, they
include evidence that the case function respects the relation. For modal
conjunction, every component has a typing premise and the conclusion has
sort `Prop`. The soundness of substitution, the correspondence of these
premises with Rust, and the consistency of the full calculus are separate
metatheoretic obligations.

## Running the audits

In a checkout of Verum, run these commands from the `core/` project
directory with the Verum CLI on your path. The first command reports declared
coverage and emits the Lean and Coq files under
`target/audit-reports/kernel-soundness/`. Its JSON `backend_models` entries count typing-schema derivations against all
38 catalogue rules. Lean and Coq each cover 28, Isabelle covers nine and Agda
covers zero. The authority fields read `external_replay: "not_run"` and
`implementation_correspondence: "not_established"`. The second command
lists classifications, citations and reasons for omission.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` regenerates the Lean (`KernelSoundness.lean`),
Coq (`kernel_soundness.v`), and Isabelle (`KernelSoundness.thy`) files
under `target/audit-reports/kernel-soundness/`, then invokes Lean through
`lake build`, Coq through `coqc`, and Isabelle through `isabelle build`.
`--backend` accepts `lean`, `coq`, `isabelle`, or `all`, and defaults to all
three replayable backends. With `--format json`, the driver also writes
`target/audit-reports/kernel-soundness/external-prover-replay.json`.
Install the Lean version named in `verification/external/lean/lean-toolchain`.
The Agda inventory in `verification/external/agda/KernelSoundness.agda`
is outside this CLI replay.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| JSON replay verdict | Interpretation |
|---|---|
| `SchemaElaborated` | The tool accepted its generated schema under the target's definitions and assumptions. |
| `IouOnly` | The replay driver reported an explicit admission marker. |
| `HardError` | The replay failed. The report includes diagnostic output. |
| `NotAvailable` | The selected tool or its project could not be found. With `--strict` this makes the command fail. |

The JSON summary distinguishes `execution_passes` from
`schema_elaboration_complete`. For example, a missing prover can be
advisory while leaving elaboration incomplete. Read the scope fields alongside
the process result. The driver reports `axiom_dependencies: "not_inspected"`
and `implementation_correspondence: "not_established"`.

To compare executable decisions on a set of certificates, use the differential
checker. It compares Rust and Lean acceptance or rejection for each input in the
battery. Its result applies to the certificates exercised. [Differential Lean checker](./differential-lean-checker.md)
