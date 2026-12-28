---
sidebar_position: 9
title: "CVE — prymitywy Konstruktywne / Weryfikowalne / Wykonywalne"
description: "Strona CVE standardu ATS-V: deklaracje Purpose z progami K/V/E, nośnik ShapeDeclarations, klasyfikatory CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness z FixpointClass. Każda wartość, którą cog może umieścić pod declarations: ShapeDeclarations { ... }."
slug: "/pl/docs/architecture-types/primitives/cve"
locale: "pl"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — prymitywy Konstruktywne / Weryfikowalne / Wykonywalne {#cve-constructive-verifiable-executable-primitives}

Ośmioro prymitywów per cog w ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) opisuje, **co cog robi**. **Prymitywy CVE**
opisane na tej stronie określają, **w jaki sposób cog poświadcza
spełnienie swoich zobowiązań** — co deklaruje jako konstruktywnie
*obecne*, co jako weryfikowalnie *sprawdzone*, a co jako wykonywalnie
*gotowe*.

Mechanizm CVE przekształca intencję architektoniczną w audytowalne
zobowiązanie. Cog deklarujący `lifecycle: Lifecycle.Theorem("v1.0")`
składa twierdzenie; jego `CveClosure` wraz z `ShapeDeclarations`
rejestrują cytowania uzasadniające (discharge citations) oraz progi
K / V / E wyznaczające granice audytu tego twierdzenia.

Niniejsza strona jest **punktem wejścia do prymitywów** CVE — zawiera
każdy wariant, każdy inteligentny konstruktor oraz każdą drabinę progów
w `core.architecture.types` (odzwierciedlone w `verum_kernel::arch`).
Ramy pojęciowe (siedmiosymbolowa taksonomia Lifecycle,
siedmiowarstwowy protokół audytu oraz trójosiowe domknięcie CVE)
przedstawiono w podkatalogu [`cve/`](../cve/overview.md).

## 1. Nośnik — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Każda deklaracja `@arch_module(...)` może zawierać pole najwyższego
poziomu `declarations: ShapeDeclarations { ... }`. Rekord nośnika:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Wszystkie pięć pól ma typ `Maybe<...>` — każda deklaracja CVE jest
**opcjonalna** w trybie miękkim (`shape_declarations_empty()` wypełnia
każde pole wartością `Maybe.None`). Cogi na wczesnych etapach Lifecycle
(`Hypothesis`, `Postulate`) mogą pomijać `declarations`; w trybie
`strict: true` pominięcie `purpose` wyzwala
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), a w
przypadku ścisłego coga `[T]` `Theorem` pominięcie `substrate` wyzwala
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Pięć pól, pięć odrębnych zagadnień:

| Pole | Pytanie, na które odpowiada |
|---|---|
| `purpose`        | Jaka jest rola tego coga i jakie minimalne progi K/V/E kończą jego audyt? |
| `substrate`      | Który poznawczy tryb artykulacji przyjmuje cog — analityczno-dekompozycyjny, holistyczno-relacyjny, czynnościowo-centryczny czy przekazujący tradycję? |
| `anchoring`      | Która tradycja formalna gwarantuje trójosiowe domknięcie — Curry-Howard-Lawvere, teoria automatów, teoria sterowania, protokoły rozproszone, systemy funkcjonalne czy projektowanie instytucjonalne? |
| `e_sense`        | Które znaczenie „wykonywalności” ma zastosowanie — gotowość strukturalna (kanoniczna dla CVE-E), bieżące wykonanie czy kronika post-factum? |
| `self_reference` | Jeśli cog wykazuje kształt samoodnoszący się, który operator `T_X`, punkt stały `Fix(T_X)` oraz twierdzenie o punkcie stałym (`Banach` / `Tarski` / `Adamek` / `Custom`) go uzasadniają? |

