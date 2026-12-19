---
sidebar_position: 6
title: "API 参考 —— 原始终端"
description: "RawTerminal、EscapeWriter、TermCapabilities、CursorShape、剪贴板。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "f44869f49c157e3e"
slug: "/zh/docs/stdlib/term/reference/api-raw"
---

# API 参考 —— 原始终端 {#api-reference-raw-terminal}

所有类型均位于 `core.term.raw`。这是最底层：如果你需要框架提供的保障（退出时恢复终端、Mode 2026 同步输出、能力探测），但不需要其 Elm 循环，这一层正是你的切入点。

## `RawTerminal` {#rawterminal}

`TerminalMode` 保存原始终端后端所使用的已保存模式。其字段限制在 `core.term.raw` 内部访问。应用程序通过 `RawTerminal` 的方法切换模式。`TerminalSize` 是 `size()` 返回的公开数据；调用方可以读取其单元格网格尺寸及可选的像素尺寸。

```verum
public type RawTerminal is protocol extends Read + Write { ... };

public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// 每种形状均为“闪烁 / 静止”成对出现；第三组形状为 `Bar`。
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// 每种模式仅提供单个接受 Bool 的设置器 —— 鼠标捕获、括号粘贴和焦点事件
// 均不存在成对的 enable_ / disable_ 方法。
implement RawTerminal {
    fn enable_raw_mode(&mut self) -> IoResult<()>
    fn disable_raw_mode(&mut self) -> IoResult<()>
    fn enter_alternate_screen(&mut self) -> IoResult<()>
    fn leave_alternate_screen(&mut self) -> IoResult<()>
    fn size(&self) -> IoResult<TerminalSize>
    fn is_tty(&self) -> Bool
    fn set_mouse_capture(&mut self, enable: Bool) -> IoResult<()>
    fn set_focus_events(&mut self, enable: Bool) -> IoResult<()>
    fn set_bracketed_paste(&mut self, enable: Bool) -> IoResult<()>
    fn set_cursor_shape(&mut self, shape: CursorShape) -> IoResult<()>
    fn set_cursor_visible(&mut self, visible: Bool) -> IoResult<()>
}
```

## `PosixTerminal` {#posixterminal}

```verum
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>

implement RawTerminal for PosixTerminal { /* ... */ }
```

在 macOS 和 Linux 上，`new()` 会保存标准输入的当前属性。`from_fd(fd)` 会保存所传入文件描述符的属性。对于无效的描述符或非终端设备，两个构造函数均返回 I/O 错误。`enable_raw_mode()` 会禁用规范输入模式、回显、信号处理以及输出后处理。随后阻塞读取即可直接返回单个字节。`disable_raw_mode()` 用于恢复先前保存的属性。丢弃仍处于原始模式下的终端实例时也会尝试恢复属性。当调用方需要观测恢复错误时，应显式调用 `disable_raw_mode()`。

## `EscapeWriter` {#escapewriter}

对于完整的 UTF-8 控制序列，请使用 `write_sequence`。对于 CSI 参数或 OSC 与 DCS 载荷，请使用对应的类型化方法。每次调用都会将所有权移交给后端，后端可能会对数据进行缓冲。继承自 `Write.write_all` 的方法则接受借用字节切片。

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

public fn detect_capabilities(fd: FileDesc) -> TermCapabilities;
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // 阻塞调用，100 毫秒超时
```

基于 `$TERM`、`$COLORTERM`、`$TERM_PROGRAM`、`$TMUX`、`$STY`、`$NO_COLOR`、`$LANG` / `$LC_ALL` 启发式规则以及已知兼容终端程序列表（`iTerm.app`、`kitty`、`WezTerm`、`Alacritty`、`foot`、`ghostty` 等）构建。

## 剪贴板（OSC 52） {#clipboard-osc-52}

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` 会发出一条读取请求；响应内容将作为输入事件到达，且必须由 `InputParser` 解析。大多数现代终端（Kitty、iTerm2、foot、WezTerm）均支持此机制，并按应用授予权限。
