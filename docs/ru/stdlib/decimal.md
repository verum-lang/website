---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational и Modular"
description: "Точная числовая арифметика в стандартной библиотеке: Decimal фиксированной точности, BigInt и BigDecimal произвольной точности, канонические дроби Rational и примитивы модулярной теории чисел."
status: partial
status_detail: "Тесты соответствия в интерпретаторе покрывают все пять подмодулей: bigint, rational и modular стабильны; decimal и bigdecimal имеют статус partial (с регрессионным покрытием в интерпретаторе и нативном режиме для bigdecimal)."
slug: "/ru/docs/stdlib/decimal"
locale: "ru"
canonicalId: "stdlib/decimal"
canonicalSha256: "ac2e541ca9136215"
---

# `core.text.numeric` — точная числовая арифметика {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` — это семейство точной арифметики Verum на уровне Кольца 2
(`data` в `core/rings.toml`) для задач, где двоичные числа с плавающей запятой
IEEE 754 (`Float`) вносят погрешность представления. Все пять подмодулей
реализованы на чистом Verum без интринсиков компилятора или расширений AST, а
их основные элементы реэкспортируются из `core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — десятичное число с
  фиксированной точностью и 64-битным коэффициентом
  ($\text{coefficient} \times 10^{-\text{scale}}$, $0 \le \text{scale} \le 18$),
  без аллокаций в куче.
- **`BigInt`** (`core.text.numeric.bigint`) — знаковое целое произвольной
  точности в представлении little-endian по основанию $10^9$ с делением по
  алгоритму D Кнута и сериализацией в беззнаковые байты.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — десятичное число
  произвольной точности на основе коэффициента `BigInt`
  ($0 \le \text{scale} \le 1024$), используемое в PostgreSQL `NUMERIC`, MySQL
  `DECIMAL` и `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — точные несократимые дроби
  `numerator / denominator` над `BigInt`, где деление никогда не теряет точности
  ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — теоретико-числовые примитивы над
  `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (Тонелли–Шенкса), тест простоты Миллера–Рабина `is_probable_prime` и
  Китайская теорема об остатках (`crt`, `crt2`).

## Выбор подходящего числового типа {#choosing-the-right-numeric-type}

| Нагрузка | Рекомендуемый тип | Почему |
|---|---|---|
| Быстрая точная десятичная арифметика до ~18 значащих цифр | `core.text.numeric.Decimal` | 64-битный коэффициент `Int` без аллокаций, с проверкой переполнения и явным `RoundingMode` |
| Целые числа произвольной точности, большие счётчики, теория чисел | `core.text.numeric.BigInt` | Неограниченное знаковое целое в блоках по основанию $10^9$ с `div_rem` и байтовым преобразованием |
| Высокоточные десятичные числа, цепочки финансовых коэффициентов, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | Неограниченный коэффициент `BigInt` с масштабом до `1024`; отсутствие переполнения промежуточного коэффициента |
| Деление без потерь, точные коэффициенты сверки | `core.text.numeric.Rational` | Каноническая несократимая дробь над `BigInt`; округление откладывается до отображения через `to_bigdecimal` |
| Денежные суммы с контролем валюты | [`core.money.Money`](./money.md) | Объединяет `BigDecimal` с ISO 4217 `Currency`, принудительно контролируя масштаб минорных единиц и отклоняя несовпадение валют |
| Модулярная арифметика, простота, КТО, квадратные корни по модулю | `core.text.numeric.modular` | Реализации `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Миллера–Рабина на чистом `BigInt` |
| Беззнаковые многоразрядные слова для RSA / байтов открытых ключей | `core.math.big_uint.BigUint` | Беззнаковые слова по основанию $2^{32}$, оптимизированные для байтовых раскладок RFC 8017 и модулярного возведения в степень |
| Научные циклы, тензоры ML, статистика | `Float` | Аппаратная пропускная способность IEEE 754 `f64`, когда допустимо двоичное округление |
| Временные метки, байтовые смещения, точные счётчики | `Int` | Точное 64-битное целое без округления и аллокаций в куче |

