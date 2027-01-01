---
sidebar_position: 6
title: Referencia de API — terminal en bruto
description: RawTerminal, EscapeWriter, TermCapabilities, CursorShape, portapapeles.
locale: "es"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/es/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities es complete y core-tests/term/raw/{clipboard, cursor, escape, mod} cuentan con cobertura parcial bajo el intérprete; los backends TTY activos de POSIX/Windows y la paridad AOT nativa se siguen por separado."
---

# Referencia de API — terminal en bruto {#api-reference-raw-terminal}

Todos los tipos residen en `core.term.raw`. Esta es la capa más baja: si
necesita las garantías del framework (restauración al salir, Modo 2026,
detección de capacidades) pero no su bucle Elm, este es su nivel.

## Inicio rápido {#quick-start}

Construya valores `TerminalSize`, `CursorShape`, `ClearMode` y `ColorSupportLevel` desde `core.term.raw`:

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

`TerminalMode` almacena el modo guardado que utilizan los backends de terminal
en bruto. Sus campos están restringidos a `core.term.raw`. Las aplicaciones
cambian de modo mediante los métodos de `RawTerminal`. `TerminalSize` son
datos públicos devueltos por `size()`; el código cliente puede leer su
cuadrícula de celdas y sus dimensiones opcionales en píxeles.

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

En macOS y Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` guarda los atributos actuales de la entrada estándar
(`fd 0`). `PosixTerminal.from_fd(fd)` guarda los atributos del descriptor
indicado. Ambos constructores devuelven un error de E/S ante un descriptor
inválido o si no es un terminal. `enable_raw_mode()` desactiva la entrada
canónica, el eco, el procesamiento de señales y el posprocesamiento de salida,
de modo que una lectura bloqueante pueda devolver un solo byte.
`disable_raw_mode()` restaura los atributos guardados. Liberar un terminal que
todavía tiene activa la pantalla alternativa o el modo en bruto también intenta
restaurarlo. Llame a `disable_raw_mode()` explícitamente cuando necesite
observar un error de restauración.

En Windows (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>` implementa la misma superficie de `RawTerminal`,
`EscapeWriter`, `Read`, `Write` y `Drop` sobre la API de consola de Windows
con Virtual Terminal Processing habilitado.

## `EscapeWriter` {#escapewriter}

Use `write_sequence` para una secuencia de control UTF-8 completa. Use los
métodos tipados para parámetros CSI o cargas útiles OSC y DCS. Cada llamada
transfiere la propiedad al backend, que puede almacenar los datos en búfer. El
método heredado `Write.write_all` acepta un segmento de bytes prestado.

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

`core.term.raw` también reexporta funciones auxiliares independientes para la
pantalla alternativa, el tamaño, el control del cursor y las lecturas de
descriptor (`enter_alternate_screen`, `leave_alternate_screen`,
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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // blocking OSC 11 query, 100 ms timeout
```

`core.term.raw` reexporta `TermCapabilities`,
`ColorSupportLevel as ColorProfile`, `UnicodeSupport`, `MouseProtocol`,
`detect_capabilities` y `query_background_color` (`QueryRgb` y
`ColorSupportLevel` residen en `core.term.raw.capabilities` para que la capa 0
no dependa de `core.term.style.color.Rgb` en la capa 2).

Se construye a partir de heurísticas de `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`,
`$TMUX`, `$STY`, `$NO_COLOR`, `$LANG` y listas de terminales conocidos
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`).

## Portapapeles (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` codifica `text` en Base64 y emite `OSC 52 ; c ; <base64> ST`.
`clipboard_get` emite `OSC 52 ; c ; ? ST`; la respuesta llega como un evento de
entrada que debe analizar `InputParser`. La mayoría de los terminales modernos
lo admiten con permiso por aplicación (Kitty, iTerm2, foot, WezTerm).
