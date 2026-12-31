---
sidebar_position: 4
title: "Architektura"
description: "Biblioteka systemu typów architektonicznych ATS-V — kanoniczne prymitywy, inteligentne konstruktory, typy specyfikacji CVE, katalog 46 antywzorców, MTAC, rozumowanie kontrfaktyczne, adjunkcja, Yoneda, kompozycja, korpus, ontologia zdolności oraz orkiestracja faz."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą we wszystkich 11 zestawach podmodułów w core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus i phase). Mosty rozładowania jądra oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/pl/docs/stdlib/architecture"
---

# `core.architecture` — system typów architektonicznych ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` to natywna dla języka Verum strona **Systemu Typów
Architektonicznych (ATS-V)**. Odzwierciedla ona prymitywy po stronie
jądra dowodowego w `crates/verum_kernel/src/arch*.rs`, przypięte przed
rozbieżnością za pomocą zestawu testów międzystronnego wyrównania w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Warstwa pierścienia:** Pierścień 5 (`domain`) w `core/rings.toml`.
- **Ścieżka montowania:** `core.architecture` (re-eksportuje typy, czyste
  funkcje pomocnicze oraz mosty rozładowania jądra z podmodułów `types`,
  `capability_ontology`, `anti_patterns`, `mtac`, `counterfactual`,
  `adjunction`, `yoneda`, `composition`, `corpus`, `phase` oraz `parse`).
- **Kiedy wybrać `core.architecture`, a kiedy alternatywy:** używaj
  `@arch_module(...)` oraz `core.architecture` do deklarowania i inspekcji
  granic architektonicznych na poziomie paczki (`cog`), zdolności,
  fundamentów, cyklów życia oraz niezmienników refaktoryzacji. Do
  wstrzykiwania zależności w czasie wykonania użyj [`core.context`](./context.md);
  do certyfikatów dowodowych i rozładowania taktyk użyj [`core.proof`](./proof.md).

## Dyscyplina ponownego użycia zamiast wynajdywania na nowo {#reuse-over-invention-discipline}

ATS-V nie wprowadza osobnego systemu typów ani nowych produkcji
gramatycznych. Opiera się na trzech istniejących mechanizmach języka Verum:

1. **Jednym typowanym atrybucie** — `@arch_module(...)` — parsowanym
   przez standardową składnię argumentów atrybutów w `grammar/verum.ebnf`.
2. **Tej bibliotece** — zwykłych typach sumarycznych Verum, rekordach oraz
   czystych funkcjach odzwierciedlających prymitywy po stronie jądra.
3. **Mostach rozładowania jądra** — aksjomatach `@kernel_discharge("<intrinsic>")`
   wiążących nierozstrzygalne analizy statyczne z jądrem dowodowym według
   tego samego wzorca co `core.verify.separation_soundness` oraz
   `core.verify.codegen_soundness`.

Substrukturalna dyscyplina użycia (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) dołącza się ortogonalnie w miejscu wiązania poprzez
`@quantity(...)` zamiast powielać warianty typu `Capability`.

## Wybór podmodułu ATS-V {#choosing-an-atsv-submodule}

