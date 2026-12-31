---
sidebar_position: 3
title: signal
description: "Асинхронні потоки коалесціювальних сигналів, диспозиції процесів і обмежені областю видимості охоронці сигналів у Linux та macOS."
status: partial
status_detail: "core-tests/signal має часткове покриття в інтерпретаторі над варіантами Signal і номерами сигналів POSIX; асинхронні потоки сигналів та охоронці процесів перевіряються в мовному наборі відповідності."
locale: "uk"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/uk/docs/stdlib/signal"
---

# `core.signal` — обробка сигналів ОС {#core-signal-os-signal-handling}

Обробка сигналів процесу у Verum структурована в три шари, що охоплюють Кільце 3
(`core.sys.signal` і `core.signal`) та Кільце 5 (`core.shell.signal`). У Linux і macOS
(`@cfg(any(target_os = "linux", target_os = "macos"))`) модуль `core.signal` надає
асинхронні коалесціювальні підписки на сигнали на базі належних процесу спостерігачів ядра,
тоді як `core.sys.signal` відкриває ідентифікатори сигналів, синхронні зворотні виклики та
сирі диспозиції.

| Шар | Модуль | Кільце | Платформа | Основний сценарій |
|---|---|---|---|---|
| **Диспозиції та зворотні виклики** | `core.sys.signal` | Кільце 3 | Linux, macOS (номери `Signal` також відображено у Windows) | ADT `Signal`, `SignalFlag`, сирі диспозиції (`ignore_signal`, `reset_signal`, `raise_signal`), автоматичні безконтекстні зворотні виклики (`on_signal`) та обмежені реєстрації із захопленням (`SignalRegistration`). |
| **Асинхронні коалесціювальні потоки** | `core.signal` | Кільце 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Одноразові асинхронні очікувачі (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) та багатосигнальний `SignalStream` (`AsyncIterator`). |
| **RAII-охоронці оболонки** | `core.shell.signal` | Кільце 5 | Linux, macOS | Обгортки для CLI та скриптів: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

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

## Вибір API обробки сигналів {#choosing-a-signal-api}

