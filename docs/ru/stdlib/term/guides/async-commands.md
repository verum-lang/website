---
sidebar_position: 1
title: Асинхронные команды и подписки
description: Побочные эффекты в стиле Verum — овеществлённые, отменяемые, асинхронные.
locale: "ru"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/ru/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Руководство по Command и Subscription в core.term.app; core-tests/term/app/command стабилен, тогда как подписки и полное выполнение цикла событий остаются непроверенными в INVENTORY.md."
---

# Асинхронные команды и подписки {#async-commands-subscriptions}

Дуальность `Command` / `Subscription` позволяет TUI-приложению сохранять `update` чистым и при этом выполнять реальную работу — сеть, диск, таймеры, потоки. Эта страница является практическим руководством; описание самих типов см. в разделе [паттерн Elm](../concepts/elm-pattern.md).

## Краткая сводка {#tl-dr}

| Вам нужно… | Используйте |
|---|---|
| Выполнить синхронный thunk и превратить результат в `Msg` | `perform(thunk)` |
| Запустить асинхронное future, доставив результат как `Msg` | `task(future)` |
| Несколько команд параллельно | `batch([c1, c2, c3])` |
| Несколько команд последовательно | `sequence([c1, c2, c3])` |
| Однократный таймер → Msg через `d` | `tick(d, \|\| Msg.Timeout)` |
| Периодический тик | `interval(d, \|\| Msg.Tick)` |
| Тик с отметкой времени | `every(d, \|t\| Msg.Clock(t))` |
| Получение данных из владеемого `Heap<dyn Stream<Item = Msg>>` | `sub_from_stream(stream)` |
| Выход | `quit()` |

Вся асинхронная работа отслеживает глобальный `CancellationToken` приложения — когда пользователь выходит, каждая доступная future-задача получает уведомление и корректно завершается.

## Пример: загрузка данных {#example-fetch-data}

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

Оба источника работают конкурентно; цикл опустошает сообщения по очереди (round-robin).

## Отмена {#cancellation}

Все задачи, запущенные через `Command.Async`, `Command.Tick` и любой вариант `Subscription`, отслеживают `CancellationToken` приложения. При выходе:

1. Цикл прерывается (возвращает `Ok(())` или возникшую ошибку).
2. `cancel_src.cancel()` переводит токен в состояние отмены.
3. Каждая запущенная задача проверяет `token.is_cancelled()` и завершается досрочно.
4. Их клоны `Sender<Msg>` уничтожаются, закрывая канал.
5. Выполняется `model.on_quit()`; терминал восстанавливается.

Писать явную обработку отмены приходится редко — всё уже связано. Если вы делаете что-то нестандартное (например, оставляете TCP-соединение открытым после закрытия интерфейса), запустите собственную задачу через `core.async.spawn` вне системы `Command`.

## Обратное давление {#backpressure}

Канал сообщений не ограничен. Поток, порождающий данные быстрее, чем цикл успевает вызывать `update`, будет растить буфер канала до нехватки памяти. Два решения:

1. **Троттлинг / подавление дребезга (debounce) у источника.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Подробности о типе потока, принимаемого подпиской, см. в разделе [Обратное давление](../concepts/event-loop.md#backpressure).
2. **Отбрасывание дубликатов в `update`.** Если новейшее `Msg` заменяет более старые, просто игнорируйте устаревший переход состояния.

## Тестирование асинхронных команд {#testing-async-commands}

Поскольку `Command` — это *значение*, а не эффект, его можно инспектировать:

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

Если требуется проверить полный цикл выполнения, используйте интеграционный тест с реальной средой выполнения.
