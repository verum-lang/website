---
sidebar_position: 2
title: proof
description: Proof-carrying code bundles, refinement reflection, pre-state contract snapshots, standard tactic library, and kernel-bridge declarations.
status: partial
status_detail: "core.proof.pcc is stable and core.proof.{reflection, contracts_old, kernel_bridge} carry partial interpreter coverage (refinement reflectability, pre-state ContractsSnapshot and frame-obligation analysis, and K-Refine carrier aliases); core.proof.tactics remains unaudited. Runtime proof containers retain artifacts and do not themselves establish logical acceptance."
---

# `core.proof` — Proof infrastructure

`core.proof` sits in **Ring 4 (`language-services` in `core/rings.toml`)** and
provides Verum's standard-library proof infrastructure: Proof-Carrying Code
bundles, refinement reflection, pre-state contract frame analysis, the standard
tactic library, and kernel-bridge declarations.

`core.proof` declares its five submodules without re-exporting them at the root,
so consumers mount only the specific sub-surface they need (for example,
`mount core.proof.pcc.*;` or `mount core.proof.tactics.*;`).

:::warning{title="Containers and bridges do not establish logical acceptance"}
Runtime containers in `core.proof` retain proof artifacts and metadata;
constructing a `ProofBundle`, attaching `@verify(certified)`, or citing a
`kernel_bridge` declaration is **not** logical acceptance. The portable proof
checker and scoped source elaborator are separate from these runtime carriers;
see the [verification profile](../verification/knowledge-systems.md).

The library's `core.verify.kernel_v0` model is likewise distinct from the native
checker and must not be interpreted as a verified implementation or soundness
proof of the production kernel.
:::

## Choosing a proof submodule {#choosing-a-proof-submodule}

| Need | Use | Module |
| --- | --- | --- |
| Package and look up content-addressed SMT proof certificates in VBC modules | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Reflect pure Verum functions into SMT-LIB declarations and defining axioms | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Track pre-state `old(...)` contract snapshots and compute frame obligations | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Compose standard proof tactics (arithmetic, logical, structural, rewrite, meta) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Reference K-Refine precondition aliases and `@framework` kernel bridge types | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, bridge declarations | `core.proof.kernel_bridge` |
| Configure gradual verification levels/certificates or modal/linear/separation logics | [`core.verify`](./verify) or [`core.logic`](./logic) | Sibling verification & logic modules |

## Quick start {#quick-start}

Assemble a content-addressed `ProofBundle` using `core.proof.pcc` (verified **stable** under the interpreter):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Module map

