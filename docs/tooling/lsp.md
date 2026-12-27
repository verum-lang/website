---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — diagnostics, completion, hover, refinement counter-examples, CBGR hints.
---

# Language Server

`verum lsp` runs a **Language Server Protocol 3.17** server over
stdin/stdout by default, and also supports `--transport socket --port <PORT>`
(TCP on `127.0.0.1`) and `--transport pipe` (Unix domain socket
`/tmp/verum-lsp.sock` or Windows named pipe `\\.\pipe\verum-lsp`). Every major
editor can connect. The server shares its indexing infrastructure with
[Studio](/docs/tooling/studio) and the REPL.

## Quick start {#quick-start}

Open this self-contained file in any LSP-enabled editor to inspect refinement hover signatures, CBGR borrow tiers, and live diagnostics from `verum lsp`:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Verify your LSP setup in 60 seconds {#verify-lsp-in-60-seconds}

1. **Confirm the server binary starts:** run `verum lsp --help` and verify your editor points at the same `verum` executable on `PATH` (use `verum doctor` to check stdlib metadata availability).
2. **Check transport mode:** most editors launch `verum lsp` over stdio; for remote debugging or manual inspection, pass `--transport socket --port 9257` or `--transport pipe`.
3. **Inspect live analysis scope:** hover over a prelude symbol (`List`, `Maybe`) or a `mount core.*` import. If diagnostics report missing stdlib metadata in a standalone host, verify the release binary's embedded `.core_metadata` artifact is intact.
4. **Match script vs module mode:** files without `#!` or `// /// script` frontmatter use module syntax by default; open top-level scratch scripts with `languageId: "verum-script"` or add a script header.
5. **Confirm whole-project checks:** LSP checks open buffers and referenced dependency declarations for low-latency feedback; run `verum check` or `verum verify` from the CLI for full-project build and contract acceptance.

## Features

### Diagnostics

Open documents are parsed and type-checked against a captured project source
generation. The service shares module candidate resolution, export visibility,
import resolution and declaration preparation with the compiler. Project types,
functions, aliases and re-exports therefore feed diagnostics, imported-name
completion, hover and definition navigation from the same source registry.

Source files beginning with `#!` (UTF-8 BOM-tolerant) or an inline
`// /// script` frontmatter block are analyzed as scripts. Their top-level
statements use the compiler's script scope, and diagnostics retain original
source positions. When a `// /// script` ... `// ///` frontmatter block
declares local `path` dependencies — either in array-of-tables form
(`dependencies = [{ name = "helper", path = "./helper" }]`) or table form
(`[dependencies]` / `helper = { path = "./helper" }`) — the language server
extracts and resolves those local modules automatically for diagnostics, hover,
completion, and go-to-definition without requiring a `verum.toml`. Files
without a script header use module syntax by default. Clients can explicitly
open an entry with `languageId: "verum-script"` to permit top-level statements,
or `"verum"` to preserve source declarations. The mode belongs to that
document, participates in the project revision and survives incremental edits.
It does not authorize script syntax in imported files. To change the mode,
close and reopen the document with the corresponding language ID. Studio
exposes this shared policy in its execution options.

A `Verum.toml` or `verum.toml` manifest supplies the cog name and local path
dependencies, and selects `src/` as the source root when that directory exists.
Without a manifest, the workspace directory remains the source root. Open
buffers override captured disk contents. Changes to effective dependency contents recheck open consumers,
including consumers whose document version has not changed. Opening or closing
an unchanged saved source reuses the other documents' analysis. Closing an
edited dependency in the source layout restores its disk contents and invalidates
consumers when those contents differ. Closing a never-saved file removes its
declarations from the generation. Reuse is based on the actual module data read by the
checker, including failed lookups and aliases. Unrelated edits can retain a
completed check while advancing its project-generation receipt. Re-exports,
observed declaration changes and newly resolvable imports invalidate that reuse;
a catalogue scan conservatively depends on the complete catalogue. File watcher notifications and analysis requests also
detect changed disk sources and manifests.

Open entries inside the project but outside its configured source root also
participate in analysis. Their project-relative module ownership and exact
buffer bytes enter the same source generation; the service does not need to
save them first or search additional directories. These entries participate
while open. Imports, types and navigation use the same registry as regular
project sources. Two source files claiming the same module are rejected as
ambiguous; neither file overrides the other. Explicit script mode does not
bypass this rule or allow an entry to replace an installed library module.
Module ownership is preserved when the project namespace is configured. Local
and dependency modules with the same suffix keep distinct identities; an
ambiguous relative request must be qualified rather than selecting one by
registration order.

Each published diagnostic set includes its document version; snapshot requests
also return a project generation hash derived from effective sources, project
configuration and library identity. Document versions and reopen incarnations
remain separate publication guards. Stale diagnostic generations cannot replace
current results. `verum/getProfile` reports completed project checks in
`compilationMetrics.projectChecks`, so unchanged-document reuse is observable. Positions use LSP UTF-16 columns, including non-BMP
characters and CRLF line endings. Without a workspace root, analysis remains
module-local.

The release CLI supplies its embedded standard-library type metadata to this
service. Library imports use the compiler's module-export projection and type
checker, including declaration ownership, public visibility, constants and static
values. Snapshots include `library_metadata.sha256`; the artifact identity also
participates in the project generation hash. Library symbols without source text
provide type information without an invented navigation location.

Standalone hosts can supply the matching release `.core_metadata` artifact.
Without it, `analysis_scope` reports analysis with builtins. Registry-installed
binary cogs are not loaded by the editor service. Source-only blanket protocol
seeding remains a compiler responsibility. An empty diagnostics list covers the
open module bodies and available dependency
declarations, not every dependency body or whole-project contracts. Use the CLI
project checker for build acceptance. Optional disk lint runs only when the saved
source matches the buffer; cursor refinement validation is a separate request.

Diagnostic ranges belong to the file and source revision that produced them.
Errors discovered while importing a dependency are published for that dependency,
including closed files; diagnostic pull responses include them as related document
reports. Document snapshots expose them in `dependency_diagnostics`, with the
source URI and SHA-256, separately from diagnostics for the current buffer.
Unicode columns use LSP UTF-16 coordinates.

The `verum/documentSnapshot` and `verum/projectSnapshot` requests expose these
same declarations, resolved bindings, source hashes, project revision and capture
issues to Studio, VS Code's Architecture view and reviewed agent tools. Source
capture is bounded to 4,096 files, 512 KiB per file and 64 MiB total; exceeding a
limit reports unavailable analysis instead of retaining an older generation.
Explicit source-library directories can be supplied through the startup
`initializationOptions.libraryRoots` map from cog name to absolute source root.
Custom build feature selection, file-relative mounts and binary archive loading
remain compiler build responsibilities.

### Lossless IDE syntax tree

Open documents are parsed through the lossless incremental syntax-tree pipeline
(`LosslessParser` / `EventBasedParser` with `AstSink`), preserving verbatim
round-trip source text alongside the semantic AST used for diagnostics,
navigation, and refactoring.

Protocol declarations across every surface spelling — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol`, and
`unsafe type ... is protocol` — delegate directly to the canonical compiler
grammar rather than a separate reduced parser. Both the lossless concrete
syntax tree and the lowered canonical `TypeDecl` protocol carrier retain exact
`FileId` identity, byte-accurate spans, contiguous leading outer attributes
(such as `@cfg` and `@deprecated`), visibility modifiers (including restricted
`public(in ...)`), generic parameters, `extends` bounds, `where` and
`where meta` clauses, associated types and constants, and context method
signatures. When syntax recovery runs inside a malformed protocol declaration,
every recovered parser diagnostic is emitted at its exact offending token span.

### Code navigation

- **Go to definition / declaration / type definition / implementation.**
- **Find references** — including protocol method dispatches.
  For a mounted function, the server follows the declaration across open
  files, including calls through an import alias. A local binding with the
  same name belongs to a different declaration.
- **Document symbols** — collapsible tree of top-level items.
- **Workspace symbols** — fuzzy-search across cogs.
- **Document highlights & links** — same-symbol highlighting and clickable
  `mount` links.
- **Selection & folding ranges** — syntax-aware expand/shrink selection and
  code folding.
- **Call hierarchy** — who calls this function, who does it call.
- **Type hierarchy** — who implements this protocol, who extends that.
- **Code lens & inline debug values** — runnable entry points and debugger
  value inspection.

### Editing

- **Completion** — context-aware, protocol methods after `.`,
  pattern completions in `match`, module items after `mount`.
  Attribute arguments with a finite allowed-values set emit LSP
  choice snippets: typing `@inline(` offers `always | never | hint
  | release` inline; `@repr(` offers `C | packed | transparent |
  cache_optimal`; `@optimize(` offers `none | size | speed |
  balanced`; `@device(` offers `cpu | gpu`.
- **Signature help** — live argument hints as you type a call.
- **Hover** — full type, refinements, contracts, attributes, doc
  comments, and computed **effective** properties (e.g. "promoted to
  `&checked`").
- **Inlay hints**:
  - Inferred types on `let` bindings.
  - CBGR tier (`&T` → `&checked T` after promotion).
  - Capability bits (`Database with [Read]`).
  - `using [...]` context clauses (when implicit).
  - Refinement predicates (when inferred).
- **Rename** — symbol-aware, respects visibility.
  For mounted functions, open the importing files before renaming the
  declaration. If the project graph identifies a closed importer, the
  server declines the rename to avoid a partial edit. It also declines
  ambiguous edits and changes that would overwrite a local import alias.
- **Code actions**:
  - Auto-import.
  - Derive missing protocol methods.
  - Add `@verify(...)` annotation.
  - Split / merge `match` arms.
  - Promote to `&checked` where proof succeeds.
  - Convert `if let` to `match`.
  - Expand macros inline.
  - "Extract function" with automatic `using [...]` propagation.

### Formatting

- **Full-file, range, and on-type formatting** (triggered on `}`, `;`, `\n`, and
  `>` for `|>` pipelines) via `verum fmt` (with in-LSP fallback when
  `fmt.enabled` is `false`).
- Configurable via `[fmt]` (or `[format]`) in `verum.toml` or `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Refactoring

- **Extract function / variable.**
- **Inline function / variable.**
- **Convert refinement form** — inline ↔ type-level ↔
  bare `requires` clause.
- **Lift / sink** — move a binding up or down the block structure.
- **Desugar** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Semantic tokens

Fine-grained syntax highlighting based on static analysis:

- Distinguishes **unused** / mutated / moved variables.
- Colours **capability-bearing references** differently.
- Indicates **verified** vs unverified code paths.
- Different shade for **pure** versus context-using or side-effecting functions.

## Configuration

The server honours every configuration knob the client sends through
`initializationOptions` (on startup) **and** through
`workspace/didChangeConfiguration` (live, no restart). Nested
`{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
objects pushed over `workspace/didChangeConfiguration` are flattened onto the
same `LspConfig` keys shown below.

### `initializationOptions` keys

| Key | Type | Default | Purpose |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | Master switch for refinement diagnostics. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Per-call deadline: 100 ms, 1 s, or the configured `verificationTimeout`. |
| `showCounterexamples` | bool | `true` | Include concrete counter-examples in diagnostics. |
| `maxCounterexampleTraces` | int | `5` | Cap on execution-trace steps in a counter-example. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Solver-agnostic verification strategy for cursor refinement validation (`"disabled"` disables worker queries and returns `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Per-query verification timeout for live cursor validation (also accepts alias `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Cache verification queries so unchanged refinements don't re-run. |
| `cacheTtlSeconds` | int | `300` | Cache entry TTL. |
| `cacheMaxEntries` | int | `1000` | Cache capacity. On downsize, oldest entries are evicted. |
| `cbgrEnableProfiling` | bool | `false` | Turn on CBGR runtime profiling instrumentation. |
| `cbgrShowOptimizationHints` | bool | `false` | Opt-in CBGR inlay hints (`0ns` / `~1.5ns` badges). |
| `verificationShowCostWarnings` | bool | `true` | Publish diagnostics when a function is slow to verify. |
| `verificationSlowThresholdMs` | int | `5000` | Threshold above which a function counts as "slow". |
| `lint.enabled` | bool | `true` | Run `verum lint` on saved documents during diagnostic publication (flat alias: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | Optional `--profile NAME` forwarded to `verum lint` (flat alias: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Explicit path to the `verum` binary for linting (`null` uses `PATH`; flat alias: `lintBinary`). |
| `fmt.enabled` | bool | `true` | Route `textDocument/formatting` through `verum fmt` (`false` falls back to in-LSP formatter; flat alias: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Explicit path to the `verum` binary for formatting (`null` uses `PATH`; flat alias: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Optional startup map from cog name to absolute source root directory for source libraries. |

The server applies these keys once at `initialize` time and re-applies
them every time it sees `workspace/didChangeConfiguration`. The cache
gets `resize`d in place — warm entries survive when the new capacity
allows. Note that `verum_lsp` reads its configuration from LSP
`initializationOptions` and `workspace/didChangeConfiguration`, not from a
`[lsp]` section in `verum.toml`.

### Editor-side overrides (VS Code)

The VS Code extension contributes these `verum.*` settings in `settings.json`
and forwards its server-facing keys on startup and on live configuration
changes:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="VS Code schema vs. full LSP initialization options"}
`verum.lsp.smtTimeout` is forwarded as `smtTimeout` (which `verum lsp` accepts
alongside `verificationTimeout`). The additional server-side keys
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*`, and
`libraryRoots` are accepted directly by `verum lsp` via LSP
`initializationOptions` (for example in Neovim or custom LSP clients) rather
than declared as settings in the VS Code extension manifest.
:::

### Custom `verum/*` JSON-RPC methods — architecture

The supported `verum/*` methods are listed under [Custom LSP extensions](#custom-lsp-extensions). Their call path is:

1. The client sends `verum/validateRefinement` (or similar) over the
   stdio / TCP / pipe transport.
2. The LSP router dispatches to the matching `handle_*` async
   method, registered through the standard custom-method chain.
3. Refinement handlers capture the open document and analyze that exact source.
   Validation sends SMT work to a dedicated `verum-smt-worker` thread. A response
   is refused if the document was changed, closed or reopened during analysis.
4. The worker thread exclusively owns the solver-adapter context; it returns
   `SmtCheckResult` through a `tokio.sync.oneshot`. Only `Send`
   types cross the await boundary.
5. `getEscapeAnalysis` and `getProfile` don't touch the SMT layer — they run in
   the handler's async context directly.

Complementary client-side surfaces:

- `verum.showEscapeAnalysis` (VS Code command) repositions the cursor
  and invokes `editor.action.showHover` — the hover bubble already
  contains the full CBGR markdown the server returned.
- Quick-fixes / promote-to-checked are also available through
  standard `textDocument/codeAction`, which the LSP already routes.
- The `verum profile` / `verum verify --profile` CLI commands remain
  the non-interactive entry points.

## Editor integration

### VS Code

Install [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) from the Marketplace or run the following command in a terminal. The extension requires VS Code 1.150 or later.

```bash
code --install-extension MaximSereda.verum-vscode
```

Features unique to the VS Code extension:

- Inline counter-example explorer.
- "Run test at cursor" code lens.
- Explicit cursor refinement validation with distinct inconclusive outcomes.

### Neovim (nvim-lspconfig)

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode)

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains IDEs

Install the **Verum** plugin from the marketplace. It registers a
native LSP client and exposes the Verum-specific quick-fixes in the
IntelliJ intention menu.

### Helix

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / any LSP-capable editor

Generic LSP setup: command `verum lsp`, root marker `verum.toml`,
filetype `.vr`.

## Custom LSP extensions

Beyond standard LSP 3.17, the Verum server routes these JSON-RPC methods:

| Method                       | Purpose                                                                                                     |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Return embedded standard-library source text for a `core.*` module URI (used for go-to-definition into stdlib). |
| `verum/validateRefinement`   | Validate the refinement at a cursor position; returns `{ status, valid, diagnostics, performance_ms }` with counter-examples and quick-fix edits. |
| `verum/promoteToChecked`     | Upgrade `&T` → `&checked T` with proof comment; returns the `TextEdit`s to apply.                           |
| `verum/inferRefinement`      | Infer the tightest refinement type for a symbol from its usages; returns `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis`    | CBGR escape-analysis report for the reference sigil under the cursor; returns `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile`           | Return the cached per-document compilation / CBGR profiling summary used by the dashboard webview.           |
| `verum/documentSnapshot`     | Return `verum-document-analysis/1` for an open document (source hash, version, diagnostics, declarations, contexts, mounts, dependency diagnostics). |
| `verum/documentEvidence`     | Return structured verification and analysis evidence for an open document snapshot.                          |
| `verum/projectSnapshot`      | Return `verum-project-analysis/1` across open documents and source dependencies (`coverage: "open-documents-and-source-dependencies"`), including import topology and library metadata. |
| `verum/checkSnapshot`        | Check an open document (warm path) or a transient alternate draft source while restoring the open buffer on return. |

These methods are registered through the LSP service's
custom-method chain. The SMT-adapter session driving the refinement
methods runs on a dedicated OS thread (`verum-smt-worker`)
isolated from the async runtime, so the futures that cross the
`Send` bound never capture non-`Send` adapter binding types.

## Analysis revisions and verification outcomes

`verum/documentSnapshot` accepts `{ textDocument: { uri }, version }` and returns
`verum-document-analysis/1`: the exact source hash, version, compiler diagnostics,
declaration ranges, context requirements and mounts. A mismatched version is
refused with `ContentModified`. `verum/documentEvidence` inspects structured
evidence for an open document snapshot, and `verum/checkSnapshot` checks either
the warm open buffer or a transient draft source while restoring the open
buffer on exit. `verum/projectSnapshot` returns `verum-project-analysis/1`
across open documents and source dependencies with
`coverage: "open-documents-and-source-dependencies"`; it is not a whole-project
proof. [Studio](./studio.md) and the [VS Code extension](./vscode-extension.md)
consume these shared projections.

The refinement methods use snake_case fields: `text_document`, `include_proof`,
`inferred_type` and `performance_ms`. The document must be open in the LSP session.
`verum/validateRefinement` reports one of:

| Status | Meaning |
|--------|---------|
| `valid` | The selected refinement obligation was discharged. |
| `invalid` | A counterexample was found for that obligation. |
| `unknown` | Validation was disabled, unsupported by the selected worker, timed out, or inconclusive. |
| `not_applicable` | No supported refinement obligation was found at the cursor. |

The compatibility field `valid` is true only for status `valid`. An absent
obligation, missing result or timeout must never be presented as a proof.
Validation caches are bound to source content, cursor position, mode and
configuration. Inconclusive results are not cached. Setting
`verificationEngine` to `"disabled"` yields `unknown` rather than claiming
validity. This cursor operation does not establish whole-function or
whole-project correctness; use the verification commands for those obligations.

## Performance

The language server combines three incremental mechanisms to keep editing
responsive on large workspaces:

- **Declaration-vs-body interface fingerprinting**: Each module computes a
  span-insensitive hash of its exported declarations separately from function
  bodies. Body-only edits in a dependency reuse cached type-check results for
  unchanged consumers and refresh definition spans in place without
  re-typechecking dependent modules; signature or export changes re-check
  affected consumers.
- **Lazy verification worker**: The dedicated background verification worker
  thread is spawned lazily on the first refinement-validation request rather
  than during server startup, keeping cold-start time low for ordinary editing.
  Refinement queries honor per-call deadlines and reuse cached results on
  identical source and settings; a deadline timeout never counts as a
  verification success.
- **Sharded `VRMETA2` `CoreMetadataIndex`**: Standard-library type metadata is
  loaded from a sharded `VRMETA2` sidecar that decodes only the module
  directory up front (zero-copy for embedded release metadata) and decodes
  individual stdlib module shards on demand as imports reference them.

## Logging and diagnostics

Because `stdout` and `stderr` carry the LSP JSON-RPC stream in stdio mode,
`verum lsp` appends server tracing logs to `/tmp/verum-lsp.log`:

```bash
tail -f /tmp/verum-lsp.log
```

You can also set the editor's LSP trace level to `"verbose"` to inspect the
JSON-RPC messages, request timing, cache hit rates, and verification worker
decisions directly in your editor's output panel.

## Robustness against adversarial input

The LSP runs in the editor's process or as a long-lived server
subprocess; a panic in any request handler kills the language-server
connection and forces a manual restart.  Verum's LSP holds a hard
**no-panic-on-any-input** contract: every entry point that ingests
arbitrary document text and a cursor position must terminate
without crashing, even on:

- **Multi-byte UTF-8 cursors** — combining accents (`U+0301`),
  4-byte supplementary-plane code points (`U+1F980`), CJK identifiers
  (`测试`, `函数`), Greek / Cyrillic / Hebrew / Arabic letters in identifier or
  comment position.  The cursor position transported by LSP can land
  inside a multi-byte sequence (UTF-16 ↔ UTF-8 column rounding);
  the server clamps to the nearest preceding char boundary
  rather than panicking on the slice.
- **Unbalanced delimiters** (e.g. `((((((`, `}}}}}}`,
  interleaved `({[<({[<({[<`).
- **Truncated tokens** — every keyword and structural form cut
  mid-word.
- **Pathological structural inputs** — 256-deep nested generics,
  1000-arm `match`, 1000-step method chain, 256-stacked `@inline`
  attributes, 64 KB single-line, 100K-blank-line documents.
- **Malformed escape sequences** in string and char literals,
  including unterminated forms.
- **NUL bytes** mid-source.

The server's UTF-8-safe text primitives live in
`verum_common::text_utf8` and are shared across LSP, REPL,
diagnostics, and the bytecode disassembler:

- `clamp_to_char_boundary(text, byte_offset)` — round a byte
  offset DOWN to the nearest preceding char boundary.
- `safe_prefix(text, byte_offset)` — UTF-8-safe `&text[..n]`
  replacement.
- `truncate_chars(text, max_chars)` — character-count truncation
  (for diagnostic preview snippets).
- `find_word_bounds(text, byte_offset, is_word_char)` — returns
  word start/end byte bounds at char boundaries; used by
  `prepare_rename`, `word_at_position`, `complete_at_position`.

Primitives are zero-allocation on the hot path, stdlib-only
(`is_char_boundary` / `char_indices`), and run in
`O(prefix-length)` — the same bound as the buggy ad-hoc code
they replace.

## See also

- **[CLI](/docs/tooling/cli)** — `verum lsp` subcommand.
- **[Studio](/docs/tooling/studio)** — graphical workspace using the same language service.
- **[REPL](/docs/tooling/repl)** — line-oriented interactive mode.
- **[Installation](/docs/getting-started/installation)** — editor
  setup.
