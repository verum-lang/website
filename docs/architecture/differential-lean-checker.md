---
sidebar_position: 11
title: Differential Lean Checker
description: "Cert-by-cert agreement gate between Verum's trusted-base kernel and an independent Lean executable (verum_replay_checker). A 24-cert canonical battery is run through both; per-cert verdicts must agree. Where the tri-prover replay checks the meta-theory shape of the soundness export, this gate checks the operational kernel — same accept/reject judgements as a re-implementation."
---

# Differential Lean Checker

> Status: load-bearing CI gate. The 24-cert canonical battery is
> run through the trusted-base kernel and the Lean ReferenceChecker on
> every release; cert-by-cert verdict disagreement fails the audit.

## Quick start {#quick-start}

Run a bounded associativity law that independent proof checkers verify identically alongside its runtime check:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Why this gate exists

The schema audit checks the declared rule inventory and exports abstract
typing judgments. Lean and Coq can replay the supported rule schemas.
Isabelle checks the structural fragment. Agda records the inventory.
[External-prover verification](./external-prover-verification.md)

The differential checker asks whether the native checker and its Lean
counterpart accept or reject the same certificate.

A bug in either kernel that doesn't surface as a meta-theory shape
mismatch — a wrong de Bruijn shift, a missed eta case, an
incorrect substitution, an off-by-one in universe arithmetic — is
exactly the kind of bug the meta-theory checker can't catch. The
load-bearing fix is to **run the same certificate through both
implementations and compare verdicts**.

That's `--differential-lean-checker`.  See
[§5](#5-bug-class-this-gate-is-designed-to-catch) for the
representative bug class this design pattern surfaces.

## 2. The two kernels

| Kernel | Implementation |
|--------|----------------|
| **Trusted-base** | The kernel's bidirectional type checker over a de Bruijn `Term` calculus.  The verdict authority. |
| **Lean reference** | Independent re-implementation in Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) over a structurally-identical `Term` ADT. Mirrors the four hardened kernel invariants: η-completeness, universe-overflow guard, WHNF fuel ceiling, and claimed-type validation. |

The two implementations were authored separately against the same
typing-rule specification (`crates/verum_kernel/src/proof_tree.rs` and
`crates/verum_proof/src/proof_checker.rs`) — they are intended
to disagree only when one of them has a bug.

## 3. The 24-cert canonical battery

The battery
(`canonical_battery()` in `crates/verum_kernel/src/canonical_battery.rs`)
is hand-crafted to exercise every load-bearing kernel pathway and
lives in the kernel crate as a single source of truth: the same
24 certs flow through this gate (Rust↔Lean cross-language) **and**
through the in-process N-kernel gate
([three-kernel-differential](./three-kernel-differential.md)).
Editing the battery happens in one place; both gates pick up the
new coverage automatically.

### Accept-path certificates (15 certs — both kernels must accept)

