---
sidebar_position: 17
title: "core.text.numeric.decimal — arytmetyka dziesiętna o stałej precyzji"
description: "Podstawowy typ Decimal o stałej precyzji dla zastosowań monetarnych, finansowych i bezstratnych obliczeń liczbowych. Parsowanie / formatowanie / dodawanie / odejmowanie / mnożenie / dzielenie / porównywanie z semantyką zaokrąglania bankierskiego."
status: partial
slug: "/pl/docs/stdlib/decimal"
locale: "pl"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` jest podstawowym typem biblioteki standardowej dla przypadków użycia,
w których binarna liczba zmiennoprzecinkowa (`Float = f64`) jest nieodpowiednia:
kwoty pieniężne, obliczenia finansowe, odczyty z przyrządów naukowych oraz
wiązanie parametrów `NUMERIC` w PostgreSQL. Wartości są reprezentowane
dokładnie jako

```text
value = coefficient × 10^(-scale)
```

Implementacja należy w **czystej postaci do biblioteki standardowej** — bez nowych
węzłów AST i bez nowych operacji wewnętrznych kompilatora. Każda operacja jest
sprawdzana pod kątem przepełnienia i zwraca precyzyjny wariant `DecimalError`,
gdy reprezentacja nie może pomieścić wyniku.

## Kiedy używać typu Decimal {#when-to-use-decimal}

| Zastosowanie                          | Użyj           | Powód |
|---------------------------------------|----------------|--------|
| Pieniądze (USD, EUR, JPY, …)          | `Decimal`      | Zaokrąglanie zmiennoprzecinkowe powoduje rzeczywiste straty finansowe w dużej skali. |
| Wiązanie parametrów PG `NUMERIC`      | `Decimal`      | Kodowanie binarne łączy się teraz przez `encode_numeric_from_decimal`. |
| Odczyty naukowe o znanej skali        | `Decimal`      | Dokładne zachowanie rozdzielczości przyrządu. |
| Statystyka, szybkie pętle, ML         | `Float`        | `Decimal` jest wolniejszy na pojedynczej operacji; sięgaj po niego tylko wtedy, gdy wymaga tego poprawność. |
| Znaczniki czasu subnanosekundowe      | `Int` ns       | Czas nie powinien podlegać zaokrąglaniu. |

## Powierzchnia typu {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // i64 ze znakiem; znak wartości odpowiada znakowi współczynnika
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // zaokrąglanie bankierskie (domyślne w IEEE 754; eliminuje obciążenie +0.5)
    | HalfUp      // połówki z dala od zera
    | HalfDown    // połówki w kierunku zera
    | Truncate;   // bezwarunkowe obcięcie w kierunku zera
```

`MAX_SCALE = 18` — największa skala, która mieści się we współczynniku `i64`
z co najmniej jedną cyfrą znaczącą. Konstrukcja poza tym zakresem zgłasza
`ScaleOutOfRange { scale }`.

## Konstruktory {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` oraz `one` są kanoniczne: `(coefficient: 0, scale: 0)` oraz
`(coefficient: 1, scale: 0)`. `from_int` nie może zawieść.
`from_parts` odrzuca `scale ∉ [0, 18]`.

## Dokładne składowe i konwersje {#exact-components-and-conversions}

`coefficient()` zwraca liczbę całkowitą ze znakiem, a `scale()` zwraca liczbę miejsc dziesiętnych, włącznie z zerami końcowymi. Na przykład składowe liczby `-12.340` to `-12340` i `3`. Obie metody pożyczają liczbę dziesiętną. Stały `Decimal` zwraca współczynnik typu `Int`, a `BigDecimal` zwraca współdzieloną referencję `&BigInt`.

`BigDecimal.from_decimal(&value)` zachowuje obie składowe. W drugą stronę `try_to_decimal()` zwraca `Maybe.Some`, gdy współczynnik mieści się w `Int`, a skala należy do `0..=18`. Zwraca `Maybe.None` dla większego współczynnika lub skali, w tym zera o skali 19. `Rational.from_decimal` i `Rational.from_bigdecimal` konstruują dokładnie skrócony ułamek zwykły. Na przykład `-12.340` daje `-617/50`.

