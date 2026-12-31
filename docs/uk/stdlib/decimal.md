---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational і Modular"
description: "Точна числова арифметика в стандартній бібліотеці: Decimal фіксованої точності, BigInt і BigDecimal довільної точності, канонічні дроби Rational та примітиви модульної теорії чисел."
status: partial
status_detail: "Відповідність в інтерпретаторі охоплює всі п’ять підмодулів: bigint, rational і modular стабільні; decimal і bigdecimal часткові (із регресійним покриттям в інтерпретаторі та нативному коді для bigdecimal)."
slug: "/uk/docs/stdlib/decimal"
locale: "uk"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — точна числова арифметика {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` — це родина точних числових типів Кільця 2 (`data` у
`core/rings.toml`) для навантажень, де двійкові числа з рухомою комою IEEE 754
(`Float`) вносять похибку подання. Усі п’ять підмодулів реалізовано чистою
мовою Verum без інтринсиків компілятора й без розширень AST, а їхні основні
елементи реекспортуються з `core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — десяткове число з 64-бітним
  коефіцієнтом фіксованої точності ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), без алокацій у купі.
- **`BigInt`** (`core.text.numeric.bigint`) — знакове ціле число довільної
  точності в поданні little-endian за основою $10^9$ із діленням за алгоритмом D
  Кнута та беззнаковою байтовою серіалізацією.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — десяткове число довільної
  точності на основі коефіцієнта `BigInt` ($0 \le \text{scale} \le 1024$), яке
  використовується для PostgreSQL `NUMERIC`, MySQL `DECIMAL` і `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — точні нескоротні дроби
  `numerator / denominator` над `BigInt`, де ділення ніколи не втрачає точності
  ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — примітиви теорії чисел над
  `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (алгоритм Тонеллі–Шенкса), тест Міллера–Рабіна `is_probable_prime` і
  Китайська теорема про залишки (`crt`, `crt2`).

## Вибір правильного числового типу {#choosing-the-right-numeric-type}

| Навантаження | Рекомендований тип | Причина |
|---|---|---|
| Швидкі точні десяткові в межах ~18 значущих цифр | `core.text.numeric.Decimal` | Безвиділювальний 64-бітний коефіцієнт `Int` із перевіркою переповнення та явним `RoundingMode` |
| Цілі числа довільної точності, великі лічильники, теорія чисел | `core.text.numeric.BigInt` | Необмежене знакове ціле число блоками за основою $10^9$ із `div_rem` і байтовим перетворенням |
| Високоточні десяткові, ланцюгові фінансові множники, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | Необмежений коефіцієнт `BigInt` із масштабом до `1024`; без проміжного переповнення коефіцієнта |
| Ділення без втрат, точні коефіцієнти звірки | `core.text.numeric.Rational` | Канонічний скорочений дріб `BigInt`; відкладайте округлення до моменту виводу через `to_bigdecimal` |
| Грошові суми з урахуванням валюти | [`core.money.Money`](./money.md) | Поєднує `BigDecimal` із `Currency` ISO 4217, забезпечуючи масштаб розмінних одиниць і відхиляючи змішування валют |
| Модульна арифметика, простота, КТЗ, квадратні корені за модулем | `core.text.numeric.modular` | Реалізації на чистому `BigInt` для `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Міллера–Рабіна |
| Беззнакові багатоточні байтові лімби RSA / відкритих ключів | `core.math.big_uint.BigUint` | Беззнакові лімби за основою $2^{32}$, оптимізовані для байтових розміщень RFC 8017 і модульного піднесення до степеня |
| Наукові цикли, тензори ML, статистика | `Float` | Апаратна пропускна здатність IEEE 754 `f64`, коли двійкове округлення прийнятне |
| Часові мітки, байтові зсуви, точні лічильники | `Int` | Точне 64-бітне ціле число без округлення й алокації в купі |

## Швидкий старт {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal фіксованої точності з банківським округленням
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Раціональна арифметика без втрат
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal довільної точності -> точний Rational -> округлений BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Модульна арифметика над BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Десяткові числа фіксованої точності (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` зберігає точне значення за основою 10 як
$\text{coefficient} \times 10^{-\text{scale}}$ у двох 64-бітних цілих числах.
Кожна операція перевіряє переповнення та межі масштабу й повертає
`Result<Decimal, DecimalError>`.

