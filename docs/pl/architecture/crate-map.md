---
sidebar_position: 8
title: "Mapa pakietów (crate)"
description: "Dokumentacja Verum: Mapa pakietów (crate)."
locale: "pl"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/pl/docs/architecture/crate-map"
---

# Mapa pakietów (crate) {#crate-map}

Każdy pakiet (crate) w przestrzeni roboczej kompilatora Verum — wszystkie 43
elementy zadeklarowane w głównym `Cargo.toml` — wraz z jego rolą i
reprezentatywnymi punktami wejścia. Przestrzeń robocza jest pojedynczą
przestrzenią roboczą Cargo zakorzenioną w repozytorium; poniższy podział
`Warstwa 0 → Warstwa 4` odzwierciedla kolejność zależności budowania, a nie
układ katalogów.

## Szybki start {#quick-start}

Uruchom niewielki moduł, który ćwiczy cały stos pakietów kompilatora — od `verum_lexer` i `verum_fast_parser` przez `verum_types` aż po `verum_vbc`:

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

## Warstwa 0 — Fundament {#layer-0-foundation}

| Pakiet (crate) | Przeznaczenie | Kluczowe pliki |
|-------|---------|-----------|
| `verum_common` | Współdzielone prymitywy typów semantycznych (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), kanoniczne stałe układu CBGR oraz przesunięcia nagłówka alokacji — zależy od niego każdy inny pakiet kompilatora. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Scentralizowana hierarchia błędów: pojedynczy typ `VerumError` osiągalny z każdego pakietu, dzięki czemu błędy między pakietami komponują się bez dynamicznego pakowania błędów na stercie (boxing). | `error.rs`, `unified.rs`, `context.rs` |

## Warstwa 1 — Parsowanie {#layer-1-parsing}

