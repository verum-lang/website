---
sidebar_position: 18
title: "Money — денежные значения с учётом валюты"
description: "Дескрипторы валют ISO 4217 Currency и значения Money на основе BigDecimal с проверяемой по валюте арифметикой, явным округлением и делением с сохранением остатка."
status: partial
status_detail: "Наборы core-tests/money/currency и core-tests/money/money имеют покрытие в интерпретаторе для дескрипторов валют ISO 4217 Currency, АТД MoneyError, а также конструкторов Money на основе BigDecimal, проверяемой по валюте арифметики, явного округления, разделения с сохранением остатка, сравнений и форматирования ISO; паритет нативного AOT требует отдельной валидации."
slug: "/ru/docs/stdlib/money"
locale: "ru"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — денежные значения с учётом валюты {#core-money-currency-aware-monetary-values}

`core.money` предоставляет точную финансовую арифметику с тегированием валюты
на уровне **Кольца 5 (`domain`)**. Каждое значение `Money` связывает сумму
произвольной точности типа `BigDecimal` с дескриптором валюты ISO 4217
`Currency`, гарантируя, что десятичный масштаб всегда совпадает с точностью
минорной единицы валюты (например, `2` десятичных знака для `USD`, `0` для `JPY`
и `3` для `BHD`).

Монтируйте типы и предопределённые конструкторы валют непосредственно из корня
модуля (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) либо из
определяющих подмодулей `core.money.currency` и `core.money.money`.

## Выбор денежного или числового API {#choosing-a-monetary-or-numeric-api}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Точные суммы в главной книге, цены, счета и балансы с проверкой валюты и масштаба минорных единиц | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (реэкспортирован в `core.money`) |
| Метаданные валют ISO 4217 и 25 предопределённых фабрик с нулевой, двух- и трёхзначной точностью | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()` и др. | `core.money.currency` (реэкспортирован в `core.money`) |
| Масштабирование по налогам и ставкам с явным округлением и разделение счетов с сохранением остатка | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Безразмерные курсы, проценты, базисные пункты и промежуточные формулы произвольной точности | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Нефинансовые научные или геометрические вычисления с плавающей точкой | `Float` / `Float32` | `core.base` / `core.math` |

## Быстрый старт {#quick-start}

Этот пример вычисляет промежуточную сумму счёта, применяет налог с продаж
8,25% с банковским округлением (`RoundingMode.HalfEven`) и распределяет
итоговую сумму между тремя плательщиками без потери или появления лишнего
цента:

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

    // 108.25 USD = 10825 центов = 3 * 3608 + 1 цент остатка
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

## Структура модуля {#module-layout}

| Модуль | Экспорты |
| --- | --- |
| `core.money` | Корневые реэкспорты `Currency`, всех 25 предопределённых фабрик валют ISO 4217, `Money` и `MoneyError`. |
| `core.money.currency` | Тип дескриптора `Currency`, собственные методы, реализации протоколов и 25 предопределённых фабрик валют. |
| `core.money.money` | Тип-значение `Money`, конструкторы, предикаты, арифметика, справедливое разделение, сравнения, отображение и `MoneyError`. |

## `Currency` {#currency}

`Currency` хранит код валюты и десятичную точность её минорной единицы в
приватных полях. Клонирование обходится дёшево, поскольку `Text` использует
подсчёт ссылок. `Currency` реализует `Clone`, `Display` (выводит только код
ISO, например `"USD"`), `Debug`, `PartialEq` и `Eq`.

| Метод | Сигнатура | Описание |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Конструирует пользовательский дескриптор валюты. Ответственность за корректность кода ISO и точности минорных единиц лежит на вызывающей стороне. |
| `code` | `fn code(&self) -> &Text` | Заимствует код валюты ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Возвращает десятичную точность (количество дробных разрядов в одной минорной единице). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Сравнивает две валюты только по коду ISO (соответствует `PartialEq` / `==`). |

### Предопределённые фабрики ISO 4217 {#predefined-iso-4217-factories}

Все 25 фабричных функций без аргументов возвращают значение `Currency` и
реэкспортируются из `core.money`:

| Дробные единицы | Конструкторы |
| --- | --- |
| `0` (без дробной единицы) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (центы / стандартные) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (филсы / миллимы) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` хранит сумму `BigDecimal` и дескриптор `Currency` в приватных полях и
сохраняет инвариант `money.amount().scale() == money.currency().minor_units()`
при любом конструировании и операции. Использование `BigDecimal` вместо
64-битного `Decimal` фиксированной разрядности предотвращает тихое переполнение
на крупных балансах и высокоточных промежуточных произведениях.

### Конструкторы и методы доступа {#constructors-and-accessors}

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Оборачивает существующий `BigDecimal`. Отклоняет любое несовпадение масштаба с ошибкой `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Конструирует точную сумму из знакового целого числа минорных единиц. Отклоняет масштабы вне диапазона `0..=1024` типа `BigDecimal` через `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Конструирует нулевую сумму в масштабе `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Заимствует точную нижележащую сумму `BigDecimal`. |
| `currency` | `fn currency(&self) -> &Currency` | Заимствует прикреплённый дескриптор `Currency`. |

### Предикаты, знаковые операции и отображение {#predicates-sign-operations-and-rendering}

Эти операции никогда не завершаются ошибкой и сохраняют валюту и масштаб:

| Метод | Сигнатура | Описание |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` тогда и только тогда, когда сумма равна нулю. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` тогда и только тогда, когда сумма строго меньше нуля. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` тогда и только тогда, когда сумма строго больше нуля. |
| `abs` | `fn abs(&self) -> Money` | Возвращает неотрицательный модуль в той же валюте. |
| `neg` | `fn neg(&self) -> Money` | Возвращает сумму с противоположным знаком в той же валюте. |
| `to_text` | `fn to_text(&self) -> Text` | Форматирует как `"<amount> <ISO_CODE>"` (например, `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), сохраняя хвостовые дробные нули. |

### Арифметика и справедливое разделение {#arithmetic-and-fair-splitting}

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Точная сумма `self + other`. Завершается с `CurrencyMismatch` или `ScaleMismatch`, если валюты не совпадают. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Точная разность `self - other`. Тот же контракт совпадения валют, что и у `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Умножает на безразмерный скаляр `BigDecimal` и округляет обратно до `currency.minor_units()` с использованием `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Делит на безразмерный скаляр `BigDecimal`, округляя до `currency.minor_units()`. Нулевой делитель даёт `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Разделяет на `n` долей, чья точная сумма равна `self`. Неположительное `n` даёт `MoneyError.InvalidSplit`. |

### Сравнения {#comparisons}

Все операции сравнения проверяют совпадение валют и возвращают `Result`,
поэтому значения в разных валютах никогда не упорядочиваются молча:

| Метод | Сигнатура | Описание |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Трёхзначное сравнение (`Less`, `Equal`, `Greater`) в пределах одной валюты. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Проверка равенства (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Строго меньше. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Строго больше. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Меньше или равно. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Больше или равно. |

## Справедливое разделение остатка {#fair-remainder-splitting}

`split(n)` переводит сумму в знаковое целое количество минорных единиц $M$,
вычисляет частное $q = M / n$ и остаток $r = M \bmod n$ усечённым делением и
распределяет $|r|$ оставшихся минорных единиц по одной на долю среди первых
$|r|$ элементов:

- Для положительных сумм первые $r$ долей получают $q + 1$ минорных единиц, а
  оставшиеся $n - r$ долей получают $q$.
- Для отрицательных сумм первые $|r|$ долей получают $q - 1$ минорных единиц
  (на одну единицу дальше от нуля), а оставшиеся $n - |r|$ долей получают $q$.

Сумма возвращённых долей всегда тождественно равна исходному значению `Money`
без какого-либо дрейфа округления.

## Таксономия ошибок {#error-taxonomy}

`MoneyError` реализует `Display`, `Debug`, `PartialEq` и `Eq`:

| Вариант | Публичные поля | Когда возвращается |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` или любое сравнение получает операнды с разными кодами валют ISO. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` получает `BigDecimal`, масштаб которого отличается от `currency.minor_units()`, либо два операнда имеют одинаковый код ISO, но разные пользовательские `minor_units`. |
| `DivByZero` | *(нет)* | `div_scalar` получает нулевой `divisor`. |
| `InvalidSplit` | `reason: Text` | `split(n)` получает `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Отказывает нижележащая операция `BigDecimal` (например, `BigDecimalError.ScaleOutOfRange` для пользовательской валюты вне `0..=1024`). |

:::note{title="Равенство для MoneyError.Underlying"}
Хотя `BigDecimalError` реализует `PartialEq` и `Eq`, реализация `PartialEq` для
`MoneyError` в настоящее время считает любые два варианта
`MoneyError.Underlying` равными без проверки обёрнутой полезной нагрузки
`source`. Выполняйте сопоставление с образцом по
`MoneyError.Underlying { source }` напрямую (и сравнивайте значения `source`
через `==`), когда нужно различать причины `BigDecimalError`.
:::

## Безопасность, точность и семантика памяти {#safety-precision-and-memory-semantics}

- **Неограниченная точность:** `Money` хранит `BigDecimal` на базе `BigInt`, а
  не 64-битное целое фиксированной разрядности. Крупные казначейские суммы и
  высокоточные скалярные произведения никогда не переполняются молча и не
  теряют значащих цифр. При передаче небольших сумм в арифметику
  фиксированной разрядности на горячем пути используйте
  `money.amount().try_to_decimal()`.
- **Инвариант масштаба:** каждый конструктор и операция `Money` гарантируют
  `money.amount().scale() == money.currency().minor_units()`. Как
  `mul_scalar`, так и `div_scalar` требуют явного `RoundingMode` (`HalfEven`,
  `HalfUp`, `HalfDown` или `Truncate`), поэтому политика округления всегда
  видна в точке вызова.
- **Инспекция без копирования:** `amount()`, `currency()` и `Currency.code()`
  возвращают заимствования с проверкой CBGR (`&BigDecimal`, `&Currency`,
  `&Text`) без клонирования базовых буферов. Клонирование `Currency` лишь
  увеличивает счётчик ссылок у её строки `Text`.

### Явная конвертация валют и обработка ошибок {#explicit-currency-conversion-and-error-handling}

Поскольку `add`, `sub` и сравнения отклоняют несовпадающие валюты, конвертация
между валютами выполняется явно с использованием обменного курса, заданного
вызывающей стороной:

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

## Подводные камни и текущие ограничения {#pitfalls-and-current-limitations}

:::warning{title="Кросс-валютные проверки и проверки пользовательского масштаба"}
`Currency.eq` (и `==`) сравнивает только коды ISO, тогда как операции `Money`
проверяют **как** код ISO, так и `minor_units()`. Два пользовательских
дескриптора, например `Currency.new("USD", 2)` и `Currency.new("USD", 4)`,
считаются равными как значения `Currency`, однако сложение построенных из них
значений `Money` возвращает `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Реализации протоколов для `Money`:** `Money` в настоящее время не
  реализует `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` или `Debug`.
  Используйте `a.eq(&b)?`, `a.compare(&b)?` и `a.to_text()` вместо `==`, `<`
  или прямой интерполяции в форматах.
- **Отсутствие встроенной FX-конвертации:** кросс-валютная арифметика всегда
  отклоняется. Для конвертации валют умножьте на явный обменный курс
  `BigDecimal` и сконструируйте новое значение `Money` в целевой валюте с её
  масштабом минорных единиц.
- **Отсутствие таблицы ISO 4217 времени выполнения или локализованного
  форматирования:** существуют только 25 предопределённых конструкторов и
  `Currency.new`; `to_text()` всегда выводит `"<amount> <ISO_CODE>"` без
  символов валют и группировки разрядов по локали.

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Только корневые реэкспорты. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — предопределённые фабрики ISO 4217, `Currency.new`, `Currency.eq` и законы свойств проходят под интерпретатором. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — покрывает АТД `MoneyError`; покрытие арифметики `Money` зависит от стабилизации `BigDecimal`. |

## См. также {#see-also}

- [Десятичная арифметика и точные преобразования](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` и `RoundingMode`.
- [Обработка текста](./text.md) — `Text`, форматирование и примитивы разбора.
