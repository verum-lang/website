---
sidebar_position: 1
title: 비동기 명령과 구독
description: "Verum 방식의 부수 효과 처리 — 구체화되고, 취소 가능하며, 비동기로 동작합니다."
locale: "ko"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/ko/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app의 Command 및 Subscription 가이드입니다. core-tests/term/app/command는 stable 상태이지만, 구독과 전체 이벤트 루프 실행은 INVENTORY.md에서 미검증 상태로 남아 있습니다."
---

# 비동기 명령과 구독 {#async-commands-subscriptions}

`Command` / `Subscription` 이중 구조는 TUI 앱이 네트워크, 디스크, 타이머, 스트림과
같은 실제 작업을 수행하면서도 `update`를 순수하게 유지하는 방법입니다. 이 페이지는
실전 가이드이며, 타입 자체에 대한 설명은 [Elm 패턴](../concepts/elm-pattern.md)을 참고하십시오.

## 요약 {#tl-dr}

| 원하는 작업 | 사용할 API |
|---|---|
| 동기 성크(thunk)를 실행하고 반환값을 `Msg`로 변환 | `perform(thunk)` |
| 비동기 퓨처를 시작하고 결과를 `Msg`로 전달 | `task(future)` |
| 여러 명령을 병렬로 실행 | `batch([c1, c2, c3])` |
| 여러 명령을 순차적으로 실행 | `sequence([c1, c2, c3])` |
| `d` 후 `Msg`를 보내는 일회성 타이머 | `tick(d, \|\| Msg.Timeout)` |
| 주기적인 틱 | `interval(d, \|\| Msg.Tick)` |
| 타임스탬프가 포함된 틱 | `every(d, \|t\| Msg.Clock(t))` |
| 소유된 `Heap<dyn Stream<Item = Msg>>`에서 수신 | `sub_from_stream(stream)` |
| 종료 | `quit()` |

모든 비동기 작업은 앱의 전역 `CancellationToken`을 관찰합니다. 사용자가 종료하면
대기 중인 모든 퓨처가 알림을 받고 깔끔하게 정리됩니다.

## 예제: 데이터 가져오기 {#example-fetch-data}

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

* `init`이 첫 번째 가져오기를 시작합니다.
* `Load`를 받은 `update`가 또 다른 가져오기를 시작합니다.
* `Loaded(Ok|Err)`가 결과를 기록합니다. `update` 안에는 `.await`가 없으며 오직 값 생성만 수행합니다.

## 예제: 시계 {#example-a-clock}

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
    fn view(&self, f: &mut Frame) { /* self.time 표시 */ }
}
```

## 예제: 타이머 + 스트림 결합 {#example-combining-timer-stream}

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

두 구독은 동시에 실행되며, 루프가 메시지를 라운드 로빈으로 드레인합니다.

## 취소 {#cancellation}

`Command.Async`, `Command.Tick`, 그리고 모든 `Subscription` 배리언트에서 스폰된
태스크는 앱의 `CancellationToken`을 관찰합니다. 종료 시 다음 순서로 진행됩니다:

1. 루프가 빠져나옵니다(`Ok(())` 또는 발생한 오류 반환).
2. `cancel_src.cancel()`이 토큰을 취소 상태로 전환합니다.
3. 실행 중인 모든 태스크가 `token.is_cancelled()`를 확인하고 조기 반환합니다.
4. 각 태스크의 `Sender<Msg>` 복제본이 드롭되면서 채널이 닫힙니다.
5. `model.on_quit()`가 실행되고 터미널이 복원됩니다.

명시적인 취소 처리를 직접 작성할 일은 거의 없습니다. 모든 연결이 자동으로
구성되어 있습니다. 예외적인 작업(예: UI 종료 후에도 TCP 연결 유지)이 필요하다면
Command 시스템 바깥에서 `core.async.spawn`으로 직접 태스크를 스폰하십시오.

## 배압(Backpressure) {#backpressure}

메시지 채널은 크기가 제한되어 있지 않습니다. 루프가 `update`를 처리하는 속도보다
빠르게 메시지를 생성하는 스트림은 메모리 압박이 발생할 때까지 채널 버퍼를 키웁니다.
이를 방지하는 두 가지 방법이 있습니다:

1. **소스에서 쓰로틀 / 디바운스 적용.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   구독이 허용하는 스트림 타입에 대해서는 [배압(Backpressure)](../concepts/event-loop.md#backpressure)을 참고하십시오.
2. **`update`에서 중복 항목 버리기.** 최신 `Msg`가 이전 메시지를 대체한다면 오래된 상태 전이는 그냥 무시하십시오.

## 비동기 명령 테스트 {#testing-async-commands}

`Command`는 효과가 아니라 *값*이므로 직접 검사할 수 있습니다:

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

전체 경로를 실제로 실행해 보고 싶을 때는 실제 런타임을 사용하는 통합 테스트를 작성하십시오.
