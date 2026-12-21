---
sidebar_position: 18
title: "Money — денежные значения с учётом валюты"
description: "Тип Currency с дробными единицами по ISO 4217, тип Money с арифметикой, учитывающей валюту, справедливым разделением и явными ошибками для несовместимых валют."
status: regression-only
slug: "/ru/docs/stdlib/money"
locale: "ru"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` связывает сумму типа `BigDecimal` с валютой. Каждая сумма имеет масштаб наименьшей единицы своей валюты.

## Валюта (`Currency`) {#currency}

`Currency.code()` заимствует код валюты как `&Text`. `Currency.minor_units()` возвращает её десятичную точность в виде `Int`. `Currency.eq(&other)` (и `==`) сравнивает только ISO-коды. Используйте приведённые ниже предопределённые фабрики или вызовите `Currency.new(code, minor_units)` для пользовательского дескриптора. `core.money` реэкспортирует `Currency`, все 25 предопределённых фабрик, `Money` и `MoneyError` в корне модуля.

### Предопределённые валюты {#predefined-currencies}

| Группа | Конструкторы | Дробные единицы |
|---|---|---|
| Без десятичных знаков | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Два десятичных знака | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Три десятичных знака | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Конструирование денежных значений {#constructing-money}

`Money.from_minor_units(units, currency)` принимает знаковое количество дробных единиц типа `BigInt`. `Money.zero(currency)` конструирует ноль в том же масштабе. Оба метода возвращают `Result<Money, MoneyError>`. Если пользовательская валюта запрашивает масштаб вне диапазона `0..=1024`, возвращается ошибка `MoneyError.Underlying`, содержащая `BigDecimalError.ScaleOutOfRange` и запрошенный масштаб.

`Money.from_amount(amount, currency)` принимает существующий `BigDecimal` и проверяет, что его масштаб совпадает с `currency.minor_units()`. При несовпадении возвращается `MoneyError.ScaleMismatch` с ожидаемым и фактическим масштабами. `money.amount()` заимствует точную сумму для инспекции. Методы `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` и `to_text()` (форматирующий `"<amount> <CODE>"`) работают на любом значении `Money` без ошибок.

## Арифметика и разделение {#arithmetic-and-splitting}

`add`, `sub`, `compare` и вспомогательные сравнения `eq`, `lt`, `gt`, `le` и `ge` требуют совпадения кодов валют и точности в дробных единицах. Разные коды дают `MoneyError.CurrencyMismatch`. Дескрипторы с одинаковым кодом и разной точностью дают `MoneyError.ScaleMismatch`. Для конвертации валют вызывающий код передаёт обменный курс.

`mul_scalar` и `div_scalar` принимают `BigDecimal` и `RoundingMode`. Они округляют результат до точности валюты. Деление на ноль даёт `MoneyError.DivByZero`.

`split(n)` делит знаковую сумму на `n` долей. Каждая из первых долей получает по одной дополнительной дробной единице по модулю, пока остаток не будет исчерпан. Это сохраняет точную общую сумму как для положительных, так и для отрицательных значений. Неположительное количество долей даёт `MoneyError.InvalidSplit`.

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

## Перекрёстные ссылки {#cross-references}

- [Десятичная арифметика и точные преобразования](./decimal.md)
