---
sidebar_position: 5
title: Performance
description: Measuring, understanding, and improving Verum performance.
---

# Performance

Verum code starts fast (LLVM AOT, CBGR escape analysis) and can be
made very fast with targeted effort. This guide covers how to
measure and where to spend that effort.

## Quick Start {#quick-start}

Promote hot inner-loop slice or fixed-array parameters explicitly to Tier 1
`&checked` references so escape analysis guarantees zero CBGR check overhead:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## The speed of Verum

Expect, out of the box:

| Workload | Bar vs C |
|---|---|
| Tight numeric loops | 1× — parity |
| Pointer-heavy structures | 1× — parity (CBGR checks eliminated by tier analysis) |
| Async / IO-bound servers | comparable to Rust tokio |
| Math / tensor operations | ≥1× with SIMD |
| Allocator-heavy workloads | Mimalloc-class |

Parity with C is the acceptance bar for every workload class — a
benchmark below 1× is a defect being closed, never a published
target. Above-parity results are the design intent where
whole-program optimization (fusion, devirtualization, bounds-check
elimination) sees more than a C compiler can.

Variance within the range tracks how well CBGR escape analysis
promotes references in your specific code.

## Measure first

```bash
verum bench                              # run all @bench functions
verum profile --cpu [file.vr]            # elapsed compiler time
verum profile --memory [file.vr]         # compiler reference tiers and static cost model
verum profile --compilation [file.vr]    # per-phase compilation timings
verum analyze --escape                   # reference-tier promotion report
verum analyze --refinement               # refinement coverage
verum build --timings                    # per-phase compile time
```

Write benchmarks as zero-argument `@bench` functions (discovered across
`benches/`, `tests/`, and `src/` by `verum bench`):

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` invokes each zero-argument `@bench` function across warm-up
and measurement phases and computes median and confidence intervals. (For
programmatic in-code timing harnesses outside `verum bench`,
`core.runtime.Bencher` provides `Bencher.new()` and `.iter(...)`.)

Never micro-optimise before profiling. In particular:

- **CBGR overhead is often zero** (promoted to `&checked T`).
- **LLVM inlines aggressively** at `[optimization] level = 3` (release builds).
- **`Iterator.fold` is generally as fast as a hand-written loop.**

## The top 5 wins

### 1. Turn on release mode

```bash
verum build --release
```

Default debug builds are 2–20× slower. This is the single biggest
gain, always measure on release builds.

### 2. Enable LTO on the release profile

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # fewer translation units = better inlining

[lto]
enabled = true
mode = "thin"          # or "full" for one more percent at much higher compile cost
```

`thin` LTO gives most of the benefit at ~2× the compile time of no
LTO. `full` LTO adds a few extra percent at 5–10× compile time.

### 3. Target-specific CPU

```toml
[llvm]
target_cpu = "native"       # for machines you'll deploy on
# or for a specific ISA baseline:
target_cpu = "x86_64-v3"
```

`native` unlocks AVX2 / AVX-512 / BMI / FMA / whatever the target
has. For release binaries shipped to heterogeneous hardware, use
`@multiversion` on hot functions (see below).

### 4. CBGR tier promotion

If `verum analyze --escape` shows a low promotion rate on a hot
function, rewrite so the compiler can prove local scope. Common causes
of escape:

- Storing a reference in a record that outlives the scope (use
  `Heap<T>` to own, or `Shared<T>` to share).
- Passing a reference to an opaque function (the compiler can't see
  what happens to it).
- Returning a reference from a function whose inputs are all owned
  (the reference has nothing to borrow from).

After the rewrite, request `&checked T` explicitly — the compiler
will confirm the promotion was possible.

### 5. Choose the right data structure

- **Linear scans on small n**: `List<T>` beats `Set<T>` until the set
  is large enough to amortise hashing. Rule of thumb: < 16 items,
  prefer `List`.
- **Ordered iteration + lookup**: `BTreeMap` over `Map`. Same O(log n)
  vs O(1) tradeoff as Rust.
- **Producer/consumer**: prefer `channel` (MPSC) over `Mutex<List<T>>`
  + `Condvar`.

## Targeted optimisations

### Explicit SIMD via `core.simd`

