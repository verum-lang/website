---
sidebar_position: 6
title: "API-Referenz – Raw-Terminal"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, Zwischenablage."
locale: "de"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "f44869f49c157e3e"
slug: "/de/docs/stdlib/term/reference/api-raw"
---

# API-Referenz – Raw-Terminal {#api-reference-raw-terminal}

Alle Typen befinden sich in `core.term.raw`. Dies ist die unterste Schicht:
Wenn Sie die Garantien des Frameworks (Wiederherstellung beim Beenden, Modus
2026, Fähigkeitserkennung) benötigen, nicht aber dessen Elm-Schleife, ist dies
Ihre Ebene.

## `RawTerminal` {#rawterminal}

`TerminalMode` speichert den gesicherten Modus, der von den Raw-Terminal-Backends
verwendet wird. Seine Felder sind auf `core.term.raw` beschränkt. Anwendungen
ändern Modi über die Methoden von `RawTerminal`. `TerminalSize` sind öffentliche
Daten, die von `size()` zurückgegeben werden; Aufrufer können das Zellraster
und optionale Pixeldimensionen auslesen.

```verum
public type RawTerminal is protocol extends Read + Write { ... };

public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Jede Form ist ein BLINKING/STEADY-Paar; das dritte Paar ist `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// EIN Setter pro Modus mit einem Bool — es gibt kein enable_/disable_-Paar
// für Maus-Erfassung, Bracketed Paste oder Fokus-Ereignisse.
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

Unter macOS und Linux speichert `new()` die aktuellen Attribute der
Standardeingabe. `from_fd(fd)` speichert die Attribute des übergebenen
Deskriptors. Beide Konstruktoren geben bei einem ungültigen Deskriptor oder
einem Nicht-Terminal einen E/A-Fehler zurück.
`enable_raw_mode()` deaktiviert kanonische Eingabe, Echo, Signalverarbeitung und
Ausgabe-Nachbearbeitung. Ein blockierender Leseaufruf kann dann ein einzelnes
Byte zurückgeben.
`disable_raw_mode()` stellt die gespeicherten Attribute wieder her. Das
Verwerfen eines Terminals, bei dem der Raw-Modus noch aktiv ist, versucht
ebenfalls eine Wiederherstellung. Rufen Sie `disable_raw_mode()` explizit auf,
wenn der Aufrufer einen Wiederherstellungsfehler beobachten muss.

## `EscapeWriter` {#escapewriter}

Verwenden Sie `write_sequence` für eine vollständige UTF-8-Steuersequenz.
Verwenden Sie die typisierten Methoden für CSI-Parameter oder OSC- und
DCS-Nutzdaten. Jeder Aufruf übergibt die Eigentümerschaft an das Backend, das
die Daten puffern kann. Das geerbte `Write.write_all` akzeptiert einen
ausgeliehenen Byte-Slice.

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
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // blockierend, 100 ms Timeout
```

Erstellt aus Heuristiken für `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`,
`$STY`, `$NO_COLOR`, `$LANG` / `$LC_ALL` sowie Listen bekannter kompatibler
Programme (`iTerm.app`, `kitty`, `WezTerm`, `Alacritty`, `foot`, `ghostty`, …).

## Zwischenablage (OSC 52) {#clipboard-osc-52}

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` sendet eine Leseanforderung; die Antwort trifft als
Eingabeereignis ein und muss vom `InputParser` geparst werden. Die meisten
modernen Terminals unterstützen dies mit Berechtigung pro Anwendung (Kitty,
iTerm2, foot, WezTerm).
