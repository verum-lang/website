---
sidebar_position: 18
title: "Money — грошове значення з урахуванням валюти"
description: "Тип Currency із розменними одиницями ISO 4217, тип Money з коректною щодо валют арифметикою, справедливим поділом та явними помилками для несумісних валют."
status: regression-only
slug: "/uk/docs/stdlib/money"
locale: "uk"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` поєднує суму типу `BigDecimal` із валютою. Кожна сума має масштаб найменшої розмінної одиниці своєї валюти.

## Валюта {#currency}

`Currency.code()` позичає код валюти як `&Text`. `Currency.minor_units()` повертає її десяткову точність як `Int`. `Currency.eq(&other)` (і `==`) порівнює лише ISO-коди. Використовуйте наведені нижче попередньо визначені фабрики або викликайте `Currency.new(code, minor_units)` для власного дескриптора. `core.money` реекспортує `Currency`, усі 25 попередньо визначених фабрик, `Money` та `MoneyError` у корені модуля.

### Попередньо визначені валюти {#predefined-currencies}

| Група | Конструктори | Розмінні одиниці |
|---|---|---|
| Без десяткових знаків | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Два десяткові знаки | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Три десяткові знаки | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Конструювання грошових сум {#constructing-money}

`Money.from_minor_units(units, currency)` приймає знакову кількість розмінних одиниць типу `BigInt`. `Money.zero(currency)` конструює нуль із тим самим масштабом. Обидва методи повертають `Result<Money, MoneyError>`. Якщо власна валюта запитує масштаб поза межами `0..=1024`, повертається помилка `MoneyError.Underlying` із `BigDecimalError.ScaleOutOfRange` та запитаним масштабом.

`Money.from_amount(amount, currency)` приймає наявний `BigDecimal` і перевіряє, чи збігається його масштаб із `currency.minor_units()`. Невідповідність повертає `MoneyError.ScaleMismatch` з очікуваним і фактичним масштабами. `money.amount()` позичає точну суму для інспектування. Методи `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` та `to_text()` (форматує `"<amount> <CODE>"`) працюють на будь-якому значенні `Money` без помилок.

## Арифметика та поділ {#arithmetic-and-splitting}

`add`, `sub`, `compare`, а також допоміжні порівняння `eq`, `lt`, `gt`, `le` і `ge` вимагають збігу кодів валют і точності розмінних одиниць. Різні коди дають `MoneyError.CurrencyMismatch`. Дескриптори з однаковим кодом, але різною точністю дають `MoneyError.ScaleMismatch`. Для конвертації валют сторона виклику надає обмінний курс.

`mul_scalar` і `div_scalar` приймають `BigDecimal` та `RoundingMode`. Вони округлюють результат до точності валюти. Ділення на нуль дає `MoneyError.DivByZero`.

`split(n)` ділить знакову суму на `n` часток. Кожна з перших часток отримує одну додаткову розмінну одиницю за абсолютною величиною, доки не буде вичерпано остачу. Це зберігає точну загальну суму для додатних і від'ємних значень. Недодатна кількість часток дає `MoneyError.InvalidSplit`.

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

## Перехресні посилання {#cross-references}

- [Десяткова арифметика та точні перетворення](./decimal.md)
