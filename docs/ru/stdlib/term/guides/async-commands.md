---
sidebar_position: 1
title: Асинхронные команды и подписки
description: Побочные эффекты в стиле Verum — овеществлённые, отменяемые, асинхронные.
locale: "ru"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/ru/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Руководство по Command и Subscription в core.term.app; core-tests/term/app/command стабилен, а core-tests/term/app/subscription имеет частичное покрытие в интерпретаторе (фабрики и опрос AppStream), тогда как выполнение живого цикла событий TTY и паритет с нативным AOT отслеживаются отдельно."
---

# Асинхронные команды и подписки {#async-commands-subscriptions}

Дуальность `Command` / `Subscription` позволяет TUI-приложению сохранять `update` чистым и при этом выполнять реальную работу — сеть, диск, таймеры, потоки. Эта страница является практическим руководством; описание самих типов см. в разделе [паттерн Elm](../concepts/elm-pattern.md).

## Быстрый старт {#quick-start}

Объедините параллельные (`batch`) и последовательные (`sequence`) команды вместе с подписками на таймеры (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## Краткая сводка {#tl-dr}

| Вам нужно… | Используйте |
|---|---|
| Выполнить синхронный thunk и превратить результат в `Msg` | `perform(thunk)` |
| Запустить задачу `AppFuture<Msg>`, доставив её результат как `Msg` | `task(app_future)` |
| Несколько команд параллельно | `batch([c1, c2, c3])` |
| Несколько команд последовательно | `sequence([c1, c2, c3])` |
| Однократный таймер → Msg через `d` | `tick(d, \|\| Msg.Timeout)` |
| Периодический тик | `interval(d, \|\| Msg.Tick)` |
| Тик с отметкой времени | `every(d, \|t\| Msg.Clock(t))` |
| Получение данных из владеемого `Heap<dyn AppStream<Msg>>` | `sub_from_stream(stream)` |
| Выход | `quit()` |

Цикл приложения (`run` и `run_async` в `core.term.app`) выполняет команды и подписки кооперативно в единой очереди `AppPlan`, опрашиваемой с `noop_context()` на каждом кадре (до 64 шагов на план за тик). Когда модель выдаёт `Command.Quit` или пользователь нажимает `Ctrl+C`, цикл завершается и прекращает опрос активных планов, вызывает `model.on_quit()`, восстанавливает терминал и освобождает оставшиеся `AppPlan` при возврате из цикла.

## Пример: загрузка данных {#example-fetch-data}

`task(fut)` принимает любой тип, реализующий `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), а не голый блок `async { ... }` (автоматической реализации `AppFuture` для произвольного `Future` нет):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` запускает первую загрузку.
* `update` при получении `Load` инициирует новую загрузку.
* `Loaded(Ok|Err)` сохраняет результат. В `update` нет `.await` — только конструирование значений.

## Пример: часы {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* отобразить self.time */ }
}
```

## Пример: объединение таймера и потока {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Оба источника пошагово выполняются кооперативно внутри активной очереди `AppPlan` на каждом кадре.

## Отмена и завершение работы {#cancellation}

Поскольку `run` / `run_async` владеют каждым активным `AppPlan` напрямую в цикле UI (без запуска отсоединённых фоновых задач или MPSC-канала), завершение работы детерминировано:

1. `Command.Quit`, `Ctrl+C`, конец входного потока (EOF) или ошибка терминального ввода-вывода прерывают цикл и прекращают опрос активных `AppPlan`.
2. Выполняется `model.on_quit()`.
3. `terminal.restore()` выходит из raw-режима и восстанавливает экран.
4. Оставшиеся `AppPlan` — включая ожидающие узлы `AppFuture`, `Tick` и `Subscription` — освобождаются при возврате из цикла.

Если вам нужен неблокирующий фоновый ввод-вывод (например, сетевые запросы, которые не должны тормозить тик UI), запустите собственную задачу через `core.async.spawn`, взаимодействующую через ограниченный канал, и опрашивайте `try_recv()` внутри адаптера `AppFuture` или `AppStream`.

## Обратное давление {#backpressure}

Каждый активный `AppPlan` делает не более **64 шагов за кадр**, поэтому быстро порождающий сообщения `AppStream` не может вызвать голодание рендера или обработки клавиатурного ввода. Тем не менее старайтесь делать ваши реализации `AppStream` ограниченными:

1. **Выполняйте троттлинг или объединение событий внутри адаптера `AppStream`** (или читайте из ограниченного канала), чтобы `poll_msg_next` возвращал `Poll.Pending`, как только бюджет текущего кадра исчерпан.
   Подробности о кооперативном цикле опроса см. в разделе [Обратное давление](../concepts/event-loop.md#backpressure).
2. **Отбрасывайте дубликаты в `update`.** Если новейшее `Msg` замещает более старые, просто перезаписывайте ожидающее состояние напрямую.

## Тестирование асинхронных команд {#testing-async-commands}

Поскольку `Command` — это *значение*, а не эффект, его можно инспектировать:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Если требуется проверить полный цикл выполнения, используйте интеграционный тест с реальной средой выполнения.
