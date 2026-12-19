---
sidebar_position: 6
title: "Довідник API — сирий термінал"
description: RawTerminal, EscapeWriter, TermCapabilities, CursorShape, буфер обміну.
locale: "uk"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "f44869f49c157e3e"
slug: "/uk/docs/stdlib/term/reference/api-raw"
---

# Довідник API — сирий термінал {#api-reference-raw-terminal}

Усі типи містяться в `core.term.raw`. Це найнижчий рівень: якщо вам
потрібні гарантії фреймворку (відновлення при виході, Mode 2026,
виявлення можливостей), але не його цикл Elm — це саме ваш рівень.

## `RawTerminal` {#rawterminal}

`TerminalMode` зберігає збережений режим, який використовують бекенди
сирого термінала. Доступ до його полів обмежено модулем `core.term.raw`.
Застосунки змінюють режими через методи `RawTerminal`. `TerminalSize` —
це публічні дані, що повертаються методом `size()`; сторона виклику може
зчитувати сітку комірок і необов'язкові піксельні розміри.

```verum
public type RawTerminal is protocol extends Read + Write { ... };

public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Кожна форма — це пара BLINKING/STEADY; третя пара — `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// ОДИН сеттер на режим, що приймає Bool — пар enable_/disable_ для
// захоплення миші, вставки в дужках або подій фокуса немає.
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

На macOS і Linux `new()` зберігає поточні атрибути стандартного вводу.
`from_fd(fd)` зберігає атрибути переданого дескриптора. Обидва
конструктори повертають помилку вводу-виводу для некоректного
дескриптора або не-термінала. `enable_raw_mode()` вимикає канонічний
ввід, луну (echo), обробку сигналів і постобробку виводу. Після цього
блокувальне читання може повернути один байт. `disable_raw_mode()`
відновлює збережені атрибути. Скидання (drop) термінала, у якому досі
увімкнено сирий режим, також намагається виконати відновлення. Викликайте
`disable_raw_mode()` явно, коли стороні виклику потрібно відстежити
помилку відновлення.

## `EscapeWriter` {#escapewriter}

Використовуйте `write_sequence` для повної керівної послідовності UTF-8.
Використовуйте типізовані методи для параметрів CSI або корисного
навантаження OSC і DCS. Кожен виклик передає володіння бекенду, який
може буферизувати дані. Успадкований метод `Write.write_all` приймає
запозичений зріз байтів.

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
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // блокувальний виклик, тайм-аут 100 мс
```

Формується на основі `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`,
`$STY`, `$NO_COLOR`, евристик `$LANG` / `$LC_ALL` та списків відомих
коректних програм (`iTerm.app`, `kitty`, `WezTerm`, `Alacritty`, `foot`,
`ghostty`, ...).

## Буфер обміну (OSC 52) {#clipboard-osc-52}

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` надсилає запит на читання; відповідь надходить як подія
вводу й має бути розібрана за допомогою `InputParser`. Більшість
сучасних терміналів підтримують це з дозволом на рівні окремого
застосунку (Kitty, iTerm2, foot, WezTerm).
