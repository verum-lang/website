---
sidebar_position: 33
title: Wzorce aktywne
description: "Wzorce definiowane przez użytkownika w stylu języka F# — całkowite, częściowe i parametryzowane."
locale: "pl"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/pl/docs/language/active-patterns"
---

# Wzorce aktywne {#active-patterns}

**Wzorzec aktywny** to gałąź dopasowania definiowana przez użytkownika. Wygląda
i zachowuje się jak wzorzec konstruktora, ale logika dopasowania jest zwykłym
ciałem funkcji — co oznacza, że mechanizm dopasowania może obliczać,
parsować lub badać dane wejściowe przed podjęciem decyzji, czy (i jak)
następuje dopasowanie.

Ta strona dokumentuje:

- Jak **deklarować** wzorzec aktywny (`pattern …`).
- Jak **używać** go w gałęziach `match`.
- Różnicę między wzorcami **całkowitymi** a **częściowymi**.
- Kombinatory wzorców (`&`, `|`).

## Szybki start {#quick-start}

Uruchom już dziś całkowity klasyfikator oparty na typie sumowym, aby w przejrzysty sposób modelować własne widoki wzorców w wykonywalnym kodzie Verum:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Pierwszy przykład {#a-first-example}

Idiomatyczny dla języka F# wzorzec „liczb parzystych”:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

Deklaracja `pattern Even(n: Int) -> Bool = n % 2 == 0;` oznacza:
*„`Even` jest wzorcem, który przyjmuje `Int` i dopasowuje się wtedy, gdy `n % 2 == 0`.”*

W gałęzi dopasowania `Even()` nie przyjmuje argumentów w nawiasach, ponieważ
samym obiektem dopasowania jest `n`. Puste nawiasy sygnalizują, że jest to
wzorzec **całkowity** — zawsze kończy się decyzją tak/nie i nie wyodrębnia
wartości składowych.

## Gramatyka deklaracji {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* parametry dla wzorca *)
pattern_params      = [ param , { ',' , param } ] ;  (* dopasowywany obiekt (obiekty) *)
```

**Typ wynikowy** wzorca określa jego kategorię:

| Typ wynikowy | Rodzaj     | Znaczenie                                         |
|--------------|------------|---------------------------------------------------|
| `Bool`       | Całkowity  | Czy obiekt pasuje? Brak wyodrębniania.            |
| `Maybe<T>`   | Częściowy  | Jeśli obiekt pasuje, wyodrębnij wartość typu `T`. |

## Wzorce całkowite {#total-patterns}

Zwracają `Bool`. Służą do sprawdzania warunku w formie wzorca:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

W połączeniu z koniunkcją wzorców `&` można je komponować:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

Operator `&` dopasowuje się wtedy, gdy pasują **oba** wzorce. W przeciwieństwie
do `|` (wzorca alternatywnego), `&` nie wprowadza żadnego rozgałęzienia;
przepuszcza ten sam obiekt przez dwa warunki.

## Wzorce parametryzowane {#parameterised-patterns}

Wzorzec może przyjmować **parametry wzorca** — wartości przekazywane w miejscu
dopasowania — oprócz samego obiektu dopasowania. Gramatyka używa dwóch grup
nawiasów:

```verum
//                     parametry wzorca     obiekt dopasowania
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**Pierwsza** grupa nawiasów zawiera parametry wzorca; **druga** dotyczy
obiektu dopasowania. Całkowite wzorce parametryzowane zawsze używają
podwójnych nawiasów w gałęziach dopasowania: `InRange(0, 100)()`.

:::caution{title="Parametry wzorca są parsowane, ale nie są jeszcze podpięte pod sprawdzanie typów"}

Parser akceptuje składnię parametryzowaną z dwiema grupami nawiasów (`pattern Name(p: T)(subject: U)`),
jednak obecnie odrzuca pierwszą grupę parametrów podczas budowania `PatternDecl`,
a `verum_types` rejestruje wyłącznie parametry obiektu dopasowania. Do czasu
podpięcia wiązania parametrów przez sprawdzanie typów i obniżanie używaj
nieparametryzowanych całkowitych lub częściowych wzorców aktywnych albo strażników
`if` w `match` dla predykatów parametryzowanych wartością.

:::

## Wzorce częściowe {#partial-patterns}

Wzorzec zwracający `Maybe<T>` jest **częściowy**: po dopasowaniu tworzy
wartość typu `T`, którą gałąź dopasowania może związać:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Drugie nawiasy `(n)` zawierają **wzorzec wiążący** — zwykły wzorzec,
który wiąże wszystko, co wyodrębnił wzorzec częściowy.

Parametryzowane wzorce częściowe działają w ten sam sposób:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Lub zwięzła postać bez parametrów:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Używanie wzorców w pozycjach zagnieżdżonych {#using-patterns-in-nested-positions}

Wzorce aktywne mogą występować **wszędzie tam, gdzie może wystąpić wzorzec** —
nie tylko na najwyższym poziomie w `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Komponują się z destrukturyzacją, `let else`, łańcuchami `if let` oraz
wzorcami strumieniowymi.

## Interakcja ze strażnikami {#interaction-with-guards}

Wzorce aktywne zastępują większość zastosowań strażników `if` w gałęziach
dopasowania. Obie formy są wymienne, lecz niosą inną intencję:

```verum
// Forma ze strażnikiem: warunek jest doraźny, lokalny dla tej gałęzi.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Forma ze wzorcem aktywnym: warunek jest nazwany, wielokrotnego użytku i kompozycyjny.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Warto preferować wzorce aktywne, gdy warunek nadaje się do ponownego użycia
lub pojawia się w wielu miejscach; strażniki zaś przy jednorazowych
sprawdzeniach.

## Widoczność {#visibility}

`public pattern` jest eksportowany tak jak każdy inny element najwyższego poziomu.
Wzorce prywatne są lokalne dla modułu. Wzorce aktywne są zawsze deklaracjami
najwyższego poziomu — bloki `implement` dopuszczają funkcje, typy powiązane,
stałe oraz klauzule dowodowe, a nie elementy `pattern` — więc wzorzec
przypisany do typu generycznego deklaruje własne parametry typu:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Wzorce generyczne {#generic-patterns}

Wzorce mogą być generyczne względem typu obiektu dopasowania:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Parametry typu deklaruje się zwykłą składnią generyczną (w nawiasach
ostrych).

## Wyczerpywalność {#exhaustiveness}

Wzorce aktywne są **nieprzezroczyste** dla narzędzia sprawdzającego
wyczerpywalność — kompilator nie jest w stanie w ogólności udowodnić, że
zestaw wzorców aktywnych pokrywa wszystkie przypadki. **Musisz** dołączyć
gałąź przechwytującą `_ =>`, gdy wzorce aktywne są jedynymi alternatywami:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // wymagane, mimo że Even i Odd logicznie pokrywają Int
}
```

Ciało `unreachable()` jest optymalizowane, jeśli solver potrafi udowodnić
kompletność gałęzi w funkcji oznaczonej `@verify(formal)` — zobacz
[DSL dowodów](/pl/docs/language/proof-dsl).

## Ściągawka deklaracji {#declaration-cheatsheet}

| Kształt                         | Deklaracja                                                                | Użycie w dopasowaniu |
|---------------------------------|---------------------------------------------------------------------------|----------------------|
| Całkowity, bez parametrów       | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`             |
| Całkowity, z parametrami        | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`  |
| Częściowy, bez parametrów       | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`         |
| Częściowy, z parametrami        | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)` |
| Generyczny częściowy            | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`         |

## Gramatyka {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* całkowity, bez parametrów *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* częściowy, bez parametrów *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* z parametrami *)
```

## Zobacz także {#see-also}

- **[Wzorce](/pl/docs/language/patterns)** — pełna gramatyka wzorców.
- **[Destrukturyzacja](/pl/docs/language/destructuring)** — formy wzorców w wiązaniach.
- **[Literały otagowane](/pl/docs/language/tagged-literals)** — `rx#"..."`, naturalne
  dane wejściowe dla `RegexMatch`.
