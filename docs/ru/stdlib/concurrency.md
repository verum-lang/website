---
sidebar_position: 5
title: concurrency
description: "Процессы π-исчисления и сеансовые типы — формальные основы параллелизма."
status: regression-only
locale: "ru"
canonicalId: "stdlib/concurrency"
canonicalSha256: "2f753be395ade1f7"
slug: "/ru/docs/stdlib/concurrency"
---

# `core.concurrency` — Алгебра процессов и сеансовые типы {#core-concurrency-process-algebra-session-types}

Формальные модели для параллельных вычислений: **π-исчисление** (для
семантики процессов) и **сеансовые типы** (для структурированного описания
протоколов). Используются внутри компилятора для анализа отсутствия
взаимных блокировок (deadlock-freedom), а также в пользовательском коде,
рассуждающем о протоколах на уровне типов.

| Файл | Содержимое |
|---|---|
| `process.vr` | `Process` (π-исчисление), `substitute` |
| `session.vr` | `Protocol` (сеансовые типы), `dual`, `compatible` |

Для примитивов параллельного выполнения во время работы программы (потоков,
задач, каналов) см. [`async`](/ru/docs/stdlib/async) и [`sync`](/ru/docs/stdlib/sync).

---

## π-исчисление — `process.vr` {#π-calculus-process-vr}

### Алгебра термов `Process` {#process-term-algebra}

```verum
type Process is
    | Zero                                                               // 0 — инертный процесс
    | Par      { left: Heap<Process>, right: Heap<Process> }             // P | Q   — параллельная композиция
    | Restrict { name: Text, body: Heap<Process> }                       // (νx) P  — ограничение имени
    | Send     { channel: Text, message: Text, cont: Heap<Process> }     // x⟨y⟩. P — отправка значения y в канал x
    | Recv     { channel: Text, binder: Text, cont: Heap<Process> }      // x(z). P — приём из канала x, связывание z
    | Replicate{ inner: Heap<Process> };                                 // !P      — бесконечная репликация
```

### Умные конструкторы {#smart-constructors}

```verum
proc_zero() -> Process
proc_par(p: Process, q: Process) -> Process
proc_restrict(name: Text, body: Process) -> Process
proc_send(channel: Text, message: Text, cont: Process) -> Process
proc_recv(channel: Text, binder: Text, cont: Process) -> Process
proc_replicate(inner: Process) -> Process
```

### Подстановка {#substitution}

```verum
substitute(p: Process, from: Text, to: Text) -> Process   // с предотвращением захвата имён
```

### Правило COMM {#comm-rule}

Характеристическая редукция π-исчисления:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Транслируется напрямую: `proc_par(proc_send("x", "y", P), proc_recv("x", "z", Q))`
редуцируется в `proc_par(P, substitute(Q, "z", "y"))` при совпадении имён каналов.

---

## Сеансовые типы — `session.vr` {#session-types-session-vr}

Описывают протоколы обмена сообщениями на уровне типов. Сеансовый тип —
это «контракт», которому обязуется следовать канал.

### `Protocol` {#protocol}

```verum
type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }       // !T. Rest — отправить T, затем Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }       // ?T. Rest — принять T, затем Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — предложить выбор
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — сделать выбор
    | End;                                                  // конец протокола
```

### Умные конструкторы {#smart-constructors-1}

```verum
send(payload: Text, rest: Protocol) -> Protocol
recv(payload: Text, rest: Protocol) -> Protocol
offer(left: Protocol, right: Protocol) -> Protocol
select(left: Protocol, right: Protocol) -> Protocol
end() -> Protocol
```

### Двойственность и совместимость {#duality-and-compatibility}

```verum
dual(p: Protocol) -> Protocol
    // send ↔ recv, offer ↔ select, end ↔ end
compatible(a: Protocol, b: Protocol) -> Bool
    // совместимы тогда и только тогда, когда b == dual(a)
protocols_equal(a: Protocol, b: Protocol) -> Bool
```

### Пример — протокол «вход и последующий запрос» {#example-login-then-query-protocol}

