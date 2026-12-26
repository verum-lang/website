---
sidebar_position: 1
title: Language Overview
description: The map of Verum's language surface — lexical structure, types, memory, contexts, computational properties, metaprogramming, and proofs.
---

# Language Reference — Overview

This section is the **normative description** of Verum's language
surface. Where this section and the [grammar reference](/docs/reference/grammar-ebnf)
disagree, the grammar wins — everything documented here corresponds to a
production in the grammar.

If you are new to Verum, read
**[Mental Model & Rosetta Stone](/docs/getting-started/mental-model)**
for a 5-minute side-by-side map of the core paradigm shifts, or take the
hands-on **[Getting Started → Tour](/docs/getting-started/tour)**. Come
back here whenever you want the exact rules behind a feature.

## The seven concentric layers of the language

Verum's concrete syntax stacks in **seven** conceptual layers (Layer 0
through Layer 6). Every layer is orthogonal, and every layer adds a
precise kind of meaning.

| Layer | Name                                | Representative forms                                                 |
|-------|-------------------------------------|----------------------------------------------------------------------|
| **6** | Proof DSL                           | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`             |
| **5** | Meta                                | `meta fn`, `quote { … }`, `@`-macros, `@cfg`, splices                |
| **4** | Contexts, Properties & Capabilities | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | Memory                              | value-copy defaults, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | Types                               | refinement, dependent, protocol, HKT, generics                       |
| **1** | Expressions                         | control flow, pattern matching, closures, comprehensions             |
| **0** | Lexical                             | literals, identifiers, operators, 3 core reserved keywords           |

```mermaid
flowchart BT
    L0["Layer 0 — Lexical<br/><i>literals · identifiers · 3 core reserved kw</i>"]
    L1["Layer 1 — Expressions<br/><i>control flow · pattern match · closures</i>"]
    L2["Layer 2 — Types<br/><i>refinement · dependent · protocol · HKT</i>"]
    L3["Layer 3 — Memory<br/><i>copy-by-value · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Layer 4 — Contexts, Properties & Capabilities<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Layer 5 — Meta<br/><i>meta fn · quote · @-macros · @cfg</i>"]
    L6["Layer 6 — Proof DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

You can write productive Verum at any layer. Layers 0–1 give you a clean
expression-oriented systems language with copy-by-value defaults and no
borrow-checker fighting on day one. Add Layer 2 for stronger invariants,
Layer 3 for zero-cost reference control and `affine`/`linear` resources,
and Layer 4 for explicit runtime dependency injection (`using [...]`)
and capability attenuation (`with [...]`). Layers 5–6 are opt-in — you
pay only for what you use.

## Choosing the right abstraction {#choosing-the-right-abstraction}

| Need | Construct | Syntax example |
|---|---|---|
| Named data fields (struct) | Record type | `type User is { id: Int, name: Text };` |
| Closed set of alternatives (enum / ADT) | Sum type | `type State is Idle \| Running(Int);` |
| Zero-cost distinct domain wrapper | Newtype | `type UserId is (Int);` |
| Value constrained by a predicate | Refinement type | `type Port is Int { self >= 1 && self <= 65535 };` |
| Resource that cannot be silently duplicated or dropped | `affine` / `linear` type | `type affine FileHandle is { fd: Int };` |
| Polymorphic behaviour contract | Protocol | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Runtime dependency injection (mockable, scoped) | Context + `using` / `provide` | `fn load() using [Database, Logger]` |
| Compile-time method/authority attenuation | Capability restriction | `conn: Connection with [Read]` |

:::info{title="Contexts vs Computational Properties (no algebraic effects)"}
Verum intentionally separates **runtime dependency injection** from
**compile-time side-effect tracking**, and does **not** use algebraic
effects:

| Mechanism | Syntax | What it models | Phase |
|-----------|--------|----------------|-------|
| **Context System** | `context`, `provide`, `using [...]` | Swappable runtime dependencies (`Database`, `Logger`, `FileSystem`, `Clock`) | Runtime (explicit DI) |
| **Computational Properties** | Inferred automatically (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); checked by `pure fn` | Side effects observed in a function body and its callees | Compile time (`0 ns`) |

Never conflate the two: `using [...]` lists *which services must be
provided at runtime*, while computational properties describe *what
operations the compiler infers a function performs*.
:::

## Pages in this section

### Lexical & syntactic structure

- **[Syntax](/docs/language/syntax)** — the lexical and syntactic shape
  of a Verum program: keywords, literals, operators, paths, contracts,
  and top-level items.
- **[Tagged Literals](/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#`, and other tags with compile-time grammar validation.

### The type system

- **[Types](/docs/language/types)** — unified `type ... is` grammar:
  primitives, records, variants, tuples, arrays, slices, functions,
  generics, and capability types.
- **[Refinement Types](/docs/language/refinement-types)** — predicate
  subtyping, checked by SMT at compile time.
- **[Dependent Types](/docs/language/dependent-types)** — Σ-types,
  dependent function parameters, cubical path types, and value-indexed
  type families.
- **[Linearity](/docs/language/linearity)** — `linear` and `affine`
  types for exactly-once and at-most-once resources, enforced at
  compile time with zero runtime cost.
- **[Universes](/docs/language/universes)** — the `Type(n)` / `Prop`
  hierarchy, proof irrelevance, universe polymorphism, and level
  arithmetic (`max`).
- **[Row Polymorphism](/docs/language/row-polymorphism)** — open record
  types `{ x: Int | r }` and current implementation boundaries.
- **[Tensor Types](/docs/language/tensor-types)** — shape-typed
  CPU tensors (`tensor<3, 224, 224> Float32`) with compile-time shape
  and broadcast checking, alongside dynamic runtime-shaped
  `Tensor<Float32>` in `core.math.tensor`.
- **[Protocols](/docs/language/protocols)** — Verum's interfaces:
  methods, associated types, GATs, specialisation, and negative bounds.
- **[Generics](/docs/language/generics)** — type parameters, bounds,
  kind annotations, rank-2 functions, HKT, and universe polymorphism.
- **[Type Properties](/docs/language/type-properties)** — compile-time
  type metadata: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Capability Types](/docs/language/capability-types)** —
  `Database with [Read]`, type-level access-control attenuation.

### Code organisation

- **[Functions](/docs/language/functions)** — definitions, modifiers
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), computational
  properties, generators (`fn*`), `throws(...)`, `using [...]`, and
  contract clauses (`requires`, `ensures`, `where ensures`).
