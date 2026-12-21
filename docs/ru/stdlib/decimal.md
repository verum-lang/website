---
sidebar_position: 17
title: "core.text.numeric.decimal — десятичная арифметика фиксированной точности"
description: "Базовый тип Decimal фиксированной точности для денежных расчётов, финансов и числовых нагрузок без потери точности. Разбор / форматирование / сложение / вычитание / умножение / деление / сравнение с банковским округлением."
status: partial
slug: "/ru/docs/stdlib/decimal"
locale: "ru"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` — базовый тип стандартной библиотеки для задач, в которых
двоичное число с плавающей точкой (`Float = f64`) непригодно: денежные суммы,
финансовые расчёты, показания научных приборов и привязка параметров
PostgreSQL `NUMERIC`. Значения представляются точно как

```text
value = coefficient × 10^(-scale)
```

Реализация выполнена **полностью в стандартной библиотеке** — без новых
узлов AST и без новых интринсиков компилятора. Каждая операция проверяется на
переполнение и возвращает конкретный вариант `DecimalError`, если
представление не способно вместить результат.

## Когда использовать Decimal {#when-to-use-decimal}

| Нагрузка | Тип | Причина |
|---|---|---|
| Деньги (USD, EUR, JPY, …) | `Decimal` | Округление чисел с плавающей точкой при масштабировании приводит к реальным финансовым потерям. |
| Привязка параметров PG `NUMERIC` | `Decimal` | Двоичное кодирование теперь выполняется через `encode_numeric_from_decimal`. |
| Научные измерения с известным масштабом | `Decimal` | Точное сохранение разрешающей способности прибора. |
| Статистика, быстрые циклы, ML | `Float` | `Decimal` медленнее на одну операцию; используйте его только там, где этого требует точность. |
| Субнаносекундные метки времени | `Int` нс | Время не должно округляться. |

## Интерфейс типов {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // знаковое i64; знак значения совпадает со знаком коэффициента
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
      HalfEven    // банковское округление (по умолчанию в IEEE 754; устраняет смещение +0.5)
    | HalfUp      // половины от нуля
    | HalfDown    // половины к нулю
    | Truncate;   // безусловное отбрасывание к нулю
```

`MAX_SCALE = 18` — наибольший масштаб, при котором в коэффициент `i64`
помещается хотя бы одна значащая цифра. Попытка создания значения за этим
пределом возвращает `ScaleOutOfRange { scale }`.

## Конструкторы {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` и `one` каноничны: `(coefficient: 0, scale: 0)` и
`(coefficient: 1, scale: 0)`. `from_int` не может завершиться ошибкой.
`from_parts` отклоняет `scale ∉ [0, 18]`.

## Точные компоненты и преобразования {#exact-components-and-conversions}

`coefficient()` возвращает знаковое целое число, а `scale()` — число знаков после запятой, включая замыкающие нули. Например, компоненты `-12.340` — это `-12340` и `3`. Оба метода заимствуют десятичное число. Фиксированный `Decimal` возвращает коэффициент типа `Int`, а `BigDecimal` возвращает разделяемую ссылку `&BigInt`.

`BigDecimal.from_decimal(&value)` сохраняет оба компонента. В обратном направлении `try_to_decimal()` возвращает `Maybe.Some`, когда коэффициент помещается в `Int`, а масштаб лежит в диапазоне `0..=18`. Для большего коэффициента или масштаба, включая ноль с масштабом 19, возвращается `Maybe.None`. `Rational.from_decimal` и `Rational.from_bigdecimal` точно конструируют несократимую дробь. Например, `-12.340` даёт `-617/50`.

## Предикаты {#predicates}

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

`add` / `sub` выравнивают масштабы через 19-элементную таблицу `POW10`, затем
складывают или вычитают коэффициенты с помощью `checked_add` /
`checked_sub`. `mul` использует промежуточный тип `i128` для произведения
коэффициентов перед обратным сужением.

