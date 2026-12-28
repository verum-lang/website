---
title: Operational coherence (VVA-6 stdlib surface)
sidebar_position: 20
description: "Standard-library carriers, three-valued decidability verdicts, and verification levels for alpha-cert / epsilon-cert operational coherence."
---

# Operational coherence (VVA-6 stdlib surface)

VVA Part B's **VVA-6** chapter specifies an operational coherence discipline
relating α-certificates and ε-certificates (the AC/OC duality from MSFS §10
and Diakrisis 18.T₁ / 18.T₂ / 18.T₃). While the full kernel-level decision
rule remains pending, the standard library provides the typed carrier protocol,
round-trip witness representation, three-valued decidability verdict, and
verification-level surface that both user code and the audit walker consume.

## Quick Start {#quick-start}

Prove a multi-clause postcondition (`result >= a`, `result >= b`, `result >= 0`)
under `@verify(formal)` so the same contract discharges coherently across
verification strategies:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Coherent strategies on the verification ladder

The three operational-coherence strategies are shared across the
compiler AST (`verum_ast::attr::VerificationMode`) and the standard library
(`core.verify.level.VerificationLevel`):

| Strategy | ν | Behavior |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + symbolic ε-claim. Polynomial-time; CI budget ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + runtime ε-monitor. Trace-bounded; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | α/ε bidirectional check (strict). Single-exponential; ≤ 30 min |

`core.verify.level.VerificationLevel` exposes 12 variants (`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), while the
compiler AST `verum_ast::attr::VerificationMode` defines 14 variants (the same
12 plus `ComplexityTyped` for `@verify(complexity_typed)` and `Assume` for
`@verify(assume)`).

The predicate `requires_coherence_checker(level)` returns `true` iff `level` is
one of the three Coherent variants, allowing verification dispatch to distinguish
operational-coherence obligations from the standard SMT portfolio.

## `core/verify/coherence.vr` — stdlib surface

The `core.verify.coherence` module exports the round-trip witness, verdict
classifier, bidirectional carrier protocol, helper projections, and identity
reference instance:

```verum
mount core.verify.coherence;

// Constructive witness for the Diakrisis 108.T round-trip identity
// α → ε(α) → α(ε(α)) ≃ α and dual ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Three-valued classifier for α-cert ⟺ ε-cert correspondence.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` also implements `PartialEq`, `Eq`, `Display`, and `Debug`.

### `RoundTripWitness` variants

* **`RoundTripWitness.Identity`** — trivial constructive identity witness when
  α-cert and ε-cert coincide by construction (for example, auto-induced
  `epsilon(α)` enactments).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — explicit witness
  carrying the paired articulation and enactment tags establishing the
  round-trip equivalence.

### `CoherenceVerdict` variants

* **`CoherenceVerdict.Decidable`** — finitely-axiomatised theorem; α/ε both
  terminate in single-exponential time per Diakrisis 18.T₂. This is the verdict
  expected for a production-ready coherence row.
* **`CoherenceVerdict.SemiDecidable { bound }`** — a semi-decision procedure
  exists without a uniform termination bound (for example, framework
  axiomatisations spanning an inaccessible cardinal such as Lurie HTT or
  Schreiber DCCT). `bound` carries citation text describing the semi-decision
  procedure shape.
* **`CoherenceVerdict.Undecidable { reason }`** — α-cert / ε-cert
  correspondence is undecidable in general (for example, classifying-stack-aware
  MSFS theorems where gauge-equivalence checking is co-RE).

`coherence_verdict_is_decidable` returns `true` only for
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` renders `"Decidable"`,
`"SemiDecidable"`, or `"Undecidable"` for structured audit output.

### `CoherenceCert` accessors

Each accessor borrows the certificate; references to its articulation and
enactment remain tied to that borrow. Both concrete certificates and borrowed
`dyn CoherenceCert` values support classification. Implementations must keep
`round_trip_witness`, `is_round_trip_id`, and `verdict` pure.

`verify_alpha_epsilon_correspondence` returns the certificate's declared
verdict, and `cert_is_production_ready` requires both a present round-trip
witness (`is_round_trip_id()`) and a `CoherenceVerdict.Decidable` verdict.

| Accessor | Returns | What it certifies |
|---|---|---|
| `theorem_identifier()` | `Text` | Stable identifier for the certified theorem (used by audit walkers to cross-reference) |
| `articulation_witness()` | `&Articulation` | AC-side α-cert projection (framework + citation) |
| `enactment_witness()` | `&Enactment` | DC-side ε-cert projection (inferred α + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Constructive witness for `α(ε(α)) ≃ α` and `ε(α(ε)) ≃ ε`; `Maybe.None` when no round-trip witness is established |
| `is_round_trip_id()` | `Bool` | Derived query: `true` iff `round_trip_witness()` is `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Three-valued decidability classification |

## Concrete reference instance

`IdentityCoherenceCert` is the drop-in instance for the trivially-coherent
identity case — theorems whose α-cert and ε-cert coincide (for example,
theorems whose ε is the auto-induced `epsilon(α)` per VVA §11.3, where
`α(epsilon(α)) = α` is the Diakrisis 108.T auto-induced round-trip):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` returns `Maybe.Some(RoundTripWitness.Identity)` from
`round_trip_witness()`, `true` from `is_round_trip_id()`, and
`CoherenceVerdict.Decidable` from `verdict()`.

## Audit walker and kernel-rule boundary

`verum audit --coherent` (and `--format json`) scans project declarations for
`@verify(coherent)`, `@verify(coherent_static)`, and
`@verify(coherent_runtime)` annotations. While the kernel-level bidirectional
correspondence rule remains pending, the audit walker lists each matching
declaration with `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

User code can construct concrete `CoherenceCert` instances through
`core.verify.coherence` today, and `verify_alpha_epsilon_correspondence`
provides the stable call-site signature that kernel-rechecked correspondence
checking docks into.

## `core/verify/level.vr` — `VerificationLevel`

`core.verify.level.VerificationLevel` exposes all 12 verification strategies in
monotone ν-ordinal order:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

All projection helpers in `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker`, and `is_stricter_than`) handle all 12 variants:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

In `emits_certificate`:

* `VerificationLevel.Coherent` returns `true` (emits a `CoherenceCert`
  bidirectional witness).
* `VerificationLevel.CoherentStatic` and `VerificationLevel.CoherentRuntime`
  return `false` (symbolic SMT verdict or runtime trace-bounded monitoring
  only).

## Related surfaces

* **[Gradual verification](./gradual-verification.md)** — full verification
  strategy ladder including the Coherent variants.
* **[Audit protocol](../architecture-types/audit-protocol.md)** — catalog of
  `verum audit` gates including `verum audit --coherent`.
* **[AC/OC dual layer](./actic-dual.md)** — `core.action.*` Articulation /
  Enactment carriers underpinning the bidirectional witness.
* **[MSFS coordinate](./msfs-coord.md)** — `(Framework, ν, τ)` projection for
  theorems carrying Coherent verify levels.
