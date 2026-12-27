---
title: "Патерни уточнень, якими ви справді користуватиметеся"
description: "Моделювання предметної області за допомогою типів-уточнень — поширені ідіоми та їхні компроміси."
locale: "uk"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/uk/docs/cookbook/refinements"
---

# Патерни уточнень {#refinement-patterns}

Типи-уточнення прикріплюють предикат до типу: кожне значення уточненого
типу має задовольняти цей предикат. Рушій формальної верифікації
перевіряє це під час компіляції; витрати під час виконання відсутні,
якщо тільки уточнення не валідується на динамічній межі (десеріалізація,
FFI).

Граматику та формальні подробиці дивіться в розділі
[language/refinement-types](/uk/docs/language/refinement-types). Ця
сторінка — каталог рецептів.

## Швидкий старт {#quick-start}

Визначте обмежені доменні псевдоніми (`Port`, `Percentage`) та предикат
уточненого параметра, що перевіряється безпосередньо системою типів:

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

## Вибір форми уточнення {#choosing-a-refinement-form}

| Форма | Синтаксис | Область дії | Найкраще підходить для |
|---|---|---|---|
| Вбудоване уточнення типу | `Int { self > 0 }` | Одне значення або псевдонім | Повторно використовуваних предметних скалярів (`Port`, `Percentage`, `NonEmpty<T>`) |
| Клауза `where` для всього запису | `type R is { ... } where self.head < self.capacity;` | Міжпольний інваріант | Структур, поля яких обмежують одне одного (кільцеві буфери, інтервали) |
| Функціональна передумова `requires` | `fn f(a: Int, b: Int) where requires b != 0` | Міжпараметрична передумова | Зв’язків між двома чи більше аргументами |
| Функціональна післяумова `ensures` | `where ensures result >= lo && result <= hi` | Післяумова на `result` | Гарантування властивостей вихідного значення для викликачів |
| Залежний `meta`-параметр | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Параметр розміру часу компіляції | Параметризованих обмежень довжини/розмірності без фіксованих масивів |

## Числові межі {#numeric-bounds}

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

Арифметика зберігає уточнення там, де рушій верифікації може це довести:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // досі додатне; компілятор верифікує
}
```

Для операцій, які не зберігають предикат очевидним чином, компілятор
просить доведення — зазвичай `@verify(formal)` або явного `ensures`.

## Колекції з індексованою довжиною {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // індексування безпечне — уточнення це доводить
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // ділення безпечне — len > 0
}
```

### Вектори з індексованою довжиною {#length-indexed-vectors}

Для векторів статичного розміру використовуйте тип масиву, а не уточнений
список:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // без перевірки довжини
}
```

`[Float; 3]` є окремим від `List<Float>` типом; довжина міститься в
самому типі, а не в предикаті.

## Структурні інваріанти {#structural-invariants}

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

Предикати, виражені через визначені користувачем функції, а не вбудовану
арифметику чи обмежені квантори, потребують рефлексії; дивіться
[verification/refinement-reflection](/uk/docs/verification/refinement-reflection).

## Текст із перевіркою за патерном {#pattern-validated-text}

Для інваріантів довжини та класів символів уточнюйте `Text` безпосередньо
за допомогою розв'язних предикатів:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Для повноцінних форматів на основі регулярних виразів (електронні адреси,
слаги, UUID) **не** викликайте `self.matches(...)` у предикаті уточнення:
`Text.matches` перебирає буквальні входження підрядка, а не обчислює
регулярний вираз, і перевірка уточнень під час компіляції не доводить
довільних викликів регулярних виразів часу виконання. Валідуйте такі
формати один раз на межі системи за допомогою `core.text.regex.Regex.new`
і загортайте валідоване значення в номінальний новий тип (newtype):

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

Повні патерни валідації на межі системи дивіться в розділах
[cookbook/regex](/uk/docs/cookbook/regex) та
[cookbook/validation](/uk/docs/cookbook/validation).

## Міжпараметричні уточнення {#cross-parameter-refinements}

Коли один параметр обмежує інший:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` означає «`hi` не має бути меншим за `lo`».
Уточнення типу повернення гарантує обмежений результат.

Для складних міжпараметричних обмежень використовуйте `requires`:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

Зобов’язанням верифікації у кожному місці виклику є
`0 <= start && 0 <= len && start + len <= s.len()`; якщо не виконати
будь-яку з умов, компіляція відхилить виклик.

## Інваріанти рівня запису {#record-level-invariants}

Уточнення на типі-записі обмежує значення цілком, пов’язуючи поля між
собою:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Завершальне `where` є предикатом на весь запис: «щоразу, коли `balance`
ненульовий, має бути зафіксована позначка часу `last_activity`» — саме
той вид інваріанта, який можна сформулювати лише над кількома полями.

