---
title: "signal"
description: "Linux 및 macOS에서 프로세스 시그널을 구독합니다."
status: partial
locale: "ko"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/ko/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Linux 및 macOS에서 프로세스 시그널을 대기하거나 여러 번의 전달에 걸쳐 구독을 유지하려면 `core.signal`을 사용합니다. 시그널 이름은 `core.sys.signal.Signal`에서 제공됩니다.

## 단일 시그널 대기 {#wait-for-one-signal}

| 함수 | 성공 시 결과 |
| --- | --- |
| `ctrl_c()` | `Signal.Int` 수신 후 `()` |
| `terminate()` | `Signal.Term` 수신 후 `()` |
| `hup()` | `Signal.Hup` 수신 후 `()` |
| `shutdown_signals()` | 처음 관찰된 `Signal.Int`, `Signal.Term` 또는 `Signal.Hup` |
| `wait_for(signals)` | 전달된 슬라이스에 포함된 시그널 중 하나 |

각 함수는 비동기로 동작하며 오류 타입 `SignalStreamError`를 갖는 `Result`를 반환합니다(`ctrl_c`, `terminate`, `hup`은 `Result<(), SignalStreamError>`, `shutdown_signals`와 `wait_for`는 `Result<Signal, SignalStreamError>`). `wait_for`에 빈 슬라이스를 전달하면 `SignalStreamError.EmptySubscription`을 반환합니다.

## 구독 유지 {#keep-a-subscription-open}

`signal_stream(signals)`는 요청된 시그널을 등록하고 `Result<SignalStream, SignalStreamError>`를 반환합니다. 터미널 애플리케이션에서는 창 크기 변경 시그널을 한 번 구독한 뒤 다른 입력과 함께 스트림을 계속 유지할 수 있습니다.

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()`는 대기 중인 알림이 있으면 `Result.Ok(Maybe.Some(signal))`을 반환하고, 없으면 `Result.Ok(Maybe.None)`을 반환합니다. 레지스트리 잠금을 획득한 뒤 전달을 기다리지 않고 즉시 반환합니다.
- `stream.next().await`는 시그널 전달 시 `Maybe.Some(Result.Ok(signal))`을, 폴링 실패 시 `Maybe.Some(Result.Err(error))`를 반환합니다. 빈 스트림은 즉시 `Maybe.None`을 반환합니다. 활성 스트림은 대기 중인 알림이 없을 때 20 ms 비동기 대기(sleep) 후 다시 폴링합니다.
- `SignalStream`은 항목 타입이 `Result<Signal, SignalStreamError>`인 `AsyncIterator`를 구현합니다.

각 구독은 현재 전달 상태에서 시작됩니다. 두 개의 겹치는 구독은 모두 이후의 전달을 관찰할 수 있으며, 한쪽을 폴링하더라도 다른 쪽의 알림은 그대로 유지됩니다. 입력에 같은 시그널을 반복 지정해도 해당 시그널에 대한 구독은 하나만 생성됩니다. 여러 번의 전달이 하나의 알림으로 병합될 수 있습니다.

## 등록 및 오류 {#registration-and-errors}

프로세스는 개별 스트림이 드롭된 후에도 수명 주기 동안 각 커널 감시(watch)를 유지합니다. 동일한 시그널의 처리 방식(disposition)을 직접 변경할 때는 해당 소유자와 조율해야 합니다. 집합을 등록하는 도중 일부가 실패하더라도 이미 성공한 등록은 프로세스 소유로 유지됩니다.

`SignalStreamError.Uncatchable(signal)`은 `Signal.Kill` 또는 `Signal.Stop`을 가리킵니다. `SignalStreamError.OperatingSystem(signal, error)`는 감시 등록이나 폴링 중 발생한 플랫폼 오류를 보존합니다. `SignalStreamError.Poisoned`는 손상된(poisoned) 레지스트리 잠금을 보고합니다. `SignalStreamError.SequenceExhausted(signal)`는 해당 시그널의 알림 시퀀스가 소진되었음을 보고합니다.

## 자동 콜백 {#automatic-callbacks}

macOS 및 Linux에서 `core.sys.signal.on_signal(signal, handler)`는 캡처가 없는 동기 `fn()`을 등록합니다. 런타임 워커가 운영 체제 알림을 수신하고 현재 등록된 콜백을 호출합니다. 워커가 실행되기 전에 프로세스가 동일한 시그널을 여러 번 수신할 수 있으며, 이 배치(batch)에 대해 콜백은 한 번만 실행됩니다. 이후 새로운 등록을 수행하면 앞으로의 전달에 대한 콜백이 교체됩니다.

`raise_signal`은 워커가 콜백을 호출하기 전에 반환될 수 있습니다. 완료 여부를 관찰해야 하는 호출자는 핸들러가 갱신하는 원자적 카운터나 `core.sys.signal.SignalFlag`(`set()`, `clear()`, `take()`, `is_set()`)를 대기할 수 있습니다.

`core.shell.signal.SignalGuard.install(signal, handler)`는 콜백을 가드(guard)와 연결합니다. 현재 가드를 해제하면 이전 운영 체제 처리 방식이 복원됩니다. 이전 가드를 해제하더라도 교체된 새 핸들러는 계속 활성 상태로 남습니다. 데이터를 캡처하는 콜백을 `on_signal`에 전달하면 `SignalError.RequiresOwnedRegistration(signal)`를 반환합니다. 이러한 콜백이 실행되는 위치와 시점을 제어하려면 스코프가 지정된 등록(scoped registration)을 사용하십시오.

## 스코프가 지정된 콜백 전달 {#scoped-callback-delivery}

macOS 및 Linux에서 `core.sys.signal.SignalRegistration.install(signal, handler)`는 감시를 획득하고 동기 `fn()`을 `affine` 등록 객체에 저장합니다. 핸들러는 해당 등록이 유효한 동안 살아 있는 데이터를 캡처할 수 있습니다. 핸들러를 실행할 스레드에서 `dispatch_pending()`을 호출하십시오. 비어 있지 않은 시그널 배치에 대해 콜백을 한 번 실행한 뒤 `Result.Ok(true)`를 반환하며, 감시가 조용한 경우에는 `Result.Ok(false)`를 반환합니다.

`registration.replace(handler)`는 새 콜백이 적용된 등록 객체를 반환합니다. 새 콜백은 대기 중이던 알림도 수신합니다. `close()`를 호출하거나 등록 객체를 드롭하면 이전 처리 방식이 복원됩니다. 스코프가 지정된 등록이 활성 상태인 동안에는 다른 감시나 원시 `ignore_signal` 및 `reset_signal` 연산이 해당 처리 방식을 변경하지 못하도록 막습니다.
활성 감시가 없는 상태에서 `ignore_signal`은 운영 체제의 무시 동작을 설치하고 `reset_signal`은 기본 동작을 복원합니다. 두 함수 모두 `Signal.Kill`과 `Signal.Stop`은 거부합니다.

캡처가 포함된 핸들러를 설치하는 독립 실행형(freestanding) 네이티브 Linux AArch64 애플리케이션은 현재 링크 단계에서 중단됩니다. 해당 할당 및 예외 경로가 메모리 및 I/O 함수와 POSIX 스레드 로컬 스토리지 API를 참조하기 때문입니다.
