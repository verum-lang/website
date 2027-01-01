---
sidebar_position: 6
title: "Riferimento API — terminale grezzo"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, appunti."
locale: "it"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/it/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities è complete e core-tests/term/raw/{clipboard, cursor, escape, mod} dispongono di copertura parziale sotto l'interprete; i backend TTY POSIX/Windows dal vivo e la parità nativa AOT sono tracciati separatamente."
---

# Riferimento API — terminale grezzo {#api-reference-raw-terminal}

Tutti i tipi risiedono in `core.term.raw`. Questo è il livello più basso: se hai bisogno
delle garanzie del framework (ripristino all'uscita, Modalità 2026, rilevamento delle capacità)
ma non del suo ciclo Elm, questo è il tuo livello.

## Avvio rapido {#quick-start}

Costruisci valori `TerminalSize`, `CursorShape`, `ClearMode` e `ColorSupportLevel` da `core.term.raw`:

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

`TerminalMode` contiene la modalità salvata usata dai backend del terminale grezzo. I suoi
campi sono ristretti a `core.term.raw`. Le applicazioni cambiano modalità tramite i
metodi di `RawTerminal`. `TerminalSize` è una struttura dati pubblica restituita da `size()`;
i chiamanti possono leggerne la griglia di celle e le dimensioni opzionali in pixel.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Ogni forma è una coppia BLINKING/STEADY; la terza coppia è `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// Un setter per modalità che accetta un Bool — non esiste una coppia enable_/disable_
// per cattura del mouse, bracketed paste o eventi di focus.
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

// Implementazioni di protocollo: RawTerminal, EscapeWriter, Read, Write, Drop
```

Su macOS e Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` salva gli attributi correnti dello standard input (`fd 0`).
`PosixTerminal.from_fd(fd)` salva gli attributi del descrittore fornito.
Entrambi i costruttori restituiscono un errore di I/O per un descrittore non valido o
non terminale. `enable_raw_mode()` disabilita input canonico, echo, elaborazione dei
segnali e post-elaborazione dell'output in modo che una lettura bloccante possa restituire
un singolo byte. `disable_raw_mode()` ripristina gli attributi salvati. Il drop di un
terminale che ha ancora lo schermo alternativo o la modalità raw abilitati tenta
comunque il ripristino. Chiama `disable_raw_mode()` esplicitamente quando il chiamante
deve osservare un eventuale errore di ripristino.

Su Windows (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>` implementa la stessa superficie `RawTerminal`, `EscapeWriter`,
`Read`, `Write` e `Drop` sopra la Windows Console API con Virtual
Terminal Processing abilitato.

## `EscapeWriter` {#escapewriter}

Usa `write_sequence` per una sequenza di controllo UTF-8 completa. Usa i metodi
tipizzati per i parametri CSI o per i payload OSC e DCS. Ogni chiamata passa la
proprietà al backend, che può bufferizzare i dati. Il metodo ereditato `Write.write_all`
accetta uno slice di byte preso in prestito.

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

`core.term.raw` riesporta anche helper autonomi per schermo alternativo,
dimensioni, controllo del cursore e letture da descrittore (`enter_alternate_screen`,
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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // query bloccante OSC 11, timeout di 100 ms
```

`core.term.raw` riesporta `TermCapabilities`, `ColorSupportLevel as
ColorProfile`, `UnicodeSupport`, `MouseProtocol`, `detect_capabilities` e
`query_background_color` (`QueryRgb` e `ColorSupportLevel` risiedono in
`core.term.raw.capabilities` in modo che il Livello 0 non dipenda dal
`core.term.style.color.Rgb` del Livello 2).

Costruito a partire da `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, euristiche su `$LANG` ed elenchi di terminali notoriamente conformi
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`).

## Appunti (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` codifica `text` in base64 ed emette `OSC 52 ; c ; <base64> ST`.
`clipboard_get` emette `OSC 52 ; c ; ? ST`; la risposta arriva come un evento di input
che deve essere analizzato da `InputParser`. La maggior parte dei terminali moderni
supporta questa funzionalità con permessi per singola applicazione (Kitty, iTerm2, foot, WezTerm).