## 2. `Purpose` — rola + progi K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` stanowi **kontrakt zakończenia audytu** coga. Pole `role` to
zwięzła, czytelna dla człowieka etykieta roli coga, natomiast trzy pola
progowe określają minimalne poziomy K / V / E wystarczające do
zamknięcia audytu dla tej roli. W przypadku pominięcia w trybie miękkim
`purpose_default()` dostarcza `role: "unspecified"` z progami
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 Oś K — Konstruktywne {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // jawny, obliczalny świadek pierwszej klasy
    | TypedSchema            // wystarczający jest typowany schemat z parametrami
    | ReferenceImplBounded;  // wystarczająca jest ograniczona implementacja referencyjna
```

Interpretacja: na ile *konstruktywnie obecny* musi być artefakt dla
swojej roli?

| Próg K | Interpretacja | Typowe użycie |
|---|---|---|
| `FullWitness`            | Jawny, obliczalny świadek konstruktywny pierwszej klasy bez luk. | Cogi klasy Theorem z formalnymi świadkami |
| `TypedSchema`            | Wystarczający jest schemat z typowanymi parametrami (np. interfejs generyczny objęty ograniczeniami typowymi). | Większość produkcyjnych cogów biblioteki standardowej |
| `ReferenceImplBounded`   | Wystarczająca jest implementacja referencyjna ograniczona do zadeklarowanej dziedziny. | Cogi wczesnego etapu lub o ograniczonej dziedzinie |

### 2.2 Oś V — Weryfikowalne {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Interpretacja: jakim progiem weryfikacji zamyka się audyt na osi V?

| Próg V | Interpretacja | Typowe użycie |
|---|---|---|
| `FullFormalProof`     | Sprawdzony przez jądro dowód maszynowy w wybranej metateorii uzasadnia twierdzenia coga. | Prymitywy kryptograficzne, poprawność jądra |
| `TypecheckPlusTests`  | Kontroler typów Verum plus nazwany zestaw testów o zadeklarowanym pokryciu. | Większość cogów biblioteki standardowej |
| `NamedCertification`  | Przejście nazwanego audytu zewnętrznego lub zestawu zgodności (takiego jak FIPS lub Common Criteria). | Prymitywy klasy zgodności (compliance-grade) |

### 2.3 Oś E — Wykonywalne {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Interpretacja: w jakim sensie wykonywalności (w ramach kanonicznego
ujęcia `StructuralReadiness`) cog musi domykać się na osi E?

| Próg E | Interpretacja | Typowe użycie |
|---|---|---|
| `StructurallyReady`  | Możliwy do wdrożenia w dowolnym środowisku zadeklarowanej klasy. | Przenośne biblioteki i cogi produkcyjne |
| `DeployedInOneEnv`   | Wystarczająca jest możliwość wdrożenia w jednym konkretnym środowisku docelowym. | Usługi i integracje powiązane ze środowiskiem |
| `FunctorialOnly`     | Wystarczający jest funktor w kategorii; nie jest wymagane samodzielne wdrożenie uruchomieniowe. | Czysto matematyczne lub metateoretyczne cogi |

### 2.4 Składanie trzech progów {#2-4-composing-the-three-thresholds}

Trzy progi tworzą razem **trójkę (K, V, E)** wyznaczającą granice
audytu. Cog deklarujący
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
zobowiązuje się do najsilniejszego przenośnego uzasadnienia.

Konwencjonalne złożenia:

| Rodzaj coga | Typowe (K, V, E) |
|---|---|
| Produkcyjny cog stdlib | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Usługa związana ze środowiskiem | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Prymityw kryptograficzny | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Cog czystej teorii       | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog eksploracyjny       | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — styl wyjaśniania {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Cztery kanoniczne substraty. Samo CVE działa w trybie
`AnalyticDecompositional`; alternatywne substraty są równoprawne w
swoich właściwych dziedzinach stosowalności, a samoujawnienie substratu
stanowi element higieny operacyjnej CVE:

| Substrat | Interpretacja | Punkt ciężkości audytu |
|---|---|---|
| `AnalyticDecompositional` | Artefakt rozłożony na osobne projekcje K / V / E, których werdykty są składane. | Struktura typów, dyscyplina dekompozycji (domyślne dla CVE) |
| `HolisticRelational`      | Artefakt oceniany jako nierozkładalny węzeł w sieci relacji. | Kompozycja między cogami, zgodność obserwatorów |
| `ActionCentric`           | Samo działanie jest podstawowym obiektem (mistrzostwo rzemieślnicze, wykonanie). | Dyscyplina uprawnień, obserwowalne zachowanie w czasie wykonania |
| `TraditionTransmitting`   | Tożsamość zachowana poprzez wielopokoleniową reprodukcję w ramach linii przekazu. | Dyscyplina cytowań, spójność linii przekazu |

Domyślna funkcja pomocnicza:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

W trybie ścisłym cog `[T]` `Lifecycle.Theorem` bez zadeklarowanego
`substrate` wyzwala
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — podstawa w teorii dowodu {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Siedem wariantów (sześć nazwanych tradycji oraz otwarta furtka
niestandardowa). Każdy nazywa trójrejestrowy aparat formalny
kotwiczący domknięcie K / V / E coga:

| Zakotwiczenie | Aparat trójrejestrowy |
|---|---|
| `CurryHowardLawvere`   | Logika ↔ typy ↔ kategorie — kanoniczne zakotwiczenie dla artefaktów matematycznych i inżynierii oprogramowania |
| `AutomataTheory`       | Gramatyki ↔ automaty ↔ języki — języki formalne i parsery |
| `ControlTheory`        | Równania stanu ↔ transmitancje ↔ realizacje — układy dynamiczne |
| `DistributedProtocols` | Specyfikacje ↔ modele wykonania ↔ obserwowalne ślady — systemy rozproszone |
| `FunctionalSystems`    | Synteza aferentna ↔ program działania ↔ akceptor wyniku — systemy behawioralne i fizjologii poznawczej |
| `InstitutionalDesign`  | Struktura normatywna ↔ procedura decyzyjna ↔ utrwalone praktyki — instytucje społeczne i zarządcze |
| `CustomAnchoring(name)`| Zakotwiczenie zarejestrowane przez użytkownika poza sześcioma nazwanymi tradycjami |

Domyślnie:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Gdy cog `[T]` `Lifecycle.Theorem` używa `Foundation` spoza sześciu
profili dziedziny CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) bez zadeklarowanego `anchoring`, uruchamia się
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` w trybie ścisłym, `Warning` w trybie miękkim). Zauważmy, że
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
parsuje sześć wariantów jednostkowych bezpośrednio poprzez rozpoznawanie
nazw serde.

