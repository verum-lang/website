---
sidebar_position: 92
title: "Spójność międzystronowa — testy przypięcia jądro ↔ Verum"
description: "Jak deklaracje `core.architecture.*` po stronie Verum pozostają spójne z typami wyliczeniowymi, strukturami i funkcjami pomocniczymi `verum_kernel::arch*` po stronie Rusta. Dyscyplina przypięć, wykrywanie dryfu i pełny dwukierunkowy wykaz."
slug: "/pl/docs/architecture-types/cross-side-pin"
locale: "pl"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Spójność międzystronowa — testy przypięcia jądro ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V dzieli swoją implementację na dwie strony:

- **Strona Verum** (`core/architecture/*.vr`) to powierzchnia, którą
  widzą cogi podczas pisania `@arch_module(...)` oraz funkcji
  pomocniczych analizy na czystych danych: typy, warianty, funkcje
  pomocnicze i aksjomaty `@kernel_discharge(...)`.
- **Strona jądra** (`crates/verum_kernel/src/arch*.rs`) to
  implementacja w języku Rust, która parsuje `@arch_module(...)`,
  buduje obiekty `Shape`, uruchamia katalog 46 wzorców
  (`AP-001`..`AP-046`) oraz rozładowuje niezmienniki architektoniczne
  poprzez operacje wewnętrzne (intrinsics).

Obie strony muszą się zgadzać. Parser akceptuje ciąg nazwy wariantu
`"Check"`, aby zbudować `verum_kernel::arch::Tier::Check`; gdyby typ po stronie Verum miał
nazwę `Tier.TierCheck`, żaden cog nie mógłby wytworzyć deklaracji
możliwej do sparsowania. Zestaw testów przypięcia międzystronowego
eliminuje tę kategorię cichego dryfu.

## 1. Co pozostaje zsynchronizowane {#1-what-stays-in-sync}

Dyscyplina przypięć obejmuje **każdy współdzielony wariant, każdy
znacznik wariantu, każdą przypiętą funkcję pomocniczą, każdy rozmiar
rejestru i każdy stabilny kod RFC** architektonicznego systemu typów.
Pełny dwukierunkowy wykaz we wszystkich modułach `core/architecture/*.vr`
oraz `crates/verum_kernel/src/arch*.rs` znajduje się w §10.

### 1.1 Prymitywy uprawnień i granic {#1-1-capability-boundary-primitives}

| Element | Strona Verum | Strona jądra | Kształt / warianty |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (rekord) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 pól |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 pola |

### 1.2 Cykl życia / fundament / poziom / warstwa (stratum) {#1-2-lifecycle-foundation-tier-stratum}

