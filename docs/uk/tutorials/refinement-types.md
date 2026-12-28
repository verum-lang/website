---
sidebar_position: 8
title: Типи-уточнення
description: Побудуйте верифікований обмежений кільцевий буфер і подивіться, як SMT-розв'язувач доводить кожен інваріант.
locale: "uk"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
slug: "/uk/docs/tutorials/refinement-types"
---

# Посібник: Типи-уточнення {#tutorial-refinement-types}

Типи-уточнення приєднують до типу **предикат**. Кожне значення цього типу має задовольняти предикат — це доводиться під час компіляції за допомогою SMT-розв'язувача з нульовими витратами під час виконання.

У цьому посібнику ми побудуємо **верифікований кільцевий буфер** значень `Int` — класичну структуру даних, чиї інваріанти (обмеженість, невід'ємні індекси, збереження місткості) є саме тією областю, де типи-уточнення розкриваються найкраще. Ви:

- Напишете уточнення.
- Побачите, як SMT-розв'язувач приймає досяжні цілі й відхиляє неможливі.
- Напишете умови `requires` та `ensures`.
- Використаєте `invariant` / `decreases` у циклі.
- Підвищите функцію щаблями верифікації.

**Час: 45 хвилин.**

**Передумови:** [Привіт, світе](/uk/docs/getting-started/hello-world),
базове знайомство з `@verify`.

## Налаштування проєкту {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Розмістіть наведені нижче визначення у `src/main.vr`, після чого виконайте `verum verify` для перевірки контрактів та `verum run --interp src/main.vr` для запуску програми.

## Крок 1 — Ваше перше уточнення {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // ділення на нуль неможливе
}
```

`Int { self > 0 }` означає «значення `Int`, для якого виконується предикат `self > 0`». Коли ви передаєте значення, SMT-розв'язувач повинен довести предикат; передавання `0` або `-5` спричинить помилку компіляції.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 можна довести
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // ПОМИЛКА КОМПІЛЯЦІЇ
    // let zero: PositiveInt = 0;            // ПОМИЛКА КОМПІЛЯЦІЇ
}
```

## Крок 2 — Проєктування кільцевого буфера {#step-2-design-the-ring-buffer}

Кільцевий буфер:

- Має фіксовану **місткість** (`capacity`, задається при створенні).
- Зберігає до `capacity` елементів у `List<Int>`.
- Має індекси `head` і `tail`, що циклічно загортаються.
- Має `len` — поточну кількість зайнятих комірок.

Ось базовий тип:

```verum
public type RingBuffer is {
    data:     List<Int>,           // попередньо виділений, завжди data.len() == capacity
    capacity: Int { self > 0 },    // ненульова
    head:     Int { 0 <= self && self < self },   // TODO — виправимо нижче
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Коментарі `TODO` вказують на те, що уточнення мають посилатися на **інші поля** — `head` має бути `< capacity`, `len` має бути `<= capacity`. У Verum це вирішується за допомогою **уточнення на весь запис**.

## Крок 3 — Уточнення на весь запис {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // облікова тотожність:
      (self.head + self.len) % self.capacity == self.tail;
```

Кожне значення `RingBuffer` задовольняє кожен предикат. SMT-розв'язувач перевірятиме це під час конструювання та кожної мутації.

## Крок 4 — Конструктор {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.from_elem(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT-розв'язувач має довести **усі п'ять** інваріантів для значення, яке ми повертаємо:

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` виділяє список довжини `capacity`.
2. `0 <= 0 && 0 < self.capacity` → оскільки `self.capacity > 0`.
3. Те саме для `tail`.
4. `0 <= 0 && 0 <= self.capacity` → тривіально.
5. `(0 + 0) % self.capacity == 0` → тривіально.

Усі п'ять цілей належать до лінійної цілочисельної арифметики й закриваються автоматично.

## Крок 5 — `push` із `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — сторона виклику повинна довести передумову. Виклик `push` на повному буфері є **помилкою компіляції** (якщо сторона виклику спершу не доведе, що буфер не повний).
- **`ensures`** — викликана функція повинна довести післяумову. `old(self.len)` позначає значення **до** виклику.
- SMT-розв'язувач перевіряє, що інваріант кожного поля продовжує виконуватися після мутації:
  - `data.len() == capacity` — не змінилося.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` усе ще `< self.capacity`.
  - `len` — було `< capacity`, тепер `+1`, отже все ще `<= capacity`.
  - Облікова тотожність — зберігається за модульною арифметикою.

## Крок 6 — Безпечний виклик `push` {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // ПОМИЛКА: неможливо довести `self.len < self.capacity`
}
```

