---
sidebar_position: 4
title: Architektura
description: "Biblioteka systemu typów architektonicznych ATS-V — typy kanoniczne, katalog 46 antywzorców, MTAC, analiza kontrfaktyczna, adjunkcja, Yoneda, kompozycja, korpus oraz orkiestracja faz."
status: regression-only
locale: "pl"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/pl/docs/stdlib/architecture"
---

# `core.architecture` — system typów architektonicznych ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` to natywna dla języka Verum strona **Systemu Typów
Architektonicznych (ATS-V)**. Odzwierciedla prymitywy po stronie jądra w
`crates/verum_kernel/src/arch*.rs` poprzez test przypięcia międzystronnego w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, który powoduje błąd CI przy
jakiejkolwiek rozbieżności.

## Dyscyplina ponownego użycia zamiast wynajdywania na nowo {#reuse-over-invention-discipline}

Rozszerzenie ATS-V celowo NIE jest osobnym systemem typów. Wykorzystuje
istniejącą powierzchnię języka:

1. **Jeden typowany atrybut** — `@arch_module(...)` — rozpoznawany przez
   wewnętrzną dyspozycję kompilatora przy użyciu ogólnej postaci `identifier(args)`
   z `grammar/verum.ebnf`.
2. **Ta biblioteka** — natywne dla Verum deklaracje `type X is variant_list` oraz
   deklaracje rekordowe odzwierciedlające prymitywy po stronie jądra.
3. **Mosty rozładowania jądra dla modułów** deklarowane jako aksjomaty
   `@kernel_discharge(<intrinsic>)` — po jednym na podsystem architektoniczny,
   według tego samego wzorca co `core.verify.separation_soundness` oraz
   `core.verify.codegen_soundness`.

Zero nowych słów kluczowych; zero nowych produkcji gramatycznych; wszystko
ponownie wykorzystuje istniejący mechanizm atrybutów, aksjomatów i przypięcia
międzystronnego.

## Deklaracje modułów i pokrycie {#module-declarations-and-coverage}

Każdy moduł w `core/` musi posiadać sparsowaną deklarację `@arch_module(...)`.
Bramka `pin_universal_arch_module_coverage_in_core` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs` sprawdza atrybuty modułów
i waliduje ich argumenty za pomocą parsera atrybutów architektury. Komentarz
zawierający nazwę atrybutu nie jest deklaracją. Bramka zgłasza brakujące lub
niepoprawnie sformułowane deklaracje; nie dowodzi poprawności funkcjonalnej ani
kompletności analizy architektonicznej modułu.

`Lifecycle.Definition` identyfikuje definicję, a nie udowodnione twierdzenie.
Nie dodawaj etykiet twierdzeń, zachowanych niezmienników ani świadków dowodu
wyłącznie po to, aby spełnić warunek pokrycia. Dodawaj tylko te ograniczenia i
dowody, których moduł rzeczywiście dostarcza. W szczególności pominięte pole
`requires` lub `exposes` nie nakłada żadnego zadeklarowanego ograniczenia,
natomiast jawnie pusta lista ogranicza tę powierzchnię do zbioru pustego.
Wywnioskowana lub domyślna wartość nie stanowi dowodu intencji autora.

Typowane słownictwo jest współdzielone z `core.architecture.types`. Deklarację
nadal należy interpretować łącznie z rozwiązanymi operacjami kompilatora,
dostępnymi danymi wejściowymi analizy oraz wszelkimi niezależnie sprawdzonymi
świadectwami. Zobacz
[architektura wnioskowana i przypięta](../architecture-types/ats-v2-direction.md),
aby poznać rozdzielne role deklaracji, wnioskowanych zależności oraz zobowiązań
dowodowych.

## Wykaz modułów {#module-roster}

| Plik | Co udostępnia |
|---|---|
| `types.vr` | Prymitywy kanoniczne — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, a także typy specyfikacji architektury CVE (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Katalog 46 wzorców — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, czyste funkcje pomocnicze oraz 20 mostów rozładowania jądra |
| `mtac.vr` | Modalno-temporalny rachunek architektoniczny — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` oraz kanoniczny wykaz 5 obserwatorów |
| `adjunction.vr` | Analizator adjunkcji dla refaktoryzacji — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Niedestrukcyjne wnioskowanie kontrfaktyczne — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Weryfikator równoważności Yonedy — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Powierzchnia orkiestratora faz kompilacji ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Niezmienniki między-cogowe — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` oraz 4 sprawdzenia bazowe |
| `composition.vr` | Typowana kompozycja `A ⊗ B` — `CompositionResult` oraz przypięcie łączności |
| `parse.vr` | Typ błędu parsera `@arch_module(...)` — `ArchParseError` (5 wariantów) oraz przypięcie kanonicznego wykazu 13 pól (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Zarejestrowane nazwy niestandardowych uprawnień (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Korzeń modułu i re-eksporty |

## Prymitywy kanoniczne (`types.vr`) {#canonical-primitives-types-vr}

Każdy poniższy wariant jest zadeklarowany w `core/architecture/types.vr`.
Uprawnienie określa operacje, jakie cog może wykonywać na oznaczonym zasobie.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // zarejestrowane w capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // domyślnie w @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // warstwa fundamentalna — większość modułów znajduje się tutaj
    | LCls
    | LClsTop
    | LAbs;

// Dziewięć etapów cyklu życia; większość niesie Text uzasadnienia lub listę warunków.
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Nagłówek modułu może opisywać definicje bez twierdzenia o istnieniu dowodu.
Przykładowo moduł kodów błędów systemu Windows deklaruje:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Wykaz antywzorców (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 kanonicznych antywzorców podzielonych na pięć pasm, z których każdy
nosi stabilny kod tekstowy `ATS-V-AP-NNN` zwracany przez `anti_pattern_code_str`:

- **AP-001..010** — rdzeń uprawnień i kompozycji (np. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — rozszerzenia granic, cyklu życia i ontologii uprawnień (np. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — modalno-temporalne gałęzie MTAC (np. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — pasmo higieny artykulacji CVE (np. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — pasmo uczciwości dowodowej i przeciwdziałania reward hackingowi (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Każdy `AntiPatternViolation` zawiera pola `code`, `severity`, `summary`,
`human_message` oraz `auto_fix_suggestion: Maybe<Text>`, podczas gdy
`DiagnosticContext` dostarcza `cog_name` i `parent_module`.

```verum
public type Severity is
    | Error     // twardy błąd — powoduje niepowodzenie ścisłych audytów
    | Warning   // nieblokujący — domyślny tryb miękki
    | Hint;     // sugestia doradcza
