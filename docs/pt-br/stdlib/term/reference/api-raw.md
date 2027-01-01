---
sidebar_position: 6
title: Referência da API — terminal bruto
description: RawTerminal, EscapeWriter, TermCapabilities, CursorShape, área de transferência.
locale: "pt-br"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/pt-br/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities está complete e core-tests/term/raw/{clipboard, cursor, escape, mod} possuem cobertura parcial no interpretador; os backends TTY POSIX/Windows ao vivo e a paridade nativa AOT são rastreados separadamente."
---

# Referência da API — terminal bruto {#api-reference-raw-terminal}

Todos os tipos residem em `core.term.raw`. Esta é a camada mais baixa: se você precisa das
garantias do framework (restauração ao sair, Modo 2026, detecção de capacidades), mas
não do seu loop Elm, este é o seu nível.

## Início rápido {#quick-start}

Construa valores `TerminalSize`, `CursorShape`, `ClearMode` e `ColorSupportLevel` de `core.term.raw`:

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

`TerminalMode` armazena o modo salvo usado pelos backends de terminal bruto. Seus
campos são restritos a `core.term.raw`. Aplicações alteram modos através de
métodos de `RawTerminal`. `TerminalSize` é dado público retornado por `size()`;
chamadores podem ler sua grade de células e dimensões opcionais em pixels.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Cada formato é um par BLINKING/STEADY; o terceiro par é `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// Um setter por modo recebendo um Bool — não existe par enable_/disable_
// para captura de mouse, colagem entre colchetes ou eventos de foco.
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

// Implementações de protocolo: RawTerminal, EscapeWriter, Read, Write, Drop
```

No macOS e no Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` salva os atributos atuais da entrada padrão (`fd 0`).
`PosixTerminal.from_fd(fd)` salva os atributos do descritor fornecido.
Ambos os construtores retornam um erro de E/S para um descritor inválido ou um
não-terminal. `enable_raw_mode()` desabilita entrada canônica, eco, processamento de
sinais e pós-processamento de saída para que uma leitura bloqueante possa retornar um único
byte. `disable_raw_mode()` restaura os atributos salvos. Descartar (drop) um terminal
que ainda tenha tela alternativa ou modo bruto habilitados também tenta a restauração.
Chame `disable_raw_mode()` explicitamente quando o chamador precisar observar um
erro de restauração.

No Windows (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>` implementa a mesma superfície `RawTerminal`, `EscapeWriter`,
`Read`, `Write` e `Drop` sobre a API de Console do Windows com o Processamento de
Terminal Virtual habilitado.

## `EscapeWriter` {#escapewriter}

Use `write_sequence` para uma sequência de controle UTF-8 completa. Use os métodos
tipados para parâmetros CSI ou cargas OSC e DCS. Cada chamada transfere a posse
para o backend, que pode armazenar os dados em buffer. O método herdado `Write.write_all`
aceita uma fatia de bytes emprestada.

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

`core.term.raw` também reexporta auxiliares autônomos para tela alternativa,
tamanho, controle de cursor e leituras de descritor (`enter_alternate_screen`,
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
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // consulta OSC 11 bloqueante, timeout de 100 ms
```

`core.term.raw` reexporta `TermCapabilities`, `ColorSupportLevel as
ColorProfile`, `UnicodeSupport`, `MouseProtocol`, `detect_capabilities` e
`query_background_color` (`QueryRgb` e `ColorSupportLevel` residem em
`core.term.raw.capabilities` para que a Camada 0 não dependa de
`core.term.style.color.Rgb` da Camada 2).

Construído a partir de heurísticas de `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`, `$TMUX`, `$STY`,
`$NO_COLOR`, `$LANG` e listas de terminais conhecidos e confiáveis
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`).

## Área de transferência (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` codifica `text` em base64 e emite `OSC 52 ; c ; <base64> ST`.
`clipboard_get` emite `OSC 52 ; c ; ? ST`; a resposta chega como um evento de
entrada a ser analisado por `InputParser`. A maioria dos terminais modernos suporta isso com
permissão por aplicação (Kitty, iTerm2, foot, WezTerm).
