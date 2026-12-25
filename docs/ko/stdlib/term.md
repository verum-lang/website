---
sidebar_position: 4
title: "term (터미널)"
description: "7계층 TUI 프레임워크 — 원시 I/O, 이벤트, 스타일, 렌더링, 레이아웃, 위젯, 앱."
status: partial
locale: "ko"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/ko/docs/stdlib/term"
---

# `core.term` — 터미널 / TUI 프레임워크 {#core-term-terminal-tui-framework}

7계층 TUI 프레임워크입니다. 각 계층은 독립적이며 상위 계층은 선택 사항이므로, 필요할 때 원시 모드(raw mode)로 내려갈 수 있습니다.

```
Layer 6  앱 프레임워크             Model, run, Command, Subscription, 프롬프트, OSC 133 영역
Layer 5  위젯 라이브러리           Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Layer 4  레이아웃 엔진             Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Layer 3  렌더링 엔진               Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Layer 2  스타일 및 색상            Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Layer 1  이벤트 시스템             Event, KeyEvent, MouseEvent, InputParser, EventStream
Layer 0  원시 터미널 I/O           RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Layer 0 — 원시 터미널 {#layer-0-raw-terminal}

터미널 모드를 변경하려면 `RawTerminal` 메서드를 사용하십시오. `TerminalMode`의 필드는 `core.term.raw` 내의 백엔드 모듈로 제한됩니다. `TerminalSize`는 셀 그리드와 선택적 픽셀 크기를 공개 필드로 노출합니다.

`Terminal.backend_mut()`는 활성 백엔드를 배타적으로 대여합니다. Linux와 macOS에서는 `PosixTerminal` 참조를 반환합니다. Windows에서는 `WindowsTerminal` 참조를 반환합니다. 두 타입 모두 해당 타깃의 `core.term.raw` 및 `core.term`에서 사용할 수 있습니다.

Windows 생성자는 표준 입력 및 표준 출력의 콘솔 모드를 읽습니다. 두 핸들 중 하나라도 리디렉션되어 있으면 `StreamError`로 실패할 수 있습니다. 출력은 버퍼링됩니다. 부분 쓰기 후 플러시(flush)가 실패하면, 플러시를 재시도할 때 아직 확인되지 않은 첫 번째 바이트부터 다시 시작합니다.

macOS에서 `core.term.raw.get_terminal_size(fd)`는 해당 디스크립터의 창 크기를 읽습니다. 픽셀 크기가 0이면 `Maybe.None`으로 반환됩니다. 창 크기를 보고할 수 없는 디스크립터는 `StreamError`를 반환합니다.

`core.term.raw.screen.query_cursor_position(fd)`는 `fd`에 DSR 요청을 보내고 0 기반 `(row, column)` 좌표를 반환합니다. 호출하기 전에 터미널을 원시 모드로 전환하십시오. 형식이 잘못된 완전한 응답은 `InvalidData`를 반환합니다. 불완전한 응답은 100ms 후 타임아웃됩니다.

`core.term.raw.query_background_color(fd)`는 표준 출력으로 OSC 11을 보내고 동일한 제한 시간 내에 `fd`로부터 응답을 읽습니다. BEL 또는 ST 종결자를 허용하며 `Maybe<QueryRgb>`를 반환합니다. 공개 `r`, `g`, `b` 필드는 8비트 성분을 담습니다. 응답이 없거나 형식이 잘못된 경우 `Maybe.None`을 반환합니다.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 각 모양은 BLINKING/STEADY 쌍입니다 — 단순 `Block`, `Line`, `Underline`은
// 없으며, 세 번째 쌍은 `Line`이 아니라 `Bar`입니다.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // 전체 화면             (CSI 2 J)
    | Purge          // 화면 + 스크롤백       (CSI 3 J)
    | AfterCursor    // 커서 → 화면 끝        (CSI 0 J)
    | BeforeCursor   // 시작 → 커서           (CSI 1 J)
    | CurrentLine    // 현재 줄               (CSI 2 K)
    | UntilNewLine;  // 커서 → 줄 끝          (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal`은 직접 생성하는 타입이 아니라 프로토콜입니다
// (`core/term/raw/mod.vr:112`, Read + Write 확장). `termios.vr`과
// `wincon.vr`이 이를 구현하며, 플랫폼 계층에서 획득합니다.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// 모드당 Bool을 받는 하나의 설정자만 있습니다 — enable_/disable_ 쌍은 없습니다.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter는 Write를 확장하며 커서 이동과 제어 시퀀스를 처리합니다.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