## 5. `ExecutabilitySense` — co oznacza „wykonywalny” {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Trzy znaczenia ujednoznaczniające oś CVE-E (zob.
[trzy osie CVE §3.0](../cve/three-axes.md#three-senses)):

| Sens | Interpretacja |
|---|---|
| `StructuralReadiness`  | Artefakt dopuszcza działającą reprezentację możliwą do wdrożenia w odpowiednim środowisku. **Jedyny kanoniczny sens** osi CVE-E. |
| `CurrentExecution`     | Artefakt działa obecnie na produkcji w chwili deklaracji. Silniejsze niż E, ale nie równoważne strukturalnej możliwości ponownego wdrożenia. |
| `PostFactumChronicle`  | Zgromadzona historia przeszłych wykonań (materiał do kroniki antykruchości, nie dowód CVE-E). |

Funkcja pomocnicza `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(przypięta przez `executability_sense_canonical_unique()`) zwraca `true`
wyłącznie dla `StructuralReadiness`.

## 6. `SelfReferenceWitness` — rozstrzygnięcie przez punkt stały {#6-selfreferencewitness-fixed-point-discharge}

Gdy `ModuleShape` coga wykazuje wzorzec samoodniesienia — jego własna
ścieżka modułu pojawia się w `composes_with` lub w celu uprawnienia na
liście `exposes` bądź `requires` — cog musi zadeklarować
`SelfReferenceWitness` wskazujący operator `T_X`, punkt stały
`Fix(T_X)` oraz klasę twierdzeń o punkcie stałym, które uzasadniają
rekurencję:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Trzy podklasyfikatory kodują trójkę własności uniwersalnej
`(category, endomorphism_class, theorem)`:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

Moduł `core.architecture.types` udostępnia cztery inteligentne
konstruktory odzwierciedlające `verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Wewnątrz `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`
funkcja `verum_kernel::arch_parse::parse_fixpoint_class` akceptuje
wywołania tych czterech inteligentnych konstruktorów (na przykład
`fixpoint_class: fixpoint_class_banach()`).

### 6.1 Trzy kanoniczne twierdzenia {#6-1-the-three-canonical-theorems}

| Kategoria | Endomorfizm | Twierdzenie | Inteligentny konstruktor | Kiedy stosować |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Endomorfizm zwężający w przestrzeni metrycznej (jedyny zbieżny punkt stały) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Operator monotoniczny na kracie zupełnej (najmniejszy / największy punkt stały) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Ciągły endofunktor w kategorii kozupełnej (punkt stały algebry początkowej) |

W przypadku niestandardowych twierdzeń o punkcie stałym
(`fixpoint_class_custom_fixpoint("...")`) należy połączyć cytowanie z
`@framework(...)`, tak aby `verum audit --framework-axioms` wyliczało
cytowaną podstawę. (Zauważ, że samo `check_self_reference_without_operator`
sprawdza wyłącznie `d.self_reference.is_some()`, gdy `ctx.self_module_path`
jest niepuste — nie bada automatycznie cyklu życia coga operatora ani nie
weryfikuje krzyżowo `@framework(...)`.)

### 6.2 Cogi niesamoodnoszące się {#6-2-non-self-referential-cogs}

Cogi niesamoodnoszące się pozostawiają `self_reference: Maybe.None`. W
`verum_kernel::arch_anti_pattern` antywzorzec
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
uruchamia się (`Error` w trybie ścisłym, `Warning` w trybie miękkim)
ilekroć `ctx.self_module_path` jest niepuste i pojawia się w `composes_with`
lub w celu uprawnienia na liście `exposes` / `requires`, podczas gdy
`self_reference` ma wartość `Maybe.None`. (`ctx.self_module_path` jest
ćwiczone przez testy jądra oraz `arch_probe`; nie jest jeszcze wypełniane
przez `phase_ats_v`, `verum arch check` ani `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — flaga obecności per oś {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` modeluje trzy wartościowania per oś w 3³ = 27-komórkowej
przestrzeni konfiguracji `CveAxisMode³`. Całkowita 27-gałęziowa
funkcja pomocnicza `seven_configurations_closure_witness(c, v, e) -> Text`
(przypięta przez `seven_configurations_closure_exhaustive()`) odwzorowuje
każdą komórkę na jej kanoniczny produktywny glif CVE (`"[T]"`, `"[D]"`,
`"[C]"`, `"[P]"`, `"[H]"` lub `"[I]"`; `"[✗]"` Retracted jest
metastanem wycofania poza `CveAxisMode³`).

## 8. `CveClosure` — rekord dwupostaciowy {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Trójka uzasadnień dla trzech osi CVE:

| Pole | Przechowuje |
|---|---|
| `constructive`          | Ścieżka funkcji lub konstruktora wytwarzającego świadka konstruktywnego |
| `verifiable_strategy`   | Strategia ze ściśle uporządkowanej dziewięcioszczeblowej drabiny `VerifyStrategy`: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Wykonywalny punkt wejścia albo polecenie budowania/audytu demonstrujące świadka |

Wewnątrz `@arch_module(...)` funkcja `verum_kernel::arch_parse::parse_arch_module`
akceptuje zarówno zapis rekordowy `cve_closure: CveClosure { ... }`, jak i
trzy płaskie pola `cve_closure_C`, `cve_closure_V_strategy` oraz
`cve_closure_E`. Funkcje pomocnicze `cve_closure_degree(cve) -> Int`
(0..=3) oraz `cve_closure_is_fully_closed(cve) -> Bool` bezpośrednio
badają kompletność domknięcia. Semantykę drabiny weryfikacji opisano w
dokumencie [weryfikacja stopniowa](../../verification/gradual-verification.md).

## 9. Odczyt i zapis CVE — pełny przykład {#9-reading-and-writing-cve-full-example}

Cog obsługi rejestru deklarujący zarówno `cve_closure`, jak i pełne
`ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Odczyt deklaracji:

- Cog posiada kompletne `cve_closure` (`constructive`,
  `verifiable_strategy`, `executable`), spełniając `AP-010` oraz
  ścisłe wymagania parsowania.
- Jego `purpose` zobowiązuje się do progów `(TypedSchema,
  TypecheckPlusTests, DeployedInOneEnv)`, spełniając `AP-037`.
- Jego `substrate` to `ActionCentric`, spełniając `AP-038`.
- Jego `anchoring` to `DistributedProtocols`, wskazując dyscyplinę
  weryfikacji śladów protokołu.
- Jego `e_sense` to kanoniczne `StructuralReadiness`.
- Jego świadek `self_reference` wskazuje cog operatora, cog punktu
  stałego oraz `fixpoint_class_banach()`, spełniając `AP-040` (`d.self_reference.is_some()`).

## 10. Stabilne znaczniki diagnostyczne i funkcje pomocnicze {#10-stable-diagnostic-tags-and-helpers}

Każdy prymityw CVE dostarcza czyste znaczniki danych oraz funkcje
konstruktorów w `core.architecture.types` (odzwierciedlone po stronie
jądra w `verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Każdy łańcuch znacznika jest testowany pod kątem spójności między
stronami za pomocą [`cross-side-pin`](../cross-side-pin.md).

## 11. Wartości domyślne — co się dzieje przy pominięciu CVE {#11-defaults-what-happens-when-cve-is-omitted}

Cog deklarujący `@arch_module(...)` bez pola `declarations:` otrzymuje
`declarations: Maybe.None`. W trakcie audytu wartości domyślne oraz
reguły trybu ścisłego są następujące:

| Pole | Wartość domyślna przy pominięciu | Zachowanie w trybie ścisłym / podczas sprawdzania |
|---|---|---|
| `purpose`        | `Maybe.None` (awaryjnie `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` bez `purpose` wyzwala `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (domyślnie `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` bez `substrate` wyzwala `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (domyślnie `CurryHowardLawvere`) | `Lifecycle.Theorem` przy fundamencie spoza CHL bez `anchoring` wyzwala `AP-039 AnchoringOverextension` (`Error` w ścisłym, `Warning` w miękkim); zauważ, że `parse_foundation` akceptuje obecnie jedynie 6 fundamentów CHL, więc `AP-039` jest ćwiczone programowo |
| `e_sense`        | `Maybe.None` (kanoniczna wartość domyślna `StructuralReadiness`) | Niekanoniczne znaczenia są odróżniane od CVE-E przez `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (brak samoodniesienia) | Kształt samoodnoszący się bez świadka wyzwala `AP-040 SelfReferenceWithoutOperator` (`Error` w ścisłym, `Warning` w miękkim), gdy dostarczone jest `ctx.self_module_path` (jeszcze niepodpięte w kompilatorze/CLI) |

## 12. Samozastosowanie — mechanizm CVE typuje samego siebie {#12-self-application-the-cve-machinery-types-itself}

Podobnie jak każdy prymityw ATS-V, mechanizm CVE typuje samego siebie:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
deklaruje `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — cog definiujący
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness` oraz `ShapeDeclarations`
jest sam sprawdzany przez ten sam kontroler typów architektonicznych.

Zob. [samozastosowanie](../self-application.md), aby dowiedzieć się,
jak ATS-V adnotuje własną implementację.

## 13. Odsyłacze {#13-cross-reference}

- [Siedmiosymbolowa taksonomia Lifecycle CVE](../cve/seven-symbols.md)
- [Siedmiowarstwowy protokół audytu CVE](../cve/seven-layers.md)
- [Siedem konfiguracji CVE](../cve/seven-configurations.md)
- [Trójosiowe domknięcie CVE](../cve/three-axes.md)
- [Higiena artykulacji — szczegółowa analiza `FixpointClass`](../cve/articulation-hygiene.md)
- [Kronika rewizji architektonicznych](../cve/architectural-revisions.md)
- [Protokół audytu — zakończenie i bramki](../audit-protocol.md)
- [Samozastosowanie](../self-application.md)
- [Testy cross-side pin](../cross-side-pin.md)
