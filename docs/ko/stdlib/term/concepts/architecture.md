---
sidebar_position: 1
title: 아키텍처
description: Verum TUI 프레임워크의 7계층 아키텍처와 이러한 구조로 설계된 이유를 설명합니다.
locale: "ko"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/ko/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "core.term의 아키텍처 개념 가이드입니다. 계층 0–6 전반의 33개 스위트 중 30개가 인터프리터에서 통과하며(raw/capabilities 및 app/accessibility complete, app/command stable, 19개 위젯 중 18개 partial), render/{diff, graphics}와 widget/canvas는 여전히 unverified 상태입니다."
---

# 아키텍처 {#architecture}

`core.term`은 일곱 개의 계층으로 분해되어 있습니다. 각 계층은 단일한 책임을 가지며
오직 자신보다 아래 계층에만 의존하므로, 프로그램에 필요한 정확한 추상화 수준에서
원하는 계층만 선택해 사용할 수 있습니다.

```mermaid
flowchart TB
    subgraph L6["계층 6 — 앱 프레임워크"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["계층 5 — 위젯"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["계층 4 — 레이아웃"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["계층 3 — 렌더링"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["계층 2 — 스타일"]
      Color --> Style --> Theme
    end
    subgraph L1["계층 1 — 이벤트"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["계층 0 — 원시 I/O"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## 빠른 시작 {#quick-start}

계층 6 이벤트 루프를 시작하지 않고 계층 2, 3, 4(`Style`, `Buffer`, `Rect`)를 직접 조합합니다:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## 설계 원칙 {#design-principles}

1. **마법 대신 구체화(Reification).** 부수 효과는 런타임이 해석하는 값(`Command`, `Subscription`)으로 표현되므로 `update`는 순수 함수로 유지됩니다.
2. **언어 기능 활용.** 이 프레임워크는 별도의 런타임이나 `core.sync` 기본 요소(primitive)를 끌어들이지 않고, `core.time.Instant` 타이머와 함께 `core.async`의 `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext`, `AsyncIterator` 프로토콜 위에 직접 구축됩니다.
3. **모놀리식이 아닌 조합성.** 위젯은 `render` 메서드를 가진 일반 타입이며, 레이아웃은 `Rect`와 자식 제약 조건 또는 트랙을 `List<Rect>`(`GridLayout`의 경우 `List<List<Rect>>`)로 매핑하는 순수 함수입니다.
4. **상속보다 프로토콜.** `Widget`, `StatefulWidget`, `Styled`, `Shape`는 작은 프로토콜이며, 깊은 클래스 계층 대신 조합을 사용합니다.
5. **언제나 프로덕션 수준의 유니코드 지원.** 커서 이동과 표시 너비 계산의 단위는 어디서나 UTF-8 바이트가 아니라 자소 클러스터(grapheme cluster)입니다.

## 계층 0 — 원시 I/O {#layer-0-raw-i-o}

모듈: `core.term.raw`

| 파일 | 역할 |
|---|---|
| `termios.vr` | `PosixTerminal` — macOS에서는 `core.sys.darwin.libsystem`, Linux에서는 직접 `ioctl` (`TCGETS`/`TCSETSF`) 시스템 호출을 통해 POSIX 터미널 상태를 저장하고 복원합니다 |
| `wincon.vr` | `WindowsTerminal` — `core.sys.windows.kernel32`를 통한 Windows Console API / 가상 터미널 처리 |
| `escape.vr` | `EscapeWriter`, `ClearMode` — CSI / OSC / DCS 헬퍼 및 이스케이프 시퀀스 빌더 |
| `screen.vr` | 대체 화면(Alternate screen) 진입/종료, 터미널 크기 조회(`get_terminal_size`), 커서 위치 조회(`query_cursor_position`) |
| `cursor.vr` | 커서 이동, 저장/복원, 표시 여부, 모양(`CursorShape`), DSR 위치 조회 |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, 및 OSC 11 배경색 조회(`query_background_color`) |
| `clipboard.vr` | OSC 52 설정/조회(`clipboard_set`, `clipboard_get`) |

`core.term.raw`와 `core.term.event.source` 모두 libc를 직접 선언하지 않습니다.
Linux에서는 터미널 모드 제어, 읽기, 쓰기 및 폴링이 직접 `core.sys.linux.syscall` 호출
(`ioctl`, `read`, `write`, `ppoll`)을 통해 이루어지며, macOS에서는 문서화된
`core.sys.darwin.libsystem` 경계를, Windows에서는 `core.sys.windows.kernel32`를
사용합니다. 생성된 AOT 프로그램에 적용되는 플랫폼 규칙은
[엄격한 타깃 경계](/ko/docs/architecture/no-libc-architecture)를 참고하십시오.

`RawTerminal`은 `Read + Write`를 확장합니다. 백엔드는 출력 이스케이프 시퀀스를
버퍼링하고 원시 바이트 읽기 및 시간 제한 응답 헬퍼(`blocking_read`,
`poll_read`, `query_cursor_position`, `query_background_color`)를 제공하며,
바이트 스트림을 구조화된 입력 이벤트로 디코딩하는 작업은 계층 1이 담당합니다.

## 계층 1 — 이벤트 {#layer-1-events}

모듈: `core.term.event`

유한 상태 머신 입력 파서(`InputParser`)가 바이트 스트림을 구조화된 이벤트
(`Event.Key`, `Event.Mouse`, `Event.Resize`, `Event.Paste`, `Event.FocusGained`,
`Event.FocusLost`)로 변환합니다. 두 가지 프런트엔드가 제공됩니다:

* `EventStream` — 동기 블로킹(`read`) 또는 시간 제한 폴링(`poll`, `poll_result`).
* `AsyncEventStream` — `AsyncIterator`(`for await`용) 및 `Stream`을 구현하며, Linux, macOS, Windows 전반에서 `select` 분기에 사용할 수 있는 `next_event()`를 제공합니다.

마우스 이벤트는 `parse_sgr_mouse`를 통해 SGR 확장 형식(Mode 1006, `CSI < ... M/m`)으로
디코딩됩니다. `RawTerminal.set_mouse_capture(true)`는 일반 추적, 모든 이벤트 추적,
SGR 확장 인코딩(`?1000h`, `?1003h`, `?1006h`)을 활성화하여 터미널이 SGR 형식으로
마우스 입력을 보고하도록 합니다.

## 계층 2 — 스타일과 색상 {#layer-2-style-color}

모듈: `core.term.style`

`Color`는 `Reset`, 16가지 이름 있는 ANSI 기본 색상(`Black`부터 `White`까지,
그리고 `DarkGrey`와 `Grey`), `Ansi256(Int)`, `TrueColor(Rgb)`, `FromHsl(Hsl)`을
포괄하는 합 타입입니다. 타깃 터미널의 `ColorProfile`은 시작 시점에 감지되며,
`adapt_color()`는 단순 RGB 유클리드 거리 대신 `Rgb.to_lab()` 기반의 CIELAB(`Lab`)
지각적 거리를 사용하여 `Color`를 터미널이 표현할 수 있는 최적의 근사색으로
변환합니다. 이를 통해 16색 셸에서도 체감 밝기와 색조를 보존합니다.

테마는 일급 객체입니다. `Theme`은 원시 색상 대신 의미론적 스타일 역할
(`surface`, `surface_dim`, `primary`, `secondary`, `error`, `warning`, `success`,
`info`, `text`, `text_muted`, `selection`, `cursor`, 테두리 역할)을 지정하므로,
애플리케이션은 모든 위젯을 수정하지 않고도 테마만 교체하여 런타임에 다크↔라이트
전환을 수행할 수 있습니다.

## 계층 3 — 렌더링 {#layer-3-rendering}

모듈: `core.term.render`

렌더링 엔진은 이중 버퍼링(double-buffered) 방식입니다. 매 프레임마다 다음 과정이 실행됩니다:

1. 애플리케이션이 `next: Buffer`에 위젯을 렌더링합니다.
2. `flush_diff(writer, prev, next, profile)`이 터미널을 `prev`에서 `next` 상태로 전이하기 위한 최소한의 이스케이프 시퀀스를 출력합니다.
3. 버퍼를 교체하여 이전 `next`가 `prev`가 됩니다.

diff 알고리즘에는 세 가지 빠른 경로(fast path)가 있습니다:

* **행 단위 건너뛰기(Row-level skip)** — 두 버퍼에서 동일한 행은 바이트를 전혀 출력하지 않습니다.
* **자연 전진(Natural advancement)** — 같은 행의 연속된 셀은 커서 이동 시퀀스가 필요하지 않습니다.
* **CUF/CUB 병합** — 모든 수평 커서 점프는 단일 `ESC [ n C` / `ESC [ n D` 시퀀스로 축약됩니다.

전체 프레임은 Mode 2026 동기화 출력(`begin_sync` / `end_sync`)으로 감싸지므로,
터미널은 완전한 새 프레임 또는 완전한 이전 프레임 중 하나만 표시하며 중간에
화면이 찢어지는 현상이 발생하지 않습니다.

## 계층 4 — 레이아웃 {#layer-4-layout}

모듈: `core.term.layout`

서로 다른 문제에 적합한 세 가지 레이아웃 엔진을 제공합니다:

* **`TermLayout` (`Layout`)** — 사각형을 `LayoutConstraint`(`Constraint`) 목록(`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`)으로 분할하는 5패스 제약 솔버입니다. 가장 빠릅니다.
* **`FlexLayout`** — 여러 줄 래핑(`FlexWrap`), `grow`, `shrink`, 그리고 `JustifyContent` / `AlignItems` / `AlignContent` 정렬 모드를 포함하는 CSS Flexbox Level 1입니다.
* **`GridLayout`** — `GridTrack` 배리언트인 `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)`, `Auto`(`Fr(1.0)`처럼 크기 결정)와 열/행 간격(gap)을 지원하는 CSS Grid Level 1입니다.

`TermLayout.split`과 `FlexLayout.compute`는 `List<Rect>`를 반환하고,
`GridLayout.compute`는 `cells[row][col]`로 인덱싱되는 2차원 `List<List<Rect>>`를
반환합니다. 위젯은 어떤 엔진이 계산했는지와 무관하게 단순한 `Rect` 영역을 소비합니다.

## 계층 5 — 위젯 {#layer-5-widgets}

모듈: `core.term.widget`

19종의 기본 제공 위젯 중 18종은 `Widget`(상태 없음 — `render(&self, area: Rect, buf: &mut Buffer)`)
또는 `StatefulWidget`(연관 `type State` 및 `render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`)
프로토콜 중 하나를 구현하며, `TermSplit`(`core.term.widget.split`)은 `layout(...)`과
`render_divider(...)`를 직접 노출합니다. 전체 목록은 [위젯 색인](../widgets/overview.md)을 참고하십시오.

## 계층 6 — 앱 프레임워크 {#layer-6-app-framework}

모듈: `core.term.app`

Elm 아키텍처인 `Model`(`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, 및 선택적 기본 메서드 `init`, `handle_event`,
`subscriptions`, `on_quit`)을 기반으로 하며 `run` 또는 `run_async`로 구동됩니다.
런타임이 `Command`와 `Subscription`을 값으로 해석하므로, 활성 `AppPlan` 노드가
`noop_context()`를 통해 UI 루프에서 협력적으로 스텝을 진행하는 동안에도 `update`는
순수하게 유지됩니다. `core.term.app`은 대화형 프롬프트(`confirm`, `select`, `input`, `multi_select`,
`password`)와 OSC 133 시맨틱 영역(`SemanticZone`, `write_semantic_zone`)도 제공합니다.

자세한 내용은 [Verum의 Elm 패턴](./elm-pattern.md)을 참고하십시오.
