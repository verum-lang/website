---
sidebar_position: 7
title: VS Code Extension
description: Verum for VS Code — syntax highlighting, LSP, inlay hints, debugger, profile dashboard.
---

# VS Code Extension

The **Verum for VS Code** extension is the primary IDE integration
for Verum. It is a thin VS Code wrapper around `verum lsp` and
`verum dap` — the heavy lifting (parsing, type-checking, refinement
validation, CBGR analysis, SMT-backed verification) happens in the
`verum` binary. The extension contributes the editor surface:
highlighting, snippets, commands, inlay hints, code actions, the
profile dashboard, and the debug integration.

## Quick start {#quick-start}

Create a single `.vr` file in your VS Code workspace to confirm highlighting, hover types, inlay hints, and `verum run` / `verum dap` debugging end-to-end:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## Install

### From the Marketplace

Install [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) from the Marketplace or run the following command in a terminal. The extension requires VS Code 1.150 or later.

```bash
code --install-extension MaximSereda.verum-vscode
```

### From a `.vsix` file

In the Extensions view, open the **…** menu, choose **Install from VSIX…** and select the downloaded `verum-vscode-<version>.vsix` file.

The extension requires the `verum` binary on `$PATH` (or set
`verum.lsp.serverPath` to an absolute path). Install the toolchain
per [Installation](/docs/getting-started/installation).

## What ships inside

| Component | What it does | Powered by |
|-----------|--------------|-----------|
| **TextMate grammar** | Offline syntax highlighting grammar-complete against the [EBNF specification](../reference/grammar-ebnf.md) — keywords, refinement predicates, raw multiline strings, tagged literals, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Semantic highlighting** | LSP-driven additions on top of TextMate: refinement vs. regular types, CBGR reference tiers, proof identifiers, context providers / consumers. | `verum lsp` → `textDocument/semanticTokens` |
| **Snippets** | Prefix-driven scaffolds for `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, refinement shapes, tagged literals, proof blocks. | `snippets/verum.json` |
| **Diagnostics** | Versioned compiler diagnostics for open buffers; explicit cursor-refinement results have separate proof status. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Code actions** | Promote `&T` → `&checked T`, insert runtime-check fallback, weaken refinement, convert to sigma type. | `textDocument/codeAction` |
| **Inlay hints** | Inferred refinement types, inferred generic parameters, CBGR tier hints. | `textDocument/inlayHint` |
| **Profile dashboard** | Webview showing verification / CBGR / compile metrics, hot-spot navigation. | `verum/getProfile` custom request |
| **Debug adapter** | Launch / step / breakpoints via `verum dap` speaking DAP over stdio. | `verum dap --transport stdio` |
| **Task provider** | `build` / `run` / `test` / `check` wired to `verum` with the `$verum` problem matcher. | VS Code task API |
| **Terminal links** | `file.vr:42:10` in any terminal becomes a clickable link. | VS Code terminal-link API |

## Activation

The extension activates on any of:

- Opening a `.vr` file (`onLanguage:verum`).
- Starting or resolving a debug session of `type: verum` (`onDebugResolve:verum`).
- Running or resolving a Verum task (`onTaskType:verum`).

On activation the extension spawns:

```
${verum.lsp.serverPath} lsp --transport stdio
```

and keeps the client alive for the life of the window. The first
`.vr` you open is analyzed as a module. Later edits produce versioned
analysis; imported types and whole-project contracts require a project check.

## Explore architecture

Open **Verum: Show Architecture** to inspect the active file's declarations,
explicit context requirements, imports and diagnostics. The tree uses the same
`verum/documentSnapshot` response as [Studio](./studio.md), with no second parser
in the extension. Selecting an item navigates to its source range.

A snapshot must match the open buffer's URI, version and source hash. Editing,
closing or switching documents clears stale entries; late responses cannot
restore them. This is a source-level view of Architecture as Type, not a proof
of runtime behavior or complete cross-module analysis. Update the `verum` binary
alongside the extension to provide this protocol.

Cursor refinement actions are explicit and require saved source. Results and
suggested edits are checked against the document revision before display or
application. The four validation outcomes are **valid**, **invalid**, **unknown**
and **not applicable**; an empty diagnostics list is never labelled as verified.
See [verification outcomes](./lsp.md#analysis-revisions-and-verification-outcomes)
for the precise boundary.

## Commands

All commands live under the **`Verum`** category (Ctrl/Cmd-Shift-P):

| Command | Default binding | Effect |
|---------|-----------------|--------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Runs `verum run <file>` as a VS Code task (appending `-- <args>` when `verum.run.defaultArgs` is non-empty). |
| `Verum: Run Test` | — | Runs `verum test --filter <fn>` when the cursor is on a `fn` declaration, or `verum test` across the project (`verum test` discovers project tests and takes no positional `<file>` argument). |
| `Verum: Show Architecture` | — | Focuses the `Verum Architecture` explorer view backed by `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Shows the CBGR escape-analysis report for the `&` sigil at the cursor by dispatching `editor.action.showHover` (the hover bubble renders tier, mutability, escape verdict, and promotion availability). Emitted by the LSP code action "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Requests `verum/promoteToChecked` to upgrade `&T` → `&checked T` with proof comment. |
| `Verum: Show Quick Fixes` | — | Triggers editor quick-fix actions (including runtime-check fallbacks when escape-analysis promotion is unavailable). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Requests `verum/inferRefinement` for the symbol at cursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Requests `verum/validateRefinement` for explicit one-shot validation of the refinement at the cursor. |
| `Verum: Profile Current File` | — | Requests `verum/getProfile` for the active file and populates the profile dashboard. |
| `Verum: Open Profile Dashboard` | — | Focuses the `Verum Profile` explorer webview. |
| `Verum: Show CBGR Performance Profile` | — | Displays the CBGR breakdown from the active file's profile. |
| `Verum: Show Verification Timing Availability` | — | Reports whether per-function verification timing data is available for the active file. |
| `Verum: Show Type Hierarchy` | — | Opens the LSP type hierarchy view for the symbol at cursor. |
| `Verum: Find All References` | — | Opens the LSP references view for the symbol at cursor. |
| `Verum: Show Implementations` | — | Opens the LSP implementations view for the symbol at cursor. |
| `Verum: Restart Language Server` | — | Stops and restarts `verum lsp`. |
| `Verum: Show Language Server Status` | — | Logs current server state to the *Verum Language Server* output channel. |
| `Verum: Format Document` | — | Delegates to `editor.action.formatDocument` via the LSP formatter. |