`div` выполняет классическое деление уголком над коэффициентами `i64`,
делая `precision + 1` шагов деления (+1 — цифра округления), отслеживает
бит прилипания (sticky bit) по остатку после цикла и применяет политику
округления к паре `(round_digit, sticky)`. Деление **учитывает знак**:
`(-7) / 2` в режиме `HalfEven` даёт `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Семантика режимов округления {#rounding-mode-semantics}

Для канонического пограничного случая `5/2 = 2.5`:

| Режим | Результат | Примечания |
|---|---|---|
| `HalfEven` | `2` | последняя представимая цифра чётная (2 чётное, 3 нечётное → 2) |
| `HalfUp` | `3` | округляет половины от нуля |
| `HalfDown` | `2` | округляет половины к нулю |
| `Truncate` | `2` | отбрасывает цифру округления |

`HalfEven` используется по умолчанию в `div_round`, поскольку устраняет
систематическое смещение `+0.5`, которое вносит обычное `HalfUp` на большом
количестве операций.

## Сравнение {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` имеет быстрый путь по знаку: различающиеся знаки определяют
порядок без обращения к коэффициентам. Значения одного знака выравнивают
масштабы и напрямую сравнивают коэффициенты. В вырожденном случае, когда
само выравнивание масштабов привело бы к переполнению, `compare` переходит к
сравнению текстовых представлений — медленнее, но всегда корректно.

## Разбор и строковое представление {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` принимает каноническую десятичную грамматику:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Экспоненциальная запись в настоящее время не принимается `parse_decimal`.
Замыкающие нули в дробной части **сохраняются**: `parse_decimal("1.50")`
даёт `(coefficient: 150, scale: 2)`, а `to_text` возвращает `"1.50"`.

`to_text` побайтово точен относительно канонического текстового формата.
Свойство обратимости (round-trip):
`parse_decimal(d.to_text()) = Ok(d)` для каждого корректного `Decimal d`.

## Интеграция с типом `NUMERIC` в PostgreSQL {#integration-with-postgresql-numeric}

Сетевой кодек PostgreSQL в `core.db.postgres.codec` предоставляет три
кодировщика, которые работают через `Decimal`:

```verum
// Быстрый путь для целых чисел (без аллокации Decimal).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Кодировщик на базе Decimal (нецелые значения).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Удобная обёртка: Text → Decimal → кодирование.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Каждая привязка параметров `NUMERIC` использует двоичный сетевой путь с полным
сохранением точности на стороне PostgreSQL.

## Текущие границы {#v0-boundaries-and-v1-follow-ups}

| Область | Текущее поведение | Примечания |
|---|---|---|
| Точность коэффициента | `Int` (i64, ~18 значащих цифр) | Коэффициенты `BigInt` произвольной точности не реализованы |
| Диапазон масштаба | `[0, 18]` | Ограничен диапазоном 64-битного коэффициента |
| Разбор научной нотации | Не поддерживается | Используйте десятичную запись (например, `"1500"` вместо `"1.5e3"`) |
| Квадратный корень, трансцендентные функции | Не поддерживается | Требуется промежуточное представление повышенной точности |
| Деление | Поддерживается (по умолчанию `RoundingMode.HalfEven`) | Явные режимы округления через `div_rounded` |
| Банковское округление | Поддерживается (`RoundingMode.HalfEven`) | Режим округления полуцелых по умолчанию |

## Тестирование {#testing}

Исчерпывающий набор функциональных тестов расположен в
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Он проверяет:

- Все конструкторы и все ветви ошибок.
- Выравнивание масштабов и обнаружение переполнения в `add` / `sub` / `mul`.
- Все четыре режима округления на каноническом пограничном случае `5/2`.
- Распространение знака, включая насыщение `i64::MIN`.
- Обратимость разбора и форматирования, включая сохранение замыкающих нулей.

## Перекрёстные ссылки {#cross-references}

- [Сетевой кодек PostgreSQL](./database-postgres.md) — основной потребитель в V1.
- [`stdlib/text`](./text.md) — утилиты разбора текста.
- [`stdlib/math`](./math.md) — аналоги для чисел с плавающей точкой.
