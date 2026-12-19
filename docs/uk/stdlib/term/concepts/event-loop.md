---
sidebar_position: 3
title: "Цикл подій"
description: "Як події проходять від termios до `update` і як асинхронні команди повертаються назад."
locale: "uk"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "dc0932bb5ec5c7fd"
slug: "/uk/docs/stdlib/term/concepts/event-loop"
---

# Цикл подій {#the-event-loop}

Розуміння циклу середовища виконання — ключ до аналізу продуктивності, впорядкування та конкурентності в TUI-застосунку. На цій сторінці покроково розглянуто один тік циклу від початку до кінця.

## Тік {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Користувач
    participant K as Ядро (tty)
    participant S as EventStream
    participant L as Головний цикл
    participant M as Модель
    participant D as Диспетчер
    participant C as channel&lt;Msg&gt;

    L->>+L: draw(frame) { model.view(frame) }
    L->>C: try_recv (дренувати до 64 повідомлень)
    C-->>L: msgs
    L->>M: update(msg) для кожного повідомлення
    M-->>L: Command
    L->>D: dispatch(Cmd)
    D->>C: send(msg) із запущеного async
    U->>K: натискання клавіші
    K->>S: потік байтів
    L->>S: poll(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>D: dispatch(Cmd)
    L->>L: наступний тік
```

Кожен тік виконує **render → drain → poll** (рендеринг → дренування → опитування). За відсутності навантаження цикл блокується в `poll` щонайбільше на тривалість одного кадру (16 мс за замовчуванням), а потім розблоковується за подією або тайм-аутом — це дає стабільну частоту ~60 FPS навіть у стані спокою, щоб `Subscription.interval` спрацьовував вчасно.

## Бюджет кадру {#frame-budget}

Бюджет за замовчуванням становить 16 мс (~60 FPS). Щоб обрати іншу частоту, наразі це можна налаштувати лише шляхом обгортання застосунку та заміни тайм-ауту опитування; у наступному релізі це буде доступно через `AppOptions`, що передається в `run`.

## Пріоритет повідомлень {#message-priority}

У межах одного тіку дренування виконується **до** опитування подій. Це означає, що повідомлення, згенеровані `Command.Async` або підписками, надходять першими й можуть змінити стан моделі до обробки наступного натискання клавіші користувача. Дренування обмежене (за замовчуванням 64), щоб навіть надмірно активний потік не викликав голодування вводу.

## Асинхронні команди — повний цикл {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|Command.Async(fut)| D["dispatch"]
    D -->|spawn_detached| Task
    Task -->|fut.await| Msg2["Значення Msg"]
    Msg2 -->|try_send| C["channel&lt;Msg&gt;"]
    C --> Loop
    Loop -->|update| NewCmd
```

* **`spawn_detached`** із `core.async.task` розміщує future на виконавці; завдання підпорядковується тому самому `CancellationToken`, що й цикл застосунку.
* **`try_send`** на гарячому шляху працює без блокувань (один запис у чергу MPSC + пробудження).
* Якщо застосунок завершує роботу, токен переходить у стан скасованого, і завдання завершується достроково — жодне повідомлення не доставляється в уже закритий канал.

## Підписки — повний цикл {#subscriptions-round-trip}

Кожен варіант `Subscription` під час запуску виноситься в окреме від'єднане завдання:

| Варіант | Тіло завдання |
|---|---|
| `Interval(d, f)` | `loop { sleep(d).await; tx.try_send(f()) }` |
| `Every(d, f)` | `loop { sleep(d).await; tx.try_send(f(Instant.now())) }` |
| `Once(d, f)` | `sleep(d).await; tx.try_send(f())` |
| `StreamSub(s)` | `for await x in s { tx.try_send(x) }` |
| `Batch([s…])` | запуск одного від'єднаного завдання для кожної вкладеної підписки |

Усі завдання перевіряють `cancel.is_cancelled()` навколо кожного `try_send`, тому `Quit` або `Ctrl+C` коректно їх завершують.

## Гарантії впорядкування {#ordering-guarantees}

* Команди, повернуті з одного виклику `update`, диспетчеризуються в тому порядку, у якому ви записали їх усередині `Batch`/`Sequence`.
* `Sequence(a, b)` гарантує, що `a` завершиться до початку `b`.
* `Batch(a, b)` не надає жодних гарантій щодо порядку; переплетення виконання є довільним.
* Усередині тіку повідомлення дренуються з каналу в порядку FIFO.

## Глобальні гарячі клавіші {#global-hotkeys}

Незалежно від `handle_event`, середовище виконання перехоплює:

* `Ctrl+C` → коректний вихід (подібно до сигналу SIGINT).
* (Заплановано) `Ctrl+Z` → призупинення / відновлення у взаємодії з SIGTSTP/SIGCONT.

Ви можете спробувати вимкнути це, перевизначивши `handle_event`, щоб першим перехопити `Ctrl+C` і поглинути його — однак перевірки середовища виконання відбуваються *до* `handle_event`, тому *неможливо* запобігти виходу за `Ctrl+C` лише через `handle_event`. Майбутній параметр `AppOptions { intercept_ctrl_c: false }` надасть таку можливість.

## Зворотний тиск (backpressure) {#backpressure}

Канал за замовчуванням є необмеженим — швидкі асинхронні виробники можуть випереджати дренування циклу. Якщо це критично, обгорніть своїх виробників методами `throttle`/`debounce` з `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` приймає власний `Heap<dyn Stream<Item = Msg>>`. Передайте потік, який уже має цей тип. Наприклад, застосування `Heap.new` до обмеженого потоку зі `stream_once(7)` створює купу з його конкретним типом. Передача такого значення безпосередньо до `sub_from_stream` спричинить помилку `E400`.
