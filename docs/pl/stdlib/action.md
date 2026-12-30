---
sidebar_position: 25
title: "core.action — realizacje Diakrisis po stronie DC"
description: "Połowa zorientowana na zależności (DC) w dualności AC/OC: prymitywy ε, artykulacje, realizacje, kanonizacja cechowania, monady Kleisliego, ograniczona ludyka oraz monitorowanie spójności."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą we wszystkich 9 podmodułach core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy oraz siedem zestawów monad: candidates, exception, nondeterm, probability, pure, quantum, writer); gauge i verify mają również natywne potwierdzenie LLVM. monads/io i monads/reader_state pozostają zablokowane na ograniczeniach efektów wskaźników funkcji."
slug: "/pl/docs/stdlib/action"
locale: "pl"
canonicalId: "stdlib/action"
canonicalSha256: "bd9f2b03483f3c60"
---

# `core.action` — realizacje Diakrisis po stronie DC {#core-action-the-dc-side-diakrisis-enactments}

`core.action` to połowa **zorientowana na zależności (DC, Dependency-Centric)**
dualności AC/OC w języku Verum. Tam, gdzie [`core.math`](./math.md) definiuje *obiekty* —
artykulacje, twierdzenia i struktury matematyczne — `core.action` definiuje *akcje*:
operacyjny zapis tego, które prymitywy ε zostały zrealizowane, jak realizacje
komponują się i kanonizują z dokładnością do cechowania, jak rodziny monad
Kleisliego klasyfikują spójność współbieżną oraz jak ograniczone interakcje
ludyczne rozstrzygają ortogonalność.

- **Warstwa pierścienia:** Pierścień 3 (`runtime`) w `core/rings.toml`.
- **Ścieżka montowania:** `core.action` (podmoduły `primitives`, `articulation`,
  `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy` oraz `monads`).
- **Kiedy wybrać `core.action`, a kiedy alternatywy:** używaj `core.action`
  do operacyjnych zapisów realizacji, równoważności cechowania, audytów
  prymitywów ε, modeli praw monad Kleisliego oraz eliminacji cięć w ludyce.
  Do wstrzykiwania zależności aplikacji użyj [`core.context`](./context.md);
  do codziennych kontenerów i obsługi błędów użyj `List`, `Maybe` oraz `Result`
  w [`core.base`](./base.md).

Obie połowy dualności AC/OC łączy twierdzenie Diakrisis 108.T (dualność Mority
AC/OC): każda artykulacja `Articulation` α posiada kanoniczną syntaktyczną
samorealizację `epsilon(α)`, a każda realizacja `Enactment` niesie unikalną
artykulację `Articulation` odzyskiwaną przez `alpha_of(e)`. Tożsamość unitu
`α ⊣ ε` zachodzi bezpośrednio, a tożsamość kounitu jest poświadczana z dokładnością
do kanonizacji cechowania za pośrednictwem `core.action.gauge`.

Tło koncepcyjne znajduje się w rozdziale
[Weryfikacja → actic-dual](../verification/actic-dual.md).

## Wybór podmodułu `core.action` {#choosing-an-action-submodule}

