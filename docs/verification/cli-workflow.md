---
sidebar_position: 13
title: CLI Workflow
description: "Check Verum contracts, diagnose failed proofs and use JSON reports safely in CI."
---

# CLI Workflow {#cli-workflow}

Start with `verum check` to catch syntax and type errors. Use `verum verify` to test the contract itself. The [worked example](#4-typical-invocations) follows a valid postcondition, a broken one and a division by zero through the same CLI.

## Quick start {#quick-start}

Save this self-contained module to test `verum check`, `verum verify`, and `verum run --interp` in sequence:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Command overview {#1-command-overview}

Use `check` and `verify` while editing. For a broader review, run `analyze` on the project and `audit` on the trust assumptions. `smt-info` describes the available solvers and `smt-stats` reads telemetry. See [CLI commands](../tooling/cli.md) for the full toolset.

## 2. `verum check` — Files and projects {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Flags {#flags}

For a file, `--parse-only` stops after parsing. Use `--script` with a file that needs script syntax, or `--workspace` for a workspace. The two flags cannot be combined.

### Exit codes {#exit-codes}

A successful check returns `0`. A compilation error during parsing or type checking of a file returns `101`. Treat any other nonzero exit as a separate error and read the diagnostic.

## 3. `verum verify` — Contracts and theorems {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

With `FILE`, the verifier analyzes one file. Use `--function NAME` to select a declaration. Without a path, run the command from the project root. For separate reports, give each file its own invocation and output path.

### Verification modes {#mode-flags-layer-1-verificationlevel}

The default is `--mode proof`. Use `thorough` or `certified` to select the corresponding strategy. For a file, `cubical` and `dependent` also select the proof path. The project’s `runtime` mode runs a check without proving the contracts.

### Choosing a strategy {#strategy-flags-layer-2-verifystrategy}

`verum verify` rejects `--mode static` and has no `--strategy` option. To inspect per-declaration `@verify(...)` requests, use [ladder dispatch](#ladder-dispatch-ladder).

### Solver selection {#solver-selection}

`--solver auto` is the default. Use `--solver capability` for capability-based routing or `--solver portfolio` to request several strategies. Record the choice when comparing runs.

### Timeout and budget {#timeout-and-budget}

`--timeout 60` sets a solver timeout in seconds. `--budget 5m` limits a project run and a query already in progress can finish later. With `FILE`, the CLI warns and ignores `--budget`.

### Counterexamples {#counterexamples}

A `failed` result can include a textual model in `counterexample`. Check the values against the failed condition. An absent model or a `timeout` does not establish a [counterexample](./counterexamples.md).

### Profiling {#profiling}

`--profile` separates analysis, proof setup and verification time. `--profile-obligation` also lists up to ten of the slowest checks. Both `--profile-obligation` and `--export PATH` enable profiling. Add `--show-cost` for suggestions.

### Export {#export}

`verum verify FILE --export report.json` writes a verification report. Use a fresh path for every run, separate from the source file. Early errors can leave a previous report untouched.

Project reports give each file’s result in `files[].status`. The proof strategy is in `mode` unless `mode` is `compare`, in which case it is in `comparison_strategy`. `budget_status` is `exhausted` if the time limit caused a file or a comparison step (`runtime_check`) to be skipped (`skipped_budget`). It is `exceeded` if all work finished after the deadline. Both return `105`.

`verum export` and its alias `verum export-proofs` support `typed-ir` and `owl2-fs`. Requests for Lean, Coq, Agda, Dedukti or Metamath proof certificates return `106` before writing output. See [proof export](./proof-export.md).

### Comparison and interactive modes {#comparison-and-interactive-modes}

For a project, `--compare-modes` compares proof verification with checking alone. `--interactive` and `--interactive-tactic` open the same interactive session. Omit `FILE` for these options.

### Ladder dispatch (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` runs the project dispatcher separately. Read `theorems[].verdict`. `open` and `timeout` fail the run. `dispatch_pending` is a failure for `thorough` and `certified` and advisory otherwise. Only `closed` means the dispatcher closed the obligation.

A pending theorem counts once toward `pending_strict` if any declared strategy is `thorough` or `certified`. In `totals`, `dispatch_pending` includes `pending_strict`. A positive `hard_failures` count returns `105`. `hard_failures = open + timeout + pending_strict`.

### Closure-cache incremental verification (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

In project mode, `--closure-cache` requests theorem caching. `--closure-cache-root PATH` selects the directory and requests caching too. Compare runs with the same [inputs](../tooling/incremental-cache.md) and check actual cache hits before attributing a speedup to reuse.

### Debug flags {#debug-flags}

`--dump-smt DIR` and `--solver-protocol` help inspect solver queries. `--check-smt-formula FILE` checks a raw SMT formula separately. `--smt-proof-preference` alone produces no certificate.

A changed-file list from `--diff` does not guarantee that only those files will be verified. Give the command a specific path when isolation matters.

### Exit codes {#exit-codes-1}

A normal `verum verify FILE` run returns `0` on success. Verification errors, including failed obligations and timeouts, return `105`. The CLI can write JSON before returning `105`. Other errors, such as invalid arguments, can have different codes.

## 4. Read three verification results {#4-typical-invocations}

Save this as `sample.vr` in a fresh directory. All three functions type-check. Only the first satisfies every obligation.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Check the input {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

This catches source errors before you run the verifier.

### 4.2 Verify the unchanged value {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Expect `0` and one result with `function` set to `unchanged` and `status` set to `proved`. The body returns exactly the promised value.

### 4.3 Challenge the postcondition {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Expect `105` and `failed` for `broken`. The body still returns `x`. Any model with `result = x` contradicts the strict inequality. Check that relationship for any integer the solver picks.

### 4.4 Find a failure in the body {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Expect `105` and `failed` for `quotient`. Even without an explicit postcondition the division must be safe. The model gives `b = 0`. Decide whether to require a nonzero divisor or handle zero in the body.

The following fields come from `results[0]` in `quotient.json`. The model is text and its formatting can vary.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Check a change in CI {#4-5-migration-audit}

Run the original and a copy with just one condition changed. Require a successful baseline, the intended failure on the changed declaration and unchanged outcomes for the others. A parser error, timeout or unrelated failure invalidates this test.

## 5. `verum analyze` — static analysis suite {#5-verum-analyze-static-analysis-suite}

Inspect reference escape, context use and refinement coverage with `--escape`, `--context` or `--refinement`. Use `--all` to request all three.

## 6. `verum smt-stats` — Solver statistics {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` reads recorded solver statistics. Save them before `--reset`. A session summary can include more than the file you are investigating.

## 7. `verum smt-info` — backend diagnostics {#7-verum-smt-info-backend-diagnostics}

Compare `verum smt-info --json` locally and in CI when the same input gives different results.

## 8. `verum audit` — trusted-boundary enumeration {#8-verum-audit-trusted-boundary-enumeration}

Use `verum audit --proof-honesty` to inspect proof quality and `--framework-axioms` to review assumptions. Select `--format json` for machine-readable audit output.

## 9. Configuration file reference {#9-configuration-file-reference}

In the project’s `verum.toml`, set a default budget and optionally override it in a named profile.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Select this project profile with `verum verify --verify-profile release`. An explicit `--budget` takes precedence.

## 10. Interoperability {#10-interoperability}

### 10.1 Exit-code contract {#10-1-exit-code-contract}

In CI, check the process exit code, then match each expected declaration by `results[].function`. Check `status` and inspect `diagnostic` when present. Reject missing or duplicate results.

Count `proved` and `tactic_checked` separately. `no_obligations` means there was nothing to prove. `assumed`, `admitted`, `skipped` and `timeout` cannot demonstrate a completed proof.

A theorem can appear as `theorem workspace_window_fits` in the `function` field. Keep the prefix when matching the name. For a negative test, also check that `counterexample` contains the expected witness.

The `failed` total includes three outcomes. Check `results[].status` for each declaration. A `failed` row can include a counterexample. An `interrupted` check stopped early, and an `inconclusive` check could not decide the claim. Both leave it open.

### 10.2 Read the matching JSON format {#10-2-json-schema-stability}

`verify FILE --export PATH` produces `results` and aggregate counts. `verify --ladder --ladder-format json` produces `theorems` and `totals`. `audit --format json` has its own format. `verum verify` has no general `--json` flag.

### 10.3 LSP and Studio {#10-3-lsp}

`--lsp-mode` or `VERUM_LSP_MODE` selects line-delimited JSON diagnostics. `--export` and the usual exit codes still apply. Project runs with `--mode runtime` alone produce plain text and ignore `--budget` and `--export`.

[Studio](../tooling/studio.md) uses `verum-source-replay` for individual proof checks. Record its selected declaration and profile alongside any separate CLI report.

## 11. Troubleshooting quick table {#11-troubleshooting-quick-table}

| Symptom | Action |
| --- | --- |
| No report | Check the destination directory, source diagnostics and LSP mode. |
| Unexpected success | Check the declaration name and look for `no_obligations` or an empty result set. |
| Slow verification | Use `--profile-obligation` to separate solver time from analysis and setup. |
| Missing certificate | Check the requested format and the diagnostic for `106`. |

## 12. See also {#12-see-also}

- [Gradual verification](./gradual-verification.md)
- [Trusted kernel](./trusted-kernel.md)
- [SMT routing](./smt-routing.md)
- [Counterexamples](./counterexamples.md)
- [Tooling → CLI](../tooling/cli.md)
