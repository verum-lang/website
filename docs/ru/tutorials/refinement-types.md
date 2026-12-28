---
sidebar_position: 8
title: Типы-уточнения
description: Постройте верифицированный ограниченный кольцевой буфер и посмотрите, как SMT-решатель доказывает каждый инвариант.
locale: "ru"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
slug: "/ru/docs/tutorials/refinement-types"
---

# Руководство: типы-уточнения {#tutorial-refinement-types}

Типы-уточнения прикрепляют к типу **предикат**. Каждое значение
этого типа должно удовлетворять предикату — это доказывается во время компиляции
SMT-решателем с нулевыми накладными расходами во время выполнения.

В этом руководстве мы построим **верифицированный кольцевой буфер** значений `Int` —
классическую структуру данных, чьи инварианты (ограниченность, неотрицательные
индексы, сохранение ёмкости) являются именно той областью, где типы-уточнения
проявляют себя лучше всего. Вы научитесь:

- Записывать уточнения.
- Видеть, как SMT-решатель принимает простые цели и отвергает невозможные.
- Писать условия `requires` и `ensures`.
- Использовать `invariant` / `decreases` в цикле.
- Повышать уровень верификации функции.

**Время: 45 минут.**

**Предварительные требования:** [Hello, World](/ru/docs/getting-started/hello-world),
начальное знакомство с `@verify`.

## Настройка проекта {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Поместите приведённые ниже определения в `src/main.vr`, затем запустите `verum verify` для проверки контрактов и `verum run --interp src/main.vr` для запуска управляющей программы.

## Шаг 1 — Ваше первое уточнение {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // деление на ноль невозможно
}
```

`Int { self > 0 }` означает «`Int`, для которого выполняется предикат `self > 0`».
Когда вы передаёте значение, SMT-решатель должен доказать
предикат; передача `0` или `-5` вызовет ошибку компиляции.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 доказуемо
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // ОШИБКА КОМПИЛЯЦИИ
    // let zero: PositiveInt = 0;            // ОШИБКА КОМПИЛЯЦИИ
}
```

## Шаг 2 — Спроектируйте кольцевой буфер {#step-2-design-the-ring-buffer}

Кольцевой буфер:

- Имеет фиксированную **ёмкость** (задаётся при создании).
- Хранит до `capacity` элементов в `List<Int>`.
- Имеет индексы `head` и `tail`, которые зацикливаются по модулю.
- Имеет `len` — текущее число занятых слотов.

Вот базовый тип:

```verum
public type RingBuffer is {
    data:     List<Int>,           // выделен заранее, всегда data.len() == capacity
    capacity: Int { self > 0 },    // ненулевая
    head:     Int { 0 <= self && self < self },   // TODO — исправить ниже
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Комментарии `TODO` указывают, что уточнения должны ссылаться на
**другие поля**: `head` должен быть `< capacity`, а `len` должен быть
`<= capacity`. В Verum для этого используется **уточнение всей записи**.

## Шаг 3 — Уточнения всей записи {#step-3-whole-record-refinements}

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
      // учётное тождество:
      (self.head + self.len) % self.capacity == self.tail;
```

Каждое значение `RingBuffer` удовлетворяет каждому предикату. SMT-решатель
будет проверять это при конструировании и каждом изменении.

## Шаг 4 — Конструктор {#step-4-constructor}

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

SMT-решатель должен доказать **все пять** инвариантов для возвращаемого
значения:

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` выделяет список длины `capacity`.
2. `0 <= 0 && 0 < self.capacity` → поскольку `self.capacity > 0`.
3. То же самое для `tail`.
4. `0 <= 0 && 0 <= self.capacity` → тривиально.
5. `(0 + 0) % self.capacity == 0` → тривиально.

Все пять целей относятся к линейной целочисленной арифметике и закрываются автоматически.

## Шаг 5 — `push` с `requires` / `ensures` {#step-5-push-with-requires-ensures}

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

- **`requires`** — вызывающая сторона должна доказать предусловие. Вызов
  `push` для полного буфера является **ошибкой компиляции** (если только вызывающая
  сторона предварительно не докажет, что он не полон).
- **`ensures`** — вызываемая функция должна доказать постусловие.
  `old(self.len)` ссылается на значение **до** вызова.
- SMT-решатель проверяет, что инвариант каждого поля по-прежнему выполняется после
  изменения:
  - `data.len() == capacity` — не изменилось.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` по-прежнему
    `< self.capacity`.
  - `len` — был `< capacity`, теперь `+1`, значит, всё ещё `<= capacity`.
  - Учётное тождество — сохраняется по модульной арифметике.

