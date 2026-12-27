---
sidebar_position: 4
title: Troubleshooting
description: Common errors and how to resolve them.
---

# Troubleshooting

Short recipes for common failures. For a specific diagnostic code, run
`verum explain E####` (for example, `verum explain E310` or
`verum explain E0601`).

## Quick Start {#quick-start}

Keep `match` expressions exhaustive over every variant of a sum type so the
compiler never raises `E0601`:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Quick triage — symptom to command {#symptom-to-command}

| Symptom | First command to run | What it tells you |
|---|---|---|
| Syntax, mount, or type error | `verum check` | Fast frontend diagnostics without codegen or linking |
| Unfamiliar error code (`E####` / `W####`) | `verum explain E####` | Rule explanation, minimal reproducer, and fix pattern |
| Refinement / `requires` / `ensures` failure | `verum verify` (or `verum verify --dump-smt <DIR>`) | Prints concrete solver counterexamples and optionally dumps `.smt2` queries |
| `&checked T` escape error (`E310`) or unexpected CBGR check | `verum analyze --escape` | Escape-analysis report showing why a reference stayed at Tier 0 |
| Compiler crash or internal error report | `verum diagnose show` | Inspects the captured local crash bundle and breadcrumbs |
| Toolchain, linker, or target environment issue | `verum doctor` | Checks toolchain health, targets, and environment paths |

## Build errors

### Refinement or contract violation

When `verum verify` detects a violated postcondition or refinement
obligation, it prints a per-function verification report containing the
failing obligation and a counter-example rather than a rustc-style
compile-error block. See
[tooling → LSP](/docs/tooling/lsp#diagnostics) for a captured example
of the diagnostic output.

To satisfy a precondition or refinement obligation at a call site:
1. Narrow the value with a guard before calling (`if input != 0 { divide(10, input) }`), *or*
2. Carry the refinement on the caller's parameter (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape`

Escape analysis failed to prove that a `&checked T` reference stays
within its target's lifetime (or detected a conflicting borrow or
use-after-move). Either:
1. Use a managed `&T` reference and accept the CBGR check (warning
   `W1009` indicates references kept at Tier 0); *or*
2. Restructure the call so the reference's target is provably local and
   non-escaping.

### `[E0601]: non-exhaustive patterns`

Add the missing match arms. The compiler reports which patterns are not
covered by the `match` expression.

### `[E200]` / `[E203]: import or module not found`

Mistyped `mount` path, or the dependency is not declared in
`verum.toml`. Run `verum check` — it validates imports and module
resolution before code generation.

### `error: linking with `cc` failed`

Your platform is missing a linker. On Debian/Ubuntu:
`apt install build-essential`; on Arch: `pacman -S base-devel`; on
macOS: `xcode-select --install`.

## Verification issues

### "The verification engine timed out"

In `verum.toml`, `[verify].solver_timeout_ms` defaults to `10_000` ms
(10 s), with strategy multipliers (`fast` 0.3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). On the CLI, `verum verify --timeout`
defaults to `120` seconds. Common causes of timeouts:

- Unbounded quantifier: `forall x: Int. P(x)` → bound it — `forall x in 0..n. P(x)`.
- Heavy nonlinearity: escalate to `@verify(thorough)` or run
  `verum verify --solver portfolio` to try multiple verification strategies.
- Stale cached result: `verum clean` and retry.

Increase per-project in `verum.toml`:

```toml
[verify]
solver_timeout_ms = 30_000
```

### "Verification backends disagreed on obligation"

A dual-engine cross-validation run (`@verify(reliable)` or
`@verify(certified)`) found two independent backends disagreeing. Capture
the failing source together with the verification trace and dumped
queries so the issue can be investigated:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### "I can see my obligation is true, but automated verification can't"

Three levers:
1. **Add a pure helper predicate** that names the key property so the
   verifier can reuse the fragment rather than re-deriving it.
2. **Supply a hint via `have`** inside a proof block:
   `have h: x < y by auto;`.
3. **Upgrade to `@verify(proof)`** (or `@verify(certified)` when you
   also need an exportable proof certificate) and write the tactic proof
   explicitly.

### "Cannot reflect a reflected function — NotReflectable"

The function violated the soundness gate (pure + total + closed).
Check:
- Pure: no IO, no mutation, no context.
- Total: covers every input. Use a `decreases` measure on recursion.
- Closed: no captured free variables from the environment.

See [refinement reflection → limitations](/docs/verification/refinement-reflection).

## Runtime issues

### "UseAfterFreeError"

CBGR caught a dangling reference or invalid generation/epoch header.
`UseAfterFreeError` carries:
- The target type name (`type_name`).
- The expected generation and epoch (`expected_gen`, `expected_epoch`)
  versus the observed `(actual_gen, actual_epoch)` pair (`actual`).
- A diagnostic `description`.

This usually indicates a `&unsafe T` held past the lifetime of its
target, an arena reset while a handle was still live, or a reference
that outlived its allocation. Review every `&unsafe` block's `SAFETY`
comment and make sure the claimed invariant holds.

### "stack overflow"

Deep recursion. Either:
- Rewrite as iteration with an explicit worklist.
- Increase spawned-task stack size in `verum.toml`:
  `[runtime] task_stack_size = 4_194_304` (0 uses the OS default).
- Use a trampoline / continuation-passing style for mutually recursive
  call chains.

### "attempt to panic during panic"

A destructor (`fn drop`) panicked while the process was already
unwinding. Make `drop` infallible: swallow or log errors inside it,
don't propagate.

### "nursery task panicked"

```verum
NurseryError.Panic(msg)
```

With `on_error: cancel_all`, siblings are cancelled and the nursery
returns `NurseryError.Panic(msg)`. Catch with
`recover { NurseryError.Panic(msg) => ... }` if the panic is
recoverable; otherwise let it propagate.

## Performance issues

### "My hot loop is slow"

Run `verum analyze --escape` to inspect CBGR promotion rates and see
why individual references stayed at Tier 0:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

A low promotion rate means most `&T` references are doing runtime
checks. Options:
1. Refactor so references don't escape — iteration over a local
   collection or slice, for example.
2. Ask for `&checked T` explicitly; the compiler will report why it
   cannot prove safety.
3. For proven-hot inner loops, use `&unsafe T` with a `// SAFETY: ...`
   justification.

### "Build is slow"

```bash
verum build --timings
```

prints per-phase timings. Usual culprits:
- Contract and refinement verification on a large file with many
  `@verify(formal)` functions: scope formal verification to critical
  functions, or define named `[verify.profiles.<name>]` profiles in
  `verum.toml` and select them with `verum verify --verify-profile <name>`.
- AOT LLVM code generation on a big cog: increase `codegen_units` in
  `[profile.release]` (more parallelism, slightly less cross-unit
  inlining).

### "Release binary too large"

Tune release optimization and LTO in `verum.toml`:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Strip symbols at build time via CLI flags:

```bash
verum build --release --lto full --strip
```

Dump the VBC with `verum build --emit-vbc` and inspect the emitted
`.vbc.txt` disassembly for oversized functions (wide macro expansion is
a common cause).

## Toolchain issues

### "verum: command not found" after install

The installer puts the binary at `~/.verum/bin`. Add it to `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "verum.toml not found"

You're running `verum build` from outside a project directory. Either
`cd` into the project directory, or pass the project path (or `.vr`
file) positionally: `verum build path/to/project`.

### "LSP not responding"

In your editor, inspect the Verum Language Server output channel (for
example, Output → Verum Language Server in VS Code, or `:LspLog` in
Neovim). Usual causes:
- Wrong `verum` binary on `PATH`; check `verum --version`.
- Workspace without `verum.toml`; LSP needs a project root.
- Large project on first open; initial indexing can take tens of
  seconds.

### "`@verify(proof)` or `@verify(certified)` needs a proof term"

Strategies that require kernel-checked proof terms reject declarations
whose obligations cannot be discharged without a proof body. Start with
`proof by auto;` on the theorem or lemma and refine step by step using
tactics (`have`, `induction`, `rewrite`, `smt`). See
[verification → proofs](/docs/verification/proofs).

## Packaging issues

### "Publication archive checksum mismatch"

The client hashes the exact source archive bytes and compares the result with
the checksum in publication metadata before sending an HTTP request. Recreate
the archive and its metadata together, and ensure the archive does not change
between calculating its digest and uploading it.

A registry version conflict is a separate response from the server. See
[publishing](/docs/tooling/cog-packages#publishing) for the client checks and
registry integration limits.

### "Dependency version conflict"

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Align the version constraints in `[dependencies]` across the cogs (for
example, upgrading `cog-a` to a `2.0`-compatible release or selecting a
compatible `cog-b` version), then refresh `Verum.lock` with
`verum deps update`.

## Compiler crashes (panics, SIGSEGV, …)

If `verum` crashes — panics or dies with `[1] … segmentation fault` —
the toolchain has already captured the details. Do not re-run with
custom logging; just read the report the reporter just wrote.

### Locate the report

```bash
verum diagnose list
```

Each line shows the report path, kind (`panic` vs fatal signal),
message, build identity, and the *last known phase* of the compilation
pipeline. That phase is usually enough to categorise the crash.

### Read the most recent report

```bash
verum diagnose show                       # full human-readable form
verum diagnose show --json                # structured form
verum diagnose show --scrub-paths         # safe to paste publicly
```

The report contains:

- the exact `verum …` command, cwd, and filtered env;
- the build identity (`verum` version, git SHA, profile, target,
  `rustc` version) — enough for anyone to reproduce the build;
- a breadcrumb trail down to the failing phase
  (e.g. `compiler.phase.generate_native`, `compiler.phase.verify`);
- a Rust backtrace.

If the backtrace shows only mangled LLVM symbols, rebuild with the
`release-debug-tables` profile and retry — line tables land in an
external `.dSYM` / `.dwp` bundle and the reporter picks them up
automatically:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # reproduce the crash
verum diagnose show                              # file:line now resolves
```

### File an issue

```bash
verum diagnose bundle --scrub-paths              # tar.gz to attach
verum diagnose submit --dry-run                  # or let gh do it
```

`submit` composes a GitHub issue through the `gh` CLI, pre-filled
with the latest report's summary (paths scrubbed). See
**[Tooling → Crash diagnostics](/docs/tooling/diagnostics)** for the
full workflow.

## Getting more help

- `verum explain E####` — detailed explanation of a diagnostic code.
- [Crash diagnostics](/docs/tooling/diagnostics) — reports,
  breadcrumbs, signal handling.
- [Glossary](/docs/reference/glossary) — every term defined.
- [FAQ](/docs/guides/faq) — common conceptual questions.
- GitHub discussions on the project repository
- IRC / Matrix: #verum on libera.chat
