---
sidebar_position: 6
title: REPL
description: Interactive Verum terminal session backed by the full type checker, standard library, script prelude, and VBC interpreter.
---

# REPL

`verum repl` provides an interactive terminal session backed by the full Verum
compilation pipeline, embedded standard library, demand-driven script prelude,
and VBC interpreter. Use [Studio](/docs/tooling/studio) when you want a
graphical workspace with project navigation, editor diagnostics, and recorded
results.

## Quick Start {#quick-start}

Run this standalone function in a file or paste `fib` directly into `verum repl`
to evaluate interactive expressions:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Launching

```bash
verum repl
```

Enter expressions, bindings, or declarations directly at the prompt:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Pure expressions automatically evaluate and display their value. Explicit
output calls (`print(...)`, `println(...)`) and control-flow statements execute
without duplicate printing.

## Expressions, bindings, and redefinition

- **Persistent runtime bindings**: `let` bindings (`let x = ...`,
  `let mut count = 0`) persist across prompts for any runtime value (`List`,
  `Map`, `Text`, records, closures, and `?`-unwrapped values) without requiring
  type annotations. Re-entering `let x = ...` shadows the previous binding
  cleanly.
- **Redefinable declarations**: Top-level `fn`, `type`, `protocol`, `const`,
  `static`, `implement`, `context`, and `mount` items persist across prompts.
  Re-defining a named `fn`, `type`, `protocol`, `const`, or `static` replaces
  the prior definition cleanly instead of producing a duplicate-symbol error.
- **Failed inputs do not poison the session**: A syntax, type, or runtime error
  rolls back the failed cell while preserving all prior valid bindings and
  declarations.
- **Demand-driven script prelude**: Scripting helpers (`args`, `env`,
  `read_file`, `write_file`, `json`, `toml`, `Regex`, `sh#"..."`, `glob`,
  `Duration`, `Instant`, `Http1Client`) are available automatically without
  manual `mount` statements.

## Interactive editing and multi-line input

On interactive Unix terminals, `verum repl` provides built-in line editing:

- **Cursor and line editing**: Left/Right arrows, Home (`Ctrl-A`), End
  (`Ctrl-E`), Backspace, Delete, kill-to-end (`Ctrl-K`), kill-to-start
  (`Ctrl-U`), delete-word (`Ctrl-W`), clear screen (`Ctrl-L`), and line cancel
  (`Ctrl-C`).
- **Persistent history**: Up/Down arrows browse command history saved across
  sessions in `~/.verum/repl_history`.
- **Tab completion**: Completes `:commands`, Verum keywords, script-prelude
  names, and active session bindings or declarations.
- **Non-TTY fallback**: When stdin is piped from a file or shell command, the
  REPL switches automatically to plain line reading with no escape sequences.

The prompt switches to `...` while parentheses `()`, brackets `[]`, or braces
`{}` remain open (ignoring delimiters inside string literals and comments). Use
`:clear` or `Ctrl-C` to discard a pending multi-line buffer.

## Commands (`:`)

| Command | Action |
| --- | --- |
| `:help`, `:h` | Show command help and examples. |
| `:quit`, `:q`, `:exit` | Exit the REPL session and save history. |
| `:type`, `:t <expr>` | Infer and display the Verum type of `<expr>` using the type checker. |
| `:load`, `:l <file>` | Parse, validate, and load declarations from a `.vr` file into the session. |
| `:time <expr>` | Evaluate `<expr>` and report compile and execution durations. |
| `:bindings`, `:b` | List active session mounts, declarations, and `let` bindings. |
| `:history` | Print recent session command history. |
| `:source` | Print the assembled session source. |
| `:status` | Show pipeline and session summary. |
| `:clear`, `:c` | Discard the pending multi-line buffer. |
| `:reset`, `:r` | Clear all session bindings, declarations, and pending input. |

A successful REPL evaluation is runtime execution evidence, not a formal proof.
Use [CLI verification](../verification/gradual-verification.md) to verify
function contracts formally.

## CLI options and language-feature overrides

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Flag | Effect |
| --- | --- |
| `--preload FILE` | Parse, validate, and load declarations from `FILE` before showing the first prompt. |
| `--skip-verify` | Start the session in runtime verification mode instead of automatic verification mode, skipping static proof discharge for faster interactive iteration. |
| `--tier interpret\|aot\|check` | Override `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Override `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Override `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Toggle GPU code generation and backend selection. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Toggle type-system feature gates (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Override safety constraints (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Disable compile-time evaluation or `@derive(...)` expansion (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Configure DAP integration flags (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Repeatable manifest-style override applied on top of high-level flags (for example `-Z types.universe_polymorphism=true` or `-Z runtime.cbgr_mode=checked`). |

`verum repl` synthesizes an Application-profile baseline feature set and
applies any high-level flags followed by `-Z` overrides (with `-Z` winning on
conflict).

## Preloading files

Load declarations before the first prompt with `--preload`, or dynamically
inside a session with `:load`:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Running scripts outside the REPL

For one-liners, stdin pipelines, or file scripts without entering an interactive
session, use `verum -e '<expr>'`, `verum -`, `verum script.vr`, or
`verum watch script.vr`. See [script mode](../getting-started/script-mode.md)
and [Your First Hour](../getting-started/first-hour.md).

## See also

- [Studio](./studio.md)
- [CLI reference](../reference/cli-commands.md)
- [Script mode](../getting-started/script-mode.md)
