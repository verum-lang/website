---
sidebar_position: 3
title: signal
description: "Асинхронные коалесцирующие потоки сигналов, диспозиции процесса и стражи сигналов с областью действия в Linux и macOS."
status: partial
status_detail: "Набор core-tests/signal имеет частичное покрытие в интерпретаторе для вариантов Signal и номеров сигналов POSIX; асинхронные потоки сигналов и стражи процесса проверяются в наборе тестов соответствия языка."
locale: "ru"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/ru/docs/stdlib/signal"
---

# `core.signal` — обработка сигналов ОС {#core-signal-os-signal-handling}

Обработка сигналов процесса в Verum организована в три уровня, охватывающих
Кольцо 3 (`core.sys.signal` и `core.signal`) и Кольцо 5 (`core.shell.signal`).
В Linux и macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`) модуль
`core.signal` предоставляет асинхронные коалесцирующие подписки на сигналы,
опирающиеся на наблюдатели ядра, принадлежащие процессу, тогда как
`core.sys.signal` открывает идентификаторы сигналов, синхронные обратные
вызовы и сырые диспозиции.

| Уровень | Модуль | Кольцо | Платформа | Основной сценарий |
|---|---|---|---|---|
| **Диспозиции и обратные вызовы** | `core.sys.signal` | Кольцо 3 | Linux, macOS (номера `Signal` также отображены в Windows) | АТД `Signal`, `SignalFlag`, сырые диспозиции (`ignore_signal`, `reset_signal`, `raise_signal`), автоматические незахватывающие обработчики (`on_signal`) и захватывающие регистрации с областью действия (`SignalRegistration`). |
| **Асинхронные коалесцирующие потоки** | `core.signal` | Кольцо 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Однократные асинхронные ожидания (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) и многосигнальный `SignalStream` (`AsyncIterator`). |
| **RAII-стражи для оболочки** | `core.shell.signal` | Кольцо 5 | Linux, macOS | Обёртки для CLI и скриптов: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Выбор API обработки сигналов {#choosing-a-signal-api}

| Задача | API | Платформа / жизненный цикл |
| --- | --- | --- |
| Координировать корректное завершение или перезагрузку в асинхронных серверах (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux и macOS; асинхронные коалесцирующие потоки на базе наблюдателей ядра |
| Захватывающий обработчик с детерминированной диспетчеризацией в выбранном потоке | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux и macOS; регистрация с областью действия и явным опросом |
| Общепроцессный незахватывающий флаг или легковесный обратный вызов | `core.sys.signal.on_signal` + `SignalFlag` | Минимальные накладные расходы; атомарный флаг устанавливается из контекста сигнала |
| Игнорировать или восстанавливать диспозицию сигнала ядра по умолчанию (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Прямое управление диспозицией процесса |
| Перехватчики с областью действия для CLI / скриптов с автоматическим восстановлением при выходе | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux и macOS; RAII-страж `@must_consume` `affine` |

---

## Быстрый старт {#quick-start}

### Чистые метаданные сигналов и состояние `SignalFlag` (выполняется без сигналов ОС) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Корректное завершение сервера через `select` и `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Комбинируйте `shutdown_signals()` с `CancellationTokenSource` из
`core.async.cancellation`, чтобы `SIGINT`, `SIGTERM` или `SIGHUP` запускали
согласованное завершение активных обработчиков:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Принимаем соединения или обрабатываем задачи до отмены.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Игнорируем SIGPIPE, чтобы отключившиеся сокеты возвращали ошибки вместо завершения процесса.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Горячая перезагрузка конфигурации по `SIGHUP` {#live-configuration-reload-on-sighup}

Держите постоянный `SignalStream` открытым на протяжении многократных доставок,
чтобы перезагружать конфигурацию без перезапуска процесса:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## Идентификаторы `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` представляет стандартные сигналы POSIX (с отображением консольных
управляющих событий для `to_raw` и `from_raw` в Windows). Тип реализует
`Debug`, `Display`, `PartialEq`, `Eq`, `Clone` и `Copy`.

### Варианты и платформенные номера {#variants-and-platform-numbers}

