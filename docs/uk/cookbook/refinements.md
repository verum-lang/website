---
title: "Патерни уточнень, якими ви справді користуватиметеся"
description: "Моделювання предметної області за допомогою типів-уточнень — поширені ідіоми та їхні компроміси."
locale: "uk"
canonicalId: "cookbook/refinements"
canonicalSha256: "c9435fa13d965e72"
slug: "/uk/docs/cookbook/refinements"
---

# Патерни уточнень {#refinement-patterns}

Типи-уточнення прикріплюють предикат до типу: кожне значення уточненого
типу має задовольняти цей предикат. SMT-розв’язувач перевіряє це під час
компіляції; витрати під час виконання відсутні, якщо тільки уточнення
не виходить через динамічну межу (десеріалізація, FFI).

Граматику та формальні подробиці дивіться в розділі
[language/refinement-types](/uk/docs/language/refinement-types). Ця
сторінка — каталог рецептів.

## Числові межі {#numeric-bounds}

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

Арифметика зберігає уточнення там, де SMT-розв’язувач може це довести:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // досі додатне; компілятор верифікує
}
```

Для операцій, які не зберігають уточнення очевидним чином, компілятор
просить доведення — зазвичай достатньо одного `@verify(formal)` або
явного `ensures`.

## Колекції з індексованою довжиною {#length-indexed-collections}

```verum
type NonEmpty<T>           is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>   is List<T> { self.len() >= N };
type AtMost<T, const N: Int>    is List<T> { self.len() <= N };
type ExactLen<T, const N: Int>  is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // індексування безпечне — уточнення це доводить
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let sum: Float = xs.iter().sum();
    sum / (xs.len() as Float)            // ділення безпечне — len > 0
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
type Sorted<T: Ord>        is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash>  is List<T> { self.is_unique() };
type Palindrome            is Text   { self == self.reversed() };
type UpperCase             is Text   { self == self.to_upper() };
type NoWhitespace          is Text   { !self.contains_whitespace() };
type AsciiOnly             is Text   { self.chars().all(|c| c.is_ascii()) };
```

Деякі з цих предикатів (`is_sorted`, `is_unique`) не є нативними для SMT
— вони потребують рефлексії; дивіться
[verification/refinement-reflection](/uk/docs/verification/refinement-reflection).

## Текст із перевіркою за патерном {#pattern-validated-text}

```verum
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type IPv4Text is Text { self.matches(rx#"^(\d{1,3}\.){3}\d{1,3}$") };
type UUIDText is Text { self.len() == 36 && self.matches(rx#"^[0-9a-f-]{36}$") };
type ISBN     is Text { self.matches(rx#"^\d{9}[\dX]$") || self.matches(rx#"^\d{13}$") };
type Slug     is Text { self.matches(rx#"^[a-z0-9][a-z0-9-]*$") };
type Hex64    is Text { self.len() == 16 && self.matches(rx#"^[0-9a-f]+$") };
```

Теговані літерали `rx#` перевіряються під час компіляції (дивіться
[language/tagged-literals](/uk/docs/language/tagged-literals)); сам
регулярний вираз гарантовано є коректно сформованим, а SMT-розв’язувач
міркує про належність за допомогою теорії регулярних виразів.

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
fn substring(s: &Text, start: Int, len: Int) -> &Text
    requires 0 <= start
    requires start + len <= s.len()
{
    &s[start..start + len]
}
```

Зобов’язанням SMT у кожному місці виклику є `0 ≤ start ∧ start + len ≤
s.len()`; якщо не виконати будь-яку з умов, компіляція завершиться
помилкою.

## Інваріанти рівня запису {#record-level-invariants}

Уточнення на типі-записі обмежує значення цілком, пов’язуючи поля між
собою:

```verum
type BankAccount is {
    balance:       Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:         NonEmpty<Char>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Завершальне `where` є предикатом на весь запис: «якщо баланс дорівнює
нулю, має бути зафіксовано `last_activity`» — саме той вид інваріанта,
який можна сформулювати лише над кількома полями.

### Уточнення кортежів {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // невід'ємне завдяки уточненню
}
```

## Інваріанти, що зберігаються після операцій {#invariants-that-survive-operations}

Використовуйте `where ensures` на змінювальних методах, щоб зберігати
уточнення:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    where ensures self.is_sorted(),
          ensures self.len() == old(self.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

SMT-розв’язувач закриває доведення: вставка в позицію `partition_point`
зберігає відсортованість, а довжина зростає на 1.

### Спостереження лише для читання {#read-only-observation}

Методи, які лише *спостерігають* за уточненим значенням, не несуть
додаткових витрат:

```verum
implement Sorted<T: Ord> {
    fn max(&self) -> Maybe<&T> where self.len() > 0 {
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

fn validate(u: &User) -> Bool { self => u.email.is_some() } {
    is_valid(u)
}
```

Уточнення `{ self => u.email.is_some() }` на результаті типу `Bool`
означає: «якщо результат істинний, виконується `u.email.is_some()`». Це
корисно для *уточнених предикатів* — повернення одночасно прапорця й
інваріанта.

## Використання уточнень, які розв’язувач уже розуміє {#using-refinements-the-solver-already-understands}

Іноді предикат уже є нативним для SMT — арифметика, індексування,
обмежені квантори — і взагалі не потребує рефлексії:

```verum
type NonNegative is Float { self >= 0.0 };              // нативний для SMT
type Bounded     is Int   { 0 <= self && self <= 100 }; // нативний для SMT
type Power2      is Int   { self & (self - 1) == 0 };   // побітовий, нативний для SMT
```

`is_sorted()`, `is_palindrome()`, `is_cyclic()` потребують рефлексії —
напишіть допоміжну функцію так, щоб вона відповідала вимогам (чиста,
один вираз):

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };
```

Дивіться [verification/refinement-reflection](/uk/docs/verification/refinement-reflection).

## Перетворення та приведення {#conversion-and-coercion}

Уточнені типи є **підтипами** своїх базових типів. Можна звужувати тип
під час зіставлення зі зразком:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // автоматичне розширення
}
```

Щоб звузити (`Int` → `Positive`), ви маєте довести предикат:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // верифіковано розв'язувачем
    else     { Maybe.None }
}
```

Гілка `if x > 0` надає SMT-розв’язувачу факт, потрібний для доведення
того, що `x` задовольняє предикат `self > 0`.

## Підводні камені {#pitfalls}

### Надмірне обмеження обходиться дорого {#overconstraining-is-expensive}

Функція, яка приймає `NonEmpty<T>`, вимагає від кожного викликача довести
непорожність списку під час компіляції. Залишайте уточнення для
справді несучих інваріантів.

Віддавайте перевагу уточненням, коли:
- Інваріант є передумовою безпеки (індексування, ділення).
- Інваріант є несучим для коректності (`balance ≥ 0`).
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
`Shared<Mutex<T>>`, що зберігає уточнений `T`, перевіряє уточнення лише
під час звільнення блокування — між `lock().await` і `drop(guard)`
значення може тимчасово не відповідати специфікації. Проєктуйте
уточнення так, щоб вони виконувалися в **точках звільнення**, а не
посередині мутації.

### Вартість під час компіляції {#cost-at-compile-time}

Важкі уточнення сповільнюють рушій SMT. Якщо час компіляції роздувається,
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
