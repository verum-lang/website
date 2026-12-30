---
sidebar_position: 3
title: Цикл событий
description: Как события проходят путь от termios до update и как асинхронные команды возвращаются обратно.
locale: "ru"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/ru/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Концептуальное руководство по циклу событий core.term; core-tests/term/app/command стабилен, core-tests/term/app/accessibility имеет полный охват, а core-tests/term/event/{keys, types} и app/prompt проходят в интерпретаторе (частичное покрытие), тогда как полноценное выполнение цикла в живом TTY требует отдельной валидации."
---

# Цикл событий {#the-event-loop}

Понимание цикла среды выполнения — ключ к анализу производительности, упорядоченности и конкурентности в TUI-приложении. На этой странице пошагово разобран один полный тик цикла.

## Быстрый старт {#quick-start}

Создайте входные события `Event.Key` и `Event.Resize` и проверьте их вспомогательные методы классификации:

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

## Тик {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Пользователь
    participant K as Ядро (tty)
    participant S as EventStream
    participant L as Главный цикл
    participant Q as Очередь AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: шаг активных планов (до 64 шагов / план, noop_context)
    Q-->>L: готовое Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: постановка AppPlan в очередь
    U->>K: нажатие клавиши
    K->>S: поток байтов
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: постановка AppPlan в очередь
    L->>L: следующий тик
```

Каждый тик выполняет последовательность **рендер → шаг активных планов → опрос**. При отсутствии нагрузки `run_loop` блокируется в `events.poll_result(frame_budget)` на время не более одного кадра (16 мс), а затем разблокируется либо по событию, либо по таймауту — обеспечивая стабильный ритм ~60 FPS даже в простое, чтобы таймеры `Subscription.Interval` и `Once` срабатывали по расписанию.

## Бюджет кадра {#frame-budget}

Бюджет кадра жёстко задан равным 16 мс (~60 FPS) внутри `run` и `run_async`. Приложения, которым нужен иной таймаут опроса, управляют `Terminal` и `EventStream.poll_result` напрямую.

## Приоритет сообщений {#message-priority}

Внутри одного тика активные планы команд и подписок выполняют шаг **до** опроса событий. Поэтому сообщения, порождённые `Command.Async`, таймерами или потоками, обновляют состояние модели до обработки следующего нажатия клавиши. Каждый план ограничен 64 шагами за тик, чтобы активный производитель не мог вызвать голодание терминального ввода.

## Асинхронные команды — полный цикл {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["Очередь AppPlan"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` оборачивает `Heap<dyn AppFuture<Msg>>` (создаваемый через `task(fut)` из `core.term.app.command`), который кооперативно опрашивается на каждом тике внутри `run_loop` с помощью `noop_context()`.
* Когда `poll_msg` возвращает `Poll.Ready(msg)`, сообщение поступает напрямую в `model.update(msg)`, а любая возвращённая команда попадает в очередь активных планов.
* При `Command.Quit` или `Ctrl+C` функция `run_loop` выходит из цикла тиков, вызывает `model.on_quit()` и восстанавливает терминал вызовом `terminal.restore()`.

## Подписки — полный цикл {#subscriptions-round-trip}

`model.subscriptions()` регистрируется при запуске как активный `AppPlan`:

| Вариант | Поведение во время выполнения |
|---|---|
| `Interval(d, f)` | На каждом тике проверяет монотонный `Instant.now()` и испускает `f()` по истечении каждого интервала `d` |
| `Every(d, f)` | То же, что и `Interval`, но передаёт `Instant` тика в `f(now)` |
| `Once(d, f)` | Испускает `f()` один раз по истечении `d` и завершается |
| `StreamSub(s)` | Опрашивает `Heap<dyn AppStream<Msg>>` через `poll_msg_next`, выдавая элементы до `Maybe.None` |
| `Batch([s…])` | Разворачивает дочерние подписки в конкурентные рабочие узлы внутри плана |

При выходе из цикла по `Command.Quit` или `Ctrl+C` опрос активных планов
прекращается, выполняются `model.on_quit()` и `terminal.restore()`, а
оставшиеся планы освобождаются при возврате из цикла.

## Гарантии упорядочения {#ordering-guarantees}

* Команды, возвращённые из одного вызова `update`, ставятся в очередь в том порядке, в котором они записаны внутри `Batch`/`Sequence`.
* `Sequence(a, b)` гарантирует, что `a` завершится до запуска `b`.
* `Batch(a, b)` распределяет дочерние команды без строгого порядка завершения.
* Внутри тика готовые узлы обрабатываются в порядке FIFO в пределах лимита 64 шагов на план.

## Глобальные горячие клавиши {#global-hotkeys}

Независимо от `handle_event`, среда выполнения перехватывает:

* `Ctrl+C` → корректный выход (завершает цикл, вызывает `model.on_quit()` и восстанавливает терминал).
* Приостановка / возобновление по `Ctrl+Z` с поддержкой `SIGTSTP`/`SIGCONT` не реализованы.

Проверка `Ctrl+C` выполняется *до* `handle_event` и является безусловной, поэтому `handle_event` не может её подавить.

## Обратное давление {#backpressure}

Поскольку каждый активный план делает до 64 шагов за тик, быстрые потоки могут исчерпать свой бюджет на тик. Оборачивайте высокочастотных производителей с помощью `throttle`/`debounce` из `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` принимает владеемый `Heap<dyn AppStream<Msg>>`. Передайте поток, который уже имеет этот тип трейт-объекта. Например, применение `Heap.new` к потоку с ограничением частоты из `stream_once(7)` создаёт кучу с его конкретным типом; передача такого значения напрямую в `sub_from_stream` вызывает ошибку `E400`.
