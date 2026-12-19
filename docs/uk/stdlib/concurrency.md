---
sidebar_position: 5
title: concurrency
description: "Процеси π-числення та сесійні типи — формальні засади паралелізму."
status: regression-only
locale: "uk"
canonicalId: "stdlib/concurrency"
canonicalSha256: "2f753be395ade1f7"
slug: "/uk/docs/stdlib/concurrency"
---

# `core.concurrency` — Алгебра процесів і сесійні типи {#core-concurrency-process-algebra-session-types}

Формальні моделі паралельних обчислень: **π-числення** (для семантики процесів) і **сесійні типи** (для структурованого опису протоколів). Використовуються компілятором внутрішньо для аналізу відсутності взаємних блокувань (deadlock-freedom), а також у коді користувача, який міркує про протоколи на рівні типів.

| Файл | Вміст |
|---|---|
| `process.vr` | `Process` (π-числення), `substitute` |
| `session.vr` | `Protocol` (сесійні типи), `dual`, `compatible` |

Щодо конкурентності під час виконання (потоки, задачі, канали), див. [`async`](/uk/docs/stdlib/async) і [`sync`](/uk/docs/stdlib/sync).

---

## π-числення — `process.vr` {#π-calculus-process-vr}

### Алгебра термів `Process` {#process-term-algebra}

```verum
type Process is
    | Zero                                                               // 0 — інертний процес
    | Par      { left: Heap<Process>, right: Heap<Process> }             // P | Q   — паралельна композиція
    | Restrict { name: Text, body: Heap<Process> }                       // (νx) P  — обмеження імені
    | Send     { channel: Text, message: Text, cont: Heap<Process> }     // x⟨y⟩. P — надсилання в x значення y
    | Recv     { channel: Text, binder: Text, cont: Heap<Process> }      // x(z). P — прийом з x, зв'язування z
    | Replicate{ inner: Heap<Process> };                                 // !P      — нескінченна реплікація
```

### Розумні конструктори {#smart-constructors}

```verum
proc_zero() -> Process
proc_par(p: Process, q: Process) -> Process
proc_restrict(name: Text, body: Process) -> Process
proc_send(channel: Text, message: Text, cont: Process) -> Process
proc_recv(channel: Text, binder: Text, cont: Process) -> Process
proc_replicate(inner: Process) -> Process
```

### Підстановка {#substitution}

```verum
substitute(p: Process, from: Text, to: Text) -> Process   // без захоплення змінних
```

### Правило COMM {#comm-rule}

Характерна редукція π-числення:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Перекладається безпосередньо: `proc_par(proc_send("x", "y", P), proc_recv("x", "z", Q))` редукується до `proc_par(P, substitute(Q, "z", "y"))` за однакових імен каналів.

---

## Сесійні типи — `session.vr` {#session-types-session-vr}

Описують комунікаційні протоколи на рівні типів. Сесійний тип — це «контракт», якого канал зобов'язується дотримуватися.

### `Protocol` {#protocol}

```verum
type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }       // !T. Rest — надіслати T, далі Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }       // ?T. Rest — отримати T, далі Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — запропонувати вибір
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — зробити вибір
    | End;                                                  // кінець протоколу
```

### Розумні конструктори {#smart-constructors-1}

```verum
send(payload: Text, rest: Protocol) -> Protocol
recv(payload: Text, rest: Protocol) -> Protocol
offer(left: Protocol, right: Protocol) -> Protocol
select(left: Protocol, right: Protocol) -> Protocol
end() -> Protocol
```

### Дуальність і сумісність {#duality-and-compatibility}

```verum
dual(p: Protocol) -> Protocol
    // send ↔ recv, offer ↔ select, end ↔ end
compatible(a: Protocol, b: Protocol) -> Bool
    // сумісні тоді й лише тоді, коли b == dual(a)
protocols_equal(a: Protocol, b: Protocol) -> Bool
```

### Приклад — протокол входу та запиту {#example-login-then-query-protocol}

