---
sidebar_position: 5
title: concurrency
description: "Процеси π-числення та сесійні типи — формальні засади паралелізму."
status: partial
status_detail: "Тести відповідності інтерпретатора проходять для core-tests/concurrency/{process,session}, охоплюючи терми пі-числення, вільні імена, підстановку без захоплення змінних, альфа-еквівалентність, Clone/Eq, дуальність сесійного Protocol, сумісність і структурну рівність. Паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/uk/docs/stdlib/concurrency"
---

# `core.concurrency` — Алгебра процесів і сесійні типи {#core-concurrency-process-algebra-session-types}

Формальні моделі паралельних обчислень: **π-числення** (для семантики процесів) і **сесійні типи** (для структурованого опису протоколів). Обидва модулі є користувацьким відображенням ядер компілятора `verum_types::pi_calculus` і `verum_types::session_types`, надаючи алгебраїчні типи даних для моделювання та міркувань про конкурентні протоколи безпосередньо у Verum.

| Файл | Вміст |
|---|---|
| `process.vr` | `Process` (π-числення), розумні конструктори, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (сесійні типи), розумні конструктори, `dual`, `compatible`, `protocols_equal` |

Щодо конкурентності під час виконання (потоки, задачі, канали), див. [`async`](/uk/docs/stdlib/async) і [`sync`](/uk/docs/stdlib/sync).

## Вибір модуля конкурентності {#choosing-a-concurrency-module}

| Мета | Модуль | Що надає |
|---|---|---|
| Запуск асинхронних задач, структуроване скасування, канали, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, обмежені/необмежені канали, `select` |
| Блокування потоків ОС, атомарні операції, бар'єри, wait-free-примітиви | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Моделювання та порівняння конкурентних процесів π-числення | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` без захоплення змінних, `alpha_eq` |
| Специфікація та верифікація двосторонніх комунікаційних протоколів | `core.concurrency.session` | AST сесійного `Protocol`, `dual`, `compatible`, структурне `protocols_equal` |

