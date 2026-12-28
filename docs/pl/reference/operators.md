---
sidebar_position: 3
title: "Operatory"
description: "Pełna tabela operatorów — pierwszeństwo, łączność, protokół przeciążania."
locale: "pl"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/pl/docs/reference/operators"
---

# Operatory {#operators}

Wszystkie operatory w języku Verum, pogrupowane według kategorii, wraz z
pierwszeństwem, łącznością oraz protokołem, który należy zaimplementować, aby
zmienić ich zachowanie.

## Szybki start {#quick-start}

Przećwicz pierwszeństwo operatorów arytmetycznych, maski bitowe, koalescencję
wartości pustych (`??`) oraz zakresy domknięte (`..=`) w jednym uruchamialnym
przykładzie:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Tabela pierwszeństwa {#precedence-table}

Od **najściślej wiążących** (obliczanych najpierw) do **najluźniejszych**.

| Pierwsz. | Operatory                                                        | Łączność | Protokół przeciążenia     |
|---------:|------------------------------------------------------------------|----------|---------------------------|
| 1        | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | lewa     | `Index`, `IndexMut`       |
| 2        | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | prefiks | `Neg`, `Not`, `Deref` |
| 3        | `as` (rzutowanie)                                                | lewa     | — (rzutowanie sprawdzane przez kompilator) |
| 4        | `**` (potęgowanie)                                               | prawa    | — (wbudowane numeryczne)  |
| 5        | `*`, `/`, `%`                                                    | lewa     | `Mul`, `Div`, `Rem`       |
| 6        | `+`, `-`                                                         | lewa     | `Add`, `Sub`              |
| 7        | `<<`, `>>`                                                       | lewa     | `Shl`, `Shr`              |
| 8        | `&` (bitowe AND)                                                 | lewa     | `BitAnd`                  |
| 9        | `^` (bitowe XOR)                                                 | lewa     | `BitXor`                  |
| 10       | `\|` (bitowe OR)                                                 | lewa     | `BitOr`                   |
| 11       | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | lewa     | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12       | `&&` (logiczne AND)                                              | lewa     | leniwe (short-circuit)    |
| 13       | `\|\|` (logiczne OR)                                             | lewa     | leniwe (short-circuit)    |
| 14       | `..`, `..=` (zakres)                                             | lewa     | —                         |
| 15       | `??` (koalescencja wartości pustych), `->` / `implies`, `=>`, `<->` (implikacja / równoważność) | prawa | —               |
| 16       | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | prawa  | `AddAssign`, `SubAssign`, … |
| 17       | `\|>` (potok)                                                    | lewa     | —                         |

**Niższa liczba = ściślejsze wiązanie.** `a + b * c` parsuje się jako
`a + (b * c)`, ponieważ `*` (5) wiąże ściślej niż `+` (6).

**Zakresy wiążą ściślej niż `??` i implikacja, podczas gdy `??` oraz
operatory implikacji współdzielą poziom 15**: `..` / `..=` jest łączny
lewostronnie na poziomie 14, a `??`, `->` / `implies`, `=>` oraz `<->`
współdzielą prawostronnie łączny poziom 15 (`a ?? b implies c` grupuje się
jako `a ?? (b implies c)`, `a ?? b ?? c` grupuje się jako `a ?? (b ?? c)`,
a `P implies Q implies R` grupuje się jako `P implies (Q implies R)`). Słowo
`iff` jest akceptowane wyłącznie jako relacja kroku wewnątrz łańcuchów
dowodowych `calc { ... }`, a nie jako ogólny operator wyrażeń.

**Trzy operatory bitowe mają trzy poziomy, nie jeden** — `&` wiąże ściślej niż
`^`, które wiąże ściślej niż `|`, tak jak w C. Zatem `a | b & c` to
`a | (b & c)`, a `diff | a ^ b` akumuluje `a ^ b` do `diff`, zamiast wykonywać
operację xor na `diff | a`.

**Porównanie stanowi jeden lewostronnie łączny poziom**, więc `a == b < c`
grupuje się jako `(a == b) < c`. Łańcuchowe porównania są parsowane, a następnie
odrzucane przez analizator typów (porównanie wartości `Bool` z liczbą); zamiast
tego należy zapisać `a < b && b < c`. Na tym samym poziomie znajdują się również
`is` oraz `in`.

**Przypisanie obejmuje całą prawą stronę**: `x = a ?? b` to `x = (a ?? b)`.
Luźniejszy jest wyłącznie operator potoku `|>` (poziom 17), więc `x = a |> f`
grupuje się jako `(x = a) |> f` — użyj nawiasów, jeśli chcesz przekazać wartość
przez potok: `x = (a |> f)`.

**Operator prefiksowy wiąże ściślej niż `as`**: `-a as Int` to `(-a) as Int`,
a `-2 ** 2` to `(-2) ** 2`.

## Operatory przeciążalne {#overloadable-operators}

Zaimplementuj wymieniony protokół, aby operator działał na Twoim typie.

| Operator       | Protokół                 | Sygnatura metody                                      |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (analogicznie dla `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Dla `T: Neg<Output = Int>` wyrażenie `-value` zwraca `Int`, nawet gdy `value`
jest rekordem typu `T`. Odziedziczone ograniczenie `Neg` dostarcza ten sam typ
wynikowy. Osobny protokół na `T` może deklarować własne `Output`.

Importowane nominalne operatory binarne (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-`
oraz `Ord.cmp` — w tym konstruktory sumaryczne bez argumentów i zaaplikowane,
takie jak `Device.CPU == Device.CPU`, `GPUBackend.Metal` oraz generyczne
opakowania wariantów) są rozwiązywane poprzez kanonicznego właściciela
nominalnego deklarującego operand zarówno w Poziomie 0, jak i w Poziomie 1 AOT.
Typ o identycznej nazwie w innym module nie może przejąć implementacji
operatora z sąsiedniego modułu.

## Ograniczenia dla obiektów wywoływalnych {#closure-protocols}

Verum **nie** definiuje protokołów `Fn` / `FnMut` / `FnOnce` w stylu Rusta.
Zamiast tego funkcje wyższego rzędu ograniczają obiekty wywoływalne
bezpośrednio za pomocą składni typów funkcyjnych:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Typy funkcyjne łączą się również z `async fn(...) -> ...`, klauzulami
kontekstów `using [...]` oraz wiązaniami polimorficznymi rzędu 2 (`fn<R>(...) -> ...`).

## Operatory nieprzeciążalne {#non-overloadable-operators}

Te operatory mają stałą semantykę:

| Operator  | Znaczenie                                                               |
|-----------|-------------------------------------------------------------------------|
| `&&`      | Logiczne AND, leniwe (prawa strona pomijana, jeśli lewa to false).      |
| `\|\|`    | Logiczne OR, leniwe.                                                    |
| `**`      | Potęgowanie (wbudowana operacja numeryczna; łączna prawostronnie).      |
| `=`       | Przypisanie.                                                            |
| `..`      | Zakres otwarty z prawej (exclusive).                                    |
| `..=`     | Zakres domknięty (inclusive).                                           |
| `?`       | Propagacja `Result.Err` / `Maybe.None`.                                 |
| `.await`  | Zawieszenie obliczenia asynchronicznego (future).                       |
| `is`      | Test wzorca (`value is Pattern`, `x is Type`).                          |
| `as`      | Konwersja typu (`x as Int`, `&x as *mut T`).                            |
| `\|>`     | Potok — `a \|> f(args)` rozwija się do `f(a, args)`.                    |
| `??`      | Koalescencja wartości pustych — `a ?? b` = `a.unwrap_or(b)`.             |
| `.`       | Dostęp do pola / metody.                                                |
| `?.`      | Łańcuchowanie opcjonalne — `a?.b` = `a.and_then(\|x\| x.b)`.            |
| `..`      | Reszta / aktualizacja rekordu (we wzorcach i wyrażeniach rekordowych).  |
| `@`       | Wiązanie aliasu wzorca; `x @ Pattern` wiąże `x` *oraz* sprawdza wzorzec.|
| `->`      | Strzałka typu funkcji / typu zwracanego.                                |
| `=>`      | Strzałka gałęzi `match` / domknięcia / lambdy.                          |

## Operatory zakresów {#range-operators}

Oba operatory ograniczone konstruują wartość `core.base.iterator.Range<T>`.
Wartość ta zapisuje, czy iteracja obejmuje górną granicę. Funkcja przyjmująca
`Range<Int>` może otrzymać dowolną z obu form zapisu.

| Wyrażenie | Zwracane wartości |
|-----------|-------------------|
| `1..4`    | 1, 2, 3           |
| `1..=4`   | 1, 2, 3, 4        |
| `2..2`    | Puste             |

W indeksie wycinka można pominąć dowolną z granic. Na przykład `&bytes[1..]`
pożycza sufiks zaczynający się od przesunięcia 1, a `&bytes[0..=1]` pożycza
dwa pierwsze bajty. Iterowanie po zakresie wymaga implementacji iteratora dla
typu jego elementów.

## Jednoargumentowe operatory referencyjne {#unary-reference-operators}

```verum
&x              // Poziom 0 zarządzana (cel CBGR < 15 ns)
&checked x      // Poziom 1 udowodniona przez kompilator (0 ns)
&unsafe x       // Poziom 2 udowodniona przez programistę (0 ns), wymaga bloku `unsafe`
&mut x          // referencja mutowalna
&checked mut x
&unsafe mut x
*x              // dereferencja — bezpieczna dla &T/&checked T; niebezpieczna dla &unsafe T i surowych wskaźników
```

Zobacz [language/references](/pl/docs/language/references).

## Przypisanie złożone {#compound-assignment}

`a += b` jest cukrem składniowym dla `a = a + b`, jednak kompilator wywołuje
protokół `AddAssign`, gdy jest zaimplementowany, unikając kopii tymczasowej:

```verum
let mut total = 10;
total += 4;                     // rozwija się do total.add_assign(4)

let mut label = "hello";
label += " world";              // Text implementuje AddAssign<Text>
```

Każdy binarny operator arytmetyczny/bitowy ma swój odpowiednik `*Assign`.

## Operator `is` {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // test wzorca, wiąże x
while result is Pending()    { poll(); }             // warunek pętli
if x is not None             { use(x); }             // negacja
```

`is` ma takie samo pierwszeństwo jak `==`/`<`/`>` (poziom 11). Jest to
**test** wzorca; wiązania wprowadzone przez wzorzec mają zasięg na zewnątrz
wyrażenia testującego tam, gdzie są dostępne.

:::note{title="is nie przyjmuje strażnika, a test typu jest wzorcem"}

**Strażnik po wzorcu powoduje błąd parsowania.** Nie ma `is P if cond`;
test wzorca ze strażnikiem należy zapisać jako `match` z gałęzią ze strażnikiem.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**Test typu jest WZORCEM, nie wyrażeniem.** `let flag = value is Int;`
zostaje odrzucone — „Pattern 'Int' is not a defined constant” — ponieważ
gramatyka umieszcza `x is Type` wśród wzorców. W pozycji wzorca działa:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

Test typu porównuje typ czasu wykonania wartości z zadeklarowanym typem.
Nie porównuje indeksu napisu nazwy typu ze znacznikiem wariantu.

Zobacz [language/patterns](/pl/docs/language/patterns) oraz
[language/active-patterns](/pl/docs/language/active-patterns).

:::

## Operator `as` {#the-as-operator}

`as` wykonuje **konwersję sprawdzaną przez kompilator** między zgodnymi typami
prymitywnymi, numerycznymi, znakowymi, logicznymi, wskaźnikowymi, referencyjnymi
oraz obiektami protokołów:

```verum
let n: Int = 3.7 as Int;        // obcina w kierunku zera do 3 (z ostrzeżeniem o obcięciu)
let code: Int = 'A' as Int;     // wartość skalarna Unicode (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **nie** wywołuje protokołów `From` / `Into` i nie potrafi parsować `Text`
(zapis `"42" as Int` jest błędem typu). Aby parsować tekst, użyj
`Text.parse_int()` lub `FromStr.from_str` (na przykład `"42".parse_int()` lub
`Int.from_str(&"42")`). Dla konwersji typów definiowanych przez użytkownika
wywołaj `From.from(...)`, `.into()`, `TryFrom.try_from(...)` lub `.try_into()`.

## Potok `|>` i potok metod `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// równoważne:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Dla zwykłych funkcji:

```verum
value |> transform(extra_arg)
// rozwija się do:
transform(value, extra_arg)
```

Forma potoku metod (`|> .method(args)`) to cukier na poziomie gramatyki
ułatwiający łączenie łańcuchów; zobacz [language/syntax](/pl/docs/language/syntax).

## Łańcuchowanie opcjonalne `?.` {#optional-chaining}

*Równoważne:*

| | |
|---|---|
| `user?.address?.city?.name` | zwraca `Maybe.None`, jeśli dowolny krok daje None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Każde `?.method()` przerywa wykonanie na `Maybe.None`; typem wynikowym jest
`Maybe<Final>`.

## Operator koalescencji wartości pustych `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred i default mają typ Maybe<Text>; "anonymous" jest ostatecznym zamiennikiem
```

`a ?? b` zwraca `a.unwrap()`, jeśli `a.is_some()`, w przeciwnym razie `b`.
Łączy prawostronnie (`a ?? b ?? c` grupuje się jako `a ?? (b ?? c)`).

## Propagacja błędów `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propagacja IoError → Error
    let cfg  = parse(&text)?;                        // propagacja ParseError → Error
    Result.Ok(cfg)
}
```

`?` jest operatorem przyrostkowym. Dla `Result.Ok(v)` oblicza się do `v`; dla
`Result.Err(e)` wykonuje wczesny powrót z `Result.Err(From.from(e))`, co
konwertuje wewnętrzny typ błędu przez `From`.

Działa również dla `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None propaguje się dalej
    Maybe.Some(*head * 2)
}
```

## Przykłady pierwszeństwa {#precedence-examples}

```verum
a + b * c == b * c + a          // parsuje się jako: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // parsuje się jako: let v = (x ?? y) |> .foo();
a && b || c                     // parsuje się jako: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // parsuje się jako: match (x is Some(v) && v > 0)
-x.y                             // parsuje się jako: -(x.y)
```

W kodzie wyglądającym niejednoznacznie stosuj nawiasy.

## Zobacz także {#see-also}

- **[Składnia](/pl/docs/language/syntax)** — jak operatory wpisują się w
  gramatykę.
- **[Protokoły](/pl/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Wzorce](/pl/docs/language/patterns)** — test wzorca `is`.
- **[Obsługa błędów](/pl/docs/language/error-handling)** — `?` w kontekście.
- **[Referencje](/pl/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
