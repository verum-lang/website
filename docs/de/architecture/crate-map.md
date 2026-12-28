---
sidebar_position: 8
title: Crate-Übersicht
description: "Verum-Dokumentation: Crate-Übersicht."
locale: "de"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/de/docs/architecture/crate-map"
---

# Crate-Übersicht {#crate-map}

Jeder Crate im Verum-Compiler-Workspace — alle 43 im Wurzel-`Cargo.toml`
deklarierten Mitglieder — mit seiner Rolle und repräsentativen
Einstiegspunkten. Der Workspace ist ein einzelner Cargo-Workspace im
Repository-Wurzelverzeichnis; die Aufteilung `Schicht 0 → Schicht 4`
unten spiegelt die Build-Abhängigkeitsreihenfolge wider und nicht die
Verzeichnisstruktur.

## Schnellstart {#quick-start}

Führen Sie ein kleines Modul aus, das den gesamten Compiler-Crate-Stack durchläuft — von `verum_lexer` und `verum_fast_parser` über `verum_types` bis zu `verum_vbc`:

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Schicht 0 — Fundament {#layer-0-foundation}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_common` | Gemeinsame semantische Typ-Primitive (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), kanonische CBGR-Layoutkonstanten und Allokationsheader-Offsets — jeder andere Compiler-Crate hängt davon ab. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Zentralisierte Fehlerhierarchie: ein einzelnes `VerumError`, das aus jedem Crate erreichbar ist, sodass crate-übergreifende Fehler ohne dynamisches Error-Boxing zusammengesetzt werden können. | `error.rs`, `unified.rs`, `context.rs` |

## Schicht 1 — Parsing {#layer-1-parsing}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_lexer`        | Nativer, handgeschriebener Scanner ohne externe Abhängigkeiten und mit O(1)-begrenzten Stack-Frames sowie verlustfreies Trivia-Lexing für IDE-Werkzeuge. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Haupt-Recursive-Descent-Parser — Direkt-zu-AST ohne Overhead eines verlustfreien Baums. Der aktive Parser der Kompilierungspipeline. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Der IDE-Parser: verlustfrei (`syntax_bridge::LosslessParser`) und inkrementell (`IncrementalDocument`). Nicht auf dem Kompilierungspfad — `verum_fast_parser` verantwortet die Kompilierung —, wird aber von `verum_lsp` für Formatierung, Diagnosen und semantische Tokens sowie von `vtest` und Integrationstests genutzt. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | AST-Knotendefinitionen, Meta-Funktions-Registry (`meta_fn.rs`) und strukturelle Quelldefinitions-Kodierung. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Prozeduraler Makro-Crate (`#[derive(DefinitionNode)]`), der flache, strukturell begrenzte Feld-Encoder für die Definitionsidentität von `verum_ast` erzeugt. | `lib.rs` |
| `verum_syntax`       | Infrastruktur für verlustfreie (Red–Green-)Syntaxbäume für Formatierer, IDE und strukturierte Bearbeitungswerkzeuge. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Schicht 1.5 — Gemeinsame Protokolltypen {#layer-1-5-shared-protocol-types}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_protocol_types` | Grundlegende **Typdefinitionen ausschließlich** für Protokolle / GATs / CBGR-Prädikate / Spezialisierungsverbände, ohne Verifikationslogik. Steht zwischen `verum_ast` und den Typ-/SMT-Crates, damit sowohl `verum_types` als auch `verum_smt` zirkelfrei davon abhängen können. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Schicht 2 — Typsystem & Verifikation {#layer-2-type-system-verification}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_types`        | Typinferenz, Unifikation, Verfeinerungstypen, abhängige Typen, kubische Typen, Protokollkohärenz, Erschöpfendheit, Kontextauflösung, Berechnungseigenschaften, Kind-Inferenz, Varianz, QTT-Nutzungsverfolgung und geshardete `VRMETA2`-Metadatenindizierung. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Drei-Stufen-Referenzanalyse-Suite (CBGR — Capability-basierte Generationenreferenzen). Alle Analysen zur Kompilierzeit, die entscheiden, ob eine `&T`-Referenz von Stufe 0 (Standard, zur Laufzeit geprüft) nach Stufe 1 (als sicher bewiesen) hochgestuft werden kann. | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Capability-geroutete SMT-Schicht: Portfolio-Executor über ein austauschbares Solver-Adapter-Trait, Zertifikatspeicher, Beweis-Replay-Brücke, Backends für Verfeinerungen / abhängige Typen / Erschöpfendheit, kubische Taktiken, Separationskernel-Brücke. Die Backend-Schnittstelle ist solver-agnostisch; konkrete Adapter liegen hinter Feature-Flags. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Hoare-Logik, VCGen, graduelle Verifikationsstufen, Taktik-Auswertung, Dependent Verifier, Zertifikat-Replay, Einstiegspunkt für die Kernel-Nachprüfung. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Portabler `#![forbid(unsafe_code)]`-nativer Beweis-Term-Checker ohne Abhängigkeiten zu Compiler oder SMT-Solver. Besitzt die dualen Substitutions- (`proof_checker.rs`) + NbE-Zertifikatprüfer (`proof_checker_nbe.rs`) für `verum-native/1` (und `verum-native-funext/1`), begrenzte Replay-Zulassung und Worker-Prozess-Isolation, Lean-Export sowie die eigenständige Binärdatei `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Vertrauenswürdiger Beweiskernel-Kern im LCF-Stil.** Exportiert die dualen Substitutions- + NbE-Checker von `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) weiter und stellt den Meta-Universen-Lift-Checker, Beweisbäume, Axiomen-Registry, kanonische Regelbatterie, differentielle Kernel-Registry, Intrinsic-Dispatch, ATS-V-Architektur-Typprüfung, Separationslogik sowie Korrektheitsschema-Exporter bereit, die den abstrakten 38-Regeln-Kernel-Korrektheitsschema-Katalog für Lean, Coq, Isabelle (strukturelles Fragment) und Agda (Inventar) ausgeben — zu unterscheiden von `verum export`, das den Export von Theoremen für externe Beweisassistenten fail-closed mit Exit-Code `106` ablehnt. Audit-Budget: ein einzelner Gutachter in einer Sitzung. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Prozessausgelagerte Quellbeweis-Verifikation und bereichsbezogene Elaboration (Binärdatei `verum-source-replay`). Elaboriert exakten Verum-Quelltext über `verum_fast_parser` in portable native Urteile von `verum_proof` und führt nicht vertrauenswürdiges Replay innerhalb eines ressourcenbegrenzten Host-Worker-Prozesses aus. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | Getypte Pipeline-IR — der stabile Vertrag zwischen `verum_ast` und `verum_kernel`, herausgelöst, damit Verifikationsstufen eine gemeinsame IR teilen, statt Fakten aus rohen AST-Knoten neu abzuleiten. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Fehlerformatierung, Spans, Labels, Code-Frames und reichhaltige Diagnose-Renderer. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Modulauflösung, paralleler Loader, Kohärenzprüfer, Cog-Resolver, File-Mount-Verarbeitung, Verbreitung von Verfeinerungsinformationen, Sichtbarkeits- & Exporttabellen. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Schicht 3 — Ausführung (VBC-first) {#layer-3-execution-vbc-first}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_vbc`     | Verum Bytecode: Befehlssatz, Serialisierer/Deserialisierer, Archivformat (`.vbca`), Interpreter (Stufe 0), VBC-Codegen aus getyptem Quelltext/IR, Monomorphisierer, Intrinsics-Registry, FFI-Marshalling/Trampoline, In-Memory-Linker, CBGR-Laufzeitprüfungen. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backends für LLVM (CPU, Stufe 1 AOT) und MLIR (GPU, `@device(gpu)`). Senkt VBC direkt auf LLVM IR (plus eingebettete `.ll`-Intrinsic-Module — null C/C++-Shims) oder MLIR-GPU-Dialekte ab; die LLVM-Seite deckt Target-Triple-Gating, Syscall-Registry, Register-/SIMD-/MMIO-/Interrupt-IR und Laufzeit-IR-Helfer ab; die MLIR-Seite deckt AOT-GPU-Binärausgabe, Dialekt-Anbindung und experimentelles JIT ab. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Schicht 4 — Orchestrierung & Werkzeuge {#layer-4-orchestration-tools}

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `verum_compiler`    | Orchestrierung der Kompilierungspipeline: Phasen, Derives, Hygiene, Archiv-Kontext-Loader, Bootstrap der eingebetteten Stdlib, Laden der `VRMETA2`-Metadaten-Sidecars, inhaltsadressierte Speicherung, inkrementeller Compiler, Einzelmodulpfad, gestufte Pipeline, Lint-Engine, semantische Abfrage, Target-Spezifikation, Linker-Konfiguration, Profilsystem. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Eigenständige Binärdatei, die `target/precompiled-stdlib/runtime.vbca` und das zugehörige `VRMETA2`-Metadaten-Gegenstück erzeugt. Wird von `verum_compiler/build.rs` aufgerufen, wenn die BLAKE3-Prüfsumme des zwischengespeicherten Archivs veraltet ist. Bleibt außerhalb von `verum_cli`, um das Henne-Ei-Problem eines CLI zu vermeiden, das zum Bauen bereits ein eingebettetes Archiv benötigt. | `main.rs` |
| `verum_lsp`         | Implementierung des Language Server Protocol (LSP 3.17): Vervollständigung, Diagnosen, Hover, Code Actions, semantische Tokens, Verfeinerungsvalidierung, Erschöpfendheitshinweise, CBGR-Hinweise, Inline-Werte, Typhierarchie, Workspace-Index, Skriptmodus-Parsing. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Debug-Adapter-Protocol-Server. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Studio-Host, Projektanalyse, geprüfte Agent-Operationen, prozessausgelagerte Quellbeweis-Integration und Browser-Workspace-UI. | `src/`, `ui/` |
| `verum_cli`         | Kommandozeilen-Frontend (Binärdatei `verum`). Enthält jeden Unterbefehl: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Workspace-weite End-to-End-Integrations-Suite. | `lib.rs` |
| `verum_test_support` | Gemeinsame Helfer, auf denen die Test-Suites aufbauen, sodass Fixtures und Timing-Harnesses einmal statt pro Crate geschrieben werden. | `lib.rs` |

## Konformitäts-Runner (`vcs/`) {#conformance-runners-vcs}

Fünf Workspace-Mitglieder liegen außerhalb von `crates/`. Sie sind Teil des
Cargo-Workspace-Builds und kein separates Repository.

| Crate | Zweck | Wichtige Dateien |
|-------|-------|------------------|
| `vtest`  | Der Konformitäts-Suite-Runner. Liest die Direktiven `@test:` / `@level:` / `@tier:` am Anfang jeder `.vr`-Spezifikation und führt die jeweils benannte Phase aus — Parsing, Typprüfung, Verifikation, Kompilierung, Ausführung oder einen Differentialvergleich über Stufen hinweg. | `vcs/runner/vtest` |
| `vbench` | Benchmark-Runner für die Stufe `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (Binärdatei `vfuzz`) | Eigenschaftsbasierter Fuzzing-Harness über den Konformitätskorpus. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importiert einen Isabelle-Theoriegraphen für den Cross-Checking-Pfad mit externen Beweisern. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Differentieller Harness zum Vergleich der Meta-Ausführungsengines zur Kompilierzeit über derselben Eingabe. | `vcs/differential/meta_engines` |

## Externe Bindings {#external-bindings}

Der Sub-Workspace `crates/llvm/` enthält die In-Tree-LLVM/MLIR-Bindings —
Verum verwendet **weder** `inkwell` **noch** `melior`; die
LLVM/MLIR-Schnittstelle wird im eigenen Baum gepflegt, damit der Compiler
genau auf die benötigte LLVM-23.1.8-API festgenagelt werden kann.

| Crate | Zweck |
|-------|-------|
| `verum_llvm_sys`      | Low-Level-FFI-Bindings an LLVM und LLD, gebaut aus lokalen Quellen. |
| `verum_llvm`          | Sicherer Rust-Wrapper über `verum_llvm_sys` mit feinkörniger Optimierungssteuerung. |
| `verum_llvm_derive`   | Prozedurale Makros für `verum_llvm`. |
| `verum_mlir_sys`      | Low-Level-FFI-Bindings an die MLIR-C-API. |
| `verum_mlir`          | Sichere Rust-Bindings über `verum_mlir_sys`. |
| `verum_mlir_macro`    | Prozedurale Makros für `verum_mlir`. |
| `verum_tblgen`        | Sichere Rust-Bindings an TableGen. |

Zwei weitere Workspace-Mitglieder (`crates/cvc5-sys` und `crates/z3-src`,
was neben den 41 oben tabellarisch aufgeführten Crates eine Gesamtzahl von
43 Workspace-Mitgliedern ergibt) stellen interne SMT-Solver-Bindings bereit,
die ausschließlich von `verum_smt` konsumiert werden. Die öffentliche
Verifikationsschicht bleibt solver-agnostisch und bindet die Sprachsemantik
an keinen externen Solver-Anbieter.

## Build-Reihenfolge {#build-order}

`cargo` löst den Abhängigkeits-DAG automatisch auf; die konzeptionelle
Reihenfolge lautet:

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (Build-Time-Tool, aufgerufen von verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Der LLVM/MLIR-Sub-Workspace unter `crates/llvm/` baut in seiner eigenen
internen Reihenfolge (`*_sys` → `*_derive` / `*_macro` → sichere Wrapper)
und wird von `verum_codegen` (sowie `verum_mlir` von `verum_vbc`)
verwendet.

## Siehe auch {#see-also}

- **[Architekturübersicht](/de/docs/architecture/overview)** — wie sich die
  Crates zur Fünf-Schichten-Pipeline zusammensetzen.
- **[Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — Phasen in Ausführungsreihenfolge.
- **[Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)** —
  was Teil der TCB ist und was nicht, und wie `verum_proof` und
  `verum_kernel` den Prüfkern klein halten und zugleich den abstrakten
  38-Regeln-Kernel-Korrektheitsschema-Katalog für Lean, Coq, Isabelle
  (strukturelles Fragment) und Agda (Inventar) exportieren (zu unterscheiden
  von `verum export`, das den Export von Theoremen für externe
  Beweisassistenten mit Exit-Code `106` ablehnt).
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** — die
  Analyse-Suite innerhalb von `verum_cbgr`.
- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — das Format und
  der Interpreter im Zentrum von `verum_vbc`.
