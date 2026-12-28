---
sidebar_position: 4
title: Verum Studio
description: A browser-based graphical workspace for local and remote-node Verum editing, interactive VBC debugging, Proof Infoview, CBGR promotion, checkpoints, and reviewed agent collaboration.
---

# Verum Studio

Verum Studio opens a workspace in your browser. Edit Verum source, run a
script, check a module, or check a theorem or finite function contract while keeping the source
and results visible together. For a visual tour with side-by-side Dark and Light
theme captures, see the **[Verum Studio overview](/studio)**.

<StudioShot view="workspace" hydrate="visible" />

## 5-minute Studio tour {#five-minute-studio-tour}

New to Verum Studio? Follow these five steps to go from launch to live debugging and proof inspection:

1. **Launch:** run `verum studio ./my-project` (or standalone `verum-studio --workspace ./my-project`) and open the tokenized `http://127.0.0.1:<port>/#<token>` URL printed to your terminal.
2. **Edit & check:** open any `.vr` file in the workspace tree; diagnostics, hover types, and completion run against the shared compiler and LSP index.
3. **Run or debug VBC:** trigger Run to stream stdout/stderr in the output panel, or set a gutter breakpoint and start the interactive VBC debugger to inspect frames and locals.
4. **Inspect proofs & CBGR:** place the cursor on a `theorem`, `requires`/`ensures` contract, or reference to view Proof Infoview obligations and CBGR tier promotion hints side by side.
5. **Checkpoint & review:** capture a workspace checkpoint before major refactors or reviewed agent edits, then diff or restore directly from the checkpoints pane.

## Start a workspace

