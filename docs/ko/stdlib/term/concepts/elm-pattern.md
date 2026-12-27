---
sidebar_position: 2
title: Elm 패턴
description: "완전한 비동기 통합을 갖춘 Verum의 Model / update / view / 구독 구조입니다."
locale: "ko"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/ko/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "core.term.app의 Model / Command / Subscription 아키텍처 개념 가이드입니다. core-tests/term/app/command는 stable 상태이고 core-tests/term/app/accessibility는 complete 상태이지만, 전체 이벤트 루프와 프롬프트는 INVENTORY.md에서 미검증 상태로 남아 있습니다."
---

# Verum의 Elm 패턴 {#the-elm-pattern-in-verum}

Verum의 TUI 프레임워크는 TEA(The Elm Architecture)를 중심으로 설계되었습니다.
순수한 상태 전이 함수, 순수한 뷰 함수, 그리고 런타임이 수행해야 할 부수 효과를
일으키는 런타임 액션(명령) — Verum의 컴파일 타임 계산 속성과는 구별됨 — 을
구체화한 서술 값으로 구성됩니다. TEA는 단순한 스타일 선택이 아닙니다.
덕분에 프레임워크가 구조화된 동시성, 결정론적 테스트, 안전한 취소를 무료로 제공할 수 있습니다.

```mermaid
flowchart LR
    subgraph Runtime["런타임"]
      E["Event<br/>키보드 / 마우스 / 크기 변경"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(새 상태)]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["렌더링"]
    end
```

## 빠른 시작 {#quick-start}

`main()`에서 순수 TEA `update` 상태 머신을 직접 구동하고 반환된 `Command` 값을 검증합니다:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## `Model` 프로토콜 {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

`update`와 `view`만 필수이며, 나머지 메서드는 합리적인 기본값을 가집니다.

### `init` {#init}

시작 시점에 디스패치할 첫 번째 `Command`를 반환합니다. 영속화된 상태 불러오기,
캐시 예열, 일회성 인사 틱 등록 등에 사용하십시오.

### `update` {#update}

반드시 **순수(pure)**해야 합니다. `Msg`가 주어지면 `self`를 갱신하고
*런타임이 다음에 무엇을 해야 하는지*를 설명하는 `Command`를 반환합니다.
여기서 I/O를 직접 수행하지 말고 `Command.Async(future)` 또는 `Command.Tick(duration, thunk)`로 구체화하십시오.

### `view` {#view}

반드시 `self`에 대해 **순수**하고 **결정론적**이어야 합니다. 프레임당 최대 한 번
호출되며, 전달받은 `Frame` 바깥의 상태를 변경해서는 안 됩니다.

### `handle_event` {#handleevent}

저수준 `Event`를 고수준 `Msg`로 매핑합니다. 이벤트를 무시하려면 `None`을 반환합니다.
이 메서드는 관심 없는 이벤트를 걸러내는 곳이기도 합니다(예: 키보드 전용 앱에서 `Event.Mouse(_)`에 대해 `None` 반환).

### `subscriptions` {#subscriptions}

런타임이 매 프레임 폴링해야 하는 메시지 소스인 타이머(`interval`, `every`,
`once`) 및 사용자 정의 `AppStream<Msg>` 어댑터(`sub_from_stream`)를 선언적으로
기술합니다. 루프는 활성 구독을 협력적 `AppPlan` 큐 내부에서 추적하며 종료 시
자동으로 드롭합니다.

### `on_quit` {#onquit}

이벤트 루프가 종료된 후 터미널이 복원되기 전에 호출됩니다.
상태 플러시, 최종 요약 로깅 등에 사용하십시오.

## 명령 — 외부로 나가는 런타임 액션 {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // 동기 성크(thunk)
    | Async(Heap<dyn AppFuture<Msg>>)               // 비동기 퓨처
    | Batch(List<Command<Msg>>)                     // 병렬 팬아웃
    | Sequence(List<Command<Msg>>)                  // 순차 체인
    | Tick(Duration, fn() -> Msg)                   // 지연된 성크
    | Quit;                                         // 런타임 종료
```

### 빌더 {#builders}

| 팩토리 | 예시 |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | 두 명령을 병렬로 실행 |
| `sequence([a, b])` | `a`가 완료된 후 `b` 시작 |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | 일회성 타이머 |
| `quit()` | 정상 종료 |

### 콤비네이터 {#combinators}

`Command`는 애플리케이티브(applicative) 스타일의 DSL을 제공합니다:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // 팬아웃
    .then(perform(|| Msg.Ready));       // 순차 실행
```

`and`는 `Noop`을 흡수하고 중첩된 `Batch`를 평탄화하며, `then`은 중첩된
`Sequence`를 평탄화합니다. 두 연산 모두 순서 의미를 보존합니다.

## 구독 — 들어오는 스트림 {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

60 ms마다 애니메이션 틱을 발생시키려면 `fn() -> Msg` 타입의 콜백을
`interval(Duration.from_millis(60), on_tick)`에 전달하십시오.
시계와 파일시스템 감시자를 결합하려면 감시자의 소유된 스트림을 구독에 전달하십시오.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## 실행 모델 {#execution-model}

`run(model)`과 `run_async(model)` 모두 동일한 협력적 `run_loop(model)`(`core/term/app/app.vr`)을
구동합니다. 루프는 `model.init()`과 `model.subscriptions()`로 활성 `List<AppPlan<M.Msg>>`
큐를 초기화한 뒤 다음을 반복합니다:

```mermaid
flowchart LR
    R["프레임 렌더링"] --> S["AppPlan 스텝 실행<br/>플랜당 ≤64 스텝"]
    S --> U["model.update → AppPlan 큐 적재"]
    U --> P["이벤트 폴링<br/>16ms 예산"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

각 활성 `AppPlan`은 틱당 최대 64스텝까지 `noop_context()`로 폴링되어 메시지 폭주로 인한
렌더링 기아를 방지하며, 터미널 입력은 16 ms 프레임 예산(≈ 60 FPS)으로 폴링됩니다.

`Command.Quit`, `Ctrl+C`, 입력 EOF, 또는 터미널 I/O 오류로 종료될 때 런타임은 다음을 수행합니다:

1. 틱 루프를 빠져나가고 활성 `AppPlan` 노드에 대한 폴링을 중단합니다.
2. `model.on_quit()`를 호출합니다.
3. 터미널 상태를 복원합니다(대체 화면 종료, 원시 모드 해제, 커서 표시).
4. 루프가 반환될 때 남은 `AppPlan` 노드를 드롭하고 `IoResult<()>`를 호출자에게 반환합니다.

## `update` 테스트 {#testing-update}

`update`는 순수 함수이므로 단위 테스트 작성이 매우 간단합니다:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

`view` 함수 역시 모의 `Frame`/`Buffer`를 대상으로 동일하게 테스트할 수 있습니다.
스냅샷 테스트는 결과 `Buffer.to_lines()`를 체크인된 예상 출력과 비교합니다 —
[테스트 가이드](../guides/testing-tui.md)를 참고하십시오.
