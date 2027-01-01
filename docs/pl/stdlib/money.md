---
sidebar_position: 18
title: "Money — wartości pieniężne świadome waluty"
description: "Deskryptory walut ISO 4217 Currency oraz wartości Money oparte na BigDecimal z arytmetyką sprawdzającą walutę, jawnym zaokrąglaniem i podziałem zachowującym resztę."
status: partial
status_detail: "core-tests/money/currency i core-tests/money/money zapewniają pokrycie w interpreterze dla deskryptorów walut ISO 4217 Currency, typu ADT MoneyError oraz opartych na BigDecimal konstruktorów Money, arytmetyki sprawdzającej walutę, jawnego zaokrąglania, podziału zachowującego resztę, porównań i formatowania ISO; parytet natywnego AOT wymaga osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
slug: "/pl/docs/stdlib/money"
---

# `core.money` — wartości pieniężne świadome waluty {#core-money-currency-aware-monetary-values}

`core.money` dostarcza dokładną arytmetykę finansową oznaczoną walutą w
**Pierścieniu 5 (domain)**. Każda wartość `Money` łączy kwotę typu `BigDecimal`
o dowolnej precyzji z deskryptorem waluty ISO 4217 `Currency`, wymuszając,
aby skala dziesiętna zawsze równała się precyzji najmniejszej jednostki waluty
(na przykład `2` miejsca po przecinku dla `USD`, `0` dla `JPY` oraz `3` dla `BHD`).

Importuj typy oraz predefiniowane konstruktory walut bezpośrednio z korzenia
modułu (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) lub z
definiujących podmodułów `core.money.currency` i `core.money.money`.

## Wybór API pieniężnego lub liczbowego {#choosing-a-monetary-or-numeric-api}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Dokładne kwoty księgowe, ceny, faktury i salda z wymuszoną walutą i skalą jednostki zdawkowej | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (reeksportowane w `core.money`) |
| Metadane walut ISO 4217 oraz 25 predefiniowanych fabryk z zerową/dwu-/trzycyfrową precyzją dziesiętną | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()` itd. | `core.money.currency` (reeksportowane w `core.money`) |
| Skalowanie podatków/stawek z jawnym zaokrąglaniem i podział rachunków zachowujący resztę | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Bezwymiarowe kursy, procenty, punkty bazowe oraz pośrednie wzory o dowolnej precyzji | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Niefinansowe obliczenia naukowe lub geometryczne zmiennoprzecinkowe | `Float` / `Float32` | `core.base` / `core.math` |

## Szybki start {#quick-start}

Ten przykład oblicza sumę częściową faktury, nalicza podatek od sprzedaży 8,25%
z zaokrąglaniem bankierskim (`RoundingMode.HalfEven`) i dzieli łączną kwotę
pomiędzy trzech płatników bez utraty ani wytworzenia choćby centa:

```verum
mount core.money.{Money, MoneyError, usd};
mount core.text.numeric.{BigInt, RoundingMode, parse_bigdecimal};

fn invoice_per_person() -> Result<List<Money>, MoneyError> {
    let subtotal = Money.from_minor_units(BigInt.from_int(10000), usd())?;
    let tax_rate = parse_bigdecimal(&"0.0825").unwrap();

    let tax = subtotal.mul_scalar(&tax_rate, RoundingMode.HalfEven)?;
    let total = subtotal.add(&tax)?;
    assert_eq(total.currency().code(), &"USD");
    assert_eq(total.to_text(), "108.25 USD");

    // 108.25 USD = 10825 centów = 3 * 3608 + 1 cent reszty
    let shares = total.split(3)?;
    assert_eq(shares[0].to_text(), "36.09 USD");
    assert_eq(shares[1].to_text(), "36.08 USD");
    assert_eq(shares[2].to_text(), "36.08 USD");
    Result.Ok(shares)
}

