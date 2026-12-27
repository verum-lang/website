---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational i Modular"
description: "Dokładna arytmetyka liczbowa w bibliotece standardowej: typ Decimal o stałej precyzji, typy dowolnej precyzji BigInt i BigDecimal, kanoniczne ułamki Rational oraz prymitywy modularnej teorii liczb."
status: partial
status_detail: "Testy zgodności w interpreterze obejmują wszystkie pięć podmodułów: bigint, rational i modular są stabilne; decimal i bigdecimal są częściowe (z pokryciem regresyjnym w interpreterze i natywnym dla bigdecimal)."
locale: "pl"
canonicalId: "stdlib/decimal"
canonicalSha256: "ac2e541ca9136215"
slug: "/pl/docs/stdlib/decimal"
---

# `core.text.numeric` — dokładna arytmetyka liczbowa {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` to dokładna rodzina liczbowa Pierścienia 2 (`data` w `core/rings.toml`)
w języku Verum przeznaczona do obciążeń, w których binarne liczby
zmiennoprzecinkowe IEEE 754 (`Float`) wprowadzają błędy reprezentacji.
Wszystkie pięć podmodułów jest zaimplementowanych w czystym Verum bez funkcji
wbudowanych kompilatora ani rozszerzeń AST, a ich główne elementy są
reeksportowane z `core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — dziesiętny typ o stałej
  precyzji z 64-bitowym współczynnikiem ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), bez alokacji na stercie.
- **`BigInt`** (`core.text.numeric.bigint`) — liczba całkowita ze znakiem o
  dowolnej precyzji zapisana w formacie little-endian o podstawie $10^9$ z
  dzieleniem według algorytmu D Knutha oraz serializacją do bajtów bez znaku.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — liczba dziesiętna o
  dowolnej precyzji oparta na współczynniku `BigInt` ($0 \le \text{scale} \le 1024$),
  używana przez `NUMERIC` w PostgreSQL, `DECIMAL` w MySQL oraz `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — dokładne ułamki nieskracalne
  `numerator / denominator` nad `BigInt`, w których dzielenie nigdy nie traci
  precyzji ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — prymitywy teorii liczb nad
  `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (Tonellego-Shanksa), test pierwszości Millera-Rabina `is_probable_prime` oraz
  chińskie twierdzenie o resztach (`crt`, `crt2`).

## Wybór właściwego typu liczbowego {#choosing-the-right-numeric-type}

| Zastosowanie | Zalecany typ | Dlaczego |
|---|---|---|
| Szybkie dokładne liczby dziesiętne do ~18 cyfr znaczących | `core.text.numeric.Decimal` | Bez-alokacyjny 64-bitowy współczynnik `Int` ze sprawdzaniem przepełnienia i jawnym `RoundingMode` |
| Liczby całkowite o dowolnej precyzji, wielkie liczniki, teoria liczb | `core.text.numeric.BigInt` | Nieograniczona liczba całkowita ze znakiem w porcjach o podstawie $10^9$ z `div_rem` i konwersją bajtową |
| Wysokoprecyzyjne liczby dziesiętne, łańcuchowe mnożniki finansowe, `NUMERIC` w PostgreSQL | `core.text.numeric.BigDecimal` | Nieograniczony współczynnik `BigInt` ze skalą do `1024`; brak przepełnienia pośredniego współczynnika |
| Bezstratne dzielenie, dokładne proporcje uzgodnień | `core.text.numeric.Rational` | Kanoniczny skrócony ułamek `BigInt`; odroczenie zaokrąglenia do momentu wyświetlenia przez `to_bigdecimal` |
| Kwoty pieniężne świadome waluty | [`core.money.Money`](/pl/docs/stdlib/money) | Łączy `BigDecimal` z `Currency` ISO 4217, wymuszając skalę najmniejszej jednostki i odrzucając niezgodności walut |
| Arytmetyka modularna, pierwszość, CRT, modularne pierwiastki kwadratowe | `core.text.numeric.modular` | Implementacje `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Millera-Rabina w czystym `BigInt` |
| Wieloprecyzyjne człony bajtowe RSA / klucza publicznego bez znaku | `core.math.big_uint.BigUint` | Człony bez znaku o podstawie $2^{32}$ zoptymalizowane pod układy bajtowe RFC 8017 i potęgowanie modularne |
| Pętle naukowe, tensory ML, statystyka | `Float` | Sprzętowa przepustowość IEEE 754 `f64`, gdy binarne zaokrąglenie jest akceptowalne |
| Znaczniki czasu, przesunięcia bajtowe, dokładne liczniki | `Int` | Dokładna 64-bitowa liczba całkowita bez zaokrąglania i alokacji na stercie |

