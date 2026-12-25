---
sidebar_position: 12
title: "Sprzężenia architektoniczne"
description: "Cztery kanoniczne sprzężenia rozpoznawane przez analizator w refaktoryzacjach architektonicznych: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/pl/docs/architecture-types/adjunctions"
locale: "pl"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Sprzężenia architektoniczne {#architectural-adjunctions}

**Sprzężenie** (adiunkcja) w sensie architektonicznym to para funktorów
refaktoryzacyjnych `(F, G)` spełniająca `F: Old → New` ⊣ `G: New → Old` —
transformacja w przód połączona z jej odwrotnym odpowiednikiem oraz
jawnym świadkiem tego, które zdania są zachowywane, a które zyskiwane.
Analizator sprzężeń ATS-V rozpoznaje cztery kanoniczne pary na podstawie
kształtów modułów przed zmianą i po zmianie (a także zadeklarowane przez
użytkownika sprzężenia niestandardowe) oraz sprawdza deklaracje
zachowania i zysku względem obu kształtów.

Analizator jest zaimplementowany po stronie jądra w pliku
`crates/verum_kernel/src/arch_adjunction.rs` z lustrzanym modelem
danych po stronie Verum w pliku `core/architecture/adjunction.vr` i jest
uruchamiany przez bramkę audytu `verum audit --adjunctions`.

## 1. Cztery kanoniczne sprzężenia {#1-the-four-canonical-adjunctions}

| Lewy funktor sprzężony (`Forward`) | Prawy funktor sprzężony (`Backward`) | Rozpoznawacz delty kształtu (w kierunku `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` przy niezmienionych `foundation` i `stratum` |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Gdy `direction` ma wartość `RefactoringDirection.Backward`, klasyfikator
zamienia miejscami `(before_shape, after_shape)` przed uruchomieniem
rozpoznawaczy, dzięki czemu obie gałęzie pary sprzężonej odwzorowują się na
ten sam wariant `CanonicalAdjunction`. Rozpoznawacze są sprawdzane w
kolejności priorytetów: `StrengthenWeaken`, `DecomposeCompose`,
`InlineExtract`, `SpecialiseGeneralise`, a na końcu
`CustomAdjunction(name)`, gdy nie pasuje żadna z czterech kanonicznych delt.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Pokrycie zachowania i zysku {#2-preservation-and-gain-coverage}

Każdy rekord `Refactoring` łączy wartości `ModuleShape` przed zmianą i po
zmianie ze świadkiem `AdjunctionWitness` (z modułu `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Dla każdej refaktoryzacji funkcja `analyze_refactoring` wykonuje cztery
sprawdzenia:

1. **Klasyfikacja** — bada deltę kształtu przed/po, aby wybrać
   `CanonicalAdjunction` (lub znacznik niestandardowy).
2. **Weryfikacja pary sprzężonej** — sprawdza strukturalną równość
   lustrzaną `(forward_name, backward_name)` w ramach `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Niepowodzenie daje werdykt `AdjunctionVerdict.BrokenAdjointPair`.
3. **Pokrycie zachowania (`PreservedCoverage`)** — sprawdza każde
   `ArchProposition` z `witness.preserved` względem `before_shape` i
   `after_shape`:
   - `FoundationStable` wymaga `before.foundation == after.foundation`.
   - `PublicApiUnchanged` wymaga `before.exposes == after.exposes`.
   - `HasCapability` oraz zdania niestandardowe wymagają, aby zdanie
     zachodziło w obu kształtach (`held_before && held_after`).
   Jeśli jakiekolwiek deklarowane jako zachowane zdanie zawiedzie, werdykt
   brzmi `AdjunctionVerdict.PreservationFailure`.
4. **Pokrycie zysku (`GainedCoverage`)** — sprawdza każde `ArchProposition`
   z `witness.gained`, wymagając `!held_before && held_after`. Jeśli
   którykolwiek deklarowany zysk był już prawdziwy wcześniej lub nie
   zachodzi po zmianie, werdykt brzmi `AdjunctionVerdict.GainClaimFailure`.

Gdy wszystkie sprawdzenia przejdą pomyślnie, werdykt ma wartość
`AdjunctionVerdict.Accepted` z pustą listą `diagnostics`.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Sprzężenie Inline / Extract śledzi redukcję stopnia kompozycji:

- **Inline** (`Forward`) — wchłania pomocnicze komponenty `cog` do wywołującego,
  przez co lista `after.composes_with` się kurczy
  (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — wydziela logikę z powrotem do pomocniczych
  komponentów `cog`, przez co `composes_with` ponownie rozszerza się do
  wyodrębnionej listy partnerów.

**Typowy świadek**: `forward_name: "inline"`, `backward_name: "extract"`,
z `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Przepracowany przykład**:

```verum
// PRZED — wywołujący komponuje się z my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// PO — pomocnik włączony bezpośrednio (inlined) do my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Ponieważ `composes_with` skurczyło się z jednego partnera do zera, podczas
gdy `foundation` i `exposes` pozostały identyczne, analizator klasyfikuje
tę operację jako `InlineExtract` (`inline_extract`) i zwraca `Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Sprzężenie Specialise / Generalise śledzi zawężanie interfejsu przy
stabilnym fundamencie i warstwie (stratum):

- **Specialise** (`Forward`) — utrzymuje lub zawęża `exposes`
  (`after.exposes.len() <= before.exposes.len()`), podczas gdy `foundation`
  i `stratum` pozostają niezmienione (a liczebności `preserves` /
  `composes_with` nie uruchamiają rozpoznawacza o wyższym priorytecie).
- **Generalise** (`Backward`) — rozszerza `exposes` z powrotem do
  bardziej ogólnej powierzchni uprawnień w ramach tych samych `foundation`
  i `stratum`.

Ponieważ `SpecialiseGeneralise` znajduje się w hierarchii priorytetów
klasyfikatora za `StrengthenWeaken`, `DecomposeCompose` oraz `InlineExtract`,
zmiana modyfikująca także `preserves` lub `composes_with` jest klasyfikowana
według bardziej szczegółowej delty strukturalnej.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Sprzężenie Decompose / Compose śledzi dzielenie i scalanie modułów:

- **Decompose** (`Forward`) — dzieli komponent `cog` na podkomponenty, tak że
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — scala podkomponenty z powrotem w jedną całość,
  odwracając wzrost stopnia kompozycji.

Podczas sprawdzania gałęzi `Backward` (Compose) klasyfikator zamienia
miejscami `(before_shape, after_shape)` przed zbadaniem delty kształtu,
dzięki czemu zarówno podział, jak i jego odwrotne scalenie są
klasyfikowane jako `DecomposeCompose` (`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Sprzężenie Strengthen / Weaken śledzi zadeklarowane niezmienniki graniczne
w `ModuleShape.preserves`:

- **Strengthen** (`Forward`) — dodaje jeden lub więcej wpisów
  `BoundaryInvariant` do `preserves` (`after.preserves.len() > before.preserves.len()`,
  takich jak dodanie `BoundaryInvariant.AllOrNothing` lub
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — usuwa zadeklarowane niezmienniki z `preserves`.

`StrengthenWeaken` ma najwyższy priorytet w `classify_refactoring`.
Podobnie jak pozostałe trzy pary kanoniczne, jest oceniane za pomocą
tego samego czterowariantowego `AdjunctionVerdict` (`Accepted`,
`BrokenAdjointPair`, `PreservationFailure`, `GainClaimFailure`):
osłabienie kształtu przy jednoczesnej deklaracji niezachowanego zdania w
`witness.preserved` daje wynik `PreservationFailure`.

## 7. Wyjście bramki audytu {#7-the-audit-gate-output}

Polecenie `verum audit --adjunctions` uruchamia sześciopozycyjny zestaw
weryfikacyjny obejmujący każdy z czterech kanonicznych rozpoznawaczy
(`inline_extract`, `specialise_generalise`, `decompose_compose`,
`strengthen_weaken`), kontrolę negatywną (`preservation_failure_pin`,
w której `foundation` dryfuje z `ZfcTwoInacc` do `Hott` przy warunku
`FoundationStable` i MUSI zwrócić `preservation_failure`) oraz test
kompozycji łańcucha dwuetapowego (`chain_composition`). Zapisuje wynik
do pliku `target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Polecenie kończy się powodzeniem (`load_bearing: true`) wtedy i tylko wtedy,
gdy każda pozycja w zestawie testowym zgadza się z oczekiwaną klasyfikacją
kanoniczną lub werdyktem, włączając w to kontrolę negatywną
`preservation_failure_pin`. Jeśli dowolna pozycja zawiedzie, polecenie
kończy pracę niezerowym kodem wyjścia.

## 8. Łańcuchy sprzężeń {#8-adjunction-chains}

Sprzężenia składają się sekwencyjnie: jeśli `F ⊣ G` oraz `F' ⊣ G'`, to
`(F ∘ F') ⊣ (G' ∘ G)`. Wielokrokowa sekwencja jest reprezentowana przez
`RefactoringChain` i analizowana przez `analyze_chain`:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

Pole `chain_accepted` ma wartość `true` wtedy i tylko wtedy, gdy lista
`step_analyses` jest **niepusta**, a werdykt każdego kroku to
`AdjunctionVerdict.Accepted`. Puste łańcuchy są odrzucane
(`empty_chain_rejected_pin`), aby brak kroków nie mógł przejść jako
poprawny łańcuch.

## 9. Dlaczego to ma znaczenie {#9-why-this-matters}

Uczynienie refaktoryzacji jawnymi, typowanymi transformacjami zamienia
zmiany architektoniczne w weryfikowalne artefakty:

1. **Deklaracje zachowania są sprawdzane względem kształtów.** Refaktoryzacja,
   która deklaruje `FoundationStable` lub `PublicApiUnchanged`, jednocześnie
   powodując dryf fundamentu `foundation` lub powierzchni `exposes` modułu,
   kończy się błędem `PreservationFailure`.
2. **Deklaracje zysku nie mogą być puste (wakuacyjne).** Refaktoryzacja, która
   deklaruje zyskanie uprawnienia (`HasCapability`), przechodzi tylko wtedy,
   gdy dane uprawnienie było wcześniej nieobecne i jest obecne po zmianie;
   w przeciwnym razie kończy się błędem `GainClaimFailure`.
3. **Zmiany jednokierunkowe są oznaczane.** Refaktoryzacje zadeklarowane bez
   pasującego odpowiednika sprzężonego są wykrywane jako
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Odsyłacze {#10-cross-references}

- [Rozumowanie kontrfaktyczne](./counterfactual.md) — niedestrukcyjna
  ewaluacja zdań architektonicznych dla alternatywnych kształtów.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` oraz
  prymitywy modalno-czasowe współdzielone z analizatorem sprzężeń.
- [Protokół audytu](./audit-protocol.md) — wykonawca bramki `--adjunctions`.
- [Przegląd antywzorców](./anti-patterns/overview.md) — katalog 46 wzorców
  zawierający `AP-029 MissedAdjoint`.
