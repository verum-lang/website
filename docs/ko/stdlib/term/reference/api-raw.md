---
sidebar_position: 6
title: "API 레퍼런스 — 원시 터미널"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, clipboard 레퍼런스입니다."
locale: "ko"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/ko/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "인터프리터 환경에서 core-tests/term/raw/capabilities는 complete 상태이고 core-tests/term/raw/{clipboard, cursor, escape, mod}는 인터프리터 partial 커버리지를 갖추고 있으며, 라이브 POSIX/Windows TTY 백엔드와 네이티브 AOT 동등성은 별도로 추적됩니다."
---

# API 레퍼런스 — 원시 터미널 {#api-reference-raw-terminal}

모든 타입은 `core.term.raw`에 정의되어 있습니다. 가장 하위 계층으로, Elm 루프 없이 프레임워크의 보장 기능(종료 시 복원, Mode 2026, 기능 감지)만 필요할 때 이 계층을 사용합니다.

## 빠른 시작 {#quick-start}

`core.term.raw`에서 `TerminalSize`, `CursorShape`, `ClearMode`, `ColorSupportLevel` 값을 생성합니다:

```verum
mount core.term.raw.{ClearMode, CursorShape, TerminalSize};
mount core.term.raw.capabilities.ColorSupportLevel;

fn main() {
    let size = TerminalSize {
        columns: 120,
        rows: 40,
        pixel_width: Maybe.None,
        pixel_height: Maybe.None,
    };
    let shape = CursorShape.SteadyBar;
    let mode = ClearMode.All;
    let color = ColorSupportLevel.TrueColor;
    assert_eq(size.columns, 120);
    assert_eq(size.rows, 40);
    assert(shape is CursorShape.SteadyBar);
    assert(mode is ClearMode.All);
    assert(color is ColorSupportLevel.TrueColor);
    print(f"term raw ok: {size.columns}x{size.rows}\n");
}
```

## `RawTerminal` {#rawterminal}

`TerminalMode`는 원시 터미널 백엔드가 사용하는 저장된 모드를 보유합니다. 이 필드는 `core.term.raw` 내부로 제한되어 있으며, 애플리케이션은 `RawTerminal` 메서드를 통해 모드를 변경합니다. `TerminalSize`는 `size()`가 반환하는 공개 데이터로, 호출자는 셀 그리드와 선택적 픽셀 크기를 읽을 수 있습니다.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 각 모양은 BLINKING/STEADY 쌍이며, 세 번째 쌍은 `Bar`입니다.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// 마우스 캡처, 브래킷 붙여넣기 또는 포커스 이벤트에는 enable_/disable_ 쌍이 없고
// Bool을 받는 모드별 단일 세터만 존재합니다.
public type RawTerminal is protocol extends Read + Write {
    fn enable_raw_mode(&mut self) -> IoResult<()>;
    fn disable_raw_mode(&mut self) -> IoResult<()>;
    fn enter_alternate_screen(&mut self) -> IoResult<()>;
    fn leave_alternate_screen(&mut self) -> IoResult<()>;
    fn size(&self) -> IoResult<TerminalSize>;
    fn is_tty(&self) -> Bool;
    fn set_mouse_capture(&mut self, enable: Bool) -> IoResult<()>;
    fn set_focus_events(&mut self, enable: Bool) -> IoResult<()>;
    fn set_bracketed_paste(&mut self, enable: Bool) -> IoResult<()>;
    fn set_cursor_shape(&mut self, shape: CursorShape) -> IoResult<()>;
    fn set_cursor_visible(&mut self, visible: Bool) -> IoResult<()>;
};
```

## `PosixTerminal` {#posixterminal}

```text
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>
PosixTerminal.flush(&mut self)      -> IoResult<()>
PosixTerminal.write_bytes(&mut self, data: &[Byte]) -> IoResult<Int>
PosixTerminal.write_str(&mut self, s: &Text)        -> IoResult<()>

