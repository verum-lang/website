---
sidebar_position: 8
title: Mappa dei crate
description: "Documentazione di Verum: Mappa dei crate."
locale: "it"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/it/docs/architecture/crate-map"
---

# Mappa dei crate {#crate-map}

Ogni crate nel workspace del compilatore Verum — tutti i 43 membri
dichiarati nel `Cargo.toml` radice — con il proprio ruolo e i punti di
ingresso rappresentativi. Il workspace è un unico workspace Cargo con
radice nel repository; la partizione `Livello 0 → Livello 4` seguente
riflette l'ordine delle dipendenze di compilazione anziché la disposizione
delle directory.

## Avvio rapido {#quick-start}

Esegui un piccolo modulo che esercita l'intero stack di crate del compilatore — da `verum_lexer` e `verum_fast_parser` attraverso `verum_types` fino a `verum_vbc`:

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

## Livello 0 — Fondamenta {#layer-0-foundation}

| Crate | Scopo | File principali |
|-------|-------|-----------------|
| `verum_common` | Primitive condivise dei tipi semantici (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), costanti canoniche di layout CBGR e offset dell'header di allocazione — utilizzato come dipendenza da ogni altro crate del compilatore. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Gerarchia centralizzata degli errori: un singolo `VerumError` raggiungibile da ogni crate, così gli errori tra crate diversi si compongono senza boxing dinamico degli errori. | `error.rs`, `unified.rs`, `context.rs` |

## Livello 1 — Parsing {#layer-1-parsing}

| Crate | Scopo | File principali |
|-------|-------|-----------------|
| `verum_lexer`        | Scanner nativo scritto a mano a zero dipendenze con frame di stack limitati a O(1), più analisi lessicale lossless dei trivia per gli strumenti dell'IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Parser principale a discesa ricorsiva — diretto verso l'AST senza overhead di alberi lossless. È il parser attivo utilizzato dalla pipeline di compilazione. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Il parser dell'IDE: lossless (`syntax_bridge::LosslessParser`) e incrementale (`IncrementalDocument`). Non fa parte del percorso di compilazione — `verum_fast_parser` gestisce la compilazione — ma viene usato da `verum_lsp` per formattazione, diagnostica e token semantici, oltre che da `vtest` e dai test di integrazione. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Definizioni dei nodi AST, registro delle meta-funzioni (`meta_fn.rs`) e codifica strutturale delle definizioni sorgente. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Crate di macro procedurali (`#[derive(DefinitionNode)]`) che genera codificatori di campo superficiali e strutturalmente delimitati per l'identità delle definizioni in `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Infrastruttura dell'albero sintattico lossless (red–green) utilizzata dal formattatore, dall'IDE e dagli strumenti di modifica strutturata. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Livello 1.5 — Tipi di protocollo condivisi {#layer-1-5-shared-protocol-types}

| Crate | Scopo | File principali |
|-------|-------|-----------------|
| `verum_protocol_types` | **Solo definizioni di tipo** fondamentali per protocolli / GAT / predicati CBGR / reticolo di specializzazione, senza logica di verifica. Si colloca tra `verum_ast` e i crate dei tipi/SMT così che sia `verum_types` sia `verum_smt` possano dipenderne senza circolarità. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Livello 2 — Sistema di tipi e verifica {#layer-2-type-system-verification}

| Crate | Scopo | File principali |
|-------|-------|-----------------|
| `verum_types`        | Inferenza dei tipi, unificazione, tipi di raffinamento, tipi dipendenti, tipi cubici, coerenza dei protocolli, esaustività, risoluzione dei contesti, proprietà computazionali, inferenza di kind, varianza, tracciamento dell'uso QTT e indicizzazione sharded dei metadati `VRMETA2`. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Suite di analisi dei riferimenti a tre livelli (CBGR — riferimenti generazionali basati su capability). Tutte le analisi a tempo di compilazione che decidono se un riferimento `&T` può essere promosso dal Livello 0 (predefinito, verificato a runtime) al Livello 1 (dimostrato sicuro). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Livello SMT instradato per capability: esecutore a portafoglio su un trait adattatore di solver innestabile, archivio certificati, ponte per il replay delle prove, backend per raffinamenti / tipi dipendenti / esaustività, tattiche cubiche, ponte del kernel di separazione. L'interfaccia del backend è agnostica rispetto al solver; gli adattatori concreti risiedono dietro feature flag. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Logica di Hoare, VCGen, livelli di verifica graduale, valutazione delle tattiche, verificatore dipendente, replay dei certificati, punto di ingresso per la ri-verifica del kernel. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Checker portatile di termini di prova nativi con `#![forbid(unsafe_code)]`, senza dipendenze dal compilatore né da solver SMT. Contiene i checker di certificati duali `verum-native/1` (e `verum-native-funext/1`) a sostituzione (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`), l'ammissione al replay delimitato e l'isolamento del processo worker, l'esportazione verso Lean e il binario autonomo `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Nucleo del kernel fidato di prova in stile LCF.** Riesporta i checker duali sostituzione + NbE di `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) e fornisce il checker di meta universe-lift, alberi di prova, registro degli assiomi, batteria delle regole canoniche, registro differenziale dei kernel, dispatch degli intrinsic, type checking architetturale ATS-V, logica di separazione ed esportatori di schemi di correttezza che emettono il catalogo astratto a 38 regole dello schema di correttezza del kernel per Lean, Coq, Isabelle (frammento strutturale) e Agda (inventario) — distinto da `verum export`, che rifiuta in modo fail-closed l'esportazione di teoremi verso proof assistant esterni con codice di uscita `106`. Budget di audit: un singolo revisore in una sessione. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Verifica out-of-process delle prove dai sorgenti ed elaborazione con ambito delimitato (binario `verum-source-replay`). Elabora il sorgente esatto di Verum tramite `verum_fast_parser` in giudizi nativi portatili `verum_proof` ed esegue il replay non fidato all'interno di un processo worker host con risorse delimitate. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | IR tipizzato della pipeline — il contratto stabile tra `verum_ast` e `verum_kernel`, estratto affinché le fasi di verifica condividano un'unica IR anziché ri-derivare fatti dai nodi AST grezzi. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Formattazione degli errori, span, etichette, riquadri di codice e renderer diagnostici avanzati. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Risoluzione dei moduli, caricatore parallelo, controllo di coerenza, risolutore dei cog, gestione file-mount, propagazione delle informazioni di raffinamento, tabelle di visibilità ed esportazione. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Livello 3 — Esecuzione (VBC-first) {#layer-3-execution-vbc-first}