Explicit SIMD requires a known deployment target. The platform CPU-feature
query has no executable implementation, so
`@cfg(target_has_feature("avx2"))` cannot establish that the target supports
AVX2. Choose instructions only when the deployment target guarantees them.

See [`simd`](/docs/stdlib/simd).

### Runtime CPU dispatch with `@multiversion`

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Single-version compilation"}

`@multiversion` requires at least one named `variant = "features"` entry;
its variants are recorded by the front end, but the compiler emits a single
compiled body without runtime CPUID dispatch. Write the default
implementation so that it is complete and correct on its own, as it is the
only version executed.

:::

### `@inline(always)` and `@hot` / `@cold`

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Use sparingly — LLVM's own heuristics are very good. Reserve these
for cases profiling shows mattering.

### Loop unrolling and vectorisation hints

```verum
@unroll(4)                  // positional count N, or @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // or positional @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Profile-guided optimisation

Profile-guided optimisation (`--pgo`) is not supported by `verum build`. For release builds, use link-time optimisation and build profiles instead:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` exposes `--release`, `--profile <NAME>`, `--lto thin|full`, and the `--emit-*` inspection flags (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`); neither `--pgo` nor `--opt-level` is accepted on the command line.

## Memory / allocation

### Use `Shared<T>` / `Heap<T>` deliberately

Every `Heap.new` / `Shared.new` is an allocation. For a hot path
that creates many short-lived heap values, consider:

1. **A local buffer** reused across iterations.
2. **An arena** (`core.mem.arena.GenerationalArena`) — a non-generic
   byte bump arena with chunked pinning growth and O(1) bulk reset.

### Prefer `&[T]` over `List<T>` in parameters

Taking `&List<T>` requires the caller to have a concrete `List`; taking
`&[T]` is more general and allows the caller to pass a slice, array,
or sub-range of a `List`.

### Pre-allocate when size is known

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

vs.

```verum
let out: List<_> = iter.map(transform).collect();   // also sizes correctly via size_hint()
```

The second form can be equivalent if the iterator has a precise
size hint. Profile both.

## Async performance

### Don't `await` inside a `Mutex` guard

`core.sync.mutex.Mutex.lock()` is synchronous and blocks the OS thread.
Holding its `MutexGuard` across an `.await` point blocks the worker thread
and serialises other tasks. Gather the work you need, drop the guard, then
`await`:

```verum
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

// Don't
let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // blocks worker thread across .await
guard.commit(data);

// Do
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### Use `spawn_blocking` for CPU-bound work

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Reserves a thread-pool thread so the async executor keeps processing
other tasks.

### Pick the right executor

Configure the async scheduler under `[runtime].async_scheduler` in
`verum.toml`. `work_stealing` is the default (`multi_threaded` is also
available). For latency-sensitive single-threaded workloads (games, GUIs,
embedded), select `single_threaded` — it removes cross-thread
synchronisation overhead on every task wake.

## Verification performance

### Cache SMT proofs

Enabled by default — results are keyed on the obligation's SMT-LIB
fingerprint. Across builds, ~85% hit rate is typical. Check:

```bash
verum smt-stats
```

### Avoid unbounded quantifiers

`forall x: Int. P(x)` forces the solver to synthesise triggers.
Whenever possible, bound the quantifier: `forall x in 0..n. P(x)`.

### Reflect common predicates

Instead of inlining a 10-line predicate in 50 different refinements,
extract it to a reflected function. The solver reuses the axiom across
obligations.

## Compile-time performance

If `verum build` is slow on clean builds:

```toml
[profile.dev]
codegen_units = 256      # more parallelism
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` shows where the time goes. Typical hotspots:

- Semantic analysis and CBGR escape analysis in generics-heavy code.
- Formal verification when many `@verify(formal)` functions carry large
  obligations.
- Native AOT lowering (VBC to LLVM) when LTO is `full`.

## See also

- **[intrinsics](/docs/stdlib/intrinsics)** — low-level performance
  primitives.
- **[simd](/docs/stdlib/simd)** — portable vectorisation.
- **[Troubleshooting](/docs/guides/troubleshooting)** — when perf is
  catastrophically bad.
- **[Architecture → runtime tiers](/docs/architecture/runtime-tiers)**
  — the interpreter / AOT execution model, CBGR safety tiers, and
  the five runtime profiles.
