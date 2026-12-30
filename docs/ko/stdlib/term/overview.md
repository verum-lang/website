---
sidebar_position: 1
title: "개요"
description: "원시 터미널부터 애플리케이션 런타임까지 7개 계층으로 구성된 Verum TUI 프레임워크를 소개합니다."
locale: "ko"
canonicalId: "stdlib/term/overview"
canonicalSha256: "004803cf1a52857b"
slug: "/ko/docs/stdlib/term/overview"
status: partial
status_detail: "core-tests/term 전반에서 인터프리터 적합성 테스트가 통과합니다. raw/capabilities와 app/accessibility는 complete 상태이고, app/command는 stable 상태이며, raw/{clipboard, escape, mod}, 모든 style/* 하위 모듈, 모든 event/* 하위 모듈(keys, mouse, parser, source, stream, types), 모든 layout/* 하위 모듈, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} 및 위젯 스위트는 partial 커버리지를 보유합니다. render/{diff, graphics}와 widget/canvas는 여전히 unverified 상태입니다."
---

# `core.term` — 터미널 / TUI 프레임워크 {#core-term-terminal-tui-framework}

Verum의 TUI 프레임워크는 7계층 스택으로 구성되어 있습니다. 각 계층은 독립적으로 설계되어 있어, 셸을 위한 원시 모드(raw mode), 스크립트 출력을 위한 렌더링 엔진, 또는 대화형 앱을 위한 전체 애플리케이션 프레임워크 중 필요한 계층만 선택해 사용할 수 있습니다.

```mermaid
flowchart TB
    L6["계층 6 — 앱 프레임워크<br/>Model · Update · View · Subscriptions · Commands"]
    L5["계층 5 — 위젯 라이브러리<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["계층 4 — 레이아웃 엔진<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["계층 3 — 렌더링 엔진<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["계층 2 — 스타일 및 색상<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["계층 1 — 이벤트 시스템<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["계층 0 — 원시 터미널 I/O<br/>termios / WinCon · 이스케이프 시퀀스 · 기능 감지"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 프로덕션 수준의 기능 {#what-makes-it-production-grade}

| 영역 | Verum `core.term` |
|---|---|
| **비동기** | `Command.Async(Heap<dyn AppFuture<Msg>>)`와 `Subscription`(`Interval`, `Every`, `Once`, `StreamSub`, `Batch`)이 터미널 입력과 함께 애플리케이션 루프 내부에서 협력적으로 실행(step)됩니다. |
| **취소 및 정리** | `Command.Quit` 또는 `Ctrl+C` 시 활성 명령과 구독 계획의 폴링이 중단되고 `model.on_quit()`이 실행되며 `Terminal.restore()`가 커서, 대체 화면, 원시 모드를 복원하고 루프가 반환될 때 대기 중인 계획이 해제(drop)됩니다. |
| **유니코드** | 자소 클러스터(grapheme-cluster) 커서 및 너비 계산(UAX #11 / UAX #29 / UTS #51 근사) — CJK 전각 문자, 결합 기호, ZWJ 시퀀스, VS15/VS16 표시 재정의, 지역 지시자 국기 이모지를 처리합니다. |
| **레이아웃** | `TermLayout`(`LayoutConstraint`), CSS Flexbox Level 1(`FlexLayout`), CSS Grid Level 1(`GridLayout`)과 단축 함수 및 너비 브레이크포인트를 제공합니다. |
| **스타일** | CIELAB 지각 기반 적응형 색상 다운스케일링을 통해 TrueColor → 256 → 16색 변환 시 지각적 왜곡을 방지합니다. |
| **그래픽** | Kitty, Sixel, iTerm2 및 Braille 폴백을 지원하며 `TermCapabilities`로 자동 감지합니다. |
| **Diff 렌더링** | 이중 버퍼링, 행 단위 고속 스킵 경로, 커서 이동 최소화, 동기화 출력(Mode 2026)을 지원합니다. |
| **마우스 / 붙여넣기 / 포커스** | SGR 확장 마우스, 포커스 이벤트(Mode 1004), OSC 52 붙여넣기 디코딩, `RawTerminal.set_bracketed_paste(Bool)`(Mode 2004 토글; CSI `200~`/`201~` 프레이밍은 `InputParser`에서 아직 파싱되지 않음)를 지원합니다. |
| **클립보드** | `core.term.raw.clipboard`에 OSC 52 읽기 및 쓰기가 내장되어 있습니다. |
| **접근성** | OSC 133 시맨틱 영역(`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`)을 지원합니다. |

## 빠른 시작 {#quick-start}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## 문서 안내 {#reading-map}

* **개념** — [아키텍처](./concepts/architecture.md), [Elm 패턴](./concepts/elm-pattern.md), [이벤트 루프](./concepts/event-loop.md), [렌더링](./concepts/rendering.md), [레이아웃](./concepts/layout-system.md).
* **위젯** — 간단한 예제와 함께 정리된 [모든 내장 위젯 색인](./widgets/overview.md).
* **가이드** — [비동기 명령 및 구독](./guides/async-commands.md), [스타일링 및 테마](./guides/styling-theming.md), [레이아웃 레시피](./guides/layout-guide.md).
* **예제** — [카운터](./examples/counter.md), [TODO 앱](./examples/todo-app.md), [대시보드](./examples/dashboard.md).
* **레퍼런스** — [레퍼런스 섹션](./reference/api-widgets.md)에서 계층별로 정리된 전체 API 표면을 확인할 수 있습니다.
* **비교** — [Ratatui, Textual, Ink 및 Bubble Tea와 `core.term` 비교](./comparisons.md).