## Predykaty {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Arytmetyka {#arithmetic}

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add` / `sub` wyrównują skale za pomocą 19-elementowej tablicy `POW10`,
a następnie dodają lub odejmują współczynniki przy użyciu `checked_add` /
`checked_sub`. `mul` wykorzystuje pośrednie `i128` dla iloczynu
współczynników przed ponownym zawężeniem.

`div` wykonuje klasyczne dzielenie pisemne na współczynnikach i64,
iterując `precision + 1` kroków dzielenia pisemnego (+1 to cyfra
zaokrąglenia), śledzi bit lepki (sticky bit) przez resztę po pętli
i stosuje politykę zaokrąglania dla krotki `(round_digit, sticky)`.
Dzielenie **uwzględnia znak**: `(-7) / 2` w trybie HalfEven daje `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Semantyka trybów zaokrąglania {#rounding-mode-semantics}

Dla kanonicznego remisu połówkowego `5/2 = 2.5`:

| Tryb        | Wynik  | Uwagi |
|-------------|--------|-------|
| `HalfEven`  | `2`    | ostatnia reprezentowalna cyfra parzysta (2 parzyste, 3 nieparzyste → 2) |
| `HalfUp`    | `3`    | zaokrągla połówki z dala od zera |
| `HalfDown`  | `2`    | zaokrągla połówki w kierunku zera |
| `Truncate`  | `2`    | odrzuca cyfrę zaokrąglenia |

`HalfEven` jest wartością domyślną dla `div_round`, ponieważ eliminuje
systematyczne obciążenie +0.5, które zwykłe `HalfUp` wprowadza przy
wielokrotnych operacjach.

## Porównywanie {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` ma szybką ścieżkę znaku: różne znaki rozstrzygają porządek
bez dotykania współczynników. Wartości o tym samym znaku wyrównują skale
i porównują współczynniki bezpośrednio. W zdegenerowanym przypadku, gdy
samo wyrównanie skal spowodowałoby przepełnienie, `compare` przechodzi
do porównania wyrenderowanego tekstu — wolniejszego, ale zawsze poprawnego.

## Parsowanie i formatowanie {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` akceptuje kanoniczną gramatykę dziesiętną:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Notacja naukowa nie jest obecnie akceptowana przez `parse_decimal`.
Zera końcowe w części ułamkowej są **zachowywane**:
`parse_decimal("1.50")` tworzy `(coefficient: 150, scale: 2)`, a
`to_text` emituje `"1.50"`.

`to_text` jest dokładne co do bajtu względem kanonicznego formatu tekstowego.
Własność odwracalności (round-trip):
`parse_decimal(d.to_text()) = Ok(d)` dla każdego poprawnie zbudowanego
`Decimal d`.

## Integracja z typem PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

Koder sieciowy PG w `core.db.postgres.codec` udostępnia dwa kodery,
z których oba łączą się przez `Decimal`:

```verum
// Szybka ścieżka dla liczb całkowitych (bez alokacji Decimal).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Koder oparty na Decimal (wartości niecałkowite).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Wygodne opakowanie: Text → Decimal → kodowanie.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Każde wiązanie parametru `NUMERIC` korzysta ze ścieżki binarnej w protokole
sieciowym z pełną wiernością po stronie PostgreSQL.

## Obecne ograniczenia {#v0-boundaries-and-v1-follow-ups}

| Powierzchnia | Obecne zachowanie | Uwagi |
|---|---|---|
| Precyzja współczynnika | `Int` (i64, ~18 cyfr znaczących) | Współczynniki `BigInt` o dowolnej precyzji nie są zaimplementowane |
| Zakres skali | `[0, 18]` | Ograniczony zakresem 64-bitowego współczynnika |
| Parsowanie notacji naukowej | Nieobsługiwane | Użyj postaci dziesiętnej (np. `"1500"` zamiast `"1.5e3"`) |
| Pierwiastek kwadratowy, funkcje transcendentne | Nieobsługiwane | Wymaga reprezentacji pośredniej o rozszerzonej precyzji |
| Dzielenie | Obsługiwane (domyślnie `RoundingMode.HalfEven`) | Jawne tryby zaokrąglania przez `div_rounded` |
| Zaokrąglanie bankierskie | Obsługiwane (`RoundingMode.HalfEven`) | Domyślny tryb rozstrzygania remisów |

## Testowanie {#testing}

Wyczerpujący zestaw testów funkcjonalnych znajduje się w
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Sprawdza on:

- Każdy konstruktor + każdą ścieżkę błędu.
- Wyrównywanie skal w add / sub / mul + wykrywanie przepełnienia.
- Wszystkie cztery tryby zaokrąglania na kanonicznym remisie `5/2`.
- Propagację znaku, w tym nasycenie `i64::MIN`.
- Wierność parsowania / formatowania w obie strony, w tym zachowanie zer końcowych.

## Odsyłacze {#cross-references}

- [Koder sieciowy PostgreSQL](./database-postgres.md) — główny
  odbiorca w V1.
- [`stdlib/text`](./text.md) — narzędzia do parsowania tekstu.
- [`stdlib/math`](./math.md) — odpowiedniki zmiennoprzecinkowe.
