---
title: "Паттерны уточнений, которые вы действительно будете использовать"
description: "Моделирование предметной области с помощью типов-уточнений — распространённые идиомы и их компромиссы."
locale: "ru"
canonicalId: "cookbook/refinements"
canonicalSha256: "c9435fa13d965e72"
slug: "/ru/docs/cookbook/refinements"
---

# Паттерны уточнений {#refinement-patterns}

Типы-уточнения прикрепляют предикат к типу: каждое значение такого уточнения
должно удовлетворять предикату. SMT-решатель проверяет это на этапе компиляции;
накладные расходы во время выполнения отсутствуют, если только уточнение не
проходит через динамическую границу (десериализация, FFI).

Грамматику и формальные детали см. в разделе
[language/refinement-types](/ru/docs/language/refinement-types). Эта страница —
сборник готовых рецептов.

## Числовые границы {#numeric-bounds}

```verum
type Positive<T: Numeric>  is T { self > T.zero() };
type NonZero<T: Numeric>   is T { self != T.zero() };
type NonNeg<T: Numeric>    is T { self >= T.zero() };
type Negative<T: Numeric>  is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Арифметика сохраняет уточнения там, где SMT-решатель может это доказать:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // по-прежнему положительно; компилятор проверяет
}
```

Для операций, которые не сохраняют предикат очевидным образом, компилятор
запрашивает доказательство — обычно достаточно `@verify(formal)` или явного `ensures`.

## Коллекции, индексированные по длине {#length-indexed-collections}

```verum
type NonEmpty<T>           is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>   is List<T> { self.len() >= N };
type AtMost<T, const N: Int>    is List<T> { self.len() <= N };
type ExactLen<T, const N: Int>  is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // индексирование безопасно — уточнение доказывает это
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let sum: Float = xs.iter().sum();
    sum / (xs.len() as Float)            // деление безопасно — len > 0
}
```

### Векторы фиксированной длины {#length-indexed-vectors}