- **[Patterns](/docs/language/patterns)** — the full pattern grammar:
  literals, wildcards, variants, records, slices, ranges, `is` type
  tests, or/and patterns, and guarded patterns.
- **[Active Patterns](/docs/language/active-patterns)** — user-defined
  pattern matchers: total `Even()`, parameterised `InRange(0, 100)()`,
  partial `ParseInt()(n)`.
- **[Destructuring](/docs/language/destructuring)** — patterns on the
  left of `let`, assignment, and parameters; `let else` and `if let`
  chains.
- **[Comprehensions](/docs/language/comprehensions)** — list, stream,
  map, set, and generator comprehensions with unified clause syntax.
- **[Quantifiers](/docs/language/quantifiers)** — `forall` and `exists`
  expressions for specifications and proofs.
- **[Copatterns & Coinduction](/docs/language/copatterns)** — `cofix`
  functions, infinite data via observations, and productivity.

### Memory

- **[Memory Model](/docs/language/memory-model)** — copy-by-value
  defaults, `Heap<T>` / `Shared<T>`, `affine` / `linear` ownership,
  value-copy depth, and allocator architecture.
- **[References](/docs/language/references)** — the three-tier
  reference system `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/docs/language/cbgr)** — Capability-Based Generational
  References: the runtime machinery behind Tier 0.

### Modules & contexts

- **[Modules](/docs/language/modules)** — `mount`, visibility levels,
  coherence, and cogs.
- **[Context System](/docs/language/context-system)** — `context`,
  `provide`, `layer`, and `using [...]` dependency injection: negative,
  conditional, transformed, and aliased contexts; context groups.

### Computation

- **[Async & Concurrency](/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, stream combinators, and structured concurrency.
- **[Error Handling](/docs/language/error-handling)** — `Result<T, E>`,
  typed `throws(...)`, `try` / `recover` / `finally`, `defer` /
  `errdefer`, and `let else`.
- **[Metaprogramming](/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, N-stage splicing, token trees, and user-defined
  macros via `@`-prefix.
- **[Proof DSL](/docs/language/proof-dsl)** — theorems, lemmas,
  tactics, calculational proofs, and `by auto` / `by smt`.

### Boundaries

- **[Attributes](/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize`, and the full attribute vocabulary.
- **[FFI](/docs/language/ffi)** — `extern "C"` blocks and `ffi { ... }`
  boundaries with memory-access contracts (`memory_effects`), thread
  safety, error protocols, and ownership.

