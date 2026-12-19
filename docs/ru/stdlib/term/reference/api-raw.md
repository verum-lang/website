---
sidebar_position: 6
title: "Справочник API — низкоуровневый терминал"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, буфер обмена."
locale: "ru"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "f44869f49c157e3e"
slug: "/ru/docs/stdlib/term/reference/api-raw"
---

# Справочник API — низкоуровневый терминал {#api-reference-raw-terminal}

Все типы находятся в модуле `core.term.raw`. Это самый нижний уровень: если вам
нужны гарантии фреймворка (восстановление при выходе, Mode 2026, определение
возможностей), но не нужен цикл Elm, это ваш уровень.

## `RawTerminal` {#rawterminal}

`TerminalMode` хранит сохранённый режим, используемый бэкендами низкоуровневого
терминала. Доступ к его полям ограничен модулем `core.term.raw`. Приложения
изменяют режимы через методы `RawTerminal`. `TerminalSize` — это публичная
структура данных, возвращаемая методом `size()`; вызывающий код может читать
сетку ячеек и опциональные размеры в пикселях.

```verum
public type RawTerminal is protocol extends Read + Write { ... };

public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Каждая форма — это пара МИГАЮЩАЯ/СТАТИЧНАЯ; третья пара — `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// ОДИН сеттер на каждый режим, принимающий Bool — отдельных пар
// enable_/disable_ для захвата мыши, bracketed paste или событий фокуса нет.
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

На macOS и Linux `new()` сохраняет текущие атрибуты стандартного ввода.
`from_fd(fd)` сохраняет атрибуты переданного дескриптора. Оба конструктора
возвращают ошибку ввода-вывода для недопустимого дескриптора или не-терминала.
`enable_raw_mode()` отключает канонический ввод, эхо, обработку сигналов и
постобработку вывода. После этого блокирующее чтение может вернуть один байт.
`disable_raw_mode()` восстанавливает сохранённые атрибуты. Уничтожение (drop)
терминала, у которого всё ещё включён raw-режим, также пытается выполнить
восстановление. Вызывайте `disable_raw_mode()` явно, если вызывающему коду
нужно отследить ошибку восстановления.

## `EscapeWriter` {#escapewriter}

Используйте `write_sequence` для готовой управляющей последовательности в UTF-8.
Используйте типизированные методы для параметров CSI или полезных нагрузок OSC и
DCS. Каждый вызов передаёт владение бэкенду, который может буферизовать данные.
Унаследованный метод `Write.write_all` принимает заимствованный срез байтов.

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
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // блокирующий вызов, тайм-аут 100 мс
```

Формируется на основе эвристик по `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, `$LANG` / `$LC_ALL` и списков проверенных программ
(`iTerm.app`, `kitty`, `WezTerm`, `Alacritty`, `foot`, `ghostty`, ...).

## Буфер обмена (OSC 52) {#clipboard-osc-52}

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` отправляет запрос на чтение; ответ приходит в виде входного
события и должен быть разобран парсером `InputParser`. Большинство современных
терминалов поддерживают это с разрешениями на уровне приложения (Kitty, iTerm2,
foot, WezTerm).
