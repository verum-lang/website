---
sidebar_position: 14
title: Program extraction
description: Curry-Howard lifting of constructive proofs into runnable code (Verum / OCaml / Lean / Coq), with native-binding wrappers via realize=.
---

# Program extraction

`verum extract` walks every `@extract` / `@extract_witness` /
`@extract_contract` marker in your project and emits the
**computational content** of each marked declaration as runnable
target-language code. It is the operational complement of `verum
export` (which exports `typed-ir` and `owl2-fs`, while refusing
external proof-assistant certificate formats with exit code `106`; see
[Proof export](./proof-export.md)).

## Quick Start {#quick-start}

Extract executable code directly from a formally verified pure function whose
proof obligations are erased at runtime:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Theoretical underpinning — the Curry-Howard correspondence

Type theory's foundational identification of *proofs* with
*programs* is what makes extraction make sense:

```text
                  Logic side                   Computational side
      ----------------------------       ------------------------------
      Proposition         A              Type                      A
      Proof of A          a : A          Term of type A            a : A
      Implication         A → B          Function type             A → B
      Conjunction         A ∧ B          Product type              A × B
      Disjunction         A ∨ B          Sum type                  A + B
      Universal quant.    ∀ x:A. P(x)    Dependent function   Π x:A. P(x)
      Existential quant.  ∃ x:A. P(x)    Dependent pair       Σ x:A. P(x)
      Negation            ¬A             Function to ⊥          A → Empty
      Equality (HoTT)     a = b          Path type             Path<A>(a,b)
      Refinement          {x:A | P(x)}   Sigma over Bool       Σ x:A. P(x)
```

A proof of `∀x. ∃y. P(x, y)` is therefore a function that, given any
`x`, produces both a `y` and evidence that `P(x, y)` holds. The
*computational content* is the function `λ x → y` itself; everything
else is the verifier's evidence.

`verum extract` tags the extraction kind in the emitted header comment
(`@extract` / `@extract_witness` / `@extract_contract`) and emits a
scaffold for the target you choose. (In the current emitter, all three
markers use the same `emit_scaffold` body lowering and do not synthesize
runtime contract assertions for `@extract_contract` or extract a proof
body for `@extract_witness`.)

### Why this matters in practice

- Code that ships to production was *already proved correct* in
  Verum's verifier. Extraction is not a separate proof step —
  it's the projection of the verified term onto a runnable
  surface.
- The extracted code does not depend on Verum at runtime; you
  can ship it to any environment that compiles OCaml / Lean / Coq
  or that runs Verum directly.
- Bug surface shrinks to *the lowerer*, the *target compiler*,
  and the *runtime* — none of which are in the proof TCB.

## 2. The three extraction modes

| Marker | What gets emitted | Typical use |
|--------|-------------------|-------------|
| `@extract` | declaration body (lowered pure core or scaffold) | concrete algorithms with verified pre/postconditions |
| `@extract_witness` | declaration proposition expression (tagged as `@extract_witness` in header) | constructive existence specifications |
| `@extract_contract` | declaration body tagged as `@extract_contract` in header (runtime contract assertion synthesis is not yet emitted) | boundary declarations marked for contract preservation |

Each marker accepts:

- An optional positional **target**: `verum` (default), `ocaml`,
  `lean`, or `coq`.
- An optional **`realize="<fn_name>"`** keyword that delegates to a
  hand-written native function instead of synthesising the body.

A single declaration can carry multiple `@extract` markers; all targets
write into a single flat output directory (`extracted/<decl>.<ext>`).

### 2.1 `@extract` — full body extraction

Use when the function or theorem has a meaningful
computational content you want as runnable code:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

After `verum extract`, `extracted/factorial.vr` emits the Verum target
scaffold. For non-Verum targets (`ocaml`, `lean`, `coq`), `emit_scaffold`
currently emits zero-argument unit scaffolds (`let factorial () = …`,
`def factorial : Unit := …`, `Definition factorial := … .`) without
lowering parameter lists or return types, so parameterized declarations
require wiring parameters before compiling under `dune`, `lake`, or `coqc`.

### 2.2 `@extract_witness` — witness-only extraction

Use to mark constructive theorems for witness extraction. In the current
emitter, `collect_extract_requests` lowers the theorem's `proposition`
expression into a zero-argument scaffold tagged with `@extract_witness`
rather than synthesizing an executable witness from the `proof` body:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — contract-preserving extraction

Marks a declaration whose refinement is intended to be checked at an
FFI or less-typed boundary:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

In the current emitter (`emit_scaffold`), `@extract_contract` records
the marker kind in the file header comment and emits the same lowered
body scaffold as `@extract` — automatic runtime assertion injection is
not yet generated.

## 3. Targets and per-target conventions