| Pakiet (crate) | Przeznaczenie | Kluczowe pliki |
|-------|---------|-----------|
| `verum_lexer`        | Natywny, ręcznie napisany skaner bez zewnętrznych zależności ze stosowymi ramkami ograniczonymi do $O(1)$, a także bezstratne leksemowanie trywialnych tokenów (trivia) dla narzędzi IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Główny parser zejścia rekurencyjnego — bezpośrednio do AST bez narzutu drzewa bezstratnego. Aktywny parser używany przez potok kompilacji. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Parser IDE: bezstratny (`syntax_bridge::LosslessParser`) i przyrostowy (`IncrementalDocument`). Nie leży na ścieżce kompilacji — kompilację obsługuje `verum_fast_parser` — lecz jest używany przez `verum_lsp` do formatowania, diagnostyki i tokenów semantycznych, a także przez `vtest` i testy integracyjne. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Definicje węzłów AST, rejestr meta-funkcji (`meta_fn.rs`) oraz strukturalne kodowanie definicji źródłowych. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Pakiet makr proceduralnych (`#[derive(DefinitionNode)]`) generujący płytkie, strukturalnie ograniczone kodery pól dla tożsamości definicji `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Infrastruktura bezstratnego (czerwono-zielonego) drzewa składniowego używana przez formater, IDE oraz narzędzia do edycji strukturalnej. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Warstwa 1.5 — Współdzielone typy protokołów {#layer-1-5-shared-protocol-types}

| Pakiet (crate) | Przeznaczenie | Kluczowe pliki |
|-------|---------|-----------|
| `verum_protocol_types` | Fundamentalne **wyłącznie definicje typów** protokołów / GAT / predykatów CBGR / kraty specjalizacji, bez logiki weryfikacji. Leży pomiędzy `verum_ast` a pakietami typów/SMT, aby zarówno `verum_types`, jak i `verum_smt` mogły od niego zależeć bez zależności cyklicznych. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Warstwa 2 — System typów i weryfikacja {#layer-2-type-system-verification}

| Pakiet (crate) | Przeznaczenie | Kluczowe pliki |
|-------|---------|-----------|
| `verum_types`        | Wnioskowanie typów, unifikacja, typy uściślające, typy zależne, typy kubiczne, spójność protokołów, wyczerpywalność, rozwiązywanie kontekstów, własności obliczeniowe, wnioskowanie rodzajów (kind inference), wariancja, śledzenie użycia QTT oraz shardowane indeksowanie metadanych `VRMETA2`. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Trzypoziomowy zestaw analizy referencji (CBGR — referencje generacyjne oparte na uprawnieniach / Counter-Based Generation Reference). Wszystkie analizy czasu kompilacji rozstrzygające, czy referencja `&T` może zostać awansowana z Poziomu 0 (domyślnego, sprawdzanego w czasie wykonania) na Poziom 1 (udowodnionego jako bezpieczny). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Warstwa SMT z trasowaniem według możliwości: egzekutor portfelowy nad wymienną cechą adaptera solwera, magazyn certyfikatów, mostek odtwarzania dowodów, zaplecza typów uściślających / zależnych / wyczerpywalności, taktyki kubiczne, mostek jądra separacji. Interfejs backendu jest niezależny od solwera; konkretne adaptery kryją się za flagami funkcji (feature flags). | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Logika Hoare’a, VCGen, poziomy stopniowej weryfikacji, ewaluacja taktyk, weryfikator zależny, odtwarzanie certyfikatów, punkt wejścia ponownego sprawdzania w jądrze. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Przenośny weryfikator termów dowodowych z `#![forbid(unsafe_code)]`, bez zależności od kompilatora ani solwera SMT. Jest właścicielem podwójnego weryfikatora certyfikatów `verum-native/1` (oraz `verum-native-funext/1`) opartego na podstawianiu (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`), ograniczonego dopuszczania odtwarzania i izolacji procesów roboczych, eksportu do Lean oraz samodzielnego pliku binarnego `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Zaufane jądro dowodzenia w stylu LCF.** Ponownie eksportuje podwójne weryfikatory podstawiania + NbE z `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) i dostarcza weryfikator podnoszenia uniwersów meta, drzewa dowodów, rejestr aksjomatów, baterię reguł kanonicznych, różnicowy rejestr jąder, dyspozytor funkcji wewnętrznych (intrinsics), architektoniczne sprawdzanie typów ATS-V, logikę separacji oraz eksportery schematów poprawności emitujące abstrakcyjny 38-regułowy katalog schematów poprawności jądra dla Lean, Coq, Isabelle (fragment strukturalny) oraz Agda (inwentarz) — odrębny od `verum export`, który odmawia eksportu twierdzeń do zewnętrznych asystentów dowodzenia w trybie fail-closed z kodem wyjścia `106`. Budżet audytu: jeden recenzent podczas jednej sesji. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Pozaprocesowa weryfikacja dowodów źródłowych i zakresowa elaboracja (plik binarny `verum-source-replay`). Przekształca dokładny kod źródłowy Verum przez `verum_fast_parser` w przenośne osądy natywne `verum_proof` i uruchamia niezaufane odtwarzanie wewnątrz procesu roboczego hosta o ograniczonych zasobach. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | Typowany IR potoku — stabilny kontrakt między `verum_ast` a `verum_kernel`, wyodrębniony tak, aby etapy weryfikacji współdzieliły jeden IR zamiast ponownie wyprowadzać fakty z surowych węzłów AST. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Formatowanie błędów, przedziały źródłowe (spans), etykiety, ramki kodu oraz rozbudowane mechanizmy renderowania diagnostyki. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Rozwiązywanie modułów, równoległy loader, weryfikator spójności, mechanizm rozwiązywania `cog`, obsługa `file-mount`, propagacja informacji o uściśleniach, tabele widoczności i eksportów. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Warstwa 3 — Wykonywanie (VBC-first) {#layer-3-execution-vbc-first}

