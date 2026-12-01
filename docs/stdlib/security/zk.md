---
sidebar_position: 9
title: zk — Halo2 + STARK zero-knowledge
description: Halo2 + KZG10 (Plonk-style over BLS12-381) and STARK + FRI (PQ-secure, transparent setup). Two complementary zero-knowledge proof systems sharing a circuit-DSL design.
---

# `core.security.zk` — zero-knowledge proof systems

The module declares Halo2 and STARK interfaces. The STARK builder checks and
freezes an algebraic intermediate representation (AIR). Producing a proof,
computing a verifier-key digest, and verifying a proof require separate
cryptographic operations. The table gives characteristics of the underlying
proof systems.

| System | Setup | PQ-secure | Proof size | Verifier time | Best for |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | universal SRS (one ceremony, any circuit) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | rollup proofs, recursive aggregation, short-life proofs |
| **STARK + FRI** | transparent (only choice of field + hash) | ✓ (collision-resistance only) | ~50–200 KB | ~5–15 ms | long-lived attestations, PQ-roadmap deployments |

Both systems share the **circuit-DSL design pattern**: the user
constructs an immutable description of the relation to prove
(`Circuit` for Halo2, `Air` for STARK), then invokes the prover
with witness inputs. Verifier-side artifacts (`VerifyingKey` /
`AirVk`) are content-addressed.

---

## When to choose which

### Choose Halo2 if

* You need **tiny proofs** on the wire (1–2 KB vs 50–200 KB).
* You need **recursive proof composition** — proving N proofs in
  a single succinct outer proof, used by rollup aggregators.
* Your trust model accepts a one-shot universal SRS ceremony.
* You need maximum verifier speed for high proof volume.

### Choose STARK if

* You need **post-quantum security** out of the box. STARK rests
  only on collision-resistance of the underlying hash; lattice and
  pairing assumptions don't apply.
* You need **transparent setup** — no ceremony, no toxic waste.
* You're optimising for prover throughput on commodity GPUs.
* Your verifier can absorb 50–200 KB per proof.

The two systems are not mutually exclusive — a hybrid deployment
uses Halo2 for hot rollup paths and STARK for long-lived archival
attestations.

---

## Halo2 circuit layout

`core.security.zk.halo2` exports `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` and `precompute`.
The configuration assigns consecutive indices independently to advice,
instance, fixed and selector columns. `build(k)` consumes the configuration and
returns its columns, selectors, gates and lookups in declaration order. The
row count is `2^k` and must fit in a signed `Int`.

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Each gate needs at least one constraint. A lookup needs an allocated selector
and one fixed table column for each input expression. `set_membership_constraint`
adds a single-column lookup and rejects a table of the wrong kind.
`gate_count()`, `lookup_count()`, `selector_count()` and `column_count()` inspect
the stored layout.

`UniversalSrs.capacity_exponent()` gives its supported dimension. `precompute`
compares that exponent with the circuit before requesting a proving key and a
verifying key. Setup, key generation, proof generation, and verification require
cryptographic operations that are unavailable in the distributed backend.

## STARK + FRI — `core.security.zk.stark`

Reed-Solomon IOP with FRI low-degree-test. Post-quantum secure
under collision-resistance of the hash function. Transparent
setup. Used by StarkWare, RISC Zero, Plonky3, recursive zk-VM
designs.

### Sub-modules

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (poly over trace cells) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Algebraic Intermediate Representation

In a STARK, the prover's claim is "there exists a *trace* (a
sequence of N rows of K field elements each) such that:

1. every row except the last satisfies the *transition constraint*
   against its successor;
2. some specific cells satisfy the *boundary constraints*."

The AIR is the *language* in which both kinds of constraint are
expressed: low-degree multivariate polynomials over the trace columns.

### Field choice

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — SIMD-friendly, M31 family
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — NTT-friendly, Plonky3
    | Custom { modulus: List<Byte> };
```

### API surface

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` consumes the builder. It checks the power-of-two row count, positive
column count, representable byte length and public-input arity. Each transition
can reference the current or next row. Columns, boundary rows and polynomial
exponents are checked before the AIR is returned. `prove()` checks the input
count and trace shape before requesting proof generation. A partial final row
reports the actual trace length in bytes and the required bytes per row.


### Proof params

`ProofParams.{fast, production}` are preset budgets for the soundness/
size trade-off:

* `fast()` — 100-bit soundness, fast prover. Suitable for testnet,
  dev environments, low-stakes proofs.
* `production()` — 128-bit soundness, slower prover, larger proofs.

Or supply explicit `(blowup_factor, num_queries, grinding_factor)`.

### Proof generation and verification

A well-shaped trace still needs the STARK prover. The registered VBC operations
do not implement `verum.crypto.stark_prove`, `verum.crypto.stark_air_digest`
or `verum.crypto.stark_verify`. A call reaching one of those operations cannot
produce a proof or a verification result. The builder and its input checks run
independently of these operations.

## Related modules

* [`core.security.ecc.bls12_381`](/docs/stdlib/security/ecc#bls12-381--pairing-friendly-threshold-signatures)
  — pairing back-end for Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/docs/stdlib/hash#blake3) —
  Merkle commitment back-end for STARK.

---

## References

### Halo2

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