Щоб викликати `push`, нам потрібно довести передумову. Ми можемо зробити це за допомогою перевірки:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — доведення в області видимості
    }
}
```

Або повертаючи булеве значення:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Крок 7 — `pop` та умовні післяумови {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Умови `ensures` використовують оператор імплікації специфікацій
`implies`: «якщо результат — `Some`, то `len` зменшилася на 1; якщо
`None`, то `len` не змінилася». SMT-розв'язувач перевіряє кожну гілку.

## Крок 8 — Додавання інваріанта циклу {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Логічна сума перших `count` елементів у циклічному порядку.
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — предикат, який розв'язувач має довести **перед циклом**, **як такий, що зберігається на кожній ітерації**, і **при виході**.
- **`decreases`** — свідчення завершення. `self.len - i` завжди невід'ємне й строго спадає; розв'язувач використовує це для доведення завершення циклу.

Інваріанти та `decreases` разом забезпечують повну коректність — доводиться, що функція **завершується** і видає зазначений результат.

## Крок 9 — Підвищення до `@verify(formal)` {#step-9-promote-to-verify-formal}

За замовчуванням `verum check` виконує перевірку типів і переходить до
перевірок під час виконання для зобов'язань, які неможливо закрити статично.
Щоб спрямувати всі зобов'язання через SMT-розв'язувач, анотуйте кожен метод
(або сам тип `RingBuffer` — `@verify(formal)` приєднується до функцій,
методів і типів, а не до блоків `implement`) і запустіть `verum verify`:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... тіло з Кроку 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... тіло з Кроку 5
    }

    // Анотуйте `pop` і `sum` через `@verify(formal)` так само.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` звітує про кожен верифікований елемент і підсумовує запуск.

## Крок 10 — Спостереження за відхиленням {#step-10-see-a-rejection}

Приберіть `requires` із `push`:

```verum
public fn push(&mut self, value: Int)
    // видалено: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Запуск `verum verify` друкує пофункційний звіт із конкретним
контрприкладом, коли зобов'язання зазнає невдачі. Для мінімальної
функції-порушниці, як-от `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`,
звіт має такий вигляд:

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

Для `push` без передумови звіт друкує таку саму структуру зі
зв'язуваннями `self.len` і `self.capacity`, які показують повний
буфер (`self.len == self.capacity`), що порушує інваріант усього
запису `self.len <= self.capacity` після збільшення `self.len`.
Контрприклад наводить найслабше присвоювання-порушник, знайдене
розв'язувачем, тож ви одразу бачите, якої передумови бракує.

## Крок 11 — Теговані літерали для уточненого входу {#step-11-tagged-literals-for-refined-input}

Валідуйте недовірений текст на межі перед конструюванням уточненого
значення:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` повертає `Result<Int, ParseError>`; `.ok()?`
    // перетворює його на `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Константи часу компіляції перевіряються безпосередньо проти уточнення:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // тривіально в межах діапазону
```

## Що ви побудували {#what-you-built}

Обмежений кільцевий буфер, у якого:

- **Місткість** ненульова (тип-уточнення).
- **Індекси** залишаються в межах (уточнення на весь запис).
- **Довжина** обмежена (уточнення на весь запис).
- **`push`** має передумову (`requires`) і дві післяумови.
- **`pop`** має умовні післяумови з використанням `implies`.
- **`sum`** має інваріант циклу та свідчення завершення.
- Кожне зобов'язання доводиться SMT-розв'язувачем через `verum verify`.
- І все це з нульовими витратами під час виконання — предикати стираються під час збирання.

## Куди рухатися далі {#where-to-go-next}

- **[language/refinement-types](/uk/docs/language/refinement-types)** — нормативний довідник.
- **[language/quantifiers](/uk/docs/language/quantifiers)** — `forall` / `exists` в уточненнях.
- **[language/dependent-types](/uk/docs/language/dependent-types)** — коли значення потрібне *всередині* типу.
- **[verification/refinement-reflection](/uk/docs/verification/refinement-reflection)** — чисті допоміжні предикати для властивостей, не властивих SMT безпосередньо.
- **[cookbook/refinements](/uk/docs/cookbook/refinements)** — каталог корисних уточнених типів.
- **[tutorials/verified-data-structure](/uk/docs/tutorials/verified-data-structure)** — більша верифікована структура даних (відсортований список).
- **[verification/smt-routing](/uk/docs/verification/smt-routing)** — як компілятор обирає адаптер або портфель розв'язувачів.