fn main() {
    let shares = invoice_per_person().unwrap();
    print(f"shares: {shares[0].to_text()}, {shares[1].to_text()}, {shares[2].to_text()}\n");
}
```

## Struktura modułu {#module-layout}

| Moduł | Eksporty |
| --- | --- |
| `core.money` | Główne reeksporty `Currency`, wszystkich 25 predefiniowanych fabryk walut ISO 4217, `Money` oraz `MoneyError`. |
| `core.money.currency` | Typ deskryptora `Currency`, metody własne, implementacje protokołów oraz 25 predefiniowanych fabryk walut. |
| `core.money.money` | Typ wartościowy `Money`, konstruktory, predykaty, arytmetyka, sprawiedliwy podział, porównania, renderowanie oraz `MoneyError`. |

## `Currency` {#currency}

`Currency` przechowuje kod waluty i jej precyzję dziesiętną jednostki zdawkowej
w polach prywatnych. Klonowanie jest tanie, ponieważ `Text` jest zliczane
referencyjnie. `Currency` implementuje `Clone`, `Display` (renderując wyłącznie
kod ISO, taki jak `"USD"`), `Debug`, `PartialEq` oraz `Eq`.

| Metoda | Sygnatura | Opis |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Konstruuje własny deskryptor waluty. Wywołujący odpowiada za poprawność kodu ISO i precyzję jednostki zdawkowej. |
| `code` | `fn code(&self) -> &Text` | Pożycza kod waluty ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Zwraca precyzję dziesiętną (liczbę cyfr ułamkowych jednej jednostki zdawkowej). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Porównuje dwie waluty wyłącznie po kodzie ISO (zgodnie z `PartialEq` / `==`). |

### Predefiniowane fabryki ISO 4217 {#predefined-iso-4217-factories}

Wszystkie 25 bezargumentowych funkcji fabrycznych zwraca wartość `Currency` i
jest reeksportowanych w `core.money`:

| Jednostki zdawkowe | Konstruktory |
| --- | --- |
| `0` (brak podjednostki ułamkowej) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (centy / standardowe) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (filsy / milimy) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` przechowuje swoją kwotę `BigDecimal` oraz `Currency` jako pola prywatne
i zachowuje niezmiennik `money.amount().scale() == money.currency().minor_units()`
w każdym konstruktorze i operacji. Zastosowanie `BigDecimal` zamiast 64-bitowego
`Decimal` o stałej szerokości pozwala uniknąć cichych przepełnień w dużych
księgach rachunkowych lub przy pośrednich iloczynach o wysokiej precyzji.