### Типи та константи {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // знакове 64-бітне ціле число; несе знак
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // банківське округлення (типове в IEEE 754; усуває зміщення +0.5)
    | HalfUp      // половини від нуля
    | HalfDown    // половини до нуля
    | Truncate;   // безумовне відсікання до нуля
```

- `Decimal` реалізує `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` та `Ord` (`Display` записує `to_text()`, `Debug` записує `Decimal(<value>)`, а рівність і впорядкування порівнюють числово через `compare`).
- `RoundingMode` реалізує `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` та `Eq`.
- `DecimalError` реалізує `Clone`, `Display`, `Debug`, `PartialEq` та `Eq`.

### Конструктори, компоненти та предикати {#constructors-components-and-predicates}

| Метод | Сигнатура | Примітки |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Канонічні `(0, 0)` та `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Безвідмовний `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Відхиляє `scale < 0` або `scale > 18` з `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Точний знаковий коефіцієнт і кількість дробових цифр (включно зі збереженими кінцевими нулями, напр. `-12.340` → `-12340` і `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Класифікація знака |
| `abs` / `neg` | `fn(&self) -> Decimal` | Модуль і зміна знака (зі збереженням масштабу) |

### Арифметика та округлення {#arithmetic-and-rounding}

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
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` і `sub` вирівнюють операнд із меншим масштабом через 19-елементну
  таблицю пошуку `10^k` та виконують перевірену 64-бітну арифметику,
  повертаючи `DecimalError.Overflow`, якщо вирівнювання або додавання виходить
  за межі 64-бітного знакового діапазону.
- `mul` підсумовує масштаби (відхиляючи `scale > 18` із `ScaleOutOfRange`) і
  перевіряє переповнення 64-бітного знакового множення (відхиляючи
  `Int64.MIN * k` для `k` поза `{0, 1}`).
- `div` вирівнює масштаби операндів, видобуває `precision + 1` цифр ділення
  стовпчиком із «липким» бітом (sticky bit) для будь-якого залишку та округлює
  відповідно до `mode`. Ділення враховує знак (`(-7) / 2` з `precision = 1`
  дає `-3.5`).
- `div_round` типово використовує `RoundingMode.HalfEven`; `div_trunc` обчислює
  цілочислову частку за `scale = 0` з `RoundingMode.Truncate`.

Для канонічної половини `5 / 2 = 2.5` при `precision = 0`:

| Режим | Результат | Правило розв’язання половини |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Округлює точні половини до парної кінцевої цифри (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Округлює половини від нуля |
| `RoundingMode.HalfDown` | `2` | Округлює половини до нуля (збільшує лише коли встановлено липкий біт) |
| `RoundingMode.Truncate` | `2` | Безумовно відкидає цифру округлення |

### Порівняння, розбір і форматування {#comparison-parsing-and-rendering}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare` використовує швидкий шлях за знаком для різних знаків і вирівнює
  масштаби для однакових знаків, переходячи до текстового порівняння, якщо
  саме вирівнювання масштабу спричинило б переповнення.
- `parse_decimal` допускає необов’язкові початкові/кінцеві пробільні символи
  ASCII (`' '`, `'\t'`, `'\n'`, `'\r'`), необов’язковий `+` або `-`, цілі цифри
  та необов’язкову `.` із дробовими цифрами. Вона приймає `Int64.MIN`,
  накопичуючи до від’ємної межі, зберігає кінцеві дробові нулі (`"1.50"` →
  `coefficient: 150, scale: 2`) та відхиляє експоненційний запис (`e`/`E`) із
  `ParseInvalidShape`.
- `to_text` забезпечує оборотність для кожного дійсного `Decimal`:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Цілі числа довільної точності (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` подає довільно великі знакові цілі числа як прапорець знака плюс
`List<Int>` у порядку little-endian із блоків за основою $10^9$
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Канонічні
інваріанти дотримуються на кожній публічній точці входу: жодних провідних
нульових блоків, кожен блок у межах `[0, 999_999_999]`, а нуль подається як
`sign = false`, `digits = []`.

### Типи та поверхня помилок {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true тоді й лише тоді, коли від’ємне; нуль завжди має sign = false
    public digits: List<Int>,  // блоки little-endian за основою 10^9
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` реалізує `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` та `Ord` (`Display` записує `to_text()`, `Debug` записує `BigInt(<value>)`, а рівність і впорядкування делегують до `compare`).
- `BigIntError` реалізує `Clone`, `Display`, `Debug`, `PartialEq` та `Eq`.

### Огляд API {#api-summary}

| Категорія | Сигнатури | Примітки |
|---|---|---|
| Конструктори | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` допускає початкові/кінцеві пробіли ASCII та необов’язковий `+`/`-`; відхиляє десяткові крапки й експоненти |
| Предикати та унарні | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` перевіряє лише найменш значущий блок ($10^9$ є парним) |
| Арифметика | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Шкільне множення `O(N·M)`; швидкий шлях для одного блока або алгоритм D Кнута для багатоблокового ділення. `div_rem` використовує конвенцію знака з усіченням до нуля (`rem` бере знак `self`) |
| Порівняння | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Швидкий шлях за знаком, потім порівняння кількості блоків і модуля |
| Скалярні й текстові перетворення | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` повертає `Maybe.Some(n)` тоді й лише тоді, коли значення вміщується в знаковий 64-бітний `Int` (включно з `Int64.MIN`) |
| Беззнакова байтова сумісність | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Оперує модулем (знак ігнорується); `0` кодується як порожній список; кодувальники з доповненням повертають порожній список, якщо `byte_length() > length` |

### Приклад {#example}

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## Десяткові числа довільної точності (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` поєднує коефіцієнт `BigInt` із цілочисловим масштабом до
`MAX_SCALE_BIG = 1024`. Він поділяє точну семантику та `RoundingMode` типу
`Decimal` без 64-бітної стелі коефіцієнта, усуваючи проміжне переповнення
коефіцієнта в ланцюгових фінансових обчисленнях або обчисленнях баз даних.

### Типи та константи {#types-and-constants-1}

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

Зверніть увагу, що `BigDecimalError` не має варіанта `Overflow`, оскільки
коефіцієнт `BigInt` необмежений; `mul` і `div` повертають `ScaleOutOfRange`
лише тоді, коли результуючий масштаб перевищує `MAX_SCALE_BIG`.

- `BigDecimal` реалізує `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` та `Ord` (`Display` записує `to_text()`, `Debug` записує `BigDecimal(<value>)`, а рівність і впорядкування порівнюють числово між масштабами через `compare`).
- `BigDecimalError` реалізує `Clone`, `Display`, `Debug`, `PartialEq` та `Eq`.

### Огляд API {#api-summary-1}

| Категорія | Сигнатури | Примітки |
|---|---|---|
| Конструктори | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` зберігає і коефіцієнт, і масштаб без втрат |
| Компоненти та предикати | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Позичає точний коефіцієнт `&BigInt` без звуження |
| Арифметика | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Усі повертають `Result<BigDecimal, BigDecimalError>`; `div` коректно обробляє знак точної частки навіть коли збережені цифри є нулями |
| Порівняння та перетворення | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` повертає `Maybe.Some` тоді й лише тоді, коли `coefficient` вміщується в `Int`, а `scale` належить `0..=18` (повертаючи `Maybe.None` для нуля з масштабом `19`) |

---

## Точні раціональні числа (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` подає точні раціональні числа як канонічні нескоротні дроби
`numerator / denominator` над `BigInt`:

- `denominator > 0` завжди (знак міститься в `numerator`).
- `gcd(|numerator|, denominator) == 1` після кожної операції.
- Нуль канонічно подається як `0 / 1`.

### Типи та поверхня помилок {#types-and-error-surface-1}

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational` реалізує `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` та `Ord` (`Display` записує `to_text()`, `Debug` записує `Rational(<value>)`, а рівність і впорядкування делегують до `compare`).
- `RationalError` реалізує `Clone`, `Display`, `Debug`, `PartialEq` та `Eq`.

### Огляд API {#api-summary-2}

| Категорія | Сигнатури | Примітки |
|---|---|---|
| Конструктори | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` приймає дробовий запис (`"3/4"`, `"-22/7"`), цілочисловий запис (`"-7"`) або десятковий запис (`"-12.340"` → `-617/50`); відхиляє `"x/0"` із `DenominatorIsZero` |
| Предикати та унарні | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` повертає помилку `DenominatorIsZero` для `0` |
| Точна арифметика | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Усі чотири операції точні й автоматично скорочуються через алгоритм Евкліда |
| Порівняння, вивід і округлення | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` виводить `"num"`, коли `denominator == 1`, інакше `"num/den"`; `to_bigdecimal` фіксує скінченний масштаб на межі |

### Точні міжтипові перетворення {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` зберігає точний
  коефіцієнт і масштаб.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` завершується успіхом тоді й
  лише тоді, коли коефіцієнт вміщується в `Int`, а `scale` належить `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` і
  `Rational.from_bigdecimal(&bd)` точно будують скорочений дріб (наприклад,
  `-12.340` стає `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` округлює
  точний дріб до запитаного десяткового масштабу.

---

## Модульна арифметика та теорія чисел (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` надає теоретико-числові алгоритми над `BigInt` із
використанням математичного евклідового зведення в `[0, m)` (невід’ємні лишки).

### Таксономія помилок {#error-taxonomy}

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError` реалізує `Clone`, `Display`, `Debug`, `PartialEq` та `Eq`.

### Функції {#functions}

| Функція | Сигнатура | Семантика та умови помилок |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Невід’ємний евклідів найбільший спільний дільник; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Невід’ємне найменше спільне кратне `\|a * b\| / gcd(a, b)`; повертає `0`, якщо будь-який операнд дорівнює `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Ітеративний розширений алгоритм Евкліда, що повертає `(g, s, t)` такі, що `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Піднесення до степеня $base^{exp} \bmod m$ методом квадратів і множень; `m == 1` дає `0`, `exp == 0` дає `1` (для `m > 1`); відхиляє `m == 0` (`ZeroModulus`) і `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Унікальне $x \in [0, m)$ з $a \cdot x \equiv 1 \pmod m$ через `ext_gcd`; відхиляє `m == 0` (`ZeroModulus`) або $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Модульний квадратний корінь Тонеллі–Шенкса ($x^2 \equiv a \pmod p$ для непарного простого `p`), із замкненим швидким шляхом для $p \equiv 3 \pmod 4$. Відхиляє $p < 3$ або парне `p` (`NotPrime`) і квадратичні нелишки за критерієм Ейлера (`NotQuadraticResidue`). Викликач повинен гарантувати простоту `p` |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Детермінований тест простоти Міллера–Рабіна над переданими викликачем свідками (свідки поза `[2, n - 2]` пропускаються). Використання `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` детерміноване для $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Конструктивна Китайська теорема про залишки, що повертає унікальне $x \in [0, \prod m_i)$; відхиляє невідповідність довжин (`LengthMismatch`), порожні списки (`EmptyInput`), нульовий модуль (`ZeroModulus`) або невзаємно прості модулі (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Зручна обгортка для двох модулів поверх `crt` |

### Приклад: КТЗ, алгоритм Тонеллі–Шенкса та тест Міллера–Рабіна {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Тотожність розширеного алгоритму Евкліда: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Китайська теорема про залишки: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Модульний квадратний корінь: r^2 ≡ 10 (mod 13) => r = 6 або 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Детермінована перевірка Міллера–Рабіна
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Реалізації стандартних протоколів {#standard-protocol-implementations}

Кожен числовий тип значень і тип помилки в `core.text.numeric` реалізує стандартні протоколи форматування, клонування та рівності (з `Ord` на всіх упорядкованих числових значеннях і `Copy` на стекових типах):

| Тип | Реалізовані протоколи | Примітки |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` порівнюють числово між масштабами через `compare`; `Display` записує `to_text()`, `Debug` записує `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` і `Debug` записують назву варіанта (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Спирається на `List<Int>` у купі (не `Copy`); `Display` записує `to_text()`, `Debug` записує `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Спирається на `BigInt` (не `Copy`); `PartialEq`/`Eq`/`Ord` порівнюють числово між масштабами через `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Спирається на `BigInt` (не `Copy`); `Display` записує `to_text()`, `Debug` записує `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурна рівність за варіантами та полями |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурна рівність за варіантами та полями |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурна рівність за варіантами та полями |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурна рівність за варіантами та полями |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурна рівність за варіантами та полями |

---

## Інтеграція з PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

Двійковий дротовий кодек PostgreSQL у `core.database.postgres.wire.codec`
зв’язує як `Decimal`, так і `BigDecimal` довільної точності безпосередньо з
дротовим форматом `NUMERIC` PostgreSQL за основою 10000:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Швидкий шлях для цілих чисел без алокацій:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Кодувальник Decimal фіксованої точності (делегує через BigDecimal до спільного кодувальника за основою 10000):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Кодувальник BigDecimal довільної точності (повний діапазон PostgreSQL NUMERIC):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Зручний текстовий кодувальник (розбирає через parse_bigdecimal, знімаючи 18-цифровий ліміт):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Двійковий дротовий декодувальник у BigDecimal (відхиляє PostgreSQL NaN і ±Infinity):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Поточні межі {#v0-boundaries-and-v1-follow-ups}

| Поверхня | Поточна поведінка | Примітки |
|---|---|---|
| Точність і масштаб `Decimal` | 64-бітний коефіцієнт `Int` (~18 значущих цифр), масштаб `0..=18` | Використовуйте `BigDecimal`, коли значення перевищують 64-бітний діапазон або масштаб `18` |
| Точність і масштаб `BigDecimal` | Необмежений коефіцієнт `BigInt`, масштаб `0..=1024` (`MAX_SCALE_BIG`) | Обмежує масштаб для запобігання неконтрольованому зростанню пам’яті в ланцюжках множень |
| Змішані операції `Decimal` / `BigDecimal` | Потрібне явне перетворення | Перетворюйте через `BigDecimal.from_decimal(&d)` або `bd.try_to_decimal()` |
| Ділення та округлення | Підтримується через `div(&other, precision, mode)`, `div_round` (`HalfEven`) і `div_trunc` | Доступно як для `Decimal`, так і для `BigDecimal`; `Rational.div` є точним |
| Розбір експоненційного запису | Не підтримується в `parse_decimal` / `parse_bigdecimal` | Подавайте стандартну десяткову форму (напр. `"1500"` замість `"1.5e3"`) |
| Квадратний корінь і трансцендентні функції | Не підтримуються для `Decimal` / `BigDecimal` | Модульний квадратний корінь (`mod_sqrt`) підтримується для `BigInt` за непарним простим модулем |
| Множення та байтова сумісність `BigInt` | Шкільне множення `O(N·M)`; перетворення основа $10^9$ ↔ основа 256 за `O(N^2)` | Використовуйте `core.math.big_uint.BigUint` для великих беззнакових криптографічних лімбів за основою $2^{32}$ |
| `mod_sqrt` і `is_probable_prime` | `mod_sqrt` припускає непарне просте `p` (обмежує пошук нелишку `10_000` і ітерації циклу `1_024`); `is_probable_prime` приймає явних свідків | Перевіряйте `p` через `is_probable_prime`, коли простота не гарантована заздалегідь |

## Статус відповідності {#conformance-status}

| Підмодуль | Статус | Набір тестів відповідності |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Див. також {#see-also}

- **[Stdlib → money](./money.md)** — тип `Money` з урахуванням валют, побудований на `BigDecimal`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — двійковий дротовий кодек `NUMERIC`, що використовує `Decimal` і `BigDecimal`.
- **[Stdlib → text](./text.md)** — `Text`, форматування та утиліти розбору.
- **[Stdlib → math](./math.md)** — математика з рухомою комою та `core.math.big_uint.BigUint`.
