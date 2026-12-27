---
sidebar_position: 31
title: Destrukturyzacja
description: "Destrukturyzacja krotek, tablic, rekordów i struktur zagnieżdżonych w let, przypisaniach i parametrach."
locale: "pl"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/pl/docs/language/destructuring"
---

# Destrukturyzacja {#destructuring}

Verum dopuszcza wzorce po lewej stronie wiązań `let`, przypisań,
przypisań złożonych oraz parametrów funkcji. Ta strona stanowi pełną
dokumentację gramatyki i semantyki; opis samych form wzorców znajduje się
w rozdziale [Wzorce](/pl/docs/language/patterns).

Wspólna własność: wszędzie tam, gdzie poprawna jest nazwa wiązania, poprawny
jest również wzorzec strukturalny.

## Szybki start {#quick-start}

Destrukturyzuj krotki, tablice o stałym rozmiarze z `..`, warianty
`let ... else` oraz nazwane rekordy w jednym samowystarczalnym programie:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Destrukturyzacja w `let` {#destructuring-let}

### Krotki {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Ignorowanie składników:
let (first, _, _, fourth) = four_tuple();

// Krotka jednoelementowa wymaga przecinka końcowego:
let (a,) = (5,);
```

Destrukturyzacja nazwanej posiadanej krotki afinicznej lub liniowej (w tym w
parametrach funkcji, we wzorcach częściowych takich jak `let (key, _) = entry;`
oraz w przezroczystych aliasach typów) przenosi własność każdego wiązanego
składnika bezpośrednio bez klonowania, zwalniając pominięte składniki przy wyjściu
z zakresu zarówno w Poziomie 0, jak i w Poziomie 1 AOT:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // przenosi `first`; zwalnia pominięty drugi element
    first
}
```

Krotki bez ograniczeń nadal kopiują się normalnie; próba przeniesienia elementu
afinicznego lub liniowego przez wyłuskane zapożyczenie jest odrzucana.

### Tablice i wycinki {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // odrzucenie reszty
let [.., last] = list;                      // pobranie tylko ostatniego
let [a, b, .., y, z] = list;                // prefiks i sufiks

// Dokładny rozmiar — adnotacja określa długość:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Sprawdzanie długości i inicjalizacja"}
**Długość jest sprawdzana.** Wzorzec, którego długość nie zgadza się z
`[T; N]`, daje błąd `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`.

Adnotacja tablicy o stałym rozmiarze zachowuje inicjalizator, w tym wartości
zwracane przez wywołania funkcji.

Wzorzec wycinka stanowi **dolne** ograniczenie, więc błędem jest tylko zbyt
duża długość: `[first, ..]`, `[.., last]` oraz `[a, .., z]` dopasowane do
`[Int; 3]` są poprawne, podczas gdy `[a, b, c, d, ..]` daje błąd
`error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`.
:::

`..` może wystąpić **raz** na wzorzec. `..tail` wiąże pozostały wycinek;
samo `..` odrzuca resztę.

### Rekordy {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // wiązanie pól o tych samych nazwach
let Point { x, y, .. } = origin();           // pobranie dwóch, odrzucenie z
let Point { x: px, y: py, .. } = origin();   // zmiana nazw przy wiązaniu
```

Destrukturyzacja rekordu wymaga podania ścieżki do typu:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Warianty {#variants}

Destrukturyzacja wariantów łączy postacie rekordowe i krotkowe. Ponieważ
typ sumaryczny o wielu wariantach jest **odrzucalny**, zwykłe `let` zostaje
odrzucone — użyj `let ... else`, `if let` albo `match`:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // odrzucalny wariant krotkowy

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

Zwykłe `let` jest poprawne wyłącznie dla nieodrzucalnego typu jednowariantowego.

## Przypisanie z destrukturyzacją {#destructuring-assignment}

Istniejącym wiązaniom po lewej stronie można **przypisać nową wartość** za pomocą
tych samych wzorców:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // równoległa zamiana

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // przypisanie na pozycjach tablicy
```

Przypisanie z destrukturyzacją rekordu ponownie przypisuje istniejące zmienne
modyfikowalne nazwane przez wzorzec:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // ponownie przypisuje lokalną zmienną `timeout`
cfg.timeout = timeout;
```

### Przypisanie złożone z destrukturyzacją {#compound-assignment-with-destructuring}

Operatory złożone działają po składowych:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Gdy destrukturyzacja może się nie powieść — czyli dla wzorca odrzucalnego —
użyj `let else`, aby wymusić rozbieżną gałąź awaryjną:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Blok `else` musi być rozbieżny (return, continue, break, panic itd.)
```

Po `let else` wiązanie znajduje się w zakresie i ma **zawężony** typ:
`user: User` (a nie `Maybe<User>`).

Wartości tymczasowe badane w `let ... else` są posiadane przez czas dopasowania
i zwalniane w sposób czysty, jeśli wykonanie wejdzie do rozbieżnego bloku `else`
(w tym podczas odwijania stosu). Gdy wzorzec `let ... else` wydobywa zagnieżdżone
pola posiadane, afiniczne, z destruktorem lub generyczne z wycofywanej wartości
tymczasowej albo ze scrutinee afinicznego/liniowego (np. ładunku wariantu
przechowywanego wewnątrz rekordu afinicznego), własność jest przenoszona raz do
związanych zmiennych lokalnych bez podwójnego zwalniania wydobytych pól ani
wyzwalania nielegalnego klonowania, podczas gdy wszystkie niedopasowane lub
pominięte pola sąsiednie są zwalniane raz przy wyjściu z zakresu zarówno w Poziomie 0,
jak i w Poziomie 1 AOT.

## Łańcuchy if-let {#if-let-chains}

Wiele wzorców odrzucalnych można łączyć za pomocą `&&` w `if`/`while`:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Wiązania się kumulują: `a` znajduje się w zakresie podczas ewaluacji wzorca
`b`, a oba są w zakresie w ciele instrukcji. Gałąź `else` nie widzi **żadnego**
z nich.

`while let` działa w ten sam sposób:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Destrukturyzacja w `for` {#destructuring-in-for}

Zmienne pętli korzystają z pełnej gramatyki wzorców:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Destrukturyzacja w parametrach funkcji {#destructuring-in-function-parameters}

Wzorcem parametru może być dowolny **nieodrzucalny** wzorzec (krotki,
rekordy, tablice o stałym rozmiarze):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Odrzucone — wariant typu sumarycznego o wielu wariantach jest odrzucalny:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Wzorce na parametrach muszą być **nieodrzucalne** — muszą się zawsze dopasowywać.
Wzorzec odrzucalny (taki jak wariant typu sumarycznego o wielu wariantach) na
pozycji parametru jest błędem kompilacji. Gdy potrzebujesz kształtu
odrzucalnego, użyj zamiast tego `match` wewnątrz ciała.

## Reszta i ignorowanie {#rest-and-ignore}

| Konstrukcja | W krotkach/tablicach     | W rekordach                 |
|-------------|--------------------------|-----------------------------|
| `_`         | ignoruje jedną pozycję   | ignoruje jedno pole         |
| `..`        | ignoruje środek          | ignoruje pozostałe          |
| `..name`    | wiąże resztę jako wycinek| — (niedopuszczalne w rekordach) |

```verum
let [_, _, x, ..] = items;             // ignoruje dwa pierwsze, wiąże trzeci
let [a, _, b, _, c] = five_slot();     // pomija pozycje parzyste
let Point { x, .. } = pt;              // rekordy używają .. do pomijania
```

## Wzorce zagnieżdżone {#nested-patterns}

Wzorce zagnieżdżają się na dowolną głębokość:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Destrukturyzacja, przypisanie oraz `let else` obsługują wszystkie postaci
zagnieżdżone.

## Atrybuty na wzorcach {#attributes-on-patterns}

Wzorce parametrów funkcji mogą nosić atrybuty dopuszczalne dla parametrów,
takie jak `@unused`, `@noescape` lub `@no_alias`:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Atrybuty przeznaczone dla funkcji lub typów, takie jak `@must_use` i `@cold`,
dołącza się do deklaracji funkcji lub typu, a nie do poszczególnych parametrów
(`W0401`) czy wiązań `let` (instrukcje `let` nie akceptują atrybutów między `let`
a wzorcem).

## Gramatyka {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* krotka *)
                     | '[' , expression_list , ']'           (* tablica *)
                     | path , '{' , field_expr_list , '}'    (* rekord *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Zobacz także {#see-also}

- **[Wzorce](/pl/docs/language/patterns)** — gramatyka wzorców i gałęzie `match`.
- **[Wzorce aktywne](/pl/docs/language/active-patterns)** — dopasowania wzorców
  definiowane przez użytkownika.
- **[Składnia](/pl/docs/language/syntax)** — wyrażenia i instrukcje.
