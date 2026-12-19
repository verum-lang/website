---
sidebar_position: 17
title: "core.text.numeric.decimal — десяткова арифметика фіксованої точності"
description: "Базовий тип фіксованої точності Decimal для грошових, фінансових і точних числових навантажень. Розбір / форматування / додавання / віднімання / множення / ділення / порівняння із семантикою банківського округлення."
status: undocumented
slug: "/uk/docs/stdlib/decimal"
locale: "uk"
canonicalId: "stdlib/decimal"
canonicalSha256: "ee5e03876dc8249d"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` — базовий тип стандартної бібліотеки для сценаріїв, де
двійкові числа з рухомою комою (`Float = f64`) непридатні: грошові суми,
фінансові обчислення, покази наукових приладів і прив'язка параметрів
PostgreSQL `NUMERIC`. Значення подаються точно як

```text
value = coefficient × 10^(-scale)
```

Реалізація — **чистий stdlib**: без нових вузлів AST і без нових
інтринсиків компілятора. Кожна операція перевіряється на переповнення
і повертає точний варіант `DecimalError`, коли подання не може вмістити
результат.

## Коли використовувати Decimal {#when-to-use-decimal}

| Навантаження                           | Використовуйте | Причина |
|----------------------------------------|----------------|---------|
| Гроші (USD, EUR, JPY, …)               | `Decimal`      | Округлення `Float` призводить до реальних фінансових втрат на масштабі. |
| Прив'язка параметрів PG `NUMERIC`      | `Decimal`      | Двійкове кодування тепер працює через `encode_numeric_from_decimal`. |
| Наукові вимірювання з відомим масштабом| `Decimal`      | Точне збереження роздільної здатності приладу. |
| Статистика, швидкі цикли, ML           | `Float`        | `Decimal` повільніший на операцію; звертайтеся до нього лише тоді, коли цього вимагає точність. |
| Субнаносекундні мітки часу             | `Int` нс       | Час не повинен округлюватися. |

## Поверхня типів {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // знакове i64; знак значення відповідає знаку коефіцієнта
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // банківське округлення (стандарт IEEE 754; усуває зміщення +0.5)
    | HalfUp      // половини від нуля
    | HalfDown    // половини до нуля
    | Truncate;   // безумовне відкидання до нуля
```

`MAX_SCALE = 18` — найбільший масштаб, що вміщується у коефіцієнт `i64`
щонайменше з однією значущою цифрою. Конструювання поза цим діапазоном
повертає `ScaleOutOfRange { scale }`.

## Конструктори {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` та `one` канонічні: `(coefficient: 0, scale: 0)` та
`(coefficient: 1, scale: 0)`. `from_int` не може зазнати невдачі.
`from_parts` відхиляє `scale ∉ [0, 18]`.

## Точні компоненти та перетворення {#exact-components-and-conversions}

`coefficient()` повертає знакове ціле число, а `scale()` повертає кількість
десяткових знаків, включно з кінцевими нулями. Наприклад, компонентами
`-12.340` є `-12340` та `3`. Обидва методи запозичують десяткове число.
Фіксований `Decimal` повертає коефіцієнт типу `Int`, а `BigDecimal` повертає
спільне посилання `&BigInt`.

`BigDecimal.from_decimal(&value)` зберігає обидва компоненти. У зворотному
напрямку `try_to_decimal()` повертає `Maybe.Some`, коли коефіцієнт вміщується
в `Int`, а масштаб лежить у `0..=18`. Він повертає `Maybe.None` для більшого
коефіцієнта або масштабу, включно з нулем із масштабом 19. `Rational.from_decimal`
і `Rational.from_bigdecimal` точно конструюють нескоротний дріб. Наприклад,
`-12.340` дає `-617/50`.

