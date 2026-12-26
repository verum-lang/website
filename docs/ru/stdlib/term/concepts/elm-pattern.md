---
sidebar_position: 2
title: Паттерн Elm
description: Model / update / view / subscriptions в Verum с полной интеграцией асинхронности.
locale: "ru"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
slug: "/ru/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Концептуальное руководство по архитектуре Model / Command / Subscription модуля core.term.app; core-tests/term/app/command стабилен, а core-tests/term/app/accessibility имеет полный охват, тогда как полный цикл событий и запросы ввода остаются непроверенными в INVENTORY.md."
---

# Паттерн Elm в Verum {#the-elm-pattern-in-verum}

TUI-фреймворк Verum построен вокруг архитектуры Elm (The Elm Architecture, TEA): чистая функция переходов состояния, чистая функция отображения и овеществлённое описание побочных действий (команд) среды выполнения — в отличие от вычислительных свойств времени компиляции в Verum. TEA — это не просто стилистический выбор: именно он даёт фреймворку структурированную конкурентность, детерминированные тесты и безопасную отмену «из коробки».

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Клавиатура / Мышь / Изменение размера"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(Новое состояние)]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Stream · Signal"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Рендер]
    end
```

## Протокол `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

Обязательны только `update` и `view`. Остальные методы имеют разумные реализации по умолчанию.

### `init` {#init}

Возвращает первую команду `Command`, диспетчеризуемую при запуске. Используйте этот метод для загрузки сохранённого состояния, прогрева кэшей или регистрации одноразового приветственного тика.

### `update` {#update}

Должен быть **чистым**. Получив `Msg`, обновите `self` и верните `Command`, описывающую, *что среда выполнения должна сделать дальше*. Не выполняйте здесь ввод-вывод; оформите его как `Command.Async(future)` или `Command.Tick(duration, msg)`.

### `view` {#view}

Должен быть **чистым** и **детерминированным** относительно `self`. Вызывается не чаще одного раза за кадр; мутации вне переданного `Frame` не допускаются.

### `handle_event` {#handleevent}

Преобразует низкоуровневое событие `Event` в высокоуровневое сообщение `Msg`. Верните `None`, чтобы проигнорировать событие. Этот метод также подходит для фильтрации ненужных событий — например, возврата `None` для `Event.Mouse(_)`, если ваше приложение управляется только с клавиатуры.

### `subscriptions` {#subscriptions}

Декларативно описывает источники сообщений, которые среда выполнения должна поддерживать активными: таймеры, потоки, обработчики сигналов. Каждая возвращённая подписка `Subscription` выносится в отдельную отсоединённую задачу, отслеживающую глобальный `CancellationToken`.

### `on_quit` {#onquit}

Вызывается после завершения цикла событий и до восстановления состояния терминала. Используйте его для сброса буферов состояния, записи итоговой сводки и т. п.

## Команды — исходящие действия среды выполнения {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // синхронный thunk
    | Async(Heap<dyn AppFuture<Msg>>)         // асинхронное будущее (future)
    | Batch(List<Command<Msg>>)                     // параллельное разветвление
    | Sequence(List<Command<Msg>>)                  // последовательная цепочка
    | Tick(Duration, fn() -> Msg)                   // отложенный thunk
    | Quit;                                         // выход из среды выполнения
```

### Конструкторы {#builders}

| Фабрика | Пример |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(async { fetch(url).await })` |
| `batch([a, b])` | запускает обе команды параллельно |
| `sequence([a, b])` | `a` завершается до запуска `b` |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | однократный таймер |
| `quit()` | корректное завершение работы |

### Комбинаторы {#combinators}

`Command` предоставляет аппликативный DSL:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // параллельное разветвление
    .then(perform(|| Msg.Ready));       // последовательно
```

`and` поглощает `Noop` и разворачивает вложенные `Batch`; `then` разворачивает вложенные `Sequence`. Оба сохраняют семантику порядка выполнения.

## Подписки — входящие потоки {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Для тика анимации каждые 60 мс передайте колбэк типа `fn() -> Msg` в `interval(Duration.from_millis(60), on_tick)`.
Чтобы объединить часы и наблюдатель файловой системы, передайте владеемый поток наблюдателя в подписку.

```verum
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Модель выполнения {#execution-model}

Внутри `run(model)` вызывает `block_on(run_async(model))`. Асинхронная версия создаёт `CancellationTokenSource`, неограниченный MPSC-канал для `Msg`, запускает начальную команду в среде выполнения и входит в цикл событий:

```mermaid
flowchart LR
    R[Рендер] --> D["Опустошение<br/>try_recv ×N"]
    D --> P["Опрос событий<br/>бюджет 16 мс"]
    P --> R
    P --> U["update при Event→Msg"]
    U --> Disp["Диспетчеризация Cmd"]
    Disp --> D
```

Опустошение канала ограничено на каждом тике (по умолчанию 64 сообщениями), чтобы поток сообщений не приводил к голоданию рендера. Бюджет кадра по умолчанию составляет 16 мс (≈ 60 FPS).

При выходе — по `Command.Quit`, `Ctrl+C` или при исключении в `view` — среда выполнения:

1. отменяет `CancellationToken` (все подписки и асинхронные команды просыпаются и обнаруживают отмену при следующей проверке);
2. вызывает `model.on_quit()`;
3. восстанавливает состояние терминала (выход из альтернативного экрана, выключение raw-режима, показ курсора);
4. возвращает `IoResult<()>` цикла вызывающему коду.

## Тестирование `update` {#testing-update}

Поскольку функция `update` чистая, модульное тестирование предельно просто:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

Функция `view` точно так же тестируется с фиктивными `Frame`/`Buffer`. Снапшот-тестирование сравнивает полученный `Buffer.to_lines()` с эталонным выводом, сохранённым в репозитории — см. [руководство по тестированию](../guides/testing-tui.md).
