---
sidebar_position: 6
title: "API 参考 —— 原始终端"
description: "RawTerminal、EscapeWriter、TermCapabilities、CursorShape、剪贴板。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/zh/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "在解释器下，core-tests/term/raw/capabilities 为 complete 且 core-tests/term/raw/{clipboard, cursor, escape, mod} 具备解释器 partial 覆盖；实时 POSIX/Windows TTY 后端与原生 AOT 对等性将单独跟踪。"
---

# API 参考 —— 原始终端 {#api-reference-raw-terminal}

所有类型均位于 `core.term.raw`。这是最底层接口：如果你需要框架提供的保证（退出时恢复终端状态、Mode 2026、能力检测），但不需要其 Elm 循环，这一层正是为你准备的。

## 快速开始 {#quick-start}

从 `core.term.raw` 构造 `TerminalSize`、`CursorShape`、`ClearMode` 与 `ColorSupportLevel` 值：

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

`TerminalMode` 保存原始终端后端记录的模式状态。其字段限定在 `core.term.raw` 内可见。应用通过 `RawTerminal` 的方法切换模式。`TerminalSize` 是 `size()` 返回的公开数据；调用方可以读取字符网格尺寸以及可选的像素尺寸。

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Each shape is a BLINKING/STEADY pair; the third pair is `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// One setter per mode taking a Bool — there is no enable_/disable_
// pair for mouse capture, bracketed paste, or focus events.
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

// 实现的协议：RawTerminal, EscapeWriter, Read, Write, Drop
```

在 macOS 和 Linux（`@cfg(any(target_os = "linux", target_os = "macos"))`）上，`PosixTerminal.new()` 保存标准输入（`fd 0`）的当前属性。`PosixTerminal.from_fd(fd)` 保存指定文件描述符的属性。若描述符无效或不是终端设备，两个构造函数均返回 I/O 错误。`enable_raw_mode()` 关闭规范输入、回显、信号处理与输出后处理，使阻塞读取能够立即返回单个字节。`disable_raw_mode()` 恢复已保存的属性。销毁仍启用着备用屏幕或原始模式的终端实例时，也会尝试自动恢复。若调用方需要捕获恢复错误，请显式调用 `disable_raw_mode()`。

在 Windows（`@cfg(target_os = "windows")`）上，`WindowsTerminal.new() -> IoResult<WindowsTerminal>` 在启用了 Virtual Terminal Processing 的 Windows Console API 之上实现了相同的 `RawTerminal`、`EscapeWriter`、`Read`、`Write` 和 `Drop` 接口。

## `EscapeWriter` {#escapewriter}

对完整的 UTF-8 控制序列使用 `write_sequence`。对 CSI 参数或 OSC/DCS 负载使用带类型的方法。每次调用都会将所有权转移给可能缓冲数据的后端。继承自 `Write` 的 `Write.write_all` 接受借用的字节切片。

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

`core.term.raw` 还重新导出了用于备用屏幕、尺寸查询、光标控制与描述符读取的独立辅助函数（`enter_alternate_screen`、`leave_alternate_screen`、`get_terminal_size`、`save_position`、`restore_position`、`move_to`、`move_up`、`move_down`、`move_right`、`move_left`、`set_shape`、`query_position`、`poll_read`、`blocking_read`）。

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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // 阻塞式 OSC 11 查询，100 毫秒超时
```

`core.term.raw` 重新导出 `TermCapabilities`、`ColorSupportLevel as ColorProfile`、`UnicodeSupport`、`MouseProtocol`、`detect_capabilities` 与 `query_background_color`（`QueryRgb` 与 `ColorSupportLevel` 定义在 `core.term.raw.capabilities` 中，使第 0 层无需依赖第 2 层的 `core.term.style.color.Rgb`）。

基于 `$TERM`、`$COLORTERM`、`$TERM_PROGRAM`、`$TMUX`、`$STY`、`$NO_COLOR`、`$LANG` 启发式规则以及已知兼容终端列表（`iTerm.app`、`iTerm2.app`、`kitty`、`WezTerm`、`Alacritty`、`Rio`、`ghostty`、`foot`、`contour`、`warp`、`vscode`）构建。

## 剪贴板 (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` 将 `text` 进行 base64 编码并发出 `OSC 52 ; c ; <base64> ST`。`clipboard_get` 发出 `OSC 52 ; c ; ? ST`；响应作为输入事件到达，由 `InputParser` 解析。大多数现代终端按应用权限支持此特性（Kitty、iTerm2、foot、WezTerm）。
