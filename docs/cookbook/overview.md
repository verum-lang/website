---
sidebar_position: 1
title: Cookbook
description: Task-oriented recipes — real code for common Verum tasks.
slug: /docs/cookbook
---

# Cookbook

Short, focused recipes for the things you actually do. Each recipe
is self-contained — copy it into your project as a starting point.

Looking for longer guided builds? See **[Tutorials](/docs/tutorials)**.

## Quick start {#quick-start}

Every recipe in the cookbook is self-contained and runnable with `verum run`:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Getting data in

- **[Read a file, line by line](/docs/cookbook/file-io)** — `BufReader`,
  async variants, write safely.
- **[Parse and validate JSON](/docs/cookbook/json)** — strict runtime
  parsing into `JsonValue`, explicit typed record decoding, error
  handling, and JSON Lines.
- **[Validate at boundaries](/docs/cookbook/validation)** — refinement
  types at system edges; typed error responses.
- **[Regular expressions](/docs/cookbook/regex)** — compiling patterns
  with `Regex.new`, match and capture extraction, replacement, and
  splitting.

## Talking to the world

- **[HTTP client](/docs/cookbook/http-client)** — typed responses,
  retries, TLS config.
- **[HTTP server](/docs/cookbook/http-server)** — minimal typed
  server with routing, context-based DI, and test mocks.
- **[TCP sockets](/docs/cookbook/tcp)** — echo server, framing,
  half-close handling.
- **[DNS lookups](/docs/cookbook/dns)** — A/AAAA records, SRV, MX,
  timeouts.
- **[QUIC client](/docs/cookbook/quic-client)** — QUIC client
  advertisement and transport parameters.
- **[QUIC server](/docs/cookbook/quic-server)** — QUIC server transport
  parameters and listener API.
- **[HTTP/3 client](/docs/cookbook/h3-client)** — `H3Client` settings,
  requests, and responses over QUIC.
- **[HTTP/3 server](/docs/cookbook/h3-server)** — UDP endpoint with
  callback or async HTTP/3 handler.

## Running code

- **[Async basics](/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, cancellation.
- **[Channels](/docs/cookbook/channels)** — MPSC, broadcast, one-shot
  with back-pressure.
- **[Generators](/docs/cookbook/generators)** — sync `fn*` and async
  `async fn*` iterators.
- **[Structured concurrency with `nursery`](/docs/cookbook/nursery)** —
  parallel fetch, bounded parallelism, cancellation semantics.
- **[Resilience](/docs/cookbook/resilience)** — retries, circuit
  breakers, supervision policies.
- **[Scheduler](/docs/cookbook/scheduler)** — `TimerInterval` and
  `Interval` loops, jittered timers, `CronExpr` schedules, and
  deadline heaps.

## Collections & state

- **[Collections idioms](/docs/cookbook/collections)** — grouping,
  counting, sorting, `Map.entry` patterns.
- **[Interior mutability](/docs/cookbook/interior-mutability)** —
  `Cell` / `RefCell` / `OnceCell` / `LazyCell` decision tree.
- **[Sharing state across tasks](/docs/cookbook/shared-state)** —
  `Shared<T>`, atomics, `Mutex<T>`, `RwLock<T>`, and channel-based actors.
- **[Shared ownership](/docs/cookbook/shared-ownership)** — `Shared<T>`
  semantics, breaking cycles with `Weak<T>`.

## Types that prove things

- **[Refinement patterns](/docs/cookbook/refinements)** — positive /
  nonzero / in-range, length-indexed collections, pattern-validated
  text, cross-parameter refinements.
- **[Shape-safe arrays](/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` with compile-time dimension checks and
  runtime-shaped `DynTensor<T>`.
- **[`calc` proofs](/docs/cookbook/calc-proofs)** — equational
  reasoning inside a function body.
- **[Adding `@verify(formal)`](/docs/cookbook/adding-verification)** —
  promoting runtime checks into SMT-proven invariants.
- **[Reflection-friendly predicates](/docs/cookbook/logic-functions)** —
  writing pure functions the verifier unfolds automatically.
- **[Debugging SMT failures](/docs/cookbook/smt-debug)** — counter-
  example diagnostics, timeouts, strategy escalation.
- **[OWL 2 reasoning](/docs/cookbook/owl2-reasoning)** — ontology
  classification, consistency checks, `count_o`, and Functional-Style Syntax
  round-trip.

## Memory

- **[References in practice](/docs/cookbook/references)** — when to
  use `&T` vs `&checked T` vs `&unsafe T`.
- **[Arenas](/docs/cookbook/arenas)** — `GenerationalArena`, snapshots
  and bulk reset, `MemStackAllocator`, and scoped allocation contexts.

## Metaprogramming

- **[Writing a `@derive(...)`](/docs/cookbook/write-a-derive)** — a
  full walk-through of `@derive(DisplayAll)` and `@derive(Getters)`.

## Systems

- **[CLI tool](/docs/cookbook/cli-tool)** — `core.cli` apps and
  subcommands, TOML config files, error chains, exit codes, and
  spinners.
- **[TUI with the Elm loop](/docs/cookbook/tui)** — 7-layer terminal
  framework, scenes, event handling.
- **[FFI](/docs/cookbook/ffi)** — calling C libraries, boundary
  contracts, ownership transfer.
- **[Shell scripting](/docs/cookbook/shell-scripting)** — type-safe
  escaping, structured concurrency, typed command DSLs.

## Testing & linting

- **[Testing recipes](/docs/cookbook/testing-recipes)** — `@property`
  tests, `@test_case`, mocked contexts, `catch_unwind`, and benchmark
  baselines.
- **[Linter recipes](/docs/cookbook/linter-recipes)** — baselines,
  pre-commit hooks, PR-only gates, and custom AST rules.

## See also

- **[Tutorials](/docs/tutorials)** — longer end-to-end builds
  for a URL shortener, parser combinator, verified data structure,
  ETL pipeline, and MNIST classifier.
- **[Guides](/docs/guides/best-practices)** — FAQ, performance, security,
  troubleshooting.
