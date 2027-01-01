---
sidebar_position: 1
title: 비동기 명령과 구독
description: "Verum 방식의 부수 효과 처리 — 구체화되고, 취소 가능하며, 비동기로 동작합니다."
locale: "ko"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/ko/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app의 Command 및 Subscription 가이드입니다. core-tests/term/app/command는 stable 상태이고 core-tests/term/app/subscription은 인터프리터 partial 커버리지(팩토리 및 AppStream 폴링)를 갖추고 있으며, 라이브 TTY 이벤트 루프 실행과 네이티브 AOT 동등성은 별도로 추적됩니다."
---

# 비동기 명령과 구독 {#async-commands-subscriptions}

`Command` / `Subscription` 이중 구조는 TUI 앱이 네트워크, 디스크, 타이머, 스트림과
같은 실제 작업을 수행하면서도 `update`를 순수하게 유지하는 방법입니다. 이 페이지는
실전 가이드이며, 타입 자체에 대한 설명은 [Elm 패턴](../concepts/elm-pattern.md)을 참고하십시오.

## 빠른 시작 {#quick-start}

타이머 구독(`interval`, `once`, `sub_batch`)과 함께 병렬(`batch`) 및 순차(`sequence`) 명령을 조합합니다:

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

## 요약 {#tl-dr}

| 원하는 작업 | 사용할 API |
|---|---|
| 동기 성크(thunk)를 실행하고 반환값을 `Msg`로 변환 | `perform(thunk)` |
| `AppFuture<Msg>` 태스크를 시작하고 결과를 `Msg`로 전달 | `task(app_future)` |
| 여러 명령을 병렬로 실행 | `batch([c1, c2, c3])` |
| 여러 명령을 순차적으로 실행 | `sequence([c1, c2, c3])` |
| `d` 후 `Msg`를 보내는 일회성 타이머 | `tick(d, \|\| Msg.Timeout)` |
| 주기적인 틱 | `interval(d, \|\| Msg.Tick)` |
| 타임스탬프가 포함된 틱 | `every(d, \|t\| Msg.Clock(t))` |
| 소유된 `Heap<dyn AppStream<Msg>>`에서 수신 | `sub_from_stream(stream)` |
| 종료 | `quit()` |

애플리케이션 루프(`core.term.app`의 `run` 및 `run_async`)는 매 프레임마다 `noop_context()`로
폴링되는 단일 `AppPlan` 큐에서 명령과 구독을 협력적으로 실행합니다(틱당 플랜별
최대 64스텝). 모델이 `Command.Quit`을 방출하거나 사용자가 `Ctrl+C`를 누르면
루프가 종료되어 활성 플랜 폴링을 중단하고, `model.on_quit()`를 호출하며, 터미널을
복원한 뒤 루프가 반환될 때 남은 `AppPlan`들을 드롭합니다.

## 예제: 데이터 가져오기 {#example-fetch-data}

`task(fut)`는 단순한 `async { ... }` 블록이 아니라 `AppFuture<Msg>`(`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`)를 구현하는 타입을 받습니다(`Future`에서 `AppFuture`로의 일괄 구현(blanket impl)은 없습니다):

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

두 구독 모두 매 프레임마다 활성 `AppPlan` 큐 내부에서 협력적으로 스텝 실행됩니다.

## 취소 및 종료 {#cancellation}

`run` / `run_async`가 모든 활성 `AppPlan`을 UI 루프에서 직접 소유하므로(분리된 백그라운드 태스크나 MPSC 채널을 스폰하지 않음) 종료 동작은 결정론적입니다:

1. `Command.Quit`, `Ctrl+C`, 입력 EOF, 또는 터미널 I/O 오류가 루프를 빠져나와 활성 `AppPlan`들의 폴링을 중단합니다.
2. `model.on_quit()`가 실행됩니다.
3. `terminal.restore()`가 원시 모드를 해제하고 화면을 복원합니다.
4. 대기 중인 `AppFuture`, `Tick`, `Subscription` 노드를 포함한 남은 `AppPlan`들은 루프가 반환될 때 드롭됩니다.

UI 틱을 멈추지 않아야 하는 네트워크 요청 같은 논블로킹 백그라운드 I/O가 필요하다면, `core.async.spawn`으로 별도 태스크를 실행해 유계 채널로 통신하고 `AppFuture` 또는 `AppStream` 어댑터 내부에서 `try_recv()`를 폴링하십시오.

## 배압(Backpressure) {#backpressure}

각 활성 `AppPlan`은 **프레임당 최대 64회** 스텝 실행되므로, 빠르게 메시지를 생성하는 `AppStream`도 렌더링이나 키보드 입력을 기아 상태에 빠뜨릴 수 없습니다. 그래도 `AppStream` 구현은 유계(bounded) 상태로 유지하십시오:

1. **`AppStream` 어댑터 내부에서 쓰로틀 / 디바운스 적용**(또는 유계 채널에서 읽기)하여 현재 프레임 예산이 소진되면 `poll_msg_next`가 `Poll.Pending`을 반환하도록 하십시오.
   협력적 폴링 루프에 대한 자세한 내용은 [배압(Backpressure)](../concepts/event-loop.md#backpressure)을 참고하십시오.
2. **`update`에서 중복 항목 버리기.** 최신 `Msg`가 이전 메시지를 대체한다면 대기 중인 상태를 직접 덮어쓰십시오.

## 비동기 명령 테스트 {#testing-async-commands}

`Command`는 효과가 아니라 *값*이므로 직접 검사할 수 있습니다:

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

전체 경로를 실제로 실행해 보고 싶을 때는 실제 런타임을 사용하는 통합 테스트를 작성하십시오.
