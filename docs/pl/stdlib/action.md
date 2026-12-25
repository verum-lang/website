---
sidebar_position: 25
title: "core.action — realizacje Diakrisis po stronie DC"
description: "Połowa zorientowana na zależności (DC) w dualności AC/OC. Artykulacje, realizacje, prymitywy ε, monady, ludyka oraz kanonizacja cechowania."
status: regression-only
slug: "/pl/docs/stdlib/action"
locale: "pl"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — realizacje Diakrisis po stronie DC {#core-action-the-dc-side-diakrisis-enactments}

Moduł `core.action` jest połową **zorientowaną na zależności (DC, Dependency-Centric)**
dualności AC/OC w języku Verum. Tam, gdzie `core.math` dostarcza *obiekty* —
artykulacje, twierdzenia, struktury matematyczne — `core.action`
dostarcza *akcje*: operacyjny zapis tego, *który prymityw ε
został aktywowany* dla każdej artykulacji.

Obie połowy łączy twierdzenie Diakrisis 108.T (dualność Mority
AC/OC): każda artykulacja `α` ma kanoniczną realizację
`ε(α)`, a każda realizacja niesie jednoznaczną artykulację.
Sprzężenie (adjunkcja) α ⊣ ε jest realizowane w języku Verum przez
parę operatorów `epsilon` / `alpha_of`, przy czym tożsamość unitu
jest egzekwowana przez jądro, a tożsamość kounitu jest poświadczana
z dokładnością do kanonizacji cechowania.

Opis koncepcyjny znajduje się w rozdziale
[Weryfikacja → actic-dual](../verification/actic-dual.md). Ta
strona dokumentuje rzeczywistą powierzchnię biblioteki standardowej.

## 1. Osiem prymitywów ε {#1-the-eight-ε-primitives}

Strona DC rozpoznaje osiem prymitywów ε — siedem kanonicznych
prymitywów aktycznych Diakrisis oraz `EpsilonClassify` do klasyfikacji
ontologicznej:

```verum
public type Primitive is
    EpsilonMath        // artykułuj twierdzenie matematyczne
  | EpsilonCompute     // wykonaj obliczenie
  | EpsilonObserve     // zarejestruj obserwację
  | EpsilonProve       // skonstruuj dowód
  | EpsilonDecide      // podejmij decyzję (algorytmiczną)
  | EpsilonTranslate   // odwzoruj między prezentacjami
  | EpsilonConstruct   // zbuduj świadka
  | EpsilonClassify;   // umieść obiekt w taksonomii
```

Każdy wariant nosi przedrostek `Epsilon`, a łącznie jest ich osiem —
`EpsilonClassify` musi być obsługiwany wraz z siedmioma klasycznymi
prymitywami w wyczerpującym wyrażeniu `match`.

Każda akcja w systemie podnosi się do *dokładnie jednego* prymitywu.
Bramka audytu `verum audit --epsilon` wylicza każdy znacznik
`@enact(epsilon = ...)` pogrupowany według prymitywu — odpowiednik
flagi `--framework-axioms` po stronie DC.

## 2. Cztery typy rdzeniowe {#2-the-four-core-types}

Obok powyższego typu `Primitive`, `core.action` definiuje trzy rdzeniowe
typy danych — `Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`) oraz `EffectKind` (`core.action.effects`):

```verum
// Realizacja to nazwana sekwencja prymitywów z rangą aktywacji
// oraz artykulacją, którą realizuje.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // np. "lurie_htt"
    citation:  Text,                // np. "HTT 6.2.2.7"
    lineage:   Text,
};

// Osiem efektów nazwanych od rodziny monad, którą każdy z nich oznacza.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` łączy `Articulation` (co jest twierdzone) z uporządkowaną
sekwencją `steps: List<Primitive>` (jak jest realizowane) oraz
`activation_rank: Int`. Kanonizację cechowania dla tożsamości kounitu
udostępnia osobno `core.action.gauge.canonicalise`.

## 3. Protokoły monad — infrastruktura kategorialna {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` dostarcza trzy protokoły monad używane przez
katalog efektów Kleisliego:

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

Konkretne typy danych monad oraz samodzielne operatory znajdują się
w katalogu `core/action/monads/`:

| Plik | Typ | Zastosowanie |
|---|---|---|
| `monads/pure.vr` | `Pure<A>` | monada tożsamościowa `Identity(A)` (przemienna) |
| `monads/reader.vr` | `Reader<R, A>` | przekazywanie środowiska tylko do odczytu `R` przez realizacje (przemienna) |
| `monads/writer.vr` | `Writer<W, A>` | akumulacja monoidalnego wyjścia `W` w łańcuchach realizacji (przemienna, gdy `W` jest przemienne) |
| `monads/state.vr` | `State<S, A>` | przekazywanie stanu typu `S` z jednego obliczenia do następnego i zwracanie wartości typu `A` (nieprzemienna) |
| `monads/probability.vr` | `Probability<A>` | ważone skończone rozkłady dyskretne (przemienna przy niezależnym iloczynie tensorowym) |
| `monads/quantum.vr` | `Quantum<A>` | monada efektów kwantowych ważona amplitudami |
| `monads/nondeterm.vr` | `Nondeterm<A>` | wyliczanie skończonych alternatyw w kolejności (przemienna) |
| `monads/exception.vr` | `Exception<E, A>` | monada błędu przerywająca wykonanie `Throw(E) \| Done(A)` (nieprzemienna) |
| `monads/io.vr` | `Io<A>` | odroczony efekt wejścia/wyjścia czasu wykonania (nieprzemienna) |