| Crate | Scopo | File principali |
|-------|-------|-----------------|
| `verum_vbc`     | Bytecode Verum (VBC): set di istruzioni, serializzatore/deserializzatore, formato archivio (`.vbca`), interprete (Livello 0), generazione di codice VBC da sorgente/IR tipizzato, monomorfizzatore, registro degli intrinsic, marshalling/trampolini FFI, linker in memoria, controlli CBGR a runtime. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backend LLVM (CPU, Livello 1 AOT) e MLIR (GPU, `@device(gpu)`). Esegue il lowering diretto dal VBC all'IR LLVM (più moduli di intrinsic `.ll` incorporati — zero shim C/C++) o ai dialetti GPU di MLIR; il lato LLVM copre gating per target-triple, registro delle syscall, IR per registri/SIMD/MMIO/interrupt e helper IR di runtime; il lato MLIR copre l'emissione di binari GPU AOT, il collegamento dei dialetti e il JIT sperimentale. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Livello 4 — Orchestrazione e strumenti {#layer-4-orchestration-tools}

| Crate | Scopo | File principali |
|-------|-------|-----------------|
| `verum_compiler`    | Orchestrazione della pipeline di compilazione: fasi, derive, igiene, caricatore di contesto da archivio, bootstrap della stdlib incorporata, caricamento del sidecar di metadati `VRMETA2`, archiviazione indirizzata per contenuto, compilatore incrementale, percorso a singolo modulo, pipeline a stadi, motore di lint, query semantiche, specifica del target, configurazione del linker, sistema dei profili. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Binario autonomo che produce `target/precompiled-stdlib/runtime.vbca` e il relativo file di metadati `VRMETA2`. Invocato da `verum_compiler/build.rs` quando il checksum BLAKE3 dell'archivio in cache è obsoleto. Resta fuori da `verum_cli` per evitare la dipendenza circolare di una CLI che necessita di un archivio incorporato per essere compilata. | `main.rs` |
| `verum_lsp`         | Implementazione del Language Server Protocol (LSP 3.17): completamento, diagnostica, hover, azioni sul codice, token semantici, validazione dei raffinamenti, suggerimenti di esaustività, suggerimenti CBGR, valori inline, gerarchia dei tipi, indice del workspace, parsing in modalità script. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Server del Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Host di Studio, analisi dei progetti, operazioni degli agenti revisionate, integrazione out-of-process delle prove sui sorgenti e UI browser del workspace. | `src/`, `ui/` |
| `verum_cli`         | Frontend a riga di comando (binario `verum`). Ospita tutti i sottocomandi: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Suite di test di integrazione end-to-end sull'intero workspace. | `lib.rs` |
| `verum_test_support` | Helper condivisi su cui si basano le suite di test, così che fixture e harness di misurazione dei tempi siano scritti una sola volta anziché per singolo crate. | `lib.rs` |

## Runner di conformità (`vcs/`) {#conformance-runners-vcs}

Cinque membri del workspace risiedono al di fuori di `crates/`. Fanno parte
della build del workspace Cargo anziché essere un repository separato.

| Crate | Scopo | File principali |
|-------|-------|-----------------|
| `vtest`  | Il runner della suite di conformità. Legge le direttive `@test:` / `@level:` / `@tier:` in cima a ciascuna specifica `.vr` ed esegue la fase indicata — parsing, typecheck, verifica, compilazione, esecuzione o confronto differenziale tra livelli. | `vcs/runner/vtest` |
| `vbench` | Runner dei benchmark per il livello `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (binario `vfuzz`) | Harness di fuzzing basato su proprietà sul corpus di conformità. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importa un grafo di teoria Isabelle, per il percorso di verifica incrociata con prover esterni. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Harness differenziale che confronta i motori di meta-esecuzione a tempo di compilazione sullo stesso input. | `vcs/differential/meta_engines` |

## Binding esterni {#external-bindings}

Il sotto-workspace `crates/llvm/` contiene i binding LLVM/MLIR in-tree:
Verum **non** usa `inkwell` né `melior`; la superficie LLVM/MLIR è
gestita internamente affinché il compilatore possa fissare esattamente
l'API LLVM 23.1.8 su cui si basa.

| Crate | Scopo |
|-------|-------|
| `verum_llvm_sys`      | Binding FFI a basso livello per LLVM e LLD, compilati da sorgenti locali. |
| `verum_llvm`          | Wrapper Rust sicuro sopra `verum_llvm_sys` con controllo granulare delle ottimizzazioni. |
| `verum_llvm_derive`   | Macro procedurali per `verum_llvm`. |
| `verum_mlir_sys`      | Binding FFI a basso livello per l'API C di MLIR. |
| `verum_mlir`          | Binding Rust sicuri sopra `verum_mlir_sys`. |
| `verum_mlir_macro`    | Macro procedurali per `verum_mlir`. |
| `verum_tblgen`        | Binding Rust sicuri per TableGen. |

Due ulteriori membri del workspace (`crates/cvc5-sys` e `crates/z3-src`, che
portano il totale del workspace a 43 membri insieme ai 41 crate elencati
nelle tabelle sopra) forniscono binding interni per i risolutori SMT consumati
esclusivamente da `verum_smt`. Il livello pubblico di verifica rimane agnostico
rispetto al solver e non vincola la semantica del linguaggio ad alcun fornitore
esterno di solver.

## Ordine di compilazione {#build-order}

`cargo` risolve automaticamente il DAG delle dipendenze; l'ordine
concettuale è:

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
13. verum_stdlib_precompiler  (strumento di build, invocato da verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Il sotto-workspace LLVM/MLIR in `crates/llvm/` viene compilato nel proprio
ordine interno (`*_sys` → `*_derive` / `*_macro` → wrapper sicuri) ed è
consumato da `verum_codegen` (e `verum_mlir` da `verum_vbc`).

## Vedi anche {#see-also}

- **[Panoramica dell'architettura](/it/docs/architecture/overview)** — come
  i crate si compongono nella pipeline a cinque livelli.
- **[Pipeline di compilazione](/it/docs/architecture/compilation-pipeline)**
  — fasi in ordine di esecuzione.
- **[Kernel fidato](/it/docs/architecture/trusted-kernel)** —
  cosa rientra e cosa non rientra nella TCB, e come `verum_proof` e
  `verum_kernel` mantengono ridotto il nucleo di verifica esportando al
  contempo il catalogo astratto a 38 regole dello schema di correttezza del
  kernel per Lean, Coq, Isabelle (frammento strutturale) e Agda (inventario)
  (distinto da `verum export`, che rifiuta l'esportazione di teoremi verso
  proof assistant esterni con codice di uscita `106`).
- **[Dettagli interni di CBGR](/it/docs/architecture/cbgr-internals)** —
  la suite di analisi all'interno di `verum_cbgr`.
- **[Bytecode VBC](/it/docs/architecture/vbc-bytecode)** —
  il formato e l'interprete al centro di `verum_vbc`.