| Cert ID | Term | Claimed type | Kernel rules exercised |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ at lowest universe |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ mid-tower |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var at `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var at `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Polymorphic identity (depth 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` of domain/codomain) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Universe tower-top boundary |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + outer binder lookup |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form at higher universe |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Identity arrow at `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Deep binder lookup (depth 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv via β/η reduction |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | Nested T-Pi-Form (depth 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Nested T-Lam-Intro (depth 2) |

### Reject-path certificates (9 certs — both kernels must reject)

| Cert ID | Term | Claimed type | Why rejected |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ violated (skips a universe level) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var unbound variable in empty context |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | T-Conv mismatch (function claimed as `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | T-App-Elim domain mismatch (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim applied to a non-function |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Exact universe successor must never wrap to `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | `claimed_type` validation: must itself be a type |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Nested T-App-Elim domain mismatch |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | T-Conv mismatch (function claimed as `U(1)`) |

Total: 24 certificates (15 accept + 9 reject). The battery is closed under
regression — any new defect discovered against the kernel adds a regression
entry to `canonical_battery()`.

## 4. The protocol

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 CanonicalCert entries      │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ trusted-base kernel│           │ Serialise battery  │
  │                    │           │ → JSON file        │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ for each cert      │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Run Lean exe       │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON verdicts    │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Cross-check          │
                 │ cert-by-cert ok      │
                 │ field parity         │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

The Lean executable (`verum_replay_checker`) is a Lake target
defined in `verification/external/lean/lakefile.toml`. The Rust
audit harness (`load_differential_battery()` in
`crates/verum_cli/src/commands/audit.rs`) builds it on demand (cached
after the first build), then invokes it with the battery JSON path as
its first command-line argument. Output is read from stdout, parsed,
and cross-compared against the Rust verdicts.

Verdicts compare by the `ok : Bool` field only — error tags are
stored for diagnostic reading but **not** required to match
between implementations (different error categories are an
implementation choice, not a correctness claim).

## 5. Bug class this gate is designed to catch

The differential pattern catches algorithmic divergences visible
only when two structurally-different kernels disagree on the same
input.  A representative case in the regression battery: the
universe-tower-top boundary.  When the kernel's certificate
verifier infers the kind of `claimed_type`, a `Universe(u32::MAX)`
triggers `UniverseOverflow` on its successor — even though the
`claimed_type` *is* a valid type at the top of the universe tower.
Lean's `Nat` is unbounded, so a naive Lean implementation accepts
the cert while the trusted-base kernel correctly rejects.

Verum's resolution: certificate verification treats
`UniverseOverflow` from the kind-check step as "claimed_type
lives at the top of the universe tower — still a type."  The
subsequent definitional-equality check on inferred-vs-claimed
catches any genuine type mismatch downstream.  The boundary cert
(`defect-2-univ-max-minus-one-ok`) is permanently part of the
regression battery.

## General trace certificates

The portable checker supports complete first-order datatype declarations,
owned constructors, dependent constructor fields, indexed families, dependent
induction and checked local definitions. Index domains form a dependent telescope;
constructor result indices and recursive-field indices must check against it.
`verification/certificates/check_indexed_induction.py` replays a general indexed
vector-length theorem and rejects changed indices or induction evidence. The
independent Lean reference checker consumes the same serialized certificate;
it does not select a proof rule from the theorem name or metadata.

`verification/certificates/generate_conservative_refinement.py` constructs
closed general proofs of finite execution and observation preservation. They
quantify over state and action types, transition functions, state-dependent
action lifting and projection. Step commutation is required at every executed
admissible action. The conclusion preserves visited states and the distinct
continue, stop and refuse outcomes, including terminal and refusal payloads.
Observation preservation additionally requires pointwise observation commutation.

Run the acceptance check from the Verum repository root:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

The runner uses the actual bounded native process and independent Lean replay.
Controls alter continuation state, outcome classification, payloads, recursive
admissibility and observation evidence while retaining the original formal
statement. Rejection must reach proof checking; a decode error or exhausted
resource budget does not count as a successful negative control.

These proofs are conditional execution laws. They do not establish learning,
search or selection quality, universal availability of an initial lifted state,
or a particular runtime's implementation of the transition and delivery
premises. Independent reference-checker agreement also does not constitute a
proof of the Rust checker's implementation correctness.

## 6. Running locally

Run the commands from the Verum repository root.
`verification/external/lean/lean-toolchain` selects the exact Lean version;
use that pin for local checks and CI rather than maintaining a second version.


```bash
# Default — runs trusted-base kernel + Lean exe, reports per-cert verdicts.
verum audit --differential-lean-checker

# JSON output for machine consumption.  Battery + Rust verdicts
# saved to target/audit-reports/differential-lean/battery.json;
# Lean verdicts and final verdict to stdout.
verum audit --differential-lean-checker --format json
```

Prerequisites:
- Lean 4 via elan: <https://leanprover.github.io/get_started/>
- The Lake build step is incremental: the initial build compiles
  `verum_replay_checker`, and subsequent runs reuse the cached binary.

## 7. Wiring in CI

The gate is part of `verum audit --bundle` (the umbrella audit).
Add to the GitHub Actions matrix alongside the tri-prover replay:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (required for both gates)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI failure mode: if any cert disagrees, the harness exits non-zero
and prints the disagreeing cert IDs alongside both verdicts. The
debug investigation pattern is:

1. Read the cert's `term` and `claimed_type` from the battery
   JSON.
2. Step both implementations (the native checker via `cargo test
   -p verum_proof` and `cargo test -p verum_kernel canonical_battery
   -- --nocapture`; Lean via `lake env lean` on `ReferenceChecker.lean`).
3. The kernel that produces the *wrong* verdict per the typing
   rules in `crates/verum_kernel/src/proof_tree.rs` and
   `crates/verum_proof/src/proof_checker.rs` is the one with the bug.

## 8. Maintenance

When **adding a new cert** to the battery:

1. Append a `CanonicalCert::accept(...)` or `CanonicalCert::reject(...)`
   entry to `canonical_battery()` in
   `crates/verum_kernel/src/canonical_battery.rs`. Use a stable kebab-case
   ID for future regression reference; `load_differential_battery()` in
   `crates/verum_cli/src/commands/audit.rs` projects directly from this
   single source of truth.
2. Run `verum audit --differential-lean-checker` and
   `verum audit --differential-kernel`. The updated battery must reach
   unanimous agreement before merge.

When **finding a kernel disagreement** (i.e., the gate failed):

1. Add a minimal failing regression cert to `canonical_battery()`.
2. Fix the misbehaving kernel(s) and document the defect class in the
   canonical battery comments and kernel unit tests.
3. Confirm the cert flips to unanimous agreement across all checkers.

## 9. Cross-references

- The scope and assumptions of the generated rule schemas are described in [External-prover verification](./external-prover-verification.md).
- [Trusted Kernel](./trusted-kernel.md) — the TCB this gate is one
  layer of differential second-opinion on.
- [`verum audit` CLI surface](../tooling/cli.md#kernel-soundness-band-13-gates)
  — full audit-flag table.