라이터(writer)는 완전한 시퀀스, CSI 매개변수 목록, 또는 OSC 및 DCS 페이로드의 소유권을 가져옵니다. 백엔드는 호출 후 이러한 값을 버퍼링할 수 있습니다. Layer 3에서 스타일을 조합하려면 `Style`과 렌더 `Buffer`를 사용하십시오.

직접적인 제어가 필요하거나 상위 계층이 지원하지 않는 환경을 대상으로 하는 경우 Layer 0을 사용하십시오.

---

## Layer 1 — 이벤트 {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// 네 개가 아니라 세 개의 필드입니다 — `state`는 없습니다.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// 기능 키 배리언트는 `F`가 아니라 `Fn`이며, ESC 키는 `Esc`가 아니라
// `Escape`이고, `Media(MediaKey)`는 없습니다. `Space`와 `KeypadBegin`은
// 실제로 존재합니다.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // NumLock이 꺼진 상태의 키패드 5
    | Null;                              // Ctrl+Space 또는 NUL 바이트

type KeyEventKind is Press | Release | Repeat;

// `Modifiers`는 대문자 상수를 가진 비트 레코드입니다 — 언어에
// `bitflags` 구문은 없습니다.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `cols`가 아니라 `columns`

type InputParser is { ... };                      // ANSI FSM
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // 블로킹
stream.try_read()      // 논블로킹
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()`는 비동기(ASYNC) 스트림에 있으며, 어느 쪽에도 `poll_with_timeout`은
// 없습니다.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Layer 2 — 스타일 및 색상 {#layer-2-style-colour}

```verum
// 16개 ANSI 색상은 base/Light가 아니라 base/Dark로 명명됩니다 — `DarkRed`는
// `Red`의 어두운 절반이며, `Light*` 계열은 전혀 없습니다.
type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)                  // `Indexed`가 아니며 UInt8이 아닌 Int
    | TrueColor(Rgb)                // `Rgb(Rgb)`가 아님
    | FromHsl(Hsl);                 // `Hsl(Hsl)`이 아님

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// 파싱은 Rgb에 있으며 Result가 아니라 Maybe를 반환합니다 —
// `Color.from_hex`와 `ColorError`는 없습니다.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" 또는 "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// 프로파일은 `adapt_color`에 전달하는 값이며, `core.term`의 어떤 기능도
// 자동으로 감지해 주지 않습니다 — `detect_color_profile`은 없습니다.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// 하나가 아니라 두 개의 modifier 필드입니다. `Style`은 패치 가능합니다:
// `add_modifier`는 패치가 켜는(ON) 속성이고 `sub_modifier`는 끄는(OFF)
// 속성이므로, `.not_italic()`을 API의 빈틈 없이 표현할 수 있습니다.
type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};

Style.new()
    .fg(Color.Red)
    .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
    .bold()
    .underlined()
    .not_italic()

type Theme is { ... };
Theme.dark() -> Theme                Theme.light() -> Theme
Theme.auto_detect(bg_color: Maybe<Rgb>) -> Theme
theme.role(&"primary")               theme.role(&"text_dim")
```

---

## Layer 3 — 렌더링 {#layer-3-rendering}

`Buffer`는 터미널 열(column)을 저장합니다. 하나의 자소(grapheme)는 두 열을 차지할 수 있습니다. 첫 번째 셀에는 텍스트와 스타일이 저장되고, 두 번째 셀에는 연속(continuation) 여부가 기록됩니다. 병합(merge)은 대상 버퍼와 요청된 사각형 안에 두 열이 모두 들어맞을 때 두 열을 함께 복사합니다.

```verum
mount core.term.render.buffer.Buffer;
mount core.term.layout.rect.Rect;
mount core.term.style.style.Style;
mount core.term.style.color.Color;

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

`render_line()`은 `" 界"`를 반환합니다. 자소 문자열의 경우 `Buffer.set_string`이 연속 셀을 자동으로 기록하고 다음 열 위치를 반환합니다. 외부에서 공급된 좌표를 읽기 전에는 `in_bounds(x, y)`를 사용하십시오. `get`은 셀을 불변 대여하고 `get_mut`는 배타적으로 대여합니다. 셀에서 `grapheme()`은 텍스트를 대여하고, `style()`은 스타일을 읽으며, `set_style`은 셀의 열 역할을 보존합니다. 셀 동등성 비교에는 밑줄 색상도 포함됩니다.