| Cel | Zacznij od | Kluczowe typy i punkty wejścia |
|---|---|---|
| Rejestrowanie prymitywów ε, komponowanie realizacji i weryfikacja spójności cechowania | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Klasyfikacja przemienności efektów i praw monad Kleisliego | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, konkretne modele `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Sprawdzanie ograniczonej ortogonalności ludycznej w stylu Girarda i eliminacji cięć | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Codzienne DI w aplikacjach lub obsługa błędów (nie zapisy Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Przegląd modułów {#module-overview}

| Podmoduł | Rola |
| --- | --- |
| `core.action.primitives` | Osiem prymitywów ε (`Primitive`), kanoniczne znaczniki tekstowe oraz sześć predykatów klasyfikacyjnych |
| `core.action.articulation` | Rekordy `Articulation`, surowe konstruktory Actic, równość strukturalna oraz formatowanie |
| `core.action.enactments` | Kompozycja `Enactment` (`compose`, `enact_then`, `enact_par`), modalność aktywacji, autopoeza oraz operatory adjunkcji `α ⊣ ε` |
| `core.action.gauge` | Kanonizacja cechowania (`canonicalise`), testowanie równoważności (`gauge_equivalent`) oraz predykaty idempotentności |
| `core.action.verify` | Werdykty audytu (`AuditVerdict`), wsadowe `gauge_consistency` oraz strumieniowy `CoherenceMonitor` |
| `core.action.effects` | Protokoły monad Kleisliego (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` oraz twierdzenia o przemienności |
| `core.action.ludics` | Protokoły ludyki w stylu Girarda (`Locus`, `Design`, `Dessein`), bramki ograniczonej eliminacji cięć oraz twierdzenia o ortogonalności |
| `core.action.ludics_lazy` | Koindukcyjne `LazyDesign`, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` oraz trójwartościowy `OrthogonalityVerdict` |
| `core.action.monads` | Konkretne monady silne (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) z modelami praw pierwszego rzędu |

## Szybki start {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Poświadcz podróż w obie strony adjunkcji α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Skomponuj realizacje prymitywów i skanonizuj kolejne obserwacje
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Śledź spójność cechowania w strumieniu realizacji
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Prymitywy i artykulacje {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

Strona DC rozpoznaje osiem prymitywów ε — siedem kanonicznych prymitywów
Diakrisis Actic oraz `EpsilonClassify` dla zadań klasyfikacji ontologicznej
(subsumcja, sprawdzanie instancji i przechodzenie taksonomii). Każdy wariant
nosi prefiks `Epsilon` i musi być obsłużony w wyczerpującym `match`:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` implementuje `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(renderuje kanoniczny znacznik ε z `primitive_as_text`) oraz `Debug`
(renderuje nazwę wariantu).

| Wariant | `primitive_as_text` | Predykat(y) zwracające `true` | Rola |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Artykułuje twierdzenie matematyczne |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Wykonuje obliczenie |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Zapisuje obserwację |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Konstruuje dowód |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Podejmuje decyzję algorytmiczną |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Odwzorowuje między prezentacjami |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Buduje jawnego świadka |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Klasyfikuje w obrębie ontologii lub taksonomii |

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Kanoniczny znacznik Unicode ε (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` tylko dla `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` dla `EpsilonConstruct`, `EpsilonMath` oraz `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` tylko dla `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` tylko dla `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` tylko dla `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` tylko dla `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Równość przez porównanie kanonicznego znacznika ε |

Bramka audytu CLI `verum audit --epsilon` wylicza każdy znacznik
`@enact(epsilon = ...)` pogrupowany według prymitywu — odpowiednik
`--framework-axioms` po stronie DC.

### `core.action.articulation` {#core-action-articulation}

`Articulation` to syntaktyczna projekcja w czasie wykonania aksjomatu
frameworku lub prymitywu Actic, łącząca nazwę frameworku, cytowanie oraz
rodowód (`lineage`). Implementuje `Clone`, `PartialEq`, `Eq`, `Hash`, `Display`
(renderuje `"<framework>:<lineage>"`) oraz `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Konstruuje artykulację bezpośrednio |
| `raw_actic_articulation` | `fn() -> Articulation` | Neutralna artykulacja Actic (`framework: "actic.raw"`, `lineage: "actic.raw"`) używana dla gołych realizacji |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Surowa artykulacja Actic, której `lineage` to `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Równość strukturalna pole po polu dla `framework`, `citation` i `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Renderuje `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` wtedy i tylko wtedy, gdy `a.framework == "actic.raw"` |

## 2. Realizacje i adjunkcja α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` definiuje `Enactment`, operatory kompozycji
i aktywacji, domknięcie autopoietyczne oraz świadków adjunkcji `α ⊣ ε`.
`Enactment` implementuje `Clone`, `PartialEq`, `Eq`, `Display` oraz `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Metody na `Enactment` {#methods-on-enactment}

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Liczba zapisanych prymitywów w `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Akcesor prymitywu indeksowany od zera; zwraca `Maybe.None` poza zakresem |
| `activation_rank` | `fn(&self) -> Int` | Bieżąca ranga aktywacji |

### Konstruktory, kompozycja, aktywacja i adjunkcja {#constructors-composition-activation-and-adjunction}