```

## Modalno-temporalny rachunek architektoniczny (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formalizuje ewolucję czasową i rozgałęzienia decyzyjne kształtów
architektonicznych za pomocą `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair` oraz `AdjunctionWitness`:

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Wnioskowanie kontrfaktyczne (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Niedestrukcyjna analiza typu „co by było, gdyby” dla metryk architektonicznych:
„czy ta refaktoryzacja zachowałaby niezmiennik X, gdybyśmy wybrali alternatywną
decyzję?”. Obie decyzje pozostają typowanymi kształtami; silnik oblicza metryki
porównawcze bez mutowania rejestrów źródłowych.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` zachodzi wtedy i tylko wtedy, gdy `invariant_evaluations` jest
niepuste, a każda ocena ma status `InvariantStatus.HoldsBoth`.

## Analizator adjunkcji (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modeluje refaktoryzacje architektoniczne jako pary funktorów sprzężonych
`F: Old → New ⊣ G: New → Old`, rozpoznając cztery kanoniczne adjunkcje
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) oraz `CustomAdjunction(Text)`. Analiza zwraca
`AdjunctionAnalysis` z werdyktem `Accepted`, `BrokenAdjointPair`,
`PreservationFailure` lub `GainClaimFailure` i składa sekwencje przez
`RefactoringChain` / `ChainAnalysis`.

## Weryfikator równoważności Yonedy (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` to rekord podsumowujący zgodność obserwatorów w
kanonicznym wykazie pięciu obserwatorów (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Dwa kształty architektoniczne są równoważne w sensie Yonedy wtedy i tylko wtedy,
gdy `agreements` jest niepuste i każdy kanoniczny obserwator rzutuje
`AgreementStatus.Agree`. Obejrzyj `agreements` bezpośrednio, aby zobaczyć
bazową oraz alternatywną obserwację `ShapeObservation` każdego obserwatora i
zidentyfikować obserwatora zgłaszającego niezgodność; `disagreement_count`
podsumowuje liczbę wpisów `Disagree`.

## Kompozycja (`composition.vr`) {#composition-composition-vr}

Typowana kompozycja `A ⊗ B` zwraca `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) i podlega
przypięciu łączności `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` dla każdej trójki zgodnej parami.

## Niezmienniki korpusu (`corpus.vr`) {#corpus-invariants-corpus-vr}

Niezmienniki między-cogowe obowiązują w całym grafie zależności, a nie
w pojedynczym module. Cztery kanoniczne sprawdzenia `CorpusInvariant` to:

- `NoCircularDependencies` — graf kompozycji jest acykliczny we wszystkich cogach.
- `FoundationConsistency` — wszystkie cogi współdzielą fundament, albo pary międzyfundamentowe deklarują jawne `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` — żaden cog nie deklaruje `MsfsStratum.LAbs`.
- `CapabilityClosure` — każde wymagane uprawnienie jest udostępniane przez cog producenta albo zarejestrowane z `transfers_privilege: true` w `capability_ontology`.

Każdy `CorpusViolation` zawiera pola `kind`, `summary`, `human_message` oraz
`affected_cogs`.

## Orkiestrator faz (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` odzwierciedla `verum_kernel::arch_phase`, który działa
między wnioskowaniem typów a generacją kodu VBC (podpięty w
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Powierzchnia po stronie
Verum udostępnia `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, czyste funkcje pomocnicze do oceny nośności i
agregacji (`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`) oraz most
`@kernel_discharge("kernel_arch_phase_orchestrator")` wspierany przez
`verum_kernel::arch_phase::run_arch_phase`.

## Status {#status}

| Plik | Status |
|---|---|
| `mod.vr` | **undocumented** — korzeń modułu i re-eksporty |
| `types.vr` | **unverified** — prymitywy kanoniczne — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — katalog 46 wzorców i mosty — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — prymitywy i funkcje pomocnicze MTAC — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — metryki i raport kontrfaktyczny — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — analizator i łańcuch refaktoryzacji — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — weryfikator i wykaz obserwatorów — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — kompozycja `⊗` i przypięcie łączności — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 niezmienniki bazowe — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — powierzchnia orkiestratora — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — błąd parsera i przypięcie wykazu 13 pól — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — rejestr niestandardowych uprawnień — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Zgodność międzystronna {#cross-side-alignment}

Prymitywy po stronie jądra znajdują się w `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` jest przypięciem
międzystronnym: każda rozbieżność (nowy wariant po jednej stronie, zmieniona
nazwa pola po drugiej lub niezgodność pasm ważności) zatrzymuje CI przed
scaleniem.

Postępuje to według tej samej dyscypliny zgodności co
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — jedno kanoniczne źródło prawdy po stronie
jądra, natywna projekcja dla Verum po stronie biblioteki oraz test przypięcia
zgłaszający błąd przy rozjechaniu.
