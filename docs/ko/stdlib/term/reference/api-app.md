---
sidebar_position: 2
title: "API 레퍼런스 — 앱 프레임워크"
description: "Model, Command, Subscription, run, run_async, 대화형 프롬프트 및 OSC 133 접근성 마커."
status: partial
status_detail: "인터프리터에서 core-tests/term/app/accessibility는 complete 상태이고 core-tests/term/app/command는 stable 상태이며, core-tests/term/app/{app, prompt, subscription}은 인터프리터 partial 커버리지를 갖추고 있습니다. 라이브 TTY 이벤트 루프 실행과 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/ko/docs/stdlib/term/reference/api-app"
---

# API 레퍼런스 — 애플리케이션 프레임워크 {#api-reference-application-framework}

모든 Layer 6 타입과 함수는 `core.term.app`(`core.term.app.{app, command, subscription, prompt, accessibility}` 전반에 걸쳐 구현됨)에 있습니다.

## 빠른 시작 {#quick-start}

`none()`, `quit()`, `.and(...)`, `interval(...)`, `sub_batch(...)`를 사용해 타입이 지정된 `Command<Msg>`와 `Subscription<Msg>` 값을 생성하고 결합합니다:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## `Model` 프로토콜 {#model-protocol}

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

## `AppMessage<Msg>` {#appmessage}

런타임 루프에 전달되는 내부 메시지 봉투입니다(사용자 `Model` 구현은 `Self.Msg`만
관찰합니다):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// 자유 함수 빌더 (core.term.app에서 재내보내기됨)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// 콤비네이터
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // 팬아웃; Noop 흡수
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // 직렬 실행; Sequence 평탄화
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// `core.term.app`에서 재내보내기되는 자유 함수 빌더:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="core.term.app의 Subscription 빌더 별칭"}
`core.term.app.subscription`은 `none`, `from_stream`, `batch`를 정의합니다.
통합 모듈 `core.term.app`은 `core.term.app.command.{none, batch}`와 충돌하지 않도록
이들을 각각 **`sub_none`**, **`sub_from_stream`**, **`sub_batch`**로 재내보내기합니다.
:::

## 진입점 {#entry-points}

```verum
/// 동기 진입점 — `noop_context()`를 사용하는 협력적 `AppPlan` 폴링 루프를
/// 동기식 `EventStream` 입력과 함께 실행합니다.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 비동기 진입점 — 동일한 동기식 폴링 루프에 위임하는 `async fn` 래퍼입니다
/// (현재는 양보(yield)하지 않고 호출 스레드를 차단함).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## 프롬프트 {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

대화형 프롬프트는 표준 입력에서 키 이벤트를 읽기 전에 프레임을 렌더링하고 종료 시 터미널을 복원합니다. 설정, 그리기, 입력 및 터미널 복원 실패는 `IoResult`를 통해 전파됩니다.

- `select`와 `multi_select`는 0부터 시작하는 인덱스를 반환하며, 빈 옵션 리스트는 터미널을 열지 않고 즉시 `Maybe.None` 또는 빈 리스트를 반환합니다. Escape를 누르면 동일한 빈 결과로 취소됩니다.
- `confirm`에서 Enter, Escape, `n`, `N`은 `false`로 응답하고, `y`와 `Y`는 `true`로 응답합니다.
- `input`과 `password`는 자소 경계(grapheme-boundary) 근사를 사용합니다(기본 문자와 결합 분음 기호를 함께 이동·삭제하고 `password`에서는 클러스터당 하나의 마스크 글리프를 표시). Enter는 수락하고 Escape는 빈 텍스트를 반환합니다.
- Escape, Alt 조합 키 및 화살표 시퀀스가 `0x1B` 선행 바이트를 공유하므로, 프롬프트 리더는 단독 Escape를 취소로 처리하기 전에 후속 바이트를 최대 30 ms 동안 대기합니다.

## 접근성 (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app`은 `SemanticZone`, `Politeness`, `write_semantic_zone`을 재내보내기합니다.
네 가지 편의 `mark_*` 헬퍼는 `core.term.app.accessibility`에서 직접 마운트합니다:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

이들은 프롬프트 점프, 명령 출력 선택 및 스크린 리더 내비게이션을 위해 셸과 터미널 에뮬레이터(iTerm2, WezTerm, Ghostty, Kitty)가 소비하는 OSC 133 시퀀스를 방출합니다.
