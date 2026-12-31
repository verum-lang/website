---
sidebar_position: 5
title: concurrency
description: "Процессы π-исчисления и сеансовые типы — формальные основы параллелизма."
status: partial
status_detail: "Тесты соответствия интерпретатора проходят для core-tests/concurrency/{process,session}, покрывая термы пи-исчисления, свободные имена, подстановку с предотвращением захвата, альфа-эквивалентность, Clone/Eq, дуальность сеансового Protocol, совместимость и структурное равенство. Паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/ru/docs/stdlib/concurrency"
---

# `core.concurrency` — Алгебра процессов и сеансовые типы {#core-concurrency-process-algebra-session-types}

Формальные модели для параллельных вычислений: **π-исчисление** (для семантики процессов) и **сеансовые типы** (для структурированного описания протоколов). Оба модуля являются пользовательским отражением ядер компилятора `verum_types::pi_calculus` и `verum_types::session_types`, предоставляя алгебраические типы данных для моделирования и формального анализа параллельных протоколов непосредственно на Verum.

| Файл | Содержимое |
|---|---|
| `process.vr` | `Process` (π-исчисление), умные конструкторы, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (сеансовые типы), умные конструкторы, `dual`, `compatible`, `protocols_equal` |

Для примитивов параллельного выполнения во время работы программы (потоков, задач, каналов) см. [`async`](/ru/docs/stdlib/async) и [`sync`](/ru/docs/stdlib/sync).

## Выбор модуля конкурентности {#choosing-a-concurrency-module}

| Задача | Модуль | Что предоставляет |
|---|---|---|
| Запуск асинхронных задач, структурированная отмена, каналы, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, ограниченные/неограниченные каналы, `select` |
| Блокировки потоков ОС, атомарные типы, барьеры, wait-free-примитивы | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Моделирование и сравнение параллельных процессов π-исчисления | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` с предотвращением захвата, `alpha_eq` |
| Спецификация и верификация двусторонних коммуникационных протоколов | `core.concurrency.session` | AST сеансового `Protocol`, `dual`, `compatible`, структурное `protocols_equal` |

## Быстрый старт {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. α-эквивалентность π-исчисления игнорирует имена связанных каналов
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Дуальность сеансовых типов проверяет взаимодополняющие протоколы клиента и сервера
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-исчисление — `process.vr` {#π-calculus-process-vr}

### Алгебра термов `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — инертный процесс
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — параллельная композиция
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — ограничение имени
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — отправка значения y в канал x
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — приём из канала x, связывание z
    | Replicate { inner: Heap<Process> };                                // !P      — бесконечная репликация
```

`Process` реализует `PartialEq`, `Eq`, `Clone`, `Display` и `Debug`. Обратите внимание, что `PartialEq` / `Eq` проверяют **структурное (синтаксическое)** равенство: `(νx) P` и `(νy) P[x:=y]` оказываются неравны при сравнении через `==`. Для α-эквивалентности используйте `alpha_eq`.

### Умные конструкторы {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Свободные имена, подстановка и α-эквивалентность {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // с предотвращением захвата
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // α-эквивалентность по уровням де Брёйна
```

- `free_names` собирает каждое имя канала, сообщения или объекта, встречающееся вне области действия объемлющего связывателя `Restrict` или `Recv`.
- `substitute` заменяет свободные вхождения `from` на `to`, α-переименовывая любой связыватель (`Restrict` или `Recv`), который иначе захватил бы `to`.
- `alpha_eq` сравнивает два процесса с точностью до согласованного переименования связанных имён, параллельно обходя оба дерева с уровнями де Брёйна.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // структурное Eq сравнивает написание связывателей буквально
```

### Правило COMM {#comm-rule}

Характеристическая редукция π-исчисления:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Транслируется напрямую: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))` редуцируется в `proc_par(p, substitute(q, "z", "y"))` при совпадении имён каналов.

---

## Сеансовые типы — `session.vr` {#session-types-session-vr}

Описывают протоколы обмена сообщениями на уровне типов. Сеансовый тип — это контракт, которому обязуется следовать конечная точка канала.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — отправить T, затем Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — принять T, затем Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — предложить выбор
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — сделать выбор
    | End;                                                    // конец протокола
