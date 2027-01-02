---
sidebar_position: 1
title: CLI
description: "Verum documentation: CLI."
---

# `verum` — Command-line interface

The `verum` binary is self-contained: compiler, interpreter, linker,
package manager, LSP server, and formatter in one executable. It
exposes the following subcommands.

## Quick start — task to command {#task-to-command}

| Goal | Command |
|---|---|
| Create a new project | `verum new my_app` (or `--template cli-app` / `web-api` / `library`) |
| Run a single `.vr` file fast (Tier 0 interpreter) | `verum run --interp src/main.vr` |
| Type-check without building a binary | `verum check` |
| Discharge refinements & contracts with SMT | `verum verify` (`--mode proof` by default) |
| Run unit & property tests under `tests/` | `verum test` (or `verum test --interp --filter <substr>`) |
| Build an optimised native AOT binary (Tier 1) | `verum build --release` |
| Format and lint code in CI | `verum fmt --check && verum lint --deny-warnings` |
| Launch the visual Studio IDE | `verum studio` |

### Runnable CLI target {#runnable-cli-target}

Save this file as `src/main.vr` (or pass it directly to `verum run --interp`) to smoke-test `verum check`, `verum run --interp`, `verum build`, and `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Project lifecycle

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Build, run, test

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` defaults to the interpreter. Running a project with
`verum run` or `verum run ./my-project` uses `[codegen].tier` from its
manifest, whose default is `"aot"`. Pass `--interp` or `--aot` to select
the backend explicitly; `--tier interpret` and `--tier aot` are equivalent
named selectors. `--release` changes build settings without overriding
the selected backend. See [execution modes](/docs/architecture/runtime-tiers#selecting-the-execution-mode)
for precedence and configuration.

An explicit interpreted file selects its own entry point, including
when the compiler reuses cached bytecode. If several modules in a
project declare `main`, specify the file containing the one to run.
See [entry points](/docs/getting-started/project-structure#entry-points).

### Script invocation

**Single-file scripts** use a `#!` shebang line or an inline `// /// script`
metadata block to enable top-level statements without an enclosing `fn main()`.
Bare `verum file.vr` (no `run` subcommand) and `./file.vr` direct exec require
a `#!` shebang at byte 0 and default to the interpreter. To compile a script
to native code, use `verum run --aot file.vr` (or set `[profile] tier = 1` in
`// /// script` frontmatter); the script header still enables script parsing.
For quick one-liners and shell pipelines, use `verum -e '<code_or_expr>'` or
pipe source to `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # OS-level shebang exec (chmod +x first)
$ verum hello.vr                # bare invocation, no `run` (requires #!)
$ verum -e '21 * 2'             # inline expression (auto-prints 42)
$ echo 'print(42);' | verum -   # script from standard input
```

A `.vr` file lacking the shebang must use the explicit `verum
run` form — the bare shorthand surfaces an actionable advisory
that points back at `verum run`. Full contract, frontmatter schema, and exit-code
propagation live in **[Getting Started → Script
mode](/docs/getting-started/script-mode)**.

#### Permission flags

Use the explicit `verum run` form to set permission flags for a
script. These flags augment frontmatter declarations:

```bash
verum run --allow=<scope>[=<target>] script.vr  # add a single grant
verum run --allow-all script.vr               # universal grant set
verum run --deny-all script.vr                # empty grant set
```

`--allow` is repeatable: `--allow=net=api.example.com:443
--allow=fs:read=./data` installs both. `--allow-all` and
`--deny-all` are mutually exclusive and override repeated
`--allow` flags.

Arguments after the file in bare `verum script.vr ...` invocations
are passed to the script. Use `verum run` when setting runner flags.

Explicit permission flags install a policy even without frontmatter. Explicit
empty permission arrays and `--deny-all` select enforced empty grants; omission
of both declarations and flags retains legacy unrestricted execution. Permission
mode and grants contribute to VBC and AOT cache identities.

Filesystem `fs:read` and `fs:write` grants are enforced separately with lexical
path normalization, `env` grants gate reads, writes, and `env.vars()`
enumeration, and `net` grants support `*.domain` wildcard subdomains.
Unclassified raw FFI symbols outside the runtime boundary table still bypass the
FFI gate, and these runtime controls do not replace OS-level isolation for
untrusted code. See
[Script permissions and enforcement limits](/docs/getting-started/script-mode#enforcement-limits).

`verum test` and `verum bench` form the developer-facing testing
surface — property-based testing with integrated shrinking,
parametrised tests, deterministic seed replay, CI output formats
(JUnit / TAP / SARIF), and Criterion-style time-budget benchmarks.
Full guide in **[Tooling → Testing](/docs/tooling/testing)**;
PBT deep dive in **[Tooling → Property testing](/docs/tooling/property-testing)**.

## Standard-library compilation

To check individual modules during development, pass their qualified file-module names. The compiler resolves imports against the full target-selected source tree and type-checks the bodies of the named modules.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

By default, the check uses the host platform. Use `--target` to select the declarations and function bodies enabled by `@cfg` for a different platform. For example, you can check Linux sources on macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

A module excluded by the target fails the check. Source checks do not publish an archive or run target code.

To check every module and produce the archive and its metadata, run the full build.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` bounds the number of independent source-admission workers.
Use `1` for sequential admission; omit the option to use the compiler's
available-parallelism default. Zero and non-integer counts are rejected.
The worker budget does not parallelize every compilation phase. Each worker
owns its inference state, while declarations are shared through an immutable
project snapshot. Source diagnostics retain their original order and point
to files in the selected source tree. When one method fails, the compiler
continues checking the other active methods in the same implementation.
Each diagnostic points to the method that caused it.

When several modules report the same related source range, the failure
summary lists its file, line, diagnostic code when available, and the
number of affected modules. For example, several field-access errors can
lead to the same visibility declaration. Each individual error still
identifies the use that the compiler rejected.

Any source-admission failure prevents archive publication. A successful
production call writes the archive, type metadata, symbol graph and their
validation receipt. `--target`, when supplied, must match the archive
producer's build target.

`Modules with unavailable operations` counts distinct source modules where
the compiler found an unavailable intrinsic or meta-function. One archive
member can contain several source modules. The build can publish the archive
with a nonzero count. Reaching a reported operation triggers a panic.

With `--verbose`, `verum stdlib precompile` writes a report line to standard
error after publication. Strip the prefix `[stdlib-unavailable] `, including
the trailing space, and parse the rest of the line as JSON. The
`affected_modules` field gives the count above. Each entry in `operations`
identifies the source `module`, the zero-based byte `offset` in its source
file, the enclosing `function` (or `<top-level>`) and the `operation`.
An empty array means the compiler found no such sites in this build.
Run the project to check the code paths it uses.

When building the Rust toolchain, set `VERUM_PRECOMPILE_THREADS` to the same
positive worker count to control automatic stdlib compilation. This scheduling
setting does not make a stale archive valid or disable any semantic checks.

## Architecture queries & tier identity

```bash
verum arch query --at FILE [--json]   # what may this code do?
verum diff-tiers FILE [--json]        # do both tiers agree about it?
```

**`verum arch query`** answers the machine-facing question of
ATS-V-2's inference-first discipline: the module's *inferred*
capability surface (row-solved and transitive — a helper's `Network`
reaches the module surface through the call graph, and mounted
callees resolve across module boundaries), the `@arch_module` *pin*
if one is declared, and the two-direction judgment between them —
**escalations** (code exceeds the pin) and **dead rights** (pinned,
never exercised). Per-function summaries carry their open row
variables (named capability-bearing parameters), and unresolved local
calls are *surfaced, never guessed*. `--json` emits the append-only
machine schema that coding agents consume in the ask → patch → diff
cycle; every atom carries its provenance (`computed`, or the citation
source for extern pins and protocol `@max_shape` declarations).

**`verum diff-tiers`** runs the program twice, so use a repeatable input and isolate any writes. The verdict is `identical` only when both execution routes are confirmed, both processes exit with `0` and `stdout` matches byte for byte. Otherwise the verdict is `DIVERGENT` and the command exits with `3`. Check `reason` and each tier’s `route` in `--json`. A mismatch includes the first differing line and byte offset.

## Binary shape manifests

```bash
verum inspect BINARY [--json]         # what does this binary claim to do?
```

Every AOT binary embeds a **shape manifest**: a magic-tagged JSON
block carrying the schema version, the building toolchain, and the
program's capability surface (pinned and inferred) as the compiler
judged it. `verum inspect` reads it back **without the compiler** —
from any Verum binary, anywhere — so a deployed artifact can answer
"what may you do?" years after its build. A non-Verum binary is
refused with a diagnosis (exit 1), never guessed at.

## Verification & analysis

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` runs two cooperating engines: a fast text-scan path
(20 rules — Rust-isms, missing context decls, CBGR hot paths, …)
and an AST-driven path (refinement-type and other Verum-unique
rules whose evidence is structural). See **[Reference →
Lint rules](/docs/reference/lint-rules)** for the built-in rule set,
**[Architecture → Lint engine](/docs/architecture/lint-engine)**
for the design, and **[Cookbook → Linter recipes](/docs/cookbook/linter-recipes)**
for pre-commit / CI / migration recipes.

Verification modes map to strategies documented in **[Verification →
gradual verification](/docs/verification/gradual-verification)**.

### Audit subcommands — `verum audit` {#audit-subcommands}

`verum audit` is the project-wide trust-boundary tool. It exposes
**52 gates** (51 individual gates organised in nine bands plus the `--bundle`
aggregator), along with gate modifiers (`--no-coord`, `--docker`, `--backend`,
and `--strict`).
Each gate emits both human-readable and structured JSON output
(under `target/audit-reports/*.json`); the JSON is `schema_version`-pinned
for archival use. For the predicate-level formalisation see
[Verification → soundness gates](../verification/soundness-gates.md);
for the workflow see
[ATS-V → audit protocol](../architecture-types/audit-protocol.md).

#### Kernel-soundness band (13 gates)

| Flag | Verifies |
|------|----------|
| `--kernel-rules` | The trusted-base inference rule list (one row per rule with citation) |
| `--kernel-recheck` | Re-checks every theorem in the project against the trusted base |
| `--kernel-soundness` | Checks the abstract rule inventory and emits Lean and Coq schema files. The report lists unsupported operations and missing model judgments. External tool execution and Rust correspondence have separate evidence. |
| `--trust-extension-report` | Lists each rule's schema status, unverified framework reference, explicit admission, executable refusal or missing model judgment. [Framework axioms](/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Runs Lean, Coq and Isabelle on their respective exports. Lean and Coq check the supported rule schemas. Isabelle covers the structural fragment. A `SchemaElaborated` result means the tool accepted its generated schema. `--backend` selects the prover and `--strict` requires each selected prover to be available. [External-prover verification](/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Runs the canonical certificate battery through Rust and the Lean executable and compares accept/reject decisions for each input. [Differential Lean checker](/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | The kernel_v0 Verum-self-hosted manifest vs filesystem |
| `--kernel-intrinsics` | Kernel intrinsic registry — every `kernel_*` dispatch entry |
| `--kernel-discharged-axioms` | Intrinsic evidence inventory; `structural_only`, zero proof discharges, nonzero for unverified obligations |
| `--differential-kernel` | N-way agreement gate over the canonical 24-cert battery.  Runs every cert through the default kernel registry — Slot A (bidirectional + WHNF), Slot B (Normalisation by Evaluation with closures + level-indexed quote), Slot C (manifest-driven meta-soundness verifier) — and asserts unanimous accept/reject.  Complementary to `--differential-lean-checker`: that gate compares the trusted-base kernel against an independent Lean re-implementation cross-language; this gate compares three structurally-distinct algorithms within the same process on the same battery. See [three-kernel-differential](/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Property-based mutation fuzz over the canonical-battery seed roster.  Each iteration picks a seed, samples a mutation chain (length 1–3 from an 11-variant grammar — universe lifts, subterm swaps, binder-domain rewrites, app-injections, free-variable substitutions), applies it, and runs the mutant through the default kernel registry (Slot A / B / C).  Disagreements are auto-shrunk to a minimal failing case via greedy 1-element-removal.  The audit report carries per-mutation hit counts + per-seed hit counts + chain-length distribution so sampling bias is observable when the gate passes.  See [property-fuzz](/docs/architecture/property-fuzz). |
| `--reflection-tower` | Declared footprints and finite reflection samples; structural diagnostics, not theorem proofs |
| `--codegen-attestation` | Per-pass codegen kernel-discharge status |

#### ATS-V (architectural-types) band (6 gates)

| Flag | Verifies |
|------|----------|
| `--arch-discharges` | The 46-pattern anti-pattern catalog (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Annotation density + missing-Shape report |
| `--arch-corpus` | Per-Lifecycle inventory of annotated cogs |
| `--counterfactual` | Non-destructive scenario battery over Shapes |
| `--adjunctions` | Architectural adjunction detection (4 canonical pairs) |
| `--yoneda` | Yoneda-equivalence checker per ATS-V spec §20.7 |

#### Framework + citation band (10 gates)

| Flag | Verifies |
|------|----------|
| `--framework-axioms` | every `@framework(name, "citation")` marker, grouped |
| `--framework-conflicts` | known-incompatible framework pairs |
| `--framework-soundness` | per-axiom K-FwAx classification (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Foundation-by-cog inventory |
| `--accessibility` | enact / EpsilonOf without `@accessibility(λ)` |
| `--soundness-iou` | Lists unresolved rules by category, distinguishing explicit admissions, unverified references, unsupported operations and native checks outside the model. |
| `--dependent-theorems <axiom>` | apply-graph walker for downstream impact |
| `--apply-graph` | Dependency resolution and unverified theorem inventory; resolution does not prove applications |
| `--bridge-discharge` | Walks `apply kernel_*_strict(args)` calls in proof bodies and replays literal-argument calls via `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | bridge-marker admits + their citation IOUs |

#### Hygiene + coherence band (7 gates)

| Flag | Verifies |
|------|----------|
| `--hygiene` | self-referential surface-form classification (factorisation report) |
| `--hygiene-strict` | reject raw `self` in free functions (CI gate) |
| `--coord` | per-theorem `(Framework, ν, τ)` MSFS coordinate (coord-only mode, skipping dependency audit) |
| `--coord-consistency` | per-theorem supremum-of-cited-coords gate |
| `--coherent` | per-theorem `@verify(coherent*)` α-cert ⟺ ε-cert status |
| `--epsilon` | every `@enact(epsilon = …)` marker grouped by ε-primitive |
| `--proof-honesty` | per-theorem proof-body shape classification |

#### Cross-format + export band (3 gates)

| Flag | Verifies |
|------|----------|
| `--round-trip` | per-theorem 108.T round-trip status (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | cross-format coverage matrix (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | OWL 2 subclass closure + cycle / disjointness violations |

#### Mechanisation + coverage band (6 gates)

| Flag | Verifies |
|------|----------|
| `--htt-roadmap` | Lurie HTT mechanisation coverage status |
| `--ar-roadmap` | Adámek-Rosický mechanisation coverage status |
| `--manifest-coverage` | Audits every `verum.toml` manifest field and reports its compiler wiring status (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Audits Multi-Level Security coverage across `.vr` sources (`@declassify` boundaries, classified functions and parameters, and sink-context consumers) |
| `--verify-ladder` | per-cog verification-strategy ladder enumeration |
| `--ladder-monotonicity` | the ν-ordinal monotonicity check on the verify ladder |

#### Tooling band (2 gates)

| Flag | Verifies |
|------|----------|
| `--proof-term-library` | inventory of canonical proof-term examples |
| `--signatures` | cross-format-roundtrip signatures audit |

#### Gate modifier flags

These flags modify a specific audit mode rather than acting as standalone audit gates:

| Flag | Modifies | Effect |
|------|----------|--------|
| `--no-coord` | Bare `verum audit` | Skips the default-on per-theorem coord pass that bare `verum audit` runs alongside dependency auditing; ignored when any specific audit gate flag is set. |
| `--docker` | `--cross-format-roundtrip` | Runs foreign proof tools inside container images rather than host `PATH` binaries (equivalent to `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Selects which prover backends to invoke (repeatable; default `all`). |
| `--strict` | `--external-prover-replay` | Fails the gate on unavailable provers as well as hard errors. |

#### Precompiled-stdlib + registry band (4 gates)

| Flag | Verifies |
|------|----------|
| `--stdlib-layers` | runtime / proof / meta layer classification over the embedded stdlib archive |
| `--proof-archive` | decodes the embedded archive's `theorems` table and re-checks each discharge receipt |
| `--cross-format-roundtrip` | per-theorem Coq / Lean 4 export and external-tool round-trip check |
| `--attribute-registry` | exports every attribute recognised by the compiler with its targets and arity |

#### Domain-specific dispatcher band

Focused dispatchers route specific predicate shapes through the existing
capability-router infrastructure (no new FFI surface) and produce structured
outcomes mapped onto verification verdicts. These dispatchers run
automatically rather than behind a separate `verum audit` CLI flag (there is
no `--count-o-dispatch` option on `verum audit`):

| Dispatcher | Routes |
|------------|--------|
| `verum_smt::count_o_dispatch` | OWL 2 `count_o_unbounded` predicates inside refinement-bounded contexts → SMT Finite Model Finding (see [Verification → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Aggregator (1 gate)

| Flag | Verifies |
|------|----------|
| `--bundle` | Aggregates the configured audits; a summary is not a certificate of every corpus theorem |

`--format plain` (default) emits human-readable output. `--format json`
emits a stable machine-parseable schema suitable for CI dashboards
and `audit-reports/*.json` archival. Each subcommand may be passed
individually (e.g. `verum audit --framework-axioms`); inspect the bundle
report for the gates actually included.

The intrinsic, reflection and apply-graph proof gates report structural
evidence separately from proof status. They return nonzero when unverified
obligations remain. Neither a positive diagnostic nor a bibliography entry
provides a native proof term. See [Proof-honesty audit](../verification/proof-honesty.md).

### Verification profiling & budgets — `verum verify` {#verification-profiling--budgets}

The default is `--mode proof`. Use `thorough` or `certified` to select the corresponding strategy. For a file, `compare`, `cubical` and `dependent` also select the proof path. The project’s `runtime` mode runs a check without proving the contracts. See the [verification workflow](../verification/cli-workflow.md) for file reports and exit codes.

| Flag | Purpose |
|------|---------|
| `--profile` | Shows how much time analysis, proof preparation and verification each take. |
| `--profile-obligation` | Enables `--profile` and lists up to ten of the slowest checks, including failed attempts. |
| `--budget DURATION` | Sets the project time budget (`120s`, `2m`, `1h` or a number of seconds). With `FILE`, the CLI warns and ignores the budget. Project runs with `--mode runtime` alone produce plain text and ignore `--budget` and `--export`. |
| `--export PATH` | Enables `--profile` and saves a JSON report. For a single file, use `verum verify src/main.vr --export report.json`. Project reports give each file’s result in `files[].status`. The proof strategy is in `mode` unless `mode` is `compare`, in which case it is in `comparison_strategy`. |
| `--distributed-cache URL` | S3 / Redis shared proof cache (e.g. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | For the project, select a profile from `[verify.profiles]` in `verum.toml`. |
| `--diff GIT_REF` | A changed-file list from `--diff` does not guarantee that only those files will be verified. Give the command a specific path when isolation matters. |
| `--dump-smt DIR` | Dump every SMT-LIB query to `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Dispatch a raw `.smt2` file to the configured solver; prints `sat/unsat/unknown`. Ignores `FILE` argument. |
| `--solver-protocol` | Log every solver send/recv on stderr, prefixed `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` or `VERUM_LSP_MODE` selects line-delimited JSON diagnostics. `--export` and the usual exit codes still apply. |
| `--interactive-tactic` | Opens the same project session as `--interactive`. Omit `FILE`. |
| `--smt-proof-preference FORMAT` | Validates the selected format (`verum-native` by default, `canonical` or `alethe`). It does not write a certificate. |
| `--closure-cache` | In project mode, `--closure-cache` requests theorem caching. `--closure-cache-root PATH` selects the directory and requests caching too. Compare runs with the same [inputs](../tooling/incremental-cache.md) and check actual cache hits before attributing a speedup to reuse. |
| `--closure-cache-root PATH` | Requests a directory for the project’s theorem cache and implies `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) runs the project dispatcher separately. Read `theorems[].verdict`. `open` and `timeout` fail the run. `dispatch_pending` is a failure for `thorough` and `certified` and advisory otherwise. Only `closed` means the dispatcher closed the obligation. A pending theorem counts once toward `pending_strict` if any declared strategy is `thorough` or `certified`. In `totals`, `dispatch_pending` includes `pending_strict`. A positive `hard_failures` count returns `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Output format for `--ladder`. JSON suitable for CI / IDE consumption. |

Manifest equivalents in `[verify]`: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
CLI flags always override the manifest.

## Tactic catalogue

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Surfaces the canonical 15-combinator catalogue + 12 algebraic laws.
Used by IDE completion, the docs generator, and CI shape-pinning.
Full guide in **[Tooling → Tactic catalogue](/docs/tooling/tactic-catalogue)**.

## Proof drafting

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Ranked next-step tactic suggestions for a focused proof state.
Drives LSP / REPL hover panels.
Full guide in **[Tooling → Proof drafting](/docs/tooling/proof-drafting)**.

## Proof repair

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Where `<K>` is one of: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Structured repair-suggestion engine for typed proof / kernel
failures.  Full guide in **[Tooling → Proof repair](/docs/tooling/proof-repair)**.

## Closure-hash incremental cache

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Inspector / control surface for the per-theorem closure-hash cache
(`target/.verum_cache/closure-hashes/`).  The `verum verify
--closure-cache` flag is the production reader/writer; this
subcommand is for ad-hoc inspection + CI scripts.  Full guide in
**[Tooling → Incremental cache](/docs/tooling/incremental-cache)**.

## Foreign-system theorem import

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Reads a Coq / Lean 4 / Mizar / Isabelle source file and emits a
Verum `.vr` skeleton with one `proof by axiom;`-admitted declaration
per imported theorem, attributed back to the source via
`@framework(<system>, "<source>:<line>")`. Note that `verum export`
currently refuses foreign proof targets (`coq`, `lean`, `dedukti`,
`agda`, `metamath`); see **[Tooling → Foreign-system
import](/docs/tooling/foreign-import)** for the full workflow and
`axiom`-skeleton caveat.

## LLM tactic protocol

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

LCF-style fail-closed LLM proof proposer.  An LLM may propose
tactic sequences for a focused goal but the kernel re-checks every
step before committing — any rejection discards the proposal.
Every invocation is captured in an append-only audit trail keyed
by model id + prompt hash + completion hash so the proof is
reproducible from the log.  Full guide in **[Tooling → LLM tactic
protocol](/docs/tooling/llm-tactic)**.

## Proof REPL

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Non-interactive batch driver for the proof REPL state machine.
Apply tactics, navigate with `undo` / `redo`, request hints, and
emit the proof tree as Graphviz DOT — all from the shell, with
full kernel-grade feedback on every step.  Non-zero exit on any
kernel rejection (CI-friendly).  Full guide in **[Tooling →
Proof REPL](/docs/tooling/proof-repl)**.

## Cog distribution registry

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

These commands maintain a local catalogue of JSON verification manifests.
`publish` and `verify` recompute the chain hash from the envelope's stored
hash strings. They do not hash source files or build outputs, authenticate
attestations, or establish reproducibility.

At an existing name and version, a different recorded chain hash is refused.
The same chain hash is accepted as a no-op, leaving the stored manifest
unchanged even if the submitted description, tags or attestations differ.
`consensus` compares recorded chain hashes across filesystem roots.

See the [local cog manifest registry](/docs/tooling/cog-registry) for these
commands and their limits. Source archive publication uses the separate
[cog package workflow](/docs/tooling/cog-packages).

## SMT certificate replay

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

SMT certificate inspection and adapter reports. The kernel-only adapter checks
integrity and structure; it does not establish logical validity or remove solvers
from the trusted computing base. External inference replay adapters are not
supported. Both replay commands emit their reports and fail when proof authority
is absent, including cross-checks without `--require-consensus`. See
[SMT certificate inspection](/docs/tooling/cert-replay) for result meanings and limits.

## Continuous benchmarking

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Head-to-head comparison surface vs Coq / Lean4 / Isabelle / Agda
across nine canonical metrics (kernel LOC, compilation speed,
memory peak, cross-format export coverage, tactic-library
coverage, trust diversification, LLM-tactic acceptance, etc.).
Markdown output highlights the leading cell for each metric.
Full guide in **[Tooling → Continuous benchmarking](/docs/tooling/benchmarking)**.

## Auto-paper documentation

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Walks every `theorem`, `lemma`, `corollary`, and `axiom`
declaration in the project (or only `public` declarations when
`--public` is passed) and renders Markdown / LaTeX / HTML directly
from the corpus. Eliminates the duplicate-source problem
(`paper.tex` + Verum corpus): the corpus IS the paper draft.
Full guide in **[Tooling → Auto-paper generator](/docs/tooling/auto-paper)**.

## Profiling — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

The first command times a check of the current cog. The second checks one
file and saves the same report it prints. The last restricts the static
cost model to the named function. A project report qualifies function
names with their modules so that two functions with the same name remain
distinguishable.

Use compiler timings to investigate slow checks. Use the CBGR model to
inspect references and choose what to benchmark. Runtime execution and
proof verification have their own measurements.

## Docs & diagnostics

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # e.g. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # verification backends
verum smt-stats [--json] [--reset]     # last-session routing telemetry
```

`verum explain` takes the code exactly as the diagnostic prints it — the
`E400` in `error<E400>: type mismatch`. The leading `E` is optional, so
`verum explain 400` works too. Codes fall into bands by what went wrong:

| Band | Meaning | Example |
|------|---------|---------|
| `E0xx` | parse | `E001` unexpected token |
| `E1xx` | name resolution | `E100` undefined variable, `E102` wrong arity |
| `E2xx` | modules | `E201` circular import |
| `E3xx` | memory and lifetimes | `E305` uninitialized value, `E310` use after move |
| `E4xx` | types | `E400` type mismatch, `E404` unknown member, unresolved type or missing protocol implementation |
| `E5xx` | verification | `E502` refinement predicate false |
| `E6xx` | contexts | `E600` context not provided |
| `E8xx` | FFI | `E800` foreign call convention |
| `E9xx` | internal | `E900` internal compiler error |

Run `verum explain E404` to see how to correct a record field and how to
give an empty list an element type. For a misspelled record field, the
diagnostic points to the label. The compiler considers visible fields on the
selected type and omits the suggested edit when several names are equally close.

When you run a draft from standard input with `--stdin-filepath`, the
diagnostic shows the text the compiler checked. The file on disk stays
unchanged. If a location could refer to several different revisions in
the same session, the compiler prints the location without a source excerpt.

A failed project check prints one summary. Two errors on different lines
still have separate locations, even when their messages match.

A message such as `source dependencies changed while loading` names a
declaration whose earlier type check depended on a different module
registry. Look for the changed lookup, module alias or catalog in the
message. A conflicting declaration means two definitions were presented
under one qualified name. Conflicting callable declarations report both
physical `file:line:column` source locations in both `--interp` (Tier 0) and
`--aot` (Tier 1) across human-readable (`pretty`) and structured
(`--format json`) diagnostic output, quoting the conflicting callable name once
without exposing internal function identifiers. The compiler refuses to reuse
either inconsistent result. If this happens in a clean project, include the
imports, target, CLI version and exact diagnostic in the bug report.

Keep any leading zeros. `verum explain E0801` explains a failure while
specializing generic code for a native build. Check the first message for the
concrete type and any required protocol. If it reports an invalid bytecode
range, rebuild the affected library with the current compiler. `E801` refers
to an ABI mismatch, and `E613` identifies an undeclared context requirement.

If native compilation fails while checking a runtime type or dropping a
value, the message can identify a function, a VBC instruction and a
register. The instruction index starts at zero within that function. For
example, `IsType` tests the identity of a value at runtime. A missing
identity means the compiler could not determine how to perform that
test on the target. Include the whole message and the target in your
report. Use the source location for navigation when one is available.

For a typed callback, `CallClosureTyped` identifies the call site and the
register holding the callback. If the compiler selected a specific function
for that call, the message can also name it as the producer. An unresolved
signature means that the compiler could not establish the callback's full
type for native code. Include the callback declaration and the types used
at the call site when reporting this error.

## Crash reports

The toolchain captures panics and fatal signals to structured reports
under `~/.verum/crashes/`. See
**[Tooling → Crash diagnostics](/docs/tooling/diagnostics)** for the
full workflow; the commands themselves are:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Interactive

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (alias `verum playground`) defaults to `--host 127.0.0.1` and
`--port 0` (ephemeral port). For remote-node, LAN/VPN, or HTTPS reverse-proxy
hosting, configure `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin`
(`VERUM_STUDIO_PUBLIC_ORIGIN`), and an optional pre-shared `--token`
(`VERUM_STUDIO_TOKEN`, at least 24 printable non-whitespace characters). Bearer
token authentication is always required; terminate TLS via an HTTPS reverse
proxy, WireGuard/Tailscale, or SSH port forwarding when binding beyond loopback.
See **[Verum Studio — Local and remote-node hosting](./studio.md#local-and-remote-node-hosting)**.

## Packaging

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Cog precompilation & reproducibility (`verum cog`)

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` compiles a local cog's source tree (from
`--cog-dir` or the current directory's `Verum.toml`) into a `.vbca`
archive at `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`
unless overridden with `--out`.

`verum cog reproduce` verifies that a reference `.vbca` archive is
byte-identical to locally precompiling its source. It operates in
three modes: a local source tree (`--source-dir` + `--reference-vbca`),
a local source tarball (`--source-tar` + `--reference-vbca`), or a
remote registry spec (`<name>@<version> [--registry URL]`). Pass
`--keep-workdir` to retain the temporary build directory after the
comparison finishes.

## Workspace

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Architectural type system (`verum arch`)

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

These commands provide structured machine-readable surfaces for
coding-agents alongside human-friendly CLI output (dual-audience
design):

| Subcommand | What it surfaces |
|---|---|
| `query`   | "What may the code at this path do?" — the inferred capability surface (row-solved, transitive), the `@arch_module` pin, and the judgment between them. `--json` is the append-only machine contract. |
| `explain` | Structured architectural type information for a cog: `Shape` + anti-pattern violations + suggestions. |
| `catalog` | The anti-pattern catalog with stable codes `ATS-V-AP-NNN`. 46 entries (`ATS-V-AP-001`..`ATS-V-AP-046`). Equivalent to `verum audit --arch-discharges` filtered to the catalog table. |
| `check`   | ATS-V invariants on one `.vr` file: parses it, walks every module declaration, reads `@arch_module(...)`, runs the catalog and reports violations. A module without the annotation passes vacuously. |

For the kernel inference-rule inventory, use `verum audit --kernel-rules`.
For the catalog itself see
**[Architecture-as-Types → anti-pattern overview](/docs/architecture-types/anti-patterns)**.

## Cubical / HoTT primitives (`verum cubical`)

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Inventory of the typed cubical / HoTT primitives (Path / Refl /
J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + 7
more), the computation-rule registry, and the face-formula
validator. Architectural foundation for foundation-neutral
cubical type theory in Verum. See
**[Tooling → Cubical](/docs/tooling/cubical)**.

## Knowledge-base import (`verum import`)

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Inverse of `verum export`. Reads an external knowledge-base
format and emits a `.vr` file with the corresponding typed
attributes. Supports OWL 2 Functional-Style Syntax;
round-trips with `verum export --to owl2-fs`.

For Coq / Lean4 / Mizar / Isabelle theorem import see
`verum foreign-import` above.

## Program extraction (`verum extract`)

```bash
verum extract [INPUT] [--output DIR]
```

Walks the project for declarations marked with `@extract` /
`@extract_witness` / `@extract_contract`, dispatches each to the
program-extraction pipeline at the attribute's `ExtractTarget`,
and emits per-target files at `<output>/<decl>.{vr,ml,lean,v}`.
Default output dir is `extracted/`. See
**[Verification → program extraction](/docs/verification/program-extraction)**.

## Proof-term verification

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` re-verifies a `.vproof` JSON certificate
(`{ term, claimed_type, metadata }`) via the portable native
checker (`proof_checker`). Exits 0 iff the term has the claimed type.
The checker implements 17 typing and conversion rules (`T-Var`..`T-Conv`,
plus `T-Data`, `T-Construct`, `T-Induct`, and `T-Let`, covering Π, Σ,
Id, first-order inductives, and transparent local definitions with
universe polymorphism). Pass `--meta-mode` (equivalent to
`--meta-lift 1`) or `--meta-lift N` to re-check the certificate with
every `Universe(n)` shifted to `Universe(n + N)`.

`elaborate-proof` walks every `theorem`, `lemma`, and `corollary` in
`<FILE>` and emits a `<theorem-name>.vproof` file per elaborated
declaration into `<output-dir>` (default: `<source-dir>/elaborated/`).
The output is consumable by `check-proof`. Without `--allow-empty`,
an all-skip run that produces zero certificates exits non-zero.

## Script-mode cache (`verum cache`)

```bash
verum cache path                 # show cache root
verum cache list                 # entries by hash
verum cache show <ENTRY>         # entry detail
verum cache gc [--max-size BYTES]  # evict LRU until under the size
verum cache clear                # wipe everything
```

The script-mode VBC cache lives at `~/.verum/script-cache/`. Its key
includes source bytes, the executable's content digest, standard-library
identity, compiler version and execution flags. Cache lookup also validates
recorded source dependencies. Changing compiler bytes invalidates entries
even if the version, file size and timestamp stay the same; copying an
identical executable preserves its identity. The executable must remain
unchanged while running. If its content identity cannot be read, script
execution reports an error instead of reusing a version-only key.

`gc` evicts least-recently-accessed entries until under a budget; `clear`
removes everything.

## Health & diagnostics (`verum doctor`)

```bash
verum doctor [--json] [--strict]
```

Health-check survey of the Verum installation. Verifies the home
directory is writable, surveys the script cache and content
store, parses any `verum.lock` in the cwd, and probes the
permission-grammar surface. `--json` emits NDJSON for scripting;
`--strict` exits non-zero on warnings as well as failures.

For panic / fatal-signal crash reports see the
[`verum diagnose`](#crash-reports) family above.

## VBC archive inspection (`verum vbc-version`)

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

For a single `.vbc` module, the default command reads the fixed header
and reports the magic, version, section offsets, hashes and compatibility
with this toolchain. Use `--raw` for one line of `key=value` fields.
The header check does not validate function bodies.

For a `.vbca` archive, choose one query. Each query reads the modules
in archive order and supports both compressed and uncompressed members.

- `--dump-fn` prints the bytes and decoded instructions of every function
  whose name contains the substring. A declaration with no bytecode is
  marked `EMPTY BODY`.
- `--string` looks up a numeric string ID in each module. IDs are local
  to a module. When reading a method ID from a disassembly, use the row
  for the module containing that function.
- `--find-strings` searches for a case-sensitive substring in every string
  table, including literals and diagnostic messages. The JSON report
  contains `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count` and a `matches` array. Each match has `module`, `id` and
  `text`. A successful search with no matches returns an empty array
  in `matches`.
  The `archive_blake3` field identifies the exact bytes of the entire archive, including any compression. Compare it with `archive=` in the compiler’s bake receipt.

String queries validate all bytecode. `--dump-fn` checks member hashes
and decodes only the matching function bodies. A failed check makes
the command exit with an error. Check the exit status before using any
rows already printed. The JSON report is written only after the scan
completes.

## Git hooks (`verum hooks`)

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Manages git hooks for the current project. The `install`
subcommand wires
`verum lint --since HEAD --severity error` + `verum fmt --check`
into `.git/hooks/pre-commit`. Each generated hook carries a
header marker so `uninstall` only touches files we wrote, and
`status` reports whether a hook is installed and whether it is one
of ours.

## Shell completions (`verum completions`)

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Emits a shell-completion script for the named shell. Drop into
the shell's completion path (e.g. `~/.zsh/completions/_verum`)
to enable tab completion for every `verum` subcommand and flag.

## Services

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` serves the machine-facing Agent Protocol over stdio
using JSON-RPC with `Content-Length` framing (`stdout` emits protocol frames
only).

## Configuration

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # typo-check verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # alias

verum clean [--all]
verum version [--verbose]
```

`config show` resolves `verum.toml` + CLI overrides and prints the
effective configuration — the source of truth for "what's actually
compiled". See **[Reference → verum.toml](/docs/reference/verum-toml)**
for the manifest schema.

`typed-ir` exports a versioned typed AST for one source file. `owl2-fs`
exports the project ontology; its optional provenance sidecar records
attribution rather than theorem certification.

Foreign proof formats `lean`, `coq`, `dedukti`, `agda` and `metamath` are
recognized but refused before creating or replacing files: their exporters
do not preserve the exact source statement and proof. `export-proofs` has
the same restrictions. See
**[Verification → proof export](/docs/verification/proof-export)** for the
separate native certification path.

## Global and shared compilation flags

```
--verbose / -v          # verbose output (global)
--quiet / -q            # suppress non-essential output (global)
--color auto|always|never
--tier interpret|aot|check  # override execution tier
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # manifest / language-feature override
-D <lint>               # deny lint (`verum build`)
-W <lint>               # warn on lint (`verum build`)
-A <lint>               # allow lint (`verum build`)
-F <lint>               # forbid lint (`verum build`)
```

`--tier`, `--cbgr`, and `-Z` are accepted by compilation and configuration
subcommands (`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`,
`repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`, `-A`,
and `-F` control lint levels on `verum build`.

## Environment variables

```
VERUM_HOME=~/.verum               # toolchain root
VERUM_LOG=debug                   # log level
VERUM_REGISTRY_TOKEN=...          # bearer token for package publish
```

SMT routing statistics are enabled via `verum build --smt-stats` or
`[verify].enable_telemetry` / `[verify].persist_stats` in `verum.toml`
(persisting to `.verum/state/smt-stats.json`), rather than an environment
variable.

`verum package publish` reads `VERUM_REGISTRY_TOKEN` before its credentials
file. See [Cog packages](/docs/tooling/cog-packages#publishing) for authentication
and publication requirements.

## Configuration files

- **`verum.toml`** — project manifest (see [verum.toml](/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — precompiled stdlib core cache.
- **`target/.verum-check-cache/v1.bin`** — incremental type-check cache.
- **`target/aot-object-cache/`** — AOT object-file cache.
- **`target/.verum_cache/closure-hashes/`** — closure-hash verification cache.
- **`.verum/verify-cache`** — persistent SMT verification cache.

## See also

- **[Build system](/docs/tooling/build-system)** — how invocations
  feed the pipeline.
- **[Cog packages](/docs/tooling/cog-packages)** — `verum package`
  flows.
- **[Reference → CLI commands](/docs/reference/cli-commands)** — full
  per-command reference with all flags.
