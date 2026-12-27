---
sidebar_position: 18
title: Attributes
description: "Compile-time @name annotations in Verum: derives, memory layout, verification, FFI, optimisation, tests, and conditional compilation."
---

# Attributes

Attributes (written `@name` or `@name(args)`) are compile-time annotations
attached to the declaration, block, field, variant, match arm, or loop that
immediately follows them. They control protocol derivation, memory layout,
verification strategy, FFI linkage, optimisation hints, testing, and
conditional compilation.

This page is the usage guide. For the complete per-attribute table and
validation codes, see the
**[Attribute registry](/docs/reference/attribute-registry)**.

## Quick Start {#quick-start}

Combine `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, and `@inline(always)` on a
type and helper function in one runnable file:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Syntax

```verum
@derive(Clone, PartialEq)                  // on a type
@verify(thorough)                          // on a function
@cfg(feature = "gpu")                      // on any item or block
@test                                      // marks a unit test
public fn api_entry() { ... }
```

Forms:

- `@name` — bare attribute.
- `@name(arg1, arg2)` — positional arguments.
- `@name(key = value)` or `@name(key: value)` — named arguments (`=` is
  preferred in new code; both `=` and `:` are accepted by the grammar).

Attributes always attach to the **following** item. Module-level attributes
(such as `@profile(systems)`, `@no_implicit_prelude`, or `@cfg(...)`) are
placed directly above the `module` header. Verum uses the `@` prefix
uniformly and has no bracketed attribute syntax.

## Common attribute families

### Derives — `@derive(...)`

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

On the ordinary source compilation path, the compiler expands:

- `Clone` (with optional `@clone(copy)` on `Copy` fields), `PartialEq`, `Eq`,
  and `Hash` for nominal records and sum types.
- `Ord` and `Default` for non-empty project records (`PartialOrd` is supplied
  automatically by the standard library blanket implementation for `Ord`).

Requesting an unsupported protocol in `@derive(...)` emits warning `W0507`;
implement that protocol explicitly with `implement Proto for T { ... }`. See
**[Derived protocol implementations](/docs/language/meta/derives)**.

### Layout — `@repr`, `@align`, `@packed`, `@bitfield`

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C-compatible layout
@repr(transparent) type Wrapper is (Int);                   // identical layout to inner
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // force 16-byte alignment
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // remove inter-field padding

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` is valid **only on types** (never on functions). `@bitfield` cannot be
combined with `@repr` or `@packed`.

### Verification — `@verify`

```verum
@verify(runtime)           // runtime assertions only
@verify(static)            // static type-level and CBGR checks
@verify(formal)            // full SMT verification (recommended production default)
@verify(fast)              // short timeout; may give up on hard goals
@verify(proof)             // user-supplied tactic proof, kernel-rechecked
@verify(thorough)          // portfolio race with extended timeout + termination checks
@verify(reliable)          // thorough + dual-solver unanimous agreement
@verify(certified)         // reliable + kernel-rechecked exportable proof certificate
@verify(synthesize)        // synthesise a term from the specification
@verify(complexity_typed)  // bounded-arithmetic polynomial-time verification
@verify(coherent_static)   // static operational-coherence checks
@verify(coherent_runtime)  // coherent_static + runtime monitor emission
@verify(coherent)          // full bidirectional static + runtime coherence verification
```

The strategy controls **what kind of guarantee** you want; the solver
subsystem picks **which backend** discharges the obligation via the capability
router.

**Strategy semantics:**

| Strategy | SMT? | Timeout multiplier | Cross-validation | Cert. export | Use when |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | dev / debug, accept runtime cost |
| `static` | — | n/a | — | — | structural / CBGR-only checks |
| `formal` | ✓ | 1× | — | — | default for refinement obligations |
| `proof` | ✓ / tactic | 1× | kernel-recheck | — | user-supplied tactic proofs |
| `fast` | ✓ | 0.3× | — | — | IDE / on-type, accept partial coverage |
| `thorough` | ✓ | 2× | portfolio | — | release builds, mandatory invariants & termination |
| `reliable` | ✓ | 2× | dual-solver agreement | — | high-assurance code requiring solver agreement |
| `certified` | ✓ | 3× | portfolio + kernel-replay | ✓ | shipping exportable proof certificates |
| `synthesize` | ✓ | 5× | — | — | derive function bodies from specs |
| `complexity_typed` | ✓ | bounded | — | — | bounded-arithmetic polynomial-time fragments |
| `coherent_static` | ✓ | 1× | — | — | compile-time operational-coherence checks |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` plus runtime monitor emission |
| `coherent` | ✓ | 2× | bidirectional | — | full static + runtime coherence validation |

Solver-side knobs (timeouts, memory caps, quantifier strategy, caching) live
in `verum.toml` under `[verify.solver]` — see
**[verification → solver tuning](/docs/verification/solver-tuning)** and
**[verification → SMT routing](/docs/verification/smt-routing)**.

**Precedence** (highest → lowest):

1. CLI flag (`verum verify --mode thorough` or `-m thorough`).
2. `[verify.profiles.<name>]` if `--verify-profile <name>` is set.
3. `@verify(<strategy>)` attribute on the item.
4. Top-level `[verify].default_strategy`.
5. Built-in default (`formal`).

:::note{title="Per-module manifest overrides"}
`[verify.modules."<path>"]` is accepted by the `verum.toml` manifest parser as
a reserved forward-looking section, but per-module dispatch is not yet wired
into the verification pipeline. Use item-level `@verify(...)` attributes or
named `[verify.profiles.<name>]` profiles with `--verify-profile` for active
overrides.
:::

`@verify` is non-repeatable (`W0403` if stacked twice on one item). Chain
fallback strategies in a single attribute (`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... formal proof body ...
}
```

Project-wide fallback verification is configured in `verum.toml` via
`[verify].default_strategy` (for the verification pipeline) and
`[profile.<name>].verification` (for build profiles):

```toml
[verify]
default_strategy = "formal"       # any of the 13 grammar strategies