Для векторов статически известного размера используйте тип массива, а не уточнённый список:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // без проверки длины
}
```

`[Float; 3]` — это отдельный тип, отличный от `List<Float>`; длина задаётся в
самом типе, а не в предикате.

## Структурные инварианты {#structural-invariants}

```verum
type Sorted<T: Ord>        is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash>  is List<T> { self.is_unique() };
type Palindrome            is Text   { self == self.reversed() };
type UpperCase             is Text   { self == self.to_upper() };
type NoWhitespace          is Text   { !self.contains_whitespace() };
type AsciiOnly             is Text   { self.chars().all(|c| c.is_ascii()) };
```

Некоторые из этих предикатов (`is_sorted`, `is_unique`) не являются нативными для
SMT — им требуется отражение; см.
[verification/refinement-reflection](/ru/docs/verification/refinement-reflection).

## Текст, проверенный по шаблону {#pattern-validated-text}

```verum
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type IPv4Text is Text { self.matches(rx#"^(\d{1,3}\.){3}\d{1,3}$") };
type UUIDText is Text { self.len() == 36 && self.matches(rx#"^[0-9a-f-]{36}$") };
type ISBN     is Text { self.matches(rx#"^\d{9}[\dX]$") || self.matches(rx#"^\d{13}$") };
type Slug     is Text { self.matches(rx#"^[a-z0-9][a-z0-9-]*$") };
type Hex64    is Text { self.len() == 16 && self.matches(rx#"^[0-9a-f]+$") };
```

Тегированные литералы `rx#` проверяются на этапе компиляции (см.
[language/tagged-literals](/ru/docs/language/tagged-literals)); корректность
самого регулярного выражения известна заранее, и SMT-решатель рассуждает о
принадлежности с помощью теории регулярных выражений.

## Межаргументные уточнения {#cross-parameter-refinements}

Когда один параметр ограничивает другой:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` означает: «`hi` не должен быть меньше `lo`». Уточнение
возвращаемого типа задаёт ограниченное значение.

Для сложных межаргументных ограничений используйте `requires`:

```verum
fn substring(s: &Text, start: Int, len: Int) -> &Text
    requires 0 <= start
    requires start + len <= s.len()
{
    &s[start..start + len]
}
```

Обязательство SMT в каждом месте вызова — `0 ≤ start ∧ start + len ≤ s.len()`;
не выполните любое из них, и компиляция завершится ошибкой.

## Инварианты на уровне записи {#record-level-invariants}

Уточнение на типе-записи ограничивает всё значение целиком, связывая поля
между собой:

```verum
type BankAccount is {
    balance:       Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:         NonEmpty<Char>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Завершающее предложение `where` — это предикат для всей записи: «если баланс
равен нулю, должна быть зафиксирована `last_activity`» — инвариант такого рода
можно задать только поверх нескольких полей.

### Уточнения кортежей {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // неотрицательно в силу уточнения
}
```

## Инварианты, сохраняющиеся после операций {#invariants-that-survive-operations}

Используйте `where ensures` у мутирующих методов для сохранения уточнений:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    where ensures self.is_sorted(),
          ensures self.len() == old(self.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

SMT-решатель закрывает доказательство: вставка в позицию `partition_point`
сохраняет отсортированность, а длина увеличивается на 1.

### Наблюдение только для чтения {#read-only-observation}

Методы, которые лишь *наблюдают* уточнённое значение, ничего не стоят:

```verum
implement Sorted<T: Ord> {
    fn max(&self) -> Maybe<&T> where self.len() > 0 {
        self.last()                      // последний элемент является максимумом (отсортировано)
    }
}
```

## Уточнение результатов функции {#refinement-on-function-results}

Пометьте возвращаемый тип:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self => u.email.is_some() } {
    is_valid(u)
}
```

Уточнение `{ self => u.email.is_some() }` на возвращаемом `Bool` говорит:
«если результат истинен, то выполняется `u.email.is_some()`». Удобно для
*уточнённых предикатов* — возврата флага вместе с инвариантом.

## Использование уточнений, которые решатель уже понимает {#using-refinements-the-solver-already-understands}

Иногда предикат уже нативен для SMT — арифметика, индексирование, ограниченные
кванторы — и вовсе не нуждается в отражении:

```verum
type NonNegative is Float { self >= 0.0 };              // нативно для SMT
type Bounded     is Int   { 0 <= self && self <= 100 }; // нативно для SMT
type Power2      is Int   { self & (self - 1) == 0 };   // битовые операции, нативно для SMT
```

А вот `is_sorted()`, `is_palindrome()`, `is_cyclic()` отражения требуют —
напишите вспомогательную функцию так, чтобы она проходила отбор (чистая, одно выражение):

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };
```

См. [verification/refinement-reflection](/ru/docs/verification/refinement-reflection).

## Преобразования и приведение типов {#conversion-and-coercion}

Уточнённые типы являются **подтипами** своего базового типа. Расширение
выполняется автоматически, сужение — при сопоставлении или проверке:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // автоматическое расширение
}
```

Чтобы сузить (`Int → Positive`), необходимо доказать предикат:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // проверено решателем
    else     { Maybe.None }
}
```

Ветка `if x > 0` даёт SMT-решателю факт, необходимый для доказательства того,
что `x` удовлетворяет предикату `self > 0`.

## Подводные камни {#pitfalls}

### Избыточные ограничения обходятся дорого {#overconstraining-is-expensive}

Функция, принимающая `NonEmpty<T>`, требует от каждого вызывающего кода доказать
непустоту списка на этапе компиляции. Оставляйте уточнения только для действительно
несущих инвариантов.

Предпочитайте уточнения, когда:
- Инвариант является предусловием безопасности (индексирование, деление).
- Инвариант критически важен для корректности (`balance ≥ 0`).
- Именно на границе этого типа инвариант имеет значение.

Избегайте уточнений, когда:
- Инвариант носит опциональный характер (подсказка для производительности).
- Инвариант легко доказать локально, но трудно — глобально.
- Стоимость проверки во время выполнения ничтожна (`if` + ранний `return`).

### Немонотонные уточнения {#non-monotone-refinements}

`Sorted<T>` сохраняется при `.push` только в том случае, если новый элемент `>=`
последнего. Если вы часто добавляете произвольные элементы, используйте `List<T>`
и вызывайте `.sort()` только тогда, когда требуется отсортированность.

### Уточнения на мутабельном разделяемом состоянии {#refinements-on-mutable-shared-state}

Уточнения на `&mut T` отслеживают инварианты между наблюдениями, но
`Shared<Mutex<T>>`, хранящий уточнённое значение `T`, проверяет уточнение только
при освобождении блокировки — между `lock().await` и `drop(guard)` значение может
временно нарушать спецификацию. Проектируйте уточнения так, чтобы они выполнялись
в **точках освобождения**, а не в середине мутации.

### Затраты на этапе компиляции {#cost-at-compile-time}

Тяжёлые уточнения замедляют движок SMT. Если время компиляции раздувается,
аннотируйте горячие места `@verify(fast)` или используйте `@verify(runtime)` на
некритичных путях.

## См. также {#see-also}

- **[language/refinement-types](/ru/docs/language/refinement-types)** —
  справочник по синтаксису.
- **[verification/refinement-reflection](/ru/docs/verification/refinement-reflection)** —
  какие функции отражаются и во что они превращаются.
- **[language/dependent-types](/ru/docs/language/dependent-types)** —
  когда уточнению нужно значение в типе.
- **[verification/smt-routing](/ru/docs/verification/smt-routing)** —
  как диспетчеризуются сложные уточнения.
- **[tutorials/refinement-types](/ru/docs/tutorials/refinement-types)** —
  разобранный пример.
- **[tutorials/verified-data-structure](/ru/docs/tutorials/verified-data-structure)** —
  уточнения, сохраняющиеся при мутациях.
