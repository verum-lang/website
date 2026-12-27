---
sidebar_position: 5
title: Multi-Stage Quoting
description: N-level staged metaprogramming in Verum — meta(N), quote(M), cross-stage lift, $(stage N){ ... }, and $$ escapes.
---

# Multi-stage quoting

In single-stage metaprogramming, a `meta fn` runs at **stage 1** and produces
code for **stage 0** (runtime). Verum generalises this to **N-stage quoting**:
a stage-2 function generates stage-1 meta functions, a stage-3 function
generates stage-2 functions, and so on.

## Quick Start {#quick-start}

Separate compile-time staging (`@const fn` evaluated into `const` constants)
from stage-0 runtime execution in `fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Stages and stage arithmetic

| Stage | Syntax | Generates |
|:-----:|--------|-----------|
| 0 | `fn` (runtime) | Executes at runtime |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` or `quote(0) { ... }` → stage-0 code |
| 2 | `meta(2) fn` | `quote { ... }` or `quote(1) { ... }` → stage-1 `meta fn` code |
| 3 | `meta(3) fn` | `quote { ... }` or `quote(2) { ... }` → stage-2 `meta(2) fn` code |

The fundamental stage-coherence invariant (`grammar/verum.ebnf` `meta_modifier`
and `quote_expr`, enforced by error code **`M405`**):

> Inside a function at stage `N`, bare `quote { ... }` targets stage `N - 1`.
> An explicit `quote(M) { ... }` **must satisfy `M < N`**.

Writing `quote(2) { ... }` directly inside a `meta(2) fn` is a stage error
(`M405: Quote stage 2 >= current stage 2`); a stage-2 function quotes
**stage-1** code with `quote(1) { ... }` (or bare `quote { ... }`), and inside
that generated stage-1 `meta fn`, `quote(0) { ... }` (or bare `quote { ... }`)
quotes **stage-0** code.

## When multi-stage is worth it

Most compile-time code needs only stage 1. Reach for `meta(2)` when you have a
genuine two-level generation problem:

- **Macro-generating libraries** — a library generates specialised stage-1
  derives or codecs tailored to a user-provided schema or protocol.
- **Staged specialisation** — stage 2 emits a stage-1 generator specialised to
  fixed dimensions or layouts, which stage 1 then expands into runtime kernels.
- **Tactic generators** — stage 2 produces reusable stage-1 proof tactics.

## Declaring a stage-2 function

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Stage 2 generates Stage 1 code with quote(1) (or bare quote):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Stage 1 generates Stage 0 runtime code with quote(0) (or bare quote):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Reading outside-in:

1. `meta(2) fn generator_for<T>` runs at stage 2.
2. `quote(1) { ... }` lowers the stage from 2 to 1, producing the tokens of a
   stage-1 `meta fn inner()`.
3. Inside `inner()`, `quote(0) { ... }` lowers the stage from 1 to 0, producing
   a runtime function.

## Cross-stage references

A binding created at stage `N` is **not implicitly visible** inside a quoted
block targeting stage `N - 1` or lower; you must cross the stage boundary
explicitly. Three mechanisms handle this:

### `lift(expr)` — lift a value into tokens

`lift(expr)` evaluates `expr` at the current stage and embeds its value as a
token literal into the quoted output (syntactic sugar for
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // stage-1 binding
    quote(0) {
        let y: Int = lift(x);    // baked as literal 42 in stage-0 code
    }
}
```

### `$(stage N){ expr }` — explicit stage escape

Evaluates `expr` at stage `N` and splices the result into the enclosing quote:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Multi-stage splice depth (`$`, `$$`, `$$$`)

The number of leading `$` characters selects how many quote levels up a splice
reads:

- `$var` — splice from the enclosing quote's producer (stage `N - 1` inside a
  stage-`N` generator, or stage 1 inside a stage-0 quote).
- `$$var` — splice from one quote level further out (stage 2 into a stage-0
  quote nested inside a stage-1 quote).
- `$$$var` — splice from two levels further out (stage 3 into stage 0).

The same rule applies to expression splices (`${expr}`, `$${expr}`) and
repetitions (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // spliced verbatim from stage 2 into stage 0
            }
        }
    }
}
```

Writing `$body` in the inner `quote(0)` would look for a stage-1 binding named
`body` instead of the stage-2 parameter.

## Stage mismatch errors

The compiler tracks the stage of every function, quote, and binding, raising
structured `M`-series errors and `W10xx` lint warnings on violations:

| Code | Cause | Fix |
|------|-------|-----|
| `M006` | Invalid stage level in `meta(N)` or `quote(M)` | Use a valid non-negative integer stage level |
| `M007` | Stage coherence violation | Keep cross-stage calls ordered from higher stage to lower stage |
| `M405` | `QuoteStageError`: `quote(target)` has `target >= current` | Ensure `target < current` (e.g. `quote(1)` inside `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: value cannot be lifted to tokens | Extract a liftable representation (primitive, `Text`, `TokenStream`, `List`) before calling `lift(...)` |
| `W1000` / `W1001` / `W1002` | Stage lint: quote stage mismatch, unused stage, or stage downgrade | Align stage annotations with actual quote nesting |

## `lift` limits

Values with a canonical compile-time token representation can be lifted
(primitives such as `Int`, `Float`, `Bool`, `Char`, `Text`, `TokenStream`,
`Token`, and `List` of liftable values). Values without a source
representation cannot be lifted and fail with **`M406`**:

- Function pointers or closures.
- References (`&T`, `&checked T`, `&unsafe T`).
- Opaque runtime handles (sockets, file descriptors, mutexes).

Extract serialisable metadata (names, counts, primitive constants) before
calling `lift(...)`.

## Staging and hygiene

Each stage maintains its own hygiene scope set. Use
`Hygiene.stage_unique_ident(base)` (or `StageInfo.stage_unique_ident(base)`)
when generating identifiers that must remain distinct across nested stages:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // distinct stage-2 generated binding
                let $inner_name = 2;   // distinct stage-1 generated binding
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Debugging multi-stage code

1. **`StageInfo` context (`core.meta.contexts.StageInfo`)** — query stage state
   directly inside a `meta fn` and log it via `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Per-stage limits: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Stage-mismatch diagnostics** — report the offending span together with
   the current stage, target stage, and corrective hint in the diagnostic
   message.

## Practical example — staged kernel specialisation

A stage-2 generator accepts compile-time tensor dimensions and emits a stage-1
meta function tailored to that shape, which in turn emits a stage-0 runtime
function with the computed tile size baked in:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## See also

- **[Compilation model](./compilation-model)** — multi-pass pipeline and
  sandbox guarantees.
- **[Quote and hygiene](./quote-and-hygiene)** — single-stage quoting and
  sets-of-scopes hygiene.
- **[Token-stream API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`,
  and `StageInfo`.
- **[Diagnostics](./error-codes)** — `M006`, `M007`, `M405`, `M406`, and
  `W1000`–`W1002`.
