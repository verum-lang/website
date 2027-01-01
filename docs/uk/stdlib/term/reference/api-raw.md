---
sidebar_position: 6
title: "Довідник API — сирий термінал"
description: RawTerminal, EscapeWriter, TermCapabilities, CursorShape, буфер обміну.
locale: "uk"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/uk/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities має статус complete, а core-tests/term/raw/{clipboard, cursor, escape, mod} мають часткове покриття під інтерпретатором; живі TTY-бекенди POSIX/Windows і паритет із нативним AOT відстежуються окремо."
---

# Довідник API — сирий термінал {#api-reference-raw-terminal}

Усі типи розташовані в `core.term.raw`. Це найнижчий рівень: якщо вам потрібні
гарантії фреймворку (відновлення під час виходу, Mode 2026, визначення
можливостей), але без циклу Elm — це ваш рівень.

## Швидкий старт {#quick-start}

Створіть значення `TerminalSize`, `CursorShape`, `ClearMode` і `ColorSupportLevel` із `core.term.raw`:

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

`TerminalMode` зберігає збережений режим, який використовують бекенди сирого
термінала. Його поля обмежені модулем `core.term.raw`. Застосунки змінюють
режими через методи `RawTerminal`. `TerminalSize` — це публічні дані, які
повертає `size()`; викликачі можуть читати сітку комірок і необов'язкові розміри
в пікселях.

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

// Реалізації протоколів: RawTerminal, EscapeWriter, Read, Write, Drop
```

На macOS і Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`)
`PosixTerminal.new()` зберігає поточні атрибути стандартного вводу (`fd 0`).
`PosixTerminal.from_fd(fd)` зберігає атрибути переданого дескриптора. Обидва
конструктори повертають помилку вводу-виводу для недійсного дескриптора або
нетермінала. `enable_raw_mode()` вимикає канонічний ввід, луну, обробку сигналів
і постобробку виводу, щоб блокуюче читання могло повернути один байт.
`disable_raw_mode()` відновлює збережені атрибути. Знищення (drop) термінала, у
якому ще активний альтернативний екран або сирий режим, також намагається
виконати відновлення. Викликайте `disable_raw_mode()` явно, коли викликачу
потрібно відстежити помилку відновлення.

На Windows (`@cfg(target_os = "windows")`) конструктор
`WindowsTerminal.new() -> IoResult<WindowsTerminal>` реалізує ту саму поверхню
`RawTerminal`, `EscapeWriter`, `Read`, `Write` і `Drop` поверх Windows Console
API з увімкненим Virtual Terminal Processing.

## `EscapeWriter` {#escapewriter}

Використовуйте `write_sequence` для повної керівної послідовності UTF-8.
Використовуйте типізовані методи для параметрів CSI або корисного навантаження
OSC і DCS. Кожен виклик передає володіння бекенду, який може буферизувати дані.
Успадкований метод `Write.write_all` приймає запозичений зріз байтів.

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

Модуль `core.term.raw` також повторно експортує автономні допоміжні функції для
альтернативного екрана, розміру, керування курсором і читання з дескриптора
(`enter_alternate_screen`, `leave_alternate_screen`, `get_terminal_size`,
`save_position`, `restore_position`, `move_to`, `move_up`, `move_down`,
`move_right`, `move_left`, `set_shape`, `query_position`, `poll_read`,
`blocking_read`).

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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // блокуючий запит OSC 11, тайм-аут 100 мс
```

`core.term.raw` повторно експортує `TermCapabilities`,
`ColorSupportLevel as ColorProfile`, `UnicodeSupport`, `MouseProtocol`,
`detect_capabilities` і `query_background_color` (`QueryRgb` та
`ColorSupportLevel` містяться в `core.term.raw.capabilities`, щоб рівень 0 не
залежав від `core.term.style.color.Rgb` рівня 2).

Будується з евристик `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, `$LANG` і списків відомих сумісних терміналів (`iTerm.app`,
`iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`, `foot`,
`contour`, `warp`, `vscode`).

## Буфер обміну (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` кодує `text` у base64 і видає `OSC 52 ; c ; <base64> ST`.
`clipboard_get` видає `OSC 52 ; c ; ? ST`; відповідь надходить як вхідна подія
для розбору в `InputParser`. Більшість сучасних терміналів підтримують цю
можливість із дозволом на рівні застосунку (Kitty, iTerm2, foot, WezTerm).
