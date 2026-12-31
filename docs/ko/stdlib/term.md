---
sidebar_position: 4
title: "term (터미널)"
description: "7계층 TUI 프레임워크 — 원시 터미널 I/O, ANSI 이벤트, 적응형 색상 및 스타일, 이중 버퍼 렌더링, 제약/플렉스/그리드 레이아웃, 19개 위젯 및 Elm 아키텍처 런타임."
status: partial
status_detail: "core-tests/term 전반에서 인터프리터 적합성 테스트가 통과합니다. raw/capabilities와 app/accessibility는 complete 상태이고, app/command는 stable 상태이며, raw/{clipboard, cursor, escape, mod}, 모든 style/* 하위 모듈, 모든 event/* 하위 모듈(keys, mouse, parser, source, stream, types), 모든 layout/* 하위 모듈, 모든 render/* 하위 모듈(backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} 및 모든 위젯 스위트(canvas 및 widget/protocol 포함)는 partial 인터프리터 커버리지를 보유합니다. TTY/OS 백엔드 I/O(termios, wincon, screen)와 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/ko/docs/stdlib/term"
---

# `core.term` — 터미널 / TUI 프레임워크 {#core-term-terminal-tui-framework}

`core.term`은 Verum의 7계층 터미널 및 TUI 하위 시스템(`core/rings.toml` 기준 **Ring 5 — domain**)입니다. 각 계층은 자체 완결적이며 상위 계층이 소비하는 프로토콜을 노출하므로, CLI 도구에서는 Layer 0 원시 모드로 내려가거나 Layer 6 위에서 완전한 대화형 애플리케이션을 구축할 수 있습니다.

```text
Layer 6  앱 프레임워크      Model, run, run_async, Command, Subscription, 프롬프트, OSC 133 영역
Layer 5  위젯 라이브러리    19개 위젯 (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Layer 4  레이아웃 엔진      Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Layer 3  렌더링 엔진        Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Layer 2  스타일 및 색상     Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Layer 1  이벤트 시스템      Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Layer 0  원시 터미널 I/O    RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## `core.term` 계층 선택하기 {#choosing-a-term-layer}

| 목표 | 시작 계층 | 주요 타입 |
| --- | --- | --- |
| Elm 스타일 상태 루프를 갖춘 완전한 대화형 TUI 앱 | Layer 6 (`core.term.app`) + Layer 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| 오프스크린 레이아웃 계산, 셀 버퍼 및 차분(diffing) 테스트 | Layer 4 (`core.term.layout`) + Layer 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| 스타일이 적용된 CLI 출력, 테마 및 지각적(perceptual) 색상 적응 | Layer 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| 저수준 ANSI 이스케이프 시퀀스, 원시 TTY 모드 또는 사용자 정의 입력 파싱 | Layer 0 (`core.term.raw`) + Layer 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## 빠른 시작 {#quick-start}

라이브 TTY 없이 레이아웃 사각형을 분할하고, 셀 속성에 스타일을 지정한 뒤 오프스크린 `Buffer`에 텍스트를 기록합니다:

```verum
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.style.color.{Color, Rgb};
mount core.term.style.style.Style;

fn main() {
    let area = Rect.new(0, 0, 16, 4);
    let (top, bottom) = area.split_vertical(2);
    assert_eq(top.height(), 2);
    assert_eq(bottom.height(), 2);

    let accent = Style.new()
        .fg(Color.TrueColor(Rgb.new(80, 180, 255)))
        .bold();

    let mut buf = Buffer.new(top.width(), top.height());
    let next_col = buf.set_string(0, 0, &"verum", accent);
    assert_eq(next_col, 5);
    assert(buf.in_bounds(0, 0));
    assert(buf.to_lines()[0].starts_with(&"verum"));
}
```

---

## Layer 0 — 원시 터미널 (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal`은 `PosixTerminal`(Linux/macOS) 및 `WindowsTerminal`(Windows)이 구현하는 `Read + Write` 확장 프로토콜입니다. `Terminal.backend_mut()`는 활성 백엔드를 배타적으로 차용합니다.