```verum
// Представление со стороны клиента
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // ветка успеха
                 recv("ErrorCode", end())));       // ветка ошибки

// Представление со стороны сервера должно быть в точности dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Компилятор использует сеансовые типы в модуле `verum_types.session_types`
для проверки типов при работе с каналами в `async`-коде — выявляя
взаимные блокировки, пропущенные рукопожатия и нарушения протокола на
этапе компиляции.

---

## Почему формальные модели находятся здесь {#why-formal-models-live-here}

π-исчисление и сеансовые типы являются **семантическими основами**, а не
примитивами времени выполнения. Они представлены в виде типов данных Verum,
чтобы вы могли:

- **Моделировать** параллельные системы символически до их реализации.
- **Верифицировать**, что конкретная реализация уточняет свою спецификацию.
- **Транслировать** модели между системами, использующими разные
  исчисления параллелизма (CSP ↔ π-исчисление ↔ акторы).
- **Доказывать свойства** (отсутствие взаимных блокировок, отсутствие
  обращения к каналу после закрытия, прогресс), опираясь на алгебру термов
  и стандартные тактики бисимуляции.

Модуль `verum_types.session_types` самого компилятора использует эти
данные для **проверки типов при использовании каналов** в `async`-коде —
взаимные блокировки, пропущенные рукопожатия и нарушения протокола
обнаруживаются на этапе компиляции там, где программист объявляет
протокол канала.

## Типичные паттерны {#common-patterns}

### Клиент-серверный протокол с рекурсией {#a-client-server-protocol-with-recursion}

```verum
// Эхо-сервер: принять Int, отправить Int обратно, повторить в цикле.
fn echo_protocol() -> Protocol {
    let rec = Protocol.Recv { payload: "Int", rest: Heap.new(/* хвост */) };
    // Без отдельного примитива рекурсии количество повторений выражается
    // через репликацию либо развёрнутый конечный префикс.
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Ветвление: «успех или ошибка» {#branching-either-succeed-or-fail}

```verum
// Клиент отправляет учётные данные, после чего сервер предлагает:
//   - успех: отправить данные пользователя, завершить
//   - ошибка: отправить код ошибки, завершить
let client = send("Credentials",
    offer(
        recv("UserData", end()),
        recv("ErrorCode", end()),
    ));
let server = dual(&client);
assert(compatible(&client, &server));
```

`offer` против `select`:

- **`offer(a, b)`** — «выбирает другая сторона; я обрабатываю любой из вариантов»
  (внешний выбор).
- **`select(a, b)`** — «выбираю я; другая сторона обрабатывает выбранный вариант»
  (внутренний выбор).

`dual` меняет местами `offer` ↔ `select` в соответствии со сменой направления.

### Проверка линейности {#linearity-checking}

Сеансовые типы кодируют **линейность** — каждый дескриптор канала может
быть использован ровно один раз до того, как будет поглощён. Проверщик
гарантирует:

- Ни один канал не используется после `end`.
- Ни один канал не остаётся неиспользованным (за исключением протоколов `End`).
- На одном дескрипторе не выполняется двойная отправка или двойной приём.

## Взаимодействие со средой выполнения {#interaction-with-the-runtime}

Во время выполнения код с сеансовыми типами компилируется в обычные операции
с каналами — `send`, `recv`, сопоставление с образцом по тегам `Select`/`Offer`.
Сеансовый тип **стирается**; остаётся простой типизированный канальный
протокол без каких-либо накладных расходов сверх обычной пары
(`Sender<T>`, `Receiver<T>`).

См. [`stdlib/async`](/ru/docs/stdlib/async) для уровня времени выполнения и
[cookbook/channels](/ru/docs/cookbook/channels) для повседневных сценариев
использования.

## Расширенные формы {#extended-forms}

### Редукции π-исчисления {#π-calculus-reductions}

Правило COMM — единственная структурная редукция; конгруэнции расширяют
его:

```
P | 0 ≡ P                                (единичный элемент)
P | Q ≡ Q | P                            (коммутативность)
(P | Q) | R ≡ P | (Q | R)                (ассоциативность)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (вынос области действия)
(νx)(νy)P ≡ (νy)(νx)P                    (перестановочность ограничений)
!P ≡ P | !P                              (развёртывание репликации)
```

Эти конгруэнции заданы по определению. Модуль предоставляет алгебру термов
и подстановку `substitute` с предотвращением захвата имён; он не включает
готовый редуктор или оракул конгруэнции. Такие операции строятся из
`substitute` и сопоставления с образцом по `Process`.

### Многосторонние сеансовые типы {#multi-party-session-types}

Двойственности одной стороны достаточно для двусторонних протоколов; для
протоколов с N участниками используются **глобальные типы** — они
проецируются в локальный тип каждой роли. Текущая модель Verum поддерживает
только бинарные сеансовые типы; многосторонние расширения носят
экспериментальный характер (см. `vcs/specs/L3-extended/multi_party/`).

## Перекрёстные ссылки {#cross-references}

- **[async](/ru/docs/stdlib/async)** — реализация каналов времени выполнения
  (`Sender`/`Receiver`).
- **[sync](/ru/docs/stdlib/sync)** — низкоуровневые примитивы
  синхронизации.
- **[logic](/ru/docs/stdlib/logic)** — линейная логика, метатеория,
  лежащая в основе сеансовых типов (сеансовые типы соответствуют
  высказываниям линейной логики в духе изоморфизма Карри — Ховарда).
- **[control](/ru/docs/stdlib/control)** — ограниченные продолжения; могут
  использоваться для кодирования сеансовых протоколов.
- **[cookbook/channels](/ru/docs/cookbook/channels)** — повседневное
  использование каналов.
- **[language/async-concurrency](/ru/docs/language/async-concurrency)** —
  языковой уровень времени выполнения.