```verum
// Погляд клієнта
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // гілка успіху
                 recv("ErrorCode", end())));       // гілка помилки

// Погляд сервера має бути точно dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Компілятор використовує сесійні типи в модулі `verum_types.session_types` для перевірки типів використання каналів в `async`-коді — виявляючи взаємні блокування, пропущені рукостискання та порушення протоколу під час компіляції.

---

## Чому формальні моделі містяться тут {#why-formal-models-live-here}

π-числення та сесійні типи — це **семантичні засади**, а не примітиви часу виконання. Вони надаються як типи даних Verum, щоб ви могли:

- **Моделювати** конкурентні системи символьно перед їхньою реалізацією.
- **Верифікувати**, що конкретна реалізація уточнює свою специфікацію.
- **Транслювати** між системами, які використовують різні числення паралельності (CSP ↔ π-числення ↔ актори).
- **Доводити властивості** (відсутність взаємних блокувань, відсутність використання каналу після закриття, прогрес) за допомогою алгебри термів і стандартних тактик бісимуляції.

Власний модуль компілятора `verum_types.session_types` використовує ці дані для **перевірки типів використання каналів** в `async`-коді — взаємні блокування, пропущені рукостискання та порушення протоколу виявляються під час компіляції там, де програміст оголошує протокол каналу.

## Поширені патерни {#common-patterns}

### Клієнт-серверний протокол із рекурсією {#a-client-server-protocol-with-recursion}

```verum
// Ехо-сервер: отримати Int, надіслати Int у відповідь, цикл.
fn echo_protocol() -> Protocol {
    let rec = Protocol.Recv { payload: "Int", rest: Heap.new(/* хвіст */) };
    // Без справжнього примітиву рекурсії подайте кількість повторів
    // через реплікацію або як розгорнутий скінченний префікс.
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Розгалуження: «або успіх, або невдача» {#branching-either-succeed-or-fail}

```verum
// Клієнт надсилає облікові дані, далі сервер пропонує:
//   - успіх: надіслати userdata, завершити
//   - помилка: надіслати код помилки, завершити
let client = send("Credentials",
    offer(
        recv("UserData", end()),
        recv("ErrorCode", end()),
    ));
let server = dual(&client);
assert(compatible(&client, &server));
```

`offer` проти `select`:

- **`offer(a, b)`** — «інша сторона обирає; я обробляю будь-який варіант» (зовнішній вибір).
- **`select(a, b)`** — «я обираю; інша сторона обробляє будь-який варіант» (внутрішній вибір).

`dual` міняє місцями `offer` ↔ `select`, щоб відповідати зміні напрямку.

### Перевірка лінійності {#linearity-checking}

Сесійні типи кодують **лінійність** — кожен дескриптор каналу може бути використаний рівно один раз, перш ніж буде спожитий. Перевіряльник гарантує:

- Жоден канал не використовується після `end`.
- Жоден канал не залишається невикористаним (крім протоколів `End`).
- Відсутність подвійного надсилання або подвійного прийому на одному дескрипторі.

## Взаємодія з середовищем виконання {#interaction-with-the-runtime}

Під час виконання код із сесійними типами компілюється у звичайні операції над каналами — `send`, `recv`, зіставлення зі зразком тегів `Select`/`Offer`. Сесійний тип **стирається**; залишається прямолінійний типізований канальний протокол із нульовими накладними витратами понад звичайну пару (`Sender<T>`, `Receiver<T>`).

Див. [`stdlib/async`](/uk/docs/stdlib/async) щодо рівня часу виконання та [cookbook/channels](/uk/docs/cookbook/channels) щодо повсякденного використання.

## Розширені форми {#extended-forms}

### Редукції π-числення {#π-calculus-reductions}

Правило COMM — єдина структурна редукція; конгруентності розширюють її:

```
P | 0 ≡ P                                    (тотожність)
P | Q ≡ Q | P                                (комутативність)
(P | Q) | R ≡ P | (Q | R)                    (асоціативність)
(νx)(P | Q) ≡ (νx)P | Q       якщо x ∉ fv(Q) (екструзія області видимості)
(νx)(νy)P ≡ (νy)(νx)P                        (обмеження комутують)
!P ≡ P | !P                                  (розгортання реплікації)
```

Ці конгруентності є дефініційними. Модуль надає алгебру термів і підстановку `substitute` без захоплення змінних; він не постачає редуктор або оракул конгруентності. Побудуйте ці операції з `substitute` та зіставлення зі зразком для `Process`.

### Багатосторонні сесійні типи {#multi-party-session-types}

Двосторонньої дуальності достатньо для двопартійних протоколів; для протоколів з N учасниками використовуйте **глобальні типи** — вони проєктуються в локальний тип кожної ролі. Поточна модель Verum підтримує лише бінарні сесійні типи; багатосторонні розширення є експериментальними (див. `vcs/specs/L3-extended/multi_party/`).

## Перехресні посилання {#cross-references}

- **[async](/uk/docs/stdlib/async)** — реалізація каналів часу виконання (`Sender`/`Receiver`).
- **[sync](/uk/docs/stdlib/sync)** — низькорівневі примітиви синхронізації.
- **[logic](/uk/docs/stdlib/logic)** — лінійна логіка, метатеорія, що лежить в основі сесійних типів (сесійні типи є висловленнями лінійної логіки у відповідності на кшталт Каррі–Говарда).
- **[control](/uk/docs/stdlib/control)** — обмежені продовження; можуть використовуватися для кодування сесійних протоколів.
- **[cookbook/channels](/uk/docs/cookbook/channels)** — щоденне використання каналів.
- **[language/async-concurrency](/uk/docs/language/async-concurrency)** — поверхня часу виконання.
