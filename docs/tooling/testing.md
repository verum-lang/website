---
sidebar_position: 8
title: Testing
description: "Verum documentation: Testing."
---

# Testing in Verum

Verum's testing surface is built into the `verum` binary. There is no
separate test runner to install, no configuration file to bootstrap,
and nothing equivalent to `cargo test` vs `nextest` vs `proptest` vs
`insta` vs `criterion` vs `tap-junit` — every style of testing a
production codebase needs is reachable from one command.

Every example on this page uses standard attributes, standard-library
assertions, and CLI flags accepted by `verum test` and `verum bench`. Each
section links to a deeper reference where applicable.

```bash
verum test                    # run every @test, @property, @test_case
verum test --interp           # same, but through the Tier-0 interpreter
verum test --list             # don't run, just print what was discovered
verum test --format junit     # emit JUnit XML for CI
verum bench                   # run every @bench with time-budget sampling
```

## Quick Start {#quick-start}

Check boundary behaviour with Verum's built-in `assert_eq` and `assert_ne`
functions (no `!` macro suffix) before organizing cases under `@test`:

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## Choosing a testing or verification style {#choosing-a-testing-style}

| Mechanism | Scope | When to use |
|---|---|---|
| `@test` | Concrete example / regression | Specific scenarios, edge cases, integration flows under `tests/` |
| `@test_case(...)` | Parametrised table | Running one assertion body across curated input/output rows |
| `@property` | Randomised (default `256` cases + shrinking) | Algebraic laws, round-trips, invariants over broad input domains |
| `@bench` | Time-budget statistical sampling | Performance tracking and baseline comparisons via `verum bench` |
| `verum verify` | Exhaustive SMT proof | Mathematical guarantees (`requires`, `ensures`, refinements) over *all* inputs |

## Discovery

Only a package named `core` in a `core/` directory containing `mod.vr` also searches `../core-tests/`.

`verum test` walks `tests/*.vr` and `core-tests/*.vr` (recursively) and collects:

| Attribute | What it becomes |
|-----------|-----------------|
| `@test fn f() { … }` | one test entry named `modulename::f` |
| `@property fn f(args…) { … }` | one **property-based** entry — the harness feeds random inputs and shrinks on failure |
| `@test_case(args…)` on one function | N entries, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | the entry is present but skipped by default |
| whole-file test (file has `fn main()` and no `@test`, `@test_case` or `@property`) | one entry named after the file |

If a fixture under `tests/` contains a package with its own `Verum.toml`
or `verum.toml`, discovery skips that package’s `target/` build directory.
You can still use `tests/target/` for ordinary test sources when `tests/`
has no package manifest.

The runner parses each file and evaluates `@cfg` before listing or running
tests. Test mode enables `@cfg(test)`. The manifest's `[features].default`
list supplies enabled features. A disabled test leaves no entry, even when
the same file defines a helper `main`. If every test is disabled, the JSON
suite and summary report zero tests.

The interpreter compiles each test file separately. Two files under
`tests/` or `core-tests/` can each define `main` and private helpers with
the same names. Running a script at the package root does not load these
test directories as application modules. A directory such as `src/tests/`
still belongs to the application.

Use `src/lib.vr` for declarations shared with tests. In a package with
only `src/main.vr` as its source entry, a test file that defines its own
`main` runs independently of the application entry. A test file without
a `main` can use declarations from the application entry.

Syntax errors and malformed `@cfg` conditions stop discovery. The message
points to the line and column in the file the runner parsed. A missing
or ambiguous body causes a compilation error when the test runs. The interpreter checks the selected declaration in its source file,
including when another module defines a function with the same name.

To inspect the active test list, run either command.

```bash
verum test --list
verum test --list --format json     # machine-readable
```

## Execution tiers

Like `verum run`, the test runner can drive either the VBC interpreter
or the AOT-compiled native binary. They behave identically on passing
tests; differences are in failure-mode reporting and performance:

|  | Interpreter (`--interp`) | AOT (`--aot`, default) |
|--|--------------------------|------------------------|
| How a test runs | compile checked source → VBC | compile file → native binary → spawn |
| Panic reporting | Verum `Panic` enum, full interpreter diagnostics | exit code + captured stdout/stderr |
| `@property` | Supported (the only tier that supports PBT — per-iteration argument injection requires in-process Value construction) | downgrades to interpreter automatically |
| Coverage (`--coverage`) | n/a | per-function entry counter instrumentation (in-memory only; no disk profile export) |
| Typical use | fast local iteration, flaky-test reproduction | CI, release validation |

`--interp` — When several test files are selected, Verum normally starts a separate process for each file.

Both `--interp` and `--aot` run directly against the `verum` binary's embedded
precompiled standard-library archive (`runtime.vbca` and `runtime.core_metadata`),
so standalone SDK binaries execute tests without requiring an adjacent `core/`
source directory.

