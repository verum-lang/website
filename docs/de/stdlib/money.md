---
sidebar_position: 18
title: "Money — währungsbewusster Geldwert"
description: "ISO-4217-Currency-Deskriptoren und BigDecimal-gestützte Money-Werte mit währungsgeprüfter Arithmetik, expliziter Rundung und restbewahrender Aufteilung."
status: partial
status_detail: "core-tests/money/currency und core-tests/money/money bieten Interpreter-Abdeckung für ISO-4217-Currency-Deskriptoren, den MoneyError-ADT sowie BigDecimal-gestützte Money-Konstruktoren, währungsgeprüfte Arithmetik, explizite Rundung, restbewahrende Aufteilung, Vergleiche und ISO-Formatierung; native AOT-Parität erfordert eine gesonderte Validierung."
slug: "/de/docs/stdlib/money"
locale: "de"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Währungsbewusste Geldwerte {#core-money-currency-aware-monetary-values}

`core.money` stellt exakte, währungsgetaggte Finanzarithmetik in **Ring 5 (domain)**
bereit. Jeder `Money`-Wert koppelt einen `BigDecimal`-Betrag beliebiger Genauigkeit
mit einem ISO-4217-`Currency`-Deskriptor und erzwingt dabei, dass die
Dezimalskalierung stets der Untereinheiten-Präzision der Währung entspricht
(beispielsweise `2` Nachkommastellen für `USD`, `0` für `JPY` und `3` für `BHD`).

Importieren Sie Typen und vordefinierte Währungskonstruktoren direkt über die
Modulwurzel (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) oder
über die definierenden Submodule `core.money.currency` und `core.money.money`.

## Eine Währungs- oder Numerik-API wählen {#choosing-a-monetary-or-numeric-api}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Exakte Buchungsbeträge, Preise, Rechnungen und Salden mit erzwungener Währung und Untereinheiten-Skalierung | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (re-exportiert unter `core.money`) |
| ISO-4217-Währungsmetadaten und 25 vordefinierte Fabriken mit null, zwei oder drei Nachkommastellen | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()` usw. | `core.money.currency` (re-exportiert unter `core.money`) |
| Steuer-/Kursskalierung mit expliziter Rundung und restbewahrender Betragsaufteilung | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Dimensionslose Kurse, Prozentsätze, Basispunkte und Zwischenformeln beliebiger Genauigkeit | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Nicht-finanzielle wissenschaftliche oder geometrische Gleitkomma-Mathematik | `Float` / `Float32` | `core.base` / `core.math` |

## Schnellstart {#quick-start}

Dieses Beispiel berechnet eine Zwischensumme, wendet 8,25 % Umsatzsteuer mit
kaufmännischer Rundung (`RoundingMode.HalfEven`) an und teilt die Endsumme auf
drei Zahler auf, ohne einen Cent zu verlieren oder zu erzeugen:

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

    // 108.25 USD = 10825 Cent = 3 * 3608 + 1 Rest-Cent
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

## Modulaufbau {#module-layout}

| Modul | Exporte |
| --- | --- |
| `core.money` | Wurzel-Reexporte von `Currency`, allen 25 vordefinierten ISO-4217-Währungsfabriken, `Money` und `MoneyError`. |
| `core.money.currency` | Deskriptortyp `Currency`, inhärente Methoden, Protokollimplementierungen sowie die 25 vordefinierten Währungsfabriken. |
| `core.money.money` | Werttyp `Money`, Konstruktoren, Prädikate, Arithmetik, faire Aufteilung, Vergleiche, Formatierung und `MoneyError`. |

## `Currency` {#currency}

`Currency` speichert einen Währungscode und dessen Untereinheiten-Dezimalpräzision
in privaten Feldern. Das Klonen ist günstig, da `Text` referenzgezählt ist.
`Currency` implementiert `Clone`, `Display` (gibt nur den ISO-Code wie `"USD"`
aus), `Debug`, `PartialEq` und `Eq`.

| Methode | Signatur | Beschreibung |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Konstruiert einen benutzerdefinierten Währungsdeskriptor. Der Aufrufer ist für Gültigkeit des ISO-Codes und Untereinheiten-Präzision verantwortlich. |
| `code` | `fn code(&self) -> &Text` | Entleiht den ISO-4217-Währungscode. |
| `minor_units` | `fn minor_units(&self) -> Int` | Gibt die Dezimalpräzision zurück (Anzahl der Nachkommastellen einer Untereinheit). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Vergleicht zwei Währungen ausschließlich anhand des ISO-Codes (entspricht `PartialEq` / `==`). |

### Vordefinierte ISO-4217-Fabriken {#predefined-iso-4217-factories}

Alle 25 nullstelligen Fabrikfunktionen liefern einen `Currency`-Wert und werden
an `core.money` re-exportiert:

| Untereinheiten | Konstruktoren |
| --- | --- |
| `0` (keine Brucheinheit) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (Cent / Standard) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (Fils / Millimes) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` speichert seinen `BigDecimal`-Betrag und `Currency` privat und wahrt
über jeden Konstruktor und jede Operation hinweg die Invariante
`money.amount().scale() == money.currency().minor_units()`. Die Verwendung von
`BigDecimal` statt 64-Bit-Festkomma-`Decimal` verhindert stille Überläufe bei
großen Konten oder hochpräzisen Zwischenprodukten.

### Konstruktoren und Zugriffsmethoden {#constructors-and-accessors}

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Umhüllt ein vorhandenes `BigDecimal`. Lehnt jede Skalierungsabweichung mit `MoneyError.ScaleMismatch { expected, actual }` ab. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Konstruiert einen exakten Betrag aus einer vorzeichenbehafteten Ganzzahl von Untereinheiten. Lehnt Skalierungen außerhalb des `0..=1024`-Bereichs von `BigDecimal` über `MoneyError.Underlying` ab. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Konstruiert einen Nullbetrag mit der Skalierung `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Entleiht den exakten zugrundeliegenden `BigDecimal`-Betrag. |
| `currency` | `fn currency(&self) -> &Currency` | Entleiht den angehängten `Currency`-Deskriptor. |

### Prädikate, Vorzeichenoperationen und Darstellung {#predicates-sign-operations-and-rendering}

Diese Operationen schlagen niemals fehl und bewahren Währung sowie Skalierung:

| Methode | Signatur | Beschreibung |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | Genau dann `true`, wenn der Betrag gleich null ist. |
| `is_negative` | `fn is_negative(&self) -> Bool` | Genau dann `true`, wenn der Betrag strikt kleiner als null ist. |
| `is_positive` | `fn is_positive(&self) -> Bool` | Genau dann `true`, wenn der Betrag strikt größer als null ist. |
| `abs` | `fn abs(&self) -> Money` | Liefert den nicht-negativen Betrag in derselben Währung. |
| `neg` | `fn neg(&self) -> Money` | Liefert den negierten Betrag in derselben Währung. |
| `to_text` | `fn to_text(&self) -> Text` | Formatiert als `"<amount> <ISO_CODE>"` (beispielsweise `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`) unter Beibehaltung nachgestellter Nachkomma-Nullen. |

### Arithmetik und faire Aufteilung {#arithmetic-and-fair-splitting}

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Exakte Summe `self + other`. Schlägt mit `CurrencyMismatch` oder `ScaleMismatch` fehl, wenn die Währungen nicht übereinstimmen. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Exakte Differenz `self - other`. Derselbe Währungsübereinstimmungsvertrag wie `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Multipliziert mit einem dimensionslosen `BigDecimal`-Skalar und rundet mittels `mode` zurück auf `currency.minor_units()`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Dividiert durch einen dimensionslosen `BigDecimal`-Skalar und rundet auf `currency.minor_units()`. Divisor null liefert `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Partitioniert in `n` Anteile, deren exakte Summe gleich `self` ist. Nichtpositives `n` liefert `MoneyError.InvalidSplit`. |

### Vergleiche {#comparisons}

Alle Vergleichsoperationen prüfen die Währungsübereinstimmung und liefern
`Result`, sodass währungsübergreifende Vergleiche niemals stillschweigend
geordnet werden:

| Methode | Signatur | Beschreibung |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Drei-Wege-Vergleich (`Less`, `Equal`, `Greater`) innerhalb einer einzelnen Währung. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Gleichheitsprüfung (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strikt kleiner als. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strikt größer als. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Kleiner oder gleich. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Größer oder gleich. |

## Faire Restaufteilung {#fair-remainder-splitting}

`split(n)` wandelt den Betrag in seine vorzeichenbehaftete ganzzahlige Anzahl an
Untereinheiten $M$ um, berechnet Quotient $q = M / n$ und Rest $r = M \bmod n$
über gegen null abgeschnittene Division und verteilt die $|r|$ verbleibenden
Untereinheiten zu je einer Einheit auf die ersten $|r|$ Elemente:

- Bei positiven Beträgen erhalten die ersten $r$ Anteile $q + 1$ Untereinheiten
  und die verbleibenden $n - r$ Anteile $q$.
- Bei negativen Beträgen erhalten die ersten $|r|$ Anteile $q - 1$
  Untereinheiten (eine Einheit weiter weg von null) und die verbleibenden
  $n - |r|$ Anteile $q$.

Die Summe der zurückgegebenen Anteile entspricht stets exakt dem
ursprünglichen `Money`-Wert, ohne Rundungsabweichung.

## Fehlertaxonomie {#error-taxonomy}

`MoneyError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`:

| Variante | Öffentliche Felder | Wann zurückgegeben |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` oder ein Vergleich erhält Operanden mit unterschiedlichen ISO-Währungscodes. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` erhält ein `BigDecimal`, dessen Skalierung von `currency.minor_units()` abweicht, oder zwei Operanden teilen einen ISO-Code, tragen aber unterschiedliche benutzerdefinierte `minor_units`. |
| `DivByZero` | *(keine)* | `div_scalar` erhält einen `divisor` gleich null. |
| `InvalidSplit` | `reason: Text` | `split(n)` erhält `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Eine zugrundeliegende `BigDecimal`-Operation schlägt fehl (etwa `BigDecimalError.ScaleOutOfRange` bei einer benutzerdefinierten Währung außerhalb von `0..=1024`). |

:::note{title="Gleichheit auf MoneyError.Underlying"}
Obwohl `BigDecimalError` `PartialEq` und `Eq` implementiert, vergleicht die
`PartialEq`-Implementierung von `MoneyError` derzeit beliebige zwei
`MoneyError.Underlying`-Varianten als gleich, ohne ihre eingehüllte
`source`-Nutzlast zu prüfen. Matchen Sie direkt auf
`MoneyError.Underlying { source }` (und vergleichen Sie `source`-Werte mit
`==`), wenn Sie `BigDecimalError`-Ursachen unterscheiden müssen.
:::

## Sicherheit, Präzision und Speichersemantik {#safety-precision-and-memory-semantics}

- **Unbegrenzte Genauigkeit:** `Money` speichert ein durch `BigInt` gestütztes
  `BigDecimal` statt einer 64-Bit-Ganzzahl fester Breite. Große Kassenbestände
  und hochpräzise Skalarprodukte laufen niemals stillschweigend über und
  verlieren keine signifikanten Stellen. Beim Überbrücken kleiner Beträge in
  Hot-Path-Arithmetik fester Breite prüfen Sie `money.amount().try_to_decimal()`.
- **Skalierungsinvariante:** Jeder Konstruktor und jede Operation von `Money`
  garantiert `money.amount().scale() == money.currency().minor_units()`. Sowohl
  `mul_scalar` als auch `div_scalar` verlangen einen expliziten `RoundingMode`
  (`HalfEven`, `HalfUp`, `HalfDown` oder `Truncate`), sodass die
  Rundungsrichtlinie am Aufrufort stets sichtbar bleibt.
- **Kopierfreie Inspektion:** `amount()`, `currency()` und `Currency.code()`
  liefern CBGR-geprüfte Ausleihen (`&BigDecimal`, `&Currency`, `&Text`), ohne
  zugrundeliegende Puffer zu klonen. Das Klonen einer `Currency` erhöht
  lediglich den Referenzzähler ihres `Text`-Codes.

### Explizite Währungsumrechnung und Fehlerbehandlung {#explicit-currency-conversion-and-error-handling}

Da `add`, `sub` und Vergleiche unterschiedliche Währungen ablehnen, erfolgt eine
währungsübergreifende Umrechnung explizit mit einem vom Aufrufer gelieferten
Wechselkurs:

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

## Fallstricke und aktuelle Einschränkungen {#pitfalls-and-current-limitations}

:::warning{title="Währungsübergreifende und benutzerdefinierte Skalierungsprüfungen"}
`Currency.eq` (und `==`) vergleicht nur ISO-Codes, während `Money`-Operationen
**sowohl** den ISO-Code als auch `minor_units()` prüfen. Zwei benutzerdefinierte
Deskriptoren wie `Currency.new("USD", 2)` und `Currency.new("USD", 4)` gelten
als `Currency`-Werte als gleich, doch die Addition daraus gebauter `Money`-Werte
liefert `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Protokollimplementierungen auf `Money`:** `Money` implementiert derzeit
  nicht `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` oder `Debug`. Verwenden Sie
  `a.eq(&b)?`, `a.compare(&b)?` und `a.to_text()` statt `==`, `<` oder direkter
  Format-Interpolation.
- **Keine eingebaute Devisenumrechnung:** Währungsübergreifende Arithmetik wird
  stets abgelehnt. Zum Umrechnen multiplizieren Sie mit einem expliziten
  `BigDecimal`-Wechselkurs und konstruieren einen neuen `Money`-Wert in der
  Zielwährung mit deren Untereinheiten-Skalierung.
- **Kein Laufzeit-Lookup für ISO 4217 oder Gebietsschema-Formatierung:** Es
  existieren nur die 25 vordefinierten Konstruktoren sowie `Currency.new`;
  `to_text()` gibt stets `"<amount> <ISO_CODE>"` ohne Währungssymbole oder
  Tausendertrennzeichen aus.

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Nur Wurzel-Reexporte. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — vordefinierte ISO-4217-Fabriken, `Currency.new`, `Currency.eq` und Eigenschaftsgesetze bestehen unter dem Interpreter. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — deckt den `MoneyError`-ADT ab; die Abdeckung der `Money`-Arithmetik hängt von der Stabilisierung von `BigDecimal` ab. |

## Siehe auch {#see-also}

- [Dezimalarithmetik und exakte Konvertierungen](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` und `RoundingMode`.
- [Textverarbeitung](./text.md) — `Text`-Formatierungs- und Parsing-Primitive.
