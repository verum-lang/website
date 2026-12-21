---
sidebar_position: 18
title: "Money — valor monetario con soporte de divisa"
description: "Tipo Currency con unidades menores ISO 4217, tipo Money con aritmética segura por divisa, reparto equitativo y errores explícitos para divisas incompatibles."
status: regression-only
slug: "/es/docs/stdlib/money"
locale: "es"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` empareja un importe `BigDecimal` con una divisa. Cada importe tiene la
escala correspondiente a la unidad menor de su divisa.

## Divisa {#currency}

`Currency.code()` toma prestado el código de divisa como `&Text`.
`Currency.minor_units()` devuelve su precisión decimal como un `Int`.
`Currency.eq(&other)` (y `==`) compara únicamente los códigos ISO. Use las
fábricas predefinidas siguientes o llame a `Currency.new(code, minor_units)` para
obtener un descriptor personalizado. `core.money` reexporta `Currency`, las 25
fábricas predefinidas, `Money` y `MoneyError` en la raíz del módulo.

### Divisas predefinidas {#predefined-currencies}

| Grupo | Constructores | Unidades menores |
|---|---|---|
| Cero decimales | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Dos decimales | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Tres decimales | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Construcción de importes monetarios {#constructing-money}

`Money.from_minor_units(units, currency)` acepta un recuento `BigInt` con signo
de unidades menores. `Money.zero(currency)` construye cero con la misma escala.
Ambas devuelven `Result<Money, MoneyError>`. Si una divisa personalizada solicita
una escala fuera de `0..=1024`, el error es `MoneyError.Underlying` con
`BigDecimalError.ScaleOutOfRange` y la escala solicitada.

`Money.from_amount(amount, currency)` acepta un `BigDecimal` existente y
comprueba que su escala coincida con `currency.minor_units()`. Una discrepancia
devuelve `MoneyError.ScaleMismatch` con la escala esperada y la real.
`money.amount()` toma prestado el importe exacto para su inspección.
`is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` y `to_text()`
(con el formato `"<amount> <CODE>"`) operan sobre cualquier valor `Money` sin
fallar.

## Aritmética y reparto {#arithmetic-and-splitting}

`add`, `sub`, `compare` y las funciones auxiliares de comparación `eq`, `lt`,
`gt`, `le` y `ge` requieren códigos de divisa y precisiones de unidades menores
coincidentes. Códigos distintos producen `MoneyError.CurrencyMismatch`.
Descriptores con el mismo código y distinta precisión producen
`MoneyError.ScaleMismatch`. Para conversión de divisas, el llamador proporciona
un tipo de cambio.

`mul_scalar` y `div_scalar` aceptan un `BigDecimal` y un `RoundingMode`.
Redondean el resultado a la precisión de la divisa. La división por cero produce
`MoneyError.DivByZero`.

`split(n)` divide un importe con signo en `n` partes. Cada una de las primeras
partes recibe una unidad menor adicional en magnitud hasta agotar el resto. Esto
conserva el total exacto tanto para importes positivos como negativos. Un
número de partes no positivo produce `MoneyError.InvalidSplit`.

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

## Referencias cruzadas {#cross-references}

- [Aritmética decimal y conversiones exactas](./decimal.md)