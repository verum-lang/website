---
sidebar_position: 18
title: "Money — valore monetario consapevole della valuta"
description: "Tipo Currency con unità minori ISO 4217, tipo Money con aritmetica corretta per valuta, ripartizione equa ed errori espliciti per valute incompatibili."
status: regression-only
slug: "/it/docs/stdlib/money"
locale: "it"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` abbina un importo `BigDecimal` a una valuta. Ogni importo ha la scala dell'unità più piccola della propria valuta.

## Valuta {#currency}

`Currency.code()` prende in prestito il codice della valuta come `&Text`. `Currency.minor_units()` restituisce la sua precisione decimale come `Int`. `Currency.eq(&other)` (e `==`) confronta solo i codici ISO. Usa i costruttori predefiniti elencati sotto, oppure chiama `Currency.new(code, minor_units)` per un descrittore personalizzato. `core.money` riesporta `Currency`, tutti i 25 costruttori predefiniti, `Money` e `MoneyError` alla radice del modulo.

### Valute predefinite {#predefined-currencies}

| Gruppo | Costruttori | Unità minori |
|---|---|---|
| Zero decimali | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Due decimali | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Tre decimali | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Costruire valori monetari {#constructing-money}

`Money.from_minor_units(units, currency)` accetta un conteggio `BigInt` con segno di unità minori. `Money.zero(currency)` costruisce lo zero alla stessa scala. Entrambi restituiscono `Result<Money, MoneyError>`. Se una valuta personalizzata richiede una scala esterna a `0..=1024`, l'errore è `MoneyError.Underlying` contenente `BigDecimalError.ScaleOutOfRange` e la scala richiesta.

`Money.from_amount(amount, currency)` accetta un `BigDecimal` esistente e verifica che la sua scala corrisponda a `currency.minor_units()`. Una discrepanza restituisce `MoneyError.ScaleMismatch` con la scala attesa e quella effettiva. `money.amount()` prende in prestito l'importo esatto per l'ispezione. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` e `to_text()` (che formatta `"<amount> <CODE>"`) operano su qualsiasi valore `Money` senza fallire.

## Aritmetica e ripartizione {#arithmetic-and-splitting}

`add`, `sub`, `compare` e gli helper di confronto `eq`, `lt`, `gt`, `le` e `ge` richiedono codici di valuta e precisione delle unità minori corrispondenti. Codici differenti producono `MoneyError.CurrencyMismatch`. Descrittori con lo stesso codice ma precisioni differenti producono `MoneyError.ScaleMismatch`. Per la conversione di valuta, il chiamante fornisce un tasso di cambio.

`mul_scalar` e `div_scalar` accettano un `BigDecimal` e un `RoundingMode`. Arrotondano il risultato alla precisione della valuta. La divisione per zero produce `MoneyError.DivByZero`.

`split(n)` divide un importo con segno in `n` quote. Ciascuna delle prime quote riceve un'unità minore extra in valore assoluto finché il resto non è esaurito. Questo preserva il totale esatto sia per importi positivi sia per importi negativi. Un numero di quote non positivo produce `MoneyError.InvalidSplit`.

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

## Riferimenti incrociati {#cross-references}

- [Aritmetica decimale e conversioni esatte](./decimal.md)
