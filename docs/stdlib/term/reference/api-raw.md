---
sidebar_position: 6
title: API reference — raw terminal
description: RawTerminal, EscapeWriter, TermCapabilities, CursorShape, clipboard.
---

# API reference — raw terminal

All types live in `core.term.raw`. This is the lowest layer: if you need
the framework's guarantees (restore-on-exit, Mode 2026, capability
detection) but not its Elm loop, this is your level.

## `RawTerminal`

`TerminalMode` holds the saved mode used by the raw terminal backends.
Its fields are restricted to `core.term.raw`. Applications change modes
through `RawTerminal` methods. `TerminalSize` is public data returned by
`size()`; callers can read its cell grid and optional pixel dimensions.

```verum
public type RawTerminal is protocol extends Read + Write { ... };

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

// ONE setter per mode, taking a Bool — there is no enable_/disable_
// pair for mouse capture, bracketed paste or focus events.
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

## `PosixTerminal`

```verum
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>

implement RawTerminal for PosixTerminal { /* ... */ }
```

On macOS and Linux, `new()` saves the current attributes of standard input.
`from_fd(fd)` saves the attributes of the supplied descriptor. Both constructors return an I/O error for an invalid descriptor or a non-terminal.
`enable_raw_mode()` disables canonical input, echo, signal processing and
output post-processing. A blocking read can then return a single byte.
`disable_raw_mode()` restores the saved attributes. Dropping a terminal that
still has raw mode enabled also attempts restoration. Call `disable_raw_mode()`
explicitly when the caller needs to observe a restoration error.

## `EscapeWriter`

Use `write_sequence` for a complete UTF-8 control sequence. Use the typed
methods for CSI parameters or OSC and DCS payloads. Each call passes
ownership to the backend, which may buffer the data. The inherited
`Write.write_all` accepts a borrowed byte slice.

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

## `TermCapabilities`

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
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // blocking, 100 ms timeout
```

Built from `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, `$LANG` / `$LC_ALL` heuristics and known-good-program lists
(`iTerm.app`, `kitty`, `WezTerm`, `Alacritty`, `foot`, `ghostty`, ...).

## Clipboard (OSC 52)

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` emits a read request; the response arrives as an input
event and must be parsed by the `InputParser`. Most modern terminals
support this with per-app permission (Kitty, iTerm2, foot, WezTerm).
