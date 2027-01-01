---
sidebar_position: 6
title: "Справочник API — низкоуровневый терминал"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, буфер обмена."
locale: "ru"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/ru/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities имеет полный охват, а core-tests/term/raw/{clipboard, cursor, escape, mod} имеют частичное покрытие в интерпретаторе; живые TTY-бэкенды POSIX/Windows и паритет с нативным AOT отслеживаются отдельно."
---

# Справочник API — низкоуровневый терминал {#api-reference-raw-terminal}

Все типы находятся в `core.term.raw`. Это самый нижний уровень: если вам нужны
гарантии фреймворка (восстановление при выходе, Mode 2026, определение
возможностей), но без цикла Elm, работайте на этом уровне.

## Быстрый старт {#quick-start}

Создайте значения `TerminalSize`, `CursorShape`, `ClearMode` и `ColorSupportLevel` из `core.term.raw`:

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

`TerminalMode` хранит сохранённый режим, используемый бэкендами низкоуровневого
терминала. Его поля ограничены модулем `core.term.raw`. Приложения меняют режимы
через методы `RawTerminal`. `TerminalSize` — публичные данные, возвращаемые
методом `size()`; вызывающий код может считывать сетку ячеек и необязательные
размеры в пикселях.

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

// Реализации протоколов: RawTerminal, EscapeWriter, Read, Write, Drop
```

На macOS и Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`) вызов
`PosixTerminal.new()` сохраняет текущие атрибуты стандартного ввода (`fd 0`).
`PosixTerminal.from_fd(fd)` сохраняет атрибуты переданного дескриптора. Оба
конструктора возвращают ошибку ввода-вывода для недопустимого дескриптора или
нетерминального устройства. `enable_raw_mode()` отключает канонический ввод,
эхо, обработку сигналов и постобработку вывода, чтобы блокирующее чтение могло
вернуть один байт. `disable_raw_mode()` восстанавливает сохранённые атрибуты.
Удаление (drop) терминала, у которого всё ещё активен альтернативный экран или
raw-режим, также пытается выполнить восстановление. Вызывайте
`disable_raw_mode()` явно, если нужно обработать ошибку восстановления.

На Windows (`@cfg(target_os = "windows")`) конструктор
`WindowsTerminal.new() -> IoResult<WindowsTerminal>` реализует ту же поверхность
`RawTerminal`, `EscapeWriter`, `Read`, `Write` и `Drop` поверх Windows Console
API с включённым Virtual Terminal Processing.

## `EscapeWriter` {#escapewriter}

Используйте `write_sequence` для полной управляющей последовательности UTF-8.
Для параметров CSI или полезных нагрузок OSC и DCS используйте типизированные
методы. Каждый вызов передаёт владение бэкенду, который может буферизовать
данные. Унаследованный метод `Write.write_all` принимает заимствованный срез
байтов.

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

Модуль `core.term.raw` также повторно экспортирует отдельные вспомогательные
функции для альтернативного экрана, размера, управления курсором и чтения из
дескриптора (`enter_alternate_screen`, `leave_alternate_screen`,
`get_terminal_size`, `save_position`, `restore_position`, `move_to`, `move_up`,
`move_down`, `move_right`, `move_left`, `set_shape`, `query_position`,
`poll_read`, `blocking_read`).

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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // блокирующий запрос OSC 11, тайм-аут 100 мс
```

`core.term.raw` повторно экспортирует `TermCapabilities`,
`ColorSupportLevel as ColorProfile`, `UnicodeSupport`, `MouseProtocol`,
`detect_capabilities` и `query_background_color` (`QueryRgb` и
`ColorSupportLevel` расположены в `core.term.raw.capabilities`, чтобы уровень 0
не зависел от `core.term.style.color.Rgb` уровня 2).

Собирается на основе эвристик `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`,
`$STY`, `$NO_COLOR`, `$LANG` и списков известных поддерживаемых терминалов
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`).

## Буфер обмена (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` кодирует `text` в base64 и отправляет `OSC 52 ; c ; <base64> ST`.
`clipboard_get` отправляет `OSC 52 ; c ; ? ST`; ответ приходит как входное
событие для разбора в `InputParser`. Большинство современных терминалов
поддерживают эту возможность с разрешениями на уровне приложения (Kitty, iTerm2,
foot, WezTerm).