| Element | Sygnatura | Semantyka |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Jednokrokowa realizacja rangi `0` niosąca `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Pusta realizacja (`name: "id_ε"`, ranga `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Kompozycja sekwencyjna (`"a ∘ b"`): łączy `steps`, bierze `max` z `activation_rank` i rozwiązuje `articulation` przez poniższą regułę absorpcji |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Alias pisowni Diakrisis dla `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Kompozycja równoległa (`"a ∥ b"`): obecnie deleguje kroki, rangę i artykulację do `compose`, zachowując intencję równoległości w `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Zwiększa `activation_rank` o `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Alias dla `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Dodaje `k` do `activation_rank`; zwraca niezmienione `e.clone()`, gdy `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Alias dla `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | Minimalna wartość `activation_rank` wymagana do domknięcia autopoietycznego |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` wtedy i tylko wtedy, gdy `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Zwraca postać normalną cechowania dla `e`, gdy zachodzi `is_autopoietic(e)`; w przeciwnym razie zwraca `e` bez zmian |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Syntaktyczna samorealizacja `ε(α)` z pustymi `steps`, rangą `0` oraz `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Lewy funktor sprzężony zwracający `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Świadek unitu/kounitu: `true` wtedy i tylko wtedy, gdy `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Sprawdza `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Sprawdza, czy `e` zgadza się z `epsilon(alpha_of(e))` pod względem `activation_rank` i `articulation` |

**Absorpcja artykulacji w `compose` i `enact_par`:** jeśli którykolwiek
operand niesie surową artykulację Actic (`is_raw_actic`), wygrywa operand
artykułowany. Jeśli oba operandy niosą równe niesurowe artykulacje, ta
artykulacja zostaje zachowana. Jeśli oba niosą różne niesurowe artykulacje,
skomponowana realizacja resetuje się do `raw_actic_articulation()`, aby
zasygnalizować niezgodność między artykulacjami.

## 3. Katalog monad Kleisliego (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Monady Kleisliego a własności obliczeniowe"}
Verum **nie** posiada efektów algebraicznych; kompilator śledzi efekty
uboczne w czasie kompilacji poprzez **własności obliczeniowe** (`Pure`,
`IO`, `Async`, `Fallible`, `Mutates`). `core.action.effects` to kategoryczny
katalog monad Kleisliego z twierdzenia Diakrisis 17.T1 i wniosku 17.C2,
klasyfikujący rodziny monad według przemienności tensora oraz współrzędnej
ε dla rozumowania `@verify(coherent)`.
:::

### Protokoły monad {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### Typy i funkcje klasyfikatora w czasie wykonania {#runtime-classifier-types-and-functions}

