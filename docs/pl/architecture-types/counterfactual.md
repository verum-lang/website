---
sidebar_position: 11
title: "Silnik wnioskowania kontrfaktycznego"
description: "Nieniszczące wnioskowanie typu «co by było, gdyby?» nad architektonicznymi kształtami (Shape) — porównuj decyzje bazowe i alternatywne w 11 bazowych metrykach oraz czterech relacyjnych werdyktach InvariantStatus."
slug: "/pl/docs/architecture-types/counterfactual"
locale: "pl"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Silnik wnioskowania kontrfaktycznego {#counterfactual-reasoning-engine}

ATS-V dostarcza **nieniszczący ewaluator kontrfaktyczny** — silnik
wnioskowania, który ocenia architektoniczny kształt (shape) coga w ramach
decyzji bazowej oraz decyzji alternatywnej bez modyfikowania jakiegokolwiek
kodu źródłowego, bez przełączania implementacji i bez zakłócania
bieżącej kompilacji.

Obie decyzje pozostają czystymi danymi (`Shape` po stronie jądra,
`ModuleShape` po stronie Verum). Silnik jest zaimplementowany w pliku
`crates/verum_kernel/src/arch_counterfactual.rs`, odwzorowany w
`core/architecture/counterfactual.vr` i uruchamiany przez bramkę audytu
`verum audit --counterfactual`, która zapisuje raport w
`target/audit-reports/counterfactual.json`.

Niniejsza strona dokumentuje czterowariantowy werdykt silnika, jego
kanoniczne katalogi twierdzeń i metryk, schemat `CounterfactualReport`,
kontrakt poprawności dla pustej listy niezmienników oraz domyślny zestaw
testów audytowych.

## 1. Motywujące przypadki użycia {#1-the-motivating-use-cases}

Trzy konkretne pytania architektoniczne, na które odpowiada silnik.

### 1.1 *„Czy ten niezmiennik jest kruchy?”* {#1-1-is-this-invariant-fragile}

Cog deklaruje niezmienniki stabilności w rekordzie `CounterfactualPair` — na
przykład że jego fundament pozostaje niezmieniony (`FoundationStable`), a
udostępniane uprawnienia pozostają nienaruszone (`PublicApiUnchanged`) przy
przełączeniu z jednej decyzji backendowej (`use_pgsql`) na alternatywną
(`use_sqlite`).

Silnik ocenia każde zadeklarowane twierdzenie `ArchProposition` dla pary
`(base_shape, alt_shape)`, klasyfikuje każdy wynik do jednego z czterech
wariantów `InvariantStatus` i raportuje, czy zachodzi `overall_stable`.

### 1.2 *„Jakie metryki zmieniają się przy decyzji alternatywnej?”* {#1-2-what-metrics-shift-under-an-alternative-decision}

Przed podjęciem decyzji o zmianie warstwy przechowywania, sieci lub
frameworka inżynier konstruuje kształt alternatywny i porównuje go z
kształtem bazowym w ramach 11-metrykowego katalogu bazowego `ArchMetric`.
Silnik rzutuje każdą metrykę na oba kształty, oznacza każdy wpis z
`diverges: true` i zlicza `diverging_metric_count` bez instancjonowania
którykolwiek z implementacji.

### 1.3 *„Czy sam ewaluator kontrfaktyczny pozostaje aktywny?”* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Sceptyczny recenzent pyta, czy bramka kontrfaktyczna może po cichu
zapaść się i sprowadzić rozróżnialne werdykty do jednego wariantu
przechodzącego. Bramka `verum audit --counterfactual` uruchamia
pięcioelementowy zestaw testów poprawności sprawdzający wszystkie cztery
warianty `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`). Jeśli kierowanie do wariantów w silniku jądra ulegnie
rozjechaniu, co najmniej jeden wpis nie przejdzie przypięcia (pin), a
bramka zakończy działanie niezerowym kodem wyjścia.

## 2. Czterowariantowy werdykt {#2-the-four-arm-verdict}

Dla każdego niezmiennika stabilności ocenianego na parze
`(base_shape, alt_shape)` silnik emituje jeden z czterech wariantów
`InvariantStatus`:

