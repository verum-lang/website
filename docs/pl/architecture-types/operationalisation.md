---
sidebar_position: 90
title: "Operacjonalizacja — funkcje pomocnicze na czystych danych i kotwice poprawności"
description: "Jak pojęcia metodologiczne ATS-V są udostępniane jako `public fn` po stronie Verum: rangi cyklu życia, dopuszczalność warstw, subsumcja fundamentów, klasyfikacje modalne i listy obserwatorów. Oraz dyscyplina kotwic poprawności wykrywająca rozbieżności przed CI."
slug: "/pl/docs/architecture-types/operationalisation"
locale: "pl"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Operacjonalizacja — funkcje pomocnicze na czystych danych i kotwice poprawności {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V funkcjonuje na trzech warstwach:

1. **Powierzchnia deklaratywna** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … składnia, za pomocą której cogi same siebie adnotują.
2. **Operacjonalizacja** — funkcje pomocnicze `public fn` w plikach `.vr`,
   które obliczają metodologicznie istotne własności na podstawie typów
   powierzchniowych: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Rozstrzyganie w jądrze (kernel-discharge)** — aksjomaty `@kernel_discharge(...)`
   dla niezmienników, których powierzchnia deklaratywna nie może rozstrzygnąć
   lokalnie (wnioskowanie przepływu uprawnień, analiza poziomu ciała funkcji,
   zautomatyzowana weryfikacja formalna).

Na tej stronie zestawiono warstwę drugą oraz **kotwice poprawności
(soundness pins)** — funkcje po stronie Verum, które wykrywają rozbieżności
pomiędzy samymi funkcjami pomocniczymi.

## 1. Dlaczego trzecia warstwa {#1-why-a-third-layer}

Własność rozstrzygalna na podstawie samych typów powierzchniowych — jak
`lifecycle_rank`, czyli wyrażenie `match` o dziewięciu gałęziach — nie powinna
być ukryta za aksjomatem jądra. Ukrywanie obliczeń na czystych danych za FFI
psuje trzy rzeczy:

1. **Odkrywalność.** LSP nie może uzupełniać pól, których edytor nie potrafi
   ewaluować. `@arch_module(lifecycle: …)` powinno umożliwiać edytorowi
   obliczenie rangi bezpośrednio na miejscu.
2. **Dowody po stronie Verum.** Twierdzenia dotyczące porządku cyklu życia,
   subsumcji fundamentów itd. wymagają predykatów Verum, a nie funkcji Rusta.
3. **Rozbieżność międzystronna.** Bez odpowiednika po stronie Verum nie ma
   czego ze sobą porównywać — funkcja w Ruście po cichu staje się jedynym
   źródłem prawdy.

Warstwa operacjonalizacji rozwiązuje ten problem: funkcje pomocnicze żyją
w plikach `.vr` tuż obok swoich typów; cogi dowodzą nad nimi własności;
test kotwicy międzystronnej porównuje obie strony.

## 2. Funkcje pomocnicze udostępniane przez `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Ergonomiczny konstruktor `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Ergonomiczny konstruktor `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Ergonomiczny konstruktor `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Ergonomiczne konstruktory `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Ergonomiczne konstruktory `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Ergonomiczne konstruktory `Capability.Network(...)` (6 funkcji). |
| `tier_tag(t)`                          | `Tier → Text`                        | Stabilny jednożetonowy znacznik dla JSON audytowego. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Zgodność wywołujący–wywoływany — identyczność, przynależność do zbioru `MultiTier` lub jawny pomost (`Check` jest niezgodny z poziomami wykonywalnymi). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Stabilny znacznik audytowy. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Prawda wtedy i tylko wtedy, gdy `s ≠ LAbs` (domknięcie granicy α AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Stabilny znacznik audytowy. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Zwrotność + kanoniczne inkluzje: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Stabilny znacznik audytowy. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Jednoznakowy glif CVE (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O` oraz historyczne `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Zbiór częściowo uporządkowany rang dla `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Prawda wtedy i tylko wtedy, gdy cyklem życia jest `[I]` Interpretation (zabronione w dojrzałym korpusie). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Stabilny znacznik dla trzech sensów z §2.3.0 (`structural_readiness` jest kanoniczny dla E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Prawda wtedy i tylko wtedy, gdy sens jest kanoniczną treścią CVE-E (wyłącznie `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Stabilny znacznik dla wariantów substratu z §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Wartość domyślna dla adnotacji ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Stabilny znacznik dla wariantów zakotwiczenia z §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Wartość domyślna dla artefaktów natywnych dla Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Stabilny znacznik dla progu K w zadeklarowanym `Purpose`. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Stabilny znacznik dla progu V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Stabilny znacznik dla progu E (w sensie `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Domyślny nieokreślony cel; cogi w trybie ścisłym `[T]` POWINNY go nadpisywać. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Stabilny znacznik dla rodzaju defektu architektonicznego z §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Stabilny znacznik dla ścieżki rozwiązania z §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Inteligentne konstruktory dla klas punktów stałych własności uniwersalnych. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Stabilny znacznik dla klasy punktu stałego z §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Prawda wtedy i tylko wtedy, gdy `Banach`, `Tarski` lub `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Konstruktor domyślny (wyłącznie do testów); cogi produkcyjne POWINNY podawać konkretne ścieżki `operator`/`fixed_point`. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Pusty rekord deklaracji; wartości domyślne uzupełniane podczas audytu. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — liczba obecnych osi CVE. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Prawda wtedy i tylko wtedy, gdy obecne są wszystkie trzy osie. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Stabilny znacznik (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Totalne odwzorowanie migracji o 27 gałęziach z `CveAxisMode³` na produktywne glify CVE. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Stabilny znacznik audytowy. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Ścisły porządek na drabinie ν Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Stabilny znacznik audytowy. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Zachowawczy schemat dla nierozstrzygniętych uprawnień niestandardowych (`Custom`). |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | Pustosłowny `ModuleShape` dla cogów bez `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Stabilny znacznik audytowy. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Chronologiczny porządek częściowy; `false` dla par nieporównywalnych. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Prawda wtedy i tylko wtedy, gdy `d.chosen` to `Maybe.Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Stabilny znacznik audytowy. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | Kanoniczna lista 5 obserwatorów (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Stabilny znacznik audytowy. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Prawda wtedy i tylko wtedy, gdy `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Prawda wtedy i tylko wtedy, gdy `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Stabilny znacznik audytowy. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Lustrzana równość par `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Stabilny kod RFC `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Kanoniczna krótka nazwa. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Wszystkie 46 kodów (`AP-001`..`AP-046`) do przeglądów w czasie wykonania. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Prawda wtedy i tylko wtedy, gdy `c` należy do pasma uczciwości dowodowej (`AP-041`..`AP-046`). |
| `severity_tag(s)`                 | `Severity → Text`                | Stabilny znacznik audytowy. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Domyślna inicjalizacja dla kontekstu dostarczanego przez wywołującego. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Prawda wtedy i tylko wtedy, gdy kompozycja się powiodła. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Stabilny znacznik audytowy (`composed` lub `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Liczba naruszeń w wyniku `Rejected`. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Stabilny znacznik audytowy. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Kanoniczna krótka nazwa. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Cztery bazowe niezmienniki. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Pusty początkowy akumulator. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Prawda wtedy i tylko wtedy, gdy `r.violations` jest puste. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Prawda wtedy i tylko wtedy, gdy brak błędów parsowania ORAZ brak naruszeń. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Pusty początkowy akumulator. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Prawda wtedy i tylko wtedy, gdy każdy moduł jest nośny (load-bearing). |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Suma naruszeń we wszystkich modułach. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Suma błędów parsowania we wszystkich modułach. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Liczba modułów z jawną adnotacją `@arch_module(...)`. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Prawda wtedy i tylko wtedy, gdy każdy krok kompozycji się powiódł. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Stabilny znacznik audytowy. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | 13 zakotwiczonych bazowych nazw pól `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Kotwica: rozmiar listy bazowej wynosi dokładnie 13. |

`core.architecture.parse.ArchParseError` udostępnia 5 kanonicznych
wariantów błędów Verum (`UnknownField`, `InvalidValue`, `MissingRequired`,
`UnknownVariant`, `NotAnArchModuleAttribute`) oraz implementuje `Display`,
`Debug`, `PartialEq` i `Eq` (natomiast `verum_kernel::arch_parse::ArchParseError`
dodaje 6. wariant dostępny wyłącznie w jądrze, `DuplicateDeclaration`,
dla powtarzających się deklaracji lub pól).

Oprócz 13 zakotwiczonych bazowych nazw pól (`exposes`, `requires`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), `verum_kernel::arch_parse::parse_arch_module`
akceptuje pola rekordowe `declarations` (`ShapeDeclarations`) oraz
`cve_closure` (`CveClosure`, równoważne trzem płaskim polom
`cve_closure_*`).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Stabilny znacznik audytowy (12 gałęzi). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Stabilny znacznik gałęzi do serializacji bez ujawniania ładunku wewnętrznego. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Stabilny znacznik audytowy (4 gałęzie). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Prawda wtedy i tylko wtedy, gdy gałęzią jest `HoldsBoth` — jedyna stabilna gałąź. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Zbiorcza stabilność — pusta lista daje `false` (odmowa uznania stabilności przy braku dowodów). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Zlicza wpisy, dla których `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Stabilny znacznik audytowy (5 gałęzi). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Stabilny znacznik audytowy. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Stabilny znacznik audytowy (4 gałęzie). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Prawda wtedy i tylko wtedy, gdy gałęzią jest `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Prawda wtedy i tylko wtedy, gdy każdy wpis zachowanego pokrycia ma `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Prawda wtedy i tylko wtedy, gdy każdy wpis zyskanego pokrycia ma `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Prawda wtedy i tylko wtedy, gdy każdy krok został zaakceptowany ORAZ łańcuch jest niepusty. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Funkcja pomocnicza | Typ | Przeznaczenie |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Stabilny znacznik rodzaju obserwatora dla projekcji Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Stabilny znacznik audytowy. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Prawda wtedy i tylko wtedy, gdy każdy wpis to `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Lustrzane odbicie `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` jest poprawne wtedy i tylko wtedy, gdy niepuste ORAZ wszystkie uzgodnienia są `Agree`. Domknięcie AT-3 wymaga dodatkowo pełnej kanonicznej listy 5 obserwatorów. |

## 3. Kotwice poprawności {#3-soundness-pins}

**Kotwica poprawności (soundness pin)** to funkcja po stronie Verum, która
stwierdza nietrywialną własność funkcji pomocniczych, wyprowadzalną z nich
samych. Kotwice służą jako wykonywalna specyfikacja — głośno zawodzą, jeśli
implementacje funkcji pomocniczych odbiegną od swojego kontraktu, oraz stanowią
naturalny fundament dla silniejszych dowodów na poziomie Verum.

### 3.1 Kotwice w `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Prymitywy specyfikacji architektury CVE (domknięcie AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — wyłącznie StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — ustawione wszystkie trzy progi
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom rozróżnialne
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — kanoniczne inteligentne konstruktory
public fn seven_configurations_closure_exhaustive() -> Bool; // 27-komórkowe domknięcie CveAxisMode³
```

Każda z nich ewaluuje się do `true` przy poprawnej implementacji; test
kotwicy międzystronnej weryfikuje je wszystkie.

### 3.2 Kotwice w `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Kotwice w `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 bazowe + 8 CVE-AH + 6 uczciwości dowodowej)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Kotwice w `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth unikatowo stabilne
public fn empty_invariants_unstable_pin() -> Bool;        // pusta lista => niestabilne

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted unikatowym sukcesem
public fn empty_chain_rejected_pin() -> Bool;             // pusty łańcuch odrzucony

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // pusta => nierównoważne
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree rozłączne
```

## 4. Gwarancja zgodności międzystronnej {#4-cross-side-alignment-guarantee}

Funkcje pomocnicze po stronie Verum odzwierciedlają obliczenia po stronie Rusta
w `verum_kernel::arch::*`. Rozbieżność psuje architektoniczny sprawdzacz typów,
dlatego [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
kotwiczy obie strony — liczby wariantów, ciągi znaczników, obecność funkcji
pomocniczych — i przerywa CI przy jakiejkolwiek dywergencji.

## 5. Dlaczego funkcje pomocnicze operują na czystych danych {#5-why-the-helpers-are-pure-data}

Własność jest *rozstrzygalna na czystych danych*, jeśli jej ewaluacja wymaga
wyłącznie wartości wejścia — bez stanu jądra, bez FFI, bez solwera
weryfikacyjnego, bez przechodzenia AST wykraczającego poza samo wejście.
Wszystkie powyższe funkcje pomocnicze spełniają ten warunek:

- `lifecycle_rank` dopasowuje wariant — 9 gałęzi, czas stały.
- `stratum_is_admissible` dopasowuje wariant — 4 gałęzie.
- `foundation_directly_subsumed_by` dopasowuje parę — skończona analiza przypadków.
- `tier_compatible_with` ma zasadniczo tę samą postać z ograniczonym wewnętrznym
  przeglądem `tier_list_contains`.
- `cve_closure_degree` zlicza dyskryminanty `Maybe.Some` w trójpolowym rekordzie.
- `time_point_precedes` dopasowuje parę — rozgałęziające się przyszłości są
  jawnie nieporównywalne.

Co *nie* jest czystymi danymi:

- **Wnioskowanie przepływu uprawnień.** Wyznaczenie zbioru uprawnień
  faktycznie wykorzystywanych przez ciało funkcji wymaga przejścia otypowanego
  AST. Pozostaje to w jądrze i w fazie kompilatora ATS-V
  (`AP-001 CapabilityEscalation`).
- **Weryfikacja niezmienników granicy.** To, czy rzeczywisty kod przesyłania
  komunikatów w cogu zachowuje zadeklarowane niezmienniki, jest własnością na
  poziomie ciała funkcji, a nie na poziomie `Shape`.
- **Wykrywanie cykli w grafie kompozycji.** Wymaga pełnego widoku grafu
  modułów, a nie pojedynczego `Shape`.

Te elementy pozostają aksjomatami `@kernel_discharge(...)`. Zasada jest prosta:
*jeśli* własność jest rozstrzygalna na podstawie samych typów powierzchniowych,
staje się funkcją `public fn`; w przeciwnym razie pozostaje aksjomatem
rozstrzyganym w jądrze.

## 6. Pomocnicze atrybuty typowane {#6-auxiliary-typed-attributes}

Poza `@arch_module(...)`, moduł `verum_kernel::arch_parse` dostarcza parsery
czterech pomocniczych atrybutów typowanych, które uzupełniają główny nośnik o
ukierunkowane, ortogonalne adnotacje. Wszystkie cztery wykorzystują standardową
gramatykę atrybutów Verum (`@name` lub `@name(...)` z `named_arg_list`) — nie
wprowadzono żadnej nowej produkcji gramatycznej.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Znosi zakaz `AP-004 TierMixing` dla adnotowanej funkcji. Pomost nie eliminuje
kosztu przejścia między poziomami; deklaruje je jako zamierzone, aby kronika
audytu mogła rejestrować każde przejście międzypoziomowe do przeglądu.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Typem po stronie jądra jest `verum_kernel::arch::BridgeTier`, a parserem —
`verum_kernel::arch_parse::parse_bridge_tier`. Pomost pusty (`from == to`)
jest parsowalny, lecz oznaczany przez sprawdzacz architektoniczny.

### 6.2 `@deterministic` {#6-2-deterministic}

Atrybut znacznikowy (bez argumentów) deklarujący, że funkcja musi zwracać
identyczny wynik dla identycznych danych wejściowych niezależnie od uruchomień,
hostów i domen zegara. Konsumowany przez `AP-015 DeterministicViolation`:
wywołania prymitywów niedeterministycznych (`Random`, zegar systemowy,
metadane systemu plików, sieć) w oznaczonej funkcji zgłaszają naruszenie.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Parsowany przez `verum_kernel::arch_parse::parse_deterministic` (argumenty są
odrzucane z błędem `ArchParseError.InvalidValue`). Determinizm jest podstawą
weryfikacji przez odtwarzanie oraz deterministycznego testowania symulacyjnego.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Dołącza typowane twierdzenie modalno-temporalnego rachunku architektonicznego
(MTAC) do funkcji lub coga poprzez `verum_kernel::arch_parse::parse_mtac_decision`.
Każdy `MtacDecisionAttr` jest indeksowanym czasowo, poświadczonym przez
obserwatora i typowanym modalnie zobowiązaniem architektonicznym.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Wszystkie cztery pola są wymagane; pominięcie któregokolwiek powoduje zgłoszenie
`ArchParseError.MissingRequired`. Parser atrybutu akceptuje bezparametrowe
zapisy wariantów (`TimePoint.Now`, wszystkie pięć kanonicznych wariantów
`Observer`, `ArchProposition.FoundationStable` / `PublicApiUnchanged` oraz
wszystkie sześć modalności MAL: `Necessity`, `Possibility`, `Eventually`,
`Always`, `Until`, `Counterfactual` / `CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Atrybut zakresu dla niezmienników międzycogowych, parsowany przez
`verum_kernel::arch_parse::parse_arch_corpus`. Tam, gdzie `@arch_module(...)`
opisuje `Shape` pojedynczego coga, `@arch_corpus(...)` opisuje własności
zachodzące w całym korpusie.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

Oba pola są opcjonalne; brak pól przyjmuje domyślnie kanoniczną listę 4
niezmienników oraz brak zadeklarowanych pomostów. Deklaracje
`foundation_bridges` autoryzują kompozycję między fundamentami dla nazwanych
par (zapobiegając `AP-005 FoundationDrift`).

## 7. Znacznik fundamentu — konwencja użycia {#7-foundation-tag-usage-convention}

Typ wyliczeniowy `Foundation` ma siedmiu mieszkańców, przy czym `ZfcTwoInacc`
pełni rolę aktywnej wartości domyślnej w całym korpusie biblioteki standardowej.
Pozostałe warianty mają precyzyjne role zdefiniowane przez metateorię:

| Znacznik | Kiedy używać |
|---|---|
| `Foundation.ZfcTwoInacc` | **DOMYŚLNY.** Kod `.vr` coga jest zaimplementowany w standardowej metateorii Verum (ZFC + 2 liczby silnie nieosiągalne). Cogi biblioteki standardowej używają tego znacznika, w tym `core/math/hott.vr` i `core/math/cubical.vr`, które udostępniają prymitywy HoTT/kubiczne, ale same są zaimplementowane w ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **ZASTRZEŻONE.** Dla cogów, których semantyka kodu `.vr` wymaga wskazanego fundamentu dla swojej poprawności — tzn. cogów, które (a) używają konstrukcji unikatowych dla danego fundamentu (np. uniwaleńcji jako równości definicyjnej, a nie aksjomatu) oraz (b) posiadają predykaty uściślające, których wartości logiczne zależą od własnych aksjomatów tego fundamentu. Utrzymywane na potrzeby grafu subsumcji (`foundation_directly_subsumed_by`) i rozszerzalności wielofundamentowej. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Dla fundamentów definiowanych przez użytkownika, dopuszczanych za pomocą mechanizmu rejestracji `@framework(corpus, ...)`. |

**Kotwica architektoniczna (`AP-023 FoundationForgery`)**: oznaczenie coga
znacznikiem `Foundation.Hott` (lub dowolnym wariantem innym niż `ZfcTwoInacc`),
gdy kod `.vr` jest w rzeczywistości zaimplementowany w ZFC, stanowi samo
w sobie defekt. Sprawdzacz architektoniczny zgłasza `AP-023`, gdy zadeklarowany
fundament nie odpowiada przywoływanym aksjomatom.

Znacznik `Foundation.ZfcTwoInacc` ma zatem pełne zastosowanie do
`core/math/hott.vr` (i pokrewnych), ponieważ implementacja jest poprawna w ZFC;
cogi niższego rzędu przywołujące aksjomaty HoTT poprzez adnotacje
`@framework(hott, "...")` tego nie zmieniają — dodają one metadane cytowań
na potrzeby audytu zaufanej granicy.

## 8. Uwaga o nazewnictwie wariantów — `Tier.Check` {#8-variant-naming-note-tier-check}

Zarówno `core.architecture.types.Tier`, jak i `verum_kernel::arch::Tier`
nazywają poziom wykonania ograniczony wyłącznie do sprawdzania typów `Check`
(a nie `TierCheck`). Parser jądra `verum_kernel::arch_parse::parse_tier`
akceptuje `Tier.Check` w `@arch_module(at_tier: Tier.Check)` i odrzuca
`Tier.TierCheck` błędem `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`.
Test wyrównania międzystronnego `pin_tier_variants_aligned` wymusza, aby obie
strony zachowały identyfikator `Check`.