- Windows에서는 `WindowsTerminal`을 생성할 때 stdin/stdout 콘솔 모드를 질의하며, 어느 한 핸들이라도 리디렉션되어 있으면 `StreamError`를 반환합니다. 버퍼링된 쓰기는 부분 플러시 이후 확인되지 않은 첫 바이트부터 재개됩니다.
- Linux 및 macOS에서는 `core.term.raw.get_terminal_size(fd)`가 윈도우 그리드를 읽습니다(픽셀 크기가 0이면 `Maybe.None`, 지원되지 않으면 `StreamError` 반환).
- `core.term.raw.screen.query_cursor_position(fd)`는 DSR을 전송하고 0부터 시작하는 `(row, column)` 좌표를 반환합니다(원시 모드가 필요하며, 잘못된 응답에는 `InvalidData`를 반환하거나 100 ms 후 타임아웃됨).
- `core.term.raw.query_background_color(fd)`는 동일한 제한 시간 내에 OSC 11을 전송하고 `Maybe<QueryRgb>`(`r`, `g`, `b` 8비트 필드)를 반환하며, BEL 또는 ST 종결자를 허용합니다.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All            // 전체 화면             (CSI 2 J)
    | Purge          // 화면 + 스크롤백       (CSI 3 J)
    | AfterCursor    // 커서부터 끝까지       (CSI 0 J)
    | BeforeCursor   // 시작부터 커서까지     (CSI 1 J)
    | CurrentLine    // 현재 줄               (CSI 2 K)
    | UntilNewLine;  // 커서부터 줄 끝까지    (CSI 0 K)
```

| 프로토콜 | 주요 연산 |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

`RawTerminal`의 각 모드 세터는 별도의 활성화/비활성화 쌍 대신 단일 `Bool` 매개변수를 받습니다. `EscapeWriter`는 백엔드가 시퀀스를 안전하게 버퍼링할 수 있도록 소유된 `Text`/`List<Int>` 페이로드를 받습니다.

---

## Layer 1 — 이벤트 (`core.term.event`) {#layer-1-events-core-term-event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

public type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

public type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1..F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin
    | Null;

public type KeyEventKind is Press | Release | Repeat;

public type Modifiers is { public bits: UInt8 };
// 상수: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// 메서드: m.contains(flag) -> Bool, m.is_empty() -> Bool

public type MouseEvent is {
    kind: MouseEventKind,
    column: Int,
    row: Int,
    modifiers: Modifiers,
};

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
public type ResizeEvent is { public columns: Int, public rows: Int };
// Methods: r.columns() -> Int, r.rows() -> Int
```

### 이벤트 파싱 및 스트리밍 {#parsing-and-streaming-events}

`InputParser`는 상태를 유지하는 ANSI/UTF-8 DFA 파서입니다. `feed(&mut self, data: &[Byte]) -> Int`로 원시 바이트를 공급하고(새로 인식된 이벤트 수 반환) `next_event(&mut self) -> Maybe<Event>`로 이벤트를 비웁니다:

```verum
mount core.term.event.{InputParser, Event};

fn parse_bytes(raw: &[Byte]) -> List<Event> {
    let mut parser = InputParser.new();
    let _recognized = parser.feed(raw);
    let mut out: List<Event> = List.new();
    while let Maybe.Some(ev) = parser.next_event() {
        out.push(ev);
    }
    out
}
```

- **`EventStream`**: 동기 소스 (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: 비동기 소스 (`AsyncEventStream.stdin()`, `next()`).

---

## Layer 2 — 스타일 및 색상 (`core.term.style`) {#layer-2-style-color-core-term-style}

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)
    | TrueColor(Rgb)
    | FromHsl(Hsl);

public type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
public type Hsl is { public h: Float, public s: Float, public l: Float };
public type Lab is { public l: Float, public a: Float, public b: Float };

