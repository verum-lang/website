---
sidebar_position: 8
title: Crate-Übersicht
description: "Verum-Dokumentation: Crate-Übersicht."
locale: "de"
canonicalId: "architecture/crate-map"
canonicalSha256: "794fce59c64415ce"
slug: "/de/docs/architecture/crate-map"
---

# Crate-Übersicht {#crate-map}

Jedes Crate im Verum-Compiler-Workspace — zum Zeitpunkt dieses Dokuments
39 Mitglieder, alle unten benannt — mit Zweck und repräsentativen
Einstiegspunkten. Der Workspace ist ein einziger Cargo-Workspace unter
`crates/`; die Einteilung in `Schicht 0 → Schicht 4` spiegelt die
Build-Abhängigkeitsreihenfolge wider, nicht das Verzeichnis-Layout.

## Schicht 0 — Fundament {#layer-0-foundation}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_common` | Gemeinsame semantische Typprimitive (`List`, `Text`, `Map`, `Maybe`, …), Heap-Layout-Konstanten, Offsets des Allocation-Headers — von allem anderen benötigt. | `core.rs`, `layout.rs` |
| `verum_error`  | Zentralisierte Fehlerhierarchie: ein einziges `VerumError`, das aus jedem Crate erreichbar ist, sodass crate-übergreifende Fehler ohne `Box<dyn Error>` zusammensetzbar sind. | `error.rs` |

## Schicht 1 — Parsen {#layer-1-parsing}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_lexer`        | Tokenisierung über `logos`. | `token.rs`, `lexer.rs` |
| `verum_fast_parser`  | Haupt-Recursive-Descent-Parser — direkt zum AST, ohne verlustfreien Overhead. Der aktive Parser, der von jeder Pipeline verwendet wird. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Der IDE-Parser: verlustfrei (`syntax_bridge::LosslessParser`) und inkrementell (`IncrementalDocument`). NICHT auf dem Kompilierungspfad — das ist `verum_fast_parser` — aber auch kein Altcode: `verum_lsp` baut Formatierung, Diagnosen und semantische Tokens darauf auf, und `verum_types` sowie `verum_vbc` hängen ebenfalls davon ab. 11,7k Zeilen. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs` |
| `verum_ast`          | Definitionen der AST-Knoten. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs` |
| `verum_syntax`       | Verlustfreie (Red–Green-)Syntaxbaum-Infrastruktur, genutzt von Formatierer, IDE und Werkzeugen für strukturierte Bearbeitung. | `lib.rs` |

## Schicht 1.5 — Gemeinsame Protokolltypen {#layer-1-5-shared-protocol-types}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_protocol_types` | Grundlegende **Typdefinitionen** für Protokolle / GATs / CBGR-Prädikate / Spezialisierungsverbände, ohne Verifikationslogik. Sitzt zwischen `verum_ast` und den Typ-/SMT-Crates, sodass `verum_types` und `verum_smt` beide ohne Zirkularität davon abhängen können. | `lib.rs` |