| Pakiet (crate) | Przeznaczenie | Kluczowe pliki |
|-------|---------|-----------|
| `verum_vbc`     | Kod bajtowy Verum (VBC): zestaw instrukcji, serializator/deserializator, format archiwum (`.vbca`), interpreter (Poziom 0), generowanie kodu VBC z typowanego źródła/IR, monomorfizator, rejestr funkcji wewnętrznych (intrinsics), marshalling/trampoliny FFI, konsolidator w pamięci, sprawdzenia CBGR w czasie wykonania. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Zaplecza LLVM (CPU, Poziom 1 AOT) i MLIR (GPU, `@device(gpu)`). Obniża VBC bezpośrednio do LLVM IR (plus wbudowane moduły funkcji wewnętrznych `.ll` — zero nakładek C/C++) lub dialektów GPU MLIR; strona LLVM obejmuje bramkowanie trójką docelową (target-triple), rejestr wywołań systemowych, IR rejestrów/SIMD/MMIO/przerwań oraz pomocniki IR czasu wykonania; strona MLIR obejmuje emisję binarnych artefaktów GPU AOT, infrastrukturę dialektów oraz eksperymentalny JIT. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Warstwa 4 — Orkiestracja i narzędzia {#layer-4-orchestration-tools}

| Pakiet (crate) | Przeznaczenie | Kluczowe pliki |
|-------|---------|-----------|
| `verum_compiler`    | Orkiestracja potoku kompilacji: fazy, derywacje, higiena, loader kontekstu archiwum, rozruch wbudowanego stdlib, ładowanie towarzyszących metadanych `VRMETA2`, pamięć adresowana treścią, kompilator przyrostowy, ścieżka jednomodułowa, potok etapowy, silnik lintera, zapytania semantyczne, specyfikacja celu, konfiguracja konsolidatora, system profili. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Samodzielny plik binarny tworzący `target/precompiled-stdlib/runtime.vbca` oraz towarzyszące mu metadane `VRMETA2`. Wywoływany przez `verum_compiler/build.rs`, gdy suma kontrolna BLAKE3 zbuforowanego archiwum jest nieaktualna. Pozostaje poza `verum_cli`, aby uniknąć problemu jajka i kury w CLI, które do zbudowania potrzebuje wbudowanego archiwum. | `main.rs` |
| `verum_lsp`         | Implementacja Language Server Protocol (LSP 3.17): uzupełnianie kodu, diagnostyka, podpowiedzi po najechaniu (hover), akcje kodu, tokeny semantyczne, walidacja uściśleń, podpowiedzi wyczerpywalności, podpowiedzi CBGR, wartości w linii, hierarchia typów, indeks przestrzeni roboczej, parsowanie w trybie skryptowym. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Serwer Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Host Verum Studio, analiza projektów, recenzowane operacje agentowe, pozaprocesowa integracja dowodów źródłowych oraz przeglądarkowy interfejs przestrzeni roboczej. | `src/`, `ui/` |
| `verum_cli`         | Interfejs wiersza poleceń (plik binarny `verum`). Mieści wszystkie podpolecenia: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Kompleksowy zestaw testów integracyjnych dla całej przestrzeni roboczej. | `lib.rs` |
| `verum_test_support` | Współdzielone pomocniki, na których budowane są zestawy testów, dzięki czemu mechanizmy przygotowawcze (fixtures) i pomiaru czasu pisze się raz, zamiast powielać je w każdym pakiecie. | `lib.rs` |

## Narzędzia uruchomieniowe zgodności (`vcs/`) {#conformance-runners-vcs}

Pięć elementów przestrzeni roboczej znajduje się poza katalogiem `crates/`. Są
one częścią budowania przestrzeni roboczej Cargo, a nie osobnym repozytorium.

| Pakiet (crate) | Przeznaczenie | Kluczowe pliki |
|-------|---------|-----------|
| `vtest`  | Narzędzie uruchomieniowe zestawu testów zgodności. Odczytuje dyrektywy `@test:` / `@level:` / `@tier:` na górze każdego pliku specyfikacji `.vr` i wykonuje wskazaną fazę — parsowanie, sprawdzanie typów, weryfikację, kompilację, uruchomienie lub porównanie różnicowe między poziomami. | `vcs/runner/vtest` |
| `vbench` | Narzędzie uruchomieniowe testów wydajnościowych dla poziomu `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (plik binarny `vfuzz`) | Zaprzęg fuzzingu opartego na własnościach nad korpusem zgodności. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importuje graf teorii Isabelle na potrzeby ścieżki weryfikacji krzyżowej z zewnętrznym systemem dowodzenia. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Zaprzęg różnicowy porównujący silniki wykonywania meta w czasie kompilacji na tym samym wejściu. | `vcs/differential/meta_engines` |

## Powiązania zewnętrzne {#external-bindings}

Podprzestrzeń robocza `crates/llvm/` zawiera utrzymywane w drzewie powiązania
LLVM/MLIR — Verum **nie** używa `inkwell` ani `melior`; interfejs LLVM/MLIR
jest utrzymywany wewnątrz drzewa, aby kompilator mógł przypiąć dokładnie tę
wersję API LLVM 23.1.8, na której polega.

| Pakiet (crate) | Przeznaczenie |
|-------|---------|
| `verum_llvm_sys`      | Niskopoziomowe powiązania FFI do LLVM i LLD, budowane ze źródeł lokalnych. |
| `verum_llvm`          | Bezpieczna nakładka w Rust na `verum_llvm_sys` z precyzyjną kontrolą optymalizacji. |
| `verum_llvm_derive`   | Makra proceduralne dla `verum_llvm`. |
| `verum_mlir_sys`      | Niskopoziomowe powiązania FFI do API C MLIR. |
| `verum_mlir`          | Bezpieczne powiązania w Rust nad `verum_mlir_sys`. |
| `verum_mlir_macro`    | Makra proceduralne dla `verum_mlir`. |
| `verum_tblgen`        | Bezpieczne powiązania w Rust do TableGen. |

Dwa dodatkowe elementy przestrzeni roboczej (`crates/cvc5-sys` oraz
`crates/z3-src`, zwiększające łączną liczbę elementów przestrzeni roboczej
do 43 obok 41 pakietów wymienionych w powyższych tabelach) dostarczają
wewnętrznych powiązań solwerów SMT konsumowanych wyłącznie przez `verum_smt`.
Publiczna warstwa weryfikacji pozostaje niezależna od solwera i nie wiąże
semantyki języka z żadnym zewnętrznym dostawcą solwerów.

## Kolejność budowania {#build-order}

`cargo` rozwiązuje skierowany graf acykliczny (DAG) zależności automatycznie;
koncepcyjna kolejność jest następująca:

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
13. verum_stdlib_precompiler  (narzędzie czasu budowania, wywoływane przez verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Podprzestrzeń robocza LLVM/MLIR w `crates/llvm/` buduje się we własnej
wewnętrznej kolejności (`*_sys` → `*_derive` / `*_macro` → bezpieczne nakładki)
i jest konsumowana przez `verum_codegen` (a `verum_mlir` przez `verum_vbc`).

## Zobacz także {#see-also}

- **[Przegląd architektury](/pl/docs/architecture/overview)** — jak pakiety
  składają się w pięciowarstwowy potok.
- **[Potok kompilacji](/pl/docs/architecture/compilation-pipeline)**
  — fazy w kolejności wykonywania.
- **[Zaufane jądro](/pl/docs/architecture/trusted-kernel)** —
  co należy, a co nie należy do TCB oraz jak `verum_proof` i `verum_kernel`
  utrzymują mały rdzeń sprawdzający przy jednoczesnym eksportowaniu
  abstrakcyjnego 38-regułowego katalogu schematów poprawności jądra dla Lean,
  Coq, Isabelle (fragment strukturalny) oraz Agda (inwentarz) (odróżnionym
  od `verum export`, które odmawia eksportu twierdzeń do zewnętrznych
  asystentów dowodzenia z kodem wyjścia `106`).
- **[Wnętrze CBGR](/pl/docs/architecture/cbgr-internals)** —
  zestaw analiz wewnątrz `verum_cbgr`.
- **[Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)** —
  format i interpreter będące sercem `verum_vbc`.
