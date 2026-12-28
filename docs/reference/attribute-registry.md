---
sidebar_position: 4
title: Attribute Registry
description: "Complete reference of Verum's declaration attributes, valid targets, arguments, and validation rules."
---

# Attribute Registry

All standard declaration attributes, organised by purpose. Each table lists the
attribute spelling, its valid targets, and its semantics.

Declaration attributes are validated by the parser's attribute validator
(`crates/verum_fast_parser/src/attr_validation.rs`) and the standard attribute
registry (`crates/verum_types/src/attr/standard.rs`). Every attribute in
`standard.rs` is recognised by `attr_validation.rs`, together with compiler-
consumed specification attributes and the `@builtin_*` prefix.

:::caution{title="Attribute validation codes and unregistered names"}

The parser validator emits four diagnostic codes on declaration attributes:

| Code | Meaning |
|------|---------|
| `W0400` | Unknown attribute (accepted as a no-op warning in default mode). |
| `W0401` | Valid attribute placed on an unsupported target (for example `@inline` on a field or `@value` on a function). |
| `W0402` | Conflicting attribute pair on one item (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), or unknown attribute rejected in strict mode (`allow_unknown = false`). |
| `W0403` | Duplicate non-repeatable attribute (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

In addition, `@repr` on a function is unconditionally rejected as a compile
error during pipeline target validation
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
invoked from `phase_type_check`).

**Currently unregistered attributes (emit `W0400`):** the following names are
documented as design-level or unsupported annotations and are **not**
registered in `attr_validation.rs`:

- `@cap` — unsupported as a built-in authorization annotation (see
  [capabilities](/docs/stdlib/security/capabilities)).
