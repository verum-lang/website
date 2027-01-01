---
sidebar_position: 6
title: API 參考 — 原始終端機
description: "RawTerminal、EscapeWriter、TermCapabilities、CursorShape、剪貼簿。"
locale: "zh-tw"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/zh-tw/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "在直譯器下，core-tests/term/raw/capabilities 為 complete 且 core-tests/term/raw/{clipboard, cursor, escape, mod} 具備直譯器 partial 涵蓋率；即時 POSIX/Windows TTY 後端與原生 AOT 一致性另行追蹤。"
---

# API 參考 — 原始終端機 {#api-reference-raw-terminal}

所有型別皆位於 `core.term.raw`。這是最底層的介面：如果您需要框架提供的保證（結束時還原、Mode 2026、能力偵測），但不需要其 Elm 迴圈，這一層正是您的選擇。

## 快速開始 {#quick-start}

從 `core.term.raw` 建構 `TerminalSize`、`CursorShape`、`ClearMode` 與 `ColorSupportLevel` 值：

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

`TerminalMode` 保存了原始終端機後端所使用的已儲存模式。其欄位僅限於 `core.term.raw` 內部存取。應用程式透過 `RawTerminal` 方法變更模式。`TerminalSize` 是 `size()` 所回傳的公開資料；呼叫端可讀取其儲存格網格與選用的像素尺寸。

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 每種形狀皆為 BLINKING/STEADY 成對出現；第三對為 `Bar`。
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// 每種模式提供單一接受 Bool 的設定方法 — 滑鼠擷取、括號貼上與焦點事件
// 並沒有成對的 enable_/disable_ 方法。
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

// 協定實作：RawTerminal, EscapeWriter, Read, Write, Drop
```

在 macOS 與 Linux（`@cfg(any(target_os = "linux", target_os = "macos"))`）上，`PosixTerminal.new()` 會儲存標準輸入（`fd 0`）目前的屬性。`PosixTerminal.from_fd(fd)` 則會儲存所提供檔案描述子的屬性。若遇到無效的描述子或非終端機裝置，兩個建構子皆會回傳 I/O 錯誤。`enable_raw_mode()` 會停用規範輸入（canonical input）、回顯（echo）、訊號處理與輸出後處理，使阻塞讀取能夠在收到單一位元組時立即回傳。`disable_raw_mode()` 會還原已儲存的屬性。卸除（drop）一個仍處於替代螢幕或原始模式的終端機實例時，也會嘗試進行還原。當呼叫端需要觀察還原失敗的錯誤時，請明確呼叫 `disable_raw_mode()`。

在 Windows（`@cfg(target_os = "windows")`）上，`WindowsTerminal.new() -> IoResult<WindowsTerminal>` 透過啟用虛擬終端機處理（Virtual Terminal Processing）的 Windows Console API 實作了相同的 `RawTerminal`、`EscapeWriter`、`Read`、`Write` 與 `Drop` 介面。

## `EscapeWriter` {#escapewriter}

使用 `write_sequence` 輸出完整的 UTF-8 控制序列。使用具型別的方法處理 CSI 參數或 OSC 與 DCS 負載。每次呼叫都會將所有權轉移給後端，後端可能會對資料進行緩衝。繼承自 `Write` 的 `write_all` 則接受借用的位元組切片。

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

`core.term.raw` 亦重新匯出了獨立的輔助函式，用於替代螢幕、尺寸查詢、游標控制與描述子讀取（`enter_alternate_screen`、`leave_alternate_screen`、`get_terminal_size`、`save_position`、`restore_position`、`move_to`、`move_up`、`move_down`、`move_right`、`move_left`、`set_shape`、`query_position`、`poll_read`、`blocking_read`）。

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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // 阻塞式 OSC 11 查詢，逾時 100 毫秒
```

`core.term.raw` 重新匯出了 `TermCapabilities`、`ColorSupportLevel as ColorProfile`、`UnicodeSupport`、`MouseProtocol`、`detect_capabilities` 與 `query_background_color`（`QueryRgb` 與 `ColorSupportLevel` 位於 `core.term.raw.capabilities`，使第 0 層不需依賴第 2 層的 `core.term.style.color.Rgb`）。

根據 `$TERM`、`$COLORTERM`、`$TERM_PROGRAM`、`$TMUX`、`$STY`、`$NO_COLOR`、`$LANG` 啟發式規則以及已知支援良好的終端機清單（`iTerm.app`、`iTerm2.app`、`kitty`、`WezTerm`、`Alacritty`、`Rio`、`ghostty`、`foot`、`contour`、`warp`、`vscode`）建構而成。

## 剪貼簿（OSC 52） {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` 會將 `text` 進行 Base64 編碼並發出 `OSC 52 ; c ; <base64> ST`。`clipboard_get` 會發出 `OSC 52 ; c ; ? ST`；回應將作為輸入事件送達，由 `InputParser` 進行剖析。大多數現代終端機皆支援此功能並提供個別應用程式的權限控管（Kitty、iTerm2、foot、WezTerm）。