public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
```

- 16진수 파싱은 `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>`에 위치합니다(편의 함수 `core.term.style.color_utils.hex(h: Text) -> Color`도 제공).
- 지각적 색상 적응에는 `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` 및 `gradient`를 사용합니다.

### `Modifier` 비트필드 (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier`는 `UPPERCASE` SGR 상수와 집합 연산(`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`)을 갖춘 `UInt16` 비트필드 레코드입니다:

```verum
public type Modifier is {
    bits: UInt16,
};

implement Modifier {
    public const NONE:              Modifier = Modifier { bits: 0 };
    public const BOLD:              Modifier = Modifier { bits: 1 << 0 };
    public const DIM:               Modifier = Modifier { bits: 1 << 1 };
    public const ITALIC:            Modifier = Modifier { bits: 1 << 2 };
    public const UNDERLINED:        Modifier = Modifier { bits: 1 << 3 };
    public const SLOW_BLINK:        Modifier = Modifier { bits: 1 << 4 };
    public const RAPID_BLINK:       Modifier = Modifier { bits: 1 << 5 };
    public const REVERSED:          Modifier = Modifier { bits: 1 << 6 };
    public const HIDDEN:            Modifier = Modifier { bits: 1 << 7 };
    public const CROSSED_OUT:       Modifier = Modifier { bits: 1 << 8 };
    public const OVERLINED:         Modifier = Modifier { bits: 1 << 9 };
    public const DOUBLE_UNDERLINED: Modifier = Modifier { bits: 1 << 10 };
    public const CURLY_UNDERLINED:  Modifier = Modifier { bits: 1 << 11 };
}
```

### `Style` 및 `Theme` {#style-and-theme}

`Style`은 `add_modifier`와 `sub_modifier`를 모두 추적하므로 스타일 패치로
속성을 켜거나 끌 수 있습니다:

```verum
mount core.term.style.{Style, Color, Rgb, Theme};

fn build_styles() {
    let accent = Style.new()
        .fg(Color.Red)
        .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
        .bold()
        .underlined()
        .not_italic();

    let theme = Theme.dark();
    let _primary = theme.role(&"primary");
    let _ = accent;
}
```

`Theme.dark()`, `Theme.light()` 또는 `Theme.auto_detect(bg_color: Maybe<Rgb>)`를 사용하십시오.

---

## Layer 3 — 렌더링 (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer`는 더블 와이드(double-width) 자모(grapheme) 연속 추적을 포함하여
터미널 셀을 저장합니다. 버퍼를 병합할 때 대상 사각형 안에 들어가면 선행 셀과
연속 셀이 모두 보존됩니다:

```verum
mount core.term.render.buffer.{Buffer};
mount core.term.layout.rect.{Rect};
mount core.term.style.style.{Style};
mount core.term.style.color.{Color};

fn render_line() -> Text {
    let red = Style.new().underline_color(Color.Red);
    let mut src = Buffer.new(2, 1);
    src.get_mut(0, 0).set_char(&"界", red);
    src.get_mut(1, 0).set_continuation(red);

    let mut dst = Buffer.new(3, 1);
    dst.merge(&src, Rect.new(1, 0, 2, 1));
    assert(dst.get(2, 0).is_continuation());
    dst.to_lines()[0].clone()
}
```

- `Buffer.set_string`은 다중 열 자모와 연속 셀을 자동으로 기록하고 다음 열 위치를 반환합니다. 신뢰할 수 없는 좌표를 인덱싱하기 전에 `in_bounds(x, y)`를 확인하십시오.
- `Frame`은 `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` 및 `set_cursor(x, y)`를 노출합니다.
- `Viewport`는 `Fullscreen`, `Inline { height }` 또는 `Fixed { area }`를 선택합니다. `Terminal.new()`는 터미널을 열고, `draw`는 새 프레임을 동기화 출력(Mode 2026: `begin_sync()` / `end_sync()`)으로 감싸 프런트 버퍼와 비교(diff)합니다.

---

## Layer 4 — 레이아웃 (`core.term.layout`) {#layer-4-layout-core-term-layout}