`Frame`은 위젯에 그리기 영역을 제공하고 요청된 커서 위치를 기록합니다. `Viewport`는 전체 터미널을 덮거나, 일정 수의 인라인 행을 예약하거나, 고정 사각형을 차지할 수 있습니다. `Terminal.new()`는 프로세스 터미널을 엽니다. `draw` 메서드는 프레임을 렌더링하고 버퍼 간의 차이만 플러시합니다. 백엔드는 커서 가시성, 화면 지우기 및 플러시를 노출합니다.

---

## Layer 4 — 레이아웃 {#layer-4-layout}

`Rect.new(x, y, width, height)`로 사각형을 생성합니다. 원점은 부호 있는 정수입니다. 음이 아닌 크기는 `width()`와 `height()`로 읽습니다.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal`은 한 위치에서 잘라 쌍(PAIR)을 반환하며, 제약 조건
// 해석기가 아닙니다. 제약 조건으로 분할하는 것은 `TermLayout`입니다.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // CSS 순서
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// 타입 이름은 `LayoutConstraint`입니다. (`Constraint`는 core.database의
// 다른 타입입니다.) `Fixed`는 없고 정확한 크기는 `Length`이며, `Fill`은
// 단독으로 쓰이지 않고 가중치(WEIGHT)를 가집니다.
type LayoutConstraint is
    | Length(Int)               // 셀 단위의 정확한 크기
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // 분자, 분모
    | Fill(Int);                // 나머지 공간의 몫, 가중치 > 0

type Direction is Horizontal | Vertical;

// `Flex`는 빌더가 아니라 여유 공간을 분배하는 방식을 나타내는 열거형입니다.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout`은 Rect를 분할하는 주체입니다. `Fill`은 가중치(WEIGHT)를
// 가지며, `margin`은 `Margin` 레코드를 받고, `split`은 Rect를 값으로 받습니다.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// CSS 모델을 위한 별도의 flexbox 엔진:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// 트랙은 빌더가 아니라 생성자(CONSTRUCTOR) 인자이며, 결과는 Rect 행들의
// 리스트입니다 — `GridAreas` 타입은 없습니다.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---
## Layer 5 — 위젯 {#layer-5-widgets}

### 프로토콜 {#protocols}

```verum
// core/term/widget/protocol.vr 발췌. 둘 다 소유된 `Rect`와 `&mut Frame`이
// 아닌 `Buffer`를 받으며, 상태가 있는(stateful) 프로토콜의 메서드 이름도
// `render`입니다(`render_stateful`은 없습니다). 수신자(receiver)가 다름에
// 유의하십시오: `Widget`은 대여하고, `StatefulWidget`은 소유권을 소비합니다.
type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
}
type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
}
type Styled is protocol {
    fn style(self, style: Style) -> Self;
}
```

### 기본 위젯 {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders`는 합 타입이 아니라 비트 집합(BIT SET)입니다. 상수는 `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`이며 `.union(…)`으로 조합합니다. |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | 텍스트 인자를 받지 않습니다 — 텍스트는 빌더로 지정합니다 |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | `(x, y)` 오프셋 |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | 스타일이 적용된 단일 줄 — 생성자는 `from`이며, `Line.raw(text)` / `Line.styled(text, style)`로 직접 생성할 수 있습니다 |
| `TextSpan.raw("text")` | 인라인 텍스트 구간(run) — 스타일이 적용된 형태는 `TextSpan.styled("text", Style.new().fg(Color.Red))`입니다 |