| Potrzeba | Użyj | Główna powierzchnia |
| --- | --- | --- |
| Deklarowanie zdolności modułu, granic, poziomów wykonania, warstw i cyklów życia | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Rejestrowanie niestandardowych zdolności lub przeglądanie katalogu 46 antywzorców | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Modelowanie ewolucji architektonicznej, kompromisów kontrfaktycznych i refaktoryzacji sprzężonych | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Weryfikacja pięcioobserwatorowej równoważności Yonedy, typowanej kompozycji `A ⊗ B` oraz niezmienników korpusu | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Wstrzykiwanie zależności w czasie wykonania lub formalne rozładowanie certyfikatów dowodowych | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Szybki start {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Deklaracje modułów, składnia atrybutów i pokrycie {#module-declarations-attribute-syntax-and-coverage}

### Zakres egzekwowania {#enforcement-scope}

- **Bramka pokrycia biblioteki standardowej:** pokrycie atestacją
  `@arch_module(...)` w całym `core/` jest kompletne — każdy plik `.vr`
  zawierający nagłówek `module core;` lub `module core.<ścieżka>;`
  deklaruje pojedynczą poprawnie sparsowaną granicę modułu
  `@arch_module(...)`, egzekwowaną ciągle przez test międzystronnego
  wyrównania `pin_universal_arch_module_coverage_in_core` w
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Co jest wykluczone lub odrzucane:** pliki bez nagłówka `module core...;`
  nie są sprawdzane przez tę bramkę pokrycia biblioteki standardowej.
  Komentarze wspominające `@arch_module`, atrybuty umieszczone na funkcjach
  oraz atrybuty na wbudowanych podmodułach nie liczą się jako deklaracje na
  poziomie pliku. Powtórzone atrybuty `@arch_module(...)` na tej samej granicy
  modułu lub powtórzone nazwy pól w jednym atrybucie są odrzucane jako
  zduplikowane deklaracje.
- **Nieadnotowane moduły użytkownika:** podczas kompilacji moduły bez
  deklaracji `@arch_module(...)` otrzymują `shape_default_for_unannotated()`
  i przechodzą sprawdzenia trywialnie w trybie miękkim (`strict: false`).
- **Zakres sprawdzenia:** bramka pokrycia waliduje obecność atrybutu oraz
  składnię argumentów; nie dowodzi poprawności funkcjonalnej ani kompletności
  analizy architektonicznej modułu.

### Składnia argumentów atrybutu (`:` vs `=`) {#attribute-argument-syntax-vs}

Kanoniczna składnia `@arch_module(...)` używa nazwanych argumentów
rozdzielonych dwukropkiem (`pole: wartość`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Parser atrybutów jądra (`crates/verum_kernel/src/arch_parse.rs`) akceptuje
również nazwane argumenty rozdzielone znakiem równości (`pole = wartość`), takie
jak:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Obie formy mapują się na tę samą dyspozycję parsera o 13 polach. Argumenty
pozycyjne bez nazwy pola są zawsze odrzucane błędem
`ArchParseError.InvalidValue`.

### Intencja autora i `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` identyfikuje definicję, a nie udowodnione twierdzenie.
Nie dodawaj etykiet twierdzeń, zachowanych niezmienników ani świadków dowodu
wyłącznie po to, by spełnić pokrycie. Dodawaj wyłącznie te ograniczenia
i dowody, które moduł faktycznie dostarcza. W szczególności pominięte pole
`requires` lub `exposes` zapisuje `false` w `ModuleShape.capability_fields`
(`CapabilityFieldPresence`) i nie nakłada żadnego ograniczenia autorskiego,
natomiast jawnie pusta lista (`requires: []`) zapisuje `true` i ogranicza
daną powierzchnię do pustej.

Deklaracja nadal musi być interpretowana łącznie z rozwiązanymi przez
kompilator operacjami, dostępnymi danymi wejściowymi analizy oraz wszelkimi
niezależnie sprawdzonymi dowodami. Zobacz
[architekturę wnioskowaną i przypiętą](../architecture-types/ats-v2-direction.md),
aby poznać odrębne role deklaracji, wnioskowanych zależności oraz zobowiązań
dowodowych.

## Wykaz modułów {#module-roster}

| Plik | Rola |
| --- | --- |
| `types.vr` | Kanoniczne prymitywy (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), inteligentne konstruktory `capability_*`, typy specyfikacji CVE oraz czyste funkcje pomocnicze |
| `parse.vr` | Typ błędu parsowania `@arch_module(...)` (`ArchParseError`) oraz kanoniczny wykaz 13 pól (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Rejestr niestandardowych zdolności (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Katalog 46 antywzorców (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), czyste funkcje wykazu oraz mosty rozładowania jądra |
| `mtac.vr` | Modalno-Temporalny Rachunek Architektoniczny (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Nieniszczące rozumowanie kontrfaktyczne (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Analizator adjunkcji refaktoryzacji (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Weryfikator równoważności Yonedy (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Typowana kompozycja `A ⊗ B` (`CompositionResult`) oraz most łączności |
| `corpus.vr` | Niezmienniki między paczkami (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Powierzchnia orkiestratora fazy kompilacji (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Korzeń modułu zbiorczego i re-eksporty |

## Kanoniczne pola `@arch_module` i błędy parsera (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` zwraca dokładnie 13 nazw pól akceptowanych
wewnątrz `@arch_module(...)`, przypiętych niezmiennikiem
`arch_module_field_count_invariant()`.

| Pole | Akceptowany kształt wartości | Znaczenie |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Zdolności udostępniane na zewnątrz przez moduł |
| `requires` | `List<Capability>` | Zdolności wymagane od modułów równorzędnych |
| `preserves` | `List<BoundaryInvariant>` | Niezmienniki granicy honorowane przy wywołaniach wewnętrznych |
| `consumes` | `List<Text>` | Liniowe/afiniczne budżety zasobów w formacie `<rodzaj_zasobu>/<dodatni_int> <jednostka>` (`bytes`, `ops`, `ms` lub `ns`) |
| `at_tier` | `Tier` | Dozwolony poziom wykonania (`Interp`, `Aot`, `Gpu`, `Check` lub `MultiTier([...])`) |
| `foundation` | `Foundation` | Profil fundamentu metateoretycznego (domyślnie `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Pozycja w przestrzeni moduli MSFS (domyślnie `MsfsStratum.LFnd`; `LAbs` jest zabronione) |
| `lifecycle` | `Lifecycle` | Epistemiczny etap dojrzałości |
| `cve_closure_C` | `Text` | Ścieżka konstruktywnego świadka (oś K/C domknięcia `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Krok drabiny weryfikacji (oś V domknięcia `CveClosure`) |
| `cve_closure_E` | `Text` | Wykonywalny punkt wejścia lub polecenie audytu (oś E domknięcia `CveClosure`) |
| `composes_with` | `List<Text>` | Ścieżki modułów równorzędnych komponowanych z tą paczką |
| `strict` | `Bool` | Przełącznik trybu ścisłego (`true` zamienia brak domknięcia CVE i miękkie ostrzeżenia w twarde błędy) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` udostępnia pięciowariantowy typ wyliczeniowy
`ArchParseError` — implementujący `Display`, `Debug`, `PartialEq` oraz
`Eq` — wraz z `arch_parse_error_tag(e: ArchParseError) -> Text`:

| Wariant | `arch_parse_error_tag` | Kiedy zgłaszany |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Nazwa pola spoza wykazu 13 pól (zawiera sugestię zbliżonej pisowni, gdy jest dostępna) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Wartość argumentu ma niewłaściwy kształt AST lub została przekazana pozycyjnie |
| `MissingRequired { field: Text }` | `"missing_required"` | Wymagane pole zostało pominięte w trybie ścisłym |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Nierozpoznana nazwa wariantu dla `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier` itd. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Wyrażenie przekazane do parsera nie jest wywołaniem `@arch_module(...)` |

Po stronie jądra (`crates/verum_kernel/src/arch_parse.rs`) zduplikowane
atrybuty `@arch_module` lub zduplikowane nazwy pól w jednym atrybucie są
dodatkowo odrzucane błędem duplikatu deklaracji.

## Kanoniczne prymitywy i inteligentne konstruktory (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Zdolności i rodziny znaczników {#capabilities-and-tag-families}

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
    | CustomCapability(Text);
```

Wspierające typy znaczników:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (milisekundy), `OnEvent(Text)`, z funkcjami pomocniczymi `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` oraz `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` z zachowawczą wartością domyślną `capability_schema_inferred_default()`.

#### Inteligentne konstruktory `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Konstruktor | Sygnatura | Równoważna wartość `Capability` |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Granice, fundamenty, poziomy wykonania, warstwy i cykle życia {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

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

- **Typy pomocnicze granicy:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) oraz `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Subsumcja fundamentów (`foundation_directly_subsumed_by`):** zwrotna dla wszystkich wariantów niestandardowych oraz dwa kanoniczne inkluzje bez mostu — `Mltt` w `Cic` oraz `Hott` w `Cubical`. Pary międzyparadygmatowe (takie jak `ZfcTwoInacc` i `Hott`) wymagają jawnego `@framework(bridge_corpus, ...)`. Oznaczenie kodu zaimplementowanego w standardowym Verum (`ZfcTwoInacc`) jako `Foundation.Hott` lub `Foundation.Cubical` wyzwala `FoundationForgery` (`ATS-V-AP-023`).
- **Zgodność poziomów wykonania (`tier_compatible_with`):** zwrotna dla `Interp`, `Aot` i `Gpu` oraz przynależność do zbioru dla `MultiTier`. `Tier.Check` (wyłącznie sprawdzanie typów) jest niezgodny z każdym poziomem wykonywalnym.
- **Dopuszczalność warstw (`stratum_is_admissible`):** `true` dla `LFnd`, `LCls` i `LClsTop`; `false` wyłącznie dla `LAbs` (deklarowanie `LAbs` wyzwala `ATS-V-AP-011`).
- **Zbiór częściowo uporządkowany rang cyklu życia (`lifecycle_rank` i `lifecycle_cve_glyph`):**
  `Theorem` (ranga 6, `"T"`) `>` `Definition` / `Conditional` (ranga 5, `"D"` / `"C"`) `>` `Postulate` (ranga 4, `"P"`) `>` `Plan` (ranga 3, `"Plan"`) `>` `Hypothesis` (ranga 2, `"H"`) `>` `Interpretation` (ranga 1, `"I"`, odrzucane w dojrzałych korpusach przez `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (ranga 0, `"✗"` / `"O"`).
- **Domknięcie CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` porządkuje dziewięć strategii od `Runtime` (0) przez `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` aż po `Synthesize` (8) za pomocą `verify_strategy_rank`. `cve_closure_degree(cve)` zlicza wypełnione osie (`0..=3`), a `cve_closure_is_fully_closed(cve)` zachodzi wtedy i tylko wtedy, gdy wszystkie trzy osie są ustawione. `CveAxisMode` (`Positive`, `Partial`, `Absent`) oraz `seven_configurations_closure_witness(c, v, e)` odwzorowują każdą trójkę w 27-komórkowej przestrzeni konfiguracji na jej kanoniczny produktywny glif cyklu życia (`"[T]"`, `"[C]"`, `"[H]"` lub `"[I]"`).

### `ModuleShape` i czyste przypięcia poprawności {#moduleshape-and-pure-soundness-pins}

`ModuleShape` jest zagregowanym odciskiem zbudowanym z `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict` oraz
`declarations: Maybe<ShapeDeclarations>`). Czyste funkcje pomocnicze znaczników
(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) oraz
rozstrzygalne przypięcia niezmienników (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`)
wykonują się bezpośrednio w Verum bez przechodzenia do jądra.

## Typy specyfikacji CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` operacjonalizuje prymitywy praw architektonicznych
CVE opakowane opcjonalnie w `ShapeDeclarations` (konstruowane jako puste przez
`shape_declarations_empty()`).

| Typ | Warianty / Pola | Czyste funkcje pomocnicze i semantyka |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Wyłącznie `StructuralReadiness` jest kanoniczną treścią osi CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Paczki `[T]` w trybie ścisłym bez jawnego ujawnienia wyzwalają `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Twierdzenia spoza CHL bez zakotwiczenia wyzwalają `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — wystarczający próg osi konstruktywnej |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — wystarczający próg osi weryfikacji |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — wystarczający próg gotowości strukturalnej |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Kończy ścisłe audyty po osiągnięciu progów; jego pominięcie w trybie ścisłym wyzwala `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` modyfikuje prawo architektoniczne; `L2Refinement` doprecyzowuje metodologię) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Strukturalny zapis pochodzenia defektów zgłaszanych wobec samej architektury |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Klasyfikator punktu stałego o własności uniwersalnej z inteligentnymi konstruktorami `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Ponownie artykułuje samoodnoszące się kształty modułów jako `(T_X, Fix(T_X))`; brak przy samoodnoszących się kształtach wyzwala `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Obiekt zastępczy do testów: `self_reference_witness_unspecified()`. |

`FixpointCategory` ma warianty `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory` i `CustomCategory(Text)`; `EndomorphismClass` ma
`Contracting`, `Monotone`, `ContinuousFunctor` i
`CustomEndomorphismClass(Text)`; `FixpointTheorem` ma `Banach`, `Tarski`,
`Adamek` i `Custom(Text)`.

## Ontologia niestandardowych zdolności (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Każda wartość `Capability.CustomCapability(name)` użyta w deklaracji
`@arch_module(...)` musi występować w `ATS_V_CANONICAL_CAPABILITIES` (lub w
rejestrze rozszerzonym przez korpus). Niezarejestrowane nazwy niestandardowe
nie przechodzą sprawdzenia ontologii zdolności, dzięki czemu paczka nie może
w locie sfabrykować uprzywilejowanych znaczników.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Opis |
| --- | --- | --- |
| `"logger"` | `false` | Ustrukturyzowane ujście logowania do emitowania rekordów dziennika |
| `"metrics"` | `false` | Emiter metryk dla liczników, wskaźników i histogramów |
| `"tracing"` | `false` | Emiter rozproszonych odcinków śledzenia |
| `"config_read"` | `false` | Dostęp tylko do odczytu do magazynu konfiguracji |
| `"config_admin"` | `true` | Administracyjna mutacja konfiguracji |
| `"supervisor_spawn"` | `false` | Utworzenie zadania potomnego w ustrukturyzowanym drzewie nadzoru |
| `"kernel_intrinsic"` | `true` | Wywołanie intrynseku jądra poprzez `@kernel_discharge` |

Wszystkie wpisy kanoniczne mają obecnie `deprecation: Maybe.None`.

## Wykaz antywzorców (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` wylicza 46 kanonicznych antywzorców w pięciu pasmach,
z których każdy jest odwzorowany na stabilny kod `ATS-V-AP-NNN` przez
`anti_pattern_code_str` oraz krótki identyfikator przez `anti_pattern_name`.
`anti_pattern_full_roster()` zwraca wszystkie 46 wpisów (przypięte przez
`anti_pattern_roster_size_invariant()`), a `anti_pattern_is_proof_honesty`
identyfikuje pasmo uczciwości dowodowej.

| Pasmo | Kody | Reprezentatywne wzorce |
| --- | --- | --- |
| Rdzeń zdolności i kompozycji | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Rozszerzenia granic, cyklu życia i ontologii | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Ramiona modalno-temporalne MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Pasmo higieny artykulacji CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Pasmo uczciwości dowodowej i anty-reward-hackingu | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Każde naruszenie `AntiPatternViolation` niesie `code`, `severity: Severity`
(`Error`, `Warning` lub `Hint`, oznaczane przez `severity_tag`), `summary`,
`human_message` oraz `auto_fix_suggestion: Maybe<Text>`.
`DiagnosticContext` dostarcza `cog_name` i `parent_module: Maybe<Text>`
(domyślnie przez `diagnostic_context_default()`).

## Modalno-Temporalny Rachunek Architektoniczny (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC modeluje architekturę jako funktor z czasu, decyzji i obserwatorów
w kształty modułów przy użyciu `TimePoint` (`Past(Int)`, `Now`, `Future(Int)`,
`Counterfactual(Text)`), `Decision` / `DecisionOption`, `Observer` (`EndUser`,
`PeerCog`, `Stakeholder`, `Auditor`, `Adversary`), `ArchProposition`
(`HasCapability(Text)`, `FoundationStable`, `PublicApiUnchanged`,
`CustomProposition(Text)`), `ModalAssertion`, `ArchEvolution` (`ComplexityClass`,
`Reversibility`), `CounterfactualPair` oraz `AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Czyste funkcje pomocnicze i przypięcia poprawności: `time_point_tag`,
`time_point_precedes` (krata nieliniowa; różne gałęzie kontrfaktyczne są
nieporównywalne), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (dokładny wykaz pięciu obserwatorów, przypięty
przez `observer_roster_size_invariant`), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`) oraz `time_counterfactual_branches_isolated`.

## Rozumowanie kontrfaktyczne (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Nieniszcząca ewaluacja typu „co jeśli” porównuje bazowe i alternatywne
decyzje `ModuleShape` w 11 bazowych projekcjach `ArchMetric` oraz
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) i ewaluuje każdą propozycję stabilności
do `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`).

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Czyste funkcje pomocnicze i przypięcia: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (zwraca `true` wtedy i tylko wtedy, gdy
`invariant_evaluations` jest niepuste i każdy wpis ma wartość
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` oraz `empty_invariants_unstable_pin`.

## Analizator adjunkcji (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modeluje refaktoryzacje jako pary funktorów sprzężonych `F: Old → New ⊣ G: New → Old`
w czterech kanonicznych rozpoznawaczach (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) oraz `CustomAdjunction(Text)` z
kierunkiem `RefactoringDirection` (`Forward` lub `Backward`). Analiza zwraca
`AdjunctionAnalysis` niosącą `PreservedCoverage`, `GainedCoverage` oraz
`AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`, `PreservationFailure`,
`GainClaimFailure`). Sekwencyjne łańcuchy komponują się przez `RefactoringChain`
i `ChainAnalysis`; puste łańcuchy są odrzucane przez
`chain_acceptance_predicate` (przypięte przez `empty_chain_rejected_pin` oraz
`verdict_acceptance_uniqueness_pin`). Czyste funkcje pomocnicze:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds` oraz `all_gain_holds`.

## Weryfikator równoważności Yonedy (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` agreguje rekordy `ObserverAgreement` (`AgreementStatus`:
`Agree` lub `Disagree`) porównujące projekcje `ShapeObservation`
(`EndUserView`, `PeerCogView`, `StakeholderView`, `AuditorView`, `AdversaryView`)
w całym kanonicznym wykazie pięciu obserwatorów:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` zwraca `true` wtedy i tylko wtedy, gdy
`agreements` jest niepuste i zachodzi `all_agreements_agree`;
`count_disagreements` zlicza wpisy `Disagree`, a most jądra
`kernel_arch_yoneda_canonical_roster_complete` wymaga obecności pełnego
wykazu pięciu obserwatorów. Wspierające funkcje pomocnicze i przypięcia:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` oraz
`agreement_status_disjoint_pin`.

## Kompozycja (`composition.vr`) {#composition-composition-vr}

Typowana kompozycja `A ⊗ B` zwraca `CompositionResult`
(`Composed(ModuleShape)` lub `Rejected(List<AntiPatternViolation>)`) z funkcjami
pomocniczymi `composition_result_is_composed`, `composition_result_tag` oraz
`composition_result_violation_count`. Poprawna kompozycja sprawdza przepływ
zdolności (`B.requires ⊆ A.exposes`), zgodność fundamentów, zgodność poziomów
wykonania, dopuszczalność warstw (brak `LAbs`) oraz acykliczność; łączność
`(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` jest wspierana przez
`kernel_arch_composition_associative`.

## Niezmienniki korpusu (`corpus.vr`) {#corpus-invariants-corpus-vr}

Weryfikacja międzypaczkowa sprawdza cztery kanoniczne reguły `CorpusInvariant`
w całym zamontowanym grafie zależności (zwracane przez
`corpus_invariant_full_list`, przypięte przez
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — graf kompozycji jest acykliczny we wszystkich paczkach.
- `FoundationConsistency` (`"foundation_consistency"`) — paczki współdzielą fundament lub deklarują jawne `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — żadna paczka nie deklaruje `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — każda wymagana zdolność jest udostępniana przez paczkę producenta lub zarejestrowana z `transfers_privilege: true` w `capability_ontology`.

`CorpusReport` agreguje `total_cogs` oraz `violations: List<CorpusViolation>`
z funkcjami pomocniczymi `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` i `corpus_report_is_load_bearing`.

## Orkiestrator faz (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` odzwierciedla sterownik fazy jądra w
`crates/verum_kernel/src/arch_phase.rs` (podpięty do potoku kompilatora
między wnioskowaniem typów a generowaniem kodu VBC w
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Faza przechodzi przez
każdy moduł bez wczesnego wyjścia, dzięki czemu wszystkie błędy parsowania i
naruszenia antywzorców ujawniają się w jednym przebiegu.

Udostępnia `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` oraz czyste funkcje pomocnicze
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
oraz `composition_verification_is_load_bearing`.

## Mosty rozładowania jądra (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Każde nierozstrzygalne sprawdzenie architektoniczne w `core.architecture`
jest zadeklarowane jako aksjomat `@framework(ats_v, ...)` opatrzony adnotacją
`@kernel_discharge("<intrinsic>")`, która kieruje bezpośrednio do jądra
dowodowego:

| Podmoduł | Aksjomaty `@kernel_discharge` | Rozładowywane zagadnienie |
| --- | --- | --- |
| `anti_patterns.vr` (rdzeń bazowy) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Podstawowa dyscyplina zdolności, granice, kompozycja, cykl życia, fundamenty, domknięcie CVE, pełna dyspozycja 46 antywzorców oraz końcowy świadek poprawności |
| `anti_patterns.vr` (domknięcia wzmacniające) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Walidacja zarejestrowanych zdolności niestandardowych, kompletność pełnych pięciu obserwatorów Yonedy, bezwarunkowe domknięcie CVE dla `Lifecycle.Theorem` oraz walidacja gramatyki zasobów `consumes` |
| `anti_patterns.vr` (higiena artykulacji CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Rozładowanie dla poszczególnych wzorców od `ATS-V-AP-033` do `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Modalno-temporalne niezmienniki strukturalne oraz `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Nieniszczący silnik metryk i niezmienników kontrfaktycznych |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Klasyfikacja refaktoryzacji sprzężonych i analiza łańcuchów |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Pięcioobserwatorowy weryfikator równoważności Yonedy |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Poprawność `A ⊗ B` i przypięcie łączności |
| `corpus.vr` | `kernel_arch_corpus_verify` | Międzypaczkowy weryfikator niezmienników korpusu (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Sterownik fazy ATS-V kompilatora (`run_arch_phase`) |

## Wyrównanie międzystronne {#cross-side-alignment}

Prymitywy po stronie jądra znajdują się w `crates/verum_kernel/src/arch*.rs`,
a `crates/verum_kernel/tests/k_arch_v_alignment.rs` przypina obie strony razem,
tak aby jakakolwiek rozbieżność wariantu, pola, znacznika czy funkcji pomocniczej
powodowała błąd CI przed scaleniem. Przestrzega to tej samej dyscypliny
jednego źródła prawdy co `crates/verum_common/src/well_known_types.rs` oraz
`core/base/primitives.vr`.

## Status {#status}

| Plik | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `mod.vr` | **partial** | — (zbiorcze re-eksporty zweryfikowanych podmodułów) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## Zobacz także {#see-also}

- [Architektura wnioskowana i przypięta](../architecture-types/ats-v2-direction.md) — odrębne role deklaracji autorskich, wnioskowanych zależności oraz zobowiązań dowodowych.
- [Stdlib → proof](./proof.md) — rozładowanie przez jądro dowodowe i certyfikaty.
- [Stdlib → math](./math.md) — warstwy MSFS i rejestry frameworków przywoływane przez `@arch_module`.
- [Stdlib → action](./action.md) — realizacje po stronie DC i weryfikacja spójności.