Function-wide contract verification (`verum.verifyFunction`) is not exposed by
the language server; use `verum verify` from the CLI for whole-function proof
obligations.

The supported `verum/*` JSON-RPC methods backing language inspection are shared with Studio;
the server routes them through
`LspService.build(...).custom_method(...)`. The SMT layer is isolated behind a
dedicated `verum-smt-worker` OS thread so the handler futures are
`Send` — see
[LSP → Custom `verum/*` JSON-RPC methods — architecture](/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
for the full call path.

## Configuration

The extension reads settings under `verum.*`. The defaults match the
recommendations in [CLI](/docs/tooling/cli) and
[LSP](/docs/tooling/lsp).

### LSP

| Setting | Default | Meaning |
|---------|---------|---------|
| `verum.lsp.enable` | `true` | Master switch for the Verum language server. |
| `verum.lsp.serverPath` | `"verum"` | Path to the `verum` CLI executable (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (< 100 ms deadline) / `thorough` (< 1 s) / `complete` (uses configured timeout). |
| `verum.lsp.enableRefinementValidation` | `true` | Enable explicit cursor refinement validation; standard compiler diagnostics remain independent. |
| `verum.lsp.showCounterexamples` | `true` | Attach concrete witness values to refinement errors. |
| `verum.lsp.showInlayHints` | `true` | Inline inferred types and standard LSP inlay hints. |
| `verum.lsp.diagnosticDelay` | `200` ms | Debounce (`0`–`2000` ms) before refreshing the Architecture view after an edit. |
| `verum.lsp.smtTimeout` | `50` ms | Per-obligation verification timeout (`10`–`1000` ms) for live cursor validation, forwarded to `verum lsp` (build-time timeout is separate; see `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Cache cursor results by source content, position, mode, and configuration. |
| `verum.lsp.cacheTtlSeconds` | `300` | Cache entry TTL (`60`–`3600` s). The server hot-swaps capacity/TTL on `workspace/didChangeConfiguration` — no restart. |
| `verum.lsp.cacheMaxEntries` | `1000` | Cache capacity (`100`–`10000`). On downsize, oldest entries are evicted. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Max execution-trace steps (`1`–`20`) attached to a counterexample. |
| `verum.lsp.showBreakingFixes` | `true` | Include quick fixes that may break existing callers. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` dumps LSP traffic to the output channel. |

:::note{title="Extension settings vs. LSP server initialization options"}
`verum lsp` accepts additional server-side keys in LSP `initializationOptions`
and `workspace/didChangeConfiguration` — including `verificationEngine`
(`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout` (which accepts `smtTimeout` as an alias),
`lint.{enabled, profile, binary}`, and `fmt.{enabled, binary}` (see
[LSP → Configuration](/docs/tooling/lsp#configuration)). The current VS Code
extension schema declares `verum.lsp.smtTimeout` above and does not declare
`verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*`, or `verum.fmt.*` settings; inside VS Code those server-side
knobs remain at the `verum lsp` defaults (`verificationEngine: "auto"`,
`lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR

| Setting | Default | Meaning |
|---------|---------|---------|
| `verum.cbgr.enableProfiling` | `false` | Enable detailed CBGR estimates from the language server (target `< 15 ns` per check). |
| `verum.cbgr.showOptimizationHints` | `false` | Opt-in inlay hints on every `&` reference suggesting promotion to `&checked T`. Off by default; the hover bubble already shows this information on demand. |

### Verification

| Setting | Default | Meaning |
|---------|---------|---------|
| `verum.verification.showCostWarnings` | `true` | Warn when a single obligation exceeds the slow threshold. |
| `verum.verification.slowThresholdMs` | `5000` | Slow-verification threshold (`100`–`60000` ms). |

### Code lens, run, formatting, and debug

| Setting | Default | Meaning |
|---------|---------|---------|
| `verum.codeLens.enable` | `true` | All code lenses on/off. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" above `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" above `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Reference count above top-level symbols. |
| `verum.run.defaultArgs` | `[]` | Default command-line arguments passed after `--` by `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Enable formatting through the Verum language server (use `editor.formatOnSave` to format on save). |
| `verum.semanticHighlighting.enable` | `true` | Use LSP semantic tokens on top of TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, full step/breakpoint support) or `aot` (LLVM, reduced). |
| `verum.debug.dapServerPath` | `""` | Override the DAP server path; empty falls back to `verum.lsp.serverPath`. |

Settings changes are forwarded live via
`workspace/didChangeConfiguration` — no restart needed for any of
them.

## Syntax-highlighting model

The grammar is **grammar-driven**: every keyword, literal form, and
attribute shape in the [EBNF specification](../reference/grammar-ebnf.md)
has a corresponding TextMate pattern. Key points:

- **Keywords**. All four tiers — reserved (`let` / `fn` / `is`),
  primary (`type` / `where` / `using`), control-flow, async, proof, and
  ownership modifiers (`ref` / `move`) — are matched exhaustively.
  Rust-style `struct` / `enum` / `trait` declarations and `!` macros are
  **not** Verum syntax and are not highlighted as Verum keywords.
- **Strings**. Triple-quoted `"""..."""` (always raw, always
  multiline), byte strings `b"..."`, interpolated `f"..."` /
  `f"""..."""` (with `{expr:format}` format-spec scope inside),
  character literals `'x'`.
- **Tagged literals**. `sql#"""..."""` and its ~40 format-tag
  friends (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`,
  `rx`, `url`, `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`,
  `asm`, …) with language-specific embedded scopes where it makes
  sense, plus `${expr}` interpolation.
- **Refinement predicates**. The `{ self > 0 && self <= 100 }`
  shape after a type reference is detected heuristically and
  scoped as `meta.refinement.verum`, with `self` highlighted as a
  language variable.
- **Attributes**. `@derive(A, B)` highlights each derivee;
  `@verify(formal)` validates against the 13 strategies in the
  grammar; `@name(args)` gets generic parameter/value scopes.
- **No `#[...]`**. Verum uses `@` exclusively; there are no
  Rust-style hash attributes.
- **No `name!` macros**. Verum has no macro-bang syntax —
  compile-time constructs all use `@` (`@derive`, `@const`,
  `@cfg`, `@sql_query`, user-defined `@my_macro`).

## Snippets cheatsheet

The most common prefixes:

| Prefix | Expands to |
|--------|-----------|
| `fn` | Function definition |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Function with typed error boundary |
| `fn-using` | Function with `using [Context]` clause |
| `type` | Type alias |
| `type-refined` | Refinement type (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Record / sum type |
| `type-newtype` | Opaque wrapper (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | `implement [Proto] for Type` forms |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Module imports |
| `match-maybe` / `match-result` | Pattern-match on `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Error handling blocks |
| `defer` / `errdefer` | Scoped cleanup |
| `async-fn` / `spawn` / `nursery` / `select` | Async / structured concurrency |
| `ref-checked` / `ref-unsafe` | CBGR tier sigils |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Proof constructs |
| `sql` / `regex` / `json` / `html` / `url` / `date` | Tagged literal scaffolds |
| `fstring` / `fstring-multi` / `raw-string` | String literal shapes |

## Debugging

The extension ships a VS Code debug configuration type `verum`.
Press F5 inside any `.vr` file to launch the default config:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` runs the program through the VBC interpreter
with full DAP support (step-into, step-over, breakpoints, variable
inspection). `tier: "aot"` links native and exposes a reduced
breakpoint set. The initial configuration palette provides three
scaffolds: *Debug Current File*, *Debug with Arguments*, *Debug
(Stop on Entry)*.

## Tasks

The extension registers a `verum` task type. In `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

The `$verum` problem matcher matches bracketed diagnostic headers of the form
`(error|warning|info)[A-Z\d+]: …` followed by `--> file.vr:L:C`. Because the
current Verum CLI formats diagnostic codes in angle brackets (for example
`error<E400>: …`), task-output matching only captures bracketed lines; use the
live LSP diagnostics in the Problems panel or the extension's clickable
terminal links (`file.vr:L:C`) to jump directly to CLI errors.

## Troubleshooting

### Status bar shows `Verum: Error`

The LSP server failed to start. Check the *Verum Language Server*
output channel for the actual stderr. Most likely causes:

- `verum` not on `$PATH` — fix `verum.lsp.serverPath`.
- `verum` version too old for the grammar in your file — re-download the
  binary from [GitHub Releases](https://github.com/verum-lang/verum/releases)
  and replace `/usr/local/bin/verum`.
- Corporate VPN rewrites certificates — unrelated; LSP uses stdio.

### Cursor refinement validation returns `unknown` or skips complex refinements

When live cursor validation returns `unknown` for a complex refinement, raise
`verum.lsp.validationMode` from `"quick"` (< 100 ms) to `"thorough"` (< 1 s) or
`"complete"`, and increase `verum.lsp.smtTimeout` (default `50` ms, up to
`1000` ms). In custom LSP clients that configure `verificationEngine` directly,
note that `"fast"` uses a reduced budget and `"disabled"` turns off worker
queries (always returning `unknown`). For full solver budgets, run
`verum verify` from the CLI. See
[Verification / SMT routing](/docs/verification/smt-routing).

### `@verify(formal)` obligations time out while typing

`verum.lsp.validationMode` defaults to `quick` (≤ 100 ms budget).
For hot files you're actively proving, bump to `thorough` — it
accepts a 1 s ceiling and retries with a different tactic. For full
solver budgets, verify at build time via `verum check` rather than
on-type.

### "Cannot promote: escape analysis could not prove safety"

`Verum: Promote to &checked Reference` asks the compiler to upgrade
a CBGR reference to the zero-cost tier. If the escape analysis can't
prove that the reference is stack-local, the promotion is refused.
Use `Verum: Show Quick Fixes` instead to insert a runtime-check fallback
when one is offered for that reference.

## See also

- **[LSP](/docs/tooling/lsp)** — the protocol-level feature set the
  extension surfaces.
- **[CLI](/docs/tooling/cli)** — the commands invoked by task /
  run / test / debug actions.
- **[Installation](/docs/getting-started/installation)** — install
  the `verum` binary the extension drives.
- **[Studio](/docs/tooling/studio)** — graphical workspace using the shared language service.