| Потреба | API | Платформа / життєвий цикл |
| --- | --- | --- |
| Координувати плавне завершення або перезавантаження в асинхронних серверах (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux і macOS; асинхронні коалесціювальні потоки на базі спостерігачів ядра |
| Обробник із захопленням контексту, що детерміновано диспетчеризується в обраному потоці | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux і macOS; реєстрація з областю видимості та явним опитуванням |
| Загальнопроцесний прапорець без захоплення або легкий зворотний виклик | `core.sys.signal.on_signal` + `SignalFlag` | Мінімальні накладні витрати; атомарний прапорець встановлюється з контексту сигналу |
| Ігнорувати або відновлювати типову диспозицію сигналу ядра (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Пряме керування диспозицією процесу |
| Пастки з областю видимості для CLI / скриптів з автоматичним відновленням при виході | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux і macOS; RAII-охоронець `@must_consume` `affine` |

---

## Швидкий старт {#quick-start}

### Чисті метадані сигналів і стан `SignalFlag` (виконується без сигналів ОС) {#pure-signal-helpers}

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

### Плавне завершення сервера з `select` і `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Поєднуйте `shutdown_signals()` із `CancellationTokenSource` із `core.async.cancellation`, щоб `SIGINT`, `SIGTERM` або `SIGHUP` ініціювали скоординоване згортання активних обробників:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Приймати з'єднання або обробляти задачі до скасування.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Ігнорувати SIGPIPE, щоб розірвані сокети повертали помилки замість завершення процесу.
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

### Гаряче перезавантаження конфігурації за `SIGHUP` {#live-configuration-reload-on-sighup}

Тримайте постійний `SignalStream` відкритим для багаторазових доставок, щоб перезавантажувати конфігурацію без перезапуску процесу:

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

## Ідентифікатори `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` представляє стандартні сигнали POSIX (із відповідностями консольних подій керування для `to_raw` і `from_raw` у Windows). Він реалізує `Debug`, `Display`, `PartialEq`, `Eq`, `Clone` і `Copy`.

### Варіанти та платформні номери {#variants-and-platform-numbers}

| Варіант | Назва POSIX | Linux | macOS | Windows `to_raw()` | Перехоплюваний | Значення |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Так | Завершення терміналу або перезавантаження конфігурації |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Так | Інтерактивне переривання (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Так | Вихід із клавіатури (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Так | Неприпустима інструкція |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Так | Аварійне переривання процесу |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Так | Виняток рухомої коми |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Ні** | Безумовне завершення процесу |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Так | Некоректне звернення до пам'яті |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Так | Запис у канал або сокет без читачів |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Так | Спрацював таймер будильника |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Так | Запит на плавне завершення |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Так | Сигнал користувача 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Так | Сигнал користувача 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Так | Дочірній процес зупинився або завершився |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Так | Продовжити зупинений процес |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Ні** | Безупинкова зупинка процесу |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Так | Зупинка з термінала (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Так | Змінено розмір вікна термінала |

### Методи `Signal` {#signal-methods}

| Метод | Сигнатура | Поведінка |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Повертає сирий номер сигналу цільової платформи (`-1` для непідтримуваних сигналів у Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Перетворює номер сигналу цільової платформи на `Signal` або повертає `Maybe.None`, якщо він нерозпізнаний (`0`, `2` і `6` відображаються на `Int`, `Term` і `Abort` у Windows). |
| `name` | `pure fn name(&self) -> Text` | Повертає канонічну назву POSIX (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Також використовується в `Display` і `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Повертає `false` для `Signal.Kill` і `Signal.Stop`, та `true` для решти варіантів. |

---

## Асинхронне очікування та потокове читання (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Усі елементи в `core.signal` компілюються лише тоді, коли виконується `@cfg(any(target_os = "linux", target_os = "macos"))`.

### Одноразові асинхронні функції {#one-shot-async-functions}

| Функція | Сигнатура | Завершується при |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Першому надходженні `Signal.Int` після підписки |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Першому надходженні `Signal.Term` після підписки |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Першому надходженні `Signal.Hup` після підписки |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Першому надходженні `Signal.Int`, `Signal.Term` або `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Першому надходженні будь-якого сигналу зі `signals`; повертає `SignalStreamError.EmptySubscription` для порожнього зрізу |

### Постійні підписки (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` перевіряє кожен запитаний сигнал перед інсталяцією будь-якого спостерігача ядра, усуває дублікати, оновлює кожен спостерігач для фіксації початкової епохи підписника й повертає `SignalStream`.

| Метод / Реалізація | Сигнатура | Поведінка |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Створює незалежний курсор підписки над належними процесу спостерігачами ядра. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Неблокувальне опитування. Захоплює м'ютекс реєстру процесу, вичитує спостерігачі ядра в циклічному (round-robin) порядку курсора й повертає `Maybe.Some(signal)` або `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Асинхронне опитування. Негайно повертає `Maybe.None` для порожнього потоку; інакше опитує `try_next()` і асинхронно засинає на 20 мс за тиші. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Реалізує `core.async.async_iterator.AsyncIterator`, делегуючи до `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` реалізує `Display` і `Debug`. Збої опитування чи реєстрації ніколи не синтезують доставку сигналу.

| Варіант | Причина |
|---|---|
| `Uncatchable(Signal)` | Підписка запитала `Signal.Kill` або `Signal.Stop`. Перевіряється заздалегідь перед інсталяцією будь-якого спостерігача. |
| `OperatingSystem(Signal, OSError)` | Інсталяція або вичитування платформного `SignalWatch` завершилися помилкою ОС. |
| `Poisoned` | Глобальний м'ютекс реєстру сигналів процесу був отруєний панікою під час утримання блокування. |
| `SequenceExhausted(Signal)` | 64-бітний лічильник епох доставлення для `Signal` переповнився; очікувані сповіщення все одно доставляються перед появою цієї помилки. |
| `EmptySubscription` | `wait_for(&[])` викликано з порожнім зрізом сигналів. |

### Семантика доставлення та володіння {#delivery-and-ownership-semantics}

- **Коалесціювання сповіщень:** кілька доставок ОС між опитуваннями просувають епоху один раз на непорожнє вичитування ядра. `SignalStream` є потоком сповіщень, а не лічильником без втрат окремих викликів `kill(2)`.
- **Незалежні курсори:** два перекривні значення `SignalStream`, підписані на один і той самий сигнал, відстежують власну спостережену епоху. Опитування одного просуває спільну епоху, не поглинаючи очікуване сповіщення іншого.
- **Без відтворення попередніх доставок:** створення потоку фіксує базовий рівень на поточній епосі, тож сигнали, доставлені до `signal_stream(...)`, не відтворюються.
- **Циклічна справедливість (round-robin):** кожен виклик `try_next()` зсуває початковий курсор, щоб шумний сигнал не міг заглушити інші сигнали в тій самій підписці.
- **Спостерігачі на час життя процесу:** спостерігачі, інстальовані через `core.signal`, живуть у глобальному реєстрі процесу й залишаються активними навіть після знищення окремих значень `SignalStream`. Якщо багатосигнальний запит зазнає невдачі посеред інсталяції в ядрі, уже інстальовані спостерігачі лишаються у власності реєстру. Узгоджуйте будь-які прямі виклики `ignore_signal`, `reset_signal` або `SignalRegistration.install` із цим власником.

---

## Диспозиції та синхронні зворотні виклики (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Використовуйте `core.sys.signal` напряму, коли потрібне керування сирою диспозицією,
безпечний для сигналів атомарний прапорець, автоматичні зворотні виклики процесу або
зворотний виклик із обмеженою областю видимості, що захоплює локальний стан.

### Вільні функції {#free-functions}

| Функція | Сигнатура | Платформа та поведінка |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Встановлює безконтекстний зворотний виклик процесу в Linux/macOS. Фоновий асинхронний воркер (`dispatch_async_worker`) опитує спостерігачі кожні 10 мс і запускає обробник один раз на коалесційовану партію. Повторна реєстрація замінює зворотний виклик. Замикання із захопленням повертають `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Встановлює `SIG_IGN` у Linux/macOS (або оновлює активного автоматичного спостерігача). Відхиляє `Kill` і `Stop`. Зазвичай використовується для `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Відновлює `SIG_DFL` у Linux/macOS (або оновлює активного автоматичного спостерігача). Відхиляє `Kill` і `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Надсилає `sig` поточному процесу через `kill(getpid(), signum)`. Повертається до того, як автоматичний воркер обов'язково завершить виклик обробника. |

### `SignalFlag` — атомарний безпечний для сигналів прапорець {#signalflag-atomic-signal-safe-flag}

Оскільки `raise_signal` може повернутися раніше, ніж фоновий воркер сигналів запустить зворотний виклик `on_signal`, передавайте факт спрацювання з обробника до головного циклу через `SignalFlag` (побудований на `AtomicBool` з упорядкуванням `Acquire`/`Release`/`AcqRel`; реалізує `Debug` і `Display`):

| Метод | Сигнатура | Упорядкування та поведінка |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Створює скинутий прапорець (`false`). Безпечний у зв'язуваннях `static`. |
| `set` | `fn set(&self)` | Встановлює прапорець (`Release`). |
| `clear` | `fn clear(&self)` | Скидає прапорець (`Release`). |
| `take` | `fn take(&self) -> Bool` | Атомарно зчитує попереднє значення та скидає його в `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Зчитує поточний стан прапорця (`Acquire`). |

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

### `SignalRegistration` — зворотні виклики із захопленням у межах області видимості {#signalregistration-scoped-capturing-callbacks}

У Linux і macOS `SignalRegistration` є ресурсом `affine`, що володіє як спостерігачем
диспозиції ОС, так і синхронним зворотним викликом `fn()`, який **може захоплювати локальні
дані**, дійсні протягом часу життя реєстрації:

| Метод | Сигнатура | Поведінка |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Ексклюзивно резервує диспозицію ОС для `sig` і прив'язує `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Підміняє зворотний виклик; будь-яке сповіщення, що вже очікує, викличе заміну. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Вичитує спостерігач у **потоці виклику**. Повертає `Result.Ok(true)` після одноразового виклику `handler` для непорожньої партії, або `Result.Ok(false)` за тиші. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Явно відновлює диспозицію ОС, яка діяла до встановлення. |
| `Drop` | `fn drop(&mut self)` | Автоматично відновлює попередню диспозицію при знищенні реєстрації. |

Доки активний `SignalRegistration`, він утримує виключне володіння диспозицією ОС для цього сигналу: інші спостерігачі, `ignore_signal` і `reset_signal` не можуть перезаписати її, доки `close()` або знищення не відновить диспозицію.

### `SignalError` {#signalerror}

`SignalError` реалізує `Debug`, `Display`, `Describable`, `PartialEq` і `Eq`.

| Варіант | Причина |
|---|---|
| `Uncatchable(Signal)` | Спроба обробити, ігнорувати або скинути `Signal.Kill` чи `Signal.Stop`. |
| `InvalidSignal(Int)` | Нерозпізнаний платформний номер сигналу. |
| `RequiresOwnedRegistration(Signal)` | Передано замикання із захопленням до `on_signal` або `SignalGuard.install`; використовуйте натомість `SignalRegistration.install`. |
| `RegistrationFailed(Int)` | Інсталяція/відновлення спостерігача ядра чи `sigaction` завершилися невдачею, або диспозиція вже ексклюзивно зарезервована. |
| `RaiseFailed(Signal, Int)` | Виклик `kill(2)` завершився помилкою з перенесеним кодом `errno` ОС. |
| `Unsupported(Signal)` | Операція не має бекенду на цільовій платформі (наприклад, Windows). |

---

## RAII-охоронці оболонки (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Для CLI-утиліт і скриптів `core.shell.signal` (Кільце 5) додає поверх `core.sys.signal` RAII-охоронці з відстеженням поколінь:

| Елемент | Сигнатура | Поведінка |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Утримує покоління реєстрації сигналу; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` і `Drop`. Звільнення поточного охоронця відновлює попередню диспозицію ОС; звільнення витісненого охоронця залишає активним новіший обробник. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Встановлює безконтекстний обробник процесу (псевдонім для `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Встановлює обробник для `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Встановлює обробник для `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Встановлює `handler` для `Signal.Int`, `Signal.Term` і `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Встановлює `handler` через `SignalGuard` на час виконання `body()`, а потім звільняє охоронця (панікує, якщо інсталяція не вдалася). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap`, спеціалізований для `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Ігнорує `sig` під час `body()` та відновлює `SIG_DFL` після завершення. |

---

## Поточні обмеження та статус {#current-limitations-and-status}

:::warning{title="Автономні обробники із захопленням у Linux AArch64"}
Автономний (freestanding) нативний бінарний файл Linux AArch64, який встановлює обробник `SignalRegistration` із захопленням, наразі не проходить компонування, оскільки шляхи алокації замикань і винятків посилаються на символи пам'яті, вводу-виведення та локального сховища потоків POSIX. Обробники без захоплення та хостові збірки не зазнають цього впливу.
:::

- **Покриття Windows:** `Signal.to_raw` і `Signal.from_raw` відображають `Int`, `Term` і `Abort` у Windows, але `core.signal` та API зворотних викликів/диспозицій у `core.sys.signal` мають бекенди лише в Linux і macOS (`SignalError.Unsupported` на інших цілях).
- **Ексклюзивне володіння диспозицією:** одночасно лише один спостерігач ядра (глобальний реєстр `core.signal`, `on_signal` або `SignalRegistration`) може резервувати диспозицію ОС для певного сигналу.

| Модуль | Статус | Набір тестів |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Див. також {#see-also}

- **[`core.sys`](/uk/docs/stdlib/sys)** — платформні шари системних викликів, `OSError` і внутрішні механізми `SignalWatch`.
- **[`core.async`](/uk/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` і таймери.
- **[`core.shell`](/uk/docs/stdlib/shell)** — допоміжні засоби для скриптів і `core.shell.signal`.
- **[`core.sync`](/uk/docs/stdlib/sync)** — атомарні примітиви, що лежать в основі `SignalFlag` і `DeliveryEpoch`.
- **[`core.runtime`](/uk/docs/stdlib/runtime)** — пул воркерів, що обслуговує автоматичні зворотні виклики сигналів.