```

`Protocol` реализует `PartialEq`, `Eq`, `Clone`, `Display` и `Debug`.

### Умные конструкторы {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Двойственность и совместимость {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // совместимы тогда и только тогда, когда protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Пример — протокол «вход и последующий запрос» {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Представление со стороны клиента
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // ветка успеха
                 recv("ErrorCode", end())));       // ветка ошибки

// Представление со стороны сервера — dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Модуль компилятора `verum_types::session_types` использует эту алгебру сеансовых типов для анализа протоколов каналов — статически выявляя взаимные блокировки, пропущенные рукопожатия и несоответствия протоколу.

---

## Почему формальные модели находятся здесь {#why-formal-models-live-here}

π-исчисление и сеансовые типы являются **семантическими основами**, а не примитивами времени выполнения. Они представлены в виде типов данных Verum, чтобы вы могли:

- **Моделировать** параллельные системы символически до их реализации.
- **Верифицировать**, что конкретная реализация уточняет свою спецификацию.
- **Транслировать** модели между системами, использующими разные исчисления параллелизма (CSP ↔ π-исчисление ↔ акторы).
- **Доказывать свойства** (отсутствие взаимных блокировок, отсутствие обращения к каналу после закрытия, прогресс), опираясь на алгебру термов и стандартные методы бисимуляции.

## Типичные паттерны {#common-patterns}

### Клиент-серверный протокол с конечным развёртыванием {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Развёрнутый конечный префикс эхо-сервера: принять Int, отправить Int обратно, повторить.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Ветвление: «успех или ошибка» {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` против `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — «предложить другой стороне выбор; я обрабатываю любую ветвь, которую она выберет» (внешний выбор).
- **`select(a, b)`** (`S₁ & S₂`) — «выбираю ветвь я; другая сторона обрабатывает выбранный мной вариант» (внутренний выбор).

`dual` меняет местами `offer` ↔ `select` и `send` ↔ `recv` в соответствии со сменой направления, причём `dual(dual(p)) == p`.

### Проверка линейности {#linearity-checking}

Сеансовые типы кодируют **линейность** — каждый дескриптор канала используется ровно один раз на каждом шаге перед переходом к продолжению протокола:

- Ни один канал не используется после `End`.
- Ни один канал не остаётся неиспользованным, пока остаются незавершённые шаги.
- На одном дескрипторе шага не выполняется двойная отправка или двойной приём.

## Взаимодействие со средой выполнения {#interaction-with-the-runtime}

Во время выполнения код с сеансовыми типами компилируется в обычные операции с каналами — `send`, `recv` и сопоставление с образцом по тегам `Select`/`Offer`. Сеансовый тип **стирается**; остаётся типизированный канальный протокол без накладных расходов сверх обычной пары (`Sender<T>`, `Receiver<T>`).

См. [`stdlib/async`](/ru/docs/stdlib/async) для уровня времени выполнения и [cookbook/channels](/ru/docs/cookbook/channels) для повседневных сценариев использования.

## Расширенные формы {#extended-forms}

### Конгруэнции π-исчисления {#π-calculus-congruences}

Правило COMM является основной структурной редукцией; стандартные структурные конгруэнции расширяют его:

```
P | 0 ≡ P                                (единичный элемент)
P | Q ≡ Q | P                            (коммутативность)
(P | Q) | R ≡ P | (Q | R)                (ассоциативность)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (вынос области действия)
(νx)(νy)P ≡ (νy)(νx)P                    (перестановочность ограничений)
!P ≡ P | !P                              (развёртывание репликации)
```

Эти конгруэнции заданы по определению. Модуль `core.concurrency.process` предоставляет алгебру термов, `free_names`, подстановку `substitute` с предотвращением захвата имён и `alpha_eq`; редукторы и проверки конгруэнции строятся поверх этих примитивов через сопоставление с образцом по `Process`.

### Бинарные и многосторонние сеансовые типы {#binary-vs-multi-party-session-types}

Модуль `core.concurrency.session` моделирует **бинарные** (двусторонние) сеансовые типы, где совместимость определяется двойственностью одной стороны (`dual`). Многосторонние (N-сторонние) протоколы описываются проецированием глобальной спецификации протокола в локальные сеансовые типы для каждой роли.

## Статус {#status}

| Файл | Статус | Набор тестов соответствия |
|---|---|---|
| `mod.vr` | **partial** | — (зонтичные реэкспорты) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Перекрёстные ссылки {#cross-references}

- **[async](/ru/docs/stdlib/async)** — реализация каналов времени выполнения (`Sender`/`Receiver`).
- **[sync](/ru/docs/stdlib/sync)** — низкоуровневые примитивы синхронизации.
- **[logic](/ru/docs/stdlib/logic)** — линейная логика, метатеория, лежащая в основе сеансовых типов (сеансовые типы соответствуют высказываниям линейной логики по соответствию Карри — Ховарда).
- **[control](/ru/docs/stdlib/control)** — ограниченные продолжения; могут использоваться для кодирования сеансовых протоколов.
- **[cookbook/channels](/ru/docs/cookbook/channels)** — повседневное использование каналов.
- **[language/async-concurrency](/ru/docs/language/async-concurrency)** — языковой уровень времени выполнения.
