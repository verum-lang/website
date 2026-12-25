---
sidebar_position: 2
title: "API 레퍼런스 — 앱 프레임워크"
description: "Model / Command / Subscription / run / run_async 레퍼런스입니다."
locale: "ko"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/ko/docs/stdlib/term/reference/api-app"
---

# API 레퍼런스 — 애플리케이션 프레임워크 {#api-reference-application-framework}

모든 심볼은 `core.term.app`에 있으며, 대부분 `core.term.app.*`에서 다시 내보내집니다(re-export).

## `Model` 프로토콜 {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// 빌더
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// 콤비네이터
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // 팬아웃; Noop 흡수
    fn then(self, other: Command<Msg>) -> Command<Msg>   // 직렬 실행; Sequence 평탄화
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## 진입점 {#entry-points}

```verum
/// 동기 진입점 — 내부적으로 비동기 런타임에서 블로킹 실행합니다.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 비동기 진입점 — select / join을 통해 사용자 퓨처(future)와 통합됩니다.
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

대화형 프롬프트는 표준 입력에서 다음 키 이벤트를 읽기 전에 프레임을 렌더링합니다. 종료 시 터미널 복원을 시도합니다. 설정, 그리기, 입력 실패는 `IoResult`를 통해 전파됩니다. 응답이 수락되거나 취소된 상태에서 복원 오류가 발생하면 해당 복원 오류가 호출자에게 반환됩니다.

두 선택 함수는 0 기반 인덱스를 반환합니다. 빈 옵션 목록이 전달되면 즉시 `Maybe.None` 또는 빈 리스트를 반환합니다. Escape를 눌러도 동일한 값이 반환됩니다. `confirm`에서는 Enter, Escape 및 `n`이 `false`로 응답하고 `y`는 `true`로 응답합니다. 두 알파벳 모두 대문자도 허용합니다.

`input`과 `password`는 텍스트 위젯의 자소 경계(grapheme-boundary) 근사 알고리즘을 사용합니다. 예를 들어 글자와 그 결합 악센트를 함께 이동하거나 삭제하며, `password`는 해당 쌍에 대해 하나의 마스킹 글리프를 표시합니다. Enter는 편집된 텍스트를 반환하고, Escape 이벤트는 빈 텍스트를 반환합니다.

터미널은 Escape, Alt 및 방향키에 대해 동일한 초기 바이트를 보낼 수 있습니다. 이벤트 리더는 다음 바이트를 최대 30밀리초 동안 기다립니다. 해당 시간 내에 후속 바이트가 없으면 단독 Escape로 간주하여 프롬프트를 취소합니다.

## 접근성 {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

이 함수들은 OSC 133 시퀀스를 방출하며, 이를 통합하는 셸(`iTerm`, `WezTerm`, `Ghostty`, `Kitty`)은 스크롤백 시맨틱과 스크린 리더 통합에 이를 활용합니다.
