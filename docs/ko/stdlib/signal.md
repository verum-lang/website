---
sidebar_position: 3
title: "signal"
description: "Linux 및 macOS에서의 비동기 병합 시그널 스트림, 프로세스 처리 방식(disposition) 및 스코프 지정 시그널 가드."
status: partial
status_detail: "core-tests/signal은 Signal 배리언트 및 POSIX 시그널 번호에 대한 부분적인 인터프리터 커버리지를 갖추고 있으며, 비동기 시그널 스트림 및 프로세스 가드는 언어 적합성 스위트에서 검증됩니다."
locale: "ko"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/ko/docs/stdlib/signal"
---

# `core.signal` — OS 시그널 처리 {#core-signal-os-signal-handling}

Verum의 프로세스 시그널 처리는 Ring 3 (`core.sys.signal` 및 `core.signal`)과 Ring 5
(`core.shell.signal`)에 걸친 세 계층으로 구성됩니다. Linux와 macOS
(`@cfg(any(target_os = "linux", target_os = "macos"))`)에서 `core.signal`은 프로세스가
소유한 커널 감시(watch)로 뒷받침되는 비동기 병합(coalescing) 시그널 구독을 제공하며,
`core.sys.signal`은 시그널 식별자, 동기 콜백 및 원시 처리 방식(disposition)을 노출합니다.

