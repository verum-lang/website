---
sidebar_position: 18
title: "Money — грошове значення з урахуванням валюти"
description: "Дескриптори валют ISO 4217 Currency і значення Money на основі BigDecimal із перевіркою валюти в арифметиці, явним округленням і поділом зі збереженням залишку."
status: partial
status_detail: "core-tests/money/currency та core-tests/money/money мають покриття в інтерпретаторі для дескрипторів валют ISO 4217 Currency, алгебраїчного типу MoneyError, а також конструкторів Money на основі BigDecimal, арифметики з перевіркою валюти, явного округлення, поділу зі збереженням залишку, порівнянь та форматування ISO; паритет нативного AOT потребує окремої валідації."
slug: "/uk/docs/stdlib/money"
locale: "uk"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — грошові значення з урахуванням валюти {#core-money-currency-aware-monetary-values}

`core.money` надає точну фінансову арифметику з позначенням валюти на рівні **Кільця 5 (`domain`)**. Кожне значення `Money` поєднує суму довільної точності типу `BigDecimal` із дескриптором валюти ISO 4217 `Currency`, гарантуючи, що десятковий масштаб завжди дорівнює точності розмінної одиниці валюти (наприклад, `2` знаки після коми для `USD`, `0` для `JPY` та `3` для `BHD`).

Імпортуйте типи та попередньо визначені конструктори валют безпосередньо з кореня модуля (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) або з визначальних підмодулів `core.money.currency` і `core.money.money`.

## Вибір грошового або числового API {#choosing-a-monetary-or-numeric-api}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Точні суми в бухгалтерських книгах, ціни, рахунки й баланси з обов'язковим контролем валюти та масштабу розмінних одиниць | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (реекспортовано в `core.money`) |
| Метадані валют ISO 4217 і 25 попередньо визначених фабрик із нульовою, дво- та тризначною точністю | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()` тощо | `core.money.currency` (реекспортовано в `core.money`) |
| Масштабування за податками й ставками з явним округленням та поділ рахунків зі збереженням залишку | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Безрозмірні курси, відсотки, базисні пункти й проміжні формули довільної точності | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Нефінансові наукові або геометричні обчислення з рухомою комою | `Float` / `Float32` | `core.base` / `core.math` |

## Швидкий старт {#quick-start}

Цей приклад обчислює проміжну суму рахунку, застосовує податок з продажу 8.25% із банківським округленням (`RoundingMode.HalfEven`) і ділить кінцеву суму між трьома платниками без втрати чи вигадування жодного цента:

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

    // 108.25 USD = 10825 центів = 3 * 3608 + 1 цент залишку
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

## Структура модулів {#module-layout}

| Модуль | Експорти |
| --- | --- |
| `core.money` | Кореневі реекспорти `Currency`, усіх 25 попередньо визначених фабрик валют ISO 4217, `Money` та `MoneyError`. |
| `core.money.currency` | Тип дескриптора `Currency`, власні методи, реалізації протоколів і 25 попередньо визначених фабрик валют. |
| `core.money.money` | Тип-значення `Money`, конструктори, предикати, арифметика, справедливий поділ, порівняння, форматування та `MoneyError`. |

## `Currency` {#currency}

`Currency` зберігає код валюти та десяткову точність її розмінної одиниці в приватних полях. Клонування недороге, оскільки `Text` має підрахунок посилань. `Currency` реалізує `Clone`, `Display` (виводить лише код ISO на кшталт `"USD"`), `Debug`, `PartialEq` та `Eq`.

| Метод | Сигнатура | Опис |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Створити власний дескриптор валюти. Викликач відповідає за валідність коду ISO та точність розмінних одиниць. |
| `code` | `fn code(&self) -> &Text` | Позичити код валюти ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Повернути десяткову точність (кількість дробових цифр в одній основній одиниці). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Порівняти дві валюти лише за кодом ISO (відповідає `PartialEq` / `==`). |

### Попередньо визначені фабрики ISO 4217 {#predefined-iso-4217-factories}

Усі 25 фабричних функцій без аргументів повертають значення `Currency` і реекспортуються в `core.money`:

| Розмінні одиниці | Конструктори |
| --- | --- |
| `0` (без дробової одиниці) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (центи / стандарт) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (філси / міліми) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` приватно зберігає суму `BigDecimal` і `Currency` та підтримує інваріант `money.amount().scale() == money.currency().minor_units()` у кожному конструкторі й операції. Використання `BigDecimal` замість 64-бітного `Decimal` фіксованої ширини запобігає тихому переповненню на великих балансах або високоточних проміжних добутках.

### Конструктори та методи доступу {#constructors-and-accessors}

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Обгорнути наявний `BigDecimal`. Відхиляє будь-яку невідповідність масштабу з `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Сконструювати точну суму зі знакової цілої кількості розмінних одиниць. Відхиляє масштаби поза межами `0..=1024` у `BigDecimal` через `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Сконструювати нульову суму з масштабом `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Позичити точну базову суму `BigDecimal`. |
| `currency` | `fn currency(&self) -> &Currency` | Позичити прикріплений дескриптор `Currency`. |

### Предикати, операції зі знаком і відображення {#predicates-sign-operations-and-rendering}

Ці операції ніколи не зазнають невдачі та зберігають валюту й масштаб:

| Метод | Сигнатура | Опис |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` тоді й лише тоді, коли сума дорівнює нулю. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` тоді й лише тоді, коли сума строго менша за нуль. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` тоді й лише тоді, коли сума строго більша за нуль. |
| `abs` | `fn abs(&self) -> Money` | Повернути невід’ємну величину в тій самій валюті. |
| `neg` | `fn neg(&self) -> Money` | Повернути суму з протилежним знаком у тій самій валюті. |
| `to_text` | `fn to_text(&self) -> Text` | Відформатувати як `"<amount> <ISO_CODE>"` (наприклад, `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), зберігаючи кінцеві дробові нулі. |

### Арифметика та справедливий поділ {#arithmetic-and-fair-splitting}

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Точна сума `self + other`. Завершується помилкою `CurrencyMismatch` або `ScaleMismatch`, якщо валюти не збігаються. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Точна різниця `self - other`. Той самий контракт узгодженості валют, що й у `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Помножити на безрозмірний скаляр `BigDecimal` і округлити назад до `currency.minor_units()` із використанням `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Поділити на безрозмірний скаляр `BigDecimal`, округливши до `currency.minor_units()`. Нульовий дільник дає `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Розбити на `n` часток, точна сума яких дорівнює `self`. Недодатне `n` дає `MoneyError.InvalidSplit`. |

### Порівняння {#comparisons}

Усі операції порівняння перевіряють узгодженість валют і повертають `Result`, тож міжвалютні порівняння ніколи не впорядковуються мовчки:

| Метод | Сигнатура | Опис |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Тристороннє порівняння (`Less`, `Equal`, `Greater`) у межах однієї валюти. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Перевірка рівності (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Строго менше. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Строго більше. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Менше або дорівнює. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Більше або дорівнює. |

## Справедливий поділ залишку {#fair-remainder-splitting}

`split(n)` перетворює суму на її знакову цілу кількість розмінних одиниць $M$, обчислює частку $q = M / n$ і залишок $r = M \bmod n$ через усічене ділення та розподіляє $|r|$ залишкових розмінних одиниць по одній на частку між першими $|r|$ елементами:

- Для додатних сум перші $r$ часток отримують $q + 1$ розмінних одиниць, а решта $n - r$ часток — $q$.
- Для від’ємних сум перші $|r|$ часток отримують $q - 1$ розмінних одиниць (на одну одиницю далі від нуля), а решта $n - |r|$ часток — $q$.

Сума повернутих часток завжди тотожно дорівнює вихідному значенню `Money`, без жодного дрейфу округлення.

## Таксономія помилок {#error-taxonomy}

`MoneyError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`:

| Варіант | Публічні поля | Коли повертається |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` або будь-яке порівняння отримує операнди з різними кодами валют ISO. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` отримує `BigDecimal`, масштаб якого відрізняється від `currency.minor_units()`, або два операнди мають спільний код ISO, але різні власні `minor_units`. |
| `DivByZero` | *(немає)* | `div_scalar` отримує нульовий `divisor`. |
| `InvalidSplit` | `reason: Text` | `split(n)` отримує `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Базова операція `BigDecimal` зазнає невдачі (наприклад, `BigDecimalError.ScaleOutOfRange` для власної валюти поза `0..=1024`). |

:::note{title="Рівність для MoneyError.Underlying"}
Хоча `BigDecimalError` реалізує `PartialEq` і `Eq`, реалізація `PartialEq` для `MoneyError` наразі порівнює будь-які два варіанти `MoneyError.Underlying` як рівні без перевірки обгорнутого навантаження `source`. Використовуйте зіставлення зі зразком над `MoneyError.Underlying { source }` безпосередньо (і порівнюйте значення `source` за допомогою `==`), коли потрібно розрізнити причини `BigDecimalError`.
:::

## Безпека, точність і семантика пам’яті {#safety-precision-and-memory-semantics}

- **Необмежена точність:** `Money` зберігає `BigDecimal` на основі `BigInt`, а не 64-бітне ціле фіксованої ширини. Великі казначейські суми та високоточні скалярні добутки ніколи не переповнюються тихо і не втрачають значущих цифр. При переході з малими сумами до арифметики фіксованої ширини на гарячому шляху перевіряйте `money.amount().try_to_decimal()`.
- **Інваріант масштабу:** Кожен конструктор і кожна операція `Money` гарантують `money.amount().scale() == money.currency().minor_units()`. І `mul_scalar`, і `div_scalar` вимагають явного `RoundingMode` (`HalfEven`, `HalfUp`, `HalfDown` або `Truncate`), тож політика округлення завжди видима в точці виклику.
- **Інспектування без копіювання:** `amount()`, `currency()` і `Currency.code()` повертають перевірені CBGR запозичення (`&BigDecimal`, `&Currency`, `&Text`) без клонування базових буферів. Клонування `Currency` лише збільшує лічильник посилань на його `Text`-коді.

### Явна конвертація валют і обробка помилок {#explicit-currency-conversion-and-error-handling}

Оскільки `add`, `sub` і порівняння відхиляють невідповідні валюти, міжвалютна конвертація виконується явно за допомогою курсу обміну, наданого викликачем:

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

## Підводні камені та поточні обмеження {#pitfalls-and-current-limitations}

:::warning{title="Міжвалютні перевірки та перевірки власного масштабу"}
`Currency.eq` (і `==`) порівнює лише коди ISO, тоді як операції `Money` перевіряють **і** код ISO, **і** `minor_units()`. Два власні дескриптори на кшталт `Currency.new("USD", 2)` і `Currency.new("USD", 4)` порівнюються як рівні значення `Currency`, проте додавання значень `Money`, створених із них, повертає `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Реалізації протоколів для `Money`:** `Money` наразі не реалізує `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` або `Debug`. Використовуйте `a.eq(&b)?`, `a.compare(&b)?` і `a.to_text()` замість `==`, `<` або прямої інтерполяції у форматування.
- **Немає вбудованої конвертації FX:** Міжвалютна арифметика завжди відхиляється. Щоб конвертувати валюти, помножте на явний обмінний курс `BigDecimal` і сконструюйте нове значення `Money` у цільовій валюті з її масштабом розмінних одиниць.
- **Немає пошуку ISO 4217 під час виконання або локалізованого форматування:** Існують лише 25 попередньо визначених конструкторів і `Currency.new`; `to_text()` завжди формує `"<amount> <ISO_CODE>"` без символів валют чи групування за локаллю.

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Лише кореневі реекспорти. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — попередньо визначені фабрики ISO 4217, `Currency.new`, `Currency.eq` і закони властивостей проходять під інтерпретатором. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — покриває алгебраїчний тип `MoneyError`; покриття арифметики `Money` залежить від стабілізації `BigDecimal`. |

## Див. також {#see-also}

- [Десяткова арифметика та точні перетворення](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` і `RoundingMode`.
- [Обробка тексту](./text.md) — примітиви форматування та розбору `Text`.
