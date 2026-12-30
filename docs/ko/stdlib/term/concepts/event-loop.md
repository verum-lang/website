---
sidebar_position: 3
title: 이벤트 루프
description: "termios에서 update까지 이벤트가 전달되는 과정과 비동기 명령이 왕복하는 방식을 설명합니다."
locale: "ko"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/ko/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "core.term 이벤트 루프 개념 가이드입니다. core-tests/term/app/command는 stable 상태이고 core-tests/term/app/accessibility는 complete 상태이며, core-tests/term/event/{keys, types}와 app/prompt가 인터프리터에서 통과합니다(partial). 전체 실시간 TTY 루프 실행은 별도의 검증이 필요합니다."
---

# 이벤트 루프 {#the-event-loop}

런타임 루프를 이해하는 것은 TUI 앱의 성능, 순서 보장, 동시성을 추론하는 핵심입니다.
이 페이지에서는 루프의 한 틱(tick)이 처음부터 끝까지 어떻게 동작하는지 살펴봅니다.

## 빠른 시작 {#quick-start}

`Event.Key` 및 `Event.Resize` 입력을 생성하고 해당 분류 헬퍼를 확인합니다:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## 틱 {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as 사용자
    participant K as 커널 (tty)
    participant S as EventStream
    participant L as 메인 루프
    participant Q as AppPlan 큐
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: 활성 플랜 스텝 실행 (플랜당 최대 64스텝, noop_context)
    Q-->>L: 준비된 Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan 큐에 추가
    U->>K: 키 입력
    K->>S: 바이트 스트림
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: AppPlan 큐에 추가
    L->>L: 다음 틱
```

각 틱은 **렌더링 → 활성 플랜 실행 → 폴링** 순서로 동작합니다. 부하가 없을 때
`run_loop`는 최대 1프레임(16 ms) 동안 `events.poll_result(frame_budget)`에서
블로킹한 뒤, 이벤트가 도착하거나 타임아웃이 만료되면 깨어납니다. 이를 통해
유휴 상태에서도 약 ~60 FPS의 일정한 주기를 유지하여 `Subscription.Interval` 및
`Once` 타이머가 제때 실행되도록 합니다.

## 프레임 예산 {#frame-budget}

`run` 및 `run_async` 내부의 프레임 예산은 16 ms(~60 FPS)로 고정되어 있습니다.
다른 폴링 타임아웃이 필요한 애플리케이션은 `Terminal`과
`EventStream.poll_result`를 직접 구동할 수 있습니다.

## 메시지 우선순위 {#message-priority}

단일 틱 안에서 활성 명령 및 구독 플랜은 이벤트 폴링 **이전**에 실행됩니다.
따라서 `Command.Async`, 타이머 또는 스트림이 생성한 메시지는 다음 키 입력이
처리되기 전에 모델 상태를 갱신합니다. 바쁜 생산자가 터미널 입력을 기아 상태로
만들지 못하도록 각 플랜은 틱당 최대 64스텝으로 제한됩니다.

## 비동기 명령 — 왕복 과정 {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["AppPlan 큐"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async`는 `Heap<dyn AppFuture<Msg>>`(`core.term.app.command`의 `task(fut)`로 생성)를 감싸며, `run_loop` 내부의 매 틱마다 `noop_context()`로 협력적으로 폴링됩니다.
* `poll_msg`가 `Poll.Ready(msg)`를 반환하면 해당 메시지는 즉시 `model.update(msg)`로 전달되고, 그 결과로 생성된 명령은 활성 플랜 큐에 들어갑니다.
* `Command.Quit` 또는 `Ctrl+C`가 발생하면 `run_loop`는 틱 루프를 빠져나와 `model.on_quit()`를 호출하고 `terminal.restore()`로 터미널을 복원합니다.

## 구독 — 왕복 과정 {#subscriptions-round-trip}

`model.subscriptions()`는 시작 시점에 활성 `AppPlan`으로 등록됩니다:

| 배리언트 | 런타임 동작 |
|---|---|
| `Interval(d, f)` | 매 틱마다 단조 증가하는 `Instant.now()`를 폴링하고 `d`가 경과할 때마다 `f()`를 방출합니다 |
| `Every(d, f)` | `Interval`과 동일하지만 틱 시점의 `Instant`를 `f(now)`에 전달합니다 |
| `Once(d, f)` | `d`가 경과한 후 `f()`를 한 번 실행하고 완료됩니다 |
| `StreamSub(s)` | `poll_msg_next`로 `Heap<dyn AppStream<Msg>>`를 폴링하여 `Maybe.None`이 될 때까지 항목을 방출합니다 |
| `Batch([s…])` | 자식 구독들을 플랜 내부의 동시 작업 노드로 확장합니다 |

`Command.Quit` 또는 `Ctrl+C`로 루프를 종료하면 활성 플랜에 대한 폴링이 중단되고
`model.on_quit()`와 `terminal.restore()`가 실행되며, 루프가 반환될 때 남은
플랜들이 드롭됩니다.

## 순서 보장 {#ordering-guarantees}

* 단일 `update` 호출에서 생성된 명령은 `Batch`/`Sequence` 안에 작성된 순서대로 큐에 들어갑니다.
* `Sequence(a, b)`는 `a`가 완료된 후에 `b`가 시작됨을 보장합니다.
* `Batch(a, b)`는 엄격한 완료 순서 없이 자식 명령들을 팬아웃합니다.
* 한 틱 안에서 준비된 노드는 플랜당 64스텝 상한까지 FIFO 순서로 드레인됩니다.

## 전역 단축키 {#global-hotkeys}

런타임은 `handle_event`와 무관하게 다음 키를 가로챕니다:

* `Ctrl+C` → 정상 종료(루프를 빠져나와 `model.on_quit()`를 호출하고 터미널을 복원합니다).
* `SIGTSTP`/`SIGCONT` 연동을 통한 `Ctrl+Z` 일시 중단 / 재개는 아직 구현되지 않았습니다.

`Ctrl+C` 검사는 `handle_event` *이전*에 무조건 실행되므로 `handle_event`가 이를 막을 수 없습니다.

## 배압(Backpressure) {#backpressure}

각 활성 플랜은 틱당 최대 64번 실행되므로, 빠른 스트림은 틱당 예산을 가득 채울 수 있습니다.
고빈도 생산자는 `core.async.stream.StreamExt`의 `throttle`/`debounce`로 감싸십시오:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream`은 소유된 `Heap<dyn AppStream<Msg>>`를 받습니다.
이미 이 트레이트 객체 타입을 가진 스트림을 전달해야 합니다. 예를 들어
`stream_once(7)`에서 만든 쓰로틀된 스트림에 `Heap.new`를 적용하면
구체 타입을 담은 힙이 생성되므로, 그 값을 `sub_from_stream`에 직접 전달하면
`E400` 오류가 발생합니다.