## Szybki start {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal o stałej precyzji z zaokrąglaniem bankierskim
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Bezstratna arytmetyka Rational
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal o dowolnej precyzji -> dokładny Rational -> zaokrąglony BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Arytmetyka modularna nad BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Liczby dziesiętne o stałej precyzji (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` przechowuje dokładną wartość o podstawie 10 $\text{coefficient} \times 10^{-\text{scale}}$
w dwóch 64-bitowych liczbach całkowitych. Każda operacja sprawdza przepełnienie
oraz granice skali i zwraca `Result<Decimal, DecimalError>`.

### Typy i stałe {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // 64-bitowa liczba całkowita ze znakiem; przenosi znak
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // zaokrąglanie bankierskie (domyślne w IEEE 754; eliminuje odchylenie +0.5)
    | HalfUp      // połówki od zera
    | HalfDown    // połówki w stronę zera
    | Truncate;   // bezwarunkowe obcięcie w stronę zera
```

- `Decimal` implementuje `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` oraz `Ord` (`Display` wypisuje `to_text()`, `Debug` wypisuje `Decimal(<value>)`, a równość i porządek porównują wartości liczbowo przez `compare`).
- `RoundingMode` implementuje `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` oraz `Eq`.
- `DecimalError` implementuje `Clone`, `Display`, `Debug`, `PartialEq` oraz `Eq`.

### Konstruktory, składowe i predykaty {#constructors-components-and-predicates}

| Metoda | Sygnatura | Uwagi |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Kanoniczne `(0, 0)` i `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Niezawodne `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Odrzuca `scale < 0` lub `scale > 18` z `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Dokładny współczynnik ze znakiem i liczba cyfr ułamkowych (włącznie z zachowanymi zerami końcowymi, np. `-12.340` → `-12340` i `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Klasyfikacja znaku |
| `abs` / `neg` | `fn(&self) -> Decimal` | Wartość bezwzględna i zmiana znaku (z zachowaniem skali) |

### Arytmetyka i zaokrąglanie {#arithmetic-and-rounding}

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
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` i `sub` wyrównują operand o mniejszej skali przez 19-elementową tablicę
  przeglądową $10^k$ i wykonują sprawdzaną arytmetykę 64-bitową, zwracając
  `DecimalError.Overflow`, jeśli wyrównanie lub dodawanie przekracza 64-bitowy
  zakres ze znakiem.
- `mul` sumuje skale (odrzucając `scale > 18` błędem `ScaleOutOfRange`) i
  sprawdza przepełnienie mnożenia 64-bitowego ze znakiem (odrzucając
  `Int64.MIN * k` dla `k` spoza `{0, 1}`).
- `div` wyrównuje skale operandów, wyznacza `precision + 1` cyfr dzielenia
  pisemnego wraz z lepkim bitem (sticky bit) dla pozostałej reszty i zaokrągla
  zgodnie z `mode`. Dzielenie uwzględnia znak (`(-7) / 2` przy `precision = 1`
  daje `-3.5`).
- `div_round` używa domyślnie `RoundingMode.HalfEven`; `div_trunc` oblicza
  iloraz całkowity przy `scale = 0` z użyciem `RoundingMode.Truncate`.

Dla kanonicznego remisu połówkowego `5 / 2 = 2.5` przy `precision = 0`:

| Tryb | Wynik | Reguła rozstrzygania remisu |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Zaokrągla dokładne połówki w stronę parzystej cyfry końcowej (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Zaokrągla połówki od zera |
| `RoundingMode.HalfDown` | `2` | Zaokrągla połówki w stronę zera (zaokrągla w górę tylko przy ustawionym bicie lepkim) |
| `RoundingMode.Truncate` | `2` | Bezwarunkowo odrzuca cyfrę zaokrąglaną |

### Porównywanie, parsowanie i renderowanie {#comparison-parsing-and-rendering}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare` stosuje szybką ścieżkę dla różnych znaków oraz wyrównuje skale dla
  zgodnych znaków, przechodząc awaryjnie do porównania tekstowego, jeśli samo
  wyrównanie skali spowodowałoby przepełnienie.
- `parse_decimal` akceptuje opcjonalne wiodące/końcowe białe znaki ASCII
  (`' '`, `'\t'`, `'\n'`, `'\r'`), opcjonalny znak `+` lub `-`, cyfry części
  całkowitej oraz opcjonalną kropkę `.` z cyframi ułamkowymi. Dopuszcza
  `Int64.MIN`, akumulując w kierunku granicy ujemnej, zachowuje końcowe zera
  ułamkowe (`"1.50"` → `coefficient: 150, scale: 2`) oraz odrzuca notację
  naukową (`e`/`E`) błędem `ParseInvalidShape`.
- `to_text` odtwarza w obie strony każdą poprawną wartość `Decimal`:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Liczby całkowite o dowolnej precyzji (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` reprezentuje dowolnie wielkie liczby całkowite ze znakiem jako flagę
znaku oraz listę little-endian `List<Int>` porcji o podstawie $10^9$
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Niezmienniki
kanoniczne obowiązują w każdym publicznym punkcie wejścia: brak wiodących
zerowych porcji, każda porcja w przedziale `[0, 999_999_999]`, a zero jest
reprezentowane jako `sign = false`, `digits = []`.

### Typy i powierzchnia błędów {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true iff ujemna; zero zawsze ma sign = false
    public digits: List<Int>,  // porcje little-endian o podstawie 10^9
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` implementuje `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` oraz `Ord` (`Display` wypisuje `to_text()`, `Debug` wypisuje `BigInt(<value>)`, a równość i porządek delegują do `compare`).
- `BigIntError` implementuje `Clone`, `Display`, `Debug`, `PartialEq` oraz `Eq`.

### Podsumowanie API {#api-summary}

| Kategoria | Sygnatury | Uwagi |
|---|---|---|
| Konstruktory | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` dopuszcza wiodące/końcowe białe znaki ASCII i opcjonalne `+`/`-`; odrzuca kropki dziesiętne i wykładniki |
| Predykaty i jednoargumentowe | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` sprawdza wyłącznie najmniej znaczącą porcję ($10^9$ jest parzyste) |
| Arytmetyka | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Szkolne mnożenie `O(N·M)`; szybka ścieżka jednoporcjowa lub algorytm D Knutha dla dzielenia wieloporcjowego. `div_rem` stosuje konwencję znaku z obcięciem w stronę zera (`rem` przyjmuje znak `self`) |
| Porównania | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Szybka ścieżka znaku, następnie porównanie liczby porcji i wartości bezwzględnej |
| Konwersja skalarna i tekstowa | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` zwraca `Maybe.Some(n)` wtedy i tylko wtedy, gdy wartość mieści się w 64-bitowym `Int` ze znakiem (w tym `Int64.MIN`) |
| Interoperacyjność z bajtami bez znaku | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Operuje na module (znak pomijany); `0` koduje się jako pusta lista; kodery z dopełnieniem zwracają pustą listę, gdy `byte_length() > length` |

### Przykład {#example}

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## Liczby dziesiętne o dowolnej precyzji (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` łączy współczynnik `BigInt` ze skalą całkowitą do `MAX_SCALE_BIG = 1024`.
Dzieli dokładną semantykę oraz `RoundingMode` z typem `Decimal` bez 64-bitowego
limitu współczynnika, eliminując przepełnienia pośrednich współczynników w
łańcuchowych obliczeniach finansowych lub bazodanowych.

### Typy i stałe {#types-and-constants-1}

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

Zauważ, że `BigDecimalError` nie posiada wariantu `Overflow`, ponieważ
współczynnik `BigInt` jest nieograniczony; `mul` i `div` zwracają wyłącznie
`ScaleOutOfRange`, gdy wynikowa skala przekroczy `MAX_SCALE_BIG`.

- `BigDecimal` implementuje `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` oraz `Ord` (`Display` wypisuje `to_text()`, `Debug` wypisuje `BigDecimal(<value>)`, a równość i porządek porównują wartości liczbowo w różnych skalach przez `compare`).
- `BigDecimalError` implementuje `Clone`, `Display`, `Debug`, `PartialEq` oraz `Eq`.

### Podsumowanie API {#api-summary-1}

| Kategoria | Sygnatury | Uwagi |
|---|---|---|
| Konstruktory | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` bezstratnie zachowuje zarówno współczynnik, jak i skalę |
| Składowe i predykaty | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Pożycza dokładny współczynnik `&BigInt` bez zawężania |
| Arytmetyka | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Wszystkie zwracają `Result<BigDecimal, BigDecimalError>`; `div` obsługuje znak dokładnego ilorazu nawet wtedy, gdy zachowane cyfry są zerami |
| Porównania i konwersja | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` zwraca `Maybe.Some` wtedy i tylko wtedy, gdy `coefficient` mieści się w `Int`, a `scale` należy do `0..=18` (zwraca `Maybe.None` dla zera w skali `19`) |

---

## Dokładne liczby wymierne (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` reprezentuje dokładne liczby wymierne jako kanoniczne ułamki
nieskracalne `numerator / denominator` nad `BigInt`:

- `denominator > 0` zawsze (znak spoczywa w `numerator`).
- `gcd(|numerator|, denominator) == 1` po każdej operacji.
- Zero ma kanoniczną postać `0 / 1`.

### Typy i powierzchnia błędów {#types-and-error-surface-1}

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational` implementuje `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` oraz `Ord` (`Display` wypisuje `to_text()`, `Debug` wypisuje `Rational(<value>)`, a równość i porządek delegują do `compare`).
- `RationalError` implementuje `Clone`, `Display`, `Debug`, `PartialEq` oraz `Eq`.

### Podsumowanie API {#api-summary-2}

| Kategoria | Sygnatury | Uwagi |
|---|---|---|
| Konstruktory | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` akceptuje postać ułamkową (`"3/4"`, `"-22/7"`), całkowitą (`"-7"`) lub dziesiętną (`"-12.340"` → `-617/50`); odrzuca `"x/0"` błędem `DenominatorIsZero` |
| Predykaty i jednoargumentowe | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` zgłasza `DenominatorIsZero` dla `0` |
| Dokładna arytmetyka | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Wszystkie cztery operacje są dokładne i automatycznie skracane przez algorytm Euklidesa GCD |
| Porównania, renderowanie i zaokrąglanie | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` renderuje `"num"`, gdy `denominator == 1`, w przeciwnym razie `"num/den"`; `to_bigdecimal` ustala skończoną skalę na granicy |

### Dokładne konwersje między typami {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` zachowuje dokładnie
  współczynnik i skalę.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` kończy się powodzeniem wtedy i
  tylko wtedy, gdy współczynnik mieści się w `Int`, a skala należy do `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` i
  `Rational.from_bigdecimal(&bd)` konstruują dokładnie ułamek nieskracalny
  (na przykład `-12.340` staje się `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` zaokrągla
  dokładny ułamek do żądanej skali dziesiętnej.

---

## Arytmetyka modularna i teoria liczb (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` dostarcza algorytmy teorii liczb nad `BigInt` z
użyciem matematycznej redukcji euklidesowej do przedziału `[0, m)` (reszty
nieujemne).

### Taksonomia błędów {#error-taxonomy}

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError` implementuje `Clone`, `Display`, `Debug`, `PartialEq` oraz `Eq`.

### Funkcje {#functions}

| Funkcja | Sygnatura | Semantyka i warunki błędów |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Nieujemny największy wspólny dzielnik Euklidesa; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Nieujemna najmniejsza wspólna wielokrotność `\|a * b\| / gcd(a, b)`; zwraca `0`, jeśli którykolwiek operand wynosi `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Iteracyjny rozszerzony algorytm Euklidesa zwracający `(g, s, t)` takie, że `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Szybkie potęgowanie $base^{exp} \bmod m$; `m == 1` daje `0`, `exp == 0` daje `1` (dla `m > 1`); odrzuca `m == 0` (`ZeroModulus`) i `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Unikalne $x \in [0, m)$ spełniające $a \cdot x \equiv 1 \pmod m$ przez `ext_gcd`; odrzuca `m == 0` (`ZeroModulus`) lub $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Modularny pierwiastek kwadratowy Tonellego-Shanksa ($x^2 \equiv a \pmod p$ dla nieparzystej liczby pierwszej `p`), ze wzorem jawnym na szybkiej ścieżce dla $p \equiv 3 \pmod 4$. Odrzuca $p < 3$ lub parzyste `p` (`NotPrime`) oraz nieresztę kwadratową przez kryterium Eulera (`NotQuadraticResidue`). Wywołujący musi zapewnić pierwszość `p` |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Deterministyczny test pierwszości Millera-Rabina nad podanymi przez wywołującego świadkami (świadkowie spoza `[2, n - 2]` są pomijani). Użycie `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` jest deterministyczne dla $n < 3\,317\,044\,064\,679\,887\,385\,961\,981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Konstruktywne chińskie twierdzenie o resztach zwracające unikalne $x \in [0, \prod m_i)$; odrzuca niezgodność długości (`LengthMismatch`), puste listy (`EmptyInput`), zerowy moduł (`ZeroModulus`) lub niewzględnie pierwsze moduły (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Wygodna nakładka dwumodułowa nad `crt` |

### Przykład: CRT, Tonelli-Shanks i Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Rozszerzona tożsamość Euklidesa: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Chińskie twierdzenie o resztach: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Modularny pierwiastek kwadratowy: r^2 ≡ 10 (mod 13) => r = 6 lub 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Deterministyczny test Millera-Rabina
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Standardowe implementacje protokołów {#standard-protocol-implementations}

Każdy typ wartości liczbowej oraz każdy typ błędu w `core.text.numeric` implementuje standardowe protokoły formatowania, klonowania i równości (z `Ord` dla wszystkich uporządkowanych wartości liczbowych oraz `Copy` dla typów alokowanych na stosie):

| Typ | Implementowane protokoły | Uwagi |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` porównują liczbowo w różnych skalach przez `compare`; `Display` wypisuje `to_text()`, `Debug` wypisuje `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` i `Debug` wypisują nazwę wariantu (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Oparty na `List<Int>` na stercie (nie `Copy`); `Display` wypisuje `to_text()`, `Debug` wypisuje `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Oparty na `BigInt` (nie `Copy`); `PartialEq`/`Eq`/`Ord` porównują liczbowo w różnych skalach przez `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Oparty na `BigInt` (nie `Copy`); `Display` wypisuje `to_text()`, `Debug` wypisuje `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Równość strukturalna dla wariantów i pól |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Równość strukturalna dla wariantów i pól |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Równość strukturalna dla wariantów i pól |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Równość strukturalna dla wariantów i pól |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Równość strukturalna dla wariantów i pól |

---

## Integracja z `NUMERIC` w PostgreSQL {#integration-with-postgresql-numeric}

Binarny kodek przewodowy PostgreSQL w `core.database.postgres.wire.codec` łączy
zarówno `Decimal`, jak i `BigDecimal` o dowolnej precyzji bezpośrednio z
formatem przewodowym PostgreSQL `NUMERIC` o podstawie 10000:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Bez-alokacyjna szybka ścieżka całkowitoliczbowa:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Koder Decimal o stałej precyzji (deleguje przez BigDecimal do wspólnego kodera o podstawie 10000):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Koder BigDecimal o dowolnej precyzji (pełny zakres PostgreSQL NUMERIC):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Wygodny koder tekstowy (parsuje przez parse_bigdecimal, znosząc limit 18 cyfr):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Binarny dekoder przewodowy do BigDecimal (odrzuca NaN i ±Infinity z PostgreSQL):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Bieżące granice {#v0-boundaries-and-v1-follow-ups}

| Powierzchnia | Bieżące zachowanie | Uwagi |
|---|---|---|
| Precyzja i skala `Decimal` | 64-bitowy współczynnik `Int` (~18 cyfr znaczących), skala `0..=18` | Użyj `BigDecimal`, gdy wartości przekraczają zakres 64-bitowy lub skalę `18` |
| Precyzja i skala `BigDecimal` | Nieograniczony współczynnik `BigInt`, skala `0..=1024` (`MAX_SCALE_BIG`) | Ogranicza skalę, aby zapobiec niekontrolowanemu wzrostowi pamięci w łańcuchach mnożeń |
| Mieszane operacje `Decimal` / `BigDecimal` | Wymagana jawna konwersja | Konwertuj przez `BigDecimal.from_decimal(&d)` lub `bd.try_to_decimal()` |
| Dzielenie i zaokrąglanie | Obsługiwane przez `div(&other, precision, mode)`, `div_round` (`HalfEven`) i `div_trunc` | Dostępne zarówno dla `Decimal`, jak i `BigDecimal`; `Rational.div` jest dokładne |
| Parsowanie notacji naukowej | Nieobsługiwane w `parse_decimal` / `parse_bigdecimal` | Podaj standardową postać dziesiętną (np. `"1500"` zamiast `"1.5e3"`) |
| Pierwiastek kwadratowy i funkcje przestępne | Nieobsługiwane na `Decimal` / `BigDecimal` | Modularny pierwiastek kwadratowy (`mod_sqrt`) jest obsługiwany na `BigInt` nad nieparzystymi liczbami pierwszymi |
| Mnożenie `BigInt` i operacje bajtowe | Mnożenie szkolne `O(N·M)`; konwersja `O(N^2)` między podstawą $10^9$ a podstawą 256 | Dla dużych kryptograficznych członów bez znaku o podstawie $2^{32}$ użyj `core.math.big_uint.BigUint` |
| `mod_sqrt` i `is_probable_prime` | `mod_sqrt` zakłada nieparzystą liczbę pierwszą `p` (ogranicza szukanie niereszt do `10_000` oraz iteracje pętli do `1_024`); `is_probable_prime` przyjmuje jawnych świadków | Zweryfikuj pierwszość `p` za pomocą `is_probable_prime`, jeśli nie jest z góry gwarantowana |

## Status zgodności {#conformance-status}

| Podmoduł | Status | Zestaw zgodności |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Zobacz także {#see-also}

- **[Biblioteka standardowa → money](/pl/docs/stdlib/money)** — typ `Money` świadomy waluty zbudowany na `BigDecimal`.
- **[Biblioteka standardowa → PostgreSQL](/pl/docs/stdlib/database-postgres)** — binarny kodek przewodowy `NUMERIC` używający `Decimal` i `BigDecimal`.
- **[Biblioteka standardowa → text](/pl/docs/stdlib/text)** — `Text`, formatowanie oraz narzędzia parsowania.
- **[Biblioteka standardowa → math](/pl/docs/stdlib/math)** — matematyka zmiennoprzecinkowa oraz `core.math.big_uint.BigUint`.