Build the standalone Studio host and source proof worker from the Verum
repository:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Open the URL printed by the process. The URL contains the session
credential; keep it private. The editor assets are bundled, so editing and
local execution do not need a CDN or a running Node.js service. To host Studio
on a remote development, build, or GPU node, pass `--host` and `--port` (see
[Local and remote-node hosting](#local-and-remote-node-hosting) below).

Without a token, Studio shows a connection page. The workspace opens only after
the server accepts the credential; Escape does not bypass that step. The token
is stored in the current browser tab and checked on every API request. Rejected
session access locks the workspace again while preserving your editor draft.

CLI builds containing Studio also provide `verum studio [WORKSPACE]`, with
`verum playground` as an alias. Use `--codex` or `--agy` to select the local
provider executable and `--proof` to select the source proof worker. Studio
looks up the default executable names on `PATH`.

### Local and remote-node hosting {#local-and-remote-node-hosting}

Both `verum studio [WORKSPACE]` (alias `verum playground`) and standalone
`verum-studio` support single-host local sessions as well as hosting on remote
development, build, or GPU servers:

| CLI flag | Environment variable | Default | Purpose |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | Bind interface IP or hostname (`127.0.0.1`, `::1`, `0.0.0.0`, `::`, or a specific LAN / WireGuard / Tailscale IP). |
| `--port <PORT>` | — | `0` | Explicit TCP listen port for remote nodes, reverse proxies, or containers (`0` selects an available port). |
| `--public-origin <ORIGIN>` (repeatable) | `VERUM_STUDIO_PUBLIC_ORIGIN` (comma-separated) | *(none)* | Pin allowed `Host` and `Origin` headers behind an HTTPS reverse proxy (e.g. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(generated)* | Optional pre-shared session token (`>= 24` printable non-whitespace chars). When omitted, Studio generates a fresh 256-bit CSPRNG token on startup. |

By default, Studio binds to `127.0.0.1` with strict DNS-rebinding protection and
accepts both `127.0.0.1:<port>` and `localhost:<port>`, which works directly
over SSH port forwarding.

**1. SSH port forwarding (default loopback bind):**

```bash
# On the remote node
verum studio /srv/project --port 7788

# On your local machine
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Open the printed `http://127.0.0.1:7788/...` (or `http://localhost:7788/...`) URL
in your local browser.

**2. Direct WireGuard or Tailscale interface bind:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

When bound to a specific non-loopback IP without `--public-origin`, Studio pins
`Host` to that interface and requires browser `Origin` headers to match the same
host and port.

**3. HTTPS reverse proxy (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio pins both `Host` and `Origin` to the declared public origins and sends
`X-Accel-Buffering: no` automatically on its Server-Sent Events stream
(`GET /events`) so reverse proxies deliver live updates without buffering.

**4. Wildcard interface bind (`0.0.0.0` or `::`) for containers or remote nodes:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

When bound to a wildcard address without `--public-origin`, Studio accepts any
syntactically valid `Host` header provided the browser `Origin` matches the same
host and port. Add `--public-origin` whenever you want to restrict `Host` and
`Origin` to specific public endpoints. On startup, Studio prints the tokenized
access URL (`http://<bind>/#<token>`, or `<public-origin>/#<token>` alongside
`Listening on: http://<bind>`) and emits a remote-mode transport reminder when
bound beyond loopback.

:::caution{title="Security and execution boundaries"}
Constant-time Bearer token authentication is mandatory on every `/api` and
`/events` request, and cross-origin CSRF requests are rejected. Studio speaks
plain HTTP on its bound listener: always terminate transport encryption through
an HTTPS reverse proxy, WireGuard, Tailscale, or an SSH tunnel when exposing
Studio beyond loopback. Submitted programs execute with the remote host
account's operating-system permissions—open and execute only code you trust.
The outer wall-time and output budgets are resource limits, not an
operating-system sandbox. Multi-user collaborative editing is not supported.
:::

## Arrange your workspace

The arrows in panel headers collapse Explorer and Collaborator into narrow
rails with file and agent status, and Results into a summary strip. Select a
rail or the Results arrow to restore it. Drag a divider to resize a panel;
with the divider focused, use the arrow keys, Home or End, or Enter to collapse.
Panel sizes and collapse preferences are saved in this browser.
The header provides the command palette, panel toggles, theme switching and Settings.
Hover an action icon or focus it with the keyboard to see its label. The theme
button cycles through System, Light and Dark directly; System follows your
operating-system preference.

Studio preserves space for the editor as the window narrows. Expanding a side
panel gives it priority when both side panels cannot fit. On small screens,
use the bottom navigation to switch panes. In short windows, expanding Results
uses the central area; collapsing it returns to the editor. Scrollbars remain
subtle at rest and appear during interaction.

The editor supports a **multi-tab bar** for keeping several workspace files open
simultaneously, along with **font size** and **programming ligature** controls
in **Settings** (saved per browser alongside panel layout and theme choices).

## Keyboard commands

<StudioShot view="commands" hydrate="visible" />

Open the **Command palette** with Command/Ctrl + Shift + P or its header icon.
Search by translated command name or stable command identifier, use Up/Down to
select, and Enter to execute. Escape closes the palette and restores focus.
Unavailable commands remain visible but cannot execute. Palette commands and
toolbar buttons use the same actions and availability checks.

| Action | Default shortcut |
| --- | --- |
| Command palette | Command/Ctrl + Shift + P |
| Keyboard shortcuts | F1 |
| Settings | Command/Ctrl + Comma |
| Find a project file | Command/Ctrl + P |
| Toggle Explorer | Command/Ctrl + B |
| Toggle Collaborator | Command/Ctrl + Shift + B |
| Toggle Results | Command/Ctrl + J |
| Focus editor / collaborator / results | Alt + 1 / 2 / 3 |
| Save source | Command/Ctrl + S |
| Run source, with the editor focused | Command/Ctrl + Enter |
| Check module, with the editor focused | Command/Ctrl + Shift + Enter |
| Check a declaration, with the editor focused | Alt + Shift + Enter |
| Find in source | Command/Ctrl + F |
| Workspace Search | Command/Ctrl + Shift + F |
| Go to line | Alt + G |
| Go to definition | F12 |
| Peek definition | Alt + F12 |
| Go to implementation | Alt + Shift + F12 |
| Find all references | Shift + F12 |
| Document symbols / Workspace symbols | Command/Ctrl + Shift + O / Alt + Shift + O |
| Call hierarchy | Alt + Shift + H |
| Show type and documentation | Command/Ctrl + Shift + Space |
| Navigate back / forward | Ctrl + F12 / Ctrl + Shift + F12 |
| Next / previous diagnostic in the editor | F8 / Shift + F8 |
| Rename symbol across files | F2 |
| Format document | Alt + Shift + F |
| Request completion | Ctrl + Space |
| Toggle breakpoint | F9 |
| Debugger continue / step over / step into / step out / stop | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Open Proof Infoview & CBGR Heatmap | Alt + Shift + P |
| Inspect CBGR escape analysis | Alt + Shift + E |
| Promote safe CBGR reference (`&T` → `&checked T`) | Alt + Shift + C |
| Send agent message, with the composer focused | Command/Ctrl + Enter |

**Show type and documentation** opens the same LSP hover used by the mouse,
including formatted signatures and documentation. Press Escape
to dismiss it. Moving the cursor or editing the document closes the keyboard
popup. The command is also available in the palette and can be remapped.

**Format document** uses the shared Verum LSP formatting operation and the
configured Verum executable. It edits the current buffer without saving and
creates one undo step. If the document changes while formatting, Studio rejects
the stale result. Invalid ranges, overlapping edits and edits that split a
Unicode character are rejected before any change is applied. The formatter keeps
comments attached to the same code tokens and preserves literal spelling.
Import sorting is skipped in files containing comments or multiline tokens.
A formatter failure reports its cause and leaves the buffer unchanged.

Open **Settings → Keyboard shortcuts** or press F1 to search, edit or reset
bindings. Enter a combination such as `Mod+Shift+K` or `F6`, then press Enter
in that field or select its Apply icon. `Mod` follows the platform: Command on
macOS and Ctrl elsewhere. `Ctrl` and `Meta` select explicit modifiers;
`Alt` and `Shift` can qualify a key. Punctuation uses physical key names such
as `Slash` or `Comma`. Bindings follow key positions across keyboard layouts.
An empty binding disables the shortcut; reset restores its default. Original
Studio combinations remain reserved after remapping so they do not unexpectedly
invoke a browser action such as Save Page.

Conflicting Studio bindings in overlapping contexts are rejected. The editor
and agent composer can share a shortcut because their input contexts are
separate. Core editor commands, including undo, redo, search and completion,
participate in this registry; their previous bindings stop dispatching after
remapping. Native text selection, cursor movement and the remaining editor
editing shortcuts continue to work. Custom bindings take precedence over those
editor defaults. Browser and operating-system reservations can still prevent
some combinations from reaching the page.

Preferences are stored in this browser. Tooltips and accessibility shortcut
hints reflect the active bindings. Dialogs and input-method composition suspend
workspace dispatch. Tab moves between controls; use arrows in the file tree,
result tabs and focused dividers. Escape followed by Tab lets you leave the
editor without inserting indentation. Local tree and palette controls also
respect input-method composition and exact key modifiers. Holding Enter does
not repeatedly open files or execute palette commands; arrow navigation can
repeat. In the tree, Alt + Enter opens a changed file's review and does nothing
for an unchanged file.

## Navigate a project and review changes

Source navigation keeps file locations and selections for this session. Use the
Back/Forward icons or their keyboard commands to return from definitions,
diagnostics and architecture links. Edits remap locations within the current
buffer. Cancelling a file switch preserves the draft and the history destination.
If a saved file changed externally, Studio opens the current source and reports
that it did not restore the obsolete selection. These commands can be remapped
in **Settings → Keyboard shortcuts**.

Explorer loads directories when you expand them and supports workspace file
management (**create**, **rename**, and **delete** files and folders, with
confirmation and path-safety validation). Closed subtrees do not require
an initial recursive scan. Folder expansion is remembered per workspace. Use
arrow keys to navigate, Left/Right to collapse or expand, Enter to open a file,
and Home/End to reach the first or last visible entry. Typing a filename prefix
moves focus within the visible tree. **Collapse folders** restores the root view.

The file filter searches paths across the project, including closed folders.
After Command/Ctrl + P, type a path and press Enter to open the first matching
file. Down/Up moves focus to the first/last visible tree entry for further
keyboard navigation. Results retain their folder hierarchy. Search stops after 200 matches or 50,000
visited entries and reports truncation; refine the query to narrow the result.
A single directory can contain at most 10,000 exposed entries. Hidden paths,
symlinks, `target`, `node_modules` and `llvm` are excluded from navigation.

**Changes** filters the tree to Git changes, including deleted and untracked
files. Folder counts summarize changed descendants. Two-character badges retain
Git's index and working-tree status separately: `M` means modified, `A` added,
`D` deleted, `R` renamed and `??` untracked; a dot means unchanged on that side.
Conflict states remain visible. The footer distinguishes a Git branch, a
workspace without Git and unavailable Git inspection.

Select a change badge or press Alt+Enter on a changed file to review it.
**Staged** compares the index with HEAD; **Working tree** compares saved files
with the index. An untracked file shows its complete saved text. Unsaved editor
drafts have a separate dot and are not part of either Git comparison. From the
changes view, Studio supports **staging** (`workspace.git_stage`),
**unstaging** (`workspace.git_unstage`), and **committing**
(`workspace.git_commit`) reviewed changes directly; destructive reset and
discard operations remain outside Studio.
Status refreshes automatically via live workspace events while the page is
visible; **Refresh files** requests an immediate update.
Refresh preserves existing file rows, keyboard focus and change-review buttons.
If a focused file disappears, focus moves to a surviving parent or neighboring
row; an empty tree returns focus to the file filter.
Git status and patches describe their read time, not an atomic repository snapshot.

### Checkpoints and workspace search {#checkpoints-and-workspace-search}

**Workspace Search** (`Command/Ctrl + Shift + F`) opens a dockable search pane
for searching across saved workspace files with regular-expression matching,
whole-word matching, case-sensitivity toggles, and include/exclude path
filters. Selecting a match jumps directly to the file and line.

**Checkpoints** snapshot workspace file state under
`.verum-studio/checkpoints/` so you can experiment safely before broad edits or
refactors:

- `checkpoint.create` captures a named snapshot of tracked workspace files.
- `checkpoint.list` browses retained checkpoints with timestamps and file counts.
- `checkpoint.diff` displays a live unified diff preview between a checkpoint and the current workspace.
- `checkpoint.restore` rolls files back to the checkpoint and reloads affected open editor tabs cleanly.

Multi-file edits (such as cross-file `F2` rename and verified agent edit sets)
create an automatic pre-apply checkpoint before writing changes to disk.

Studio also maintains a filesystem watcher connected to the language server
(`didChangeWatchedFiles`) and pushes live diagnostics, watcher events, Git
updates, and debug/test notifications to connected tabs over an authenticated
Server-Sent Events stream (`GET /events`).

The reviewed agent tools `verum_files` and `verum_changes` use these same directory,
path-search and Git services. Filesystem discovery does not establish compiler
analysis or proof coverage. Verum source proposals retain their source-only
capability and revision check.

Opening, reloading or creating a document checks that the current draft has
not changed while a read or confirmation was pending. If you keep typing,
Studio keeps that draft and announces that the transition must be retried.
Saving a draft also preserves edits made while the save request is in flight.

## Review project lint

<StudioShot view="diagnostics" hydrate="visible" />

Open **Results → Diagnostics** and select **Project lint**. Studio scans saved
Verum sources across the workspace and applies the lint configuration of each
package. Search by file path, rule, message or suggestion. Choose a severity
to narrow the results. The tab shows the matching count and total when a
filter is active. The summary also shows how many matches are on screen and
how many files the parser accepted. Select a finding to open its source
location.

Use double quotes to search for an exact phrase within one field. You can
combine a phrase with separate words. For example, `main.vr "unused import"`
matches the path and the phrase in the same finding. Matching ignores case.
An opening quote groups the rest of the text while you type.

Press **Enter** in the project search field to open the first displayed
finding. **Shift + Enter** opens the last displayed finding. Choose **Show
more findings** to include the next group in keyboard navigation.

Use **Copy visible diagnostics** beside the project filters to copy the
displayed findings in order. **Show more findings** adds the next matches
to the report. Each entry includes the severity, rule, workspace-relative
path and message, plus the one-based line and column and **Suggested action**
when available. The report excludes edit payloads, source hashes and
unsaved changes. Refresh the inspection after changing saved sources.

Expand **Files that could not be parsed** to open any affected file, even
when its findings are filtered out or on a later page. If a file failed to
parse and the report has no parser diagnostic for it, Studio counts one
error for that file. Rules that scan text can still report other findings.

**Suggested action** shows the linter’s advice below the message. When the
linter also supplies edits, choose **Review suggested edit** to inspect the
exact text the rule would change. **Apply to editor** creates a single
undoable edit. Save the file when the change is ready. If the source changed
after inspection, refresh the report before applying the edit.

The command palette exposes **Inspect project with linter**. Agents use
`verum_lint` and command-line clients use `verum lint --inspect`. Each report
includes the source SHA-256 and UTF-16 edit ranges for each affected file.
In the JSON report, the optional `finding.suggestion` field holds plain text.
A finding can have a suggestion with no machine-applicable edits. The
language server includes the suggestion on a separate line of the diagnostic
message.

### Native Test Runner {#native-test-runner}

Studio integrates a **Native Test Runner** in the Results pane for discovering
and running `@test` suites across the workspace without leaving the editor.
Filter tests by name or module, inspect pass/fail/skipped status and failure
diagnostics per test, and jump directly to failing assertions. Agents invoke
the same runner through `verum_test`.

## Choose an interface language

Open **Settings** to choose English or Russian and inspect the workspace path,
server address and connection state.
Studio initially follows a supported browser language and remembers an explicit
choice. Switching updates the interface, accessibility labels and editor search
without reloading the workspace or discarding drafts, undo history or active
operations. Source code, compiler diagnostics, proof reports and agent responses
retain their original text.

## Inspect a standard library build

In **Settings → Standard library report**, choose a local build log with a
single `[stdlib-unavailable]` line or a JSON file containing the report from
that line. The browser reads the selected file locally. The totals describe
the build that produced the report. An empty list leaves runtime behavior
untested.

Filter by any part of a module, function or operation name. Search ignores
letter case. Matching groups expand and the filtered count appears separately
from the build totals. Each entry gives the byte offset in the module source
used for that build. **Clear filter** restores the previous groups. Choosing
another current report clears the search.

To compare builds, choose the older file under **Previous report (optional)**.
Studio lists which operations appeared, which disappeared and which remain.
It groups repeated calls by module, function and operation. Moving a call
to a different byte offset leaves its count unchanged.

The comparison covers both full reports. The search field filters the
current report only. Choose **Remove previous report** to return to a single
build. A call can disappear when a module leaves the build, so use a separate
runtime test to confirm that a feature works.

## Explore a script

The starter experiment is a complete Verum script:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Choose **Run** to execute it through the CLI's stdin scripting entry.
The output is `42`. The submitted buffer is executed even if it has not
been saved. Script mode uses the same language and standard-library
implementation as the CLI; Studio does not translate experiments into
another language.

Open **Execution options** to select **Source mode**, the wall-time budget and
script permissions. **Source declarations** preserves module syntax and recognizes
a script header. **Script entry** explicitly permits top-level statements in the
current document. This choice applies to editor analysis, Run and Check together;
it does not change how imported files are parsed. The selection lasts for the
current browser tab. Use the script header when the intent must travel with the
file. Proof operations require **Source declarations**.

 **Source / CLI defaults** preserves the CLI's frontmatter policy; without
an explicit policy, execution can be unrestricted. **Deny all grants** passes
`--deny-all`, clearing grants including those in frontmatter. **Allow all grants**
passes `--allow-all`. These are interpreter policy controls, not operating-system
isolation: coverage depends on the runtime operation and does not confine every
FFI or nested execution path. Execute trusted code only.

**Inspect run plan** shows the source hash, executable, budget and selected mode
without starting a process. Editing the source or execution settings invalidates
the displayed plan. Each run retains the same contract in its receipt; an older
receipt without a recorded permission mode is shown as **Not recorded**. Module
and proof checks reject script permission overrides rather than silently ignoring
them. Agent tools use the same planner and launcher: `verum_plan` inspects a
request, while execution still follows the existing human review flow.

**Check module** runs `verum check` on a source snapshot. Use it for module
source, such as:

```verum
fn main() {
    print(42);
}
```

The script header selects script parsing for the CLI, LSP and Studio. Bare
top-level statements require **Script entry** in Studio. Switching the mode
invalidates analysis and plans even when the source bytes are unchanged.
Receipts record the mode: a different mode, or an older receipt without a
recorded mode, cannot be presented as evidence for the current document.

Studio serializes its own saves and compares the disk revision with the
revision you opened before replacing a file. A detected external edit
refuses the save and leaves your draft available for review. This is
optimistic conflict detection: an independent writer can still race the
filesystem replacement. Avoid simultaneous writes while applying changes.
The editor also opens and saves regular UTF-8 project text files up to 512 KiB.
Run, Check and Prove apply to `.vr` sources; supporting text uses plain-text
editing without Verum diagnostics. Hidden paths, parent traversal, binary
content and symlinks are refused.

## Interactive VBC debugger {#interactive-vbc-debugger}

Studio includes an integrated **VBC Tier-0 interactive debugger** for stepping
through Verum programs directly from the editor:

- **Breakpoints**: Click the editor gutter or press **F9** to toggle breakpoints on executable lines.
- **Execution control**: Start or continue with **F5**, step over with **F10**, step into with **F11**, step out with **Shift + F11**, stop with **Shift + F5**, or pause a running session (`debug.pause`).
- **Call stack, variables, and registers**: Inspect active stack frames, local bindings, and VBC registers at each stop. CBGR references render inline **CBGR reference pills** showing tier (`&T`, `&checked T`, `&unsafe T`), reference kind, generation, epoch, capabilities, and liveness state.
- **Console & expression evaluator**: Inspect captured `stdout` and `stderr` output live alongside the **expression evaluator** (`debug.evaluate`) for querying values in the active frame.
- **CBGR telemetry counters**: Track live CBGR check counts, tier breakdown, and failure counts in the debugger telemetry bar during execution.

## Inspect runtime diagnostics

Choose **Run with runtime diagnostics** in the command palette, or enable
**Record runtime diagnostics** in Execution options. The command can have
its own binding in Keyboard shortcuts. The reviewed agent tool `verum_run`
accepts the same `runtime_diagnostics: true` option and returns the same receipt.
Use a Verum executable that supports `--runtime-report`.

**Method dispatch measurements** records executed VBC `CallM` dispatches in this
interpreter. Each row identifies the module instance, caller, bytecode position,
method selector and outcome, with a call count and total/maximum handler time in
nanoseconds. Rows are sorted by total handler time. This is time inside the
method-dispatch handler: a call that enters another function's frame does not
include that function's later execution. Synchronous nested calls can overlap,
so adding all rows does not give total program time. The bounded capture retains
up to 64 distinct site/outcome rows and reports dropped calls explicitly.
Statically resolved calls and other instructions are not counted as `CallM`.

The operation retains a bounded report of CBGR errors returned by that
interpreter's table dispatcher. Inspect the failure kind, register or opaque
address, generation or epoch values when available, function and bytecode
location. Counters remain decimal strings so JSON readers do not round them.
The report states whether CBGR checks were enabled when capture started.
At most 256 dispatch observations are retained; a full capture reports dropped
observations explicitly. One failure can appear at several call boundaries.

**Task queue** shows a snapshot of up to 64 recent cooperative tasks, including
tasks whose handles were discarded. Each row retains its task ID, current
scheduler status and the actual entry function when a frame was entered.
Failed tasks show the same recorded interpreter error that an awaiting caller
receives. Error text is limited to 2048 UTF-8 bytes; truncation and omitted
older tasks are explicit. A completed task may return an application error
value. Completion does not establish correctness.

The snapshot is collected when the CLI run finishes; it is not live telemetry
from a running server. Nursery jobs and native worker threads are outside this
capture. An older executable may omit task observations entirely; absence does
not mean that zero tasks ran. Capture does not change scheduling, propagate a
detached failure into the parent, or shorten task-handle lifetimes.

The serialized JSON report has a shared **1 MiB** limit. JSON escaping counts
against that limit. If necessary, export removes whole observations and reports
separate counts for omitted CBGR records, method sites and task outcomes. These
are additional to the capture's dropped-call and older-task counts. Retained
errors and measurements are not rewritten to fit. Source and run identity stay
intact. CBGR and method records retain their original prefix; task records retain
the most recent entries. Empty sections with omissions do not establish that no
failures occurred.

The `verum.runtime-report/2` envelope requires `export_loss` accounting, including
zero counts. Studio also reads version 1 reports, whose absent export accounting
does not establish a byte-budget guarantee. Consumers that only understand
version 1 must reject version 2 instead of silently ignoring its loss metadata.

The report must match both the operation ID and submitted source hash.
Missing, malformed or mismatched reports remain unavailable. They cannot turn
into an empty successful capture. These are diagnostic records from a trusted
local process, not tamper-resistant certificates for hostile programs.

**Reveal source line** opens the recorded workspace file when an exact source-map
entry identifies it. Studio checks the source revision before selecting the
line and accounts for the CLI's synthetic script header. For dependencies and
cached bytecode without a matching source map, the report shows bytecode
locations.

This capture does not trace allocation lifetimes, successful reference checks,
other interpreter instances, or native/AOT execution. An empty CBGR capture
without capture or export omissions means no covered CBGR error was observed;
it is not a proof of memory safety.

## Inspect proof evidence

<StudioShot view="proof" hydrate="visible" />

Open the identity example. In **Execution options**, select **Logical theorem**
under **Proof scope**, select `identity` under **Proof declaration**, and choose
**Check a declaration**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

The source worker checks this declaration using the explicit
[`verum-source-pi-id/1` logical profile](./native-proof-replay.md).
The declaration selector comes from the current compiler analysis. It offers
logical theorems, lemmas and corollaries for the logical scope, and functions
with postconditions for the finite scope. Axioms and ambiguous duplicate names
are not offered. Discovery does not imply that a declaration is supported or
proved; the selected verifier checks it independently.

Studio remembers the proof scope and selection separately for each document
within the connected session. A single unambiguous target is selected on first
use. Editing invalidates proof actions until fresh analysis arrives. Removing
or renaming a selected declaration requires choosing a current target; Studio
does not substitute another declaration. Locking the session clears selections.

Changing the proof term from `x` to `A` produces a rejection. This is a
logical proof judgment; it does not establish runtime implementation
correspondence or empirical usefulness.

To check an ordinary function body and its contracts, select **Finite function
contract** and select the function. The
[finite source profile](./native-proof-replay.md#finite-source-function-contracts)
checks Boolean and fieldless-variant functions, including guarded calls to
contracted helpers. A successful result lists the checked function contracts
and call obligations with their owners and callees. Expand **Full checker
report** to inspect the exact source ranges and proof bundle.

For a finite contract, enable **Check for admissible inputs** to request a separate proof that some arguments satisfy `requires`. If the domain is empty, Studio marks this check as failed even when the implication is valid. Run the check again to confirm a saved result.

Use **Reveal proof location** beside a declaration, obligation or located
diagnostic to select its exact source. Call obligations reveal the call site;
function contracts reveal their declaration. Navigation can reopen the recorded file. Studio verifies the source and range
hashes, preserves Unicode character boundaries and checks the editor revision
again before moving the selection.

Each result records its selected profile, declaration and source revision.
Editing the buffer marks an older result as belonging to a different revision.
Studio validates the worker response against that request, the current source
elaborator and native checker identities, and complete, consistent native
evidence. Declaration and dependency ranges must hash to the captured source;
call ranges must lie inside their captured owning declaration and refer to a
captured callee. A zero exit code or a `verified` status field alone is insufficient.
A retained success that lacks this binding, including evidence from another
checker version, becomes inconclusive when restored. The configured worker and
local evidence storage remain trusted; these consistency checks are not digital
signatures or an independent proof of the worker's implementation.

Unsupported source constructs remain distinct from rejected contracts. A worker
crash, mismatched or missing report is inconclusive; exhausting a resource limit
is not a rejected theorem. Proof artifacts have the source worker's output
budget, separate from ordinary process text, so complete checked bundles are
not truncated to the console stream limit. Studio decodes worker reports
(`SourceReport::decode_for`) and persisted proof job receipts
(`decode_bounded_json` with `RECEIPT_JSON_NESTING_LIMIT` and `AdmissionLimits`
structural budgets) through a bounded iterative JSON envelope check on ordinary
stacks, so deep proof reports exceeding 128 JSON containers validate cleanly
both live and across restart reloads.

### Proof Infoview and CBGR heatmap {#proof-infoview-and-cbgr-heatmap}

Alongside source-bound replay, Studio provides two live formal-methods panels
driven by compiler analysis:

- **Interactive Proof Infoview** (**Alt + Shift + P**): Follows the cursor inside
  theorems, lemmas, and contracted functions to display open proof goals,
  hypotheses, and solver-agnostic tactic suggestions. An inline **tactic try
  REPL** lets you test candidate tactics against the current goal without
  modifying the buffer, while honesty banners surface any **transitive axiom**
  or **unproved-dependency** warnings (`admit` / `sorry` / unverified callees)
  affecting the declaration.
- **CBGR Escape Analysis & Reference Heatmap** (**Alt + Shift + E** for escape analysis; **Alt + Shift + P** for the Proof Infoview & CBGR Heatmap): Overlays escape-analysis
  tiers directly in the editor so you can distinguish default `&T` (Tier 0),
  compiler-proven `&checked T` (Tier 1), and `&unsafe T` (Tier 2) references at
  a glance. For references proved escape-safe by the compiler, press
  **Alt + Shift + C** (or use the inline code action) for one-click safe
  promotion from `&T` to `&checked T`.

## Work with an agent

In Collaborator, choose a provider, then **Connect**. Codex uses a local
Codex CLI with app-server v2 and dynamic tools. Antigravity uses a local
`agy` CLI that supports the Agent Client Protocol (ACP) through `agy acp`.
Connecting checks the protocol and the saved provider session. **Sign in** uses the provider's own account
flow, ChatGPT for Codex or Google for Antigravity. Studio keeps a separate
profile for each provider in the operating system's local application-data
directory under `VerumStudio`. Account access and subscription limits apply.

Antigravity receives the text you send and uses the account's default model.
It runs in a private working directory. Studio checks the profile's tool
restrictions before forwarding a prompt. A leading `/` invokes the CLI's command
syntax, so Studio rejects that input in a text conversation.

Choose a role before sending the first message. A Codex **Author** receives
the selected editor buffer, including unsaved edits, and its saved revision.
It can propose a source replacement or request a Verum run, check or proof.
Review the exact proposal before accepting it. A replacement requires the
expected disk revision.

For `verum_run`, `verum_check` and `verum_proof`, the host builds the plan
from the exact request awaiting approval in the author's active turn. Expand
**Inspect exact source** to read the submitted text. Review its path and
SHA-256, the executable, parsing mode and time limit. Runs also show the
script permission mode and runtime diagnostics setting. Proof checks show
the declaration and proof profile. The preview leaves the request pending.
If it fails, **Decline** is the only available action.
When the operation finishes, its tool response includes the full receipt and
reports success only for the `succeeded` status. Read the checker report
for a proof judgment. The receipt records the connection, conversation and
turn, plus the host-issued `review_id` for the approved request. Select
**Open operation receipt** on the completed request to see its receipt in
**Results**. Attaching the operation to an evidence packet includes these
identifiers as recorded. For older agent receipts without a review ID, the turn is the
most specific identifier available.

Use a Codex **Reviewer** for a fresh assessment. Give it the question, expected
behavior and any run IDs it should inspect. Studio sends the selected path and
saved revision with the task. The reviewer can inspect the saved code, Git
changes, compiler diagnostics, definitions and retained operation receipts.
The host restricts this role to reviewed reads throughout the conversation.
To run an independent review while the author works, choose **New conversation**,
select **Reviewer**, and send the review question. Use the **Conversation**
selector or the **Switch conversation** keyboard command to move between them.
Each conversation keeps its own draft, transcript and event history.
A background review request appears in the collaborator panel. Switch to its
conversation to inspect and approve it. **Stop** interrupts the selected turn.
These conversations belong to the current browser tab and provider session.

Use **Forward message…** on a completed agent reply to share it with another
conversation. Choose the recipient and review the exact text. Studio identifies
both sender and recipient by provider connection and conversation ID, selects
the reply by its event sequence number and checks the SHA-256 of its UTF-8
text. **Send to inbox** stores the approved message in the project's mailbox.
Open **Shared messages** to read the delivered text. **Entire project**
lets the operator find a transfer after its original provider session
has ended. Delivery leaves the recipient's next turn up to the operator.

A Codex author can propose a transfer with `verum_handoff`. The operator
reviews the same message before delivery. A Codex author or reviewer can
request `verum_inbox` to read its own mailbox. For an Antigravity conversation,
open **Shared messages** and insert the received quote into the draft before
sending it.

Expand **Action order** in Collaborator to inspect the selected conversation.
The host follows each review ID across interleaved calls. It checks that
approval precedes dispatch and that the outcome belongs to the same tool,
turn and review. Declining a request ends it before dispatch. A **checked**
sequence can include a failed call or a refusal before dispatch. The host
retains up to 128 steps per conversation. **Incomplete** identifies a pending
decision, an unfinished call, omitted steps or a completed execution missing
its receipt or review identity. **Violation** identifies the first conflicting
observation.

Codex authors and reviewers can request `verum_action_sequence` without arguments
to inspect their own conversation. The returned snapshot excludes that
in-progress read and names its review ID in `inspecting_review`. The
operator's panel includes the read in the conversation's action order.

From the architecture view, choose **Inspect document evidence** or the
evidence button beside a declaration. The packet shows the exact source
revision, compiler analysis scope, document diagnostic count and the selected
declaration's contracts or fields. Expand **Machine-readable evidence** to
inspect the full packet, or use **Copy packet** to hand it to a reviewer.

The reviewed `verum_evidence` tool accepts a workspace path and
`expected_source_hash`. Use the declaration ID and project revision from
`verum_analyze` to pin the same selection. An optional `operation_id` attaches
a retained operation to its exact input document. To attach it to a particular
declaration, the checker report must also identify that declaration by name,
UTF-8 byte range and digest. A run's project revision is not recorded.
The packet reports the compiler's project revision separately. Use
**Inspect operation evidence** in Results when the editor matches the
operation's input.

For example, ask the reviewer to inspect a run with `verum_receipt`. Supply
the exact run ID and, when evaluating a specific source, its
`expected_source_hash`. A mismatched hash is refused. A successful script
execution establishes an observed result for that invocation. For a theorem,
inspect the declaration, proof profile and checker result. For a claim about
native execution, inspect the additional evidence linking the model to that
implementation.

### Synchronous verify gate and agent toolset {#synchronous-verify-gate-and-agent-toolset}

Before an agent's proposed edit set is presented for acceptance, Studio runs a
**synchronous verify gate** over the candidate revision and flags policy and
architectural violations directly on the proposal:

- **Architecture-rule honesty (`ARH-001`..`ARH-009`)** and **ATS-V anti-pattern
  checks (`ATS-V-AP-043`)** guarding against vacuous contracts, silent axiom or
  `admit` leaks, and broken architectural boundaries.
- **CBGR regression checks (`CBGR-REG-001`, `CBGR-REG-002`)** detecting
  unintended Tier-1 to Tier-0 reference downgrades or unchecked unsafe
  introductions.
- **Capability escalation checks (`CAP-ESC-001`)** flagging newly added `using`
  context capabilities that widen a declaration's authority.

In addition to `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`,
`verum_run`, `verum_check`, `verum_proof`, `verum_analyze`, `verum_project`,
`verum_format`, `verum_evidence`, `verum_receipt`, `verum_handoff`,
`verum_inbox`, and `verum_action_sequence`, Studio exposes the following
reviewed agent tools:

| Tool | Purpose |
| --- | --- |
| `verum_test` | Run the workspace Native Test Runner with optional name/module filters and return structured pass/fail diagnostics. |
| `verum_grep` | Search saved workspace files with regex, whole-word, case, and path filters. |
| `verum_cbgr` | Inspect CBGR escape-analysis tiers and safe `&T` → `&checked T` promotion candidates for a file. |
| `verum_proof_view` | Query the Proof Infoview goal state, hypotheses, tactic suggestions, and transitive axiom/unproved-dependency warnings at a cursor position. |
| `verum_verify_proposal` | Run the synchronous verify gate (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) against a candidate edit set before review. |
| `verum_explain` | Look up structured explanations and remediation guidance for compiler, linter, and verification diagnostic codes. |

The local clients use the documented provider protocols.
[Codex app-server authentication and tools](https://learn.chatgpt.com/docs/app-server) ·
[Antigravity CLI and ACP](https://antigravity.google/docs/cli/acp).
Claude subscription integration is not provided: the
[Claude Agent SDK documentation](https://code.claude.com/docs/en/agent-sdk/overview)
requires Anthropic approval for third-party products offering Claude
subscription login. Studio does not substitute an API-key flow for that
requirement.

## Keep an experiment inspectable

Studio retains each submitted source and execution receipt under
`.verum-studio/runs/` in the workspace. A receipt records the operation,
source hash, executable path, time budget, output, exit information, and
proof report when available. Recent results are restored after a restart;
a run interrupted by shutdown is inconclusive.

This binds the result to the entry source, not to a frozen copy of all
project dependencies, the compiler binary, or the operating system.
Imported files can change independently. Preserve those artifacts separately
when a reproducible whole-project claim requires them.

At most two operations run concurrently. Each output stream is bounded;
the outer wall-time limit is configurable up to five minutes. Cancellation
terminates the child process; on Unix it also terminates its process group.
The proof worker additionally enforces its own admission and process limits.
These bounds do not prove that every internal arithmetic operation is
interruptible or charged to a semantic work budget.

## Inspect language analysis and project structure

<StudioShot view="architecture" hydrate="visible" />

Studio runs the same LSP service used by `verum lsp` on a dedicated analysis
worker with **priority fast/slow queues**: interactive queries (hover,
completion, signature help, navigation, and semantic tokens) stay responsive on
the fast lane while full workspace checks and verification run on the slow lane,
and a filesystem watcher propagates external file changes via
`didChangeWatchedFiles`. Diagnostics refer to the current buffer, including
unsaved edits.

In the editor, the language server drives **semantic token highlighting**
(visually distinguishing `&checked`, `&unsafe`, `deprecated`, and `async`
symbols), **LSP code folding**, **Signature Help** with live `activeParameter`
tracking, **Inlay Hints** (inferred types and parameter names), **Call
Hierarchy** (**Alt + Shift + H**), **Type Hierarchy**, **Go to Type
Definition**, **Go to Implementation** (**Alt + Shift + F12**; **Alt + F12**
opens **Peek Definition**), **Document and
Workspace Symbols** (**Command/Ctrl + Shift + O** / **Alt + Shift + O**), and
**Find All References** (**Shift + F12**).
Select the analysis indicator in the editor status bar to open **Diagnostics**.
Diagnostics from an imported declaration show the dependency file and its own
source range. They do not underline text in the importing file. Selecting one
opens the dependency and checks its source hash and project revision before
selecting the range; changed sources require fresh analysis.

In **Current file**, search by diagnostic code, message or path. The search
includes compiler notes and related locations. Enter several words to require
all of them, in any order. As in project lint, double quotes keep a phrase
together. For example, `E400 "type mismatch"` requires both the code and the
phrase. Choose a severity to narrow the results further.
The tab count shows matching findings and the total, including dependencies.

In the diagnostics search field, press **Enter** to open the first displayed
match or **Shift + Enter** to open the last. Both shortcuts can open a
dependency. The search stays in place when you return to the list.

**F8** and **Shift + F8** move between matching findings in the open file.
When the only match is already selected, either key opens its tooltip.
Select a dependency finding in the list to open its source. Use **Reset filters**
or press **Escape** in the filter controls to show all findings again.
**Project lint** keeps its own search and severity settings. While that view
is open, **F8** and **Shift + F8** navigate all diagnostics in the current
file. Switch back to **Current file** to resume using its filters.

Select a diagnostic to navigate to its source range. Expand **Compiler details**
beside a finding to read the compiler’s notes and suggested action. The editor
shows the same details in its diagnostic tooltip. For errors inside a function,
the note names the enclosing declaration when the compiler can locate it.
The agent analysis tool receives those notes and suggestions with the diagnostic.

A saved operation can have messages in **Diagnostics / standard error**.
Studio offers a lookup for each of the first eight distinct codes in
formatted error and warning lines. Select a code to read its explanation.
After the operation finishes, select a location such as `src/main.vr:2:19` to
open the corresponding line and column. Studio lists up to eight distinct
locations in Verum files within the workspace. For **Check**, the temporary
filename maps back to the file you checked. For both **Check** and **Run**,
the input file must still match the recorded source, including unsaved edits.
If the compiler marks an expression with carets and the entire source line
matches, Studio selects that expression. For example, when a diagnostic
underlines both digits of `42`, the link selects both digits. If the underline
is missing or ambiguous, the link places the cursor at the reported column.
A location in a dependency refers to the open buffer or on-disk version.

A program can print text in this format too. Studio preserves the original
output and operation status. Opening a location or an explanation leaves the
source unchanged.

Choose **Quick fix / Code actions** beside a finding in the open file to
request actions for that finding alone. The editor keeps its selection.
For a finding in a dependency, open the dependency first.

When the compiler supplies a text edit, **Compiler details** shows its title.
You can search for the title in the diagnostics filter. Select a title in the
open file to preview the edit. Studio asks the language service for a current
action and checks that its file, range and replacement still match. If the
action has changed or several actions match, select the current finding again.

For example, the compiler may offer to correct a misspelled field when there
is a single close match among the visible fields. For a shorthand initializer,
check that the preview keeps the original variable on the right of the colon.

For an unknown context in a `using` list, **F8** selects the name. Press
**Ctrl + .** (**Cmd + .** on macOS) to request code actions for the selection.
Studio sends the diagnostics at that selection to the language service.
Refactorings may also appear in the list.

Choose a text edit to review its locations, removed text and inserted text.
**F2** opens a unified multi-file diff preview after you enter a new symbol
name. For single-file edits, **Apply to editor** updates the current buffer so
you can save when ready; **Cancel** leaves the buffer untouched.

Multi-file `F2` rename and cross-file refactorings use atomic compare-and-swap
application (`workspace.apply_edits`): Studio verifies every target file's
expected revision, creates an automatic pre-apply checkpoint under
`.verum-studio/checkpoints/`, applies all edits together, and rolls back
cleanly on any revision mismatch so partial renames never land on disk. If you
edited a target buffer while waiting, request the action again.

In **Diagnostics**, select **Current file** and choose **Copy visible
diagnostics** beside the filters to copy a report in display order. To
collect just the errors in a dependency, select **Error** and enter its
path in the search box. You can also focus the copy button and press
**Enter**. Copying is available while the current analysis has at least
one matching finding. This view includes dependency diagnostics. For
saved sources across the workspace, see [Review project lint](#review-project-lint).

Use **Copy diagnostic** beside one finding in **Current file** to prepare a
bug report. The text includes the severity, code when available, file and
one-based line and column. It includes the full message, notes, suggested
actions and related locations, even when **Compiler details** is collapsed.
File locations use workspace-relative paths. If Studio cannot resolve a path
in the workspace, it keeps the line and column and omits the path.

Studio checks that the analysis is current before copying. If your browser
blocks the clipboard, allow clipboard access and try again. Review the report
before sharing it. Studio does not attach the editor buffer, but compiler
messages can quote your source.

When a write would
invalidate a dependent witness, the main diagnostic selects the write target or the mutating method name. Its
related location selects the earlier field projection that established the
witness's type. Both ranges track edits to the current buffer.

Completion and hover use
the language server, and **F12** navigates to a definition. Navigation to another
file preserves the existing review flow for unsaved changes.

**Structure** projects declarations, context requirements, preconditions and
postconditions from the language server's parsed AST. Select a declaration or
clause to return to its exact source range. Theorem, lemma and corollary cards
provide a logical proof action; functions with postconditions provide a finite
contract action. These actions use the same current declaration model as the
proof selector. The project inspector combines the workspace file inventory with
analyzed document snapshots. Each snapshot carries its document version,
source hash and project generation hash. Closed dependencies can be marked as
**Indexed source**: their declarations are available for imports, while their
bodies have not received the open-buffer check. Other files are marked as not
analyzed.
Invalid or pending source revisions do not display an older structure as current.

Open **Project files** under **Source architecture** to browse workspace sources
in path order. **Load more source files** appends the next page and keeps the
previous files available. The agent tool `verum_project` uses the same inventory.
Pass `workspace.next` as `after` to continue. A null cursor marks the last page.

**Structure** also shows [`@arch_module`](../architecture-types/index.md)
declarations on their owning module or item. **Declared architecture** means the
attribute was interpreted by the same kernel parser used by the compiler. It
does not mean the declared constraints have been checked or the module proved.
Explicit arguments, such as `foundation`, `stratum` and `lifecycle`, retain their
source spelling. Select an argument value or the attribute name to navigate to
its exact range in the captured revision.

Expand **Kernel interpretation and defaults** to inspect the canonical shape,
including values supplied by the parser. Those defaults are separate from the
explicit source arguments. An **Invalid architecture declaration** retains its
arguments and reports the interpretation error without presenting a canonical
shape. If the file cannot be parsed, architecture declarations are unavailable;
an absent annotation does not establish architectural correctness.

Agent analysis and evidence requests receive these same declaration states,
arguments and source ranges in the revision-bound snapshot. Compiler diagnostics,
executions and proof results remain separate evidence; a lifecycle annotation
cannot substitute for a successful proof check.

The shared service resolves module-path imports against captured project sources
and local path dependencies, using the compiler's module registry and declaration
preparation. **Structure** displays resolved import bindings and inferred declaration
types; imported definitions navigate to their declaring source, including through
aliases and re-exports. Dependency edits that change an exported interface
re-check affected consumers, while body-only edits reuse cached consumer checks
via span-insensitive interface fingerprinting and refresh definition spans in
place. Use the project refresh control after external changes; returning focus
also refreshes the current source analysis.

Open **Source architecture** on a saved project file to inspect the selected
module. **Imported by** lists modules that import bindings from it, including
files closed in the editor. **Imports from** groups the selected module's
resolved names by provider. Expand a module to see the original `mount`
and its local names. Select the mount to visit its source range, or a name
with a workspace definition to visit its declaration.

**Indirect import dependents** lists modules reachable through two or more
resolved imports, ordered by shortest distance. Expand a module to inspect one
shortest chain and select a mount to visit its source. The view uses the same
revision-bound resolver edges exposed to agent tools; it does not infer links
from text matching or naming conventions. Cycles do not repeat modules. This is
import reachability, not a proof that an edit changes behavior. Unresolved imports
and sources outside the index can hide additional paths.

The coverage line shows inspected modules against indexed sources, unresolved
imports and sources that could not be inspected. Expand it to see parsing or
module-registration gaps and resolver failures, including closed files. Filter
the list and reveal additional entries without rendering the entire index at
once. Select a source or mount to visit its location. An empty resolved edge
list does not establish isolation when coverage is incomplete.
The selected module also shows its own failures and their resolver messages. Configuration determines which imports are active. The relationships
describe name resolution for the displayed project revision. To establish
whether a path runs or a contract holds, run the corresponding execution or
proof. Agent tools receive the same relationships in `import_topology` from
`verum_project`. The topology identifies its scope as `indexed-source-mounts`,
carries the project revision and attaches the captured source identity to each
relationship or failure. Studio refuses to combine these results with a
different project revision or source hash. Editor versions are refreshed even
when source bytes remain unchanged. These are import relationships; they do not
claim data flow, runtime order or proof coverage.

A project manifest selects the project layout: `src/` is the source root when
that directory exists. Without a manifest, the workspace directory is the
source root; a nested `src/` remains an ordinary module namespace and does not
hide scripts beside it.

A new unsaved entry can still use project imports, types and definition
navigation, including when its path is outside `src/` but inside the workspace.
Its module identity and editor buffer are captured together. Entries outside
the source layout participate through their document sessions without requiring
a file on disk. A conflicting module owner is diagnosed rather than chosen by
file order. The same rules apply to source-declared and explicit script mode.

`verum studio` uses the release compiler's embedded standard-library metadata.
The standalone server accepts `--stdlib-metadata /path/to/runtime.core_metadata`
from the matching release. The editor, Structure view and reviewed agent tools
share the same metadata identity and type analysis. Exported declaration types
retain their declaring module through renamed imports, including nested references
and generic arguments. A library’s private import spelling does not create a new
public type. Public re-exports preserve the source declaration's owner rather
than the archive module that contains a copied descriptor; unrelated declarations
with the same name do not establish an identity. Library symbols without source
text display their types and declaring
module without a navigation target.
In **Diagnostics**, the analysis scope identifies the source files and library information used for the current revision. When Studio used release metadata, expand the scope to see its schema version and SHA-256 digest. Editing the document clears the previous scope until analysis finishes.

Installed binary cogs and source-only blanket protocol seeding remain outside this
editor path. Whole-project build and proof acceptance still requires the
corresponding CLI operation. Analysis requests have a shared 30-second budget,
including queue time. Expired or abandoned requests signal cooperative
cancellation to compiler analysis; queued expired requests are skipped. Compiler
checkpoints stop interrupted work without publishing a successful verdict or
retaining partial type information. This is cooperative cancellation, not a
real-time execution guarantee. Opening another unchanged saved source reuses valid analysis for documents
already open. Unrelated edits also reuse completed checks when their observed
module inputs still match; body-only edits in a dependency reuse cached
consumer checks via span-insensitive interface fingerprinting and refresh
definition spans without re-typechecking unchanged consumers, while interface
changes trigger re-checks of affected dependents. A timed-out analysis is not a
successful check.
The declaration/context view is a source
projection for exploring Architecture as Type; it is not evidence of runtime
implementation correspondence. See [LSP analysis scope](./lsp.md#diagnostics)
for source-capture limits and dependency coverage.
The live analysis and operation planner share the selected source mode.
Agent requests accept `source_mode: "source"` or `source_mode: "script"`,
defaulting to `source`; the evidence packet requires the same mode in its
analysis and retained operation.

The reviewed agent tools `verum_analyze` and `verum_project` use this same
service and snapshot format. Analysis can inspect submitted source without
writing it to disk; omitting source analyzes the saved file. Language inspection
cannot execute arbitrary LSP commands or bypass workspace path restrictions.
The reviewed `verum_format` tool returns revision-bound edits through the same
formatter without writing files; applying a proposal remains a separate review.

MCP transport, a complete cross-module architecture graph, native-case artifact
import, and durable conversation resumption are not integrated into Studio.
Existing terminal tools remain separate capabilities.
