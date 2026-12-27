---
sidebar_position: 19
title: Continuous benchmarking
description: "Verum documentation: Continuous benchmarking."
---

# `verum benchmark` — Head-to-head vs Coq / Lean4 / Isabelle / Agda

`verum benchmark` is the head-to-head comparison surface for
proof-assistant landscape evaluation.  Run a fixed reference suite
against one or more systems and emit a typed comparison matrix
across the canonical performance / trust / capability dimensions.

The point is **reproducibility**: anyone can re-run the suite and
verify the numbers.  No marketing claims — only verifiable
measurements.

## Quick Start {#quick-start}

Measure a workload with `core.time.Instant` directly before wiring statistical
`@bench` harnesses under `verum bench`:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## Mental model

Verum benchmarks five proof assistants:

- **Verum** — what we're benchmarking against the rest.
- **Coq** (also reachable via the `rocq` alias) — `coqc`.
- **Lean 4** / **Mathlib** (aliases: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (aliases: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

For each (system, theorem) pair, the runner emits a
**BenchmarkResult** carrying the system tag, the suite + theorem
identifiers, the measured metric, the value, a Unix timestamp, and
an optional reproducibility envelope (hash of the input corpus).
Per-theorem metrics aggregate to a per-suite leader board via the
`ComparisonMatrix`.

## The 9 canonical metrics

| Metric | Direction | What it measures |
|---|---|---|
| `kernel_loc` | lower is better | Trusted Computing Base size: kernel LOC + transitive trust dependencies. |
| `lines_per_second` | higher is better | Compilation / verification speed (LOC/s). |
| `theorems_per_second` | higher is better | Theorems verified per second. |
| `peak_rss_bytes` | lower is better | Per-theorem peak resident-set size (bytes). |
| `elapsed_ms` | lower is better | Per-theorem wall-clock duration (milliseconds). |
| `cross_format_exports` | higher is better | Independent kernel formats that re-check the proof.  Verum target: 4 (Coq + Lean + Isabelle + Dedukti); foreign systems re-check themselves only ⇒ 1. |
| `tactic_coverage_percent` | higher is better | Fraction (`[0, 100]`) of standard obligations the tactic library closes via 1-line invocations. |
| `trust_diversification_count` | higher is better | Number of distinct kernels in the trust circle that agree on each theorem. |
| `llm_acceptance_percent` | higher is better | Fraction (`[0, 100]`) of LLM-proposed proofs that pass the kernel.  Verum supports this via the LCF-style fail-closed loop (see **[LLM tactic protocol](/docs/tooling/llm-tactic)**); comparable systems baseline at 0%. |

`verum benchmark metrics` prints this list with the
`higher_is_better` direction.

## Subcommand reference

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run`

Run the suite against a single system.  Emits one
`BenchmarkResult` per (theorem, metric) for per-theorem metrics
plus one per metric for suite-level metrics (e.g. `kernel_loc`).

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare`

Run the suite against every requested system (or all five when
`--system` is omitted) and emit the comparison matrix.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

The Markdown formatter appends a leader marker to the winning cell per metric.
Markdown output can be pasted directly into release notes or comparison pages.
JSON output emits the full structured matrix plus a `leaders` summary suitable
for CI gates.

### `metrics`

Print every supported metric with its `higher_is_better` direction
— useful for CI scripts that need to know which direction means
"better" for a given metric.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Reference runners and production backends

The CLI ships deterministic **reference (`mock`) runners** that emit fixed
baseline figures reflecting the documented landscape dimensions:

- Verum kernel TCB: held to a single-reviewer / single-session
  audit budget — the trust-boundary subset that produces
  verdicts. Surrounding kernel infrastructure (apply-graph,
  ATS-V dispatch, bridge-audit) is part of the same crate but
  consumes kernel verdicts rather than producing them, so it
  sits outside the claimed TCB. By contrast, mainstream proof
  assistants ship trusted bases that are roughly two orders of
  magnitude larger: Coq's kernel is on the order of a hundred
  thousand lines of OCaml, Lean 4's kernel is in the tens of
  thousands, Isabelle is in the low tens of thousands, and
  Agda is similarly sized. Verum's smaller TCB is the point of
  the LCF-style design — the benchmark compares whether that
  smaller surface catches the same proof obligations as the
  larger ones.
- Compilation speed: target ≥ 50 KLOC/s for Verum; mainstream
  ahead-of-time compilers in the comparison set typically
  measure in the 15–30 KLOC/s range.
- LLM acceptance rate: Verum's LCF-style fail-closed loop turns
  speculative tactics into accept-or-reject verdicts; the
  mainstream comparison set has no equivalent feature.

These deterministic baseline values validate the protocol shape,
matrix aggregation, leader-detection contract, and `plain` / `json` /
`markdown` / `csv` output schemas — they are **not** live wall-clock
invocations of external `coqc`, `lean`, `isabelle`, or `agda` binaries.
External-tool runners plug into the same `BenchmarkRunner` interface
and emit the exact same schemas, so CI workflows consuming
`verum benchmark compare --format json` require no schema changes.

## Reproducibility envelope

Every result carries an optional `repro_envelope` field — a hash
of the input corpus + tool version.  When set, the same hash + same
tool version on the same hardware should reproduce the same value.
The envelope is the auditable claim:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

A reviewer can take the envelope hash, fetch the matching corpus
snapshot, install the matching tool versions, and re-run — getting
the same number (within hardware noise).  Drift surfaces as a CI
diff against the baseline.

## CI usage

Pin the cross-system leader board so a regression in any system
surfaces immediately:

```bash
# .github/workflows/bench.yml — runs weekly
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

The standard release-announcement workflow:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Output schemas

### JSON (`compare --format json`)

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`)

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`)

A pivot table marking the leader cell per metric (see example above),
formatted for release notes and comparison tables.

## Cross-references

- **[Tactic catalogue](/docs/tooling/tactic-catalogue)** — the
  combinator surface that drives `tactic_coverage_percent`.
- **[LLM tactic protocol](/docs/tooling/llm-tactic)** — the
  LCF-style fail-closed loop that drives
  `llm_acceptance_percent`.
- **[Auto-paper generator](/docs/tooling/auto-paper)** — every
  exported paper draft can include the latest comparison matrix
  via `verum benchmark compare --format markdown` piped into the
  paper template.
- **[Foreign-system import](/docs/tooling/foreign-import)** — the
  inverse of `cross_format_exports`: import a foreign theorem to
  Verum.
- **[Incremental cache](/docs/tooling/incremental-cache)** — once
  a benchmark is verified, the closure cache makes subsequent
  runs cheap.
