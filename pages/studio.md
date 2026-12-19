---
id: "page:/studio"
slug: "/studio"
title: "Verum Studio"
description: "A local graphical workspace for Verum source editing, live LSP diagnostics, project lint, source-bound proof replay, ATS-V inspection, and reviewed agent collaboration."
---

# Verum Studio

**Verum Studio** is the local browser-based graphical workspace built directly into the Verum platform (`verum_workbench`). It binds source editing, live language-server diagnostics, project-wide linting, bounded execution receipts, source-bound proof replay, ATS-V architecture inspection, and reviewed agent sessions into one coherent surface—with full **Dark** and **Light** themes and zero CDN dependencies.

<StudioGallery hydrate="load" />

## Why Studio exists

Verum spans systems programming, gradual verification, architectural types, and local agent workflows. Reading a compiler error, running a script, replaying a theorem certificate through `verum-source-replay`, and reviewing an agent's proposed diff all depend on exact source revisions.

Studio keeps the editor buffer, compiler analysis, execution receipt, and proof evidence bound to the same SHA-256 source digest and project revision. Editing a line invalidates stale plans and marks older receipts explicitly rather than letting outdated checks masquerade as current evidence.

## Core capabilities

| Workspace surface | What it inspects and executes | Reference |
| --- | --- | --- |
| **Explorer & Git review** | Lazy directory tree, path filter (`Cmd/Ctrl+P`), Git index/working-tree badges (`M`, `A`, `D`, `R`, `??`), and read-only staged/working diff review | [Navigate a project](/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Shared LSP editor** | Bundled editor powered by the same `verum lsp` worker: live unsaved-buffer diagnostics, hover signatures, completion, formatting, go-to-definition (`F12`), quick fixes (`Cmd/Ctrl+.`), and symbol rename (`F2`) | [Language analysis](/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Project lint & diagnostics** | Workspace-wide linter with exact phrase search, severity filters, copyable diagnostic reports, and single-undoable edit previews | [Review project lint](/docs/tooling/studio#review-project-lint) |
| **Proof & CBGR inspector** | Live Proof Infoview, honesty checks, and CBGR Reference Heatmap with one-click safe promotion (`&T → &checked T`) | [Inspect proof evidence](/docs/tooling/studio#inspect-proof-evidence) |
| **Interactive VBC debugger** | Gutter breakpoints, step-over/step-into/step-out execution, live call stack, variables & registers, and CBGR telemetry bar | [Explore a script](/docs/tooling/studio#explore-a-script) |
| **Source-bound proof replay** | Runs `verum-source-replay` on logical theorems (`verum-source-pi-id/1`) and finite function contracts, displaying obligation ranges and checker bundles | [Inspect proof evidence](/docs/tooling/studio#inspect-proof-evidence) |
| **Structure & ATS-V** | AST declaration tree with `using` contexts, `requires`/`ensures` clauses, `@arch_module` kernel interpretations & defaults, and machine-readable document evidence packets | [Project structure](/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Execution & runtime diagnostics** | Runs scripts and modules via the CLI with configurable wall-time budgets, permission modes, `verum.runtime-report/2` method dispatch/CBGR/task snapshots, and persisted `.verum-studio/runs/` receipts | [Runtime diagnostics](/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Reviewed agent collaborator** | Connects local Codex or Antigravity (`agy acp`) providers with separate Author/Reviewer roles, explicit plan inspection before dispatch, mailbox handoffs, and verified action-order traces | [Work with an agent](/docs/tooling/studio#work-with-an-agent) |
| **Keyboard-first & dual themes** | Command palette (`Cmd/Ctrl+Shift+P`), remappable shortcut registry (`F1`), System / Light / Dark themes, and live English / Russian interface switching without discarding drafts | [Keyboard commands](/docs/tooling/studio#keyboard-commands) |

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

Open the printed loopback URL in your browser. The launch URL carries a per-session credential stored in the current browser tab and verified on every API call. CLI builds that include Studio also expose `verum studio DIRECTORY` (and `verum playground`).

:::note{title="Security & execution boundary"}
Verum Studio binds exclusively to the loopback interface (`127.0.0.1`) for single-user local engineering. Submitted Verum programs run with your local OS account permissions; wall-time and stream budgets are resource limits rather than an operating-system sandbox. Open and execute only code you trust.
:::

## Light and Dark theme parity

Every panel in Verum Studio—Explorer, CodeMirror editor, Diagnostics, Proof Evidence, Structure, Diff Review, Command Palette, and Settings—is engineered on one semantic CSS token table supporting **System**, **Light**, and **Dark** modes. Use the **Compare both** button in the live capture gallery above to inspect Light and Dark parity side by side, or click any capture to examine it full-screen.

## Continue reading

- [Complete Verum Studio Reference Manual](/docs/tooling/studio) — shortcuts, proof replay contracts, runtime diagnostics, agent roles, and stdlib build comparisons
- [Native Proof Replay (`verum-native/1`)](/docs/tooling/native-proof-replay) — exact dual substitution + NbE kernel rules used by the proof worker
- [Language Server Protocol (`verum lsp`)](/docs/tooling/lsp) — shared compiler analysis service
- [CLI & Tooling](/docs/tooling/cli) — command-line build, check, verify, and tier-parity workflows