| Target | Extension | Comment | Block syntax | Module shape |
|--------|-----------|---------|--------------|--------------|
| `verum` | `.vr` | `//` | `{ … }` | re-check with `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Output paths default to `<project>/extracted/<decl-name>.<ext>`;
override with `--output <dir>`.

### 3.1 Coverage matrix

The OCaml / Lean / Coq lowerers are *partial-coverage by design* —
they translate the pure-functional core idiomatically and bail to
a metadata-comment scaffold for shapes outside their vocabulary.
The `verum` target is structural (signature + body verbatim) and
covers everything `verum check` accepts.

| Construct | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| Literals (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Variables / paths | ✓ | ✓ (mangled) | ✓ | ✓ |
| Binary ops (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Comparison (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bitwise (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / etc. | `&&&` / `\|\|\|` | ✗ (prefix-only) |
| Logical && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Concatenation `++` | ✓ | `@` | `++` | `++` |
| Unary `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Function calls | ✓ | ✓ | ✓ | ✓ |
| Method calls `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Field access `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Pipeline `\|>` | ✓ | ✓ (native) | ✓ (native) | `(f x)` (rewrite) |
| Tuples `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| TupleIndex `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Index `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (default needed) |
| NullCoalesce `a ?? b` | ✓ | match-on-Option | match-on-`some` | match-on-`Some` |
| Match expressions | ✓ | ✓ | ✓ | ✓ |
| Closures `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Match arm guards | ✓ | ✗ | ✗ | ✗ |
| Closures with `async` / `move` / context | ✓ | ✗ | ✗ | ✗ |
| Generic methods with `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutation, async, await | ✓ | ✗ | ✗ | ✗ |
| Record patterns / slice / range | ✓ | ✗ | ✗ | ✗ |

When a sub-shape is unsupported the lowerer returns `None` and
the emitter falls back to a metadata comment containing the
original Verum source for hand-translation:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

This keeps the file structurally well-formed (compiles as a stub)
without silently emitting wrong code.

### 3.2 Identifier mangling

OCaml has stricter identifier rules than Verum:

- Verum identifiers are alphanumeric + underscore — already valid
  in OCaml.
- Verum names beginning with a digit are prefixed with `_`
  (e.g. `1foo` → `_1foo`).
- Non-alphanumeric characters in user-defined names map to `_`
  (e.g. `plus.comm` → `plus_comm`).
- Top-level OCaml binding names (`mangle_ocaml_ident`) prefix leading
  ASCII uppercase names with `_` and lowercase the initial letter
  (e.g. `Foo` → `_foo`), whereas expression-level `ocaml_lower::mangle_ident`
  preserves uppercase variant constructors.

Lean and Coq emitters do not mangle identifiers.

### 3.3 String escaping

Each target's quote and escape conventions are honoured:

| Target | `"` | `\` | newline | non-ASCII |
|--------|-----|-----|---------|-----------|
| OCaml  | `\"` | `\\` | `\n` | passthrough (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | passthrough (UTF-8) |
| Coq    | `""` | passthrough | passthrough | passthrough |

## 4. The `realize="<fn_name>"` directive

`realize=` short-circuits the body-synthesis path: instead of
lowering the proof term, the emitter generates a thin wrapper that
delegates to the named native function. The verified surface
signature is preserved; the body becomes a single delegation call.

This is the canonical pattern for binding a verified specification
to a runtime intrinsic, foreign syscall wrapper, or hand-written
SIMD/assembly primitive — without losing the proof-checked types
at the boundary.

### 4.1 When to use it

- The proof captures the *contract* of a primitive that already
  exists in another runtime (libc, OpenSSL, a hardware intrinsic).
- The Verum body is a placeholder or pseudocode that is not the
  intended runtime path.
- You want the verifier to enforce a refinement at the call site
  but the actual computation must hit a hand-tuned implementation.

### 4.2 Per-target wrapper shapes

| Target | Wrapper |
|--------|---------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 Worked example — native `realize` binding {#4-3-worked-example-x25519-binding}

```verum
// Illustrative `@extract(ocaml, realize = ...)` binding for an X25519
// scalar multiplication wrapper (in the stdlib, `core/security/ecc/x25519.vr`
// binds directly via `@intrinsic("verum.x25519.scalar_mult")` rather than
// `@extract`). Passing `ocaml` explicitly selects `.ml` output; omitting
// the target defaults to `verum` (`.vr`).

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Body is a placeholder — the realize binding takes over
    // at extract time. The verifier still type-checks the
    // surface, so callers get the proof-checked signature
    // without paying for the in-Verum reference port.
    ...
}
```

After `verum extract` the OCaml output is:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

You can combine an explicit target with `realize=`:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Multiple targets, one binding

Stack `@extract` markers to fan a single realize binding across
target families:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. CLI workflow — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argument | Meaning |
|----------|---------|
| (no args) | walk every `.vr` under the manifest dir |
| `<file.vr>` | scan only the named file |
| `--output <dir>` | write into `<dir>/` (default `extracted/`) |

Exit codes:

- `0` — ran to completion (including when no markers are found or when
  individual unparseable files are counted as `skipped`).
- non-zero — IO error or hard CLI argument error.

`discover_vr_files` traverses the project tree via `walkdir::WalkDir`
(filesystem order, not sorted) and writes one file per extracted
declaration into `<output>/<decl>.<ext>`.

## 6. Audit trail and trusted boundary

Every emitted file carries a header that names:

1. The extraction kind (`@extract` / `@extract_witness` /
   `@extract_contract`).
2. The target.
3. The source `.vr` file the declaration came from.
4. Whether a `realize=` binding is in effect, and the bound
   native function's name.
5. Whether body lowering succeeded or fell back to the
   metadata-comment scaffold.

These five lines are stable, machine-readable, and meant to be
grep-able by downstream auditors:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Realize bindings are part of the trusted boundary — the verifier
proved the *surface*, not the native implementation. Track them
explicitly in your supply-chain audit.

## 7. Comparison — extract vs. export

| Axis | `verum extract` | `verum export` |
|------|-----------------|----------------|
| Output | runnable code / scaffolds | versioned typed IR (`typed-ir`) or OWL 2 Functional Syntax ontology (`owl2-fs`) |
| Default target | Verum (re-checkable) | none (must pass `--to`) |
| Supported targets | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (external proof-assistant formats `dedukti`, `coq`, `lean`, `agda`, `metamath` are refused with exit code `106` before writing) |
| Per-decl driver | `@extract*` typed attrs | single checked file (`typed-ir`) or project `@owl2_*` attributes (`owl2-fs`) |
| Default output path | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) or `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| `realize=` support | yes | no |

Use `verum extract` when you want **runnable code** derived from
verified declarations. Use `verum export --to typed-ir` or
`--to owl2-fs` for typed-AST or OWL 2 ontology artifacts; for checked
native proof certificates (`verum-native/1` / `.vproof`), see
[Proof export](./proof-export.md) and
[Native proof replay](../tooling/native-proof-replay.md).

## 8. Common patterns and recipes

### 8.1 Multi-target extraction

Emit the same verified definition into multiple target languages by
stacking `@extract` markers:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

CI pipeline (after wiring parameter signatures into any non-Verum unit scaffolds):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 Marking FFI exports with `@extract_contract` {#82-refinement-preserving-ffi-export}

Tag boundary declarations with `@extract_contract` so downstream review
and tooling know the refinement is contract-bearing (remembering that
the current `emit_scaffold` records `@extract_contract` in the header
comment without synthesizing runtime assertions yet):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Verified spec, hand-tuned implementation

Pin a verified surface to a hand-tuned routine without losing the
proof-checked signature:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // The Verum body proves the post-condition; the realize
    // binding routes runtime calls to the SIMD primitive.
    ...
}
```

### 8.4 Selective extraction

Walk only one file:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Useful for tight inner CI loops where the full project walk is
overkill.

## 9. Common pitfalls

- **Lowerer fallback is not failure.** A metadata-comment scaffold
  in OCaml/Lean/Coq output means the construct exited the
  partial-coverage subset; the verified Verum source is preserved
  in the comment. Either hand-translate or stick with the Verum
  target.
- **`realize=` skips body lowering entirely.** If you set
  `realize="..."` then the body is replaced with the delegation
  wrapper unconditionally — the lowerer is never consulted. Use
  this when you explicitly *want* the binding.
- **Target syntax is per-target idiomatic, not literal Verum.**
  `Eq` lowers to `=` in OCaml, `==` in Lean (Decidable runtime
  equality), `=?` in Coq (mathcomp Bool equality). Read the
  coverage table in §3.1 before relying on a specific surface.
- **Mangled identifiers (OCaml only).** Top-level OCaml output mangles
  `plus.comm` to `plus_comm` and leading-uppercase `Foo` to `_foo`. Lean
  and Coq emitters preserve Verum identifier names verbatim without mangling.
- **Match guards are bailed on.** A `match` arm with a `when`
  guard returns `None` from the lowerer (graceful fallback).
  Restructure as nested `if` inside the body for the partial
  lowerer to handle it.

## 10. See also

- **[Reference → Attribute registry](/docs/reference/attribute-registry#program-extraction)** — full attribute table.
- **[Reference → CLI commands](/docs/reference/cli-commands#verum-extract-file-output-dir)** — flag reference.
- **[Verification → Proof export](/docs/verification/proof-export)** — exporting *proof certificates* (rather than program content).
- **[Verification → CLI workflow](/docs/verification/cli-workflow)** — full verification CLI surface.
- **[Language → attributes](/docs/language/attributes)** — usage-level guide to attributes.