`state_run` zwraca obliczoną wartość, a po niej stan końcowy. W poniższym przykładzie `state_modify` zwiększa argument wejściowy, a `state_bind` przekazuje zaktualizowany stan do `state_get`. Wywołanie `value_and_state(18)` zwraca `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` duplikuje przychodzącą wartość za pomocą jej implementacji `Clone`. Klon może przenosić współdzieloną referencję już przechowywaną w tej wartości. Zwrócenie referencji do pola wewnętrznego stanu przeżyłoby wywołanie i zostaje odrzucone. Jeśli to samo lokalne obliczenie zostanie przekazane do `state_run` dwukrotnie, drugie wywołanie może zgłosić możliwy zapis. W przypadku obliczenia kopiowalnego utwórz jego drugą kopię przed pierwszym wywołaniem.

`nondeterm_map(m, f)` wywołuje `f` jednokrotnie dla każdego kandydata i zachowuje ich kolejność.
`nondeterm_bind(m, f)` łączy alternatywy zwracane przez kolejne wywołania w tej
samej kolejności. Puste alternatywy nie wnoszą żadnych wartości. Obie funkcje wnioskują
typ obiektu wywoływalnego z nazwanej funkcji lub domknięcia. Referencja zwrócona
z wejścia lub przechwycenia musi przeżyć wynik, który ją przechowuje.

`nondeterm_strength` oraz `prob_strength` zapożyczają swoje współdzielone wejście i wywołują
jego implementację `Clone` dla każdej alternatywy. Alternatywy zachowują
swoją kolejność, a każde prawdopodobieństwo zachowuje swoją wagę. Jeśli klon zawiera
referencję do źródła, utrzymuj źródło przy życiu podczas korzystania z wyniku.
`prob_bind` mnoży każdą wagę zewnętrzną przez wagę odpowiadającego jej
wyniku wewnętrznego. `writer_bind` łączy wcześniejsze wyjście z wyjściem
wywołania zwrotnego w tej właśnie kolejności.

## 4. Ludyka — interaktywna struktura dowodowa {#4-ludics-interactive-proof-structure}

`core.action` dostarcza warstwę **ludyki** (opartą na interakcji teorię
dowodu Girarda), która udostępnia *gry* jako obiekty pierwszej kategorii:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// Dwa miejsca (loci) oraz punkty korekursji, które przechodzi sprawdzenie produktywności.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Dwa werdykty o ograniczonej głębokości w `core.action.ludics_lazy`:

| Werdykt | Warianty i znaczenie |
|---|---|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — wynik `bounded_cut_elim` (domyślna głębokość `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — wynik `orthogonal`. |

Warstwa ludyki jest wykorzystywana przez strategię weryfikacji `coherent`
([gradual-verification](../verification/gradual-verification.md))
do rozpoznawania dwukierunkowych gier α/ε.

## 5. Kanonizacja cechowania — świadek kounitu {#5-gauge-canonicalisation-the-counit-witness}

Kanonizacja zastępuje każdy ciąg następujących po sobie kroków `EpsilonObserve`
pojedynczą obserwacją i zachowuje kolejność pozostałych prymitywów.
Pusta realizacja staje się tożsamością rangi zerowej dla swojej pierwotnej
artykulacji. Niepusta realizacja zachowuje swoją rangę i artykulację.

`gauge_equivalent` porównuje rangi aktywacji oraz uporządkowane sekwencje
prymitywów dwóch postaci kanonicznych. Rangę odczytuje się przez `activation_rank()`,
długość przez `step_count()`, a pojedynczy prymityw przez `step(index)`.
Indeksy zaczynają się od zera. Indeks spoza sekwencji zwraca `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

Bramka audytu `verum audit --round-trip` przechodzi podróż powrotną
α ⊣ ε każdego twierdzenia i raportuje przynależność do klasy
równoważności kanonicznej względem cechowania.

## 6. AuditVerdict, ConsistencyReport oraz CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` udostępnia warstwę *audytu* po stronie DC:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Oba typy odnoszą się do pojedynczego epsilon i zliczają, zamiast zbierać kolekcje.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // pierwsza spójna realizacja
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Żaden z tych typów nie agreguje wyników między prymitywami: raport dotyczy
pojedynczego ε wskazanego w polu `epsilon`, a liczniki mają typ `Int`,
a nie są listami zestawień na prymityw lub na szkielet pojęciowy. Nie ma
listy `gauge_violations` — rozbieżność zwiększa `divergent_count`,
a jedyną zachowywaną realizacją jest `representative`, czyli pierwsza spójna
realizacja, względem której oceniano pozostałe.

## 7. Odsyłacze krzyżowe {#7-cross-references}

- [Weryfikacja → actic-dual](../verification/actic-dual.md) —
  twierdzenie o dualności.
- [Weryfikacja → gradual-verification](../verification/gradual-verification.md)
  — strategie `coherent_static` / `coherent_runtime` / `coherent`,
  które korzystają z `core.action`.
- [Narzędzia → CLI](../tooling/cli.md#audit-subcommands) — bramki
  audytu `--epsilon` oraz `--coherent`.
- [Weryfikacja → spójność](../verification/coherence.md) —
  operacyjna warstwa spójności.
- [Stdlib → math](./math.md) — odpowiednik po stronie AC (*obiekty*,
  na które wskazują realizacje).