| Вариант | Имя POSIX | Linux | macOS | Windows `to_raw()` | Перехватываемый | Значение |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Да | Разрыв терминала или перезагрузка конфигурации |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Да | Интерактивное прерывание (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Да | Выход с клавиатуры (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Да | Недопустимая инструкция |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Да | Аварийное прерывание процесса |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Да | Исключение с плавающей точкой |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Нет** | Безусловное завершение процесса |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Да | Недопустимое обращение к памяти |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Да | Запись в канал или сокет без читателей |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Да | Истечение таймера будильника |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Да | Запрос на корректное завершение |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Да | Пользовательский сигнал 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Да | Пользовательский сигнал 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Да | Дочерний процесс остановлен или завершён |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Да | Продолжение остановленного процесса |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Нет** | Безусловная остановка процесса |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Да | Остановка с терминала (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Да | Изменение размера окна терминала |

### Методы `Signal` {#signal-methods}

| Метод | Сигнатура | Поведение |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Возвращает сырой номер сигнала целевой платформы (`-1` для неподдерживаемых сигналов в Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Преобразует платформенный номер сигнала в `Signal` или `Maybe.None`, если не распознан (`0`, `2` и `6` отображаются в `Int`, `Term` и `Abort` в Windows). |
| `name` | `pure fn name(&self) -> Text` | Возвращает каноническое имя POSIX (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Также используется в `Display` и `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Возвращает `false` для `Signal.Kill` и `Signal.Stop`, и `true` для всех остальных вариантов. |

---

## Асинхронное ожидание и потоки (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Все элементы в `core.signal` компилируются только тогда, когда выполняется
`@cfg(any(target_os = "linux", target_os = "macos"))`.

### Однократные асинхронные функции {#one-shot-async-functions}

| Функция | Сигнатура | Завершается при |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Первой доставке `Signal.Int` после подписки |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Первой доставке `Signal.Term` после подписки |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Первой доставке `Signal.Hup` после подписки |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Первой доставке `Signal.Int`, `Signal.Term` или `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Первой доставке любого сигнала из `signals`; для пустого среза возвращает `SignalStreamError.EmptySubscription` |

### Постоянные подписки (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>`
проверяет каждый запрошенный сигнал до установки какого-либо наблюдателя ядра,
устраняет дубликаты, обновляет каждый наблюдатель для фиксации начальной эпохи
подписчика и возвращает `SignalStream`.

| Метод / Реализация | Сигнатура | Поведение |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Создаёт независимый курсор подписки над принадлежащими процессу наблюдателями ядра. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Неблокирующий опрос. Захватывает мьютекс реестра процесса, считывает наблюдатели ядра по кругу в порядке курсора и возвращает `Maybe.Some(signal)` или `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Асинхронный опрос. Немедленно возвращает `Maybe.None` для пустого потока; иначе опрашивает `try_next()` и асинхронно спит 20 мс, пока сигналов нет. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Реализует `core.async.async_iterator.AsyncIterator`, делегируя в `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` реализует `Display` и `Debug`. Сбои опроса и регистрации
никогда не синтезируют доставку сигнала.

| Вариант | Причина |
|---|---|
| `Uncatchable(Signal)` | Подписка запросила `Signal.Kill` или `Signal.Stop`. Проверяется заранее до установки наблюдателей. |
| `OperatingSystem(Signal, OSError)` | Установка или считывание платформенного `SignalWatch` завершились ошибкой ОС. |
| `Poisoned` | Мьютекс общепроцессного реестра сигналов был отравлен паникой во время удержания блокировки. |
| `SequenceExhausted(Signal)` | 64-битный счётчик эпох доставки для `Signal` переполнился; ожидающие уведомления всё равно доставляются до возникновения этой ошибки. |
| `EmptySubscription` | `wait_for(&[])` был вызван с пустым срезом сигналов. |

### Семантика доставки и владения {#delivery-and-ownership-semantics}

- **Коалесцирующие уведомления:** многократные доставки ОС между опросами сдвигают эпоху один раз за непустое считывание из ядра. `SignalStream` — это поток уведомлений, а не счётчик без потерь отдельных вызовов `kill(2)`.
- **Независимые курсоры:** два пересекающихся значения `SignalStream`, подписанных на один и тот же сигнал, отслеживают каждое свою наблюдаемую эпоху. Опрос одного продвигает общую эпоху, не поглощая ожидающее уведомление другого.
- **Без повтора прошлых доставок:** создание потока фиксирует его базовую линию на текущей эпохе, поэтому сигналы, доставленные до `signal_stream(...)`, не воспроизводятся.
- **Циклическая справедливость:** каждый вызов `try_next()` смещает начальный курсор, чтобы шумный сигнал не мог морить голодом другие сигналы в той же подписке.
- **Наблюдатели на время жизни процесса:** наблюдатели, установленные через `core.signal`, живут в общепроцессном реестре и остаются установленными даже после уничтожения отдельных значений `SignalStream`. Если запрос с несколькими сигналами срывается в процессе установки в ядре, уже установленные наблюдатели остаются во владении реестра. Согласуйте любые прямые вызовы `ignore_signal`, `reset_signal` или `SignalRegistration.install` с этим владельцем.

---

## Диспозиции и синхронные обратные вызовы (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Используйте `core.sys.signal` напрямую, когда требуется сырое управление
диспозициями, безопасный для сигналов атомарный флаг, автоматические
общепроцессные обратные вызовы или ограниченный областью видимости обратный
вызов, захватывающий локальное состояние.

### Свободные функции {#free-functions}

| Функция | Сигнатура | Платформа и поведение |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Устанавливает общепроцессный обратный вызов без окружения в Linux/macOS. Фоновый асинхронный обработчик (`dispatch_async_worker`) опрашивает наблюдатели каждые 10 мс и запускает обработчик один раз на коалесцированную партию. Повторная регистрация заменяет обработчик. Захватывающие замыкания возвращают `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Устанавливает `SIG_IGN` в Linux/macOS (или обновляет активный автоматический наблюдатель). Отклоняет `Kill` и `Stop`. Обычно используется для `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Восстанавливает `SIG_DFL` в Linux/macOS (или обновляет активный автоматический наблюдатель). Отклоняет `Kill` и `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Отправляет `sig` текущему процессу через `kill(getpid(), signum)`. Может вернуться до того, как автоматический обработчик завершит вызов колбэка. |

### `SignalFlag` — атомарный безопасный для сигналов флаг {#signalflag-atomic-signal-safe-flag}

Поскольку `raise_signal` может вернуться до того, как фоновый обработчик
сигналов запустит колбэк `on_signal`, сообщайте о завершении из обработчика в
основной цикл через `SignalFlag` (построенный на `AtomicBool` с упорядочиванием
`Acquire`/`Release`/`AcqRel`; реализует `Debug` и `Display`):

| Метод | Сигнатура | Упорядочивание и поведение |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Создаёт сброшенный флаг (`false`). Безопасен в `static`-привязках. |
| `set` | `fn set(&self)` | Устанавливает флаг (`Release`). |
| `clear` | `fn clear(&self)` | Сбрасывает флаг (`Release`). |
| `take` | `fn take(&self) -> Bool` | Атомарно читает предыдущее значение и сбрасывает его в `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Читает текущее состояние флага (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — захватывающие обратные вызовы с областью действия {#signalregistration-scoped-capturing-callbacks}

В Linux и macOS `SignalRegistration` — это `affine`-ресурс, владеющий как
наблюдателем диспозиции ОС, так и синхронным обратным вызовом `fn()`, который
**может захватывать локальные данные**, действительные на время жизни регистрации:

| Метод | Сигнатура | Поведение |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Резервирует диспозицию ОС исключительно для `sig` и привязывает `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Подменяет обратный вызов; уже ожидающее уведомление вызовет новый обработчик. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Считывает наблюдатель на **вызывающем потоке**. Возвращает `Result.Ok(true)` после однократного вызова `handler` для непустой партии или `Result.Ok(false)` при отсутствии сигналов. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Явно восстанавливает диспозицию ОС, действовавшую до установки. |
| `Drop` | `fn drop(&mut self)` | Автоматически восстанавливает предыдущую диспозицию при уничтожении регистрации. |

Пока `SignalRegistration` активен, он удерживает эксклюзивное владение
диспозицией ОС для этого сигнала: другие наблюдатели, `ignore_signal` и
`reset_signal` не могут перезаписать её до вызова `close()` или уничтожения.

### `SignalError` {#signalerror}

`SignalError` реализует `Debug`, `Display`, `Describable`, `PartialEq` и `Eq`.

| Вариант | Причина |
|---|---|
| `Uncatchable(Signal)` | Попытка перехватить, игнорировать или сбросить `Signal.Kill` или `Signal.Stop`. |
| `InvalidSignal(Int)` | Нераспознанный номер сигнала платформы. |
| `RequiresOwnedRegistration(Signal)` | В `on_signal` или `SignalGuard.install` передано захватывающее замыкание; используйте `SignalRegistration.install`. |
| `RegistrationFailed(Int)` | Сбой установки/восстановления наблюдателя ядра или `sigaction`, либо диспозиция уже эксклюзивно зарезервирована. |
| `RaiseFailed(Signal, Int)` | Сбой `kill(2)` с переданным кодом `errno` ОС. |
| `Unsupported(Signal)` | Операция не имеет бэкенда на целевой платформе (например, в Windows). |

---

## RAII-стражи для оболочки (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Для CLI-утилит и скриптов `core.shell.signal` (Кольцо 5) надстраивает
RAII-стражи с отслеживанием поколений поверх `core.sys.signal`:

| Элемент | Сигнатура | Поведение |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Хранит поколение регистрации сигнала; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` и `Drop`. Освобождение текущего стража восстанавливает предыдущую диспозицию ОС; освобождение устаревшего стража оставляет новый обработчик активным. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Устанавливает незахватывающий обработчик процесса (псевдоним `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Устанавливает обработчик для `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Устанавливает обработчик для `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Устанавливает `handler` для `Signal.Int`, `Signal.Term` и `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Устанавливает `handler` через `SignalGuard` на время выполнения `body()`, затем освобождает страж (паникует при сбое установки). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | Специализация `with_trap` для `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Игнорирует `sig` во время `body()` и затем восстанавливает `SIG_DFL`. |

---

## Текущие ограничения и статус {#current-limitations-and-status}

:::warning{title="Автономные захватывающие обработчики на Linux AArch64"}
Автономный (freestanding) нативный исполняемый файл для Linux AArch64,
устанавливающий захватывающий обработчик `SignalRegistration`, в настоящее время
падает на этапе компоновки, поскольку его пути выделения замыканий и исключений
ссылаются на символы памяти, ввода-вывода и локального хранилища потоков POSIX.
Незахватывающие обработчики и hosted-сборки не затронуты.
:::

- **Покрытие Windows:** `Signal.to_raw` и `Signal.from_raw` отображают `Int`, `Term` и `Abort` в Windows, но `core.signal` и API обратных вызовов/диспозиций в `core.sys.signal` имеют бэкенды только на Linux и macOS (`SignalError.Unsupported` на остальных целях).
- **Эксклюзивное владение диспозицией:** одновременно только один наблюдатель ядра (глобальный реестр `core.signal`, `on_signal` или `SignalRegistration`) может резервировать диспозицию ОС для данного сигнала.

| Модуль | Статус | Набор тестов |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## См. также {#see-also}

- **[`core.sys`](/ru/docs/stdlib/sys)** — платформенные слои системных вызовов, `OSError` и внутренности `SignalWatch`.
- **[`core.async`](/ru/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` и таймеры.
- **[`core.shell`](/ru/docs/stdlib/shell)** — вспомогательные средства для скриптов и `core.shell.signal`.
- **[`core.sync`](/ru/docs/stdlib/sync)** — атомарные примитивы, лежащие в основе `SignalFlag` и `DeliveryEpoch`.
- **[`core.runtime`](/ru/docs/stdlib/runtime)** — пул рабочих потоков, управляющий автоматическими обратными вызовами сигналов.
