---
id: "page:/studio"
slug: "/studio"
title: "Verum Studio"
description: "A browser-based graphical workspace for local and remote-node Verum editing, live LSP diagnostics, interactive VBC debugging, Proof Infoview, CBGR promotion, checkpoints, and reviewed agent collaboration."
---

# Verum Studio

**Verum Studio** is the browser-based graphical workspace built directly into the Verum platform (`verum_workbench`) for both local workstations and remote development or build nodes. It binds multi-tab source editing, live language-server diagnostics, project-wide search and linting, checkpoints, interactive VBC Tier-0 debugging, native test execution, Proof Infoview and CBGR promotion, source-bound proof replay, ATS-V architecture inspection, and reviewed agent sessions into one coherent surface—with full **Dark** and **Light** themes and zero CDN dependencies.

<StudioGallery hydrate="load" />

## Why Studio exists

Verum spans systems programming, gradual verification, architectural types, and local agent workflows. Reading a compiler error, running a script, replaying a theorem certificate through `verum-source-replay`, and reviewing an agent's proposed diff all depend on exact source revisions.

Studio keeps the editor buffer, compiler analysis, execution receipt, and proof evidence bound to the same SHA-256 source digest and project revision. Editing a line invalidates stale plans and marks older receipts explicitly rather than letting outdated checks masquerade as current evidence.

## Core capabilities

| Workspace surface | What it inspects and executes | Reference |
| --- | --- | --- |
| **Explorer, Search & Git** | Lazy directory tree with file CRUD, path filter (`Cmd/Ctrl+P`), dockable Workspace Search (`Cmd/Ctrl+Shift+F`, regex/whole-word/case/path filters), Git badges (`M`, `A`, `D`, `R`, `??`), diff review, staging, unstaging, and committing | [Navigate a project](/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Shared LSP editor** | Multi-tab editor powered by `verum lsp` with priority fast/slow queues, semantic highlighting (`&checked`/`&unsafe`/`deprecated`/`async`), folding, inlay hints, signature help, call/type hierarchy, symbols, references, quick fixes (`Cmd/Ctrl+.`), and atomic multi-file rename (`F2`) | [Language analysis](/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Checkpoints & live push** | Workspace checkpoints (`.verum-studio/checkpoints/`) with diff preview, multi-tab restore, and automatic pre-apply snapshots alongside authenticated SSE (`GET /events`) live updates | [Checkpoints and workspace search](/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Project lint & native tests** | Workspace-wide linter with phrase search, severity filters, and single-undoable edit previews, plus an integrated Native Test Runner | [Review project lint](/docs/tooling/studio#review-project-lint) |
| **Proof Infoview & CBGR heatmap** | Interactive Proof Infoview (`Alt+Shift+P`) with solver-agnostic tactic suggestions, inline tactic REPL, and axiom/dependency warnings, plus CBGR Reference Heatmap (`Alt+Shift+E`) with one-click safe promotion (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview and CBGR heatmap](/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Interactive VBC debugger** | Tier-0 debugger with gutter breakpoints (`F9`), stepping (`F5`/`F10`/`F11`/`Shift+F11`), live call stack, variables and registers with CBGR reference pills, expression evaluator, captured console, and CBGR telemetry | [Interactive VBC debugger](/docs/tooling/studio#interactive-vbc-debugger) |
| **Source-bound proof replay** | Runs `verum-source-replay` on logical theorems (`verum-source-pi-id/1`) and finite function contracts, displaying obligation ranges and checker bundles | [Inspect proof evidence](/docs/tooling/studio#inspect-proof-evidence) |
| **Structure & ATS-V** | AST declaration tree with `using` contexts, `requires`/`ensures` clauses, `@arch_module` kernel interpretations & defaults, synchronous verify gate, and machine-readable document evidence packets | [Project structure](/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Execution & runtime diagnostics** | Runs scripts and modules via the CLI with configurable wall-time budgets, permission modes, `verum.runtime-report/2` method dispatch/CBGR/task snapshots, and persisted `.verum-studio/runs/` receipts | [Runtime diagnostics](/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Reviewed agent collaborator** | Connects Codex or Antigravity (`agy acp`) providers with separate Author/Reviewer roles, synchronous proposal verification, explicit plan inspection before dispatch, mailbox handoffs, and verified action-order traces | [Work with an agent](/docs/tooling/studio#work-with-an-agent) |
| **Local & remote-node hosting** | Safe `127.0.0.1` loopback default with SSH tunneling, direct LAN/Tailscale/WireGuard binding (`--host`, `--port`), HTTPS reverse-proxy origin pinning (`--public-origin`), and mandatory constant-time Bearer token auth (`--token`) | [Local and remote-node hosting](/docs/tooling/studio#local-and-remote-node-hosting) |
| **Keyboard-first & dual themes** | Command palette (`Cmd/Ctrl+Shift+P`), remappable shortcut registry (`F1`), font size and ligature controls, System / Light / Dark themes, and live English / Russian interface switching without discarding drafts | [Keyboard commands](/docs/tooling/studio#keyboard-commands) |

## Quick start

Build the standalone Studio host and native source proof worker from the Verum repository:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Open the printed URL in your browser. By default Studio binds to `127.0.0.1` with a fresh 256-bit CSPRNG session credential checked on every `/api` and `/events` request. CLI builds that include Studio also expose `verum studio [WORKSPACE]` (alias `verum playground`).

Both `verum studio` and standalone `verum-studio` also support hosting on remote development, build, or GPU nodes via `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`), and `--token` (`VERUM_STUDIO_TOKEN`, at least 24 characters):

```bash
# Behind an HTTPS reverse proxy on a remote node
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

See [Local and remote-node hosting](/docs/tooling/studio#local-and-remote-node-hosting) for SSH port forwarding, WireGuard/Tailscale direct binding, and reverse-proxy setup.

:::note{title="Security & execution boundary"}
Verum Studio binds to `127.0.0.1` by default with strict DNS-rebinding protection and requires constant-time Bearer token authentication on every `/api` and `/events` request, rejecting cross-origin CSRF. When hosting on a remote node, terminate TLS through an HTTPS reverse proxy, WireGuard, Tailscale, or an SSH tunnel. Submitted Verum programs execute with the host OS account's permissions; wall-time and stream budgets are resource limits rather than an operating-system sandbox. Open and execute only code you trust.
:::

## Light and Dark theme parity

Every panel in Verum Studio—Explorer, CodeMirror editor, Diagnostics, Proof Evidence, Structure, Diff Review, Command Palette, and Settings—is engineered on one semantic CSS token table supporting **System**, **Light**, and **Dark** modes. Use the **Compare both** button in the live capture gallery above to inspect Light and Dark parity side by side, or click any capture to examine it full-screen.

## Continue reading

- [Complete Verum Studio Reference Manual](/docs/tooling/studio) — shortcuts, proof replay contracts, runtime diagnostics, agent roles, and stdlib build comparisons
- [Native Proof Replay (`verum-native/1`)](/docs/tooling/native-proof-replay) — exact dual substitution + NbE kernel rules used by the proof worker
- [Language Server Protocol (`verum lsp`)](/docs/tooling/lsp) — shared compiler analysis service
- [CLI & Tooling](/docs/tooling/cli) — command-line build, check, verify, and tier-parity workflows