스팬 타입은 `TextSpan`입니다. 단순 `Span`이 아니며, `Span`이라는 이름은 한 가지가 아니라 두 가지 다른 용도로 존재합니다(확인 결과):

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- 원하는 타입
# core/meta/span.vr               Span = MetaSpan   (매크로 위생)
# core/tracing/data.vr            Span              (트레이싱 스팬)
```

따라서 유추해서 `Span.new(…)`를 작성하면 아무런 경고 없이 mount가 가져온 다른 두 타입 중 하나에 바인딩됩니다.

### 대화형 위젯 {#interactive-widgets}

아래의 모든 줄은 이를 선언하는 `implement` 블록에서 직접 읽어온 것입니다. 이전 문서에 그럴듯해 보이는 형태가 적혀 있던 곳에는 실제 API를 나란히 표기했습니다. 존재한 적 없는 빌더도 마치 존재하는 것처럼 읽히기 쉽기 때문입니다.

```verum
// --- 선택 가능한 리스트 ------------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- 테이블 ----------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// 열 너비는 `.widths(…)` 빌더가 아니라 생성자(CONSTRUCTOR) 인자이며,
// 행/셀 타입은 `TableRow` / `TableCell`입니다. `TableRow.new`는 셀
// 텍스트들을 받으며, 스타일이 있는 셀에는 `TableCell`을 사용합니다.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- 트리 -----------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // 선택된 노드로 가는 경로
    expanded: List<List<Int>>,    // 펼쳐진 노드들의 경로
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- 메뉴 -----------------------------------------------------------
// 메뉴는 수직 방향이며, 방향 설정 옵션은 없습니다. 수평 탭은 `Tabs`입니다.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- 텍스트 입력 -----------------------------------------------------
// 상태는 `value`와 커서/앵커 쌍을 보관합니다 — 선택 영역은 `Maybe<(Int, Int)>`
// 필드가 아니라 둘 사이의 구간입니다.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // 비밀번호 필드: 글리프 마스킹
    .render(area, f.buffer, &mut state)

// --- 게이지 ----------------------------------------------------------
// `.label`은 `TextSpan`을 받으며, 일반 텍스트용은 `.label_text`입니다.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (또는 .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- 탭 -----------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- 스크롤바 ------------------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// 방향에 따라 생성자(CONSTRUCTOR)가 정해지며, `Scrollbar.new`는 없습니다.
Scrollbar.vertical()                      // 또는 Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- 캔버스 ---------------------------------------------------------
// 반대쪽 두 모서리 사이에 대각선을 그립니다. 두 끝점 모두 보입니다.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- 스파크라인 / 막대 차트 -------------------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// 막대 차트는 막대 그룹(GROUPS)을 받으며, 막대별 설정은 `Bar`에 있습니다.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- 대화상자 ---------------------------------------------------------
// 본문은 생성자 인자입니다. 버튼에는 `.primary()`가 없으며, 어떤 버튼이
// 강조되는지는 `DialogState`가 관리하고 버튼별 설정 두 가지는 `.style`과
// `.focused_style`입니다.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- 스피너 / 알림 ------------------------------------------
// 프레임 집합은 생성자 인자이며, 명명된 집합들은 함수입니다:
// `SpinnerFrames.dots()`, 또는 축약형 `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// 알림은 수준(LEVEL)으로부터 생성합니다: info / warning / error / success.
// `Notification.new`는 없습니다.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Layer 6 — 애플리케이션 프레임워크 {#layer-6-application-framework}

Elm 아키텍처 루프입니다. `Model`을 구현하고 실행하십시오.

```verum
// core/term/app/app.vr에서 복사함. 연관 타입은 `Message`가 아니라 `Msg`이며,
// `subscriptions`는 리스트가 아니라 하나의 `Subscription`을 반환하고, 터미널
// 입력은 subscription이 아니라 `handle_event`를 통해 들어옵니다. `init`,
// `handle_event`, `subscriptions`, `on_quit`은 모두 기본 구현이 있으므로
// 반드시 작성해야 하는 것은 `update`와 `view` 두 가지입니다.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // 기본 구현 있음
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // 기본 구현 있음
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // 기본 구현 있음
    fn on_quit(&mut self);                                    // 기본 구현 있음
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// 연관 함수가 아니라 자유 함수(FREE FUNCTIONS)입니다 — `Command.none()`은 존재하지 않습니다.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// 역시 자유 함수입니다. 같은 이름의 Command 빌더와 이름이 충돌하는 경우
// `core.term.app`에서 별칭으로 재내보내집니다: `none` -> `sub_none`,
// `batch` -> `sub_batch`, `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// 사용자 고유의 Msg를 감싸는 런타임 봉투입니다. 모델은 오직 `Msg`만
// 관측하며, 루프가 내부적으로 주고받는 것이 `AppMessage<Msg>`입니다.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### 예제 {#example}

```verum
type Counter is { count: Int, running: Bool };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Quit      => { self.running = false; Command.exit() }
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new().title(&" counter ").borders(Borders.All))
            .render(f, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up   => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down => Maybe.Some(Msg.Decrement),
                KeyCode.Char('q') | KeyCode.Escape  => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter { count: 0, running: true }).await.expect("tui");
}
```