### Уточнення кортежів {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // невід'ємне завдяки уточненню
}
```

## Інваріанти, що зберігаються після операцій {#invariants-that-survive-operations}

Використовуйте клаузи `ensures` на змінювальних функціях, щоб зберігати
уточнення:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Рушій формальної верифікації доводить постумови: вставка в позицію
`partition_point` зберігає відсортованість, а довжина зростає на 1.

### Спостереження лише для читання {#read-only-observation}

Методи, які лише *спостерігають* за уточненим значенням, не несуть
додаткових витрат:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // останній елемент є максимумом (відсортовано)
    }
}
```

## Уточнення результатів функцій {#refinement-on-function-results}

Позначте тип повернення:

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

Уточнення `{ self implies u.email.is_some() }` на результаті типу `Bool`
означає: «якщо результат істинний, виконується `u.email.is_some()`». Це
корисно для *уточнених предикатів* — повернення одночасно прапорця й
інваріанта.

## Використання уточнень, які рушій уже розуміє {#using-refinements-the-engine-already-understands}

Іноді предикат лежить безпосередньо у вбудованих розв'язних теоріях —
арифметиці, побітових операціях, індексуванні, обмежених кванторах —
і взагалі не потребує рефлексії:

```verum
type NonNegative is Float { self >= 0.0 };               // розв'язна арифметика
type Bounded     is Int   { 0 <= self && self <= 100 };  // розв'язна арифметика
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // побітова операція
```

Власні структурні допоміжні функції потребують рефлексії — напишіть
допоміжну функцію так, щоб вона відповідала вимогам (чиста, один вираз):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Дивіться [verification/refinement-reflection](/uk/docs/verification/refinement-reflection).

## Перетворення та приведення {#conversion-and-coercion}

Уточнені типи є **підтипами** своїх базових типів. Розширення від
уточненого типу до його базового типу відбувається автоматично:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // автоматичне розширення
}
```

Щоб звузити (`Int` → `Positive<Int>`), ви маєте довести предикат:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // умова гілки доводить self > 0
    else     { Maybe.None }
}
```

Гілка `if x > 0` надає рушієві верифікації факт, потрібний для доведення
того, що `x` задовольняє предикат `self > 0`. Зверніть увагу, що перевірки
уточнень застосовуються до параметрів, значень повернення, полів,
зв'язувань `let`, корисного навантаження варіантів та іменованих
типів-уточнень — але не до голих вбудованих предикатів усередині
аргументу узагальненого типу (наприклад, `Result<Int { self >= 0 }, E>`).
Розміщуйте уточнення на іменованому типі предметної області або
безпосередньо на типі повернення.

## Підводні камені {#pitfalls}

### Надмірне обмеження обходиться дорого {#overconstraining-is-expensive}

Функція, яка приймає `NonEmpty<T>`, вимагає від кожного викликача довести
непорожність списку під час компіляції. Залишайте уточнення для
справді несучих інваріантів.

Віддавайте перевагу уточненням, коли:
- Інваріант є передумовою безпеки (індексування, ділення).
- Інваріант є несучим для коректності (balance ≥ 0).
- Межа типу — саме те місце, де інваріант має значення.

Уникайте уточнень, коли:
- Інваріант є лише ситуативним (підказка для оптимізації).
- Інваріант легко довести локально, але важко глобально.
- Перевірка має незначну вартість під час виконання (`if` + передчасне повернення).

### Немонотонні уточнення {#non-monotone-refinements}

`Sorted<T>` зберігається при `.push` лише тоді, коли новий елемент `>=`
останнього. Якщо ви часто додаєте довільні елементи, використовуйте
`List<T>` і перетворюйте через `.sort()` лише тоді, коли відсортованість
справді потрібна.

### Уточнення для змінюваного спільного стану {#refinements-on-mutable-shared-state}

Уточнення на `&mut T` відстежують інваріанти між спостереженнями, але
`Shared<Mutex<T>>`, що зберігає уточнений `T`, забезпечує інваріант лише
на межах блокування — між отриманням охоронця через `lock()` і
`drop(guard)` проміжні мутації можуть тимчасово залишати внутрішнє
значення поза специфікацією. Проєктуйте уточнення так, щоб вони
виконувалися в **точках звільнення**, а не посередині мутації.

### Вартість під час компіляції {#cost-at-compile-time}

Важкі уточнення збільшують час верифікації. Якщо час збирання зростає,
позначте гарячі ділянки за допомогою `@verify(fast)` або використовуйте
`@verify(runtime)` на некритичних шляхах.

## Дивіться також {#see-also}

- **[language/refinement-types](/uk/docs/language/refinement-types)** —
  довідник із синтаксису.
- **[verification/refinement-reflection](/uk/docs/verification/refinement-reflection)** —
  які функції рефлектуються і на що вони перетворюються.
- **[language/dependent-types](/uk/docs/language/dependent-types)** —
  коли уточненню потрібне значення в типі.
- **[verification/smt-routing](/uk/docs/verification/smt-routing)** —
  як спрямовуються складні уточнення.
- **[tutorials/refinement-types](/uk/docs/tutorials/refinement-types)** —
  розібраний приклад.
- **[tutorials/verified-data-structure](/uk/docs/tutorials/verified-data-structure)** —
  уточнення, що витримують мутації.