Runs using the same state directory share two worker slots across `--interp` and `--aot`. Use `--test-threads 1` to run a suite serially. Each request for a slot can wait up to 120 seconds. Locks live in `~/.verum/state/test-workers` by default. Set `VERUM_STATE_DIR` to an absolute path to change the state directory.

`verum test --interp` type-checks and compiles the selected test file, the
cog root (`src/lib.vr` or `src/main.vr`, when present), and the sibling
`src` modules it imports. A root function can use a sibling type in its
signature, call a sibling function, or return a value computed with `@const`.
A type mismatch points to the offending line, even in a sibling function the
test never calls. A malformed root also stops the test before execution.
Ignored tests selected with `--ignored` or `--include-ignored` go through
the same check.

The CLI flags are identical to `verum run`:

```bash
verum test --interp                  # Tier 0
verum test --aot                     # Tier 1 (default)
verum test --tier interpret          # long form, same as --interp
```

You can also pin the default in `verum.toml`:

```toml
[codegen]
tier = "interpret"     # project-wide preferred tier

[test]
parallel = true        # run active tests on a rayon pool
timeout_secs = 30      # kill tests that outrun this
deny_warnings = true   # compile with -D warnings
coverage = false
```

## Filtering

All the idioms from `cargo test` / libtest:

```bash
verum test --filter my_module        # substring match on name
verum test --filter foo --exact      # require full match
verum test --skip slow               # exclude by substring (repeatable)
verum test --include-ignored         # run @ignore'd entries too
verum test --ignored                 # run ONLY @ignore'd entries
```

## Output formats — `verum test` {#output-formats}

One flag switches presentation; the runner collects results and emits
the chosen serialisation. Formats ship in two groups:

**Human-facing** (default `pretty`, alternative `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Machine-facing** — suppress the preamble and emit a single parseable
document:

| `--format …` | Consumer |
|--------------|----------|
| `json` | Newline-delimited JSON with a `suite` event, a named `test` event for each result, and a final `summary` event. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 with YAML error blocks — classic CI meta-runners, Perl toolchains, `prove`, and most enterprise dashboards. |
| `sarif` | SARIF 2.1.0 — GitHub Code Scanning uploads, Azure DevOps security dashboards, static-analysis aggregation pipelines. |

An executed test reports its `outcome` and `duration_ms`. A compilation
refusal has outcome `compile-error`. Its `error` contains the compiler's
reason, including source diagnostic codes and messages when available. For
conflicting callable declarations (for example, when a test file redeclares a
helper already defined in `src/main.vr`), both `--interp` and `--aot` report
both physical `file:line:column` source locations in both `pretty` and `json`
output without exposing internal function identifiers.
Captured `stdout` and `stderr` appear when nonempty. An isolated AOT failure
includes the test process's `exit_code` or Unix `signal` when known. A worker
that fails before producing a native test status reports its own termination.

Example (abbreviated):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Assertions

From `core.base.panic` — imported automatically, no ceremony needed:

```verum
// Core
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Added for reference-quality testing
assert_approx_eq(left, right, 1e-9);              // Float compare (positional tolerance)
assert_between(value, lo, hi);                    // inclusive range
assert_is_sorted(&list);                          // ascending order
assert_contains(&list, &needle);                  // membership
```

Every assertion panics on failure with a stable message prefix; the
runner reads the resulting `InterpreterError.Panic` or process exit
code 1 and categorises the test as failed.

:::caution{title="Use catch_unwind to assert expected panics"}
For tests that expect a panic, invoke `catch_unwind` directly rather than
calling `assert_panics`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

The closure body must produce a concrete expression type. A block ending in a
semicolon — `|| { something_bad(); }` — does not bind the generic return type
and is refused with `expected '_', found 'Unit'`; end unit-returning blocks
with an explicit `()`. Runtime traps such as division by zero abort rather than
unwinding, so `catch_unwind` does not intercept them.
:::

## Property-based testing

Property tests take typed parameters. The harness synthesises
generators from the parameter types (including **refinement types**
— so `Int{ it > 0 && it < 1024 }` is generated within bound for free),
runs the function 256 times by default (`[test].proptest_cases = 256`), and shrinks any failure to a
minimal counterexample.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

Depth-first treatment is on its own page: **[Tooling → Property
testing](/docs/tooling/property-testing)**.

## Parametrised tests

Each `@test_case` supplies one row of arguments. You can omit `@test`.
The runner gives each row a separate result, so a failed assertion
identifies the exact inputs. This example defines four rows.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

With the file saved as `tests/prop_cases.vr`, `verum test --list` includes
`prop_cases::add_table[0]` through `prop_cases::add_table[3]`.

Supply one literal per positional parameter. Use a separate function for
`@property` tests.

- Integer literals must fit both the parameter type and any explicit
  suffix. `Int` is signed and 64 bits wide. A `UInt64` parameter can take
  `9223372036854775808u64`. A `Byte` parameter accepts values from 0 to 255.
- Floating-point literals must be finite. A `Float32` parameter or an
  `f32` suffix also requires a finite result at single precision.
- Use `true` or `false` for `Bool`. A `Text` parameter receives the string
  contents without the surrounding quotes. If a helper needs `&Text`,
  accept `input: Text` and pass `&input` to the helper inside the test.

Discovery rejects missing arguments, out-of-range literals and expressions
such as `1 + 2`. An ignored row can stay out of a normal run. The runner
validates its arguments when you list tests, request the row by exact name
or select it with `--ignored` or `--include-ignored`. Syntax errors still
stop discovery.

Both execution tiers type-check the call for each selected row. To run
only the third row above, use
`verum test --exact --filter 'prop_cases::add_table[2]'`. Filtering limits
which calls the runner generates. Type errors in the test file's active
function bodies can still prevent compilation.

## Coverage

```bash
verum test --coverage
```

Instruments each AOT test binary with a per-function entry counter array
(`__verum_coverage_counters`) and prints how many functions were instrumented.

:::caution{title="In-memory counters only (no disk profile export)"}
`--coverage` emits an internal `__verum_coverage_counters` counter array that
is incremented on every function entry in the compiled AOT test binary, but the
counters remain in process memory and are not flushed to disk. The toolchain
does not emit `.profraw` or `.profdata` files for `llvm-cov`.
:::

## Benchmarking

`verum bench` parallels `verum test`: it discovers `@bench` functions
under `src/`, `tests/`, `benches/`, compiles each, and measures them
using the budget-driven sampling convention from Criterion.

```bash
verum bench                                            # defaults
verum bench --interp                                   # Tier 0
verum bench --filter hot_path                          # filter
verum bench --warm-up-time 0.5 --measurement-time 3.0  # trim budgets
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # regression diff
verum bench --format json | tee target/bench/latest.json
```

Each benchmark reports:

- **Median** (headline), **mean**, **stddev**, **min**, **MAD**
  (median absolute deviation).
- **95 % bootstrap CI** for the median (1 000 resamples) — printed as
  `±X%` so you can tell whether a regression is real or noise.
- **Tukey outlier fences** (1.5 × IQR and 3 × IQR) — reported as a
  count (`N/M` outlier-to-sample ratio); not dropped silently.

Baselines are JSON files under `target/bench/` and include the full
sample vector, so you can run arbitrary offline analysis.

Regression detection uses both a noise threshold AND 95 % CI overlap
— a headline delta smaller than the threshold OR overlapping CIs are
reported as *noise*; only non-overlapping changes above the threshold
are flagged as *slower* or *faster*.

## Regression database (PBT)

When a `@property` fails, the seed that produced the failure is
saved to `target/test/pbt-regressions.json`. Every subsequent run
**replays those seeds first** before drawing fresh ones. Two useful
properties follow:

1. **Flakes become non-flakes.** One-in-a-million failure that hit a
   specific seed is now a permanent fixture of the test suite until
   you fix it.
2. **Auto-prune on fix.** When a replayed seed now passes, the bug it
   captured is gone — the entry is removed from the DB automatically.

Every failure prints a one-line replay command:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Copy-paste that into a terminal and you reproduce the exact failure,
no git archaeology required.

## Project configuration (`verum.toml`)

Testing-related keys:

```toml
[test]
parallel = true              # rayon thread pool for active tests
timeout_secs = 30            # 0 = no limit
deny_warnings = false        # -D warnings during per-test build
coverage = false             # always-on coverage for this project

[codegen]
tier = "aot"                 # default tier for run/test/bench
```

See **[Reference → `verum.toml`](/docs/reference/verum-toml)** for the
full manifest schema.

## Capability overview

A capability-level summary of the test and benchmark runner:

| Capability | What it gives you |
|------------|-------------------|
| `@test`, `@test_case`, `@property` | Three test shapes — single, parametrised, randomised — driven from one CLI |
| Extended assertions | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, plus `catch_unwind` for expected panics — each printing structural diagnostics, not just *"assertion failed"* |
| Property runner | Hedgehog-style integrated shrinking, refinement-type-driven generators, seed-based replay, auto-pruning regression database |
| CI integration | JUnit XML, TAP v13, SARIF 2.1.0, NDJSON output formats — all stable schemas |
| Coverage | `verum test --coverage` instruments AOT test binaries with per-function entry counters (in-memory only; no disk profile export) |
| Bench harness | Criterion-style time budgets, bootstrap 95 % CI, Tukey outlier classification, baseline save / load / diff |