`EffectKind` wylicza osiem standardowych rodzin monad i implementuje
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` oraz `Debug`. `EffectEpsilon`
klasyfikuje ich strukturalny przedział współrzędnej ε Diakrisis (`EpsZero`,
`EpsOmega` lub `EpsOmegaPlusOne`).

| Wariant `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` dla pięciu rodzin przemiennych; `false` dla `StateEffect`, `ExceptionEffect` oraz `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Strukturalny przedział współrzędnej ε |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Renderowanie ciągu Unicode (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Kanoniczna nazwa pisana wielką literą na potrzeby audytu i wyjścia JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` wtedy i tylko wtedy, gdy zarówno `k1`, jak i `k2` są przemienne |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` wtedy i tylko wtedy, gdy każdy element spełnia `is_commutative_effect` (pusta lista zwraca `true`) |

### Udowodnione twierdzenia klasyfikacyjne {#proved-classification-theorems}

Wszystkie twierdzenia klasyfikacyjne dla poszczególnych rodzin oraz wniosek
o spójności współbieżnej par są udowodnione strukturalnie (`proof by auto`)
względem `is_commutative_effect` i `effect_epsilon`, z oznaczeniem
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: przemienna, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: przemienna, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: przemienna, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: przemienna, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: przemienna, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: nieprzemienna, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: nieprzemienna, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: nieprzemienna, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (symetryczne `parallel_pair_coherent` dla dowolnej pary przemiennej)

## 4. Konkretne monady silne (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` dostarcza konkretne typy danych, samodzielne kombinatory
Kleisliego oraz rozstrzygalne modele praw pierwszego rzędu z udowodnionymi
twierdzeniami o prawach monad (`proof by auto`) dla każdej rodziny monad
w katalogu, a także `Quantum<A>`.

### Przegląd konkretnych monad {#concrete-monad-reference}

| Podmoduł | Typ i reprezentacja | Przemienna / ν | Samodzielne kombinatory | Model praw pierwszego rzędu i udowodnione twierdzenia |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Tak / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Tak / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Gdy `W` jest przemienne / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Nie / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Tak / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Całkowitoliczbowa algebra punktów bazowych (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Tylko przed pomiarem / `ω` lub `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Nie / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Tak (wielozbiór) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Model liczebności (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Nie / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Przykład: przewlekanie stanu z `State<S, A>` {#example-threading-state-with-state}

`state_run` zwraca obliczoną wartość, a po niej końcowy stan. W tym
przykładzie `state_modify` inkrementuje wejście, a `state_bind` przekazuje
zaktualizowany stan do `state_get`. Wywołanie `value_and_state(18)` zwraca
`(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Semantyka zapożyczania, klonowania i porządkowania {#borrowing-cloning-and-ordering-semantics}

- `state_get` duplikuje przychodzącą wartość poprzez jej implementację `Clone`.
  Klon może nieść współdzieloną referencję już zapisaną w tej wartości.
  Zwrócenie referencji do osadzonego pola stanu przeżyłoby wywołanie i jest
  odrzucane. Jeśli to samo lokalne obliczenie zostanie przekazane do
  `state_run` dwukrotnie, drugie wywołanie może zgłosić możliwy zapis; w
  przypadku obliczenia kopiowalnego zwiąż jego drugą kopię przed pierwszym
  wywołaniem.
- `nondeterm_map(m, f)` wywołuje `f` raz na kandydata i zachowuje ich kolejność.
  `nondeterm_bind(m, f)` łączy alternatywy zwrócone przez każde wywołanie w
  tej samej kolejności, a puste alternatywy nie wnoszą żadnych wartości. Obie
  funkcje wnioskują typ wywoływalny z nazwanej funkcji lub domknięcia.
  Referencja zwrócona z wejścia lub przechwycenia musi przeżyć wynik, który ją
  przechowuje.
- `nondeterm_strength` i `prob_strength` zapożyczają swoje współdzielone
  wejście (`&A`) i wywołują jego implementację `Clone` dla każdej alternatywy,
  zachowując kolejność kandydatów i wagi prawdopodobieństwa. Jeśli klon
  zapożycza ze swojego źródła, utrzymuj źródło przy życiu podczas korzystania
  z wyniku.
- `prob_bind` mnoży każdą zewnętrzną wagę przez wagę odpowiedniego wyniku
  wewnętrznego bez scalania zduplikowanych wartości. `prob_bernoulli(p)`
  ogranicza `p` do przedziału `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` przekazuje wcześniejsze wyjście jako pierwszy
  argument do `combine`, a wyjście wywołania zwrotnego jako drugi.

## 5. Ludyka i ograniczona leniwa eliminacja cięć {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` dostarcza dwuczęściową warstwę **ludyki** (opartą na interakcjach
semantykę dowodów Girarda), z której korzysta strategia weryfikacji `coherent`
([stopniowa weryfikacja](../verification/gradual-verification.md)).

### Powierzchnia protokołów (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Element | Sygnatura / Rodzaj | Semantyka |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Sprawdza dodatni budżet oraz polarność locus w projekcie |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Koniunkcja bramek eliminacji cięć obu projektów |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Stosuje `cut_elim_admits_normal_form_at` do obu projektów |
| `cut_elim_normal_form_exists` | Udowodnione `theorem` | Dodatni budżet przy `steps_used <= depth_budget` dopuszcza redukcję |
| `cut_elim_commutes_with_composition` | Udowodnione `theorem` | Dodatnie budżety komponują się addytywnie, pozostając dopuszczalne |
| `orthogonal_iff_cut_succeeds` | Udowodnione `theorem` | Dodatni lewy i prawy budżet implikują `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | Udowodnione `theorem` | Dualność polarności jest inwolutywna |
| `ludics_lazy_evaluation_required` | Udowodnione `theorem` | Leniwy tryb cofix wyklucza ewaluację chętną |

### Ograniczona leniwa eliminacja cięć (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Ponieważ projekty ludyki mogą rozgałęziać się w nieskończoność,
`core.action.ludics_lazy` reprezentuje strategie leniwie poprzez ślady
obserwacji i świadków produktywności z `core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` implementuje `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`) oraz
`Debug`. `OrthogonalityVerdict` implementuje `Clone`, `Copy`, `PartialEq`,
`Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`, `"depth-bound-reached"`)
oraz `Debug`.

| Element | Sygnatura | Semantyka |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Konstruuje leniwy projekt ludyki |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Sprawdza strzeżoność `corec_calls` za pomocą `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Domyślna ograniczona głębokość redukcji |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Eliminacja cięć bramkowana produktywnością: zwraca natychmiast `DepthExceeded`, jeśli którykolwiek projekt jest nieproduktywny; w przeciwnym razie uruchamia `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Odwzorowuje `Normalised` na `Orthogonal`, `NotBisimilar` na `NonOrthogonal`, a `DepthExceeded` na `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` dla `Orthogonal` i `NonOrthogonal`; `false` dla `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` wyłącznie dla `DepthBoundReached` |

Udowodnione twierdzenia (`proof by auto`) w `core.action.ludics_lazy`:
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`
oraz `productivity_gate_necessary`.

## 6. Kanonizacja cechowania (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

Kanonizacja zastępuje każdy ciąg kolejnych kroków `EpsilonObserve`
pojedynczą obserwacją i zachowuje kolejność wszystkich pozostałych
prymitywów. Pusta realizacja staje się tożsamością rangi zero
(`name: "id_ε"`) dla swojej oryginalnej artykulacji; niepusta realizacja
zachowuje swoją rangę aktywacji i artykulację z nazwą `name: "ε_canonical"`.

`gauge_equivalent` porównuje rangi aktywacji oraz uporządkowane sekwencje
prymitywów dwóch postaci kanonicznych. Rangę odczytuje się za pomocą
`activation_rank()`, długość za pomocą `step_count()`, a pojedynczy
prymityw za pomocą `step(index)` (indeksowanie od zera; poza zakresem
zwraca `Maybe.None`).

| Funkcja | Sygnatura | Semantyka |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Redukuje `e` do jego postaci normalnej cechowania |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` wtedy i tylko wtedy, gdy `canonicalise(a)` i `canonicalise(b)` mają tę samą rangę i sekwencję prymitywów |
| `canonical_size` | `fn(e: Enactment) -> Int` | Liczba kroków `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` wtedy i tylko wtedy, gdy `e` już zgadza się ze swoją postacią kanoniczną pod względem rangi i sekwencji kroków |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Sprawdzenie w czasie wykonania, czy `canonicalise(canonicalise(e))` zgadza się z `canonicalise(e)` |

Bramka audytu `verum audit --round-trip` przechodzi podróż w obie strony
`α ⊣ ε` każdego twierdzenia i raportuje przynależność do klasy równoważności
kanonicznej cechowania.

## 7. Werdykty audytu i monitorowanie spójności (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` zapewnia sprawdzanie ε pojedynczej realizacji, wsadowe
raporty spójności cechowania oraz strumieniowy `CoherenceMonitor`.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Funkcja | Sygnatura | Semantyka |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Renderuje `"consistent"`, `"too-weak"`, `"too-strong"` lub `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Kanonizuje `observed` i waliduje względem `declared` (zobacz reguły poniżej) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Porównuje każdy wpis w `observed` ze skanonizowanym pierwszym wpisem za pomocą `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Deleguje do `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Tworzy pusty monitor z `representative: Maybe.None` i zerowymi licznikami |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | Pierwsza obserwacja inicjuje `representative` i zwraca `true`; kolejne obserwacje zwiększają `consistent` (`true`) lub `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Tworzy migawkę monitora jako `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` wtedy i tylko wtedy, gdy `m.divergent == 0` (trywialnie `true`, gdy pusty) |

**Reguły egzekwowane przez `verify_epsilon`:**

- `Primitive.EpsilonObserve`: zwraca `AuditVerdict.TooWeak`, jeśli jakikolwiek
  krok w skanonizowanej realizacji jest nieobserwacyjny; w przeciwnym razie
  `Consistent`.
- `Primitive.EpsilonProve`: zwraca `AuditVerdict.TooStrong`, jeśli żaden krok
  nie spełnia `is_proof_producing`; w przeciwnym razie `Consistent`.
- `Primitive.EpsilonConstruct`: zwraca `AuditVerdict.TooStrong`, jeśli
  skanonizowana realizacja jest niepusta i nie zawiera kroku spełniającego
  `is_constructive`; w przeciwnym razie `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` oraz
  `EpsilonClassify`: zwracają `AuditVerdict.Consistent`.

Ani `ConsistencyReport`, ani `CoherenceMonitor` nie agreguje danych z wielu
prymitywów: każdy jest ograniczony do jednego `epsilon`, zlicza spójne i
rozbieżne realizacje jako pola `Int` oraz zachowuje wyłącznie pierwszą
skanonizowaną realizację jako `representative`.

:::tip{title="Unikanie kolizji nazw z verdict_as_text"}
`core.theory_interop.coord` również definiuje publiczną funkcję o nazwie
`verdict_as_text` dla `TranslationVerdict`. Importując oba moduły w tym
samym pliku, kwalifikuj wywołanie (`core.action.verify.verdict_as_text`) lub
zaimportuj tylko potrzebny wariant.
:::

## Obecne ograniczenia {#current-limitations}

- **Strukturalna kompozycja równoległa:** `enact_par` obecnie scala kroki
  i rangę aktywacji identycznie jak `compose`; odrębne przeplatanie lub
  kanonizacja cechowania w rachunku procesów nie są jeszcze zaimplementowane.
- **Konkretne nośniki monad:** `Quantum<A>` obecnie opakowuje nieprzezroczysty
  znacznik `state_tag: Text` i nośnik wartości `A` zamiast zespolonych
  wektorów amplitud przestrzeni Hilberta, bramek lub prymitywów pomiaru
  fizycznego. `Probability<A>` modeluje wyłącznie skończony nośnik dyskretny
  (brak rozkładów ciągłych; zobacz `core.math.giry` dla gęstości względem
  miary referencyjnej).
- **Modele praw monad pierwszego rzędu:** udowodnione twierdzenia o prawach
  monad w `core.action.monads.*` rozładowują się nad rozstrzygalnymi modelami
  nośników pierwszego rzędu (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`,
  masy w punktach bazowych, `QuantumState`, `ExcModel`, liczebności kandydatów,
  `IoTraceModel`) zamiast ekstensjonalnej równości funkcji wyższego rzędu.
- **Ograniczona ludyka:** eliminacja cięć i ortogonalność w
  `core.action.ludics_lazy` operują na śladach obserwacji o skończonej
  głębokości ograniczonej przez `depth_bound`. `DepthExceeded` /
  `DepthBoundReached` jest zwracane, gdy którykolwiek projekt nie przejdzie
  bramki produktywności (`!lazy_design_is_productive(...)`); produktywne ślady,
  które zgadzają się do `depth_bound`, zwracają
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`).

## Status {#status}

| Podmoduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` i `writer` przechodzą w interpreterze; `io` i `reader_state` pozostają niezweryfikowane) |

## Zobacz także {#see-also}

- [Weryfikacja → actic-dual](../verification/actic-dual.md) — twierdzenie o dualności AC/OC.
- [Weryfikacja → stopniowa weryfikacja](../verification/gradual-verification.md) — strategie weryfikacji `coherent_static`, `coherent_runtime` i `coherent`.
- [Weryfikacja → spójność](../verification/coherence.md) — operacyjne gwarancje spójności.
- [Narzędzia → CLI](../tooling/cli.md#audit-subcommands) — bramki audytu `--epsilon`, `--round-trip` i `--coherent`.
- [Stdlib → math](./math.md) — odpowiednik po stronie OC, do którego obiektów odwołują się realizacje.
- [Stdlib → współdziałanie teorii](./theory-interop.md) — most podróży w obie strony `oc_dc_bridge` i współrzędne MSFS.