## Предикати {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Арифметика {#arithmetic}

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add` / `sub` вирівнюють масштаби через таблицю `POW10` із 19 записів,
а потім додають або віднімають коефіцієнти за допомогою `checked_add` /
`checked_sub`. `mul` використовує проміжний `i128` для добутку
коефіцієнтів перед повторним звуженням.

`div` виконує класичне ділення в стовпчик над коефіцієнтами `i64`,
проходячи `precision + 1` кроків ділення (+1 — це цифра округлення),
відстежує липкий біт крізь залишок після циклу і застосовує політику
округлення до кортежу `(round_digit, sticky)`. Ділення **враховує знак**:
`(-7) / 2` у режимі HalfEven дає `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Семантика режимів округлення {#rounding-mode-semantics}

Для канонічної половини `5/2 = 2.5`:

| Режим       | Результат | Примітки |
|-------------|-----------|----------|
| `HalfEven`  | `2`       | остання подавана цифра парна (2 парне, 3 непарне → 2) |
| `HalfUp`    | `3`       | округлює половини від нуля |
| `HalfDown`  | `2`       | округлює половини до нуля |
| `Truncate`  | `2`       | відкидає цифру округлення |

`HalfEven` є режимом за замовчуванням для `div_round`, оскільки він усуває
систематичне зміщення +0.5, яке просте `HalfUp` накопичує протягом багатьох
операцій.

## Порівняння {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` має швидкий шлях за знаком: різні знаки визначають порядок,
не торкаючись коефіцієнтів. Значення одного знака вирівнюють масштаби
й порівнюють коефіцієнти напряму. У виродженому випадку, коли саме
вирівнювання масштабу спричинило б переповнення, `compare` переходить до
порівняння відформатованих текстів — повільно, але завжди правильно.

## Розбір і форматування {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` приймає канонічну десяткову граматику:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Наукової нотації у V0 немає — розбір експоненційної форми заплановано на V1.
Кінцеві нулі у дробовій частині **зберігаються**: `parse_decimal("1.50")`
створює `(coefficient: 150, scale: 2)`, а `to_text` видає `"1.50"`.

`to_text` є побайтово точним щодо канонічного текстового формату.
Властивість зворотного перетворення:
`parse_decimal(d.to_text()) = Ok(d)` для кожного коректного `Decimal d`.

## Інтеграція з PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

Мережевий кодек PG у `core.db.postgres.codec` надає два кодувальники,
що обидва працюють через `Decimal`:

```verum
// Швидкий шлях для цілих (без виділення Decimal, V0).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Кодувальник на базі Decimal (V1; нецілі значення).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Зручна обгортка: Text → Decimal → encode.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

До V1 прив'язка нецілих параметрів NUMERIC відступала до режиму `FmtText`.
Після V1 кожна прив'язка NUMERIC іде двійковим шляхом із повною точністю
на боці PG.

## Межі V0 та подальші плани V1 {#v0-boundaries-and-v1-follow-ups}

| Поверхня                      | V0                              | План V1 |
|-------------------------------|---------------------------------|---------|
| Точність коефіцієнта          | `Int` (i64, ~18 значущих цифр)  | Коефіцієнт `BigInt` |
| Діапазон масштабу             | `[0, 18]`                       | Відстежується разом із `BigInt` |
| Розбір наукової нотації       | **поза межами**                 | `1.5e3` → `Decimal` |
| Квадратний корінь, трансцендентні | **поза межами**              | Потрібен проміжний тип розширеної точності |
| Ділення                       | **реалізовано** (HalfEven за замовч.) | — |
| Банківське округлення         | **реалізовано** (`RoundingMode.HalfEven`) | — |

## Тестування {#testing}

Вичерпний функціональний тестовий набір міститься у
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Він перевіряє:

- Кожен конструктор і кожен шлях помилки.
- Вирівнювання масштабів при додаванні / відніманні / множенні та виявлення переповнення.
- Усі чотири режими округлення на канонічній половині `5/2`.
- Поширення знака, включно з насиченням `i64::MIN`.
- Точність циклічного розбору й форматування, включно зі збереженням кінцевих нулів.

## Перехресні посилання {#cross-references}

- [Мережевий кодек PostgreSQL](./database-postgres.md) — основний споживач у V1.
- [`stdlib/text`](./text.md) — утиліти розбору тексту.
- [`stdlib/math`](./math.md) — аналоги для чисел із рухомою комою.
