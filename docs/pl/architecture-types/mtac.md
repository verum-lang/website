---
sidebar_position: 12
title: "Modalno-temporalny rachunek architektoniczny (MTAC)"
description: "Wnioskowanie o tym, KIEDY podejmowane są decyzje architektoniczne, KTO je obserwuje i w JAKIEJ modalności zachodzą. Sześć operatorów MAL, pięciu kanonicznych obserwatorów, sześć antywzorców."
slug: "/pl/docs/architecture-types/mtac"
locale: "pl"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Modalno-temporalny rachunek architektoniczny (MTAC) {#modal-temporal-architectural-calculus-mtac}

Statyczne typowanie architektoniczne odpowiada na pytanie *co jest
dozwolone w tej chwili*. Rzeczywiste systemy potrzebują także
odpowiedzi na pytania: *kiedy to postanowiono?*, *kto to obserwuje?*
oraz *w jakiej modalności to zachodzi?*. **Modalno-temporalny
rachunek architektoniczny (MTAC)** jest rozszerzeniem ATS-V na czas
rozgałęziony, decyzje architektoniczne, obserwatorów Yonedy oraz
kwalifikację modalno-temporalną.

Klasyczne notacje statyczne traktują architekturę jako pojedynczy
punkt w przestrzeni kształtów. MTAC traktuje architekturę jako
funktor:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC dodaje prymitywy w `core.architecture.mtac` (odzwierciedlającym
`crates/verum_kernel/src/arch_mtac.rs`), które wymuszają dedykowaną
klasę antywzorców — defektów dotyczących raczej *kiedy*, *w której
gałęzi decyzyjnej* i *dla jakiego obserwatora*, niż samego *co*.
Sześć antywzorców MTAC (`AP-027` .. `AP-032`) znajduje się w tej
warstwie.

Ta strona omawia prymitywy, pięciu kanonicznych obserwatorów, sześć
operatorów Modalnej Logiki Architektonicznej (MAL) oraz sposób,
w jaki korzystają z nich bramki audytu.

## 1. Dlaczego warstwa temporalno-modalna? {#1-why-a-temporal-modal-layer}

Trzy konkretne klasy błędów, których czyste typowanie statyczne nie
jest w stanie wychwycić:

### 1.1 Niespójność temporalna {#1-1-temporal-inconsistency}

Własności architektoniczne coga nie zachowują stabilności w
próbkowanych punktach czasu. To, co zachodziło w `t₀`, dryfuje do `t₁`.

Przykład: `temporal_samples` coga odnotowują `Foundation.Hott` w
`TimePoint.Now` i `Foundation.Cubical` w `TimePoint.Future(...)`
bez jawnego mostu fundamentów — niezmiennik `Always(FoundationStable)`
zawodzi na przestrzeni trajektorii.

Jest to [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Kruchość kontrfaktyczna {#1-2-counterfactual-brittleness}

Kontrfaktyczna para decyzyjna jest deklarowana bez jawnych
niezmienników stabilności (`stability_invariants: []`) albo
niezmiennik stabilności zachodzi tylko w jednej gałęzi zamiany
(`HoldsBaseOnly` / `HoldsAltOnly`).

Przykład: ocena zamiany dwóch wyborów transportu lub fundamentu bez
zadeklarowania, które zdania `ArchProposition` (takie jak
`PublicApiUnchanged` lub `FoundationStable`) muszą przetrwać zamianę,
stwierdza stabilność na podstawie braku dowodów.

Jest to [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Naruszenie własności uniwersalnej {#1-3-universal-property-violation}

Twierdzenie o jednoznaczności własności uniwersalnej jest zgłaszane
bez świadka jednoznaczności (`claimed_universal_property` ustawione
przy `uniqueness_witness: None`). Bez okazania świadka cog nie może
służyć jako model kanoniczny w sensie Yonedy.

Przykład: cog deklaruje gwarancję jednoznaczności własności
uniwersalnej dla faktoryzacji, nie dostarczając identyfikatora
`uniqueness_witness`, który rozlicza jednoznaczność.

Jest to [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. Zbiór prymitywów MTAC {#2-the-mtac-primitive-set}

Moduł `core.architecture.mtac` w Verum (odzwierciedlający
`verum_kernel::arch_mtac`) definiuje kanoniczne typy MTAC:

```verum
public type TimePoint is
    | Past(Int)              // Sekundy epoki Uniksa (konkretna przeszłość)
    | Now                    // Bieżąca chwila
    | Future(Int)            // Przewidywany znacznik czasu
    | Counterfactual(Text);  // Znacznik gałęzi historii alternatywnej

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // kind
    | PeerCog(Text)          // module_path
    | Stakeholder(Text)      // role
    | Auditor(Text)          // audit_kind
    | Adversary(Text);       // threat_model

public type ArchProposition is
    | HasCapability(Text)    // capability_tag
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // window_seconds

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` tworzy nieliniowy porządek częściowy (nie ścisły
porządek liniowy): `time_point_precedes` porządkuje
`Past(a) <= Past(b) < Now < Future(c) <= Future(d)`, podczas gdy
różne etykiety `Counterfactual(branch)` są nieporównywalne
(`time_counterfactual_branches_isolated()`).

Po stronie jądra (`verum_kernel::arch_mtac`) warianty
`ModalAssertion::Counterfactual` oraz `ArchProposition::Custom`
używają nazwanych pól struktury odpowiadających tym samym znacznikom
(`"counterfactual"` i `"custom"`), przypiętych po obu stronach przez
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. Pięcioelementowy zestaw obserwatorów {#3-the-five-roster-observer-set}

Pięć kanonicznych rodzajów obserwatorów MTAC jest wyczerpujących i
zwracanych przez `observer_full_canonical_roster()` (rozmiar
przypięty do 5 przez `observer_roster_size_invariant()`). Na mocy
algorytmicznego lematu Yonedy zastosowanego do architektury
`ModuleShape` coga jest jednoznacznie scharakteryzowany przez swoje
projekcje na wszystkich pięciu obserwatorów (zob.
`core.architecture.yoneda.ShapeObservation`):

| Obserwator | Znacznik | Powierzchnia projekcji |
|------------|----------|------------------------|
| **`EndUser(kind)`** | `end_user` | Interfejs publiczny: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Przynależność do kompozycji + uprawnienia brzegowe (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Profil poziomu wdrożenia: `at_tier`, `foundation`, `lifecycle`, uprawnienia trwałości. |
| **`Auditor(audit_kind)`** | `auditor` | Pełna projekcja `ModuleShape` (najbardziej rygorystyczny obserwator). |
| **`Adversary(threat_model)`** | `adversary` | Powierzchnia ataku: `exposes` + wychodzące uprawnienia sieciowe / wykonawcze. |

Obserwatorzy *nie* są systemem uprawnień czasu wykonania — są
projekcjami funktorów reprezentowalnych używanymi do równoważności
Yonedy i przypisywania audytu. Refaktoryzacja jest równoważna w
sensie Yonedy tylko wtedy, gdy każdy obserwator z pełnej pięcioosobowej
listy wyraża zgodę (domknięcie `AT-3`
`kernel_arch_yoneda_canonical_roster_complete` odrzuca wyselekcjonowane
podzbiory).

Niezgodności rejestru obserwatora w prozie kroniki audytu są
wychwytywane przez [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
z pasma CVE-AH, który wyzwala się, gdy rola obserwatora wysuwa
twierdzenie w sprzecznym rejestrze (na przykład obserwacja `EndUser`
formułująca twierdzenie w rejestrze audytora lub prawa
architektonicznego). Jest to odrębne od
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), który
wyzwala się dla refaktoryzacji architektonicznych zadeklarowanych
bez ich odwrotnej adjunkcji.

## 4. Sześć operatorów modalnych {#4-the-six-modal-operators}

Sześć operatorów `ModalAssertion` tworzy **Modalną Logikę
Architektoniczną (MAL)** — łączącą dwa operatory modalne S4/S5,
trzy operatory temporalne LTL oraz jeden okres warunkowy
kontrfaktyczny:

| Operator | Notacja | Klasyfikacja | Znaczenie operacyjne |
|----------|---------|--------------|----------------------|
| `Necessity(A)` | `□ A` | Modalny (`modal_is_modal`) | `A` musi zachodzić w każdej możliwej przyszłości / gałęzi decyzyjnej. |
| `Possibility(A)` | `◇ A` | Modalny (`modal_is_modal`) | `A` zachodzi w co najmniej jednej możliwej przyszłości / gałęzi decyzyjnej. |
| `Eventually(A)` | `◇F A` | Temporalny (`modal_is_temporal`) | `A` zachodzi w pewnym przyszłym `TimePoint`. |
| `Always(A)` | `□G A` | Temporalny (`modal_is_temporal`) | `A` zachodzi w każdym przyszłym `TimePoint`. |
| `Until(A, B)` | `A U B` | Temporalny (`modal_is_temporal`) | `A` zachodzi dopóki nie zajdzie `B`. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Kontrfaktyczny (ani modalny, ani temporalny) | Gdyby `A` zachodziło przy alternatywnej decyzji, zachodziłoby `B`; łączy z [silnikiem kontrfaktycznym](./counterfactual.md). |

Przypięcie poprawności `modal_temporal_disjoint()` wymusza, aby
`modal_is_modal` oraz `modal_is_temporal` były ściśle rozłączne dla
wszystkich sześciu wariantów, przy czym `CounterfactualImpl` zajmuje
własną gałąź.

## 5. Kontekst diagnostyczny {#5-the-diagnostic-context}

Jądrowa struktura `verum_kernel::arch_anti_pattern::DiagnosticContext`
przenosi gniazda wejściowe MTAC konsumowane przez moduły sprawdzające
fazy pakietu:

| Pole w `DiagnosticContext` | Typ (jądro) | Co śledzi |
|----------------------------|-------------|-----------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Próbkowane kształty w punktach czasu dla stabilności temporalnej. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Zamiany decyzji i ich zadeklarowane `stability_invariants`. |
| `refactorings_without_adjoint` | `Vec<String>` | Refaktoryzacje zadeklarowane bez świadka odwrotnej adjunkcji. |
| `claimed_universal_property` | `Option<String>` | Twierdzenie o jednoznaczności własności uniwersalnej przypięte do coga. |
| `uniqueness_witness` | `Option<String>` | Term świadka rozliczający `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Zadeklarowane przyszłe ewolucje i ich napisy wyzwalające. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Flagi zgodności dla poszczególnych obserwatorów dla deklarowanej refaktoryzacji równoważnej w sensie Yonedy. |

Każdy antywzorzec MTAC konsumuje swoje dedykowane gniazdo(a),
natomiast `AP-036` w paśmie CVE-AH konsumuje
`observer_role_register_mismatches`:

| Antywzorzec | Konsumowane pola |
|-------------|------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Adjunkcje — refaktoryzacja jako otypowana transformacja {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` jest punktem wejścia do
[analizatora adjunkcji](./adjunctions.md), który rozpoznaje **cztery
kanoniczne adjunkcje architektoniczne** (plus `CustomAdjunction(Text)`)
i raportuje ich manifesty zachowania/zysku:

- **Inline ⊣ Extract** (`InlineExtract`) — rozwinięcie modułu/pomocnika
  w miejscu (lewy sprzężony) vs wydobycie go do własnego coga (prawy
  sprzężony).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — uczynienie
  ogólnego interfejsu konkretnym (lewy) vs podniesienie konkretnego
  do ogólnego (prawy).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — podział coga na
  podcogi (lewy) vs scalenie podcogów w jeden (prawy).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — zacieśnienie
  niezmienników granicy w `preserves` (lewy) vs ich rozluźnienie
  (prawy).

Dla każdej rozpoznanej pary analizator weryfikuje symetrię lustrzaną
(`adjunction_witness_is_adjoint_of(f, g)`) i emituje **manifest
zachowania/zysku** (`PreservedCoverage` i `GainedCoverage`). Kroniki
audytu archiwizują te manifesty, dzięki czemu sama historia ewolucji
architektonicznej projektu podlega audytowi.

## 7. Pasmo antywzorców MTAC {#7-the-mtac-anti-pattern-band}

Wszystkie sześć antywzorców MTAC (`AP-027` .. `AP-032`) wyzwala się
w **fazie pakietu** — wymagają one wielopunktowych próbek
temporalnych, par decyzyjnych, świadków refaktoryzacji lub projekcji
obserwatorów dostarczanych w poprzek grafu projektu, a nie
pojedynczego statycznego drzewa AST modułu.

Podsumowanie:

- **AP-027 TemporalInconsistency** — fundament dryfuje między dwoma
  lub więcej próbkowanymi punktami czasu w `temporal_samples` (błąd).
- **AP-028 CounterfactualBrittleness** — `CounterfactualPair`
  deklaruje pustą listę `stability_invariants` (ostrzeżenie).
- **AP-029 MissedAdjoint** — refaktoryzacja jest deklarowana bez
  swojej odwrotnej pary sprzężonej (ostrzeżenie).
- **AP-030 UniversalPropertyViolation** — twierdzenie o
  jednoznaczności własności uniwersalnej jest zgłaszane z
  `uniqueness_witness: None` (błąd).
- **AP-031 PhantomEvolution** — zadeklarowany `ArchEvolution` ma
  pusty wyzwalacz lub `"never"` (ostrzeżenie).
- **AP-032 YonedaInequivalentRefactor** — refaktoryzacja deklarowana
  jako równoważna w sensie Yonedy zmienia projekcję co najmniej
  jednego obserwatora w `yoneda_observer_diff` (błąd).

Niezgodności rejestru ról obserwatorów w prozie kroniki audytu są
wychwytywane przez [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
z pasma CVE-AH, a nie przez antywzorzec MTAC.

Każdy z nich jest w pełni opisany w [Antywzorce modalno-temporalne](./anti-patterns/mtac.md).

## 8. Przykład praktyczny — ewolucja i zobowiązania modalne {#8-worked-example-evolution-and-modal-commitments}

Bezpośrednie użycie typów danych `core.architecture.mtac` w kodzie
Verum do zadeklarowania rozstrzygniętej decyzji rotacji kluczy,
odwracalnej ścieżki ewolucji oraz kontrfaktycznej pary stabilności:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

Co sprawdzają testy MTAC dla tych danych:

- `trigger` jest niepuste i różne od `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` nie wyzwala się.
- `stability_invariants` jest niepuste (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` nie
  wyzwala się.
- Obie wartości `Decision` wskazują zadeklarowane opcje
  (`decision_is_resolved` zwraca `true`).

Na poziomie atrybutów funkcja `verum_kernel::arch_parse::parse_mtac_decision`
parsuje również pomocniczą formę `@mtac_decision(...)` używającą
bezparametrowych nazw wariantów (`TimePoint.Now`, dowolnej z pięciu
nazw `Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` oraz dowolnej z sześciu modalności MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Dlaczego MTAC należy do ATS-V, a nie do systemu własności {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Naturalne pytanie: *dlaczego MTAC jest architektoniczny, a nie
przypisany do funkcji?* Są dwa powody:

1. **Ziarnistość.** MTAC śledzi decyzje i ścieżki ewolucji w całym
   *okresie życia projektu* — decyzja dotycząca fundamentu lub
   kompozycji podjęta w wersji v1.0 może pozostać nośna jeszcze w
   v3.5. Adnotacje modalne na poziomie pojedynczych funkcji zwielokrotniłyby
   obciążenie adnotacjami bez zwiększania precyzji.
2. **Projekcje obserwatorów.** Kanoniczna pięcioelementowa lista
   obserwatorów (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
   `Adversary`) rzutuje `ModuleShape` coga (`exposes`, `requires`,
   `foundation`, `at_tier`, `lifecycle`, `composes_with`). Te
   projekcje są z natury zdefiniowane na poziomie coga i korpusu.

MTAC rezyduje więc na powierzchni architektonicznej, gdzie decyzje,
ewolucje i równoważności obserwatorów są sprawdzane na kształtach
i zapisywane w kronice audytu.

## 10. Odsyłacze {#10-cross-references}

- [Antywzorce MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Rozumowanie kontrfaktyczne](./counterfactual.md) — silnik
  ewaluujący `CounterfactualPair` i `InvariantStatus`.
- [Adjunkcje](./adjunctions.md) — cztery kanoniczne adjunkcje
  architektoniczne.
- [Protokół audytu](./audit-protocol.md) — bramki
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`),
  które konsumują prymitywy MTAC.
- [Operacjonalizacja](./operationalisation.md) — czysto-danowe
  pomocniki MTAC i przypięcia poprawności w `core.architecture.mtac`.
- [Trzy osie ortogonalne](./orthogonality.md) — dlaczego MTAC jest
  architektoniczny, a nie przypisany do funkcji.