| 계층 | 모듈 | 링 | 플랫폼 | 주요 사용 사례 |
|---|---|---|---|---|
| **처리 방식 및 콜백** | `core.sys.signal` | Ring 3 | Linux, macOS (`Signal` 번호는 Windows에서도 매핑됨) | `Signal` ADT, `SignalFlag`, 원시 처리 방식(`ignore_signal`, `reset_signal`, `raise_signal`), 자동 비캡처 콜백(`on_signal`) 및 스코프 지정 캡처 등록(`SignalRegistration`). |
| **비동기 병합 스트림** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | 단발성 비동기 대기자(`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) 및 다중 시그널 `SignalStream` (`AsyncIterator`). |
| **셸 RAII 가드** | `core.shell.signal` | Ring 5 | Linux, macOS | CLI 및 스크립트 래퍼: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["커널 감시<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## 시그널 처리 API 선택하기 {#choosing-a-signal-api}

| 요구 사항 | API | 플랫폼 / 수명 주기 |
| --- | --- | --- |
| 비동기 서버에서 우아한 종료 또는 리로드 조율(`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux 및 macOS; 커널 감시 기반 병합 비동기 스트림 |
| 지정된 스레드에서 결정론적으로 디스패치되는 캡처 핸들러 | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux 및 macOS; 명시적 폴링을 갖춘 스코프 지정 등록 |
| 프로세스 전역 비캡처 플래그 또는 경량 콜백 | `core.sys.signal.on_signal` + `SignalFlag` | 최소 오버헤드; 시그널 컨텍스트에서 원자적 플래그 설정 |
| 기본 커널 시그널 처리 방식 무시 또는 복원(`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | 프로세스 처리 방식 직접 제어 |
| 종료 시 자동 복원을 갖춘 스코프 지정 CLI / 스크립트 트랩 | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux 및 macOS; `@must_consume` `affine` RAII 가드 |

---

## 빠른 시작 {#quick-start}

### 순수 시그널 메타데이터 및 `SignalFlag` 상태 (OS 시그널 없이 실행 가능) {#pure-signal-helpers}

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

### `select`와 `CancellationToken`을 사용한 우아한 서버 종료 {#graceful-server-shutdown-with-select-and-cancellationtoken}

`shutdown_signals()`를 `core.async.cancellation`의 `CancellationTokenSource`와 결합하여
`SIGINT`, `SIGTERM` 또는 `SIGHUP`이 활성 워커 전반의 조율된 드레인(drain)을 시작하도록
구성합니다:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // 취소될 때까지 연결을 수락하거나 작업 단위를 처리합니다.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // 연결이 끊긴 소켓이 프로세스를 종료시키는 대신 오류를 반환하도록 SIGPIPE를 무시합니다.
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

### `SIGHUP`에서의 실시간 설정 리로드 {#live-configuration-reload-on-sighup}

프로세스를 재시작하지 않고 설정을 리로드하기 위해 반복적인 전달 전반에 걸쳐 영구적인
`SignalStream`을 열어 둡니다:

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

## `Signal` 식별자 (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal`은 표준 POSIX 시그널을 나타냅니다(Windows에서의 `to_raw` 및 `from_raw`용 콘솔 제어 이벤트 매핑 포함). `Debug`, `Display`, `PartialEq`, `Eq`, `Clone`, `Copy`를 구현합니다.

### 배리언트 및 플랫폼 번호 {#variants-and-platform-numbers}

| 배리언트 | POSIX 이름 | Linux | macOS | Windows `to_raw()` | 포착 가능 | 의미 |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | 예 | 터미널 끊김 또는 설정 리로드 |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | 예 | 대화형 인터럽트 (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | 예 | 키보드 종료 (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | 예 | 잘못된 명령어 |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | 예 | 프로세스 중단(abort) |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | 예 | 부동소수점 예외 |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **아니오** | 무조건 프로세스 종료 |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | 예 | 유효하지 않은 메모리 참조 |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | 예 | 읽는 쪽이 없는 파이프나 소켓에 쓰기 |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | 예 | 알람 타이머 만료 |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | 예 | 우아한 종료 요청 |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | 예 | 사용자 정의 시그널 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | 예 | 사용자 정의 시그널 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | 예 | 자식 프로세스 정지 또는 종료 |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | 예 | 정지된 프로세스 재개 |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **아니오** | 무조건 프로세스 정지 |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | 예 | 터미널 정지 (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | 예 | 터미널 창 크기 변경 |

### `Signal` 메서드 {#signal-methods}

| 메서드 | 시그니처 | 동작 |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | 대상 플랫폼의 원시 시그널 번호를 반환합니다(Windows에서 지원되지 않는 시그널은 `-1`). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | 대상 플랫폼 시그널 번호를 `Signal`로 변환하며, 인식되지 않으면 `Maybe.None`을 반환합니다(Windows에서 `0`, `2`, `6`은 `Int`, `Term`, `Abort`로 매핑). |
| `name` | `pure fn name(&self) -> Text` | 표준 POSIX 이름(`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`)을 반환합니다. `Display`와 `Debug`에서도 사용됩니다. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | `Signal.Kill`과 `Signal.Stop`에 대해서는 `false`, 나머지 모든 배리언트에 대해서는 `true`를 반환합니다. |

---

## 비동기 대기 및 스트리밍 (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

`core.signal`의 모든 항목은 `@cfg(any(target_os = "linux", target_os = "macos"))`가 성립할 때만 컴파일됩니다.

### 단발성 비동기 함수 {#one-shot-async-functions}

| 함수 | 시그니처 | 완료 조건 |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | 구독 후 첫 번째 `Signal.Int` 전달 시 |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | 구독 후 첫 번째 `Signal.Term` 전달 시 |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | 구독 후 첫 번째 `Signal.Hup` 전달 시 |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | 첫 번째 `Signal.Int`, `Signal.Term` 또는 `Signal.Hup` 전달 시 |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | `signals`의 시그널 중 하나와 일치하는 첫 번째 전달 시; 빈 슬라이스는 `SignalStreamError.EmptySubscription` 반환 |

### 영구 구독 (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>`는 커널 감시를 설치하기 전에 요청된 모든 시그널을 검증하고, 중복 항목을 제거하며, 각 감시를 갱신하여 구독자의 시작 에포크(epoch)를 기록한 뒤 `SignalStream`을 반환합니다.

| 메서드 / 구현 | 시그니처 | 동작 |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | 프로세스가 소유한 커널 감시에 대해 독립적인 구독 커서를 생성합니다. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | 논블로킹 폴링입니다. 프로세스 레지스트리 뮤텍스를 획득하고 라운드 로빈 커서 순서대로 커널 감시를 비운 뒤 `Maybe.Some(signal)` 또는 `Maybe.None`을 반환합니다. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | 비동기 폴링입니다. 빈 스트림에 대해서는 즉시 `Maybe.None`을 반환하며, 그 외에는 `try_next()`를 폴링하고 조용할 때 20 ms 동안 비동기 대기(sleep)합니다. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | `core.async.async_iterator.AsyncIterator`를 구현하여 `SignalStream.next()`에 위임합니다. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError`는 `Display`와 `Debug`를 구현합니다. 폴링 및 등록 실패는 절대로 시그널 전달을 합성해 내지 않습니다.

| 배리언트 | 원인 |
|---|---|
| `Uncatchable(Signal)` | 구독이 `Signal.Kill` 또는 `Signal.Stop`을 요청했습니다. 감시를 설치하기 전에 사전 검증됩니다. |
| `OperatingSystem(Signal, OSError)` | 플랫폼 `SignalWatch` 설치 또는 드레인 중 OS 오류가 발생했습니다. |
| `Poisoned` | 잠긴 상태에서 패닉이 발생해 프로세스 전역 시그널 레지스트리 뮤텍스가 포이즈닝되었습니다. |
| `SequenceExhausted(Signal)` | `Signal`의 64비트 전달 에포크 카운터가 오버플로되었습니다. 대기 중인 알림은 이 오류가 표면화되기 전에 여전히 전달됩니다. |
| `EmptySubscription` | 빈 시그널 슬라이스로 `wait_for(&[])`를 호출했습니다. |

### 전달 및 소유권 의미론 {#delivery-and-ownership-semantics}

- **병합(coalescing) 알림:** 폴링 사이에 여러 OS 전달이 발생하더라도 비어 있지 않은 커널 드레인당 에포크는 한 번만 전진합니다. `SignalStream`은 알림 스트림이지 개별 `kill(2)` 호출에 대한 무손실 카운터가 아닙니다.
- **독립적인 커서:** 동일한 시그널을 구독하는 겹치는 두 `SignalStream` 값은 각각 자신이 관측한 에포크를 추적합니다. 한쪽을 폴링하여 공유 에포크를 전진시켜도 다른 쪽의 대기 중인 알림을 소비하지 않습니다.
- **이전 전달의 재생 없음:** 스트림을 생성하면 현재 에포크를 기준선으로 설정하므로 `signal_stream(...)` 이전에 전달된 시그널은 재생되지 않습니다.
- **라운드 로빈 공정성:** 각 `try_next()` 호출은 시작 커서를 순환시키므로 시끄러운 시그널 하나가 같은 구독 내 다른 시그널을 기아 상태로 만들지 못합니다.
- **프로세스 수명 감시:** `core.signal`을 통해 설치된 감시는 프로세스 전역 레지스트리에 존재하며 개별 `SignalStream` 값이 드롭된 후에도 설치된 상태로 유지됩니다. 다중 시그널 요청이 커널 설치 도중 실패하더라도 이미 설치된 감시는 레지스트리 소유로 남습니다. `ignore_signal`, `reset_signal` 또는 `SignalRegistration.install`을 직접 호출할 때는 이 소유자와 조율하십시오.

---

## 처리 방식 및 동기 콜백 (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

원시 처리 방식 제어, 시그널 안전한 원자적 플래그, 자동 프로세스 콜백, 또는 지역 상태를 캡처하는 스코프 지정 콜백이 필요할 때는 `core.sys.signal`을 직접 사용하십시오.

### 자유 함수 {#free-functions}

| 함수 | 시그니처 | 플랫폼 및 동작 |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Linux/macOS에서 환경 비의존 프로세스 콜백을 설치합니다. 백그라운드 비동기 워커(`dispatch_async_worker`)가 10 ms마다 감시를 폴링하여 병합된 배치당 핸들러를 한 번 실행합니다. 재등록 시 콜백이 교체됩니다. 캡처 클로저는 `SignalError.RequiresOwnedRegistration(sig)`를 반환합니다. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Linux/macOS에서 `SIG_IGN`을 설치합니다(또는 활성 자동 감시를 갱신). `Kill`과 `Stop`은 거부합니다. `Signal.Pipe`에 흔히 사용됩니다. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Linux/macOS에서 `SIG_DFL`을 복원합니다(또는 활성 자동 감시를 갱신). `Kill`과 `Stop`은 거부합니다. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | `kill(getpid(), signum)`을 통해 현재 프로세스에 `sig`를 전송합니다. 자동 워커가 콜백 호출을 마치기 전에 반환될 수 있습니다. |

### `SignalFlag` — 원자적 시그널 안전 플래그 {#signalflag-atomic-signal-safe-flag}

`raise_signal`은 백그라운드 시그널 워커가 `on_signal` 콜백을 실행하기 전에 반환될 수 있으므로, 핸들러에서 메인 루프로의 완료 알림은 `SignalFlag`(`Acquire`/`Release`/`AcqRel` 순서를 갖는 `AtomicBool` 기반; `Debug`와 `Display` 구현)를 통해 전달하십시오:

| 메서드 | 시그니처 | 순서 및 동작 |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | 미설정 플래그(`false`)를 생성합니다. `static` 바인딩에서 안전합니다. |
| `set` | `fn set(&self)` | 플래그를 설정합니다(`Release`). |
| `clear` | `fn clear(&self)` | 플래그를 해제합니다(`Release`). |
| `take` | `fn take(&self) -> Bool` | 이전 값을 원자적으로 읽고 `false`로 재설정합니다(`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | 현재 플래그 상태를 읽습니다(`Acquire`). |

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

### `SignalRegistration` — 스코프 지정 캡처 콜백 {#signalregistration-scoped-capturing-callbacks}

Linux와 macOS에서 `SignalRegistration`은 OS 처리 방식 감시와 등록 수명 동안 유효한 **지역 데이터를 캡처할 수 있는** 동기 `fn()` 콜백을 모두 소유하는 `affine` 리소스입니다:

| 메서드 | 시그니처 | 동작 |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | `sig`에 대한 OS 처리 방식을 배타적으로 예약하고 `handler`를 바인딩합니다. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | 새 콜백으로 교체합니다. 이미 대기 중인 알림은 교체된 콜백을 호출합니다. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | **호출 스레드**에서 감시를 비웁니다. 비어 있지 않은 배치에 대해 `handler`를 한 번 호출한 후 `Result.Ok(true)`를 반환하고, 조용하면 `Result.Ok(false)`를 반환합니다. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | 설치 전에 활성화되어 있던 OS 처리 방식을 명시적으로 복원합니다. |
| `Drop` | `fn drop(&mut self)` | 등록이 드롭될 때 이전 처리 방식을 자동으로 복원합니다. |

`SignalRegistration`이 활성 상태인 동안에는 해당 시그널의 OS 처리 방식에 대한 배타적 소유권을 보유하므로, `close()`나 드롭이 처리 방식을 복원할 때까지 다른 감시, `ignore_signal` 및 `reset_signal`은 이를 덮어쓸 수 없습니다.

### `SignalError` {#signalerror}

`SignalError`는 `Debug`, `Display`, `Describable`, `PartialEq`, `Eq`를 구현합니다.

| 배리언트 | 원인 |
|---|---|
| `Uncatchable(Signal)` | `Signal.Kill` 또는 `Signal.Stop`을 처리, 무시 또는 재설정하려 했습니다. |
| `InvalidSignal(Int)` | 인식되지 않은 플랫폼 시그널 번호입니다. |
| `RequiresOwnedRegistration(Signal)` | `on_signal`이나 `SignalGuard.install`에 캡처 클로저를 전달했습니다. 대신 `SignalRegistration.install`을 사용하십시오. |
| `RegistrationFailed(Int)` | 커널 감시 또는 `sigaction` 설치/복원에 실패했거나 처리 방식이 이미 배타적으로 예약되었습니다. |
| `RaiseFailed(Signal, Int)` | 전달된 OS `errno` 코드와 함께 `kill(2)`가 실패했습니다. |
| `Unsupported(Signal)` | 대상 플랫폼에서 해당 연산의 백엔드가 없습니다(예: Windows). |

---

## 셸 RAII 가드 (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

CLI 유틸리티 및 스크립트를 위해 `core.shell.signal` (Ring 5)은 `core.sys.signal` 위에 세대 추적 RAII 가드를 계층화합니다:

| 항목 | 시그니처 | 동작 |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | 시그널 등록 세대를 보유합니다. `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)` 및 `Drop`. 현재 가드를 해제하면 이전 OS 처리 방식이 복원되며, 대체된 가드를 해제해도 더 새로운 핸들러는 활성 상태로 남습니다. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 비캡처 프로세스 핸들러를 설치합니다(`on_signal`의 별칭). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | `Signal.Int`용 핸들러를 설치합니다. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | `Signal.Term`용 핸들러를 설치합니다. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | `Signal.Int`, `Signal.Term`, `Signal.Hup`에 대해 `handler`를 설치합니다. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | `body()` 실행 동안 `SignalGuard`를 통해 `handler`를 설치한 뒤 가드를 해제합니다(설치 실패 시 패닉). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `Signal.Int`에 특화된 `with_trap`입니다. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | `body()` 실행 동안 `sig`를 무시하고 이후 `SIG_DFL`을 복원합니다. |

---

## 현재 제한 사항 및 상태 {#current-limitations-and-status}

:::warning{title="독립형(Freestanding) Linux AArch64 캡처 핸들러"}
캡처하는 `SignalRegistration` 핸들러를 설치하는 독립형 네이티브 Linux AArch64 바이너리는 클로저 할당 및 예외 경로가 메모리, I/O 및 POSIX 스레드 로컬 저장소 심볼을 참조하기 때문에 현재 링크 타임에 실패합니다. 비캡처 핸들러와 호스티드 빌드는 영향을 받지 않습니다.
:::

- **Windows 지원 범위:** `Signal.to_raw`와 `Signal.from_raw`는 Windows에서 `Int`, `Term`, `Abort`를 매핑하지만, `core.signal`과 `core.sys.signal`의 콜백/처리 방식 API는 Linux와 macOS에만 백엔드가 있습니다(다른 대상에서는 `SignalError.Unsupported`).
- **배타적 처리 방식 소유권:** 한 번에 하나의 커널 감시(`core.signal`의 전역 레지스트리, `on_signal`, 또는 `SignalRegistration`)만 특정 시그널의 OS 처리 방식을 예약할 수 있습니다.

| 모듈 | 상태 | 테스트 스위트 |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## 함께 보기 {#see-also}

- **[`core.sys`](/ko/docs/stdlib/sys)** — 플랫폼 시스템 콜 계층, `OSError` 및 `SignalWatch` 내부 구현.
- **[`core.async`](/ko/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken` 및 타이머.
- **[`core.shell`](/ko/docs/stdlib/shell)** — 스크립팅 헬퍼 및 `core.shell.signal`.
- **[`core.sync`](/ko/docs/stdlib/sync)** — `SignalFlag`와 `DeliveryEpoch`를 뒷받침하는 원자적 프리미티브.
- **[`core.runtime`](/ko/docs/stdlib/runtime)** — 자동 시그널 콜백을 구동하는 워커 풀.
