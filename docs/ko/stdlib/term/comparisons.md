---
sidebar_position: 6
title: 비교
description: "core.term이 Ratatui, Textual, Ink, Bubble Tea와 비교해 어떤 특징을 가지는지 설명합니다."
status: partial
status_detail: "core.term 아키텍처에 대한 비교 개요입니다. core-tests/term의 33개 스위트 중 30개가 인터프리터에서 통과하며(raw/capabilities 및 app/accessibility complete, app/command stable, 19개 위젯 중 18개 partial), render/{diff, graphics}와 widget/canvas는 여전히 unverified 상태입니다."
locale: "ko"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/ko/docs/stdlib/term/comparisons"
---

# 다른 TUI 프레임워크와의 비교 {#comparison-with-other-tui-frameworks}

Verum의 TUI 스택은 기존의 검증된 터미널 프레임워크에서 영감을 얻으면서도 Verum의
비동기 런타임, CBGR 메모리 모델 및 프로토콜 시스템과 직접 통합됩니다.

## 빠른 시작 {#quick-start}

실제 TTY를 연결하지 않고 최소 TEA `update` 전이와 헤드리스 `Buffer` 스냅샷을 함께 실행해 봅니다:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## 한눈에 보기 {#at-a-glance}

| 항목 | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| 아키텍처 | TEA — Elm | 즉시 모드(Immediate) | 반응형 / CSS | React + 훅 | TEA — Elm |
| 렌더링 | 이중 버퍼 + diff + 행 건너뛰기 + 동기화 출력 | 이중 버퍼 + diff | diff + 더티 영역 | VDOM diff | 이중 버퍼 + diff |
| 레이아웃 | Constraint + **Flex** + **Grid** | Constraint 전용 | CSS Grid / Flex | Yoga flex | Lip Gloss 수동 |
| 위젯 | 내장 19종 | ~20종 | ~40종 | Ink UI 기반 ~15종 | Bubbles 세트 (~15종) |
| 비동기 | `task(future)` 네이티브 | `tokio` 수동 연결 | `async def`, 네이티브 | async/await | `tea.Cmd` = `func() Msg` |
| 구독(Subscription) | 일급 `Subscription` | 수동 | CSS 감시자, 반응형 | `useEffect` | `tea.Sub` (`Cmd`로 대체됨) |
| 취소 | 구조화됨, 자동 | 수동 | 자동 | 수동 | 수동 |
| 유니코드 | 자소(Grapheme) 인식; ZWJ 이모지, 국기 | `unicode-width` 기반 | 완전 지원 | 완전 지원 | `runewidth` |
| 마우스 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| 그래픽 | Kitty + Sixel + iTerm2 + 점자(Braille) 폴백 | 서드파티 기반 | 제한적 | 미지원 | 미지원 |
| 클립보드 | OSC 52 내장 | 서드파티 기반 | `pyperclip` 기반 | `clipboardy` | `clipboard-go` |
| 접근성 | OSC 133 영역 | 미지원 | 부분 지원 | 미지원 | 미지원 |
| 색상 프로필 | 자동 감지 + CIELAB 다운샘플링 | 자동 감지 (RGB) | CSS 변수 | 트루컬러(Truecolor) 전용 | 자동 감지 |
| 테스트 | 순수 `update`, 스냅샷 `Buffer` | 모의 터미널 | `pytest` 스냅샷 | `ink-testing-library` | 모델 테스트 |

## Verum의 강점 {#what-verum-does-better}

- **기본 내장 그래픽.** `TermCapabilities`로부터 Kitty + Sixel + iTerm2 + 점자(Braille) 폴백이 자동으로 선택됩니다.
- **구조화된 비동기.** `task(fut)`는 UI 루프 내부에서 `Subscription` 계획과 함께 협력적으로 실행(step)되는 `AppFuture<Msg>` 값을 받으며, 종료 시 대기 중인 계획은 폴링을 중단하고 깔끔하게 해제(drop)됩니다.
- **지각 기반 색상 적응.** CIELAB 색차 거리는 단순 RGB 거리가 어긋나는 16색 셸에서도 충실한 폴백 색상을 제공합니다.
- **완전한 Flex + Grid.** `TermLayout` 제약과 함께 Verum은 `Fr` 단위와 `MinMax`를 갖춘 CSS Flexbox Level 1 (`FlexLayout`) 및 CSS Grid Level 1 (`GridLayout`)을 제공합니다.
- **종단 간 강한 타입 지정.** `Command<Msg>`와 `Subscription<Msg>`은 타입이 없는 페이로드 대신 애플리케이션의 `Msg` 타입으로 매개변수화됩니다.

## Textual이 더 뛰어난 점 {#what-textual-does-better-today}

- **선언적 CSS.** Textual의 TCSS는 전용 터미널 스타일링 언어입니다. Verum의 `Theme` + `Style` 빌더는 코드에서 동일한 스타일링을 명시적으로 구현합니다 — [테마 가이드](./guides/styling-theming.md)를 참조하십시오.
- **더 방대한 내장 위젯 카탈로그.** Textual은 40종 이상의 위젯을 제공합니다. Verum은 19종의 내장 위젯을 제공하며, 추가 복합 위젯(`DataTable`, `Switch`, `Markdown`, `DirectoryTree`)은 기존 `Widget` / `StatefulWidget` 프리미티브로부터 조합할 수 있습니다.
- **웹 배포.** Textual 앱은 `textual serve`를 통해 브라우저에서 실행할 수 있습니다. WASM + xterm.js를 통한 Verum TUI의 브라우저 배포는 구현되지 않았습니다.

## Ink / React 스타일이 더 뛰어난 점 {#what-ink-react-style-does-better}

- **컴포넌트 재사용.** React 훅은 컴포넌트 간 위젯별 상태 공유를 가볍게 만듭니다. 연관 타입 `State`를 갖는 Verum의 `StatefulWidget`은 명시적이고 정적 타입이 지정되지만 코드가 더 장황합니다.

## 마이그레이션 참고 사항 {#migration-notes}

- **Ratatui에서 이전.** 렌더링 계층(`Buffer`, `Frame`, `Widget`)은 매우 유사하게 매핑되며(`Cell`, `set_string`, `set_style`, `get_mut`), Layer 6는 즉시 모드 이벤트 루프 대신 TEA (`Model` / `update` / `view`)를 사용합니다.
- **Bubble Tea에서 이전.** Elm 아키텍처가 그대로 대응됩니다: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Textual에서 이전.** 반응형 속성은 `update`의 명시적 `Msg` 전이가 됩니다. CSS 규칙은 렌더링 시점의 `Theme` + `Style`이 됩니다. 타이머 감시자는 `core.term.app`의 `interval(period, || Msg.Tick)`과 같은 자유 함수 구독이 됩니다.

### Verum에서의 최소 TEA 모델 {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