| Submodule | Role | Key items |
|---|---|---|
| `core.proof.pcc` | Content-addressed Necula-style proof bundles | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Pure-function reflection to SMT-LIB declarations and axioms | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Pre-state `old(...)` contract snapshots and frame analysis | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Standard tactic library (8 submodules re-exported via `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | K-Refine precondition aliases and `@framework` bridges to kernel intrinsics | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 strict parameterised bridges, 20 zero-argument bridges |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` represents Necula-style proof bundles: a VBC module can carry
certificates for the SMT goals its compilation discharged so downstream
consumers can re-verify proofs offline without invoking the full compiler.

### `GoalHash`

```verum
public type GoalHash is { public digest: Text };   // deterministic hash of the SMT-LIB goal

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate`

```verum
public type ProofCertificate is {
    public goal_text: Text,              // rendered SMT-LIB goal
    public solver: Text,                 // e.g. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // solver-native proof term (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` and `ProofBundle`

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Certificates are stored in a `Map<Text, ProofCertificate>` keyed by goal-hash
digest, giving **O(1) amortised** lookup (`bundle_lookup`) and **O(1)** size
queries (`bundle_size`). Running statistics live on `b.metadata`:

- `empty_bundle` initializes `certificate_count` and `total_duration_ms` to `0`.
- `bundle_add` is idempotent on goal-hash collisions: replacing an existing
  digest updates `total_duration_ms` by the duration delta without
  double-counting `certificate_count`.
- `bundle_remove` removes a stale entry and decrements both counters when the
  digest is present (returning the bundle unchanged otherwise).
- `bundle_clear` drops all certificates and resets both counters while
  preserving `compiler_version` and `source_path`.

`GoalHash` and `ProofCertificate` implement `PartialEq`, `Eq`, `Display`, and
`Debug`; `GoalHash` also implements `Hash` and `Clone`. To merge two bundles,
fold `bundle_add` over the entries of the second bundle's `certificates` map.

### Example

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Embedding into VBC

`verum_vbc` serializes a `ProofBundle` into the VBC archive's
`proof_certificates` section when `@verify(certified)` is in effect. A consumer
can trust the certificate under its deployment policy, re-verify offline by
feeding `cert.goal_text` and `cert.proof_object` into the checker, or reject
archives with missing or invalid bundles.

---

## Refinement reflection — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` exposes the data model and SMT-LIB renderer that lets
pure, total, closed user predicates appear as defining axioms in the SMT solver
instead of remaining uninterpreted symbols.

### `ReflectedFunction` and SMT-LIB injection guards

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Because reflected axioms enter every downstream solver query, construction
enforces strict SMT-LIB v2.6 validation to prevent clause injection:

- `parameters.len()` must equal `parameter_sorts.len()`.
- `name` and every parameter name must satisfy `is_smtlib_simple_symbol`
  (non-empty ASCII letter or SMT-LIB v2.6 simple-symbol punctuation followed by
  the same plus digits; quoted `|...|` symbols are intentionally rejected).
- `return_sort` and every parameter sort must satisfy `is_smtlib_sort_safe`
  (non-empty, at most 256 bytes, balanced parentheses, and no `;`, `|`, `"`,
  `\`, DEL, or C0 control bytes other than space and tab).
- `reflected_fn` panics on violation; `try_reflected_fn` returns `Maybe.None`
  for untrusted or deserialized inputs.

### `ReflectabilityVerdict`

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

A function passes the soundness gate iff all three conditions hold: pure (no
`Mutates` / `IO` / `Async` / `Fallible` computational properties), provably
total, and closed (referencing only its parameters and already-reflected
symbols). `ReflectabilityVerdict` implements `PartialEq`, `Eq`, `Display`, and
`Debug`.

### SMT-LIB rendering

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emits `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` emits
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, or
  `(assert (= (NAME) BODY))` for nullary functions — staying inside first-order
  fragments without requiring `define-fun-rec`.

### Example

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Pre-state contract snapshots — `contracts_old.vr`

`core.proof.contracts_old` provides the standard-library data structures and
frame-analysis checker for postconditions that compare post-execution state to
pre-execution state via `old(expr)` (as in Eiffel, JML, Dafny, and SPARK).

:::note{title="Why the module is named contracts_old"}
The `_old` suffix refers to the **`old(expr)` pre-state snapshot operator** in
function postconditions — it is **not** a deprecation marker. This module is
current and load-bearing for mutating functions whose `ensures` clauses refer
to pre-call values.
:::

### Types and operations

Snapshots are backed by `Map<Text, Text>` and postconditions/frames by
`Set<Text>`, so lookups and membership checks run in **O(1) amortised** time and
frame analysis runs in **O(|old_refs| + |modifies|)** time.

| Type | Constructors & functions | Semantics |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Pre-state map keyed by location name; last write wins; `Maybe.None` (untracked) is distinct from `Maybe.Some("")` (tracked empty string) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Abstract reference to a location captured by `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Tracks locations read via `old(...)` and locations constrained in the post-state |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Declares the set of locations a function is permitted to modify |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Reports `locations_to_snapshot`, `unconstrained_modifications` (modified in frame but never referenced via `old(...)`), and `redundant_old_refs` (referenced via `old(...)` outside the frame, hence tautologically equal to post-state) |

### Example: checking frame obligations for a mutating contract

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Models: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Adding an unconstrained modified location surfaces a warning
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Standard tactic library — `tactics/`

`core.proof.tactics` organizes Verum's built-in proof tactics into eight
topic-specific submodules and publicly re-exports all of them so a single
`mount core.proof.tactics.*;` brings the full library into scope. Project-local
tactic definitions shadow imported cogs, which in turn shadow the standard
library.

### 1. Basic (`core.proof.tactics.basic`)

Zero-SMT structural closers tried first in discharge ladders:

| Tactic | Behavior |
|---|---|
| `refl()` | Closes syntactic reflexivity (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); does not simplify |
| `assumption()` | Closes the goal using the most recently declared matching local hypothesis |
| `trivial()` | Runs `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Closes the goal with an explicitly supplied proof term checked structurally by the kernel |
| `by_axiom(name: Text)` | Looks up and applies a registered axiom by name, preserving its framework attribution for audits |

### 2. Arithmetic (`core.proof.tactics.arithmetic`)

Order arithmetic attempts in `first { ... }` blocks from cheapest (`norm_num` /
`omega`) to most expensive (`nlinarith`):

| Tactic | Fragment |
|---|---|
| `norm_num()` | Constant literal normalization (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Quantifier-free linear integer arithmetic (LIA) over `Int` with constant scaling |
| `linarith()` | Linear real/rational arithmetic (LRA) over `Float` / `Real` |
| `nlinarith()` | Nonlinear polynomial arithmetic over integers and reals |
| `ring()` | Commutative-ring polynomial normalization (faster than nonlinear SMT for pure ring identities) |
| `field()` | Field normalization admitting division; emits `denominator != 0` side conditions |

### 3. Logical (`core.proof.tactics.logical`)

| Tactic | Behavior |
|---|---|
| `intro()` / `intro_as(name: Text)` | Introduces an implication antecedent (`P -> Q`) or universal binder (`forall x: T. P(x)`) |
| `split()` | Splits a conjunction goal `P && Q` into subgoals `P` and `Q` |
| `left()` / `right()` | Commits to the left or right branch of a disjunction goal `P \|\| Q` |
| `witness(term: Expr)` | Supplies a witness `t` for an existential goal `exists x: T. P(x)` |
| `auto()` | Default workhorse: `trivial` → `simp` → `intro` → structural connectives → `smt` fallback |
| `smt()` | Capability-routed SMT solver dispatch |
| `blast()` | Parallel portfolio search across multiple tactics (first success wins) |
| `by_contradiction()` | Classical proof by contradiction (negates goal and derives `False`) |

### 4. Structural (`core.proof.tactics.structural`)

Consumes the induction and case-analysis principles derived for Verum inductive
sum types (`type T is A | B(...)`):

| Tactic | Behavior |
|---|---|
| `induction(var: Hypothesis)` | Structural induction on `var`, opening one subgoal per constructor with induction hypotheses for recursive positions |
| `induction_on(measure: Expr)` | Well-founded induction on a decreasing measure `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Non-inductive case split over `var`'s variants with fresh payload names |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Case split naming each constructor payload explicitly |
| `case(prop: Expr)` | Classical case split on a proposition (`P` and `¬P`) |
| `cases(var: Hypothesis)` | Shorthand for `destruct` followed by closing every branch with `trivial` / `auto` |

### 5. Rewrite (`core.proof.tactics.rewrite`)

| Tactic | Behavior |
|---|---|
| `simp()` | Normalizes with the active simplification set until fixpoint |
| `simp_with(lemmas: List<Expr>)` | Runs the simplifier restricted to an explicit lemma list |
| `rewrite(eq: Expr)` | Rewrites occurrences of `a` to `b` given `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Rewrites occurrences of `b` to `a` given `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Expands or re-folds a `@logic`-annotated definition |
| `change(new_goal: Expr)` | Replaces the goal with a definitionally equal expression |
| `symm()` | Flips `a == b` to `b == a` |
| `trans(mid: Expr)` | Splits `a == c` into `a == mid` and `mid == c` |
| `congr()` | Congruence on matching head symbols (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Combinators (`core.proof.tactics.combinators`)

| Tactic | Surface / programmatic semantics |
|---|---|
| `skip()` / `fail()` | Monoid identities: `skip` succeeds without changing state; `fail` always fails |
| `seq(first: Tactic, then: Tactic)` | Sequential composition (`first; then`) running `then` on every subgoal produced by `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Try `primary`; on failure run `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Best-effort `try { body }` (equivalent to `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Bounded repetition up to `count` steps (stops on failure or unchanged goal) |
| `repeat_until_done(body: Tactic)` | Unbounded repetition halting automatically when the goal stops changing |
| `first_of(alternatives: List<Tactic>)` | Tries alternatives in order and keeps the first success |
| `all_goals(body: Tactic)` | Applies `body` independently to every open subgoal; fails if any subgoal fails |
| `focus(index: Int, body: Tactic)` | Restricts execution to the `index`-th subgoal |
| `case_focus(label: Text, body: Tactic)` | Focuses on a named subgoal introduced by `intro_as` or `case` |
| `per_goal_split(branches: List<Tactic>)` | Distributes `branches` one-to-one across open subgoals (fails on count mismatch) |
| `solve(body: Tactic)` | Total-discharge guard: runs `body` and fails if any goal remains open |

Combinator algebraic laws enforced by the tactic simplifier:

- `skip ; t ≡ t` and `t ; skip ≡ t` (left/right identity for sequencing)
- `(t ; u) ; v ≡ t ; (u ; v)` (associativity)
- `fail | t ≡ t` and `t | fail ≡ t` (left/right identity for alternation)
- `repeat_n(0, t) ≡ skip` and `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail` whenever goals remain open

### 7. Forward reasoning (`core.proof.tactics.forward`)

| Tactic | Behavior |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Proves an intermediate fact `ty` via `proof` and binds it as `name` in the local hypothesis context |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Applies a lemma with explicit type/term instantiation arguments in declaration order |

### 8. Tactic meta-primitives (`core.proof.tactics.meta`)

| Tactic | Behavior |
|---|---|
| `quote(body: Tactic)` | Defers a tactic expression as a manipulable handle |
| `unquote(handle: Tactic)` | Executes a quoted tactic handle (satisfies the structural round-trip law `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Captures an immutable value snapshot of the current goal expression for shape-based dispatch |
| `hypotheses_intro()` | Captures a value snapshot of the current local hypothesis list |

### Example: combining forward chaining and discharge guards

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Kernel bridge — `kernel_bridge.vr`

`core.proof.kernel_bridge` exposes `@framework` axiom declarations paired with
algorithmic kernel dispatchers in `crates/verum_kernel/` (inspected via
`verum audit --kernel-intrinsics` and `verum audit --kernel-discharged-axioms`).

:::warning{title="Trust boundary"}
Every declaration in `core.proof.kernel_bridge` is a `@framework` axiom, not a
standalone Verum proof body. Citing a bridge axiom records the dependency on the
corresponding Rust kernel module in the audit graph; it does not construct a
concrete semantic model or discharge independent theorem premises.
:::

### K-Refine precondition aliases

Four refinement-type aliases lift kernel-dispatcher preconditions directly into
argument types so invalid calls fail at type-construction time under the kernel's
`K-Refine` rule before reaching the dispatcher:

| Alias | Definition | Role |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Non-empty diagram sizes, fibre counts, and witness level counts |
| `NonNegInt` | `Int{>= 0}` | Non-negative ordinal levels, truncation indices, and universe indices |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-category or higher levels (e.g. straightening, epi-mono factorisation) |
| `True` | `Bool{== true}` | Mandatory boolean precondition witnesses (Giraud axioms, Pronk BF1–BF5, SAFT conditions) |

### Strict parameterised bridges

| Axiom | Parameters | Underlying kernel routine |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | `identity_is_equivalence` kernel rule |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Zero-argument kernel bridges

| Family | Axioms |
|---|---|
| Yoneda & Kan extensions | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Fibrations & straightening | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Adjunctions & reflective subcategories | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Equivalences, limits & truncation | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Factorisation, fractions & toposes | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Foundations, tactics & audit gates | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Conformance status

| Submodule | Status | Conformance suite & notes |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, `ProofBundle` add/lookup/remove/clear/idempotence |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` and `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — pre-state `ContractsSnapshot` (`None` vs `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame`, and `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Eight standard tactic submodules |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — K-Refine carrier aliases (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); `@framework` kernel-bridge axioms are separate |

## See also

- **[Verification → refinement reflection](/docs/verification/refinement-reflection)** — user guide to `@logic` reflection.
- **[Verification → proofs](/docs/verification/proofs)** — theorem and lemma syntax producing proof certificates.
- **[Verification → tactic DSL](/docs/verification/tactic-dsl)** — writing custom tactics and combinators.
- **[Verification → contracts](/docs/verification/contracts)** — `requires`, `ensures`, and `old(...)` postconditions.
- **[Verification → trusted kernel](/docs/verification/trusted-kernel)** — native proof checker architecture.
- **[Architecture → SMT integration](/docs/architecture/smt-integration)** — how the solver consumes reflected axioms and certificates.
- **[Architecture → VBC bytecode](/docs/architecture/vbc-bytecode)** — the `proof_certificates` section of a VBC archive.
- **[Stdlib → verify](/docs/stdlib/verify)** — verification levels, attempt policy, certificates, and soundness inventories.
- **[Stdlib → meta](/docs/stdlib/meta)** — `core.meta.tactic` and compile-time metaprogramming.
