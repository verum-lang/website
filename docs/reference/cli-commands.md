---
sidebar_position: 5
title: CLI Commands
description: "Verum documentation: CLI Commands."
---

# CLI Commands

Complete `verum` command reference. For a usage-first overview, see
**[Tooling → CLI](/docs/tooling/cli)**.

## Project

### `verum new <name>`

Create a new Verum project.

Flags:
- `-p, --profile <application|systems|research>` — language profile controlling available features.
- `-t, --template <binary|library|web-api|cli-app>` — project template to scaffold (default `binary`).
- `--lib` — create a library project (shorthand for `--template library`).
- `--vcs <git|none>` — version control system to initialise (default `git`).
- `--path <DIR>` — create the project at a custom directory instead of `./<name>`.

### `verum init --profile <PROFILE>`

Initialise a Verum project in the current directory.

Flags:
- `-p, --profile <application|systems|research>` (required) — language profile controlling available features.
- `-t, --template <binary|library|web-api|cli-app>` — project template to scaffold (default `binary`).
- `--lib` — create a library project (shorthand for `--template library`).
- `--force` — overwrite an existing `verum.toml`.
- `--name <NAME>` — override project name (default: current directory name).

### `verum deps add <name>`

Add a dependency. Flags:
- `--version <version>` — pin the version.
- `--dev` — dev-only dependency.
- `--build` — build-only dependency.

### `verum deps remove <name>`

Remove a dependency.

Flags: `--dev`, `--build` — remove from the dev/build section.

### `verum deps update [<package>]`

Update dependencies (all, or a specific one).

### `verum deps list`

Flags:
- `--tree` — render as a tree.

## Build & run

### `verum build`

`verum build [PATH]` compiles a project or a single `.vr` file. Omit `PATH` to build the current project.

Flags:
- `--profile <NAME>` — build profile name.
- `--refs <managed|checked|mixed>` — reference safety mode (`managed`, `checked`, or `mixed`).
- `--release` — selects the same profile as `--profile release`. Project builds default to `dev`.
- `--target <triple>` — cross-compile.
- `--target-cpu <CPU>` — Select a CPU model for the target. For an AVR board, choose the CPU that matches its microcontroller, for example `atmega328p`.
- `--target-features <FEATURES>` — Use comma-separated `+` or `-` switches without spaces. Use `=` for a leading minus. These two flags override `[llvm].target_cpu` and `[llvm].target_features` independently.
- `--features <list>` — enable features.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — parallel jobs.
- `--timings` — per-phase timing report.
- `--verify <strategy>` — override the verification strategy
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — print verification routing telemetry after compilation.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Write a relocatable object (`.o`) without linking. Incompatible with `--emit-asm`, `--emit-llvm`, `--emit-bc` and `--emit-vbc`.
- `--emit-asm` — Write assembly (`.s`) for the selected target without linking.
- `-o <FILE>` / `--output <FILE>` — Set the output file for `--emit-obj` or `--emit-asm` only. Choose a path distinct from the input. Relative paths use the directory where you invoked the command.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — Windows PE subsystem (`console` default or `gui`; ignored on non-Windows targets).
- `--keep-temps` — keep intermediate artefacts.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

For a project or a single `.vr` file, use these flags to require public API documentation and catch inconsistencies before code generation.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Code | Build lint | Default | What to fix |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Add a `///` description above the public declaration. |
| `DOC002` | `doc_integrity` | `-W` | A local link such as `[Type](#Type)` must name exactly one visible declaration in the same module. |
| `DOC003` | `doc_integrity` | `-W` | Use the declared parameter name followed by a description on the same line. Write only one `@param` tag per parameter. |
| `DOC004` | `missing_param_docs` | `-A` | Add `@param value description` for each named parameter, using its declared name. |
| `DOC005` | `doc_integrity` | `-W` | Fix the syntax in a fenced `verum,check` example. The parser skips ordinary `verum` examples. |
| `DOC006` | `doc_integrity` | `-W` | Use a unique documentation anchor for each public declaration in this module. |

`-A` allows a finding and `-W` reports a warning. `-D` and `-F` fail the build. The strictest setting wins. `-D warnings` promotes warnings without enabling checks set to `-A`.

### `verum run [FILE]`

Run a single `.vr` file (interpreter default), a project directory (configured
`[codegen].tier`, defaulting to `aot`), or `-` to execute a script from
standard input.

Flags:
- `-e, --eval <EXPR>` — evaluate inline Verum code or an expression directly
  in memory (pure expressions auto-print; multi-statement scripts run verbatim).
- `--interp` — run via the Tier 0 VBC interpreter (overrides the project tier).
- `--aot` — compile to native via LLVM AOT and run; mutually exclusive with `--interp`.
- `--tier <interpret|aot>` — explicit execution tier selector overriding `[codegen].tier`.
- `-r, --release` — applies release settings without changing the selected tier. A script’s explicit `[profile].opt-level` takes precedence.
- `--timings` — show the actual execution route and elapsed time on `stderr`, including cache hits. For AOT the timer stops before the native program starts.
  Run `verum run --interp --timings .` again at the project root. `ProjectCachedVbc` means the
  interpreter reused cached bytecode. `ProjectInterpreter` means Verum compiled the project for
  this run.
  For VM runs, `stderr` also shows `Baseline JIT` followed by JSON, even on bytecode cache hits. `policy` records permission, `code_bytes` counts generated bytes and `returned` counts logical returns to the VM, including normal loop exits.