## Шаг 6 — Безопасный вызов `push` {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // ОШИБКА: не удаётся доказать `self.len < self.capacity`
}
```

Чтобы вызвать `push`, нужно доказать предусловие. Это можно сделать
проверкой:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — доказательство в области видимости
    }
}
```

Или возвращая булево значение:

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

## Шаг 7 — `pop` и условные постусловия {#step-7-pop-and-conditional-postconditions}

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

Условия `ensures` используют оператор импликации спецификации `implies`: «если
результат равен `Some`, то `len` уменьшился на 1; если `None`, `len` не
изменился». SMT-решатель проверяет каждую ветвь.

## Шаг 8 — Добавьте инвариант цикла {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Логическая сумма первых `count` элементов в порядке циклического обхода.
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

- **`invariant`** — предикат, который решатель должен доказать **до начала
  цикла**, **сохранение на каждой итерации** и **при выходе**.
- **`decreases`** — свидетельство завершения. `self.len - i` всегда
  неотрицательно и строго убывает; решатель использует это для
  доказательства завершения цикла.

Вместе инварианты и `decreases` закрывают вопрос полной корректности —
доказывается, что функция **завершается** и возвращает
заданный результат.

## Шаг 9 — Повышение до `@verify(formal)` {#step-9-promote-to-verify-formal}

По умолчанию `verum check` выполняет проверку типов и откатывается к
проверкам во время выполнения для обязательств, которые не удаётся доказать
статически. Чтобы направить все обязательства в SMT-решатель, аннотируйте
каждый метод (или сам тип `RingBuffer` — `@verify(formal)` прикрепляется к
функциям, методам и типам, а не к блокам `implement`) и запустите
`verum verify`:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... тело из шага 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... тело из шага 5
    }

    // Аннотируйте `pop` и `sum` с помощью `@verify(formal)` тем же способом.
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

`verum verify` отчитывается по каждому верифицированному элементу и выводит
итоговую сводку запуска.

## Шаг 10 — Посмотрите на отклонение {#step-10-see-a-rejection}

Уберите `requires` у `push`:

```verum
public fn push(&mut self, value: Int)
    // убрано: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Запуск `verum verify` выводит отчёт по каждой функции с конкретным
контрпримером, если обязательство не проходит. Для минимальной нарушающей
функции вроде `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }` отчёт
имеет следующий вид:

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

Для `push` без предусловия отчёт выведет ту же структуру со связываниями
`self.len` и `self.capacity`, показывающими полный буфер
(`self.len == self.capacity`), который нарушает инвариант всей записи
`self.len <= self.capacity` после инкремента `self.len`. Контрпример
перечисляет наислабейшее нарушающее присваивание, найденное решателем, чтобы
вы могли сразу увидеть, какого предусловия не хватает.

## Шаг 11 — Тегированные литералы для уточнённого ввода {#step-11-tagged-literals-for-refined-input}

Проверяйте недоверенный текст на границе перед конструированием уточнённого
значения:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` возвращает `Result<Int, ParseError>`; `.ok()?`
    // преобразует его в `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Константы времени компиляции проверяются непосредственно на соответствие уточнению:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // тривиально в допустимом диапазоне
```

## Что вы построили {#what-you-built}

Ограниченный кольцевой буфер, в котором:

- **Ёмкость** ненулевая (уточнение).
- **Индексы** остаются в пределах границ (уточнение всей записи).
- **Длина** ограничена (уточнение всей записи).
- **`push`** имеет предусловие (`requires`) и два постусловия.
- **`pop`** имеет условные постусловия с использованием `implies`.
- **`sum`** имеет инвариант цикла и свидетельство завершения.
- Каждое обязательство доказывается SMT-решателем через `verum verify`.
- Всё это с нулевой стоимостью во время выполнения — предикаты стираются при сборке.

## Что изучить дальше {#where-to-go-next}

- **[language/refinement-types](/ru/docs/language/refinement-types)** —
  нормативный справочник.
- **[language/quantifiers](/ru/docs/language/quantifiers)** — `forall` /
  `exists` в уточнениях.
- **[language/dependent-types](/ru/docs/language/dependent-types)** —
  когда нужно значение *внутри* типа.
- **[verification/refinement-reflection](/ru/docs/verification/refinement-reflection)** —
  чистые вспомогательные предикаты для свойств, не входящих в базовую теорию SMT.
- **[cookbook/refinements](/ru/docs/cookbook/refinements)** — каталог
  полезных уточнённых типов.
- **[tutorials/verified-data-structure](/ru/docs/tutorials/verified-data-structure)** —
  более крупная верифицированная структура данных (отсортированный список).
- **[verification/smt-routing](/ru/docs/verification/smt-routing)** —
  как компилятор выбирает адаптер или портфель решателей.
