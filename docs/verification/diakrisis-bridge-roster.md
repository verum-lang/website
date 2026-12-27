---
sidebar_position: 7
title: Diakrisis Bridge Roster
description: Trusted-boundary surface — explicit, named admits surfacing
  preprint-blocked type-theoretic results into the Verum kernel.
---

# Diakrisis Bridge Roster

The **Diakrisis bridge** mechanism makes preprint dependencies in the
Verum kernel **explicit at the kernel surface** rather than silent
in proof bodies. Each bridge admit names a specific Diakrisis result
(paragraph + theorem number) and is surfaced via the
[`BridgeAudit`](#bridgeaudit-api) audit trail.

## Quick start {#quick-start}

Model a bridge roster record pairing each bridge identifier with its discharge verdict:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Why Bridges?

When a proof kernel encounters a type-theoretic obligation outside its
decidable fragment, a binary choice between **reject** (the proof fails)
and **silently admit** (an implicit assumption discharges the goal) is
unsatisfactory for an auditable proof assistant.

Named bridge admits provide a third option: the kernel records WHICH
Diakrisis result is being admitted, classifies its algorithmic
decidability regime, produces a structured audit trail, and surfaces the
dependency to downstream auditors via `verum audit --bridge-admits`.

## Roster

The complete inventory of bridge admits in
`verum_kernel::diakrisis_bridge::BridgeId` respects the Diakrisis §16
decidability trichotomy (`DecidableOnDConv`, `UndecidableRequiresWitness`,
and `ConditionalAxiom`):

| `BridgeId` | Audit string | Decidability regime | Diakrisis result | Kernel consumer |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Theorems 16.5 & 16.10 (modal rewrite confluence on `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Theorems 16.5 & 16.10 (quotient canonical-rep gated to `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Theorem 16.7 (general `~_gauge` undecidability) + Theorem 16.6 (`Σ₁` witness check) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Theorem 14.3 (cohesive triple adjunction `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Proposition 5.1 [C] / MSFS `(O-AC2)` / Axiom A-3 (`σ_α / π_α` `τ`-witness) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lemma 131.L4 (extended Drake reflection beyond `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Confluence of Modal Rewrite

**Statement** (preprint, paraphrased): the rewrite system over the
modal operators `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (cohesive
modalities) is confluent and canonicalizable on the convergent fragment
`D_conv` (Definition 16.3a, Theorems 16.5 & 16.10). Two distinct
reductions of a modal-bearing term in `D_conv` meet at a common further
reduct.

**Why preprint-blocked**: the proof relies on the cohesive triple
adjunction `(∫ ⊣ ♭ ⊣ ♯)` interaction with `Box`/`Diamond` necessitation,
which lacks an in-kernel structural common-reduct algorithm. The
Diakrisis preprint contains the proof; the kernel records an explicit
bridge admit while the structural algorithm remains external.

**Where invoked**: `verum_kernel::round_trip::canonical_form` —
when the iteration budget (`CANONICALIZE_ITERATION_BUDGET = 64`) is
exhausted, `admit_confluence_of_modal_rewrite` records
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Promotion path**: replacing the body of
`admit_confluence_of_modal_rewrite` with the structural common-reduct
computation transitions previously admitted call sites from
`audit = {diakrisis-16.10}` to `audit = {}`, monotonically shrinking the
trusted boundary.

### Diakrisis 16.10 (`D_conv`) — Quotient Canonical Representative {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Statement**: decidable canonical-representative selection for
`Quotient(base, equiv)` **strictly gated to the convergent fragment
`D_conv`** (Definition 16.3a, Theorems 16.5 & 16.10).

**Important boundary**: this bridge MUST NOT cite Theorem 16.7. Theorem
16.7 proves the opposite — that general `~_gauge` equivalence is
algorithmically undecidable even for finitely axiomatized theories
(via Novikov–Boone / Adian–Rabin). General finitely axiomatized and
recursively enumerable presentations are rejected with
`QuotientSelectionError::UndecidableOutsideDConv` without mutating
`BridgeAudit`.

**Preconditions (`ConvergentFragmentCert`)**: `check_d_conv_membership`
and `admit_quotient_canonical_representative` verify all three
Definition 16.3a requirements before recording
`diakrisis-16.10-dconv`:

1. `presentation` is `EquationalPresentation::GroundCongruenceClosure`
   or a certified `EquationalPresentation::ConvergentTrs` (oriented
   rules, non-empty confluence certificate, and well-founded termination
   measure) — never `GeneralFinitelyAxiomatized` or
   `RecursivelyEnumerable`.
2. `finite_skeleton_objects` is a non-empty finite object skeleton for
   `Syn_fin(α)`.
3. `gauge_orbit_bound` is a positive finite upper bound on
   `|Orb_D(α)|`.

**Where invoked**: `admit_quotient_canonical_representative` and the
unified entry point `select_quotient_representative` under
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — General Gauge Equivalence Witness {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Statement**: outside `D_conv`, general `~_gauge` equivalence is
algorithmically undecidable (Theorem 16.7) and at most `Σ₁`
semi-decidable via verification of an explicit finite equivalence
certificate (Theorem 16.6).

**Validation (`GaugeEquivalenceWitness`)**: callers outside `D_conv`
supply a `GaugeEquivalenceWitness` carrying endpoints `(lhs, rhs)`,
non-empty `forward_morphism` / `inverse_morphism`, and invertible 2-cell
witnesses `left_round_trip_cell` / `right_round_trip_cell` (rejecting
unproved `CoreTerm::PathTy` formations and mismatched `Refl(_)`
endpoints via `QuotientSelectionError::InvalidGaugeWitness` without
mutating `BridgeAudit`).

**Where invoked**: `admit_general_gauge_equivalence_with_witness` and
`select_quotient_representative` under
`QuotientSelectionGate::ExplicitGaugeWitness`, recording
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Cohesive Adjunction Unit/Counit

**Statement**: unit/counit naturality for the `(∫ ⊣ ♭ ⊣ ♯)` cohesive
adjunction triple.

**Why preprint-blocked**: required for `Flat(Sharp(x))` and
`Sharp(Flat(x))` collapse on the appropriate adjunction side.
Diakrisis 14.3 contains the proof.

**Where invoked**: `admit_cohesive_adjunction_unit_counit` (unwired in
`canonical_form`; reserved for cohesive-adjunction rewrites).

### Diakrisis A-3 — K-Eps-Mu τ-Witness

**Statement**: `σ_α / π_α` `τ`-witness construction for the `K-Eps-Mu`
naturality rule (Proposition 5.1 [C] / MSFS `(O-AC2)` / Axiom A-3).
Concretely: given a 2-functor `M` and an articulation `α`, construct the
natural equivalence `τ : ε ∘ M ≃ A ∘ ε`.

**Why preprint-blocked**: the witness is the `Code_S` morphism
combined with `Perform_{ε_math}` naturality through Axiom A-3. The
preprint contains the full construction; in-kernel mechanisation is
pending.

**Where invoked**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
records `EpsMuTauWitness` (`diakrisis-A-3`) for non-identity canonical
naturality squares after the decidable structural gates accept.

**Decidable gate coverage**: depth-preservation, free-variable-
preservation, and β-normalisation invariance gates are decidable
and do not invoke the bridge — they cover the core decidable fragment
plus the `K-Adj-Unit/Counit` identity sub-cases.

### Diakrisis 131.L4 — Extended Drake Reflection

**Statement**: `κ_n → κ_n` Drake reflection at arbitrary inaccessible
levels `n ≥ 3`, beyond the Theorem 134.T tight `κ_2` bound.

**Why preprint-blocked**: Theorem 134.T establishes that the `κ_2`
universe is sufficient for the `(∞,2)`-stack model; Lemma 131.L4
extends Drake-reflection closure to higher `κ`-tower levels via a
multi-step ascent argument that remains unmechanised in the kernel.

**Where invoked**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
admits this for any ascent involving `KappaN(n)` with `n ≥ 3` or
multi-step jumps `κ_s → κ_t` with `t > s + 1`.

## BridgeAudit API

The audit trail is `verum_kernel::diakrisis_bridge::BridgeAudit`.
Its surface:

`BridgeAudit` is an opaque audit collector with the following
operations:

| Operation       | Effect |
|-----------------|--------|
| `new()`         | Construct an empty audit. |
| `record(bridge, context)` | Log that `bridge` was admitted at `context`. Idempotent on `(bridge, context)` pairs. |
| `admits()`      | Return the recorded `BridgeAdmit` entries in insertion order. |
| `is_decidable()`| Return `true` iff the audit trail is empty (no bridge admits recorded). |
| `bridges()`     | Return the sorted, deduplicated `as_audit_str()` identifiers recorded in this audit trail. |

**Idempotence invariant**: `record(bridge, ctx)` is idempotent on
`(bridge, context)` pairs. The same bridge invoked from the same
callsite logs once.

**Decidability invariant**: `audit.is_decidable() == audit.admits().is_empty()`.
A run that completes within the decidable fragment leaves the audit
empty.

## Strict-Stronger Invariant

Every bridge-extended checker is **strictly stronger** than the core
decidable fragment:

> ∀ pair `p` accepted by the core decidable checker, `p` is also
> accepted by the bridge-extended checker with an empty audit
> (`audit.is_decidable() == true`).

Pairs that require a bridge admit produce **non-empty audit trails**.
The trusted boundary monotonically shrinks as bridges are replaced by
in-kernel structural algorithms.

## Auditor Workflow

External auditors use `verum audit --bridge-admits` (schema version 1
JSON) to enumerate every theorem in a corpus that relies on a bridge
admit. A clean run reports:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

A non-empty footprint:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Foreign Proof Export Boundary

`verum export` currently **refuses** foreign proof targets (`lean`, `coq`,
`agda`, `dedukti`, and `metamath`) before creating or modifying output files
(exit code `106`), because exact statement-preserving project translation is
not yet enabled. See [Proof Export](proof-export.md) for the admission
requirements and currently enabled targets (`typed-ir` and `owl2-fs`).

Inside the internal `verum_codegen::proof_export` rendering components, bridge
admits are represented as explicit target-level assumptions rather than hidden
derivations:

| Target renderer | Representation of a bridge admit |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (unbodied symbol) |
| Metamath | `$a` axiom statement at the corresponding label |

Until foreign proof export satisfies full statement preservation and target
checker replay, `verum audit --bridge-admits` is the authoritative audit trail
for bridge assumptions.

## Promoting a Bridge to a Structural Algorithm {#v3-promotion-roadmap}

When a Diakrisis bridge becomes mechanisable, promoting it to an
in-kernel algorithm is a localized change:

1. Replace the body of `admit_<bridge>` with the structural algorithm.
2. The `BridgeAudit` machinery is unchanged — every call site that
   previously recorded an admit completes without invoking `audit.record`.
3. The `verum audit --bridge-admits` walker reports `0` for the
   discharged bridge.
4. Downstream audit trails and any future foreign proof exporter no longer
   carry a bridge assumption for that rule.

The trusted boundary shrinks monotonically.

## Audit Reports

The bridge-admits audit emits machine-parseable JSON (`schema_version: 1`) on
standard output when invoked with `--format json` (redirectable to a file such
as `audit-reports/bridge-admits.json`). Sample:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Consume in CI:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Compare against baseline; fail if any bridge count increased.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## See Also

- [Trusted Kernel](trusted-kernel.md) — core K-rule reference
- [Proof Honesty](proof-honesty.md) — corpus-wide theorem-body audit
- [Proof Export](proof-export.md) — enabled export targets, foreign proof target refusal, and certificate boundaries
- [Framework Axioms](framework-axioms.md) — `@framework(name, "citation")` attribution
