---
sidebar_position: 1
title: "Асинхронні команди та підписки"
description: "Побічні ефекти в стилі Verum — матеріалізовані, скасовні, асинхронні."
locale: "uk"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/uk/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Посібник із Command та Subscription у core.term.app; core-tests/term/app/command має статус stable, тоді як підписки та повне виконання циклу подій залишаються зі статусом unverified в INVENTORY.md."
---

# Асинхронні команди та підписки {#async-commands-subscriptions}

Дуальність `Command` / `Subscription` — це спосіб, у який TUI-застосунок залишає `update` чистою функцією, водночас виконуючи реальну роботу: мережеві запити, дискові операції, таймери, потоки. Ця сторінка є практичним посібником; опис самих типів наведено в розділі [шаблон Elm](../concepts/elm-pattern.md).

## Стисло {#tl-dr}

| Потрібно… | Використовуйте |
|---|---|
| Виконати синхронне замикання та перетворити його результат на `Msg` | `perform(thunk)` |
| Запустити асинхронний future та доставити його результат як `Msg` | `task(future)` |
| Кілька команд паралельно | `batch([c1, c2, c3])` |
| Кілька команд послідовно | `sequence([c1, c2, c3])` |
| Одноразовий таймер → Msg через `d` | `tick(d, \|\| Msg.Timeout)` |
| Періодичний тік | `interval(d, \|\| Msg.Tick)` |
| Тік із позначкою часу | `every(d, \|t\| Msg.Clock(t))` |
| Отримувати значення з власного `Heap<dyn Stream<Item = Msg>>` | `sub_from_stream(stream)` |
| Вийти | `quit()` |

Уся асинхронна робота відстежує глобальний `CancellationToken` застосунку — коли користувач виходить, кожен доступний future отримує сповіщення й коректно завершується.

## Приклад: завантаження даних {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Обидва джерела працюють конкурентно; цикл дренує повідомлення по черзі (round-robin).

## Скасування {#cancellation}

Усі завдання, породжені з `Command.Async`, `Command.Tick` та кожного варіанта `Subscription`, відстежують `CancellationToken` застосунку. При виході:

1. Цикл завершується (повертає `Ok(())` або відповідну помилку).
2. `cancel_src.cancel()` перемикає токен у стан скасованого.
3. Кожне активне завдання перевіряє `token.is_cancelled()` і завершується достроково.
4. Їхні клони `Sender<Msg>` видаляються, закриваючи канал.
5. Виконується `model.on_quit()`, після чого відновлюється термінал.

Вам рідко доведеться писати явну обробку скасування; усе вже з'єднано. Якщо вам потрібна нестандартна поведінка (наприклад, утримувати TCP-з'єднання відкритим після виходу з UI), запустіть власне завдання через `core.async.spawn` поза системою команд `Command`.

## Зворотний тиск (backpressure) {#backpressure}

Канал повідомлень є необмеженим. Потік, який генерує повідомлення швидше, ніж цикл устигає виконувати `update`, збільшуватиме буфер каналу аж до вичерпання пам'яті. Два способи запобігти цьому:

1. **Тротлінг / дебаунс на рівні джерела.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Щодо типу потоку, який приймає підписка, див. [Зворотний тиск](../concepts/event-loop.md#backpressure).
2. **Відкидання дублікатів у `update`.** Якщо найновіше `Msg` робить попередні неактуальними, просто ігноруйте застарілий перехід стану.

## Тестування асинхронних команд {#testing-async-commands}

Оскільки `Command` — це *значення*, а не побічний ефект, її можна безпосередньо перевіряти:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Якщо потрібно перевірити повний шлях виконання, перейдіть до інтеграційного тесту зі справжнім середовищем виконання.