## Швидкий старт {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. α-еквівалентність π-числення ігнорує написання зв'язаних каналів
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Дуальність сесійних типів перевіряє взаємодоповнювальні протоколи клієнта та сервера
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-числення — `process.vr` {#π-calculus-process-vr}

### Алгебра термів `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — інертний процес
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — паралельна композиція
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — обмеження імені
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — надсилання в x значення y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — прийом з x, зв'язування z
    | Replicate { inner: Heap<Process> };                                // !P      — нескінченна реплікація
```

`Process` реалізує `PartialEq`, `Eq`, `Clone`, `Display` і `Debug`. Зверніть увагу, що `PartialEq` / `Eq` перевіряють **структурну (синтаксичну)** рівність: `(νx) P` і `(νy) P[x:=y]` вважаються нерівними за `==`. Для α-еквівалентності використовуйте `alpha_eq`.

### Розумні конструктори {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Вільні імена, підстановка та α-еквівалентність {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // без захоплення змінних
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // α-еквівалентність на рівнях де Брейна
```

- `free_names` збирає кожне ім’я каналу, повідомлення або об’єкта, що зустрічається поза областю видимості охопного зв’язувача `Restrict` або `Recv`.
- `substitute` замінює вільні входження `from` на `to`, α-перейменовуючи будь-який зв’язувач (`Restrict` або `Recv`), який інакше захопив би `to`.
- `alpha_eq` порівнює два процеси з точністю до узгодженого перейменування зв’язаних імен, паралельно обходячи обидва дерева з рівнями де Брейна.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // структурний Eq порівнює написання зв'язувачів буквально
```

### Правило COMM {#comm-rule}

Характерна редукція π-числення:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Перекладається безпосередньо: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))` редукується до `proc_par(p, substitute(q, "z", "y"))` за однакових імен каналів.

---

## Сесійні типи — `session.vr` {#session-types-session-vr}

Описують комунікаційні протоколи на рівні типів. Сесійний тип — це контракт, якого кінцева точка каналу зобов’язується дотримуватися.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — надіслати T, далі Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — отримати T, далі Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — запропонувати вибір
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — зробити вибір
    | End;                                                    // кінець протоколу
```

`Protocol` реалізує `PartialEq`, `Eq`, `Clone`, `Display` і `Debug`.

### Розумні конструктори {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Дуальність і сумісність {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // сумісні тоді й лише тоді, коли protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Приклад — протокол входу та запиту {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Погляд клієнта
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // гілка успіху
                 recv("ErrorCode", end())));       // гілка помилки

// Погляд сервера — це dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Модуль компілятора `verum_types::session_types` використовує цю алгебру сесійних типів для аналізу протоколів каналів — статично виявляючи взаємні блокування, пропущені рукостискання та невідповідності протоколу.

---

## Чому формальні моделі містяться тут {#why-formal-models-live-here}

π-числення та сесійні типи — це **семантичні засади**, а не примітиви часу виконання. Вони надаються як типи даних Verum, щоб ви могли:

- **Моделювати** конкурентні системи символьно перед їхньою реалізацією.
- **Верифікувати**, що конкретна реалізація уточнює свою специфікацію.
- **Транслювати** між системами, які використовують різні числення паралельності (CSP ↔ π-числення ↔ актори).
- **Доводити властивості** (відсутність взаємних блокувань, відсутність використання каналу після закриття, прогрес) за допомогою алгебри термів і стандартних технік бісимуляції.

## Поширені патерни {#common-patterns}

### Клієнт-серверний протокол зі скінченним розгортанням {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Розгорнутий скінченний префікс ехо-сервера: отримати Int, надіслати Int у відповідь, повторити.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Розгалуження: «або успіх, або невдача» {#branching-either-succeed-or-fail}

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

`offer` проти `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — «запропонувати іншій стороні вибір; я обробляю будь-яку гілку, яку вона обере» (зовнішній вибір).
- **`select(a, b)`** (`S₁ & S₂`) — «я обираю гілку; інша сторона обробляє ту, яку я оберу» (внутрішній вибір).

`dual` міняє місцями `offer` ↔ `select` і `send` ↔ `recv`, щоб відповідати зміні напрямку, і `dual(dual(p)) == p`.

### Перевірка лінійності {#linearity-checking}

Сесійні типи кодують **лінійність** — кожен дескриптор каналу використовується рівно один раз на кожному кроці перед переходом до протоколу-продовження:

- Жоден канал не використовується після `End`.
- Жоден канал не залишається невикористаним, доки залишаються кроки.
- Відсутність подвійного надсилання або подвійного прийому на одному дескрипторі кроку.

## Взаємодія з середовищем виконання {#interaction-with-the-runtime}

Під час виконання код із сесійними типами компілюється у звичайні операції над каналами — `send`, `recv` і зіставлення зі зразком тегів `Select`/`Offer`. Сесійний тип **стирається**; залишається типізований канальний протокол без жодних накладних витрат понад звичайну пару (`Sender<T>`, `Receiver<T>`).

Див. [`stdlib/async`](/uk/docs/stdlib/async) щодо рівня часу виконання та [cookbook/channels](/uk/docs/cookbook/channels) щодо повсякденного використання.

## Розширені форми {#extended-forms}

### Конгруентності π-числення {#π-calculus-congruences}

Правило COMM — основна структурна редукція; стандартні структурні конгруентності розширюють її:

```
P | 0 ≡ P                                (тотожність)
P | Q ≡ Q | P                            (комутативність)
(P | Q) | R ≡ P | (Q | R)                (асоціативність)
(νx)(P | Q) ≡ (νx)P | Q       якщо x ∉ fv(Q) (екструзія області видимості)
(νx)(νy)P ≡ (νy)(νx)P                    (обмеження комутують)
!P ≡ P | !P                              (розгортання реплікації)
```

Ці конгруентності є дефініційними. `core.concurrency.process` надає алгебру термів, `free_names`, підстановку без захоплення змінних `substitute` і `alpha_eq`; будуйте редуктори або перевірки конгруентності поверх цих примітивів через зіставлення зі зразком для `Process`.

### Бінарні та багатосторонні сесійні типи {#binary-vs-multi-party-session-types}

`core.concurrency.session` моделює **бінарні** (двосторонні) сесійні типи, де дуальність однієї сторони (`dual`) визначає сумісність. Багатосторонні (N-сторонні) протоколи опрацьовуються шляхом проєктування глобальної специфікації протоколу на локальні сесійні типи для кожної ролі.

## Статус {#status}

| Файл | Статус | Набір тестів відповідності |
|---|---|---|
| `mod.vr` | **partial** | — (парасолькові реекспорти) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Перехресні посилання {#cross-references}

- **[async](/uk/docs/stdlib/async)** — реалізація каналів часу виконання (`Sender`/`Receiver`).
- **[sync](/uk/docs/stdlib/sync)** — низькорівневі примітиви синхронізації.
- **[logic](/uk/docs/stdlib/logic)** — лінійна логіка, метатеорія, що лежить в основі сесійних типів (сесійні типи відповідають висловленням лінійної логіки за відповідністю Каррі–Говарда).
- **[control](/uk/docs/stdlib/control)** — обмежені продовження; можуть використовуватися для кодування сесійних протоколів.
- **[cookbook/channels](/uk/docs/cookbook/channels)** — щоденне використання каналів.
- **[language/async-concurrency](/uk/docs/language/async-concurrency)** — поверхня часу виконання.
