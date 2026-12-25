---
sidebar_position: 18
title: "Money — valor monetário com reconhecimento de moeda"
description: "Tipo Currency com unidades menores ISO 4217, tipo Money com aritmética correta para a moeda, divisão justa e erros explícitos para moedas incompatíveis."
status: regression-only
slug: "/pt-br/docs/stdlib/money"
locale: "pt-br"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` associa um valor `BigDecimal` a uma moeda. Todo valor possui a escala da menor unidade da sua moeda.

## Moeda {#currency}

`Currency.code()` toma emprestado o código da moeda como `&Text`. `Currency.minor_units()` retorna sua precisão decimal como um `Int`. `Currency.eq(&other)` (e `==`) compara apenas códigos ISO. Use as fábricas predefinidas abaixo ou chame `Currency.new(code, minor_units)` para um descritor personalizado. `core.money` reexporta `Currency`, todas as 25 fábricas predefinidas, `Money` e `MoneyError` na raiz do módulo.

### Moedas predefinidas {#predefined-currencies}

| Grupo | Construtores | Unidades menores |
|---|---|---|
| Zero casas decimais | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Duas casas decimais | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Três casas decimais | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Construindo valores monetários {#constructing-money}

`Money.from_minor_units(units, currency)` aceita uma contagem com sinal `BigInt` de unidades menores. `Money.zero(currency)` constrói zero na mesma escala. Ambos retornam `Result<Money, MoneyError>`. Se uma moeda personalizada solicitar uma escala fora de `0..=1024`, o erro é `MoneyError.Underlying` carregando `BigDecimalError.ScaleOutOfRange` e a escala solicitada.

`Money.from_amount(amount, currency)` aceita um `BigDecimal` existente e verifica se sua escala corresponde a `currency.minor_units()`. Uma incompatibilidade retorna `MoneyError.ScaleMismatch` com as escalas esperada e real. `money.amount()` toma emprestado o valor exato para inspeção. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` e `to_text()` (formatando `"<amount> <CODE>"`) operam sobre qualquer valor `Money` sem falhar.

## Aritmética e divisão {#arithmetic-and-splitting}

`add`, `sub`, `compare` e os auxiliares de comparação `eq`, `lt`, `gt`, `le` e `ge` exigem códigos de moeda e precisão de unidades menores correspondentes. Códigos diferentes produzem `MoneyError.CurrencyMismatch`. Descritores com o mesmo código e precisões diferentes produzem `MoneyError.ScaleMismatch`. Para conversão de moeda, o chamador fornece uma taxa de câmbio.

`mul_scalar` e `div_scalar` aceitam um `BigDecimal` e um `RoundingMode`. Eles arredondam o resultado para a precisão da moeda. Divisão por zero produz `MoneyError.DivByZero`.

`split(n)` divide um valor com sinal em `n` cotas. Cada uma das primeiras cotas recebe uma unidade menor extra em magnitude até que o resto se esgote. Isso preserva o total exato para valores positivos e negativos. Uma contagem de cotas não positiva produz `MoneyError.InvalidSplit`.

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

## Referências cruzadas {#cross-references}

- [Aritmética decimal e conversões exatas](./decimal.md)
