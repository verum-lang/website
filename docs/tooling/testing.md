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

:::tip{title="All examples on this page pass `verum check`"}
Every code snippet uses real attributes, real stdlib functions, and
real CLI flags as of the current `verum` build. Examples that
demonstrate Stage-2 features (`@before_each`, `@after_each`,
`@snapshot`, context-system mocks via `provide [...]`) are explicitly
called out — copy-pasting them today will *not* compile.
:::

This page is the entry point to that surface. Each section links to a
deeper document where applicable.

```bash
verum test                    # run every @test, @property, @test_case
verum test --interp           # same, but through the Tier-0 interpreter
verum test --list             # don't run, just print what was discovered
verum test --format junit     # emit JUnit XML for CI
verum bench                   # run every @bench with time-budget sampling
```

## Discovery

`verum test` walks `tests/*.vr` (recursively) and collects:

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
| How a test runs | compile checked source → VBC → execute in-process | compile file → native binary → spawn |
| Startup | ~0 ms | LLVM path + process spawn (~200 ms first time) |
| Panic reporting | Verum `Panic` enum, full interpreter diagnostics | exit code + captured stdout/stderr |
| `@property` | Supported (the only tier that supports PBT — per-iteration argument injection requires in-process Value construction) | downgrades to interpreter automatically |
| Coverage (`--coverage`) | n/a | per-function entry counter instrumentation (export not yet wired) |
| Typical use | fast local iteration, flaky-test reproduction | CI, release validation |

Both `--interp` and `--aot` run directly against the `verum` binary's embedded
precompiled standard-library archive (`runtime.vbca` and `runtime.core_metadata`),
so standalone SDK binaries execute tests without requiring an adjacent `core/`
source directory. When `[test].parallel = true`, `--test-threads` defaults to
`2` under `--aot` (bounding concurrent LLVM memory) and to the host CPU count
under `--interp`.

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
assert_approx_eq(left, right, tolerance = 1e-9);  // Float compare
assert_between(value, lo, hi);                    // inclusive range
assert_is_sorted(&list);                          // ascending order
assert_contains(&list, &needle);                  // membership
assert_panics(|| { something_bad(); });           // expect panic — SEE THE NOTE BELOW
```

Every assertion panics on failure with a stable message prefix; the
runner reads the resulting `InterpreterError.Panic` or process exit
code 1 and categorises the test as failed.

:::caution{title="`assert_panics` does not currently work"}
the panic it is meant to catch walks straight
through it, so a body that panics fails the test and a body that does not
fails the assertion — there is no body for which it passes. Write the
panic law through `catch_unwind` instead:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Note the closure body is an EXPRESSION. A block ending in a statement —
`|| { something_bad(); }` — does not bind the generic's return type and
is refused with `expected '_', found 'Unit'`; end such a block with an
explicit `()`. And a runtime trap is not a panic: division by zero aborts
rather than unwinding, so `catch_unwind` does not see it.
:::

## Property-based testing

Property tests take typed parameters. The harness synthesises
generators from the parameter types (including **refinement types**
— so `Int{ it > 0 && it < 1024 }` is generated within bound for free),
runs the function 100 times by default, and shrinks any failure to a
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

Instruments each test binary with a per-function entry counter and
reports how many functions were instrumented.

:::caution{title="Export is not implemented yet"}
`--coverage` really does change the generated code — the binary carries
a counter array that is incremented on every function entry — but
nothing writes it out. Both halves are one
grep each. The instrumentation is real:

```
grep -rn __verum_coverage_counters crates/ --include='*.rs'
# four hits, and the line numbers deliberately are not written down here:
#   verum_codegen/src/llvm/vbc_lowering.rs   twice — the array is created,
#                                            and it is incremented
#   verum_codegen/tests/llvm_codegen_tests.rs  a test pins it in the IR
#   verum_cli/src/commands/test.rs             names it in a comment
```

(This block used to cite lines. Checked, the increment
site had moved by thirty-seven lines and a fourth hit had appeared —
which is the normal fate of a line number in prose, and the reason the
grep is the citation.)

The export is not:

```
grep -rn 'profraw\|profdata\|instrprof' crates/ --include='*.rs'
# two hits, both inside ONE comment in verum_cli that says these do
# not exist — there is no machinery, only the note recording its absence
```

That second output is worth reading carefully: the words are present
*because* a comment states they are missing. A fingerprint of ABSENCE is
proof; a fingerprint of PRESENCE is not. The counters live in the running
process and go away with it, so there is nothing for `llvm-cov` to read.

This page previously described LLVM source-based coverage and a
`default.profdata` that "works with every LLVM tool". That was never
what the compiler emitted — the instrumentation is a bespoke counter
array, not `-instrument-coverage`.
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

## What `verum test` covers today

A capability-level summary of what the runner does, so you can plan
your test strategy at a glance:

| Capability | What it gives you |
|------------|-------------------|
| `@test`, `@test_case`, `@property` | Three test shapes — single, parametrised, randomised — driven from one CLI |
| Extended assertions | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, plus `catch_unwind` for expected panics — each printing structural diagnostics, not just *“assertion failed”* |
| Property runner | Hedgehog-style integrated shrinking, refinement-type-driven generators, seed-based replay, auto-pruning regression database |
| CI integration | JUnit XML, TAP v13, SARIF 2.1.0, NDJSON output formats — all stable schemas |
| Coverage | `verum test --coverage` instruments AOT test binaries with per-function entry counters (profile export to external tools is not yet implemented) |
| Bench harness | Criterion-style time budgets, bootstrap 95 % CI, Tukey outlier classification, baseline save / load / diff |

The rest of this page works through each of those in detail.