| Werdykt | Znacznik diagnostyczny | Znaczenie |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | Twierdzenie zachodzi zarówno dla kształtu bazowego, jak i alternatywnego. Jest to **jedyny** wariant spełniający stabilność kontrfaktyczną (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | Twierdzenie zachodzi wyłącznie dla kształtu bazowego i załamuje się dla alternatywnego — architektura jest krucha względem tej zamiany. |
| **`HoldsAltOnly`** | `holds_alt_only` | Twierdzenie zachodzi wyłącznie dla kształtu alternatywnego, a nie dla bazowego — przełączenie wprowadziłoby tę własność, więc jest ona zależna od decyzji, a nie stabilna. |
| **`HoldsNeither`** | `holds_neither` | Twierdzenie zawodzi dla obu kształtów albo niezmiennik relacyjny (`FoundationStable` / `PublicApiUnchanged`) wykazuje rozbieżność między kształtem bazowym a alternatywnym. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Stabilność jest ściśle relacyjna: `overall_stable` ma wartość `true` wtedy
i tylko wtedy, gdy lista `invariant_evaluations` jest niepusta oraz
**każdy** wpis daje w wyniku `HoldsBoth`. Test przypięcia poprawności
`invariant_status_uniqueness_pin()` w
`core/architecture/counterfactual.vr` (odwzorowany przez
`architectural_pin_only_holds_both_is_stable` w
`crates/verum_kernel/src/arch_counterfactual.rs`) wymusza, aby
`HoldsBoth` był jedynym wariantem stabilnym.

## 3. Typy prymitywne — `ArchProposition` i `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Silnik operuje na dwóch kanonicznych typach wyliczeniowych oraz rekordzie
wejściowym `CounterfactualPair` z `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — niezmienniki symboliczne {#3-1-archproposition-symbolic-invariants}

Typ `ArchProposition` (zadeklarowany w `core/architecture/mtac.vr` oraz
`crates/verum_kernel/src/arch_mtac.rs`) ma cztery kanoniczne warianty:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (znacznik `"has_capability"`, po
  stronie jądra `HasCapability { capability_tag }`): sprawdza, czy
  jakiekolwiek uprawnienie w `shape.exposes` lub `shape.requires` pasuje
  do `capability_tag` poprzez `capability_tag(c)` / `c.tag()`. Oceniane
  niezależnie dla obu kształtów, dlatego może dać wszystkie cztery
  warianty `InvariantStatus`.
- **`FoundationStable`** (znacznik `"foundation_stable"`): sprawdzenie
  relacyjne dla całej pary — `HoldsBoth`, gdy
  `base_shape.foundation == alt_shape.foundation`, w przeciwnym razie
  `HoldsNeither`.
- **`PublicApiUnchanged`** (znacznik `"public_api_unchanged"`):
  sprawdzenie relacyjne dla całej pary — `HoldsBoth`, gdy
  `base_shape.exposes == alt_shape.exposes`, w przeciwnym razie
  `HoldsNeither`.
- **`CustomProposition(description)`** (znacznik `"custom"`, po stronie
  jądra `Custom { name }`): wariant rozszerzalności bez wbudowanego
  ewaluatora w jądrze; `proposition_holds` zachowawczo zwraca `false`
  (`HoldsNeither`).

### 3.2 `ArchMetric` — ilościowy punkt odniesienia {#3-2-archmetric-quantitative-baseline}

`ArchMetric` rzutuje pomiary liczbowe lub kategorialne z typu `Shape` /
`ModuleShape` na wartość `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric` po
stronie Verum; `Integer(i64)` / `Float(f64)` / `Categorical(String)` /
`Unknown` po stronie jądra).

Gdy wywołujący przekaże do `evaluate_counterfactual` pusty wycinek metryk,
silnik uruchamia kanoniczny **11-metrykowy zestaw bazowy**
(`ArchMetric::baseline_set()`):

| Wariant | Znacznik diagnostyczny | Rzutowanie z `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | Wpisy `Capability.Read` w `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | Wpisy `Capability.Write` w `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | Wpisy `Capability.Network` w `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1`, gdy `shape.strict` ma wartość `true`, w przeciwnym razie `0` |

Dwunasty wariant rozszerzalności, `CustomMetric(Text)` (po stronie jądra
`Custom { name }`, znacznik `"custom"`), rzutuje na `UnknownMetric` /
`MetricValue::Unknown` jako punkt zaczepienia dla analizy
samohostowanej.

Każdy rekord `MetricComparison` porównuje `base` oraz `alt` przy użyciu
`MetricValue::equivalent` i ustawia `diverges: !base.equivalent(&alt)`.

## 4. Schemat `CounterfactualReport` {#4-the-counterfactualreport-schema}

Każde wywołanie `evaluate_counterfactual` zwraca rekord
`CounterfactualReport` (`core/architecture/counterfactual.vr` oraz
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

Po zserializowaniu z `schema_version: 1` raport `CounterfactualReport` ma
następujący układ JSON (tutaj porównanie nieadnotowanego kształtu z
kształtem udostępniającym `Capability.Read(ResourceTag.Logger)`):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

Polecenie CLI `verum audit --counterfactual` zapisuje zewnętrzną kopertę
raportu do `target/audit-reports/counterfactual.json` zawierającą pola
`schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` oraz `entries` (po jednym
obiekcie na każdy przypadek zestawu testowego z polami `entry`,
`pair_name`, `base_decision`, `alt_decision`, `expected_status`,
`observed_statuses`, `diverging_metric_count`, `overall_stable`,
`metric_comparisons`, `invariant_evaluations`, `pin_ok` i
`schema_version`).

## 5. Obsługa pustej listy niezmienników {#5-empty-invariant-handling}

Gdy lista `pair.stability_invariants` jest pusta, silnik ustawia
**`overall_stable: false`** przy `invariant_evaluations: []` — odmawiając
zsyntetyzowania pozytywnego werdyktu stabilności z braku dowodów.

Obie strony wymuszają ten kontrakt:

- Strona jądra (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  przypięte przez `report_no_invariants_is_unstable_by_default`.
- Strona Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` zwraca `false`, gdy
  `r.invariant_evaluations.len() == 0`, przypięte przez
  `empty_invariants_unstable_pin()`.
- Katalog antywzorców: przekazanie `CounterfactualPair` z pustą listą
  `stability_invariants` wyzwala
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. Pięcioelementowy domyślny zestaw testowy {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
uruchamia pięcioelementowy syntetyczny zestaw testowy na 11-metrykowym
zestawie bazowym (`ArchMetric::baseline_set()`), aby przypiąć każdy
wariant `InvariantStatus`:

| # | Wpis zestawu | `pair_name` | Niezmiennik(i) | Oczekiwany status |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` vs `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (puste `exposes` vs `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (puste vs `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` vs puste) | `holds_base_only` (`HoldsBaseOnly`) |

Sprawdzane są wszystkie cztery warianty `InvariantStatus`. Każdy wpis
weryfikuje, czy zaobserwowany przez silnik status jest zgodny z
`expected_status` (`pin_ok: true`); `load_bearing` ma wartość `true`
wyłącznie wtedy, gdy każdy wpis w zestawie przechodzi przypięcie.

## 7. Interpretacja raportu `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (oraz jego symetryczny odpowiednik `HoldsAltOnly`)
sygnalizuje, że własność architektoniczna zależy od tego, która decyzja
została wybrana:

1. Sprawdź `invariant_evaluations` w raporcie `CounterfactualReport`, aby
   zobaczyć, które twierdzenie `ArchProposition` zwróciło `HoldsBaseOnly`
   lub `HoldsAltOnly` (powodując, że `overall_stable` ma wartość `false`).
2. Sprawdź wpisy `metric_comparisons` z `diverges: true` oraz
   `diverging_metric_count`, aby zobaczyć dokładnie, które liczniki
   uprawnień, niezmienniki brzegowe, stopień kompozycji, warstwa (stratum),
   stopień CVE lub flaga ścisłości zmieniły się między `base_decision` a
   `alt_decision`.
3. Zdecyduj, czy zależność jest zamierzona:
   - **Zamierzona** — uprawnienie lub powierzchnia API rzeczywiście
     należy do jednej gałęzi; utrzymaj tę decyzję jawną w zapisie
     architektonicznym.
   - **Przypadkowa** — wyrównaj kształt alternatywny (lub zawęź
     udostępnianą/wymaganą powierzchnię uprawnień) i uruchom ewaluację
     ponownie, aż każdy zadeklarowany niezmiennik stabilności zwróci
     `HoldsBoth`.

## 8. Własne scenariusze kontrfaktyczne {#8-custom-counterfactual-scenarios}

Polecenie `verum audit --counterfactual` wykonuje wbudowany
pięcioelementowy zestaw testów poprawności; nie wczytuje własnych tabel
scenariuszy z pliku `verum.toml`. Własne porównania kontrfaktyczne są
konstruowane programowo względem silnika jądra lub reprezentowane za
pomocą lustrzanej warstwy danych po stronie Verum:

- **Pojedyncza para (jądro):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — przekazanie `&[]` dla parametru `metrics` automatycznie ocenia
  wszystkie 11 metryk bazowych.
- **Wsad wielowariantowy (jądro):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — ocenia jeden kształt bazowy względem wycinka par
  `(alt_name, alt_shape)`, zwracając po jednym `CounterfactualReport` na
  alternatywę z `pair_name` sformatowanym jako `"{pair_name}::{alt_name}"`.
- **Powierzchnia analizy po stronie Verum:**
  `core.architecture.counterfactual` udostępnia typy `ArchMetric`,
  `MetricValue`, `InvariantStatus`, `MetricComparison`,
  `InvariantEvaluation`, `CounterfactualReport`, czyste predykaty na
  danych (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) oraz aksjomat pomostowy
  `@kernel_discharge("kernel_arch_counterfactual_engine")` o nazwie
  `kernel_arch_counterfactual_engine`.

## 9. Tablica rozsyłania — predykaty niezmienników {#9-the-dispatch-table-invariant-predicates}

Ocena niezmienników w `crates/verum_kernel/src/arch_counterfactual.rs`
rozsyła statycznie po czterech wariantach `ArchProposition` w funkcji
`evaluate_invariant` (wspieranej przez `proposition_holds` dla predykatów
na pojedynczym kształcie):

| Wariant `ArchProposition` | Reguła oceny w `evaluate_invariant` | Możliwe wyniki `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth`, jeśli równe; `HoldsNeither`, jeśli różne |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth`, jeśli równe; `HoldsNeither`, jeśli różne |
| `HasCapability(tag)` | `proposition_holds` sprawdza `exposes ∪ requires` pod kątem `c.tag() == tag` na każdym kształcie | Wszystkie cztery warianty (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Brak wbudowanego ewaluatora (`proposition_holds` zwraca `false` dla obu kształtów) | `HoldsNeither` |

Po stronie Verum plik `core/architecture/counterfactual.vr` dostarcza
odpowiadające funkcje pomocnicze znaczników i poprawności czystych danych;
siedem z nich jest bezpośrednio przypiętych przez
`pin_counterfactual_helpers_present` w
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(Funkcja `report_diverging_metric_count_predicate` jest również
zdefiniowana w `core/architecture/counterfactual.vr` obok tych siedmiu
przypiętych funkcji pomocniczych.)

## 10. Odsyłacze {#10-cross-references}

- [Przegląd antywzorców](./anti-patterns/overview.md) — pełny katalog
  46 wzorców obejmujący `AP-028 CounterfactualBrittleness`.
- [Adiunkcje](./adjunctions.md) — towarzyszący analizator klasyfikujący
  odwracalne refaktoryzacje architektoniczne (`F ⊣ G`).
- [MTAC](./mtac.md) — słownik modalno-temporalny definiujący
  `CounterfactualPair`, `Decision` oraz `ArchProposition`.
- [Protokół audytu](./audit-protocol.md) — moduł uruchamiający bramki
  oraz integracja `verum audit --counterfactual`.
- [Weryfikacja → bramki poprawności](../verification/soundness-gates.md)
  — formalizacja na poziomie predykatów w bramkach audytu.
