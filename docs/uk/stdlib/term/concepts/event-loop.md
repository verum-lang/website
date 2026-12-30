---
sidebar_position: 3
title: "Цикл подій"
description: "Як події проходять від termios до update і як асинхронні команди повертаються назад."
locale: "uk"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/uk/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Концептуальний посібник із циклу подій core.term; core-tests/term/app/command має статус stable, core-tests/term/app/accessibility має статус complete, а core-tests/term/event/{keys, types} і app/prompt проходять в інтерпретаторі (partial), тоді як повноцінне виконання циклу в живому TTY потребує окремої валідації."
---

# Цикл подій {#the-event-loop}

Розуміння циклу середовища виконання — ключ до аналізу продуктивності, впорядкування та конкурентності в TUI-застосунку. На цій сторінці покроково розглянуто один тік циклу від початку до кінця.

## Швидкий старт {#quick-start}

Створіть вхідні події `Event.Key` і `Event.Resize` та перевірте їхні допоміжні методи класифікації:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Тік {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Користувач
    participant K as Ядро (tty)
    participant S as EventStream
    participant L as Головний цикл
    participant Q as Черга AppPlan
    participant M as Модель

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: крок активних планів (до 64 кроків / план, noop_context)
    Q-->>L: готовий Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: додати AppPlan до черги
    U->>K: натискання клавіші
    K->>S: потік байтів
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: додати AppPlan до черги
    L->>L: наступний тік
```

Кожен тік виконує **рендеринг → крок активних планів → опитування**. За відсутності навантаження `run_loop` блокується в `events.poll_result(frame_budget)` щонайбільше на тривалість одного кадру (16 мс), а потім розблоковується за подією або тайм-аутом — це дає стабільну частоту ~60 FPS навіть у стані спокою, щоб таймери `Subscription.Interval` та `Once` спрацьовували за розкладом.

## Бюджет кадру {#frame-budget}

Бюджет кадру зафіксовано на рівні 16 мс (~60 FPS) усередині `run` і `run_async`. Застосунки, яким потрібен інший тайм-аут опитування, керують `Terminal` та `EventStream.poll_result` безпосередньо.

## Пріоритет повідомлень {#message-priority}

У межах одного тіку активні плани команд і підписок виконують крок **до** опитування подій. Тому повідомлення, згенеровані `Command.Async`, таймерами чи потоками, оновлюють стан моделі до обробки наступного натискання клавіші. Кожен план обмежено 64 кроками за тік, щоб активний виробник не викликав голодування термінального вводу.

## Асинхронні команди — повний цикл {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["Черга AppPlan"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` обгортає `Heap<dyn AppFuture<Msg>>` (створений через `task(fut)` з `core.term.app.command`), який кооперативно опитується на кожному тіку в `run_loop` за допомогою `noop_context()`.
* Коли `poll_msg` повертає `Poll.Ready(msg)`, повідомлення надходить безпосередньо в `model.update(msg)`, а кожна отримана команда додається до черги активних планів.
* У разі `Command.Quit` або `Ctrl+C` функція `run_loop` виходить із циклу тіків, викликає `model.on_quit()` і відновлює термінал через `terminal.restore()`.

## Підписки — повний цикл {#subscriptions-round-trip}

`model.subscriptions()` реєструється під час запуску як активний `AppPlan`:

| Варіант | Поведінка під час виконання |
|---|---|
| `Interval(d, f)` | На кожному тіку перевіряє монотонний `Instant.now()` і видає `f()` щоразу після спливання `d` |
| `Every(d, f)` | Те саме, що `Interval`, але передає `Instant` тіку до `f(now)` |
| `Once(d, f)` | Видає `f()` один раз після спливання `d` і завершується |
| `StreamSub(s)` | Опитує `Heap<dyn AppStream<Msg>>` через `poll_msg_next`, видаючи елементи до `Maybe.None` |
| `Batch([s…])` | Розгортає дочірні підписки як конкурентні робочі вузли всередині плану |

Коли `Command.Quit` або `Ctrl+C` завершує цикл, активні плани припиняють
опитуватися, виконуються `model.on_quit()` та `terminal.restore()`, а решта
планів вивільняється під час повернення з циклу.

## Гарантії впорядкування {#ordering-guarantees}

* Команди, повернуті з одного виклику `update`, ставляться в чергу в тому порядку, у якому вони записані всередині `Batch`/`Sequence`.
* `Sequence(a, b)` гарантує, що `a` завершиться до початку `b`.
* `Batch(a, b)` розгалужує дочірні команди без суворого порядку завершення.
* Усередині тіку готові вузли опрацьовуються в порядку FIFO в межах ліміту 64 кроків на план.

## Глобальні гарячі клавіші {#global-hotkeys}

Незалежно від `handle_event`, середовище виконання перехоплює:

* `Ctrl+C` → коректний вихід (завершує цикл, викликає `model.on_quit()` і відновлює термінал).
* Призупинення / відновлення за `Ctrl+Z` із підтримкою `SIGTSTP`/`SIGCONT` не реалізовано.

Перевірка `Ctrl+C` виконується *до* `handle_event` і є безумовною, тому `handle_event` не може її приглушити.

## Зворотний тиск (backpressure) {#backpressure}

Оскільки кожен активний план виконує до 64 кроків за тік, швидкі потоки можуть вичерпати свій бюджет на тік. Обгортайте високочастотних виробників за допомогою `throttle`/`debounce` із `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` приймає власний `Heap<dyn AppStream<Msg>>`. Передайте потік, який уже має цей тип трейт-об'єкта. Наприклад, застосування `Heap.new` до обмеженого потоку зі `stream_once(7)` створює купу з його конкретним типом; передача такого значення безпосередньо до `sub_from_stream` спричиняє помилку `E400`.