세 가지 상호 보완적인 레이아웃 엔진이 `Rect`(`Rect.new(x, y, width, height)`,
`width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`,
`split_horizontal(at)`, `split_vertical(at)`) 위에서 동작합니다:

| 엔진 | 타입 및 빌더 | 사용 사례 |
| --- | --- | --- |
| 제약 솔버 | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | 고전적인 헤더/본문/푸터 및 비례 분할 |
| 플렉스박스 | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | CSS Flexbox Level 1 줄바꿈 및 정렬 |
| 그리드 | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | 2차원 대시보드 및 다중 창 레이아웃 |

`core.term`에서 재내보내기되는 단축 헬퍼: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Layer 5 — 위젯 (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### 프로토콜 {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

`Widget.render`는 `&self`를 차용하는 반면 `StatefulWidget.render`는 `self`를
소비하고 `&mut Self.State`와 함께 `&mut Buffer`에 기록한다는 점에 유의하십시오.
`Model.view(&self, frame: &mut Frame)` 내부에서는 무상태 위젯에 대해
`frame.render_widget(&widget, area)`를, 상태 유지 위젯에 대해
`frame.render_stateful_widget(widget, area, &mut state)`를 호출하십시오(또는
`TermSplit.render_divider` 같은 사용자 정의 렌더링 헬퍼를 호출할 때는
`frame.buffer_mut()`를 통해 백업 셀 그리드를 차용하십시오).

### 내장 위젯 19종 전체 {#all-19-built-in-widgets}

19개 위젯 구조체와 해당 상태 타입은 `core.term.widget`과 `core.term` 양쪽에서 재내보내기됩니다(네 개의 짧은 별칭 포함: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; 전체 이름 `TextSpan`, `TableRow`, `TermGauge`는 각각의 리프 하위 모듈에 있고, `CanvasMode` 같은 동반 열거형은 `core.term.widget`에 위치합니다):

| 위젯 | 상태 타입 | 주요 빌더 및 참고 사항 |
| --- | --- | --- |
| `Block` | 무상태 | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | 무상태 | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; 줄은 `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)`로 생성 |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | 커서/앵커 선택 및 실행 취소/다시 실행 기록을 갖춘 `TextInput.new().placeholder(Text).mask('*')` |
| `TextArea` | `TextAreaState` | 여러 줄 편집기: `handle_key`, 실행 취소/다시 실행, 복사/잘라내기/붙여넣기를 지원하는 `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` |
| `Dropdown<T>` | `DropdownState` | 검색 가능한 선택기: `DropdownState.handle_key(&dropdown, ke)`를 지원하는 `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` |
| `Split` (`TermSplit`) | `SplitState` | 크기 조절 가능한 2분할 레이아웃: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | 무상태 | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | 무상태 | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | 무상태 | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | 무상태 | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | 무상태 | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | 경로 기반 펼치기/선택을 지원하는 `List<TreeItem<T>>` 기반 `Tree.new(items)` |
| `Menu` | `MenuState` | `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)`를 갖춘 세로 메뉴 |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (또는 `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | 무상태 | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="이름 모호성 해소: TextSpan 대 Span"}
`core.term.widget.paragraph`에서 인라인 스타일이 지정된 텍스트 런 타입의 이름은
`TextSpan`입니다(`core.term.widget` 및 `core.term`에서 `Span`으로 재내보내기됨).
`core.tracing.data.Span`도 짧은 이름 `Span`을
공유하므로, TUI 코드를 tracing 모듈과 함께 사용할 때는
`core.term.widget.paragraph`에서 `TextSpan`을 마운트하십시오.
:::

---

## Layer 6 — 애플리케이션 프레임워크 (`core.term.app`) {#layer-6-application-framework-core-term-app}

Layer 6은 Elm 아키텍처(TEA)인 `Model`, `Command<Msg>`, `Subscription<Msg>`,
`run` / `run_async`, 대화형 프롬프트 및 OSC 133 접근성 마커를 구현합니다.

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

- **명령 빌더** (`core.term.app`의 자유 함수): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **구독 빌더** (`core.term.app`의 자유 함수; `Command`와 이름이 겹치는 경우 별칭 지정): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **진입점**:
  - `run<M: Model>(model: M) -> IoResult<()>` — 협력적 폴링 루프(`noop_context()`로 폴링되는 `AppPlan` 큐 + 동기식 `EventStream`)를 실행하는 동기 진입점.
  - `run_async<M: Model>(model: M) -> IoResult<()>` — 동일한 동기식 폴링 루프에 위임하는 `async fn` 래퍼(현재는 외부 실행기에 양보(yield)하지 않고 호출 스레드를 차단함).

### 완전한 카운터 예제 {#complete-counter-example}

```verum
mount core.io.{IoResult};
mount core.term.*;

type Counter is { count: Int };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() },
            Msg.Decrement => { self.count -= 1; none() },
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let paragraph = Paragraph.new()
            .text([Line.raw(f"Count: {self.count}")])
            .block(Block.new().title(" counter ").borders(Borders.ALL));
        f.render_widget(&paragraph, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up     => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down   => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    // 동기 진입점; async main 내부에서는 `run_async(Counter { count: 0 }).await`를 사용하십시오.
    run(Counter { count: 0 })
}
```

### 대화형 프롬프트 (비-TUI) {#interactive-prompts-non-tui}

`core.term.app`의 동기식 프롬프트는 stdin에서 키 이벤트를 읽습니다(Up/Down 또는
`k`/`j`로 선택지 순환 이동; `multi_select`에서 Space로 토글; Enter로 수락;
Escape로 `Maybe.None` 또는 빈 리스트로 취소; 선택지가 비어 있으면 터미널을 열지
않고 즉시 반환):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive`는 이름이 겹치며 `IoResult` 래퍼가 없는 별도의 패밀리를 정의하므로, 한 스코프에서는 한 패밀리만 마운트하십시오.

:::note{title="다중 화면 앱"}
`core.term.app`에는 전용 화면 라우터나 명령 팔레트 위젯이 포함되어 있지 않습니다. 다중 화면 내비게이션은 `Model` 상태의 합 타입으로 표현하고 `update`, `view` 및 `handle_event` 내부에서 분기하십시오.
:::

### OSC 133 시맨틱 영역 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app`은 `SemanticZone`, `Politeness` 및 `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`를 재내보내기합니다. `core.term.app.accessibility`에는 네 가지 편의 마커가 있습니다:

| 헬퍼 | OSC 133 시퀀스 | 의미 |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | 프롬프트 시작 (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | 명령 입력 시작 (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | 명령 출력 시작 (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | 명령 완료 (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone`은 `Region { role: Text, label: Text }` 및 `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`)도 정의합니다.

---

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — 클립보드 OSC 52, 12개 ANSI 커서 시퀀스 이미터 전체, 이스케이프 상수 및 원시 터미널 타입 |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — Elm `Model` 프로토콜, `AppMessage`, 프롬프트 및 구독 |
| `core.term.widget` (모든 위젯 및 `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | 플랫폼 TTY/WinCon I/O 어댑터 — 대화형 터미널 픽스처 필요 |

## 참고 항목 {#see-also}

- [TUI 개요 및 읽기 지도](/ko/docs/stdlib/term/overview) — 전체 다중 페이지 가이드, 개념, 레시피 및 API 레퍼런스.
- [API 레퍼런스 — 애플리케이션 프레임워크](/ko/docs/stdlib/term/reference/api-app)
- [API 레퍼런스 — 위젯](/ko/docs/stdlib/term/reference/api-widgets)
- [다른 TUI 프레임워크와의 비교](/ko/docs/stdlib/term/comparisons)
- [`core.async`](/ko/docs/stdlib/async) — `Command`와 `Subscription`을 뒷받침하는 비동기 스트림 및 타이머.
- [`core.sys`](/ko/docs/stdlib/sys) — Layer 0 하부의 플랫폼 termios / WinCon 인터페이스.
