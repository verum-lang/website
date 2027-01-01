---
sidebar_position: 6
title: "API-Referenz – Raw-Terminal"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, Zwischenablage."
locale: "de"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/de/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities ist complete und core-tests/term/raw/{clipboard, cursor, escape, mod} verfügen über partielle Interpreter-Abdeckung; Live-POSIX-/Windows-TTY-Backends und native AOT-Parität werden separat verfolgt."
---

# API-Referenz – Raw-Terminal {#api-reference-raw-terminal}

Alle Typen liegen in `core.term.raw`. Dies ist die unterste Schicht: Wenn Sie
die Garantien des Frameworks benötigen (Wiederherstellung beim Beenden, Mode
2026, Fähigkeitserkennung), aber nicht dessen Elm-Schleife, ist dies Ihre
Ebene.

## Schnellstart {#quick-start}

Erzeugen Sie `TerminalSize`-, `CursorShape`-, `ClearMode`- und `ColorSupportLevel`-Werte aus `core.term.raw`:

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

`TerminalMode` hält den gespeicherten Modus der Raw-Terminal-Backends. Seine
Felder sind auf `core.term.raw` beschränkt. Anwendungen ändern Modi über die
Methoden von `RawTerminal`. `TerminalSize` sind öffentliche Daten, die von
`size()` zurückgegeben werden; Aufrufer können das Zellraster sowie optionale
Pixelabmessungen auslesen.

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

// Protocol implementations: RawTerminal, EscapeWriter, Read, Write, Drop
```

Unter macOS und Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`)
speichert `PosixTerminal.new()` die aktuellen Attribute der Standardeingabe
(`fd 0`). `PosixTerminal.from_fd(fd)` speichert die Attribute des übergebenen
Deskriptors. Beide Konstruktoren liefern bei einem ungültigen Deskriptor oder
Nicht-Terminal einen E/A-Fehler. `enable_raw_mode()` deaktiviert kanonische
Eingabe, Echo, Signalverarbeitung und Ausgabe-Nachbearbeitung, sodass ein
blockierender Leseaufruf ein einzelnes Byte zurückgeben kann.
`disable_raw_mode()` stellt die gespeicherten Attribute wieder her. Beim Drop
eines Terminals mit noch aktivem alternativem Bildschirm oder Raw-Modus wird
ebenfalls versucht, den Zustand wiederherzustellen. Rufen Sie
`disable_raw_mode()` explizit auf, wenn ein Wiederherstellungsfehler beobachtet
werden soll.

Unter Windows (`@cfg(target_os = "windows")`) implementiert
`WindowsTerminal.new() -> IoResult<WindowsTerminal>` dieselbe Oberfläche aus
`RawTerminal`, `EscapeWriter`, `Read`, `Write` und `Drop` über die Windows
Console API mit aktiviertem Virtual Terminal Processing.

## `EscapeWriter` {#escapewriter}

Verwenden Sie `write_sequence` für eine vollständige UTF-8-Steuersequenz.
Verwenden Sie die typisierten Methoden für CSI-Parameter oder OSC- und
DCS-Nutzdaten. Jeder Aufruf überträgt den Besitz an das Backend, das die Daten
puffern kann. Die geerbte Methode `Write.write_all` akzeptiert eine entliehene
Byte-Slice.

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

`core.term.raw` re-exportiert zudem eigenständige Hilfsfunktionen für
alternativen Bildschirm, Größe, Cursor-Steuerung und Deskriptor-Lesevorgänge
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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // blocking OSC 11 query, 100 ms timeout
```

`core.term.raw` re-exportiert `TermCapabilities`,
`ColorSupportLevel as ColorProfile`, `UnicodeSupport`, `MouseProtocol`,
`detect_capabilities` und `query_background_color` (`QueryRgb` und
`ColorSupportLevel` liegen in `core.term.raw.capabilities`, damit Schicht 0
nicht von `core.term.style.color.Rgb` aus Schicht 2 abhängt).

Erstellt aus Heuristiken für `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`,
`$STY`, `$NO_COLOR`, `$LANG` sowie Listen bekannter Terminalprogramme
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`).

## Zwischenablage (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` kodiert `text` in Base64 und sendet
`OSC 52 ; c ; <base64> ST`. `clipboard_get` sendet `OSC 52 ; c ; ? ST`; die
Antwort trifft als Eingabeereignis ein und wird vom `InputParser` geparst. Die
meisten modernen Terminals unterstützen dies mit anwendungsspezifischer
Berechtigung (Kitty, iTerm2, foot, WezTerm).
