---
sidebar_position: 6
title: Dokumentacja API — surowy terminal
description: RawTerminal, EscapeWriter, TermCapabilities, CursorShape, schowek.
locale: "pl"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/pl/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities ma status complete, a core-tests/term/raw/{clipboard, cursor, escape, mod} mają częściowe pokrycie w interpreterze; działające na żywo backendy TTY dla POSIX/Windows oraz parytet natywnego AOT są śledzone osobno."
---

# Dokumentacja API — surowy terminal {#api-reference-raw-terminal}

Wszystkie typy znajdują się w `core.term.raw`. To najniższa warstwa: jeśli potrzebujesz
gwarancji frameworku (przywracanie stanu przy wyjściu, tryb 2026, wykrywanie możliwości), ale
bez jego pętli Elm, to jest właściwy poziom.

## Szybki start {#quick-start}

Utwórz wartości `TerminalSize`, `CursorShape`, `ClearMode` oraz `ColorSupportLevel` z modułu `core.term.raw`:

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

`TerminalMode` przechowuje zapisany tryb używany przez backendy surowego terminala. Jego
pola są ograniczone do `core.term.raw`. Aplikacje zmieniają tryby poprzez
metody `RawTerminal`. `TerminalSize` to publiczne dane zwracane przez `size()`;
wywołujący mogą odczytać jego siatkę komórek oraz opcjonalne wymiary w pikselach.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Każdy kształt to para BLINKING/STEADY; trzecia para to `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// Po jednym setterze na tryb przyjmującym Bool — nie ma pary
// enable_/disable_ dla przechwytywania myszy, wklejania w nawiasach ani zdarzeń fokusu.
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

// Implementacje protokołów: RawTerminal, EscapeWriter, Read, Write, Drop
```

W systemach macOS i Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` zapisuje bieżące atrybuty standardowego wejścia (`fd 0`).
`PosixTerminal.from_fd(fd)` zapisuje atrybuty przekazanego deskryptora.
Oba konstruktory zwracają błąd I/O dla nieprawidłowego deskryptora lub obiektu niebędącego
terminalem. `enable_raw_mode()` wyłącza wejście kanoniczne, echo, przetwarzanie
sygnałów i przetwarzanie końcowe wyjścia, dzięki czemu blokujący odczyt może zwrócić pojedynczy
bajt. `disable_raw_mode()` przywraca zapisane atrybuty. Usunięcie (drop) terminala,
który ma nadal włączony ekran alternatywny lub tryb surowy, również podejmuje próbę przywrócenia stanu.
Wywołaj `disable_raw_mode()` jawnie, gdy wywołujący musi zaobserwować
błąd przywracania.

W systemie Windows (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>` implementuje ten sam interfejs `RawTerminal`, `EscapeWriter`,
`Read`, `Write` i `Drop` nad interfejsem Windows Console API z włączonym
przetwarzaniem terminala wirtualnego (Virtual Terminal Processing).

## `EscapeWriter` {#escapewriter}

Użyj `write_sequence` dla kompletnej sekwencji sterującej UTF-8. Użyj metod
typowanych dla parametrów CSI albo ładunków OSC i DCS. Każde wywołanie przekazuje własność
do backendu, który może buforować dane. Dziedziczona metoda `Write.write_all`
przyjmuje zapożyczony wycinek bajtów.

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

`core.term.raw` reeksportuje również samodzielne funkcje pomocnicze do ekranu alternatywnego,
rozmiaru, sterowania kursorem i odczytów z deskryptora (`enter_alternate_screen`,
`leave_alternate_screen`, `get_terminal_size`, `save_position`,
`restore_position`, `move_to`, `move_up`, `move_down`, `move_right`,
`move_left`, `set_shape`, `query_position`, `poll_read`, `blocking_read`).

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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // blokujące zapytanie OSC 11, limit czasu 100 ms
```

`core.term.raw` reeksportuje `TermCapabilities`, `ColorSupportLevel as
ColorProfile`, `UnicodeSupport`, `MouseProtocol`, `detect_capabilities` oraz
`query_background_color` (`QueryRgb` i `ColorSupportLevel` znajdują się w
`core.term.raw.capabilities`, dzięki czemu Warstwa 0 nie zależy od typu
`core.term.style.color.Rgb` z Warstwy 2).

Wykrywanie opiera się na heurystykach zmiennych `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, `$LANG` oraz listach znanych, sprawdzonych terminali
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`).

## Schowek (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` koduje `text` w Base64 i emituje `OSC 52 ; c ; <base64> ST`.
`clipboard_get` emituje `OSC 52 ; c ; ? ST`; odpowiedź dociera jako zdarzenie
wejściowe do sparsowania przez `InputParser`. Większość nowoczesnych terminali obsługuje ten mechanizm z
uprawnieniami na poziomie aplikacji (Kitty, iTerm2, foot, WezTerm).
