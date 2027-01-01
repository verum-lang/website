---
sidebar_position: 1
title: "Асинхронні команди та підписки"
description: "Побічні ефекти в стилі Verum — матеріалізовані, скасовні, асинхронні."
locale: "uk"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/uk/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Посібник із Command та Subscription у core.term.app; core-tests/term/app/command має статус stable, а core-tests/term/app/subscription має часткове покриття під інтерпретатором (фабрики та опитування AppStream), тоді як виконання живого циклу подій TTY і паритет із нативним AOT відстежуються окремо."
---

# Асинхронні команди та підписки {#async-commands-subscriptions}

Дуальність `Command` / `Subscription` — це спосіб, у який TUI-застосунок залишає `update` чистою функцією, водночас виконуючи реальну роботу: мережеві запити, дискові операції, таймери, потоки. Ця сторінка є практичним посібником; опис самих типів наведено в розділі [шаблон Elm](../concepts/elm-pattern.md).

## Швидкий старт {#quick-start}

Скомпонуйте паралельні (`batch`) та послідовні (`sequence`) команди разом із підписками на таймери (`interval`, `once`, `sub_batch`):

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

## Стисло {#tl-dr}

| Потрібно… | Використовуйте |
|---|---|
| Виконати синхронне замикання та перетворити його результат на `Msg` | `perform(thunk)` |
| Запустити завдання `AppFuture<Msg>` та доставити його результат як `Msg` | `task(app_future)` |
| Кілька команд паралельно | `batch([c1, c2, c3])` |
| Кілька команд послідовно | `sequence([c1, c2, c3])` |
| Одноразовий таймер → Msg через `d` | `tick(d, \|\| Msg.Timeout)` |
| Періодичний тік | `interval(d, \|\| Msg.Tick)` |
| Тік із позначкою часу | `every(d, \|t\| Msg.Clock(t))` |
| Отримувати значення з власного `Heap<dyn AppStream<Msg>>` | `sub_from_stream(stream)` |
| Вийти | `quit()` |

Цикл застосунку (`run` і `run_async` у `core.term.app`) виконує команди й
підписки кооперативно в єдиній черзі `AppPlan`, що опитується з
`noop_context()` на кожному кадрі (до 64 кроків на план за один тік). Коли
модель видає `Command.Quit` або користувач натискає `Ctrl+C`, цикл завершується
й припиняє опитувати активні плани, викликає `model.on_quit()`, відновлює
термінал і вивільняє решту `AppPlan`, коли цикл повертає керування.

## Приклад: завантаження даних {#example-fetch-data}

`task(fut)` приймає будь-який тип, що реалізує `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), а не голий блок `async { ... }` (загальної реалізації з `Future` у `AppFuture` немає):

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

* `init` запускає перше завантаження.
* `update` на повідомленні `Load` запускає наступне завантаження.
* `Loaded(Ok|Err)` фіксує результат. У `update` немає `.await` — лише конструювання значень.

## Приклад: годинник {#example-a-clock}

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
    fn view(&self, f: &mut Frame) { /* показати self.time */ }
}
```

## Приклад: поєднання таймера та потоку {#example-combining-timer-stream}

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

Обидва джерела виконуються кооперативно всередині активної черги `AppPlan` на кожному кадрі.

## Скасування та завершення роботи {#cancellation}

Оскільки `run` / `run_async` володіють кожним активним `AppPlan` безпосередньо в циклі UI (без породження від'єднаних фонових завдань чи MPSC-каналу), завершення роботи є детермінованим:

1. `Command.Quit`, `Ctrl+C`, EOF вводу або помилка термінального вводу-виводу переривають цикл і припиняють опитувати активні `AppPlan`.
2. Виконується `model.on_quit()`.
3. `terminal.restore()` виходить із режиму raw і відновлює екран.
4. Решта `AppPlan` — включно з очікуючими вузлами `AppFuture`, `Tick` і `Subscription` — вивільняються при поверненні з циклу.

Якщо вам потрібен неблокувальний фоновий ввід-вивід (наприклад, мережеві запити, що не повинні затримувати тік UI), запустіть власне завдання через `core.async.spawn`, яке спілкується через обмежений канал, і опитуйте `try_recv()` усередині адаптера `AppFuture` або `AppStream`.

## Зворотний тиск (backpressure) {#backpressure}

Кожен активний `AppPlan` виконується щонайбільше **64 кроки за кадр**, тому швидкий `AppStream` не може викликати голодування рендерингу чи клавіатурного вводу. Утім, тримайте ваші реалізації `AppStream` обмеженими:

1. **Виконуйте тротлінг або коалесценцію всередині адаптера `AppStream`** (або читайте з обмеженого каналу), щоб `poll_msg_next` повертав `Poll.Pending`, щойно вичерпано бюджет поточного кадру.
   Докладніше про кооперативний цикл опитування див. у розділі [Зворотний тиск](../concepts/event-loop.md#backpressure).
2. **Відкидайте дублікати у `update`.** Якщо найновіше `Msg` робить попередні неактуальними, перезаписуйте очікуваний стан безпосередньо.

## Тестування асинхронних команд {#testing-async-commands}

Оскільки `Command` — це *значення*, а не побічний ефект, її можна безпосередньо перевіряти:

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

Якщо потрібно перевірити повний шлях виконання, перейдіть до інтеграційного тесту зі справжнім середовищем виконання.
