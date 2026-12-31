---
sidebar_position: 46
title: core.types — zaawansowane prymitywy systemu typów
description: Rodzaje polimorficzne, ilościowa teoria typów (QTT) i dwupoziomowa teoria typów (2LTT) — słownictwo o rygorze badawczym, na którym opierają się warstwa weryfikacji oraz biblioteki wyższych rodzajów.
status: partial
status_detail: "core-tests/types/poly_kinds ma status complete w interpreterze; core-tests/types/qtt oraz core-tests/types/two_level mają częściowe pokrycie w interpreterze dla warstw danych QTT i 2LTT; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/pl/docs/stdlib/types"
---

# `core.types` — zaawansowane prymitywy systemu typów {#core-types-advanced-type-system-primitives}

Ten moduł stanowi dostępny dla użytkownika interfejs zaawansowanej
maszynerii systemu typów kompilatora. Udostępnia trzy ortogonalne
słowniki:

| Podmoduł | Teoria | Główne źródło |
|-----------|--------|------------------|
| `core.types.poly_kinds` | Rodzaje polimorficzne + unifikacja rodzajów | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Ilościowa teoria typów (świadoma zasobów) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Dwupoziomowa teoria typów (separacja faz) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` reeksportuje również wybrane najważniejsze typy i funkcje
ze wszystkich trzech podmodułów na najwyższym poziomie (dzięki czemu
`mount core.types.{Kind, Quantity, Layer};` działa bezpośrednio), obok
wstrzykiwanych przez kompilator krótkich aliasów typów prymitywnych
(`U8`, `I32`, `F64`, …).

Większość kodu aplikacyjnego nigdy nie dotyka tych modułów — stanowią
one język, którym posługują się rozszerzenia weryfikacji formalnej,
biblioteki świadome zasobów oraz autorzy makr etapowanej ewaluacji.
Cała reszta kodu pozostaje warstwę wyżej w `core.base.*`, gdzie `Maybe`,
`Result`, `List`, `Iterator`, `Heap` oraz `Shared` zapewniają już
ergonomiczny interfejs.

## Wybór podmodułu teorii typów {#choosing-a-type-theory-submodule}

| Potrzeba | Użyj | Główna powierzchnia |
| --- | --- | --- |
| Wnioskowanie protokołów wyższych rodzajów i unifikacja rodzajów (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Krotność zasobów w czasie kompilacji, wycieki liniowe i kontrole aliasowania | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Separacja faz między fibrantnymi typami kubicznymi/HoTT a ścisłymi etapami UIP / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Codzienne struktury danych i zarządzanie własnością w aplikacjach | [`core.base`](/pl/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Certyfikaty dowodów weryfikowane przez jądro i konstrukcje kubicznej HoTT | [`core.proof`](/pl/docs/stdlib/proof), [`core.math`](/pl/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Szybki start {#quick-start}

Sprawdź reguły krotności zasobów bezpośrednio za pomocą `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Związek z kompilatorem {#relationship-to-the-compiler}

Każdy podmoduł w `core.types.*` jest **odzwierciedleniem na poziomie kodu
źródłowego** odpowiadającego mu modułu kompilatora w `verum_types`,
utrzymywanym z równoległym API, tak aby narzędzia przestrzeni użytkownika
(biblioteki makr, typowane DSL, rusztowania dowodowe) mogły rozumować
za pomocą dokładnie tych samych algebr, które egzekwuje kompilator:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (ADT Kind, unifikator)  │─────▶│  ::poly_kinds            │
│                          │      │  (wnioskowanie rodzajów  │
│                          │      │   podczas sprawdz. typów)│
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, reguły przep.)│     │  (separacja etapowania)  │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — rodzaje polimorficzne {#core-types-polykinds-polymorphic-kinds}

System Hindleya-Milnera na poziomie rodzajów: zmienne rodzajowe, trzy
konstruktory rodzajów (`Type`, `Constraint`, `→`) oraz unifikacja
rodzajów pierwszego rzędu Robinsona ze sprawdzaniem występowania
(occurs-check). Odzwierciedla `verum_types::poly_kinds`, który wnioskuje
rodzaje dla deklarowanych przez użytkownika typów generycznych, protokołów
i parametrów wyższych rodzajów.

### Interfejs {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // rodzaj ograniczenia protokołowego
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, kwantyfikowalna

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` implementuje `Clone`, `PartialEq`, `Eq`, `Display` oraz `Debug`.
`KindError` implementuje `PartialEq`, `Eq`, `Display` oraz `Debug`.

### Unifikacja {#unification}

Pełny unifikator pierwszego rzędu w stylu Robinsona jest dostarczany w tym
module i zwraca `Result<KindSubst, KindError>` — `Result.Ok(subst)`
przenosi najogólniejsze podstawienie czyniące `a ≡ b`, albo ustrukturyzowany
błąd `KindError` (`Mismatch` lub `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Sprawdzenie występowania (occurs-check) wyklucza cykle takie jak
`α ~ * → α`, które w przeciwnym razie rozwijałyby się do nieskończonego
rodzaju. `kind_apply` przechodzi po rodzaju, podstawiając każdą zmienną
`KVar` obecną w `s` (jest idempotentne, gdy podstawienie ma postać
normalną), a `kind_compose(s1, s2)` oblicza `s2 ∘ s1` (zastosuj `s1`,
a następnie `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Funkcje pomocnicze {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — każdy liść to `KType` / `KConstraint`; nigdzie nie ma
  `KVar`. Docelowy kształt po zakończeniu wnioskowania.
- `kind_arity` — liczba poziomów `KArrow` na prawym kręgosłupie. `Type`
  ma arność 0; `Type → Type → Type` ma arność 2.
- `apply_args` — łańcuchowo unifikuje listę rodzajów argumentów przez
  kręgosłup strzałkowy, zwracając `Result.Ok(KindApplication { result, bindings })`
  albo `Result.Err(KindError.OverApplication { .. })` / błąd unifikacji.
- `free_vars` — zbiera zdeduplikowany zbiór `Set<Text>` wszystkich wolnych
  nazw `KVar` w `k`.

### Typowi odbiorcy {#typical-consumers}

- **Protokoły wyższych rodzajów**: `type Functor is protocol { type F<_>; … };`
  — parametr typu `F<_>` jest wnioskowany w rodzaju `* → *`.
- **Hierarchie protokołów** nad konstruktorami typów: np. `Monad<M<_>>`
  rozszerzający `Applicative<M<_>>` wymaga, aby oba `M` miały rodzaj `* → *`.
- **Kontenery heterogeniczne**: `HList` / `HMap` kodują listę rodzajów
  swoich elementów na poziomie rodzajów i unifikują rodzaje poszczególnych
  elementów względem `* → *`, gdy kontener mapuje po swoich elementach.

## `core.types.qtt` — ilościowa teoria typów {#core-types-qtt-quantitative-type-theory}

Każde wiązanie niesie *ilość* (quantity) — element półpierścienia
zasobów `{0, 1, ω}` rozszerzonego o ograniczone liczniki afiniczne
`AtMost { n }` (wymazane / liniowe / nieograniczone / co najwyżej `n`).
System typów egzekwuje te liczniki w czasie kompilacji, zapobiegając
*wyciekom zasobów* (liniowe wiązanie użyte zero razy) oraz *naruszeniom
aliasowania* (liniowe wiązanie użyte dwa razy).

### Interfejs {#surface-1}

```verum
public type Quantity is
    | Zero                            // wymazana (tylko czas kompilacji)
    | One                             // dokładnie raz w czasie wykonania
    | Many                            // nieograniczone ponowne użycie
    | AtMost { public n: Int{>= 0} }; // afiniczna (co najwyżej n użyć)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Kompozycja sekwencyjna (suma użyć w sekwencjonowaniu `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Kompozycja multiplikatywna (skalowanie pod wiązaniami λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Porządek podilości: Zero ≤ One ≤ AtMost(n) ≤ Many (dla n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

Algebra:

| Operacja | Element neutralny | Element pochłaniający | Uwaga |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | sekwencyjny przepływ `let` (nasyca się przy `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | skalowanie pod λ (`Many × Zero == Zero`) |
| `is_sub` | zwrotna, antysymetryczna, przechodnia | — | steruje koercją ilości |

`normalize_quantity` zwija `AtMost { n: 0 }` do `Zero` oraz
`AtMost { n: m }` dla `m > QTT_SATURATION` do `Many`, zachowując
jednocześnie rozróżnienie między `AtMost { n: 1 }` a `One` (ponieważ
`AtMost { n: 1 }` dopuszcza zero użyć, a `One` wymaga dokładnie jednego).

`add_quantity` to kompozycja sekwencyjna: gdy wiązanie przepływa przez
dwa następujące po sobie kroki, zaobserwowane użycia są sumowane.
`mul_quantity` skaluje pod wiązaniem: jeśli parametr jest używany `outer`
razy w ciele, a związana wartość niesie ilość `inner`, jej efektywne
użycie na miejsce wywołania wynosi `outer × inner`. Obie operacje nasycają
się do `Many` przy `QTT_SATURATION` (`1 << 30`), dzięki czemu typ uściślający
`Int{>= 0}` na `AtMost.n` nigdy się nie przepełnia.

### Śledzenie użycia {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` oraz `QttViolation`
implementują `PartialEq`, `Eq`, `Clone`, `Display` oraz `Debug`
(`UsageCount` implementuje także `Copy`). `UsageMap` celowo pomija
`Eq` oraz `Display`, ponieważ iteracja po wpisach mapy nie ma kanonicznej
kolejności — liczniki należy odczytywać przez `usage_of`.

- `merge_sequential` sumuje liczniki użyć punktowo wzdłuż sekwencyjnych
  instrukcji (`stmt1; stmt2`).
- `merge_branches_max` bierze maksimum punktowe po alternatywnych
  gałęziach przepływu sterowania (`if`/`else`, ramiona `match`).
- `check_binding` sprawdza jedno wiązanie względem zaobserwowanej liczby
  użyć; `check_usage` sprawdza całą listę `List<TrackedBinding>` danego
  zakresu względem `UsageMap`, zwracając wszystkie naruszenia w kolejności
  deklaracji.

`check_binding` najpierw normalizuje zadeklarowaną ilość, a następnie stosuje:

| zadeklarowano | zaobserwowano | werdykt |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — wymazane wiązanie dotarło do czasu wykonania |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | cokolwiek | `None` |

`One` przy `observed != 1` daje dwa odrębne naruszenia: zero użyć zwraca
`UnderUse`, a dwa lub więcej zwraca `OverUse` (niosące zaobserwowaną liczbę).

### Typowi odbiorcy {#typical-consumers-1}

- **Uchwyty plików, gniazda, kanały** — wiązania liniowe zapobiegają
  użyciu po zamknięciu, podwójnemu zamknięciu oraz wyciekowi bez zamknięcia.
- **Kanały jednorazowe** (`oneshot.Sender`) — operacja `send` konsumuje
  nadawcę z ilością `One`.
- **Tokeny uprawnień (capability tokens)** — sekrety, autoryzacja o zakresie
  sesji, kryptograficzne wartości jednorazowe (nonce); ilość `Zero` sprawia,
  że tokeny wyłącznie dowodowe mogą zostać wymazane po weryfikacji.

Zobacz [`language/linearity`](/pl/docs/language/linearity), aby poznać
składnię powierzchniową budującą na QTT (modyfikatory typów `affine` i `linear`).

## `core.types.two_level` — separacja faz 2LTT {#core-types-twolevel-2ltt-phase-separation}

Woevodsky oraz grupa Annenkov–Capriotti–Kraus–Sattler dzielą uniwersa
warstwowo na dwa poziomy:

- **Fibrant** — wspiera HoTT / kubiczną teorię typów; UIP *nie* zachodzi;
  ścieżki są obiektami pierwszej kategorii.
- **Strict** — spełnia zasadę jednoznaczności dowodów identyczności (UIP);
  równość jest rozstrzygalna; brak obliczeń na ścieżkach.

Interfejs biblioteki standardowej odzwierciedla `verum_types::two_level`,
dzięki czemu narzędzia mogą modelować warstwy uniwersów i egzekwować
jednokierunkową regułę koercji.

### Interfejs {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / kubiczna — UIP nie zachodzi
    | Strict;                         // UIP zachodzi — rozstrzygalna równość

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // zaraźliwość ścisłości
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // zwijanie z elementem neutralnym Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` oraz `LayerVerdict` implementują
`PartialEq`, `Eq`, `Clone`, `Display` oraz `Debug`. `Layer` implementuje
również `Copy` i `Ord` (`Layer.Fibrant < Layer.Strict`, zgodnie z
`layer_flows_to`).

### Dwa niezmienniki {#the-two-invariants}

1. **Przepływ warstw** — `Fibrant ≼ Strict`. Uniwersum `Fibrant` ulega
   koercji *do* uniwersum `Strict` na tym samym poziomie, ale nie w drugą
   stronę. `universe_coerces_to` egzekwuje to z wymaganiem równego poziomu
   (przez granicę warstw nie następuje zmiana poziomu).
2. **Zaraźliwość ścisłości** — jeśli jakakolwiek składowa typu sumarycznego,
   iloczynowego lub Σ niesie warstwę `Strict`, całość niesie `Strict`.
   `layer_mix` jest przemienne i oblicza kres górny (join) w kracie
   `Strict > Fibrant`; `layer_mix_all` zwija listę warstw z elementem
   neutralnym `Layer.Fibrant`.

### Bramka poprawności {#soundness-gate}

`check_layer_flow(actual, expected)` zwraca `LayerVerdict.LayerOk`
wyłącznie wtedy, gdy faktyczne uniwersum może legalnie pojawić się tam,
gdzie wymagane jest `expected`. Dwa tryby błędu są raportowane oddzielnie,
aby diagnostyka odróżniała „zły poziom uniwersum” (`LevelMismatch`) od
„próby użycia typu ścisłego tam, gdzie wymagany był typ fibrantny”
(`StrictInFibrant`).

### Typowi odbiorcy {#typical-consumers-2}

- **Typy uściślające** — predykaty uściślające ewaluują się w warstwie
  `Strict` (arytmetyka indeksów kończy działanie i respektuje UIP). Wartości
  `Fibrant` można konwertować do kontekstów `Strict` na tym samym poziomie
  poprzez `universe_coerces_to`, podczas gdy `check_layer_flow` zapobiega
  wyciekowi równości wyłącznie ścisłych z powrotem do obliczeń na
  ścieżkach fibrantnych.
- **Kubiczna biblioteka standardowa HoTT** (`core.math.hott`, `core.math.cubical`)
  — typy ścieżek, `transport`, `hcomp` oraz `Glue` żyją w `Fibrant`;
  wmieszanie typu `Strict` do definicji fibrantnej jest wychwytywane jako
  `StrictInFibrant`.
- **Fazy metaprogramowania** — etapowane redukcje `@meta` działają w
  `Strict` (rozstrzygalna równość w czasie kompilacji), wyraźnie oddzielone
  od kodu fibrantnego czasu wykonania lub kodu polimorficznego względem ścieżek.

## Jak te trzy współpracują {#how-these-three-interact}

Te trzy słowniki są celowo ortogonalne:

| | Kind | Quantity | Layer |
|-|------|----------|-------|
| Co parametryzuje | Konstruktory typów | Wiązania | Uniwersa |
| Przykłady | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Sprawdzane na etapie | Wnioskowanie typów | Analiza użycia | Sprawdzanie przepływu uniwersów |

Wiązanie może jednocześnie nieść wszystkie trzy adnotacje. Na przykład
liniowy uchwyt pliku używany w funkcji o typach uściślających wewnątrz
uniwersum fibrantnego ma:

- Kind `*` (typ jest zwykłym typem na poziomie wartości).
- Quantity `One` (uchwyt jest używany dokładnie raz — zapis, a następnie zamknięcie).
- Layer `Fibrant` (uniwersum otaczającej funkcji uczestniczy w strukturze
  homotopijnej modułu).

Te trzy sprawdzenia są niezależne i przemienne — kompilator uruchamia
najpierw wnioskowanie rodzajów (określa ono, czy typy są poprawnie
zbudowane), następnie analizę użycia QTT, a na końcu przepływ warstw.
Błąd w dowolnej fazie jest raportowany jako osobna diagnostyka.

## Kiedy tu sięgać {#when-to-reach-here}

Z kodu aplikacyjnego niemal nigdy. Biblioteki potrzebujące:

- **Dyspozycji protokołów wyższych rodzajów nad rodzajami innymi niż `Type`** —
  np. generycznego `Traversable` abstrahującego po rodzaju kontenera.
- **Śledzenia zasobów liniowych wykraczającego poza typy `affine`** — np.
  protokołu z typowaniem sesji, gdzie w każdym stanie musi zostać wysłany
  dokładnie jeden komunikat.
- **Obliczeń etapowanych**, w których wartości czasu kompilacji mają
  odmienne warstwy uniwersów niż typy fibrantne — np. skompilowanego
  wyrażenia regularnego, którego reprezentacja czasu kompilacji żyje w
  `Strict`, a interfejs czasu wykonania jest oddzielony przez przepływ warstw.

…sięgają po te moduły. Cała reszta pozostaje warstwę wyżej w `core.base.*`.

## Zobacz też {#see-also}

- [`language/dependent-types`](/pl/docs/language/dependent-types) — jak
  typy Σ, Π oraz ścieżek komponują się z tymi prymitywami.
- [`language/linearity`](/pl/docs/language/linearity) — składnia powierzchniowa
  korzystająca z `core.types.qtt`.
- [`verification/cubical-hott`](/pl/docs/verification/cubical-hott) — DSL
  dowodzenia dla warstwy fibrantnej.
- [`language/meta/overview`](/pl/docs/language/meta/overview) — etapowane /
  dwupoziomowe metaprogramowanie.