## Быстрый старт {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal фиксированной точности с банковским округлением
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Арифметика Rational без потерь точности
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal произвольной точности -> точный Rational -> округлённый BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Модулярная арифметика над BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Десятичные числа фиксированной точности (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` хранит точное значение по основанию 10 $\text{coefficient} \times 10^{-\text{scale}}$
в двух 64-битных целых числах. Каждая операция проверяет переполнение и границы
масштаба и возвращает `Result<Decimal, DecimalError>`.

### Типы и константы {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // знаковое 64-битное целое; несёт знак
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
    | HalfEven    // банковское округление (по умолчанию в IEEE 754; устраняет смещение +0.5)
    | HalfUp      // половины от нуля
    | HalfDown    // половины к нулю
    | Truncate;   // безусловное усечение к нулю
```

- `Decimal` реализует `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` и `Ord` (`Display` выводит `to_text()`, `Debug` выводит `Decimal(<value>)`, а равенство и упорядочение сравнивают численно через `compare`).
- `RoundingMode` реализует `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` и `Eq`.
- `DecimalError` реализует `Clone`, `Display`, `Debug`, `PartialEq` и `Eq`.

### Конструкторы, компоненты и предикаты {#constructors-components-and-predicates}

| Метод | Сигнатура | Примечания |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Канонические `(0, 0)` и `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Безошибочный `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Отклоняет `scale < 0` или `scale > 18` с `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Точный знаковый коэффициент и число дробных разрядов (включая сохранённые хвостовые нули, например `-12.340` → `-12340` и `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Классификация знака |
| `abs` / `neg` | `fn(&self) -> Decimal` | Модуль и смена знака (с сохранением масштаба) |

### Арифметика и округление {#arithmetic-and-rounding}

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

- `add` и `sub` выравнивают операнд с меньшим масштабом по 19-элементной таблице
  степеней `10^k` и выполняют проверяемую 64-битную арифметику, возвращая
  `DecimalError.Overflow`, если выравнивание или сложение выходит за пределы
  знакового 64-битного диапазона.
- `mul` складывает масштабы (отклоняя `scale > 18` с `ScaleOutOfRange`) и
  проверяет переполнение знакового 64-битного умножения (отклоняя `Int64.MIN * k`
  для `k` вне `{0, 1}`).
- `div` выравнивает масштабы операндов, извлекает `precision + 1` цифр деления
  столбиком вместе с битом «липкого остатка» (sticky bit) для любой оставшейся
  части и округляет согласно `mode`. Деление учитывает знак (`(-7) / 2` при
  `precision = 1` даёт `-3.5`).
- `div_round` по умолчанию использует `RoundingMode.HalfEven`; `div_trunc`
  вычисляет целочисленное частное с `scale = 0` и `RoundingMode.Truncate`.

Для канонического случая половины `5 / 2 = 2.5` при `precision = 0`:

| Режим | Результат | Правило разрешения половин |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Округляет точные половины к чётной последней цифре (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Округляет половины от нуля |
| `RoundingMode.HalfDown` | `2` | Округляет половины к нулю (увеличивает по модулю только при установленном sticky bit) |
| `RoundingMode.Truncate` | `2` | Безусловно отбрасывает округляемую цифру |

### Сравнение, разбор и отображение {#comparison-parsing-and-rendering}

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

- `compare` использует быстрый путь по знаку при различных знаках и выравнивает
  масштабы при совпадающих знаках, переходя к текстовому сравнению, если само
  выравнивание масштабов вызвало бы переполнение.
- `parse_decimal` допускает необязательные ведущие/хвостовые пробельные символы
  ASCII (`' '`, `'\t'`, `'\n'`, `'\r'`), необязательный знак `+` или `-`, цифры
  целой части и необязательную точку `.` с цифрами дробной части. Парсер
  принимает `Int64.MIN`, накапливая значение в сторону отрицательной границы,
  сохраняет хвостовые нули дробной части (`"1.50"` → `coefficient: 150,
  scale: 2`) и отклоняет экспоненциальную запись (`e`/`E`) с ошибкой
  `ParseInvalidShape`.
- `to_text` взаимно-однозначен для любого корректного `Decimal`:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Целые числа произвольной точности (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` представляет сколь угодно большие знаковые целые числа в виде флага
знака и списка `List<Int>` блоков в порядке little-endian по основанию $10^9$
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). На каждой
публичной точке входа поддерживаются канонические инварианты: отсутствие
ведущих нулевых блоков, каждый блок в диапазоне `[0, 999_999_999]`, а ноль
представляется как `sign = false`, `digits = []`.

### Типы и поверхность ошибок {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true тогда и только тогда, когда отрицательно; у нуля всегда sign = false
    public digits: List<Int>,  // блоки little-endian по основанию 10^9
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` реализует `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` и `Ord` (`Display` выводит `to_text()`, `Debug` выводит `BigInt(<value>)`, а равенство и упорядочение делегируют методу `compare`).
- `BigIntError` реализует `Clone`, `Display`, `Debug`, `PartialEq` и `Eq`.

### Обзор API {#api-summary}

| Категория | Сигнатуры | Примечания |
|---|---|---|
| Конструкторы | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` допускает ведущие/хвостовые пробелы ASCII и необязательный знак `+`/`-`; отклоняет десятичные точки и экспоненты |
| Предикаты и унарные операции | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` проверяет только младший блок ($10^9$ чётно) |
| Арифметика | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Школьное умножение `O(N·M)`; быстрый путь для одного блока или алгоритм D Кнута для многоблочного деления. `div_rem` использует соглашение об усечении к нулю (`rem` берёт знак `self`) |
| Сравнение | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Быстрый путь по знаку, затем сравнение числа блоков и модулей |
| Преобразование в скаляр и текст | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` возвращает `Maybe.Some(n)` тогда и только тогда, когда значение помещается в знаковый 64-битный `Int` (включая `Int64.MIN`) |
| Беззнаковый обмен байтами | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Работает с модулем (знак игнорируется); `0` кодируется в пустой список; кодеры с выравниванием возвращают пустой список, если `byte_length() > length` |

### Пример {#example}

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

## Десятичные числа произвольной точности (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` соединяет коэффициент `BigInt` с целочисленным масштабом вплоть
до `MAX_SCALE_BIG = 1024`. Он разделяет точную семантику и `RoundingMode` типа
`Decimal` без ограничения 64-битного коэффициента, устраняя переполнение
промежуточных коэффициентов в цепочках финансовых расчётов или вычислениях для
баз данных.

### Типы и константы {#types-and-constants-1}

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

Обратите внимание, что у `BigDecimalError` нет варианта `Overflow`, поскольку
коэффициент `BigInt` не ограничен; `mul` и `div` возвращают `ScaleOutOfRange`
только тогда, когда результирующий масштаб превышает `MAX_SCALE_BIG`.

- `BigDecimal` реализует `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` и `Ord` (`Display` выводит `to_text()`, `Debug` выводит `BigDecimal(<value>)`, а равенство и упорядочение сравнивают численно независимо от масштаба через `compare`).
- `BigDecimalError` реализует `Clone`, `Display`, `Debug`, `PartialEq` и `Eq`.

### Обзор API {#api-summary-1}

| Категория | Сигнатуры | Примечания |
|---|---|---|
| Конструкторы | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` сохраняет без потерь и коэффициент, и масштаб |
| Компоненты и предикаты | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Заимствует точный `&BigInt` коэффициент без сужения |
| Арифметика | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Все возвращают `Result<BigDecimal, BigDecimalError>`; `div` сохраняет знак точного частного, даже когда оставленные цифры равны нулю |
| Сравнение и преобразование | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` возвращает `Maybe.Some` тогда и только тогда, когда `coefficient` помещается в `Int` и `scale` лежит в `0..=18` (возвращая `Maybe.None` для нуля с масштабом `19`) |

---

## Точные рациональные числа (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` представляет точные рациональные числа в виде канонических
несократимых дробей `numerator / denominator` над `BigInt`:

- `denominator > 0` всегда (знак хранится в `numerator`).
- `gcd(|numerator|, denominator) == 1` после каждой операции.
- Ноль канонически представляется как `0 / 1`.

### Типы и поверхность ошибок {#types-and-error-surface-1}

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

- `Rational` реализует `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` и `Ord` (`Display` выводит `to_text()`, `Debug` выводит `Rational(<value>)`, а равенство и упорядочение делегируют методу `compare`).
- `RationalError` реализует `Clone`, `Display`, `Debug`, `PartialEq` и `Eq`.

### Обзор API {#api-summary-2}

| Категория | Сигнатуры | Примечания |
|---|---|---|
| Конструкторы | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` принимает форму со слешем (`"3/4"`, `"-22/7"`), целочисленную форму (`"-7"`) или десятичную форму (`"-12.340"` → `-617/50`); отклоняет `"x/0"` с `DenominatorIsZero` |
| Предикаты и унарные операции | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` возвращает ошибку `DenominatorIsZero` на `0` |
| Точная арифметика | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Все четыре операции точны и автоматически сокращаются через алгоритм Евклида (НОД) |
| Сравнение, отображение и округление | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` выводит `"num"` при `denominator == 1`, иначе `"num/den"`; `to_bigdecimal` фиксирует конечный масштаб на границе вывода |

### Точные межтиповые преобразования {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` сохраняет точные
  коэффициент и масштаб.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` выполняется успешно тогда и
  только тогда, когда коэффициент помещается в `Int` и масштаб находится в
  `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` и
  `Rational.from_bigdecimal(&bd)` строят несократимую дробь точно (например,
  `-12.340` становится `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` округляет
  точную дробь до запрошенного десятичного масштаба.

---

## Модулярная арифметика и теория чисел (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` предоставляет теоретико-числовые алгоритмы над
`BigInt`, использующие математическое евклидово приведение в `[0, m)`
(неотрицательные вычеты).

### Таксономия ошибок {#error-taxonomy}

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

`ModularError` реализует `Clone`, `Display`, `Debug`, `PartialEq` и `Eq`.

### Функции {#functions}

| Функция | Сигнатура | Семантика и условия ошибок |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Неотрицательный евклидов наибольший общий делитель; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Неотрицательное наименьшее общее кратное `\|a * b\| / gcd(a, b)`; возвращает `0`, если любой из операндов равен `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Итеративный расширенный алгоритм Евклида, возвращающий `(g, s, t)` такие, что `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Быстрое возведение в степень $base^{exp} \bmod m$; `m == 1` даёт `0`, `exp == 0` даёт `1` (при `m > 1`); отклоняет `m == 0` (`ZeroModulus`) и `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Единственное $x \in [0, m)$ с $a \cdot x \equiv 1 \pmod m$ через `ext_gcd`; отклоняет `m == 0` (`ZeroModulus`) или $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Квадратный корень по модулю нечётного простого `p` алгоритмом Тонелли–Шенкса ($x^2 \equiv a \pmod p$), с быстрым замкнутым путём для $p \equiv 3 \pmod 4$. Отклоняет $p < 3$ или чётное `p` (`NotPrime`) и невычеты по критерию Эйлера (`NotQuadraticResidue`). Вызывающая сторона должна гарантировать простоту `p` |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Детерминированный тест простоты Миллера–Рабина по заданному вызывающей стороной списку свидетелей (свидетели вне `[2, n - 2]` пропускаются). Набор `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` детерминирован для $n < 3\,317\,044\,064\,679\,887\,385\,961\,981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Конструктивная Китайская теорема об остатках, возвращающая единственное $x \in [0, \prod m_i)$; отклоняет несовпадение длин (`LengthMismatch`), пустые списки (`EmptyInput`), нулевой модуль (`ZeroModulus`) или невзаимнопростые модули (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Удобная обёртка над `crt` для двух модулей |

### Пример: КТО, Тонелли–Шенкса и Миллер–Рабин {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Расширенное тождество Евклида: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Китайская теорема об остатках: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Квадратный корень по модулю: r^2 ≡ 10 (mod 13) => r = 6 или 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Детерминированная проверка Миллера–Рабина
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Стандартные реализации протоколов {#standard-protocol-implementations}

Каждый числовой тип значения и тип ошибки в `core.text.numeric` реализует стандартные протоколы форматирования, клонирования и сравнения на равенство (с `Ord` на всех упорядоченных числовых значениях и `Copy` на типах со стековым размещением):

| Тип | Реализованные протоколы | Примечания |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` сравнивают численно независимо от масштаба через `compare`; `Display` выводит `to_text()`, `Debug` выводит `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` и `Debug` выводят имя варианта (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | На базе `List<Int>` в куче (не `Copy`); `Display` выводит `to_text()`, `Debug` выводит `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | На базе `BigInt` (не `Copy`); `PartialEq`/`Eq`/`Ord` сравнивают численно независимо от масштаба через `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | На базе `BigInt` (не `Copy`); `Display` выводит `to_text()`, `Debug` выводит `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурное равенство по вариантам и полям |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурное равенство по вариантам и полям |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурное равенство по вариантам и полям |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурное равенство по вариантам и полям |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Структурное равенство по вариантам и полям |

---

## Интеграция с PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

Бинарный сетевой кодек PostgreSQL в `core.database.postgres.wire.codec`
напрямую связывает как `Decimal`, так и `BigDecimal` произвольной точности с
сетевым форматом PostgreSQL `NUMERIC` по основанию 10000:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Быстрый целочисленный путь без аллокаций:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Кодер Decimal фиксированной точности (делегирует через BigDecimal общему кодеру по основанию 10000):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Кодер BigDecimal произвольной точности (полный диапазон PostgreSQL NUMERIC):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Удобный текстовый кодер (разбирает через parse_bigdecimal, снимая предел в 18 цифр):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Декодер бинарного сетевого формата в BigDecimal (отклоняет PostgreSQL NaN и ±Infinity):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Текущие границы {#v0-boundaries-and-v1-follow-ups}

| Поверхность | Текущее поведение | Примечания |
|---|---|---|
| Точность и масштаб `Decimal` | 64-битный коэффициент `Int` (~18 значащих цифр), масштаб `0..=18` | Используйте `BigDecimal`, когда значения выходят за 64-битный диапазон или масштаб `18` |
| Точность и масштаб `BigDecimal` | Неограниченный коэффициент `BigInt`, масштаб `0..=1024` (`MAX_SCALE_BIG`) | Ограничивает масштаб, предотвращая неконтролируемый рост памяти в цепочках умножений |
| Смешанные операции `Decimal` / `BigDecimal` | Требуется явное преобразование | Преобразуйте через `BigDecimal.from_decimal(&d)` или `bd.try_to_decimal()` |
| Деление и округление | Поддерживается через `div(&other, precision, mode)`, `div_round` (`HalfEven`) и `div_trunc` | Доступно как в `Decimal`, так и в `BigDecimal`; `Rational.div` является точным |
| Разбор экспоненциальной записи | Не поддерживается в `parse_decimal` / `parse_bigdecimal` | Передавайте стандартную десятичную форму (например, `"1500"` вместо `"1.5e3"`) |
| Квадратный корень и трансцендентные функции | Не поддерживаются для `Decimal` / `BigDecimal` | Модулярный квадратный корень (`mod_sqrt`) поддерживается для `BigInt` по нечётным простым модулям |
| Умножение `BigInt` и обмен байтами | Школьное умножение `O(N·M)`; преобразование основание-$10^9$ ↔ основание-256 за `O(N^2)` | Для крупных беззнаковых криптографических слов по основанию $2^{32}$ используйте `core.math.big_uint.BigUint` |
| `mod_sqrt` и `is_probable_prime` | `mod_sqrt` предполагает нечётное простое `p` (ограничивает поиск невычета `10_000` и итерации цикла `1_024`); `is_probable_prime` принимает явных свидетелей | Проверяйте `p` через `is_probable_prime`, если простота заранее не гарантирована |

## Статус соответствия {#conformance-status}

| Подмодуль | Статус | Набор соответствия |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## См. также {#see-also}

- **[Stdlib → money](./money.md)** — тип `Money` с контролем валюты на базе `BigDecimal`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — бинарный сетевой кодек `NUMERIC`, использующий `Decimal` и `BigDecimal`.
- **[Stdlib → text](./text.md)** — `Text`, форматирование и утилиты разбора.
- **[Stdlib → math](./math.md)** — математика с плавающей запятой и `core.math.big_uint.BigUint`.