## Relating pages to grammar

Every page in this section corresponds to productions in the
[grammar reference](/docs/reference/grammar-ebnf):

| Feature                               | Page                        | Grammar section and productions |
|---------------------------------------|-----------------------------|---------------------------------|
| Lexical layer                         | Syntax, Tagged Literals     | §1 (lexical grammar) |
| Core types                            | Types                       | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Refinement predicates                 | Refinement Types            | §2.3 (`type_refinement`) |
| Σ-types, dependent params, paths      | Dependent Types             | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Linearity (`linear`, `affine`)        | Linearity                   | §2.3 (`linearity_qualifier`) |
| Universe hierarchy                    | Universes                   | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Row polymorphism                      | Row Polymorphism            | §2.8 (`record_type`) |
| Tensor types & literals               | Tensor Types                | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protocols                             | Protocols                   | §2.3 (`protocol_def`), §2.5, §2.18 |
| Generics, bounds                      | Generics                    | §2.4, §2.4.1–2.4.8 |
| `T with [Read]`                       | Capability Types            | §2.8 (`capability_type`) |
| Functions                             | Functions                   | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Pattern grammar                       | Patterns                    | §2.14 |
| Active patterns                       | Active Patterns             | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists`                   | Quantifiers                 | §2.19.9 |
| Comprehensions & streams              | Comprehensions              | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Copatterns                            | Copatterns                  | §2.4 (`copattern_body`) |
| Three-tier references                 | References, CBGR            | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Modules and visibility                | Modules                     | §2.1, §2.2 |
| Context system                        | Context System              | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select                | Async & Concurrency         | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally`         | Error Handling              | §2.12.1, §2.13 |
| `meta fn`, `quote`, splices           | Metaprogramming             | §2.4, §2.12.0.1, §2.16 |
| Theorems, tactics, calc               | Proof DSL                   | §2.19 |
| `@derive`, `@verify`, etc.            | Attributes                  | §2.1 (`attribute_item`) |
| FFI                                   | FFI                         | §2.7 (`ffi_declaration`, `extern_block`) |

## Core vocabulary