| Element | Strona Verum | Strona jądra | Warianty |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 kanonicznych + 2 starsze) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Prymitywy CVE (Konstruktywne / Weryfikowalne / Wykonywalne) {#1-3-cve-primitives-constructive-verifiable-executable}

| Element | Strona Verum | Strona jądra | Kształt / warianty |
|---|---|---|---|
| `Purpose` (rekord) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 pola (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 pól |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 pola (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 pól |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (rekord) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 pola |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 pola |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 pola |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Taksonomia defektów {#1-4-defect-taxonomy}

| Element | Strona Verum | Strona jądra | Kształt / warianty |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 pól |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 pól |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | rekord (skrócone lustro po stronie Verum / pełny kontekst jądra) |

### 1.5 Poziom korpusu {#1-5-corpus-level}

| Element | Strona Verum | Strona jądra | Kształt / warianty |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | rekord |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | rekord |

W przypadku parsowania atrybutów `core.architecture.parse.ArchParseError`
odzwierciedla 5 kanonicznych wariantów błędów Verum (`UnknownField`,
`InvalidValue`, `MissingRequired`, `UnknownVariant`,
`NotAnArchModuleAttribute`) i implementuje `Display`, `Debug`, `PartialEq`
oraz `Eq`, natomiast `verum_kernel::arch_parse::ArchParseError` dodaje
szósty wariant wyłącznie po stronie jądra, `DuplicateDeclaration`, dla
powtórzonych deklaracji lub pól bez niejawnego pierwszeństwa nadpisywania.

### 1.6 Spójność funkcji pomocniczych {#1-6-helper-function-alignment}

Zestaw testów przypięcia wymusza, aby przypięte metody `tag()` / `code()` /
`rank()` / predykaty po stronie jądra posiadały odpowiadające im
funkcje `public fn` po stronie Verum w plikach `core/architecture/*.vr`:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 ergonomicznych konstruktorów uprawnień w `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 ergonomiczne konstruktory `ExpirationPolicy`
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Kontrakt testów przypięcia {#2-the-pin-test-contract}

Zestaw testów przypięcia międzystronowego znajduje się w pliku
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (uruchamianym przez
`cargo test -p verum_kernel --test k_arch_v_alignment`) i organizuje swoje
niezmienniki w dziewięć pasm strukturalnych:

| Pasmo | Zakres |
|---|---|
| Spójność wariantów i formatów | Zbiór wariantów oraz ciągi znaczników każdego współdzielonego typu wyliczeniowego (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, prymitywy CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Przypięcia wykazów i domknięć | Dokładne rozmiary wykazów (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) oraz wyczerpujące 27-komórkowe `seven_configurations_closure_exhaustive` |
| Obecność modułów i reeksportów | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` oraz sąsiednie reeksporty w `core/architecture/mod.vr` |
| Obecność funkcji pomocniczych, parsera i testów sprawdzających | Funkcje `check_*` dla wszystkich 46 antywzorców, testy i aksjomaty red-team, typowane parsery atrybutów, pomocnicze typy atrybutów oraz funkcje operacjonalizacji dla `counterfactual`, `adjunction` i `yoneda` |
| Pokrycie biblioteki standardowej i rejestr | Pokrycie `@arch_module(...)` w `core/math/`, `core/verify/`, `core/proof/`, powszechne pokrycie w `core/` oraz porównanie `frameworks/registry.vr` z `frameworks/mod.vr` |
| Ontologia uprawnień i dane red-team | Statyczna metoda jądra `canonical_capability_registry()` (7 kanonicznych znaczników) ↔ `capability_ontology.vr` oraz propagacja `PhaseInputs` |
| Potok kompilatora i wnioskowanie o uprawnieniach | `Session.arch_shape_registry`, gniazda międzycogowe `PhaseInputs`, agregacja cytowań `@framework` w skali modułu, ontologia wnioskowania o uprawnieniach na poziomie ciała oraz analizatory AST |
| Przechodzący analizator rówieśników (peer walker) | Przechodzący w głąb (DFS) walker `arch_transitive.rs`, propagacja `PhaseInputs`, mechanizmy rozwiązywania w `Session` oraz test aktywności dla głębokości `≥ 2` |
| Higiena plików publicznych | `pin_no_internal_references_in_arch_vr` gwarantuje, że pliki `core/architecture/*.vr` nie zawierają odwołań do ścieżek specyfikacji wewnętrznych |

**Trzy niezmienniki strukturalne:**

1. **Równość zbiorów wariantów.** Dla każdego przypiętego typu
   wyliczeniowego z §1 zbiór znaczników wariantów generowany przez metody
   `tag()` / `code()` / `name()` po stronie jądra jest równy
   przypiętemu wykazowi kanonicznemu, a każdy odpowiadający mu token
   wariantu istnieje po stronie Verum.
2. **Przypięcie rozmiaru wykazu.** Każda funkcja pomocnicza pełnego
   wykazu (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) jest przypięta do swojego
   dokładnego rozmiaru lub wyczerpującej dziedziny. Rozszerzenie katalogu
   wymaga jednoczesnej aktualizacji przypięcia w tym samym zestawie zmian.
3. **Obecność funkcji pomocniczych.** Każda funkcja pomocnicza
   operacjonalizacji musi istnieć jako `public fn <helper_name>` w
   `core/architecture/*.vr`, podczas gdy system typów Rusta wymusza jej
   odpowiednik po stronie jądra.

Gdy CI uruchamia zestaw przypięć, dryf w dowolnym kierunku kończy się
błędem z diagnostyką wskazującą brakujący lub niezgodny element.

## 3. Dlaczego prawdziwy test zamiast komentarza {#3-why-a-real-test-rather-than-a-comment}

Komentarze twierdzące, że „spójność międzystronowa jest przypięta”, bez
wykonywalnego testu tworzą *kłamliwy niezmiennik*: deklaracja po stronie
Verum może po cichu rozjechać się z parserem jądra (na przykład
deklarując `| TierCheck`, gdy `verum_kernel::arch_parse::parse_tier` akceptuje
wyłącznie `"Check"`). Test `pin_tier_variants_aligned` jawnie sprawdza
zarówno to, że `| Check` jest obecne, jak i to, że `| TierCheck` jest
nieobecne, przekształcając regułę spójności w wymuszane podczas
kompilacji sprawdzenie zamiast opisu słownego.

## 4. Dodawanie nowego wariantu — przepływ pracy {#4-adding-a-new-variant-the-workflow}

Dodanie nowego pojęcia architektonicznego (nowego wariantu `Capability`,
nowego etapu `Lifecycle` lub nowego kodu antywzorca) przebiega według
ustalonego schematu zmian:

1. **Najpierw zaktualizuj stronę jądra.** Dodaj wariant typu
   wyliczeniowego Rusta w `crates/verum_kernel/src/arch*.rs`, jego gałąź
   w `tag()` / `code()` / `name()` oraz ewentualne metody w `impl` lub
   rozszerzenia `check_*`.
2. **Zaktualizuj stronę Verum.** Dodaj wariant do odpowiedniego pliku
   `core/architecture/*.vr`, a także jego gałąź funkcji pomocniczej
   `public fn` oraz reeksport w `core/architecture/mod.vr`, jeśli ma
   zastosowanie.
3. **Zaktualizuj test przypięcia.** Zwiększ oczekiwany rozmiar wykazu
   i dodaj nowy wariant/znacznik/sprawdzenie do
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Zaktualizuj dokumentację.** Rozszerz odpowiednią stronę katalogu
   (antywzorce, prymitywy, MTAC, CVE), aby opisać nowy wariant.

Zestaw zmian pomijający którykolwiek z kroków w kodzie natychmiast
nie przechodzi CI.

## 5. Przypięcia dyscypliny biblioteki standardowej {#5-stdlib-discipline-pins}

Oprócz spójności powierzchni jądro ↔ Verum, test `k_arch_v_alignment.rs`
wymusza niezmienniki dyscypliny biblioteki standardowej dla `core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Każdy plik `.vr` bezpośrednio pod `core/math/` musi zawierać deklarację
samozaświadczenia `@arch_module(...)` (z dolnym limitem co najmniej
60 plików). Podkatalogi (`frameworks/`, `foundations/`) są sprawdzane
przez przypięcie powszechnego pokrycia oraz przypięcie rejestru.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Każdy publiczny cel `mount core.math.frameworks.X` w
`core/math/frameworks/mod.vr` musi być zarejestrowany za pomocą
`registry_register(r, framework_record_new(...))` w
`core/math/frameworks/registry.vr`:

- Wszystkie 15 kanonicznych celów `mount` (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) występuje w `mod.vr`.
- Wszystkie 29 zarejestrowanych frameworków — 15 poziomu Standard
  (7 pakietów cytowań + 6 implementacji fundamentalnych
  `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff` +
  `diakrisis` + `actic.raw`) oraz 14 wpisów VerifiedExtension
  (4 rozszerzenia diakrisis + 4 katalogi MSFS + 6 wpisów arytmetyki
  ograniczonej) — występuje w `registry.vr`.
- Funkcje `populate_full_canonical` oraz
  `expected_full_canonical_count()` są udostępniane i odpowiadają
  dokładnej liczbie 29 rejestracji.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Wszystkie dwanaście plików w `core/architecture/*.vr` nie może zawierać
żadnych odwołań do ścieżek specyfikacji wewnętrznych, utrzymując
powierzchnię biblioteki standardowej samowystarczalną.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Statyczna funkcja jądra
`verum_kernel::arch::canonical_capability_registry()` zwraca te same
7 kanonicznych znaczników uprawnień (`logger`, `metrics`, `tracing`,
`config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`),
które zadeklarowano w `core/architecture/capability_ontology.vr`.
Dodanie nowego kanonicznego uprawnienia wymaga jednoczesnej aktualizacji
obu stron oraz tego przypięcia.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` domyślnie wypełnia
`DiagnosticContext.capability_ontology_registry` z
`canonical_capability_registry()`, aktywując testy ontologii własnych
uprawnień AT-1 w rzeczywistych kompilacjach zamiast wyłącznie w
izolowanych testach jednostkowych.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` wywołuje
`run_arch_phase_one_with` (a nie gołe `run_arch_phase_one`) i konstruuje
`PhaseInputs` z `foreign_foundation_constructs` wydobytym przez
`extract_foreign_foundation_constructs`, aktywując
`AP-026 FoundationContentMismatch` w rzeczywistych kompilacjach.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Każdy plik `.vr` bezpośrednio pod `core/verify/` i `core/proof/` musi
zawierać deklarację samozaświadczenia `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

Biblioteka standardowa `core/` utrzymuje **100% pokrycia `@arch_module`**
we wszystkich plikach `.vr` definiujących moduły: każdy plik `.vr`
rekurencyjnie pod `core/` (z wyłączeniem `target/`), który parsuje się z
nagłówkiem `module core...;`, musi zawierać poprawne metadane granicy
modułu `@arch_module(...)` akceptowane przez
`verum_fast_parser::FastParser` oraz
`verum_kernel::arch_parse::declared_arch_shape_of_module`. Sprawdza to
pełne pokrycie deklaracjami bez nieadnotowanych plików definiujących moduły
(a nie pokrycie dowodami ani zgodność modułu), poparte progiem bezpieczeństwa
regresji w `k_arch_v_alignment.rs` (co najmniej 1500 adnotowanych cogów)
chroniącym przed przypadkowym usunięciem katalogu. Pliki bez nagłówka
`module core...;` są automatycznie pomijane.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Trzy przypięcia operacjonalizacji potwierdzają, że pliki
`core/architecture/counterfactual.vr`, `adjunction.vr` oraz `yoneda.vr`
dostarczają pełną powierzchnię funkcji pomocniczych `public fn` dla
znaczników, predykatów i przypięć poprawności.

## 6. Przypięcia potoku kompilatora i wnioskowania o uprawnieniach {#6-compiler-pipeline-and-capability-inference-pins}

Sześć przypięć blokuje granicę między `verum_kernel` a `verum_compiler`,
aby rozwiązywanie międzycogowe oraz wnioskowanie o uprawnieniach na
poziomie ciała działały w rzeczywistych kompilacjach:

- **`pin_phase_inputs_cross_cog_fields_present`** — weryfikuje, że
  `PhaseInputs` udostępnia `composed_foundations`, `cited_lifecycles`
  oraz `callee_tiers`, a `run_arch_phase_one_with` propaguje wszystkie
  trzy do `DiagnosticContext` (aktywując `AP-005`, `AP-009` i `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — weryfikuje,
  że `verum_compiler::session::Session` udostępnia
  `arch_shape_registry`, `register_arch_shape`,
  `resolve_composed_foundations`, `resolve_cited_lifecycles` oraz
  `resolve_callee_tiers`, a `ats_v_phase.rs` wywołuje je przez
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`**
  — weryfikuje, że `ats_v_phase.rs` przechodzi przez `module.items` za
  pomocą `collect_module_wide_foreign_foundations(module)`, dzięki czemu
  `AP-026` widzi cytowania `@framework(...)` w całym ciele modułu.
- **`pin_capability_inference_ontology_present`** — weryfikuje, że
  `verum_kernel::arch_capability_inference::ontology_size()` wynosi co
  najmniej 30 wpisów, kanoniczne ścieżki biblioteki standardowej (takie
  jak `core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`)
  rozwiązują się przez `lookup_capability`, a nieznane ścieżki zwracają
  `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** —
  weryfikuje, że `PhaseInputs.inferred_used_capabilities` propaguje się
  do `DiagnosticContext.inferred_used_capabilities` dla `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  weryfikuje, że `ats_v_phase.rs` spina zarówno przechodzenie
  per-element (`infer_used_capabilities_in_item`), jak i wierszowe
  przechodnie wnioskowanie modułowe (`infer_module_summaries`,
  `extract_module_facts`, `walk_expr_for_facts`) poprzez
  `lookup_capability`.

## 7. Przypięcia przechodzącego analizatora rówieśników {#7-transitive-peer-walker-pins}

Przechodnie wieloskokowe domknięcie (`AP-019` + `AP-024`) ma własne
czteroprzypięciowe pasmo blokujące granicę jądro ↔ kompilator dla
międzycogowego przechodzenia w głąb (DFS).

Walker znajduje się po stronie jądra w
`crates/verum_kernel/src/arch_transitive.rs`. Dwa adaptery polityk
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) składają się na
`for_each_transitive_peer` i filtrują odwiedziny według `depth ≥ 2` —
bezpośrednie sprawdzenia jednoskokowe są już obsługiwane przez
standardową powierzchnię rozwiązywania rówieśników. `Session` kompilatora
udostępnia `resolve_transitive_lifecycle_regressions` oraz
`resolve_foundation_downgrades`, wypełniając odpowiadające pola
`PhaseInputs` (`transitive_lifecycle_regressions`,
`foundation_downgrades`), które propagują się do `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Sprawdza, że `crates/verum_kernel/src/arch_transitive.rs` dostarcza
kanoniczną powierzchnię:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` to bezpieczne względem cykli ograniczenie
głębokości.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Sprawdza zarówno to, że `PhaseInputs` udostępnia
`transitive_lifecycle_regressions` oraz `foundation_downgrades`, jak i
to, że `run_arch_phase_one_with` propaguje je do `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Sprawdza, że `crates/verum_compiler/src/session.rs` udostępnia
`resolve_transitive_lifecycle_regressions` oraz
`resolve_foundation_downgrades`, a
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` wywołuje je i
wypełnia odpowiadające pola `PhaseInputs`.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Funkcjonalne przypięcie aktywności, które konstruuje rejestr trzech
cogów (twierdzenie `start` → twierdzenie `A` → hipoteza `B`), wywołuje
`resolve_transitive_lifecycle_regressions` i sprawdza, czy raportowany
jest dokładnie jeden łańcuch regresji z `intermediate = "A"` oraz
`terminal = "B"`. Bezpośrednia krawędź `start → A` nie ulega regresji;
naruszenie powoduje dopiero łańcuch o głębokości 2 przez `A` do `B`.

Każdy dodatkowy wieloskokowy mechanizm rozwiązywania w tym paśmie składa
się na `for_each_transitive_peer` zamiast powielać przechodzenie DFS i
zapobieganie cyklom.

## 8. Integracja z pakietem diagnostycznym {#8-diagnostic-bundle-integration}

Bramka `verum audit --arch-discharges` (wywoływana również przez
`verum audit --bundle`, która emituje diagnostykę wykonania powiązaną z
przebiegiem i flagą `l4_load_bearing: false`) iteruje po statycznej
liście `arch_intrinsics` w `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` przypina wszystkie **20**
wpisów przechodzonych przez `audit.rs`:

- **Bazowe (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Powierzchniowe (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Silnik operacyjny (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Domknięcia red-team (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Ponadto `crates/verum_kernel/src/intrinsic_dispatch.rs` oraz
`core/architecture/anti_patterns.vr` rejestrują **8 operacji
wewnętrznych CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), co daje łącznie 28 operacji
wewnętrznych `kernel_arch_*` w tablicy rozsyłania jądra.

## 9. Odsyłacze {#9-cross-reference}

- [Powierzchnia operacjonalizacji](./operationalisation.md)
- [Modelowanie zagrożeń adwersarialnych — zamknięte wektory ataku](./red-team.md)
- [Przegląd katalogu antywzorców](./anti-patterns/overview.md)

## 10. Pełny dwukierunkowy wykaz różnic {#10-full-bidirectional-inventory-diff}

Ekosystem typów architektonicznych dzieli się na trzy strefy w obrębie
`core/architecture/*.vr` oraz `crates/verum_kernel/src/arch*.rs`.

### 10.1 Strefa współdzielona lustrzana (84 typy) {#10-1-shared-zone-47-types-alignment-pinned}

Deklaracje zarówno w Ruście (`pub enum` / `pub struct` w
`crates/verum_kernel/src/arch*.rs`), jak i w Verum (`public type` w
`core/architecture/*.vr`) istnieją dla **84 typów** w dziesięciu
sparowanych modułach:

| Sparowany moduł (`core/architecture/` ↔ `verum_kernel::`) | Liczba | Typy |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Prymitywy uprawnień/granic, cyklu życia/fundamentu/poziomu/warstwy, CVE, punktów stałych, defektów, `CapabilityFieldPresence` oraz `ModuleShape`/`Shape` wymienione w §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 wariantów Verum implementujących `Display`, `Debug`, `PartialEq`, `Eq`; jądro dodaje szósty wariant `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Główne typy wyliczeniowe, rozmiary wykazów oraz powierzchnie funkcji
pomocniczych w tych dziesięciu modułach są przypięte przez
`crates/verum_kernel/tests/k_arch_v_alignment.rs` i reeksportowane przez
`core/architecture/mod.vr`.

### 10.2 Strefa wyłącznie po stronie jądra (24 typy) — wnętrzności parsera, fazy i solwera {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Te typy Rusta istnieją wyłącznie po stronie jądra, ponieważ stanowią
**wewnętrzne reprezentacje atrybutów, hydraulikę faz, deskryptory sond,
stan wnioskowania wierszowego lub stan walkera DFS**, których kod
użytkownika `.vr` nigdy nie konstruuje bezpośrednio:

| Plik | Typy wyłącznie po stronie jądra | Rola |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Tablica metadanych cyklu życia dla poszczególnych wariantów oraz sparsowane ładunki atrybutów `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` i `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Klasyfikacja i metadane pasm katalogu oraz wewnętrzne dane wejściowe defektów dla `AP-006`, `AP-009`, `AP-024` i `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Statyczny wpis tablicy ontologii ścieżka wywołania → `Capability` dla wnioskowania na poziomie ciała |
| `arch_phase.rs` | `PhaseInputs` | Dostarczane przez kompilator dane wejściowe przekazywane przez `run_arch_phase_one_with` do `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Typy syntetycznej uprzęży sond aktywności do autotestowania antywzorców |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Stan solwera wielopoliczbowego (wierszowo-polimorficznego) międzyproceduralnego wnioskowania o uprawnieniach |
| `arch_transitive.rs` | `PeerVisit` | Rekord odwiedzin pojedynczego kroku emitowany przez `for_each_transitive_peer` |

Utrzymywanie przejściowych wnętrzności parsera, faz i solwera po
stronie jądra zapobiega wiązaniu modułów `.vr` widocznych dla
użytkownika z niestabilnymi wewnętrznymi układami kompilatora.

### 10.3 Strefa wyłącznie po stronie Verum (1 typ) — rekord rejestru ontologii uprawnień {#10-3-verum-only-zone-37-types-analysis-libraries}

| Moduł | Typ wyłącznie po stronie Verum | Przeznaczenie |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Rekord rejestru dla pojedynczego uprawnienia (`name`, opis, flaga uprzywilejowania, metadane wycofania) wspierający `ATS_V_CANONICAL_CAPABILITIES` dla domknięcia AT-1 |

Po stronie jądra `verum_kernel::arch::canonical_capability_registry()`
udostępnia kanoniczne nazwy znaczników bezpośrednio jako `Vec<String>`,
a `pin_capability_ontology_aligned` weryfikuje dokładną równość zbiorów
znaczników po obu stronach.

### 10.4 Jak czytać wykaz {#10-4-reading-the-inventory}

Aby przeprowadzić audyt stanu spójności dla danego pojęcia (na przykład
`ResourceTag` lub `CounterfactualReport`):

1. Odszukaj typ w §1 lub §10.1, aby potwierdzić jego moduł po stronie
   Verum oraz odpowiednik po stronie jądra.
2. Otwórz `crates/verum_kernel/tests/k_arch_v_alignment.rs` i znajdź
   pasujące przypięcie:
   - Przypięcia na poziomie wariantów (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators` itd.).
   - Przypięcia modułów i funkcji pomocniczych
     (`pin_composition_module_present`, `pin_corpus_module_present`,
     `pin_phase_module_present`, `pin_parse_module_present`,
     `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Przypięcia reeksportów i pokrycia biblioteki standardowej
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