- `@fuzz` — VCS fuzz-harness annotation (not in the compiler's attribute table).
- `@requires_runtime` — unregistered runtime-feature dependency marker (not implemented; emits `W0400` in source).
- `@tactic` — proof tactics are declared via tactic syntax rather than an attribute.
- `@vbc_direct_lowering` — internal lowering marker, not a registered source attribute.

**Verum naming conventions:** Verum declares macros with `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")`,
and `@interpolation_handler("name")` — all of which are registered. Use the
canonical spellings `@noreturn`, `@offset(N)`, and `@ignore`.

:::

## Quick Start {#quick-start}

Combine `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, and `@inline(always)` on a
record and helper checked by the attribute registry:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derive

| Attribute | Target | Result |
| --- | --- | --- |
| `@derive(Clone)` | Nominal value type | Reconstructs the value using the declared operations of its components. |
| `@clone(copy)` | Named field of a type deriving `Clone` | Copies the stored value exactly. Requires `Copy` on its carrier and preserves the field's declared refinement. |
| `@derive(PartialEq)` | Nominal value type | Generates a structural comparison using the field implementations. |
| `@derive(Eq)` | Nominal value type | Generates structural comparison and requires `Eq` on its components. |
| `@derive(Hash)` | Nominal value type | Hashes fields and the active discriminator for sum types. |
| `@derive(Ord)` | Non-empty project record | Generates lexicographic comparison. The standard library provides `PartialOrd` through its blanket implementation for `Ord`. |
| `@derive(Default)` | Non-empty project record | Constructs the record from the defaults of its field types. |

An unsupported derive in a project produces `W0507`. A type requiring `Copy`,
serialization, display, or a builder needs an explicit implementation of the
corresponding contract unless built through a tool-registered derive generator.
See [derived protocol implementations](/docs/language/meta/derives).

## Layout

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@repr(C)` | type | C-compatible layout, no field reordering |
| `@repr(transparent)` | type (one field) | identical layout to the inner field |
| `@repr(align(N))` | type | force alignment to `N` bytes |
| `@repr(packed)` | type | no padding between fields |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | sum type | select the discriminant width (signed `Int8`..`Int64`, `Byte`, `USize`/`ISize`, and lowercase aliases such as `u8`..`u64` are also accepted) |
| `@align(N)` | type, field | force alignment to `N` bytes |
| `@packed` | type | remove padding between fields (conflicts with `@bitfield`) |
| `@bitfield` | type | declare a packed bitfield container (conflicts with `@repr` and `@packed`) |
| `@bits(N)` | field | specify bit width `N` for a field in a `@bitfield` type |
| `@offset(N)` | field | specify explicit bit offset `N` in a sparse `@bitfield` layout |
| `@endian(big \| little \| native)` | type, field | specify byte order for multi-byte bitfields and serialization |
| `@register_block` | type | mark a memory-mapped hardware register block |
| `@used` | static, const | prevent dead-code elimination of the symbol |

The [type layout query](/docs/language/type-properties) can derive the size
and alignment of a sum with data in every variant for a single unsigned 8-,
16- or 32-bit representation. The first field starts at the next eight-byte
boundary.

## Verification

The `@verify` attribute takes a **semantic strategy** — the underlying
solver (single adapter, portfolio, …) is an implementation detail picked
by the capability router. Strategies are arranged on a strictly
monotone ν-ordinal ladder; see
**[verification → gradual verification](../verification/gradual-verification.md)**
for the full ladder and its operational semantics.

The complete set admitted by the grammar:

| Attribute | Targets | ν-ordinal | Semantics |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)` | fn, type | 0 | runtime assertion check only; no formal proof |
| `@verify(static)` | fn, type | 1 | static type-level verification only |
| `@verify(fast)` | fn, type | 2 | optimise for fast verification (capability router with reduced timeout); may sacrifice completeness on hard goals |
| `@verify(complexity_typed)` | fn, type | < ω (n) | bounded-arithmetic verification (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); polynomial-time; CI budget ≤ 30 s. Use for crypto protocols, real-time, embedded |
| `@verify(formal)` | fn, type | ω | full SMT verification with the default strategy (recommended production default) |
| `@verify(proof)` | fn, type | ω + 1 | user-supplied tactic block; kernel rechecks. Dominates SMT and admits induction. Use for theorems / foundational lemmas |
| `@verify(thorough)` | fn, type | ω · 2 | maximum completeness; portfolio race with extended timeout; mandatory `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + cross-solver agreement: two independent solver adapters must both return UNSAT; any disagreement → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + certificate materialisation, kernel re-check, multi-format export — required for `.verum-cert` export (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | weak operational coherence — α-cert + symbolic ε-claim; polynomial in `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | hybrid operational coherence — α-cert + runtime ε-monitor; trace-bounded; CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | strict operational coherence — α/ε bidirectional check; single-exponential; CI ≤ 30 min. Use for critical-safety code requiring full operational coherence |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | synthesis mode — generate a term satisfying the spec rather than checking it; capability router dispatches to a synthesis-capable adapter (SyGuS-based) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | mark a statement as a trusted axiom borrowed from an external framework. Surfaced by `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | cross-framework translation bridge citation. |

Multiple strategies may be chained (`@verify([proof, static, runtime])`) to
express a verification *fallback chain* — the first successful strategy wins;
later strategies serve as a safety net for obligations earlier strategies
could not discharge. Chains are written left-to-most-trusted; the kernel-side
strategy ladder enforces strict monotonicity, so `@verify([runtime, proof])`
is rejected as an ill-formed chain.

## Safety

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@trusted` | fn | mark function as verified-safe despite unsafe ops (audit-tracked) |
| `@unsafe_fn` | fn | mark function as requiring an unsafe context |
| `@must_use` / `@must_use("msg")` | fn, type | warn if return value is unused |
| `@must_consume` | type | alias for `type linear` — value must be consumed exactly once |
| `@must_handle` | type | error/result type that callers must handle |
| `@noescape` | param | restrict a managed parameter borrow to the synchronous call |
| `@unreachable` | match arm, expr | document that this code path is unreachable |
| `@pure` | fn | attribute alias asserting no side effects (prefer the `pure fn` modifier) |
| `@deterministic_fp` | fn | bit-for-bit reproducible floating-point semantics. Locks round mode to round-to-nearest-even; forbids FMA contraction; restricts libm calls to `core.math.ieee754_deterministic`. Default warn-on-non-deterministic-callee. |
| `@deterministic_fp(strict)` | fn | strict mode: any call to a non-deterministic-fp callee is a compile-time error rather than a warning. |
| `@constant_time` | fn | mark cryptographic code path as constant-time |

Note: pure-function status canonically uses the **`pure fn`** keyword modifier
in the function signature (tracked by `verum_types::computational_properties`
at compile time with zero runtime overhead), rather than `@pure`. See
**[language → attributes](/docs/language/attributes)**.

## Program extraction

`@extract*` attributes mark constructive proofs and theorems for
**program extraction** by `verum extract`: the emitted file contains
the function's *computational content* in the chosen target language.
This is distinct from `verum export`, which emits *proof certificates*
for re-checking by an external prover.

### Argument grammar

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

The `realize=` kwarg short-circuits the body-synthesis path —
the emitter generates a thin wrapper that delegates to the named
native function. This preserves the verified surface signature
while binding the extracted scaffold to a hand-written runtime
primitive (crypto stub, intrinsic wrapper, foreign syscall).

### Attribute table

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | extract as a runnable program in the default target (`verum`). |
| `@extract(<target>)` | same | extract into `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | same | bind the verified surface to native function `fn` instead of synthesising. Default target = `verum`. |
| `@extract(<target>, realize="fn")` | same | explicit target + native binding combined. |
| `@extract_witness` | theorem | emit only the existential witness from a constructive existence proof; the proof obligation is discharged in the Verum verification ladder, not re-emitted. |
| `@extract_witness(<target>)` | theorem | same with explicit target. |
| `@extract_witness(realize="fn")` | theorem | witness binding to a native function. |
| `@extract_witness(<target>, realize="fn")` | theorem | full combination. |
| `@extract_contract` | refinement-typed fn | preserve the refinement as a runtime contract check in the extracted code. |
| `@extract_contract(<target>)` | same | with explicit target. |
| `@extract_contract(realize="fn")` | same | contract wrapper bound to a native primitive. |
| `@extract_contract(<target>, realize="fn")` | same | full combination. |

A single declaration can carry multiple `@extract*` attributes —
each one emits a separate file in its target's directory.

### Output paths

`verum extract` writes one file per (declaration, target) pair:

| Target | Path | Re-checkable by |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Override the parent directory with `verum extract --output <dir>`.

### Examples

```verum
// Default Verum extraction — re-checkable by `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// OCaml extraction with full body.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Witness-only extraction (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Contract-preserving extraction across an FFI boundary.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Bind a verified spec to a runtime intrinsic wrapper.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq target + native binding combined.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Multi-target deployment of one verified definition.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

For the full guide — coverage matrix, audit trail, common pitfalls, and
build-pipeline integration — see
**[Verification → Program extraction](/docs/verification/program-extraction)**.

Project-wide defaults and per-module overrides live in the `[verify]`
section of `verum.toml` — see
**[reference → verum.toml](/docs/reference/verum-toml#verify-formal-verification)**.

## FFI and platform

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | C linkage |
| `@extern("C", calling_convention = "X")` | fn | override calling convention |
| `@export` / `@export("C")` | fn | export symbol for FFI |
| `@import(from = "lib", name = "sym")` | fn | import external symbol |
| `@link(name = "lib", kind = static \| dylib)` | module | link an external library |
| `@calling_convention(C \| stdcall \| ...)` | fn | specify function calling convention |
| `@no_mangle` | fn, static | preserve symbol name for linking |
| `@link_name("name")` | fn | override linker symbol name |
| `@link_section("name")` | fn | place symbol in a named ELF / Mach-O / PE section |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | ownership transfer at boundary |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | borrowed or shared ownership across the boundary |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (default; ignored on non-Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (no console window; ignored on non-Windows) |

## Target, dispatch, and concurrency

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@device(cpu)` | fn | run on CPU (default) |
| `@device(gpu)` | fn | route through GPU lowering |
| `@kernel` | fn | mark as a GPU kernel with kernel-launch semantics |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | enable automatic differentiation (experimental) |
| `@thread_local` | static, const | per-thread storage |
| `@lock_level(level = N)` | type | declare lock ordering level for deadlock prevention |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | enable runtime deadlock detection |
| `@naked` | fn | omit function prologue and epilogue (assembly trampolines only) |
| `@interrupt` | fn | mark an interrupt handler |
| `@intrinsic("name")` | fn | bind declaration to a compiler-provided VBC intrinsic |

## Optimisation

### Inlining

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@inline` | fn | suggest inlining (compiler decides — equivalent to `@inline(suggest)`) |
| `@inline(always)` | fn | force inlining at every call site |
| `@inline(never)` | fn | forbid inlining (for cold error paths) |
| `@inline(release)` | fn | inline only in release builds; treated as `suggest` in debug builds |
| `@hot` | fn | mark as hot path; bias optimisation / layout (conflicts with `@cold`) |
| `@cold` | fn | mark as cold path; bias away (conflicts with `@hot` and `@inline`) |
| `@likely` | expr, match arm | branch-prediction hint — taken-likely (conflicts with `@unlikely`) |
| `@unlikely` | expr, match arm | branch-prediction hint — taken-unlikely (conflicts with `@likely`) |

### Loops & vectorisation

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@unroll(N)` | loop | unroll loop `N` iterations (conflicts with `@no_unroll`) |
| `@unroll(full)` | loop | fully unroll the loop |
| `@no_unroll` | loop | prevent loop unrolling (conflicts with `@unroll`) |
| `@vectorize` | loop, fn | enable auto-vectorisation (default — equivalent to `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | force vectorisation; emit a diagnostic if the loop cannot vectorise |
| `@vectorize(width: N)` | loop, fn | optional SIMD width hint (e.g. 4, 8, 16); orthogonal to mode |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | SIMD vectorisation alias for `@vectorize` |
| `@no_vectorize` | loop, fn | disable vectorisation entirely (conflicts with `@vectorize`) |
| `@no_alias` | loop, fn, param | assert pointers do not alias |
| `@ivdep` | loop | assert no inter-iteration data dependencies |
| `@parallel` | loop | mark for parallel loop execution |
| `@reduce(op)` | loop | declare a reduction operator (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or`, or the corresponding operator tokens) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | cache-prefetch hint; `locality` is 0–3 (0 = streaming; 3 = high temporal locality) |
| `@assume(expr)` | stmt, expr | supply an optimisation assumption predicate |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | declare access pattern for layout / prefetch optimisations |

### Code generation

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | override the optimisation level |
| `@multiversion` | fn | emit multiple versions for CPU feature dispatch |
| `@cpu_dispatch(features)` | fn | per-target-feature dispatch table |
| `@target_cpu("name")` | fn, module | target a specific CPU (e.g. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | enable or disable specific CPU features |
| `@black_box` | expr | optimisation barrier preventing constant folding through a benchmark value |
| `@optimize_barrier` | stmt | prevent compiler reordering across a statement |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | force compile-time evaluation / folding / propagation |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | bit-for-bit reproducible floating-point semantics — see [Safety](#safety) |

### LTO & linkage

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@no_lto` | fn, module | exclude from link-time optimisation |
| `@lto(always)` | fn, module | force LTO even in debug builds |
| `@lto(thin)` | fn, module | use Thin LTO for this unit |
| `@visibility(hidden \| default \| protected)` | fn | symbol visibility |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | fine-grained linkage (`weak` / `linkonce*` / `common` merge duplicates) |
| `@weak` | fn | shorthand for `@linkage(weak)` |
| `@noreturn` | fn | function never returns (panics, aborts, or loops forever) |
| `@section("name")` | fn | place symbol in a named linker section |

### PGO (profile-guided optimisation) and module control

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@profile(application \| systems \| research)` | module | declare the module's language profile |
| `@feature(enable: ["..."])` | module | enable opt-in language features for the module |
| `@no_implicit_prelude` | module | disable implicit prelude imports |
| `@frequency(N)` | fn | hand-supplied expected calls per second when no PGO data is available |
| `@branch_probability(P)` | expr, match arm | hand-supplied branch-taken probability (`0.0`–`1.0`) |

### Tier discipline

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | function cannot run in the Tier 0 VBC interpreter; `--tier=interpret` rejects calls reaching it |
| `@vbc_direct_lowering` | fn (intrinsic) | unregistered internal marker (not a user-facing attribute; emits `W0400` in source) |
| `@requires_runtime` | fn | unregistered marker (not implemented; emits `W0400` in source) |

## Testing

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@test` | fn (no args) | register as a unit test; passes iff it returns without panicking |
| `@property` | fn (typed params) | property-based test — harness feeds random inputs (default 256) and shrinks on failure. See **[Tooling → Property testing](/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | override per-property iteration count (positive integer). |
| `@property(seed = 0x…)` | fn | pin a single deterministic seed for CI or reproduction. |
| `@test_case(args…)` | fn (positional params) | parametrise a test. Repeating the attribute expands into separate test cases accepting `Int`, `Bool`, `Text`, and `Float` literals. |
| `@ignore` / `@ignore("reason")` | fn | skip in normal runs; re-enable with `--include-ignored` or `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | test passes only if it panics (optionally matching the message substring). |
| `@bench` / `@bench(group)` | fn | register as a benchmark — see **[Tooling → Benchmarking](/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | VCS fuzz-harness marker (unregistered in the parser validator; emits `W0400`). |

## Conditional compilation

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | any | include if feature `X` is enabled |
| `@cfg(target_os = "X")` | any | target OS guard (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | any | target architecture guard (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | any | debug or test build guard |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | any | boolean predicate combinators |

## Parameters, serialization, and validation

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@unused` | param, field, item | silence unused warnings |
| `@must_use` | fn, type | warn if result is discarded |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | validation constraints |
| `@range(min = X, max = Y)` | field | numeric range constraint |
| `@length(min = N, max = N, exact = N)` | field | text or collection length constraint |
| `@pattern("regex")` | field | regular-expression constraint |
| `@custom(validator_path)` | type, field | custom validator function |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | customize serialization |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | customize deserialization |
| `@skip_serialize` | field | exclude field from serialization |
| `@skip_deserialize` | field | exclude field from deserialization |
| `@rename(name = "...")` | field, variant | alternative serialized name |
| `@flatten` | field | inline nested fields during serialization |
| `@default` / `@default(expr)` | field, variant | default value when missing during deserialization |
| `@flag("-x")` / `@positional` | field | `ShellRender` command-line argument markers |

## Meta-system registration

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@derive_macro("Name")` | `meta fn` | register a custom derive macro handler |
| `@tagged_literal("tag")` | `meta fn` | register a compile-time tagged literal handler (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | register a safe string interpolation handler (`name"..."`) |
| `@const_eval` | fn | force compile-time evaluation |
| `@llvm_only` | fn | cannot run in the VBC interpreter |

## Documentation

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@doc("...")` | any (repeatable) | documentation comment (`///` desugars to `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | any | mark item as deprecated |
| `@experimental` | any | mark API as experimental / unstable |
| `@todo` / `@todo("...")` | any (repeatable) | mark incomplete implementation |

## Protocols and miscellaneous

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@std` / `@std(Group)` | fn | automatic standard context provisioning |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | protocol implementation specialization |
| `@marker` | protocol | mark protocol as a marker protocol (no methods) |
| `@auto` | protocol | auto-implement protocol for qualifying types |
| `@sealed` | protocol, type | prevent external implementations or extensions |
| `@prototype` | fn, module | enable relaxed type inference for rapid prototyping |
| `@internal` | any | internal-only (excluded from generated docs) |
| `@universe_poly` | fn, type | mark declaration as universe-polymorphic |
| `@sync_cleanup` | type | synchronous cleanup semantics |
| `@cap(name = "X", domain = "Y")` | fn | unregistered / unsupported as a built-in authorization annotation; see [capability limitations](/docs/stdlib/security/capabilities). |

## Lint suppression / promotion

In-source severity overrides for `verum lint`. The first argument is the
rule name (matching `[lint.severity]` keys); `reason = "..."` is optional
and recommended.

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | any (repeatable) | suppress diagnostics of the named rule within the item's span |
| `@deny("rule")` | any (repeatable) | force the named rule to **error** within the item's span |
| `@warn("rule")` | any (repeatable) | force the named rule to **warning** |

Examples:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

Most-specific (smallest source-span) suppression wins on overlap;
in-source attributes always beat `[lint.severity]` and CLI flags.
See **[Reference → Lint configuration → precedence stack](/docs/reference/lint-configuration#precedence-stack)**.

## Diakrisis advisory attributes

These attributes annotate functions, theorems, and types along Diakrisis
foundational axes. They are *advisory* — the compiler accepts them without
hard-coded dispatch, and semantic parsing lives in `core/meta/diakrisis_attrs.vr`
so downstream tooling (audit, IDE, verification ladders) can inspect them.

Note that `@effect(<kind>)` here is a Diakrisis advisory classifier — it is
separate from Verum's inferred **computational properties** (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`) and runtime **contexts** (`using [...]`).

| Attribute | Targets | Semantics |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | Diakrisis advisory classifier. Kinds: `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | (∞,∞)-categorical level: integer \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-fixpoint coordinate + finite-depth approximation budget. |
| `@ludic_design` | type, value | marks a value as a ludics design (lazy-evaluated proof tree). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | cut-elimination step bound (default 1000). |

Examples:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Reading advisory attributes

Read the name and source span through `Attribute.name()` and `Attribute.span()`.
`first_arg()` and `get_arg(index)` borrow arguments in source order. A missing
argument, a negative index, or an index past the end returns `Maybe.None`.
`AttributeArg.is_named()` distinguishes named arguments from positional ones.
`has_name(name)`, `as_ident()`, `as_string()`, and `as_int()` check the
argument's name and value kind.

`get_named_arg(name)` borrows the first matching argument. `named_args()` and
`positional_args()` retain source order, including duplicates. `as_key_values()`
returns owned names and borrowed values; `into_key_values()` consumes the
attribute to yield owned key-value pairs. Both preserve duplicate names and omit
positional entries.

`as_ident_list()` copies identifier values from positional and named arguments
in source order, skipping string literals and numbers.

The advisory parsers in `core.meta.diakrisis_attrs` (`parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination`) retain the supplied source span. For example, an
identifier `ExN` passed to `parse_effect_attr` yields
`DiakrisisEffectKind.Exception`, while a string literal with the same spelling
yields `Maybe.None`. Read validated values with `kind()`, `level()`,
`epsilon()` and `depth()`, or `bound()`.

## Custom attributes

User-defined compile-time handlers are written with `meta fn` and registered
with `@derive_macro("Name")`, `@tagged_literal("tag")`, or
`@interpolation_handler("name")` (see
**[Language → metaprogramming](/docs/language/meta/overview)**). Advisory
classifiers can also be parsed directly from `Attribute` values using
`core.meta.attribute`, just as `core.meta.diakrisis_attrs` does.

## See also

- **[Language → attributes](/docs/language/attributes)** — usage-level
  guide.
- **[Language → metaprogramming](/docs/language/meta/overview)** —
  writing meta functions and handlers.
- **[Reference → meta functions](/docs/reference/meta-functions)** —
  expression-position `@name(...)` functions.
- **[Reference → grammar](/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  attribute grammar productions.