- `--allow <SCOPE>` (repeatable) — add a script permission grant (`<kind>[=<targets>]`,
  e.g. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — grant every script permission kind unconditionally; mutually exclusive with `--deny-all`.
- `--deny-all` — drop all script permissions, including frontmatter grants; mutually exclusive with `--allow-all`.
- `--stdin-filepath PATH` — resolve interpreted stdin (`-`) as this project file
  without writing it, including its project imports.
- `--stdin-mode source|script` — parsing policy for that stdin entry. `source`
  preserves module declarations and script headers; `script` also permits bare
  top-level statements. Requires `--stdin-filepath`; omitted mode preserves the
  CLI stdin scripting default. Imported files retain their source-declared mode.
- Arguments after `--` are forwarded to the program.
- `--runtime-report FILE` — write bounded CBGR errors, VBC method-dispatch
  measurements, and async task outcomes; requires `--interp` and a source file,
  stdin (`-`) or expression (`-e`), not a project run.
  The output must be a new file; existing files and symlinks are refused.
- `--runtime-run-id ID` — optional invocation identity for `--runtime-report`;
  otherwise a UUID is generated. Accepts 1–128 ASCII letters, digits, `-`, `_` or `.`.

The runtime report identifies submitted source bytes and the CLI's prepared
source separately. For `-e`, submitted source is the generated `print` statement.
Compiler refusal leaves observations unavailable; terminating the process may
leave an incomplete report. Consumers must check schema, run identity and source
hash before using it. See [Studio runtime observations](../tooling/studio.md#inspect-runtime-diagnostics)
for capture limits and source navigation. Runtime observations do not establish
memory safety for unexecuted paths.

### `verum check [PATH]`

Type-check only.

Flags:
- `--workspace` — check every workspace member.
- `--parse-only` — explicitly stop after syntax checking.
- `--script` — permit top-level statements in the selected entry file; cannot
  be used for a project or with `--workspace`.

Ordinary checking performs type analysis. Test-runner comments such as `@skip`,
`@test: parser` or `@expect` do not alter the compiler check.

Clean project checks (`0` errors) are cached on disk in
`target/.verum-check-cache/v1.bin` (`CheckCache`), keyed by a BLAKE3 project
fingerprint covering the compiler binary identity, resolved stdlib identity and
overrides, target/cfg/verify/language options, manifest bytes, and every sorted
`(module_path, physical_path, content_blake3)` across project and local path-dependency
cogs. Failing runs are never cached; clean runs with warnings replay the exact
serialized diagnostics on warm hits. Set `VERUM_NO_CHECK_CACHE=1` to bypass the
cache.

### `verum test`

Discovers `@test`, `@property`, and `@test_case` functions in `tests/` and `core-tests/`
and runs them against the binary's embedded precompiled standard-library
archive (`runtime.vbca` and `runtime.core_metadata`), requiring no adjacent
`core/` source directory. Tier is controlled by `--interp` / `--aot` (default:
AOT; property tests always route through the interpreter regardless
— see **[Tooling → Property testing](/docs/tooling/property-testing)**).

Only a package named `core` in a `core/` directory containing `mod.vr` also searches `../core-tests/`.

Filtering:
- `--filter <STR>` — substring match on test name.
- `--exact` — require full-match instead of substring.
- `--skip <PATTERN>` — exclude tests whose name contains `PATTERN`; repeatable.
- `--include-ignored` — run all tests, including `@ignore`d.
- `--ignored` — run ONLY `@ignore`d tests.
- `--list` — print discovered tests and exit without running.

Tier:
- `--interp` — Tier 0 interpreter. When several test files are selected, Verum normally starts a separate process for each file.
- `--aot` — Tier 1 native binary per test (default).
- `--tier interpret|aot` — same, long form.

Runtime:
- `--release`.
- `--nocapture` — don't suppress stdout/stderr.
- `--test-threads <N>` — Runs using the same state directory share two worker slots across `--interp` and `--aot`. Use `--test-threads 1` to run a suite serially.
- `--coverage` — enable per-function entry-counter coverage instrumentation on AOT test binaries (without external profile export).

Output:
- `--format pretty|terse|json|junit|tap|sarif` (default `pretty`).
  `json` is NDJSON (one event per test plus a summary). `junit`, `tap`,
  and `sarif` suppress the preamble and emit a single parseable
  document for CI ingest.

### `verum bench`

Discovers `@bench` functions and measures per-function timing using
time-budget–driven sampling (Criterion convention).

Filtering:
- `--filter <STR>`.

Tier:
- `--interp` / `--aot` / `--tier interpret|aot` — default AOT.
  Interpreter is in-process (no `fn main()` needed); AOT synthesises
  one driver binary per `@bench` function.

Sampling:
- `--warm-up-time <SECS>` (default `3.0`).
- `--measurement-time <SECS>` (default `5.0`).
- `--min-samples <N>` (default `10`).
- `--max-samples <N>` (default `100`).
- `--sample-size <N>` — fixed iteration count (overrides time budget).

Output:
- `--format table|json|csv|markdown` (default `table`).
  Statistics reported: median, mean, stddev, MAD, bootstrap 95 % CI,
  Tukey 1.5×IQR outlier count.

Baselines:
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — diff current run against the saved baseline.
- `--noise-threshold <PCT>` (default `2.0`) — percentage below which
  a regression is classified as noise.

### `verum fmt`

Flags:
- `--check` — error if unformatted (CI mode).
- `--stdin` — read source from standard input and write formatted output to stdout.
- `--stdin-filename <PATH>` — filename used for diagnostics when reading from `--stdin`.
- `--threads <N>` — worker thread count for multi-file formatting.
- `--on-parse-error <MODE>` — behavior when a file fails to parse (`fallback`, `skip`, or `error`; default `fallback`).
- `--verbose`.

### `verum lint`

Verum's static-analysis suite. Configurable via the `[lint]` block
in `verum.toml`; see **[Reference → Lint configuration](/docs/reference/lint-configuration)**
for the full schema (severity per rule, profiles, per-file overrides,
architecture layering, naming conventions, plus refinement /
capability / context / CBGR-tier / verification policy blocks unique
to Verum).

Flags (extending the existing `--fix` / `--deny-warnings`):

- `--fix` — apply autofixes where available.
- `--deny-warnings` — every warning becomes an error (CI gate).
- `--profile <NAME>` — apply `[lint.profiles.<NAME>]`. Selectable
  also via `VERUM_LINT_PROFILE` env var.
- `--explain <RULE>` — print the rule's documentation, examples of
  violations, and the recommended fix.
- `--open` — open the rule's online documentation page in the system
  browser (requires `--explain <RULE>`).
- `--inspect` — inspect saved workspace sources and emit a revision-bound
  JSON report with reviewed edits (mutually exclusive with standard lint flags).
- `--list-rules` — every known rule + its category and default
  severity.
- `--validate-config` — run only the config-loader's validator;
  exits 0 / non-zero. Use in pre-commit hooks.
- `--since <GIT_REF>` — lint only files changed since the ref
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — report at this level or higher
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (default) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — re-lint on file changes. Initial scan runs, then
  the watcher debounces FS events (300 ms) and re-runs the
  pipeline. Banner lines (`Watching for changes`, `change detected`)
  go to stderr.
- `--watch-clear` — like `--watch` but clears the screen before
  each re-run (ANSI `2J` + cursor home).
- `--threads <N>` — rayon worker count for the per-file phase.
  `0` = sequential (debugging aid). Defaults to logical-CPU count.
- `--no-cache` — bypass the per-file digest cache for this run
  (also `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — wipe `target/lint-cache/` and exit. Idempotent.
- `--baseline <FILE>` — read a pre-recorded suppression set; live
  issues that match an entry are silenced (with a count line).
- `--write-baseline` — snapshot the current run's issue set to
  `.verum/lint-baseline.json` (or the path passed via `--baseline`)
  and exit 0 regardless of issue count.
- `--no-baseline` — disable the baseline-read path even when a
  default-path file exists.
- `--max-warnings <N>` — fail the run if warnings exceed `N`
  (supersedes `--deny-warnings` when both are set; `N=0` is
  identical to `--deny-warnings`).
- `--new-only-since <GIT_REF>` — like `--since`, but additionally
  filters out issues that were also present at `<GIT_REF>` —
  surfaces only issues introduced by the current branch (mutually
  exclusive with `--since`).
- `--list-groups` — list every lint group (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) and the rules each contains.

Per-rule severity overrides for `verum lint` are configured in
`[lint.severity]` in `verum.toml` or with in-source `@allow` / `@warn` /
`@deny` attributes; the `-D` / `-W` / `-A` / `-F` flags apply to
`verum build` compiler lints rather than `verum lint`.

#### Output ordering with `--format json`

When `--format json` is in effect AND none of `--baseline` /
`--write-baseline` / `--fix` are set, `verum lint` runs in
**streaming mode**: each file's diagnostics flush to stdout as
soon as that file's per-file phase completes. Order is
non-deterministic (worker-thread completion). Schema-stable
identity is `(rule, file, line, column)`; consumers that need a
sorted list sort post-hoc on those keys. Other formats (pretty /
human / sarif / tap / gha) and the baseline / fix paths buffer
to a single block in the existing sorted order.

### `verum doc`

Run from the project root. The generator reads `//!` module overviews and `///` or `@doc` descriptions in `src/**/*.vr`. Standalone `.md` files are outside its input.

- `--format <html|markdown|md|json>` — The public index and module pages go to `target/doc`. The index is `index.html` by default, `index.md` for either Markdown spelling, or `index.json`.
- `--document-private-items` — Include private declarations in a separate tree under `target/doc-private`. Publish only the public tree.
- `--open` — Open the index after success.
- `--no-deps` — Limit the export to the current project, which is already the default.

Documentation issues produce diagnostics. A source parse error leaves partial pages (`"partial": true` in JSON) and a nonzero exit code. Examples are never type-checked or run by the generator. Verification annotations describe the checks requested. Obtain proof results separately.

### `verum doc-render`

The auto-paper documentation generator — renders a corpus of
cross-referencing `.vr` documents (theorems, citations) into a single
publishable artefact. Subcommands:

- `render` — render the corpus as a single document.
- `graph` — export the citation graph (citing → cited).
- `check-refs` — audit broken cross-references and **exit non-zero** on
  any dangling citation (CI-friendly).

Common flags: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean`

Flags:
- `--all` — wipe caches too, not just `target/`.

### `verum watch [COMMAND]`

Watch for source changes and rebuild a project (`build`, `test`, `run`) or
re-run a standalone `.vr` script. `COMMAND` defaults to `build`. Arguments
after `--` are forwarded to a watched script.

Flags:
- `--clear` — clear the terminal before each run.
- `--aot` — compile and run a watched script with Tier 1 AOT instead of the interpreter.

## Verification

### `verum verify [FILE]`

Run the formal-verification pipeline on the given file (or the whole
project, when `FILE` is omitted). See also
**[Verification → CLI workflow](/docs/verification/cli-workflow)**.

**Strategy**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Default `proof`**.
  (`runtime` runs runtime checks only; `thorough` enforces loop invariants and
  termination measures; `certified` re-checks proof-kernel formation before SMT;
  `compare` contrasts runtime vs proof cost; `cubical` and `dependent` enable
  dedicated tactic pipelines.)
- `--solver <auto|portfolio|capability>` — default `auto`.
  Selects the verification dispatch mode (`auto`, parallel `portfolio`, or
  `capability` routing). Unknown values error with the accepted-values list.
- `--timeout <SECONDS>` — base solver timeout (default `120`).
  Strategy-specific multipliers apply: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — preferred proof-certificate format when
  the `Certified` strategy exports proof traces (`verum-native | canonical |
  alethe`). Default `verum-native`. Only affects certificate export; does not
  change which internal engine discharges an obligation.

**Scope**:
- `--function <NAME>` — verify a single function.
- `--diff <GIT_REF>` — verify only the functions whose source has changed
  since the given ref (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Ideal for CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — apply a named `[verify.profiles.<NAME>]`
  profile from `verum.toml`. CLI flags still win over the profile; the
  profile wins over the top-level `[verify]` block.

**Budget & cache**:
- `--budget <DURATION>` — sets the project time budget (`120s`, `2m`, `1h` or a number of seconds). With `FILE`, the CLI warns and ignores the budget.
- `--cache` — populate and read the on-disk proof cache (default at
  `.verum/verify-cache`).
- `--closure-cache` — enable the per-theorem closure-hash incremental
  verification cache (default root `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — override the closure-cache root directory
  (implies `--closure-cache`).
- `--distributed-cache <URL>` — advertise a shared cache, e.g.
  `s3://bucket/path` or `redis://host/`. Plumbed through for CI proof
  reuse across runs.
- `--ladder` — route `@verify(strategy)` obligations through the typed
  verification ladder dispatcher and emit per-theorem verdicts (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  A pending theorem counts once toward `pending_strict` if any declared strategy is `thorough` or `certified`. In `totals`, `dispatch_pending` includes `pending_strict`. A positive `hard_failures` count returns `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — output format for `--ladder` (default `plain`).

**Profiling**:
- `--profile` — shows how much time analysis, proof preparation and verification each take.
- `--profile-obligation` — enables `--profile` and lists up to ten of the slowest checks, including failed attempts.
- `--export <PATH>` — enables `--profile` and saves a JSON report. For a single file, use `verum verify src/main.vr --export report.json`.
  Project reports give each file’s result in `files[].status`. The proof strategy is in `mode` unless `mode` is `compare`, in which case it is in `comparison_strategy`. Project runs with `--mode runtime` alone produce plain text and ignore `--budget` and `--export`.
  For a theorem, read `status` before using `counterexample`. `timeout` means the time budget ran out, `interrupted` means the solver was stopped, and `inconclusive` means the check could not decide the goal. If `failed` has no counterexample, read `diagnostic` to see why the proof remains open. Only a reported model gives inputs to check.

**Debugging**:
- `--dump-smt <DIR>` — dump every generated SMT-LIB query, one file per
  obligation (`<function>-<idx>.smt2`). Verifier still runs; dumping is a
  side-effect. Replay a dumped query with `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — bypass the verifier, dispatch a
  raw SMT-LIB 2 file to the configured solver and print
  `sat | unsat | unknown`. Incompatible with the positional `FILE`.
- `--solver-protocol` — log every solver send/recv on stderr (prefixed
  `[→]` / `[←]`). Useful for diagnosing cross-solver quirks.
- `--show-cost` — print the SMT obligation cost model.
- For a project, `--compare-modes` compares proof verification with checking alone.

**Interactive / integration**:
- `--interactive` — step through obligations one at a time.
- `--interactive-tactic` — Ltac2-style tactic REPL, prints goal +
  accepts tactics one line at a time.
- `--lsp-mode` — emit diagnostics as newline-delimited JSON LSP
  `Diagnostic`s on stdout (suppresses the human report). For IDE
  integrations piping `verum verify` through JSON-RPC.

### `verum analyze`

Run a static analysis suite.

Flags:
- `--escape` — CBGR escape analysis.
- `--context` — capability context analysis.
- `--refinement` — refinement-type analysis.
- `--all` — run them all.

### `verum audit`

Multi-modal trust-boundary auditor — one command, many orthogonal
audits gated by explicit flags. Default mode (no flag) runs
**dependency advisories** + **per-theorem coord audit**.

Flags (specific audit modes; pick one):
- `--framework-axioms` — enumerate every `@framework(name, "citation")`
  marker grouped by framework. Non-zero on malformed markers.
- `--kernel-rules` — print the 38 kernel inference rules implemented
  by `verum_kernel` (auditor-facing TCB enumeration: 9 Structural,
  6 Cubical, 4 Refinement, 3 Quotient, 3 Inductive, 2 SMT/Axiom,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  re-check proof artifacts, inspect kernel soundness coverage, and report
  registered trust extensions.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — replay
  exported artifacts against configured external provers.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  compare certificate verdicts across independent checker implementations.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  inspect codegen-pass attestation, reflection-tower levels, ATS-V architectural
  discharges, cross-framework bridge discharges, or emit the combined audit bundle.
- `--dependent-theorems <AXIOM>` — list every theorem whose transitive proof
  depends on `<AXIOM>`.
- `--epsilon` — every `@enact(epsilon = …)` marker grouped by
  ε-primitive (dual to `--framework-axioms`).
- `--coord` — per-theorem `(Framework, ν, τ)` MSFS coordinate
  (default-on; `--no-coord` opts out of bare-`audit`'s default coord pass).
- `--accessibility` — `@enact` / `EpsilonOf` markers without
  `@accessibility(λ)` annotation (Diakrisis Axi-4 closure check).
- `--hygiene` — advisory check surfacing every recognised self-referential
  surface form.
- `--hygiene-strict` — strict enforcement walking every top-level free
  function body for raw `self`; non-method functions cannot legally
  bind `self`. Non-zero exit on `E_HYGIENE_UNFACTORED_SELF` violations.
- `--owl2-classify` — OWL 2 classification audit (subclass closure +
  cycle / disjointness violations).
- `--framework-conflicts` — known-incompatible framework pairs
  (uip ⊥ univalence etc.) — non-zero on any conflict.
- `--round-trip` — per-theorem 108.T round-trip status
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — per-theorem `@verify(coherent*)` α-cert ⟺ ε-cert
  correspondence status.
- `--proof-honesty` — [proof-body inventory](../verification/proof-honesty.md).
  Reports declaration shapes, single-application targets and file diagnostics.
  Use `--format json` for the machine-readable report. The command exits
  with an error if parsing or source checks reject a file.
- `--framework-soundness` — per-axiom K-FwAx classification
  (`sound` / `trivial-placeholder`). Mirrors the kernel-side
  `SubsingletonRegime.ClosedPropositionOnly` gate at audit time.
- `--coord-consistency` — per-theorem (Fw, ν, τ) supremum
  invariant (`consistent` / `verify-lift` / `missing-framework`).
  Mirrors the kernel-side `check_coord_cite` check at audit time and exits
  non-zero on any `missing-framework` violation.

Common flags:
- `--details` — per-advisory full details.
- `--direct-only` — skip transitive deps.
- `--no-coord` — opt out of default-on per-theorem coord audit.
- `--format <plain|json>` — default `plain`. `json` is stable-schema
  output for CI enforcement (e.g. fail the build if a PR adds a new
  framework-axiom dependency).

Each audit mode emits one of:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
when invoked with `--format json`.

For details on individual audits:
- [Proof-honesty audit](/docs/verification/proof-honesty)
- [Coord-consistency + framework-soundness](/docs/verification/coord-consistency-audit)
- [MSFS coordinate](/docs/verification/msfs-coord)

### `verum smt-info`

Diagnose the verification toolchain — linked backends, advanced
capability matrix (interpolation, synthesis, abduction), and suggested
feature activations. Does not touch user code.

Flags: `--json`.

### `verum smt-stats`

Read routing statistics from the most recent verification session.

Flags:
- `--json`.
- `--reset` — clear statistics after printing.

## Proof tooling

The proof-lane commands operate on kernel-checkable certificates
(`.vproof`), tactic scripts, and the verification cache. All of them
accept the global `--verbose` / `--quiet` / `--color <auto|always|never>`
flags, omitted from the per-command lists below.

### `verum elaborate-proof <FILE>`

Elaborate theorems from a `.vr` source file into kernel-checkable
`.vproof` certificates.

Flags:
- `--output-dir <DIR>` — output directory for emitted `.vproof` files
  (default: `<source-dir>/elaborated/`).
- `--allow-empty` — exit 0 even when zero certificates were produced
  (all theorems skipped). Without this flag an all-skip run is an
  error: an empty success is indistinguishable from an unwired gate,
  and reads as a pass in CI.

### `verum check-proof <FILE>`

Re-verify a `.vproof` proof certificate via the kernel.

Flags:
- `--meta-mode` — universe-lift re-check: re-runs the kernel with every
  `Universe(n)` interpreted as `Universe(n + 1)`, i.e. the proof is
  replayed at a strictly stronger universe. A closed certificate must
  accept at lift 0 iff it accepts at any higher lift
  (universe-cumulativity); a disagreement indicates either a
  shift-implementation bug or an unsound universe-identity dependence
  in the proof structure. Useful as a sanity check before publishing.
- `--meta-lift <LIFT>` — explicit lift level (`--meta-mode` is
  `--meta-lift 1`; `--meta-lift 0` is identical to the default run).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>`

Draft proof-obligation suggestions for a focused goal.

Flags:
- `--theorem <THEOREM>` — theorem name (used for diagnostic labelling
  and history attribution).
- `--goal <GOAL>` — the focused goal's proposition rendering; pipe via
  stdin with `--goal -` for multi-line goals.
- `--lemma <NAME:::SIGNATURE>` — a lemma in scope (repeatable).
- `--max <MAX>` — maximum number of suggestions (default 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>`

Suggest repairs for a failing proof, keyed by failure kind.

Flags:
- `--kind <KIND>` — failure-kind tag.
- `--field <KEY=VALUE>` — per-kind structured fields (repeatable);
  required keys differ per kind, and a missing required key surfaces
  as an `InvalidArgument` error naming the key.
- `--max <MAX>` (default 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>`

Live proof REPL with stepwise tactic feedback. Subcommands:

- `batch` — run REPL commands non-interactively, from a file
  (`--commands`) and/or repeated `--cmd` flags, concatenated in CLI
  order.
- `tree` — apply a sequence of tactics and emit the resulting proof
  tree as Graphviz DOT (suitable for `dot -Tsvg`); non-zero exit on
  any kernel rejection.

### `verum tactic <COMMAND>`

Tactic combinator catalogue surface. Subcommands:

- `list` — every combinator in the canonical catalogue with a one-line
  semantics summary.
- `explain` — the full structured doc for a single combinator.
- `laws` — the canonical algebraic-law inventory.

### `verum llm-tactic <COMMAND>`

LCF-style fail-closed LLM tactic proposer — proposals are only ever
admitted through kernel checking, never trusted directly. Subcommands:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>`

SMT certificate inspection and adapter reports. Structural inspection is not
logical proof replay; see [supported behavior](/docs/tooling/cert-replay).
Subcommands: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>`

Closure-hash incremental verification cache. Subcommands:

- `stat` — summary stats: entries, size, hit ratio.
- `list` — every cached theorem name.
- `get` — a single record (fingerprint + verdict).
- `clear` — remove every cache entry (idempotent).
- `decide` — probe the cache: report Skip / Recheck for the given
  fingerprint.

### `verum cubical <COMMAND>`

Cubical / HoTT primitive catalogue. Subcommands:

- `primitives` — every primitive with a one-line semantics summary;
  `--category` filters to one of `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — full structured doc for a single primitive.
- `rules` — every computation / reduction rule.
- `face` — parse + validate a face formula (e.g. `i = 0 ∧ j = 1`).

## Profiling

### `verum profile [FILE]`

Check a source file or the current cog and report the work performed by the compiler.
With no section flags, the command includes all available sections.

| Option | Evidence in the report |
| --- | --- |
| `--cpu`, `--compilation` | Elapsed wall-clock time for the check and individual compiler phases that recorded timings. |
| `--memory` | Reference tiers recorded by the compiler and per-function CBGR cost estimates from source. The JSON report includes the model assumptions. |
| `--cache` | Number of entries retained in the compiler's CBGR analysis cache. |
| `--all` | All three sections from one check. |
| `--functions a,b` | Filter function estimates by exact bare or qualified name. Compiler timings and tier counts cover the full check. |
| `--hot-threshold PCT`, `--suggest` | Flag functions whose modeled CBGR overhead reaches the threshold. The default is five percent. |
| `--precision us`, `--precision ns` | Display elapsed time in microseconds or nanoseconds. |
| `--json`, `-o PATH` | Emit one JSON document on stdout or write the report to the specified file. The options can be combined. |

Project mode checks imports and installed dependencies as part of the ordinary project check. A checking error exits unsuccessfully. Use a benchmark to measure execution of the program.

## Documentation & diagnostics

### `verum explain <code>`

Print the extended explanation for an error code (e.g. `E0312`, or
`0312` without the prefix).

Flags: `--no-color`.

### `verum info`

Compiler info.

Flags:
- `--features` — enabled build features.
- `--llvm` — LLVM version / features.
- `--all`.

### `verum diagnose`

Inspect and export the crash reports captured by the `verum` crash
reporter (panics + fatal signals, persisted under
`~/.verum/crashes/`). See
**[Tooling → Crash diagnostics](/docs/tooling/diagnostics)** for the
full format, redaction policy, and retention rules.

All subcommands read from `~/.verum/crashes/` unless
`VERUM_HOME` overrides it.

#### `verum diagnose list`

List recent reports, newest first.

Flags:
- `--limit <N>` (default 20) — cap the number of entries shown.

#### `verum diagnose show [REPORT]`

Print a single report to stdout. Defaults to the most recent.

Flags:
- `REPORT` — path to a `.log` or `.json` file.
- `--json` — print the structured form instead of the human log.
- `--scrub-paths` — replace `$HOME` with `~` and the current
  username with `<user>` in the printed output. The on-disk report
  is not modified.

#### `verum diagnose bundle`

Package recent reports (paired `.log` + `.json`) into a single
`.tar.gz` suitable for attaching to an issue.

Flags:
- `-o, --output <path>` (default `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (default 5).
- `--scrub-paths` — sanitise every file placed into the archive.
  Originals in `~/.verum/crashes/` are untouched.

#### `verum diagnose submit`

Open a new GitHub issue with the most recent reports via the `gh`
CLI. Paths are always scrubbed before upload; the bundle path is
printed so the user can attach it manually (the `gh` CLI does not
accept attachments at issue creation time).

Flags:
- `--repo <owner/name>` (default `verum-lang/verum`).
- `--recent <N>` (default 3).
- `--dry-run` — print the `gh` command without running it.

Requires `gh auth login`. Exits with a clear error if `gh` is not
installed.

#### `verum diagnose env`

Print the build/host environment snapshot the reporter captured at
install time — `verum` version, git SHA, build profile, target
triple, `rustc --version`, OS, arch, CPU-core count.

Flags: `--json`.

#### `verum diagnose clean`

Delete every report in the crash directory.

Flags:
- `--yes` — skip confirmation.

## Services

### `verum lsp`

Language server.

Flags:
- `--transport <stdio|socket>` (default `stdio`).
- `--port <N>` (required for `socket`).
- Language-feature overrides.

Clients can set `initializationOptions.verumStdlibSource` to `true`. When the SDK includes matching sources and the server advertises `capabilities.experimental.verumStdlibSource`, Go to Definition and Peek can open a read-only `verum-stdlib://<id>/core/…` document. Fetch its text with `verum/stdlibSource` using the exact URI returned by the server.

### `verum dap`

Debug adapter.

Flags: same shape as `lsp`.

## Interactive

### `verum repl`

Flags:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (alias `verum playground`)

Open the graphical workspace locally or on a remote development, build, or GPU
node. `WORKSPACE` defaults to the current directory (`.`).

Flags:
- `--host <IP_OR_HOST>` — interface IP or hostname to bind (default `127.0.0.1`;
  also `VERUM_STUDIO_HOST`). Use `0.0.0.0`, `::`, or a specific LAN / WireGuard
  / Tailscale IP for remote-node hosting.
- `--port <PORT>` — TCP listen port (`0` selects an available ephemeral port).
- `--public-origin <ORIGIN>` (repeatable) — explicit public origin(s) for
  reverse-proxy hosting (e.g. `https://studio.node1.example.com`; also
  comma-separated `VERUM_STUDIO_PUBLIC_ORIGIN`). Pins allowed `Host` and
  `Origin` headers.
- `--token <TOKEN>` — optional pre-shared Bearer session token (`>= 24`
  printable non-whitespace chars; also `VERUM_STUDIO_TOKEN`). When omitted,
  Studio generates a fresh 256-bit CSPRNG token on startup.
- `--codex <PATH>` / `--agy <PATH>` — select local Codex or Antigravity CLI executables.
- `--proof <PATH>` — select the `verum-source-replay` source proof worker.

When bound to a wildcard address (`0.0.0.0` or `::`) without `--public-origin`,
Studio requires the browser `Origin` host and port to match `Host`. Studio
serves plain HTTP on its bound listener; terminate TLS through an HTTPS reverse
proxy, WireGuard/Tailscale, or SSH port forwarding when exposing Studio beyond
loopback.

See **[Verum Studio](/studio)** and **[Studio Reference Manual](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>`

Inspect and manage the persistent VBC cache. Scripts and local projects use separate entries in the
same directory, `$HOME/.verum/script-cache` by default. Every subcommand accepts `--root <DIR>` to
select another directory.

The interpreter can reuse bytecode for a local project without external dependencies or environment
overrides if the previous check found no errors or warnings. Before reuse, Verum checks that the
manifest, the set of source files and their contents are unchanged.

Subcommands:
- `path` — print the resolved cache root directory.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — display cached entries (`--limit 0` for unbounded; `--json` emits NDJSON).
- `clear [-y|--yes]` — delete every entry in the cache (`--yes` skips confirmation).
- `gc [--max-size BYTES] [--dry-run]` — evict least-recently-accessed entries until total size is at most `--max-size` (supports `K`/`M`/`G` binary suffixes; default `256M`).
- `show <KEY>` — display metadata for one entry by 64-character BLAKE3 hex key or any unique prefix (at least 4 hex characters).

### `verum serve --agent`

Serve the machine-facing Agent Protocol over stdio using JSON-RPC with
`Content-Length` framing (`stdout` emits protocol frames only).

### `verum hooks <COMMAND>`

Manage Verum-owned git hooks for the current repository.

Subcommands:
- `install` — install `.git/hooks/pre-commit` running `verum lint --since HEAD --severity error` and `verum fmt --check`.
- `uninstall` — remove the Verum-managed pre-commit hook (refuses to delete unmanaged hooks).
- `status` — report whether a hook is installed and managed by Verum.

## Diagnostics, parity, and architecture

### `verum doctor`

Run a toolchain installation health check.

Flags:
- `--json` — emit one NDJSON object per check instead of human output.
- `--strict` — exit non-zero on warnings as well as failures.

### `verum diff-tiers <FILE>`

Run the `.vr` file twice, once with the VBC interpreter and once with LLVM AOT. Exit status `3` indicates a failed or unconfirmed run, or a byte difference in `stdout`.

Flags:
- `--json` — emit a machine-readable parity report.

### `verum inspect <BINARY>`

Read the ATS-V `Shape` manifest embedded in a compiled Verum AOT binary without
requiring source files.

Flags:
- `--json` — print the raw manifest JSON.

### `verum arch <COMMAND>`

ATS-V Architectural Type System operations.

Subcommands:
- `query` — inspect the inferred transitive capability surface, `@arch_module` pin, and two-direction judgment (`--json` emits the machine contract).
- `explain` — output structured `Shape` data, anti-pattern findings, and suggestions for a cog.
- `catalog` — list canonical anti-pattern codes (`ATS-V-AP-NNN`).
- `check` — parse a `.vr` file, extract `@arch_module(...)` attributes, run the anti-pattern catalog, and report violations.

### `verum benchmark <COMMAND>`

Run and compare formal-verification benchmark suites across proof systems.

Subcommands:
- `run` — execute the suite against a single system and emit raw results.
- `compare` — run across multiple systems (`--system` filters targets) and emit a comparison matrix.
- `metrics` — list supported metrics and their `higher_is_better` directions.

## Packaging

### `verum package publish`

Publish to the registry.

Flags:
- `--dry-run`.
- `--allow-dirty` — publish with uncommitted changes.

### `verum package search <query>`

Flags: `--limit <N>` (default 10).

### `verum package install <name>`

Flags: `--version <version>`.

### `verum cog precompile`

Precompile a local cog to a `.vbca` archive — the same
global-registration pipeline the stdlib itself is baked with, applied
to your cog. Reads `Verum.toml` for the cog name + version, walks the
source tree, and writes the archive to the canonical registry path
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Distributing a
precompiled cog lets consumers skip recompiling its source when its format
and declaration metadata are compatible with the consuming toolchain.

If the compiler reports unknown archived field visibility, ambiguous string
identity or missing callable declaration authority, rebuild the declaring cog
with `verum cog precompile --cog-dir <DIR>` using the current toolchain. The
source directory must contain `Verum.toml`. Rebuilding also regenerates
compiler metadata caches for the current schema. Editing version headers
cannot recover missing field policies, source type equations or capture
ownership. See [archive compatibility](/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Flags:
- `--cog-dir <DIR>` — cog directory containing `Verum.toml` (default:
  current directory).
- `--out <FILE>` — override the output `.vbca` path.
- `--target <TRIPLE>` — target triple to compile for (default: host).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]`

Verify a registry-distributed `.vbca` is **byte-identical** to a fresh
local precompile of its source — a reproducibility / tamper check. Three
modes:

- **Local:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Remote:** `<name>@<version> [--registry <URL>]` — fetch both the
  source tarball and the reference archive from the registry, precompile
  locally, and byte-compare.

### `verum cog-registry <COMMAND>`

Cog distribution registry operations.

Subcommands: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>`

Standard-library `.vbca` archive and local SDK source management. Ordinary
`verum build`, `verum run`, and `verum test` commands use the binary's embedded
precompiled archive directly without requiring an adjacent `core/` source tree;
the local SDK source tree is only needed by source-walking tools (`verum audit`,
LSP go-to-definition, debugger step-through).

Subcommands:
- `check` — type-check named standard-library modules against the selected target's declarations.
- `precompile` — precompile `core/` into a `.vbca` archive (default `target/precompiled-stdlib/runtime.vbca`; override source with `--stdlib-path`).
- `install` — install the matching stdlib SDK source tree to `~/.verum/sdk-<blake3-prefix>/core/` for source-walking tools (`verum audit`, LSP, debugger).
- `verify` — recompute the on-disk SDK blake3 digest against the running compiler's embedded archive prefix and exit non-zero on mismatch.
- `list` — list installed Verum SDK trees under `~/.verum/`, marking the one matching the running binary.

### `verum vbc-version <ARCHIVE>`

Inspect a `.vbc` / `.vbca` archive header or bytecode payload.

Flags:
- `--raw` — emit single-line `key=value` output for scripting.
- `--dump-fn <SUBSTRING>` — dump bytecode for every function whose name contains `<SUBSTRING>`.
- `--string <ID>` — resolve a string table identifier (such as a `CallM` method selector) to its name.

### `verum tree`

Dependency tree.

Flags:
- `--duplicates`.
- `--depth <N>`.

## Workspace

### `verum workspace list`

### `verum workspace add <path>`

### `verum workspace remove <name>`

### `verum workspace exec -- <command>`

Run a command in every workspace member.

## Configuration

### `verum config show`

`verum config show` validates `verum.toml` after applying CLI overrides. It displays the explicit `debug_info` value, including any `-Z codegen.debug_info=<MODE>` override. With no explicit setting, the command uses `[profile.dev].debug` to display `line` for `true` and `none` for `false`. The JSON field is `features.codegen.debug_info`.

Flags:
- `--json` — machine-readable output (stable schema across releases).
- `-Z key=val` — override a supported language feature setting.
- `--tier interpret|aot` — preview effect of overriding the tier.
- All other language-feature overrides (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) are honoured.

### `verum config validate`

Validate `verum.toml` without building. Exits 0 on success, non-zero
with diagnostics on invalid values (including "did you mean"
suggestions for enum typos).

Flags:
- `-Z key=val` and language-feature overrides — validation runs
  against the merged effective config, so unsupported combinations
  from CLI flags are caught too.

## Proof export

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>`

Export versioned typed IR (`typed-ir`) for a single source file or an OWL 2
functional-syntax ontology (`owl2-fs`) for a project. Foreign proof assistant
targets (`dedukti`, `coq`, `lean`, `agda`, `metamath`) are recognized and
rejected before creating or replacing output files, because exact
statement-preserving proof translation is unavailable.

`verum export-proofs` is an alias for `verum export` with the same format
restrictions and proof-target refusal — see
[Proof export](../verification/proof-export.md) and
[Verification CLI workflow](../verification/cli-workflow.md).

Flags:
- `--to <FORMAT>` — `typed-ir` (versioned typed AST) or `owl2-fs` (ontology).
- `[FILE]` — required source file for `typed-ir`; unused by `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — output file path (default: `<source>.vtir`
  for `typed-ir`, `certificates/owl2-fs/export.ofn` for `owl2-fs`).
- `--with-provenance` — emit an ontology provenance sidecar at
  `<output>.provenance.json` (records source attribution, not a checked
  theorem; unused by `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>`

The inbound counterpart to `verum export` — pull theorem statements
*from* another proof system into Verum. Parses a source file from
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle`, or
`hol`, and renders the declarations it finds.

Flags:
- `--from <SYSTEM>` — the source system (see the list above).
- `--out <PATH>` — write the rendered output to a file instead of stdout.
- `--format <FORMAT>` — `skeleton` (default — emit `.vr` source),
  `json` (structured payload for tooling), or `summary` (human-readable
  list).

### `verum import --from <FORMAT> <INPUT>`

Import a knowledge-base format into Verum types. The supported
source format is **OWL 2** functional syntax (`--from owl2-fs`, also spelled
`ofn`); the importer emits a `.vr` file (default `<input>.vr`, override
with `-o/--output`) modelling the ontology's classes and relations as
Verum declarations.

### `verum extract [FILE] [--output DIR]`

Walks `@extract` / `@extract_witness` / `@extract_contract` markers
across the project and emits per-target program files (Verum, OCaml,
Lean, or Coq) at `<DIR>/<decl>.<ext>` (default `extracted/`).

This is *program* extraction (the Curry-Howard computational
content), distinct from `verum export` which emits *proof
certificates* for external provers.

Flags:
- `[FILE]` — optional explicit `.vr` input. Without it, all `.vr`
  files under the manifest dir are scanned.
- `--output <DIR>` — output directory (default `extracted/`).

Behaviour:
- Each marker emits one file per target. A declaration carrying
  multiple `@extract(<target>)` attributes produces one file per
  target.
- The `realize="<fn_name>"` keyword on any `@extract*` attribute
  short-circuits body synthesis and emits a thin wrapper that
  delegates to the named native function — useful for binding a
  verified surface to a runtime intrinsic.

See **[Verification → Program extraction](/docs/verification/program-extraction)**
for the full guide.

### `verum completions <SHELL>`

Generate shell completion scripts.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Shells: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Version

### `verum version`

Flags: `--verbose`.

Verbose output includes the embedded Git revision and dirty state, build
timestamp in Unix seconds, actual Rust compiler version and target triple.
These are the same application-owned values used in crash reports. Git-free
source builds report `unknown` for revision and dirty state.

## Language-feature overrides

All commands that compile or check code (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) accept the same set of
language-feature overrides:

:::caution{title="verum verify is not one of them"}
`verum verify` does not accept the compilation feature-override flags —
`verum verify --tier interpret file.vr` exits with `error: unexpected
argument '--tier' found`. It carries its own verification axis instead (`--mode`,
`--solver`, `--timeout`, `--budget`); see
[Verification → CLI workflow](../verification/cli-workflow.md).
:::

**High-level flags:**

| Flag | verum.toml equivalent |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Generic escape hatch:**

```
-Z <section>.<field>=<value>
```

Any dotted path into the manifest (e.g., `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Precedence** (low → high): defaults < `verum.toml` < high-level
flags < `-Z` overrides.

Invalid `-Z` keys produce a descriptive error listing all valid
prefixes. Typos trigger "did you mean" suggestions.

## Environment variables

```
VERUM_HOME                  # toolchain root (default ~/.verum)
VERUM_LOG                   # log level (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # bearer token for package publish
VERUM_NO_CHECK_CACHE        # set to 1 to bypass verum check persistent CheckCache
VERUM_STUDIO_HOST           # default --host for verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # comma-separated --public-origin list for Studio reverse proxies
VERUM_STUDIO_TOKEN          # pre-shared Studio session token (>= 24 chars)
```

SMT routing telemetry is configured via `verum build --smt-stats` or
`[verify].enable_telemetry` / `[verify].persist_stats` in `verum.toml`
rather than an environment variable.

`verum package publish` reads `VERUM_REGISTRY_TOKEN` before its credentials
file. See [Cog packages](/docs/tooling/cog-packages#publishing) for authentication
and publication requirements.

## See also

- **[Tooling → CLI](/docs/tooling/cli)** — usage-oriented overview.
- **[Verification → gradual verification](/docs/verification/gradual-verification)** — verify `--mode` strategies.
- **[Architecture → SMT integration](/docs/architecture/smt-integration)** — `smt-info` / `smt-stats` internals.
