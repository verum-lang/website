---
sidebar_position: 18
title: "Money — währungsbewusster Geldwert"
description: "Typ Currency mit Untereinheiten nach ISO 4217, Typ Money mit währungskorrekter Arithmetik, fairer Aufteilung und expliziten Fehlern bei inkompatiblen Währungen."
status: regression-only
slug: "/de/docs/stdlib/money"
locale: "de"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` koppelt einen `BigDecimal`-Betrag mit einer Währung. Jeder Betrag besitzt die Skalierung der kleinsten Einheit seiner Währung.

## Currency {#currency}

`Currency.code()` entleiht den Währungscode als `&Text`. `Currency.minor_units()` gibt dessen Dezimalpräzision als `Int` zurück. `Currency.eq(&other)` (und `==`) vergleicht nur die ISO-Codes. Verwenden Sie die vordefinierten Fabriken unten oder rufen Sie `Currency.new(code, minor_units)` für einen benutzerdefinierten Deskriptor auf. `core.money` re-exportiert `Currency`, alle 25 vordefinierten Fabriken, `Money` und `MoneyError` direkt am Modulwurzelpunkt.

### Vordefinierte Währungen {#predefined-currencies}

| Gruppe | Konstruktoren | Untereinheiten |
|---|---|---|
| Null Dezimalstellen | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Zwei Dezimalstellen | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Drei Dezimalstellen | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Money konstruieren {#constructing-money}

`Money.from_minor_units(units, currency)` akzeptiert eine vorzeichenbehaftete `BigInt`-Anzahl von Untereinheiten. `Money.zero(currency)` konstruiert Null mit derselben Skalierung. Beide geben `Result<Money, MoneyError>` zurück. Fordert eine benutzerdefinierte Währung eine Skalierung außerhalb von `0..=1024`, lautet der Fehler `MoneyError.Underlying` mit `BigDecimalError.ScaleOutOfRange` und der angeforderten Skalierung.

`Money.from_amount(amount, currency)` akzeptiert ein bestehendes `BigDecimal` und prüft, ob dessen Skalierung mit `currency.minor_units()` übereinstimmt. Eine Abweichung gibt `MoneyError.ScaleMismatch` mit der erwarteten und tatsächlichen Skalierung zurück. `money.amount()` entleiht den exakten Betrag zur Inspektion. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` und `to_text()` (im Format `"<amount> <CODE>"`) arbeiten ohne Fehlschlag auf jedem `Money`-Wert.

## Arithmetik und Aufteilung {#arithmetic-and-splitting}

`add`, `sub`, `compare` sowie die Vergleichshilfen `eq`, `lt`, `gt`, `le` und `ge` erfordern übereinstimmende Währungscodes und Untereinheiten-Präzision. Unterschiedliche Codes liefern `MoneyError.CurrencyMismatch`. Deskriptoren mit demselben Code und unterschiedlichen Präzisionen liefern `MoneyError.ScaleMismatch`. Für eine Währungsumrechnung stellt der Aufrufer einen Wechselkurs bereit.

`mul_scalar` und `div_scalar` akzeptieren ein `BigDecimal` und einen `RoundingMode`. Sie runden das Ergebnis auf die Präzision der Währung. Division durch null liefert `MoneyError.DivByZero`.

`split(n)` teilt einen vorzeichenbehafteten Betrag in `n` Anteile auf. Jeder der ersten Anteile erhält dem Betrag nach eine zusätzliche Untereinheit, bis der Rest aufgebraucht ist. Dies bewahrt die exakte Gesamtsumme für positive wie negative Beträge. Eine nicht positive Anzahl von Anteilen liefert `MoneyError.InvalidSplit`.

```verum
mount core.money.currency.usd;
mount core.money.money.Money;
mount core.text.numeric.bigint.BigInt;

fn main() {
    let bill = Money.from_minor_units(BigInt.from_int(10000), usd()).unwrap();
    let thirds = bill.split(3).unwrap();
    assert_eq(thirds[0].to_text(), "33.34 USD");
    assert_eq(thirds[2].to_text(), "33.33 USD");
}
```

## Querverweise {#cross-references}

- [Dezimalarithmetik und exakte Umrechnungen](./decimal.md)