### Konstruktory i akcesory {#constructors-and-accessors}

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Opakowuje istniejącą wartość `BigDecimal`. Odrzuca każdą niezgodność skali błędem `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Konstruuje dokładną kwotę z liczby całkowitej jednostek zdawkowych ze znakiem. Odrzuca skale spoza zakresu `0..=1024` typu `BigDecimal` przez `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Konstruuje kwotę zerową ze skalą `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Pożycza dokładną bazową kwotę `BigDecimal`. |
| `currency` | `fn currency(&self) -> &Currency` | Pożycza dołączony deskryptor `Currency`. |

### Predykaty, operacje na znaku i renderowanie {#predicates-sign-operations-and-rendering}

Operacje te nigdy nie zawodzą i zachowują walutę oraz skalę:

| Metoda | Sygnatura | Opis |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` wtedy i tylko wtedy, gdy kwota wynosi zero. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` wtedy i tylko wtedy, gdy kwota jest ostro mniejsza od zera. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` wtedy i tylko wtedy, gdy kwota jest ostro większa od zera. |
| `abs` | `fn abs(&self) -> Money` | Zwraca nieujemną wartość bezwzględną w tej samej walucie. |
| `neg` | `fn neg(&self) -> Money` | Zwraca zanegowaną kwotę w tej samej walucie. |
| `to_text` | `fn to_text(&self) -> Text` | Formatuje jako `"<amount> <ISO_CODE>"` (na przykład `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), zachowując końcowe zera ułamkowe. |

### Arytmetyka i sprawiedliwy podział {#arithmetic-and-fair-splitting}

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Dokładna suma `self + other`. Kończy się błędem `CurrencyMismatch` lub `ScaleMismatch`, jeśli waluty nie są zgodne. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Dokładna różnica `self - other`. Ten sam kontrakt zgodności walut co w `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Mnoży przez bezwymiarowy skalar `BigDecimal` i zaokrągla z powrotem do `currency.minor_units()` za pomocą `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Dzieli przez bezwymiarowy skalar `BigDecimal`, zaokrąglając do `currency.minor_units()`. Zerowy dzielnik daje `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Dzieli na `n` udziałów, których dokładna suma jest równa `self`. Niedodatnie `n` daje `MoneyError.InvalidSplit`. |

### Porównania {#comparisons}

Wszystkie operacje porównania walidują zgodność walut i zwracają `Result`,
dzięki czemu porównania międzywalutowe nigdy nie są po cichu porządkowane:

| Metoda | Sygnatura | Opis |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Trójstronne porównanie (`Less`, `Equal`, `Greater`) w ramach jednej waluty. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Sprawdzenie równości (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Ostro mniejsze. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Ostro większe. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Mniejsze lub równe. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Większe lub równe. |

## Sprawiedliwy podział reszty {#fair-remainder-splitting}

`split(n)` konwertuje kwotę na liczbę całkowitą ze znakiem w jednostkach
zdawkowych $M$, oblicza iloraz $q = M / n$ oraz resztę $r = M \bmod n$ za pomocą
dzielenia z obcięciem w stronę zera i rozdziela $|r|$ pozostałych jednostek
zdawkowych po jednej na udział dla pierwszych $|r|$ elementów:

- Dla kwot dodatnich pierwsze $r$ udziałów otrzymuje $q + 1$ jednostek
  zdawkowych, a pozostałe $n - r$ udziałów otrzymuje $q$.
- Dla kwot ujemnych pierwsze $|r|$ udziałów otrzymuje $q - 1$ jednostek
  zdawkowych (o jedną jednostkę dalej od zera), a pozostałe $n - |r|$ udziałów
  otrzymuje $q$.

Suma zwróconych udziałów zawsze równa się oryginalnej wartości `Money` co do
jednostki, bez dryfu zaokrągleń.

## Taksonomia błędów {#error-taxonomy}

`MoneyError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`:

| Wariant | Pola publiczne | Kiedy zwracany |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` lub dowolne porównanie otrzymuje operandy o różnych kodach walut ISO. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` otrzymuje `BigDecimal` o skali różnej od `currency.minor_units()`, lub dwa operandy mają wspólny kod ISO, ale różne własne `minor_units`. |
| `DivByZero` | *(brak)* | `div_scalar` otrzymuje zerowy `divisor`. |
| `InvalidSplit` | `reason: Text` | `split(n)` otrzymuje `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Bazowa operacja `BigDecimal` zawodzi (na przykład `BigDecimalError.ScaleOutOfRange` dla własnej waluty spoza `0..=1024`). |

:::note{title="Równość na MoneyError.Underlying"}
Choć `BigDecimalError` implementuje `PartialEq` i `Eq`, implementacja
`PartialEq` dla `MoneyError` traktuje obecnie dowolne dwa warianty
`MoneyError.Underlying` jako równe, bez badania ich opakowanego ładunku
`source`. Dopasowuj bezpośrednio do `MoneyError.Underlying { source }` (oraz
porównuj wartości `source` za pomocą `==`), gdy musisz rozróżniać przyczyny
`BigDecimalError`.
:::

## Bezpieczeństwo, precyzja i semantyka pamięci {#safety-precision-and-memory-semantics}

- **Nieograniczona precyzja:** `Money` przechowuje `BigDecimal` oparty na `BigInt` zamiast 64-bitowej liczby całkowitej o stałej szerokości. Duże sumy skarbowe i iloczyny skalarne o wysokiej precyzji nigdy po cichu się nie zawijają ani nie tracą cyfr znaczących. Przy przekazywaniu małych kwot do arytmetyki stałej szerokości na gorącej ścieżce sprawdź `money.amount().try_to_decimal()`.
- **Niezmiennik skali:** Każdy konstruktor i operacja `Money` gwarantują `money.amount().scale() == money.currency().minor_units()`. Zarówno `mul_scalar`, jak i `div_scalar` wymagają jawnego `RoundingMode` (`HalfEven`, `HalfUp`, `HalfDown` lub `Truncate`), dzięki czemu polityka zaokrąglania jest zawsze widoczna w miejscu wywołania.
- **Inspekcja bez kopiowania:** `amount()`, `currency()` oraz `Currency.code()` zwracają pożyczenia sprawdzane przez CBGR (`&BigDecimal`, `&Currency`, `&Text`) bez klonowania buforów bazowych. Klonowanie `Currency` jedynie podbija licznik referencji jego kodu `Text`.

### Jawna konwersja walut i obsługa błędów {#explicit-currency-conversion-and-error-handling}

Ponieważ `add`, `sub` i porównania odrzucają niezgodne waluty, konwersja
międzywalutowa wykonywana jest jawnie przy użyciu kursu wymiany dostarczonego
przez wywołującego:

```verum
mount core.money.{Currency, Money, MoneyError, eur, usd};
mount core.text.numeric.{BigDecimal, BigInt, RoundingMode, parse_bigdecimal};

fn convert_currency(
    source: &Money,
    fx_rate: &BigDecimal,
    target: Currency,
    mode: RoundingMode,
) -> Result<Money, MoneyError> {
    let raw = match source.amount().mul(fx_rate) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    let one = BigDecimal.one();
    let rounded = match raw.div(&one, target.minor_units(), mode) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    Money.from_amount(rounded, target)
}

fn reject_mixed_currencies() {
    let a = Money.from_minor_units(BigInt.from_int(500), usd()).unwrap();
    let b = Money.from_minor_units(BigInt.from_int(500), eur()).unwrap();
    assert(a.add(&b) is Result.Err(MoneyError.CurrencyMismatch { left: _, right: _ }));

    let rate = parse_bigdecimal(&"0.92").unwrap();
    let converted = convert_currency(&a, &rate, eur(), RoundingMode.HalfEven).unwrap();
    assert_eq(converted.to_text(), "4.60 EUR");
}
```

## Pułapki i bieżące ograniczenia {#pitfalls-and-current-limitations}

:::warning{title="Sprawdzanie zgodności walut i własnych skal"}
`Currency.eq` (oraz `==`) porównuje wyłącznie kody ISO, podczas gdy operacje `Money` weryfikują **zarówno** kod ISO, jak i `minor_units()`. Dwa własne deskryptory, takie jak `Currency.new("USD", 2)` i `Currency.new("USD", 4)`, są sobie równe jako wartości `Currency`, lecz dodanie zbudowanych z nich wartości `Money` zwraca `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Implementacje protokołów na `Money`:** `Money` nie implementuje obecnie `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` ani `Debug`. Użyj `a.eq(&b)?`, `a.compare(&b)?` oraz `a.to_text()` zamiast `==`, `<` czy bezpośredniej interpolacji formatującej.
- **Brak wbudowanego przeliczania FX:** Arytmetyka międzywalutowa jest zawsze odrzucana. Aby przeliczyć walutę, pomnóż przez jawny kurs wymiany `BigDecimal` i skonstruuj nową wartość `Money` w walucie docelowej o skali jej jednostki zdawkowej.
- **Brak wyszukiwania ISO 4217 w czasie wykonania ani formatowania regionalnego:** Istnieje wyłącznie 25 predefiniowanych konstruktorów oraz `Currency.new`; `to_text()` zawsze emituje `"<amount> <ISO_CODE>"` bez symboli walut ani grupowania regionalnego.

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Wyłącznie reeksporty z korzenia modułu. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — predefiniowane fabryki ISO 4217, `Currency.new`, `Currency.eq` oraz prawa właściwości przechodzą w interpreterze. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — pokrywa typ ADT `MoneyError`; pokrycie arytmetyki `Money` zależy od stabilizacji `BigDecimal`. |

## Zobacz także {#see-also}

- [Arytmetyka dziesiętna i dokładne konwersje](/pl/docs/stdlib/decimal) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` oraz `RoundingMode`.
- [Przetwarzanie tekstu](/pl/docs/stdlib/text) — prymitywy formatowania i parsowania `Text`.