## Schicht 2 — Typsystem & Verifikation {#layer-2-type-system-verification}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_types`        | Typinferenz, Unifikation, Verfeinerungstypen, abhängige Typen, kubische Typen, Protokollkohärenz, Erschöpfungsprüfung (Exhaustiveness), Kontextauflösung, Kind-Inferenz, Varianz, QTT-Nutzungstracking. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_checker.rs`, `core_metadata.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Dreistufige Referenz-Analysesuite (CBGR — Capability-basierte Generationenreferenzen / Capability·Bounds·Generation·Region). Alle Analysen zur Kompilierzeit, die entscheiden, ob eine `&T`-Referenz von Stufe 0 (Standard, zur Laufzeit geprüft) auf Stufe 1 (als sicher bewiesen) hochgestuft werden kann. | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Capability-geroutete SMT-Schicht: Portfolio-Executor über einem austauschbaren Solver-Adapter-Trait, Zertifikatsspeicher, Beweis-Replay-Brücke, Backends für Verfeinerungen / abhängige Typen / Erschöpfung, kubische Taktiken, Separation-Kernel-Brücke. Die Backend-Schnittstelle ist solver-agnostisch; konkrete Adapter liegen hinter Feature-Flags. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Hoare-Logik, VCGen, graduelle Verifikationsstufen, Taktikauswertung, abhängiger Verifizierer, Zertifikat-Replay, Einstiegspunkt für die Kernel-Nachprüfung. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_kernel`       | **Vertrauenswürdiger Kernel im LCF-Stil — einziges Mitglied der TCB.** Beweis-Term-Prüfer (`proof_checker.rs` + NbE- / Meta-Varianten), Axiom-Registry, IOU-Framework-Zitationsregistry, kanonische Regelbatterie, Intrinsic-Dispatch, Soundness-Exporter für Lean / Coq / Isabelle / Agda, differenzieller Prüfer, Separationslogik, kubische Primitive. Audit-Budget: ein einzelner Gutachter in einer Sitzung. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `soundness/` (Lean- / Coq- / Isabelle- / Agda-Backends + Korpus-Export) |
| `verum_core`         | Typisierte Pipeline-IR — der stabile Vertrag zwischen `verum_ast` und `verum_kernel`. Wurde extrahiert, damit Verifikationsstufen nicht dieselben Fakten auf IR-Ebene erneut aus rohen AST-Knoten ableiten. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Fehlerformatierung, Spans, Labels, Code-Rahmen. | `diagnostic.rs` |
| `verum_modules`      | Modulauflösung, paralleler Loader, Kohärenzprüfer, Cog-Resolver, File-Mount-Behandlung, Verfeinerungsinfo-Propagation, Sichtbarkeits- & Exporttabellen. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Schicht 3 — Ausführung (VBC-first) {#layer-3-execution-vbc-first}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_vbc`     | VBC (Verum Bytecode): Befehlssatz, Serialisierer/Deserialisierer, Archivformat (`.vbca`), Interpreter (Stufe 0), zielspezifische Codegenerierung aus der typisierten IR, Monomorphisierer, Intrinsics-Tabelle, FFI-Shims, In-Memory-Linker, CBGR-Laufzeitprüfungen. | `instruction.rs`, `bytecode.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM- (CPU, Stufe 1) und MLIR-Backends (GPU, `@device(gpu)`). Senkt VBC in beide Pfade ab; die LLVM-Seite umfasst Syscall-Registry, Target-Triple-Steuerung, Register-/SIMD-/MMIO-/Interrupt-IR und codegen-seitige Laufzeithilfen; die MLIR-Seite umfasst AOT, JIT, Dialekt-Verknüpfung und Ausgabe von GPU-Binärdateien. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Schicht 4 — Orchestrierung & Werkzeuge {#layer-4-orchestration-tools}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_compiler`    | Orchestrierung der Kompilierungs-Pipeline: Phasen, Derives, Hygiene, Archiv-Kontext-Loader, Bootstrap der eingebetteten Standardbibliothek, inhaltsadressierte Speicherung, inkrementeller Compiler, Einzelmodul-Pfad, gestufte Pipeline, Lint-Engine, semantische Abfragen, Target-Spezifikation, Linker-Konfiguration, Profilsystem. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `core_loader.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Eigenständige Binärdatei, die `target/precompiled-stdlib/runtime.vbca` und das zugehörige `core_metadata` erzeugt. Wird von `verum_compiler/build.rs` aufgerufen, wenn die blake3-Prüfsumme des gecachten Archivs veraltet ist. Bleibt außerhalb von `verum_cli`, um das Henne-Ei-Problem einer CLI zu vermeiden, die für ihren eigenen Build ein eingebettetes Archiv benötigt. | `main.rs` |
| `verum_lsp`         | Language-Server-Protocol-Implementierung (LSP 3.17): Vervollständigung, Diagnosen, Hover, Code-Actions, semantische Tokens, Verfeinerungsvalidierung, Erschöpfungshinweise, CBGR-Hinweise, Inline-Werte, Typhierarchie, Workspace-Index, Skriptmodus-Parsing. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `script/` |
| `verum_dap`         | Debug-Adapter-Protocol-Server. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench` | Studio-Host, Projektanalyse, geprüfte Agentenoperationen und Browser-Workspace. | `src/`, `ui/` |
| `verum_cli`         | Kommandozeilen-Frontend (Binärdatei `verum`). Beherbergt jeden Unterbefehl: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `audit`, `audit_gate`, `cache`, `cog_*`, `cubical`, `doc`, `doctor`, `explain`, `export`, `extract`, `fuzz`, `import`, `init`, `lex_mask`, `lint_*`, `llm_tactic`, `owl2`, `proof_*`, `property`, `publish`, `search`, `smt_check`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Workspace-weite End-to-End-Integrationssuite. | — |
| `verum_test_support` | Gemeinsame Hilfsfunktionen, auf denen die Testsuiten aufbauen, sodass ein Fixture einmal statt pro Crate geschrieben wird. Wird von `verum_types`, `verum_smt` und `verum_verification` verwendet. | — |

## Konformitäts-Runner (`vcs/`) {#conformance-runners-vcs}

Fünf Workspace-Mitglieder liegen außerhalb von `crates/`. Sie sind Teil des
Builds und kein Nebenverzeichnis, weshalb sie hier aufgeführt werden.

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `vtest`  | Der Runner der Konformitätssuite. Liest die Direktiven `@test:` / `@level:` / `@tier:` am Anfang jeder `.vr`-Spezifikation und führt die jeweils benannte Phase aus — Parsen, Typprüfung, Verifikation, Kompilierung, Ausführung oder einen differenziellen Vergleich über Stufen hinweg. | `vcs/runner/vtest` |
| `vbench` | Benchmark-Runner für die Stufe `L4-performance`. | `vcs/runner/vbench` |
| `vfuzz`  | Fuzzing-Harness über demselben Korpus. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importiert einen Isabelle-Theoriegraphen für den Cross-Checking-Pfad mit externen Beweisern. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Differenzielles Harness, das mehr als eine Engine auf derselben Eingabe ausführt und vergleicht. | `vcs/differential/meta_engines` |

## Externe Bindings {#external-bindings}

Der Sub-Workspace `crates/llvm/` enthält die bauminternen LLVM-/MLIR-Bindings —
Verum verwendet **weder** `inkwell` **noch** `melior`; die LLVM-/MLIR-Oberfläche
wird baumintern gepflegt, sodass der Compiler genau die LLVM-21.x-API festpinnen
kann, auf die er sich stützt.

| Crate | Zweck |
|-------|-------|
| `cvc5-sys`            | FFI-Bindings für eines der externen SMT-Solver-Backends, optional mit statisch eingebundenem Vendor-Link. Solver-seitige Adapter sind feature-gesteuert; die SMT-Schicht selbst ist solver-agnostisch. |
| `verum_llvm_sys`      | Low-Level-FFI-Bindings für LLVM und LLD, aus lokalen Quellen gebaut. |
| `verum_llvm`          | Sicherer Rust-Wrapper über `verum_llvm_sys` mit feingranularer Optimierungssteuerung. |
| `verum_llvm_derive`   | Prozedurale Makros für `verum_llvm`. |
| `verum_mlir_sys`      | Low-Level-FFI-Bindings für die MLIR-C-API. |
| `verum_mlir`          | Sichere Rust-Bindings über `verum_mlir_sys`. |
| `verum_mlir_macro`    | Prozedurale Makros für `verum_mlir`. |
| `verum_tblgen`        | Sichere Rust-Bindings für TableGen. |

Die aktuelle Version liefert Solver-Adapter für zwei externe SMT-Backends
in einer Portfolio-Konfiguration aus; dies ist eine Implementierungsentscheidung,
keine Sprachgarantie — eine künftige Version wird zu einem bauminternen Solver
wechseln, und der Satz an Adaptern kann entsprechend schrumpfen.

## Build-Reihenfolge {#build-order}

`cargo` löst den Abhängigkeits-DAG automatisch auf; die konzeptionelle
Reihenfolge lautet:

```
1. verum_common, verum_error
2. verum_ast, verum_lexer, verum_syntax, verum_diagnostics
3. verum_protocol_types
4. verum_fast_parser, verum_parser
5. verum_core, verum_kernel
6. verum_types, verum_cbgr, verum_smt, verum_modules
7. verum_verification, verum_vbc
8. verum_codegen
9. verum_compiler
10. verum_stdlib_precompiler  (Build-Zeit-Werkzeug, aufgerufen von verum_compiler/build.rs)
11. verum_lsp, verum_dap, verum_workbench, verum_cli
```

Der LLVM-/MLIR-Sub-Workspace unter `crates/llvm/` baut in seiner eigenen
internen Reihenfolge (`*_sys` → `*_derive` / `*_macro` → sichere Wrapper) und
wird von `verum_codegen` verwendet. `cvc5-sys` wird von `verum_smt` verwendet
und ist feature-gesteuert, sodass ein Build ohne den CVC5-Quellbaum weiterhin
im Stub-Modus kompiliert.

## Siehe auch {#see-also}

- **[Architektur-Überblick](/de/docs/architecture/overview)** — wie die Crates
  sich zur fünfstufigen Pipeline zusammensetzen.
- **[Kompilierungs-Pipeline](/de/docs/architecture/compilation-pipeline)**
  — Phasen in Ausführungsreihenfolge.
- **[Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)** —
  was zur TCB gehört und was nicht, und wie `verum_kernel` trotz Unterstützung
  für Lean- / Coq- / Isabelle- / Agda-Nachprüfung klein bleibt.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** —
  die Analysesuite in `verum_cbgr`.
- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** —
  das Format und der Interpreter im Herzen von `verum_vbc`.