### 대화형 프롬프트 (비-TUI) {#interactive-prompts-non-tui}

이 동기 프롬프트들은 표준 입력에서 키 이벤트를 읽습니다. 선택 프롬프트에서는 위/아래 화살표(또는 `k`와 `j`)가 선택지를 순환합니다. 스페이스바는 다중 선택에서 항목을 토글합니다. Enter는 강조된 인덱스나 체크된 인덱스 집합을 원래 순서대로 수락합니다.

Escape는 취소합니다. 취소되거나 빈 선택은 `select`의 경우 `Maybe.None`을, `multi_select`의 경우 빈 리스트를 반환합니다. 빈 옵션 리스트는 터미널을 열기 전에 반환됩니다. 확인 프롬프트에서는 Enter가 기본 응답인 `false`를 수락합니다.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive`는 `IoResult` 래퍼가 없는 동일한 이름의 두 번째 계열을 제공합니다 — `confirm(prompt: &Text) -> Bool`, `select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`, `input_default`, `input_validated`, `input_required`. 둘 중 하나를 mount하십시오. 반환 형태가 다릅니다.

### 라우터와 명령 팔레트 — 제공되지 않음 {#router-and-command-palette-not-shipped}

:::caution{title="제공되지 않음"}
`Router`, `Screen`, `CommandPalette`는 터미널 프레임워크의 일부가 아닙니다. 확인 결과:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

`\b`는 핵심적인 역할을 합니다. 이것이 없으면 패턴이 실제로 제공되는 `public type AppMessage`와도 일치하여, 명령어가 근거로 제시된 상자와 모순되게 됩니다.

```
```

선언 검색 범위는 `core/term/`으로 한정됩니다. 다른 모듈들은 이름이 겹치는 서로 다른 타입을 정의합니다: `core/net/weft/router.vr`은 HTTP `Router`를 제공하고, `core/cli/runtime.vr`은 명령줄 `App`을 제공합니다. 어느 쪽도 터미널 내비게이션이나 명령 팔레트 빌더를 제공하지 않습니다.

제공되는 Layer 6 표면은 `core/term/app/mod.vr`의 다섯 개 재내보내기(`grep '^public mount' core/term/app/mod.vr`)뿐이며 그 외에는 없습니다:

    Model, AppMessage, run, run_async          위의 Elm 루프
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

현재 다중 화면 앱은 상태에 현재 화면을 보관하고 `handle_event`에서 이를 분기하는 단일 `Model`로 구현합니다.
:::

### 접근성 영역 {#accessibility-zones}

`write_semantic_zone`은 프레임과 영역이 아니라 이스케이프 라이터(WRITER)와 영역 두 개의 인자를 받으며, 이 영역들은 OSC 133 셸 영역입니다. `Heading`과 `ListItem`은 없으며, 가장 가까운 것은 선언에서 향후 확장으로 표시된 `Region { role, label }`입니다.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // 향후 확장
    | Live { politeness: Politeness };        // 향후: 라이브 영역

type Politeness is Off | Polite | Assertive;
```

공개 표면 — `core/term/app/accessibility.vr`은 수신자를 `&mut (dyn EscapeWriter)`로 표기합니다:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// 같은 파일의 명명된 축약형:
mark_prompt_start(writer)     mark_command_input(writer)
```

렌더링 계층은 셸, 터미널 멀티플렉서 및 스크린 리더가 소비할 수 있는 표준 준수 OSC 133 마커를 방출합니다.

---

## 횡단 관용구 {#cross-cutting-idioms}

### 차등 렌더링 {#differential-rendering}

`Terminal.draw(|f| ...)`는 새 `Frame`을 생성하고 이전 프레임과 비교하여 변경된 셀만 방출합니다. 이를 통해 깜빡임 없는 부드러운 애니메이션이 가능합니다.

### 스타일 합성 {#style-composition}

스타일은 가산적(additive)입니다 — `Style.new().fg(Color.Red).bold()`는 점진적으로 누적됩니다. `Style.reset()`은 모든 설정을 초기화합니다.

### 반응형 레이아웃 {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## 함께 보기 {#see-also}

- **[시작하기 → 둘러보기](/ko/docs/getting-started/tour)** — 빠른 TUI 예제.
- **[async → 스트림](/ko/docs/stdlib/async)** — 이벤트 스트림.
- **[sys → 원시 터미널](/ko/docs/stdlib/sys)** — 플랫폼 termios / kqueue.