// 프로토콜 구현: RawTerminal, EscapeWriter, Read, Write, Drop
```

macOS와 Linux(`@cfg(any(target_os = "linux", target_os = "macos"))`)에서 `PosixTerminal.new()`는 표준 입력(`fd 0`)의 현재 속성을 저장합니다. `PosixTerminal.from_fd(fd)`는 전달된 디스크립터의 속성을 저장합니다. 두 생성자 모두 잘못된 디스크립터나 터미널이 아닌 대상에 대해 I/O 오류를 반환합니다. `enable_raw_mode()`는 정규 입력(canonical input), 에코(echo), 시그널 처리 및 출력 후처리를 비활성화하여 블로킹 읽기가 1바이트만으로도 즉시 반환될 수 있게 합니다. `disable_raw_mode()`는 저장된 속성을 복원합니다. 대체 화면이나 원시 모드가 여전히 활성화된 상태에서 터미널을 드롭(drop)해도 복원을 시도합니다. 호출자가 복원 오류를 직접 확인해야 한다면 `disable_raw_mode()`를 명시적으로 호출하십시오.

Windows(`@cfg(target_os = "windows")`)에서는 `WindowsTerminal.new() -> IoResult<WindowsTerminal>`이 Virtual Terminal Processing이 활성화된 Windows Console API 위에서 동일한 `RawTerminal`, `EscapeWriter`, `Read`, `Write`, `Drop` 표면을 구현합니다.

## `EscapeWriter` {#escapewriter}

완전한 UTF-8 제어 시퀀스를 쓸 때는 `write_sequence`를 사용하십시오. CSI 매개변수나 OSC 및 DCS 페이로드에는 타입이 지정된 메서드를 사용하십시오. 각 호출은 소유권을 백엔드로 이전하며 백엔드는 데이터를 버퍼링할 수 있습니다. 상속된 `Write.write_all`은 빌려온 바이트 슬라이스를 받습니다.

```verum
public type EscapeWriter is protocol extends Write {
    fn write_sequence(&mut self, sequence: Text) -> IoResult<()>;
    fn write_csi(&mut self, params: List<Int>, final_byte: Byte) -> IoResult<()>;
    fn write_osc(&mut self, code: Int, data: Text) -> IoResult<()>;
    fn write_dcs(&mut self, data: Text) -> IoResult<()>;
    fn move_to(&mut self, col: Int, row: Int) -> IoResult<()>;
    fn clear(&mut self, mode: ClearMode) -> IoResult<()>;
    fn begin_sync(&mut self) -> IoResult<()>;
    fn end_sync(&mut self) -> IoResult<()>;
};
```

`core.term.raw`는 또한 대체 화면, 크기, 커서 제어 및 디스크립터 읽기를 위한 독립형 헬퍼(`enter_alternate_screen`, `leave_alternate_screen`, `get_terminal_size`, `save_position`, `restore_position`, `move_to`, `move_up`, `move_down`, `move_right`, `move_left`, `set_shape`, `query_position`, `poll_read`, `blocking_read`)를 다시 내보냅니다.

## `TermCapabilities` {#termcapabilities}

```verum
public type TermCapabilities is {
    color_profile: ColorSupportLevel,
    unicode_support: UnicodeSupport,
    mouse_protocol: MouseProtocol,
    has_alternate_screen: Bool,
    has_synchronized_output: Bool,
    has_bracketed_paste: Bool,
    has_focus_events: Bool,
    has_kitty_keyboard: Bool,
    has_kitty_graphics: Bool,
    has_sixel: Bool,
    has_iterm_images: Bool,
    has_hyperlinks: Bool,
    has_osc52_clipboard: Bool,
    has_cursor_shape: Bool,
    term_name: Text,
    term_program: Maybe<Text>,
    is_tmux: Bool,
    is_screen: Bool,
};

public type QueryRgb is {
    public r: UInt8,
    public g: UInt8,
    public b: UInt8,
};
```

```text
detect_capabilities(fd: FileDesc)    -> TermCapabilities
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // 블로킹 OSC 11 쿼리, 100 ms 타임아웃
```

`core.term.raw`는 `TermCapabilities`, `ColorSupportLevel as ColorProfile`, `UnicodeSupport`, `MouseProtocol`, `detect_capabilities` 및 `query_background_color`를 다시 내보냅니다(`QueryRgb`와 `ColorSupportLevel`은 계층 0이 계층 2의 `core.term.style.color.Rgb`에 의존하지 않도록 `core.term.raw.capabilities`에 위치합니다).

`$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`, `$NO_COLOR`, `$LANG` 휴리스틱과 검증된 터미널 목록(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`, `foot`, `contour`, `warp`, `vscode`)을 기반으로 구성됩니다.

## 클립보드 (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set`은 `text`를 base64로 인코딩하여 `OSC 52 ; c ; <base64> ST`를 방출합니다. `clipboard_get`은 `OSC 52 ; c ; ? ST`를 방출하며, 응답은 `InputParser`가 파싱할 입력 이벤트로 도착합니다. 대부분의 최신 터미널(Kitty, iTerm2, foot, WezTerm)은 앱별 권한 설정 하에 이를 지원합니다.