| Term                       | Meaning |
|----------------------------|---------|
| **Item**                   | Top-level declaration: function, type, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom`, or attributed item. |
| **Refinement**             | A predicate attached to a type (`Int { self >= 0 }`). Every value of the type must satisfy it; verified statically by SMT when verified. |
| **Protocol**               | An interface: a set of method, associated-type, constant, and axiom signatures. Implemented with `implement ... for ...`. |
| **Context**                | A typed runtime dependency declared via `context` and injected via `provide` / `using [...]`. Explicit; no hidden globals. |
| **Computational property** | A compile-time inferred side-effect classification (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) tracked at `0 ns` runtime cost. Distinct from the Context System. |
| **Capability**             | A type-level permission (`Database with [Read, Write]`) that narrows what methods are callable on a value through monotonic attenuation. |
| **Cog**                    | A package — a distributable unit of Verum code with a `verum.toml` manifest. |
| **Tier**                   | A level in the three-tier reference model: `&T` (Tier 0), `&checked T` (Tier 1), `&unsafe T` (Tier 2). |
| **CBGR**                   | Capability-Based Generational References — Verum's default memory-safety mechanism (`< 15 ns` target check budget; elided to `0 ns` when escape analysis promotes to `&checked T`). |
| **VBC**                    | Verum ByteCode — the language's unified IR, interpreted directly or lowered to native machine code via LLVM. |
| **Stage**                  | Metaprogramming tier: `0` = runtime, `1` = `meta fn`, `N` = `meta(N) fn`. Each `quote` targets stage `N − 1`. |
| **Framework axiom**        | An external result postulated via `@framework(identifier, "citation")`. Every use surfaces in `verum audit --framework-axioms` — no hidden axioms. |
| **Kernel**                 | `verum_kernel` — the LCF-style trusted proof checker. Every tactic, SMT backend, and elaboration step produces a proof term the kernel re-checks. **The sole verifier in Verum's trusted computing base** besides the host toolchain and registered framework axioms. |
| **TCB**                    | Trusted Computing Base — the set of components whose bugs could accept false theorems: host toolchain + `verum_kernel` + registered framework axioms (enumerable via `verum audit --framework-axioms`). |

## Reading conventions

- `verum` fenced blocks are illustrative — some elide surrounding
  declarations or context clauses for brevity. Complete examples are
  marked `// complete`.
- Grammar snippets (in EBNF) are fragments of the
  [grammar reference](/docs/reference/grammar-ebnf).
- `→` indicates compilation or evaluation direction.
- `⊢` indicates a type-checking judgement.
- Layer annotations `(layer 2)` indicate where in the seven-layer stack
  a feature lives.

## Three ways to enter the section

- **Systems-oriented reader**: start with
  **[Mental Model & Rosetta Stone](/docs/getting-started/mental-model)**
  → **[Syntax](/docs/language/syntax)** → **[Types](/docs/language/types)**
  → **[Memory Model](/docs/language/memory-model)** → **[References](/docs/language/references)**.
- **Type-theory-oriented reader**: start with
  **[Types](/docs/language/types)** → **[Refinement Types](/docs/language/refinement-types)**
  → **[Dependent Types](/docs/language/dependent-types)** → **[Proof DSL](/docs/language/proof-dsl)**.
- **Concurrency-oriented reader**: start with
  **[Async & Concurrency](/docs/language/async-concurrency)** →
  **[Context System](/docs/language/context-system)** →
  **[Copatterns & Coinduction](/docs/language/copatterns)**.

The pages cross-reference; there is no strict linear order.

## A smallest well-formed program per layer

### Layers 0–1 — expressions and built-ins

```verum
fn main() {
    print("hello, world");
}
```

`print` is a built-in function that does not require a context; runtime
dependencies (`Database`, `Logger`, `Clock`, …) are declared explicitly
in `using [...]` clauses — see Layer 4 below.

### Add Layer 2 — refined types

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Add Layer 3 — references

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Add Layer 4 — contexts and capabilities

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Here `using [FileSystem]` declares the runtime dependency (Context
System), `throws(IoError)` declares the typed error boundary, and the
compiler separately infers compile-time computational properties (`IO`,
`Fallible`) with zero runtime overhead.

### Add Layer 5 — meta

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Add Layer 6 — proof

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Every program — from `print("hi")` to a formally verified system — is
the composition of a subset of these seven layers. Learn them in the
order your project needs them.

## Ready?

Review the quick syntax map in
**[Mental Model & Rosetta Stone](/docs/getting-started/mental-model)**,
or dive straight into **[Syntax](/docs/language/syntax)**.
