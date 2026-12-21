---
sidebar_position: 2
title: proof
description: Proof-carrying code bundles and refinement reflection — every public type.
status: regression-only
---

# `core.proof` — Proof infrastructure

Runtime support for proof-bundle storage, refinement reflection, tactic
combinators, and proof-kernel bridging. These containers retain artifacts;
constructing a bundle or attaching `@verify(certified)` is not logical
acceptance. The portable checker and scoped source elaborator are separate
from these runtime carriers; see the
[verification profile](../verification/knowledge-systems.md).

The library's older `core.verify.kernel_v0` model is also distinct from the native
checker. Its unfinished substitution/reduction routines must not be interpreted
as a verified implementation or a soundness proof of the production kernel.

| File | What's in it |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, bundle operations |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, SMT-LIB validation and rendering |
| `kernel_bridge.vr` | AST-to-kernel proof-term translation primitives |
| `tactics/` | Tactic combinators, default tactics, and custom-tactic registration |
| `contracts_old.vr` | Snapshot `old(...)` contract helpers |

---

## Proof-Carrying Code — `pcc.vr`

The Necula-style proof bundle: a VBC module can carry certificates
for the SMT goals its compilation discharged, so downstream consumers
can re-verify the proofs without invoking the whole compiler.

### `GoalHash`

```verum
type GoalHash is { digest: Text };         // SHA-256 of the SMT-LIB goal

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate`

```verum
type ProofCertificate is {
    goal_text: Text,                     // rendered SMT-LIB goal
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // solver-native proof term (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata`

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle`

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Running statistics are available on the bundle itself via
`b.metadata.certificate_count` and `b.metadata.total_duration_ms`
— `empty_bundle` initialises them to zero, `bundle_add` updates them
idempotently on goal-hash collisions (replacing any prior entry and
adjusting `total_duration_ms` by the delta without double-counting
`certificate_count`), `bundle_remove` decrements both when a digest is
present, and `bundle_clear` resets all entries while preserving
`compiler_version` and `source_path`. `GoalHash` and `ProofCertificate`
implement `PartialEq`, `Eq`, `Display`, and `Debug` (`GoalHash` also
implements `Hash` and `Clone`). To combine two bundles, fold `bundle_add`
over the entries of the second bundle's `certificates` map.

### Example

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Embedding into VBC

`verum_vbc` serialises a `ProofBundle` into the VBC archive's
`proof_certificates` section when `@verify(certified)` is in effect.
A consumer can:

- **trust** the certificate and skip verification;
- **re-verify** offline by feeding `cert.goal_text` + `cert.proof_object`
  back into the named `solver`;
- **reject** if the bundle is missing or invalid.

---

## Refinement reflection — `reflection.vr`

Lets user-defined pure predicates appear as definitions in the SMT
solver. The **soundness gate** enforces that only pure,
single-expression, closed functions are reflectable — the rest are
left uninterpreted by the
compiler.

### `ReflectedFunction`

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` validates parameter-to-sort length parity and rejects
unsafe SMT-LIB identifiers or sorts (returning `Maybe.None` rather than
panicking on untrusted input).

### `ReflectabilityVerdict`

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

A function is reflectable iff all three conditions hold. Typical
failure reasons: calls to IO, non-structural recursion without a
decreases measure, free variables captured from environment.

### SMT-LIB rendering

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emits `(declare-fun NAME (S₁ … Sₙ) S)` — an
  uninterpreted function declaration.
- `to_smtlib_axiom` emits `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — or `(assert (= (NAME) BODY))` for
  nullary functions. A universally-quantified equation rather than
  a recursive definition, so the solver stays in first-order
  fragments without needing `define-fun-rec` support.

### Example

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Compiler generates equivalent ReflectedFunction:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// The axiom form is what the solver sees:
let ax = to_smtlib_axiom(r);
```

Now `Sorted<Int> is List<Int> { is_sorted(self) }` is a usable
refinement, with `is_sorted` as a named predicate the SMT solver can
unfold on demand.

---

## Cross-references

- **[Verification → refinement reflection](/docs/verification/refinement-reflection)** — user surface.
- **[Verification → proofs](/docs/verification/proofs)** — theorem / lemma DSL producing these certificates.
- **[Architecture → SMT integration](/docs/architecture/smt-integration)** — how the solver consumes these types.
- **[Architecture → VBC bytecode](/docs/architecture/vbc-bytecode)** — the `proof_certificates` section of a VBC archive.
