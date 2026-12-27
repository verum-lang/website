---
title: "Паттерны уточнений, которые вы действительно будете использовать"
description: "Моделирование предметной области с помощью типов-уточнений — распространённые идиомы и их компромиссы."
locale: "ru"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/ru/docs/cookbook/refinements"
---

# Паттерны уточнений {#refinement-patterns}

Типы-уточнения прикрепляют предикат к типу: каждое значение такого уточнения
должно удовлетворять предикату. Движок формальной верификации проверяет это на
этапе компиляции; накладные расходы во время выполнения отсутствуют, если только
уточнение не валидируется на динамической границе (десериализация, FFI).

Грамматику и формальные детали см. в разделе
[language/refinement-types](/ru/docs/language/refinement-types). Эта страница —
сборник готовых рецептов.

## Быстрый старт {#quick-start}

Определите ограниченные псевдонимы предметной области (`Port`, `Percentage`) и
предикат уточнённого параметра, проверяемый непосредственно системой типов:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Выбор формы уточнения {#choosing-a-refinement-form}

| Форма | Синтаксис | Область действия | Для чего лучше всего подходит |
|---|---|---|---|
| Встроенное уточнение типа | `Int { self > 0 }` | Отдельное значение или псевдоним | Переиспользуемые скаляры предметной области (`Port`, `Percentage`, `NonEmpty<T>`) |
| `where` на уровне всей записи | `type R is { ... } where self.head < self.capacity;` | Межполевой инвариант | Записи, поля которых ограничивают друг друга (кольцевые буферы, интервалы) |
| Предусловие `requires` функции | `fn f(a: Int, b: Int) where requires b != 0` | Предусловие между параметрами | Отношения между двумя и более аргументами |
| Постусловие `ensures` функции | `where ensures result >= lo && result <= hi` | Постусловие для `result` | Гарантии свойств результата для вызывающего кода |
| Зависимый `meta`-параметр | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Параметр размера времени компиляции | Параметризованные ограничения длины и размерностей без фиксированных массивов |

## Числовые границы {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Арифметика сохраняет уточнения там, где движок верификации может это доказать:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // по-прежнему положительно; компилятор проверяет
}
```

Для операций, которые не сохраняют предикат очевидным образом, компилятор
запрашивает доказательство — обычно достаточно `@verify(formal)` или явного `ensures`.

## Коллекции, индексированные по длине {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // индексирование безопасно — уточнение доказывает это
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // деление безопасно — len > 0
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
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Предикаты, выраженные через пользовательские функции, а не через встроенную
арифметику или ограниченные кванторы, требуют отражения; см.
[verification/refinement-reflection](/ru/docs/verification/refinement-reflection).

## Текст, проверенный по шаблону {#pattern-validated-text}

Для инвариантов длины и классов символов уточняйте `Text` напрямую с помощью
разрешимых предикатов:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Для полноценных форматов на основе регулярных выражений (email, slug, UUID)
**не** вызывайте `self.matches(...)` в предикате уточнения: `Text.matches`
перебирает буквальные вхождения подстроки, а не вычисляет регулярное выражение,
и проверка уточнений на этапе компиляции не доказывает произвольные вызовы
регулярных выражений времени выполнения. Проверяйте такие форматы один раз на
границе системы с помощью `core.text.regex.Regex.new` и оборачивайте
проверенное значение в номинальный ньютайп:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Полные паттерны валидации на границе системы см. в
[cookbook/regex](/ru/docs/cookbook/regex) и
[cookbook/validation](/ru/docs/cookbook/validation).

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
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

Обязательство верификации в каждом месте вызова —
`0 <= start && 0 <= len && start + len <= s.len()`; если не выполнить любое из
условий, компилятор отклонит вызов.

## Инварианты на уровне записи {#record-level-invariants}

Уточнение на типе-записи ограничивает всё значение целиком, связывая поля
между собой:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Завершающее предложение `where` — это предикат для всей записи: «если `balance`
отличен от нуля, должна быть зафиксирована метка времени `last_activity`» —
инвариант такого рода можно задать только поверх нескольких полей.

### Уточнения кортежей {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // неотрицательно в силу уточнения
}
```

## Инварианты, сохраняющиеся после операций {#invariants-that-survive-operations}

Используйте предложения `ensures` у мутирующих функций для сохранения уточнений:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Движок формальной верификации доказывает постусловия: вставка в позицию
`partition_point` сохраняет отсортированность, а длина увеличивается на 1.

### Наблюдение только для чтения {#read-only-observation}

Методы, которые лишь *наблюдают* уточнённое значение, ничего не стоят:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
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

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

Уточнение `{ self implies u.email.is_some() }` на возвращаемом `Bool` говорит:
«если результат истинен, то выполняется `u.email.is_some()`». Удобно для
*уточнённых предикатов* — возврата флага вместе с инвариантом.

## Использование уточнений, которые движок уже понимает {#using-refinements-the-engine-already-understands}

Иногда предикат непосредственно попадает во встроенные разрешимые теории —
арифметику, побитовые операции, индексирование, ограниченные кванторы — и вовсе
не нуждается в отражении:

```verum
type NonNegative is Float { self >= 0.0 };               // разрешимая арифметика
type Bounded     is Int   { 0 <= self && self <= 100 };  // разрешимая арифметика
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // побитовые операции
```

Пользовательские структурные вспомогательные функции требуют отражения —
напишите такую функцию так, чтобы она подходила под требования (чистая, одно
выражение):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

См. [verification/refinement-reflection](/ru/docs/verification/refinement-reflection).

## Преобразования и приведение типов {#conversion-and-coercion}

Уточнённые типы являются **подтипами** своего базового типа. Расширение от
уточнённого типа к базовому выполняется автоматически:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // автоматическое расширение
}
```

Чтобы сузить (`Int` → `Positive<Int>`), необходимо доказать предикат:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // условие ветки доказывает self > 0
    else     { Maybe.None }
}
```

Ветка `if x > 0` даёт движку верификации факт, необходимый для доказательства
того, что `x` удовлетворяет `self > 0`. Обратите внимание, что проверки
уточнений выполняются для параметров, возвращаемых значений, полей, привязок
`let`, полезных нагрузок вариантов и именованных типов-уточнений — но не для
голых встроенных предикатов, помещённых прямо внутрь аргумента обобщённого типа
(например, `Result<Int { self >= 0 }, E>`). Помещайте уточнение в именованный
доменный тип или непосредственно на возвращаемый тип.

## Подводные камни {#pitfalls}

### Избыточные ограничения обходятся дорого {#overconstraining-is-expensive}

Функция, принимающая `NonEmpty<T>`, требует от каждого вызывающего кода доказать
непустоту списка на этапе компиляции. Оставляйте уточнения только для действительно
несущих инвариантов.

Предпочитайте уточнения, когда:
- Инвариант является предусловием безопасности (индексирование, деление).
- Инвариант критически важен для корректности (balance ≥ 0).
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
`Shared<Mutex<T>>`, хранящий уточнённый `T`, обеспечивает соблюдение инварианта
только на границах блокировки — между получением гарда через `lock()` и
`drop(guard)` промежуточные мутации могут временно оставлять внутреннее значение
за пределами спецификации. Проектируйте уточнения так, чтобы они выполнялись в
**точках освобождения**, а не в середине мутации.

### Затраты на этапе компиляции {#cost-at-compile-time}

Тяжёлые уточнения увеличивают время верификации. Если время сборки растёт,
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