[profile.release]
verification = "certified"        # any strategy or "none" (lowercase, no underscores)
```

| Setting | Default | Accepted values |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Any of the 13 grammar strategies (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` or any verification level serialized in lowercase (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinism — `@deterministic_fp`

```verum
@deterministic_fp                 // warn-on-non-deterministic-callee (default)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // error-on-non-deterministic-callee
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` is a **load-bearing FP-determinism contract** that locks
the function to bit-for-bit reproducible floating-point semantics:

1. **Round mode** — round-to-nearest-even; the body cannot open a
   `with_rounding(...)` scope.
2. **No FMA contraction** — codegen emits separate `mul` + `add` instructions
   even on hardware with native FMA.
3. **Math library restriction** — transcendental calls are limited to the
   canonical [`core.math.ieee754_deterministic`](/docs/stdlib/math) subset.
   Calls to platform `libm` functions are flagged.

The property propagates: calling a non-deterministic-fp callee emits a warning
under `@deterministic_fp` and a hard error under `@deterministic_fp(strict)`.

#### Why this is separate from `pure fn`

`pure fn` (and its `@pure` alias) declares the compile-time `Pure`
computational property (no side effects, zero runtime cost). FP-determinism is
an independent axis: a function can be pure yet hardware-dependent (using FMA
or platform `libm`), or impure yet FP-deterministic (logging while restricting
floating-point operations to the deterministic subset).

| Path | Recommendation |
|---|---|
| Consensus block-hash / state-root computation | `@deterministic_fp(strict)` |
| CPTP / Lindbladian step on holon density matrices | `@deterministic_fp(strict)` |
| STARK / Halo2 trace polynomial generation | `@deterministic_fp(strict)` |
| Reproducible-build numerical kernel | `@deterministic_fp(strict)` |
| Performance-bound UI rendering, simulation hot loops | leave unannotated (FMA + native math allowed) |

### FFI — `@extern`

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Optimisation — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll`

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` accepts `@vectorize`, `@vectorize(force)`, or
  `@vectorize(width: N)` on loops or functions.
- `@unroll(N)` and `@unroll(full)` apply to **loops** (`@no_unroll` disables
  unrolling).
- Conflicting pairs (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) emit
  `W0402`.

### Testing — `@test`, `@property`, `@bench`

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Conditional compilation — `@cfg`

Stacked conditions on a declaration must all hold. A condition on a sum
case controls whether the case exists. A condition on a named payload
field controls the fields available to constructors and patterns.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

On macOS, `Data` has one field and `Darwin` is available. On Windows,
`Data` also has `extra`, and `ArmWindows` is available on AArch64.

`@cfg` is not restricted to declarations. It also gates a **block of
statements**, a **method inside an `implement` block**, and it can be read
as a **`Bool` value**:

```verum
fn tune() {
    // Statement block: excluded blocks are not compiled AND not
    // type-checked, so they may reference platform-only names.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Value position: the predicate's own truth value.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

A gated block is a **statement** and produces no value, so a chain of `@cfg`
blocks cannot be a function's tail expression:

```verum
// WRONG — the body consists of two statements, so `pick` yields Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Use explicit `return` statements (with a fallback tail expression for unlisted
platforms), or lift the predicate into an `if` expression when arms are values:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Inside `implement` blocks, gate per-platform method definitions directly:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

An excluded body is dropped before type checking, so it may use imports and
intrinsics specific to its target. Any import needed only by a gated block
should carry the matching `@cfg(...)`.

### Serialisation helpers

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Validation

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Documentation

`///` comments desugar to `@doc("...")`. Attach `@doc("...")` explicitly when
generating documentation programmatically.

### Program extraction

```verum
// Extract a constructive proof as runnable code (default Verum target).
@extract
public fn double(n: Int) -> Int { n + n }

// Extract into Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Bind a verified spec to a runtime intrinsic without losing
// the proof-checked surface signature.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

See **[Verification → Program extraction](/docs/verification/program-extraction)**
and **[Reference → Attribute registry](/docs/reference/attribute-registry#program-extraction)**.

## Attribute targets

Every registered attribute specifies which AST targets it may annotate
(functions, types, fields, variants, `implement` blocks, protocols, modules,
loops, statements, expressions, parameters, or statics).

The compiler enforces target rules directly:

- Applying `@repr(...)` to a function is **unconditionally rejected** across
  `verum check`, `verum verify`, and `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Other target mismatches emit `W0401` (`@name is not valid on <target>`),
  unknown attribute names emit `W0400` (or `W0402` in strict validation mode),
  conflicts emit `W0402`, and duplicate non-repeatable attributes emit `W0403`.

See **[Attribute registry](/docs/reference/attribute-registry)** for each
attribute's permitted targets.

## Custom attributes

Compile-time handlers are written as `meta fn` declarations using the standard
meta contexts (`AstAccess`, `TypeInfo`, `CompileDiag`, `Hygiene`), and
registered with `@derive_macro("Name")`, `@tagged_literal("tag")`, or
`@interpolation_handler("name")`. Advisory attributes can also be inspected
directly through `core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Validate `content` at compile time and emit tokens via `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

See **[Metaprogramming](/docs/language/meta/overview)** and
**[The four macro kinds](/docs/language/meta/macro-kinds)** for the complete
registration and expansion model.

## Stacking

Multiple attributes stack top-to-bottom on a declaration:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

The compiler validates every attribute in the stack against the target item
and checks for conflicts and non-repeatable duplicates.
