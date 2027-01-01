---
sidebar_position: 9
title: zk — Halo2 + STARK zero-knowledge
description: Halo2 + KZG10 (Plonk-style over BLS12-381) and STARK + FRI (PQ-secure, transparent setup). Two complementary zero-knowledge proof systems sharing a circuit-DSL design.
status: partial
status_detail: "Ring 5 (domain). Pure-Verum Halo2 + KZG10 and STARK + FRI engines; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} and core-tests/security/zk/stark/{air, prover} pass under the interpreter, while core-tests/security/zk/stark/verifier remains unverified and native AOT parity is tracked separately."
---

# `core.security.zk` — zero-knowledge proof systems

**Ring 5 (`domain`) — Pure-Verum Halo2 + KZG10 and STARK + FRI proof engines**

The module ships pure-Verum **Halo2 + KZG10** and **STARK + FRI** engines
(`core/security/zk/halo2/engine.vr` and `core/security/zk/stark/engine.vr`)
with zero C/C++ shims and zero unregistered runtime intrinsics. Both provide
circuit/AIR builders, iterative evaluators, proving, and verification. The
table gives characteristics of the underlying proof systems.

| System | Setup | PQ-secure | Proof size | Verifier time | Best for |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | universal SRS (one ceremony, any circuit) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | rollup proofs, recursive aggregation, short-life proofs |
| **STARK + FRI** | transparent (only choice of field + hash) | ✓ (collision-resistance only) | ~50–200 KB | ~5–15 ms | long-lived attestations, post-quantum deployments |

Both systems share the **circuit-DSL design pattern**: the user
constructs an immutable description of the relation to prove
(`Circuit` for Halo2, `Air` for STARK), then invokes the prover
with witness inputs. Verifier-side artifacts (`VerifyingKey` /
`AirVk`) are content-addressed.

---

## When to choose which {#choosing-a-proof-system}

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

### Quick start {#quick-start}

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
validates that exponent against the circuit before deriving proving and
verifying keys. The pure-Verum Halo2 engine (`core/security/zk/halo2/engine.vr`)
implements BLS12-381 `F_r` radix-2 Cooley-Tukey NTT/INTT and coset LDE,
universal KZG10 SRS ceremony (`setup`, `setup_with_entropy`, `verify`,
`serialize`, `load`) over BLS12-381 `G1`/`G2`, an iterative (zero-recursion)
`GateConstraint` flattener and evaluator, custom gates, selector booleanity,
Plonk copy-constraint permutation arguments, Halo2 lookup arguments, quotient
chunking, and batched multi-point KZG10 opening and batch verification.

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
├── engine.vr    — Pure-Verum STARK + FRI engine (fields, NTT, Merkle, DEEP-ALI, FRI)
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
    | Custom { public modulus: List<Byte> };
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

Or construct a record literal directly (`ProofParams { blowup_factor, num_queries, grinding_factor }`; all three fields are `public`).

### Proof generation and verification

The pure-Verum STARK engine (`core/security/zk/stark/engine.vr`) implements
the full proving and verification pipeline directly in Verum with no external
prover bindings:

- **Finite fields**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), Mersenne31 quadratic extension `F_{p^2}` (2-adicity 32), and arbitrary custom prime moduli via `BigUint`.
- **Polynomial & trace arithmetic**: Iterative radix-2 Cooley-Tukey NTT/INTT, coset low-degree extension, and iterative prefix-order `AirTerm` evaluation and degree bounding (zero recursion).
- **Commitments & FRI**: RFC 6962 domain-separated BLAKE3 Merkle trees, Fiat-Shamir sponge transcript, DEEP-ALI composition polynomial, FRI folding, proof-of-work grinding, and single/batch verification.

## Related modules

* [`core.security.ecc.bls12_381`](/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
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
