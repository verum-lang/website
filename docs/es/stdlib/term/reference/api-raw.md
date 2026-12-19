---
sidebar_position: 6
title: Referencia de API — terminal en bruto
description: RawTerminal, EscapeWriter, TermCapabilities, CursorShape, portapapeles.
locale: "es"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "f44869f49c157e3e"
slug: "/es/docs/stdlib/term/reference/api-raw"
---

# Referencia de API — terminal en bruto {#api-reference-raw-terminal}

Todos los tipos residen en `core.term.raw`. Esta es la capa más baja: si
necesita las garantías del marco (restauración al salir, Modo 2026, detección de
capacidades) pero no su bucle Elm, este es su nivel.

## `RawTerminal` {#rawterminal}

`TerminalMode` almacena el modo guardado que utilizan los *backends* de terminal
en bruto. Sus campos están restringidos a `core.term.raw`. Las aplicaciones
cambian de modo mediante los métodos de `RawTerminal`. `TerminalSize` son
datos públicos devueltos por `size()`; los llamadores pueden leer su cuadrícula
de celdas y sus dimensiones opcionales en píxeles.

```verum
public type RawTerminal is protocol extends Read + Write { ... };

public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Cada forma es un par BLINKING/STEADY; el tercer par es `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// UN solo asignador por modo, que recibe un Bool — no hay pares
// enable_/disable_ para captura de ratón, pegado entre corchetes o eventos de foco.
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

En macOS y Linux, `new()` guarda los atributos actuales de la entrada estándar.
`from_fd(fd)` guarda los atributos del descriptor proporcionado. Ambos
constructores devuelven un error de E/S para un descriptor no válido o que no
sea un terminal.
`enable_raw_mode()` desactiva la entrada canónica, el eco, el procesamiento de
señales y el posprocesamiento de salida. Una lectura bloqueante puede entonces
devolver un solo byte.
`disable_raw_mode()` restaura los atributos guardados. Liberar un terminal que
todavía tiene el modo en bruto activado también intenta restaurarlos. Llame a
`disable_raw_mode()` explícitamente cuando el llamador necesite observar un
error de restauración.

## `EscapeWriter` {#escapewriter}

Utilice `write_sequence` para una secuencia de control UTF-8 completa. Utilice
los métodos tipados para parámetros CSI o cargas útiles OSC y DCS. Cada llamada
transfiere la propiedad al *backend*, que puede almacenar los datos en búfer.
El método heredado `Write.write_all` acepta un fragmento de bytes prestado.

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
public fn query_background_color(fd: FileDesc) -> Maybe<Rgb>;  // bloqueante, espera de 100 ms
```

Construido a partir de `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, heurísticas de `$LANG` / `$LC_ALL` y listas de programas
conocidos (`iTerm.app`, `kitty`, `WezTerm`, `Alacritty`, `foot`, `ghostty`, ...).

## Portapapeles (OSC 52) {#clipboard-osc-52}

```verum
mount core.term.raw.clipboard.*;

fn clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>;
fn clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>;
```

`clipboard_get` emite una solicitud de lectura; la respuesta llega como un
evento de entrada y debe ser analizada por `InputParser`. La mayoría de los
terminales modernos admiten esto con permiso por aplicación (Kitty, iTerm2,
foot, WezTerm).
