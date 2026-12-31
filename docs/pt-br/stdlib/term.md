---
sidebar_position: 4
title: term
description: "Framework TUI em sete camadas — E/S bruta de terminal, eventos ANSI, cores e estilos adaptativos, renderização com buffer duplo, layout por restrições/flex/grade, 19 widgets e runtime na arquitetura Elm."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em core-tests/term: raw/capabilities e app/accessibility são complete, app/command é stable, e raw/{clipboard, cursor, escape, mod}, todos os submódulos style/*, todos os submódulos event/* (keys, mouse, parser, source, stream, types), todos os submódulos layout/*, todos os submódulos render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} e todas as suítes de widgets (incluindo canvas e widget/protocol) possuem cobertura parcial no interpretador; E/S de backend TTY/SO (termios, wincon, screen) e a paridade AOT nativa são acompanhadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/pt-br/docs/stdlib/term"
---

# `core.term` — Framework de terminal / TUI {#core-term-terminal-tui-framework}

`core.term` é o subsistema de terminal e TUI em sete camadas do Verum (**Ring 5 — domain** em `core/rings.toml`). Cada camada é autocontida e expõe protocolos consumidos pela camada acima, permitindo descer até o modo bruto da Camada 0 para uma ferramenta CLI ou construir uma aplicação interativa completa na Camada 6.

```text
Camada 6  Framework de app         Model, run, run_async, Command, Subscription, prompts, zonas OSC 133
Camada 5  Biblioteca de widgets    19 widgets (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Camada 4  Motor de layout          Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Camada 3  Motor de renderização    Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Camada 2  Estilo e cor             Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Camada 1  Sistema de eventos       Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Camada 0  E/S bruta de terminal    RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Escolhendo uma camada de `core.term` {#choosing-a-term-layer}

| Objetivo | Comece em | Tipos principais |
| --- | --- | --- |
| Aplicação TUI interativa completa com loop de estado no estilo Elm | Camada 6 (`core.term.app`) + Camada 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Cálculo de layout fora da tela, buffers de células e testes de diff | Camada 4 (`core.term.layout`) + Camada 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Saída CLI estilizada, temas e adaptação perceptual de cores | Camada 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Sequências de escape ANSI de baixo nível, modo TTY bruto ou análise personalizada de entrada | Camada 0 (`core.term.raw`) + Camada 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Início rápido {#quick-start}

Divida um retângulo de layout, estilize um atributo de célula e escreva texto em um `Buffer` fora da tela sem exigir um TTY ativo:

```verum
mount core.term.layout.rect.Rect;
mount core.term.render.buffer.Buffer;
mount core.term.style.color.{Color, Rgb};
mount core.term.style.style.Style;

fn main() {
    let area = Rect.new(0, 0, 16, 4);
    let (top, bottom) = area.split_vertical(2);
    assert_eq(top.height(), 2);
    assert_eq(bottom.height(), 2);

    let accent = Style.new()
        .fg(Color.TrueColor(Rgb.new(80, 180, 255)))
        .bold();

    let mut buf = Buffer.new(top.width(), top.height());
    let next_col = buf.set_string(0, 0, &"verum", accent);
    assert_eq(next_col, 5);
    assert(buf.in_bounds(0, 0));
    assert(buf.to_lines()[0].starts_with(&"verum"));
}
```

---

## Camada 0 — Terminal bruto (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` é um protocolo que estende `Read + Write`, implementado por `PosixTerminal` (Linux/macOS) e `WindowsTerminal` (Windows). `Terminal.backend_mut()` toma emprestado o backend ativo de forma exclusiva.

- No Windows, construir `WindowsTerminal` consulta os modos de console de stdin/stdout e retorna `StreamError` se qualquer um dos handles estiver redirecionado; escritas em buffer retomam no primeiro byte não confirmado após uma descarga parcial.
- No Linux e no macOS, `core.term.raw.get_terminal_size(fd)` lê a grade da janela (retornando `Maybe.None` para dimensões em pixels nulas e `StreamError` quando não suportado).
- `core.term.raw.screen.query_cursor_position(fd)` envia DSR e retorna coordenadas `(row, column)` baseadas em zero (exige modo bruto; retorna `InvalidData` em respostas malformadas ou expira após 100 ms).
- `core.term.raw.query_background_color(fd)` envia OSC 11 e retorna `Maybe<QueryRgb>` (campos `r`, `g`, `b` de 8 bits) sob o mesmo prazo, aceitando terminadores BEL ou ST.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All            // tela inteira           (CSI 2 J)
    | Purge          // tela + scrollback      (CSI 3 J)
    | AfterCursor    // cursor até o fim       (CSI 0 J)
    | BeforeCursor   // início até o cursor    (CSI 1 J)
    | CurrentLine    // linha atual            (CSI 2 K)
    | UntilNewLine;  // cursor até fim da linha (CSI 0 K)
```

| Protocolo | Operações principais |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Cada definidor de modo em `RawTerminal` recebe um único parâmetro `Bool` em vez de pares separados de ativação/desativação. `EscapeWriter` recebe payloads com posse `Text`/`List<Int>` para que os backends possam armazenar sequências em buffer com segurança.

---

## Camada 1 — Eventos (`core.term.event`) {#layer-1-events-core-term-event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

public type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

public type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1..F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin
    | Null;

public type KeyEventKind is Press | Release | Repeat;

public type Modifiers is { public bits: UInt8 };
// Constantes: Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Métodos:    m.contains(flag) -> Bool, m.is_empty() -> Bool

public type MouseEvent is {
    kind: MouseEventKind,
    column: Int,
    row: Int,
    modifiers: Modifiers,
};

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
public type ResizeEvent is { public columns: Int, public rows: Int };
// Methods: r.columns() -> Int, r.rows() -> Int
```

### Analisando e transmitindo eventos {#parsing-and-streaming-events}

`InputParser` é um analisador DFA ANSI/UTF-8 com estado. Alimente bytes brutos com `feed(&mut self, data: &[Byte]) -> Int` (retornando a contagem de eventos recém-reconhecidos) e drene eventos via `next_event(&mut self) -> Maybe<Event>`:

```verum
mount core.term.event.{InputParser, Event};

fn parse_bytes(raw: &[Byte]) -> List<Event> {
    let mut parser = InputParser.new();
    let _recognized = parser.feed(raw);
    let mut out: List<Event> = List.new();
    while let Maybe.Some(ev) = parser.next_event() {
        out.push(ev);
    }
    out
}
```

- **`EventStream`**: fonte síncrona (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: fonte assíncrona (`AsyncEventStream.stdin()`, `next()`).

---

## Camada 2 — Estilo e cor (`core.term.style`) {#layer-2-style-color-core-term-style}

```verum
public type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)
    | TrueColor(Rgb)
    | FromHsl(Hsl);

public type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
public type Hsl is { public h: Float, public s: Float, public l: Float };
public type Lab is { public l: Float, public a: Float, public b: Float };

public type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
```

- A análise hexadecimal reside em `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (mais a conveniência `core.term.style.color_utils.hex(h: Text) -> Color`).
- A adaptação perceptual de cores usa `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` e `gradient`.

### Campo de bits `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` é um registro de campo de bits `UInt16` com constantes SGR em `MAIÚSCULAS` e operações de conjunto (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

```verum
public type Modifier is {
    bits: UInt16,
};

implement Modifier {
    public const NONE:              Modifier = Modifier { bits: 0 };
    public const BOLD:              Modifier = Modifier { bits: 1 << 0 };
    public const DIM:               Modifier = Modifier { bits: 1 << 1 };
    public const ITALIC:            Modifier = Modifier { bits: 1 << 2 };
    public const UNDERLINED:        Modifier = Modifier { bits: 1 << 3 };
    public const SLOW_BLINK:        Modifier = Modifier { bits: 1 << 4 };
    public const RAPID_BLINK:       Modifier = Modifier { bits: 1 << 5 };
    public const REVERSED:          Modifier = Modifier { bits: 1 << 6 };
    public const HIDDEN:            Modifier = Modifier { bits: 1 << 7 };
    public const CROSSED_OUT:       Modifier = Modifier { bits: 1 << 8 };
    public const OVERLINED:         Modifier = Modifier { bits: 1 << 9 };
    public const DOUBLE_UNDERLINED: Modifier = Modifier { bits: 1 << 10 };
    public const CURLY_UNDERLINED:  Modifier = Modifier { bits: 1 << 11 };
}
```

### `Style` e `Theme` {#style-and-theme}

`Style` rastreia tanto `add_modifier` quanto `sub_modifier`, para que patches de estilo possam habilitar e limpar atributos:

```verum
mount core.term.style.{Style, Color, Rgb, Theme};

fn build_styles() {
    let accent = Style.new()
        .fg(Color.Red)
        .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
        .bold()
        .underlined()
        .not_italic();

    let theme = Theme.dark();
    let _primary = theme.role(&"primary");
    let _ = accent;
}
```

Use `Theme.dark()`, `Theme.light()` ou `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Camada 3 — Renderização (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` armazena células de terminal com rastreamento de continuação para grafemas de largura dupla. Mesclar buffers preserva tanto as células principais quanto as de continuação quando cabem no retângulo de destino:

```verum
mount core.term.render.buffer.{Buffer};
mount core.term.layout.rect.{Rect};
mount core.term.style.style.{Style};
mount core.term.style.color.{Color};

fn render_line() -> Text {
    let red = Style.new().underline_color(Color.Red);
    let mut src = Buffer.new(2, 1);
    src.get_mut(0, 0).set_char(&"界", red);
    src.get_mut(1, 0).set_continuation(red);

    let mut dst = Buffer.new(3, 1);
    dst.merge(&src, Rect.new(1, 0, 2, 1));
    assert(dst.get(2, 0).is_continuation());
    dst.to_lines()[0].clone()
}
```

- `Buffer.set_string` escreve grafemas multicoluna e células de continuação automaticamente e retorna a próxima coluna. Verifique `in_bounds(x, y)` antes de indexar coordenadas não confiáveis.
- `Frame` expõe `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` e `set_cursor(x, y)`.
- `Viewport` seleciona `Fullscreen`, `Inline { height }` ou `Fixed { area }`. `Terminal.new()` abre o terminal e `draw` calcula a diferença do novo quadro em relação ao buffer frontal envolto em saída sincronizada (Modo 2026: `begin_sync()` / `end_sync()`).

---

## Camada 4 — Layout (`core.term.layout`) {#layer-4-layout-core-term-layout}

Três motores de layout complementares operam sobre `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Motor | Tipos e builders | Caso de uso |
| --- | --- | --- |
| Solucionador de restrições | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Cabeçalho/corpo/rodapé clássico e divisões proporcionais |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Quebra de linha e alinhamento do CSS Flexbox Level 1 |
| Grade | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Painéis bidimensionais e layouts multipainel |

Atalhos reexportados de `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Camada 5 — Widgets (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Protocolos {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

Observe que `Widget.render` toma `&self` emprestado, enquanto `StatefulWidget.render` consome `self` e escreve em `&mut Buffer` junto com `&mut Self.State`. Dentro de `Model.view(&self, frame: &mut Frame)`, chame `frame.render_widget(&widget, area)` para widgets sem estado e `frame.render_stateful_widget(widget, area, &mut state)` para widgets com estado (ou tome emprestada a grade de células subjacente via `frame.buffer_mut()` ao chamar auxiliares de renderização personalizados, como `TermSplit.render_divider`).

### Todos os 19 widgets integrados {#all-19-built-in-widgets}

As 19 structs de widget e seus tipos de estado são reexportados tanto de `core.term.widget` quanto de `core.term` (com quatro apelidos curtos: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; os nomes completos `TextSpan`, `TableRow`, `TermGauge` residem em seus submódulos folha, e enums auxiliares como `CanvasMode` residem em `core.term.widget`):

| Widget | Tipo de estado | Builders e observações principais |
| --- | --- | --- |
| `Block` | Sem estado | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Sem estado | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; linhas construídas com `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` com seleção de cursor/âncora e histórico de desfazer/refazer |
| `TextArea` | `TextAreaState` | Editor multilinha: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` com `handle_key`, desfazer/refazer, copiar/recortar/colar |
| `Dropdown<T>` | `DropdownState` | Seletor pesquisável: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` com `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Layout redimensionável de dois painéis: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Sem estado | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Sem estado | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Sem estado | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Sem estado | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Sem estado | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` sobre `List<TreeItem<T>>` com expansão/seleção baseada em caminho |
| `Menu` | `MenuState` | Menu vertical com `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (ou `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Sem estado | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Desambiguação de nomes: TextSpan vs Span"}
Em `core.term.widget.paragraph`, o tipo de trecho estilizado em linha chama-se `TextSpan` (reexportado como `Span` por `core.term.widget` e `core.term`). Como `core.tracing.data.Span` compartilha o nome curto `Span`, prefira importar `TextSpan` de `core.term.widget.paragraph` ao combinar código TUI com módulos de tracing.
:::

---

## Camada 6 — Framework de aplicação (`core.term.app`) {#layer-6-application-framework-core-term-app}

A Camada 6 implementa a Arquitetura Elm (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, prompts interativos e marcadores de acessibilidade OSC 133.

```verum
public type Model is protocol {
    type Msg;
    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

- **Builders de `Command`** (funções livres em `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Builders de `Subscription`** (funções livres em `core.term.app`, com apelidos onde há colisão de nomes com `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Pontos de entrada**:
  - `run<M: Model>(model: M) -> IoResult<()>` — entrada síncrona que executa o loop de sondagem cooperativo (fila `AppPlan` sondada com `noop_context()` + `EventStream` síncrono).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — wrapper `async fn` que delega para o mesmo loop de sondagem síncrono (atualmente bloqueia a thread chamadora sem ceder para um executor externo).

### Exemplo completo de contador {#complete-counter-example}

```verum
mount core.io.{IoResult};
mount core.term.*;

type Counter is { count: Int };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() },
            Msg.Decrement => { self.count -= 1; none() },
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let paragraph = Paragraph.new()
            .text([Line.raw(f"Count: {self.count}")])
            .block(Block.new().title(" counter ").borders(Borders.ALL));
        f.render_widget(&paragraph, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up     => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down   => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    // Entrada síncrona; dentro de uma main assíncrona use `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Prompts interativos (sem TUI) {#interactive-prompts-non-tui}

Prompts síncronos em `core.term.app` leem eventos de tecla de stdin (Cima/Baixo ou `k`/`j` percorrem opções em ciclo; Espaço alterna em `multi_select`; Enter aceita; Escape cancela para `Maybe.None` ou lista vazia; listas de opções vazias retornam imediatamente sem abrir o terminal):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` define uma família separada com nomes sobrepostos e sem o invólucro `IoResult` — importe apenas uma família em um dado escopo.

:::note{title="Aplicações multitelas"}
`core.term.app` não fornece um roteador de telas dedicado nem um widget de paleta de comandos; represente a navegação entre telas como um tipo soma no estado do seu `Model` e faça a seleção sobre ele dentro de `update`, `view` e `handle_event`.
:::

### Zonas semânticas OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` reexporta `SemanticZone`, `Politeness` e `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Quatro marcadores de conveniência residem em `core.term.app.accessibility`:

| Auxiliar | Sequência OSC 133 | Significado |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Início do prompt (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Início da entrada de comando (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Início da saída do comando (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Conclusão do comando (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` também define `Region { role: Text, label: Text }` e `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — área de transferência OSC 52, todos os 12 emissores de sequências de cursor ANSI, constantes de escape e tipos brutos de terminal |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — protocolo Elm `Model`, `AppMessage`, prompts e assinaturas |
| `core.term.widget` (todos os widgets mais `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Adaptadores de E/S TTY/WinCon de plataforma — exigem fixtures de terminal interativo |

## Veja também {#see-also}

- [Visão geral e mapa de leitura da TUI](/pt-br/docs/stdlib/term/overview) — guia completo multipágina, conceitos, receitas e referências de API.
- [Referência de API — Framework de aplicação](/pt-br/docs/stdlib/term/reference/api-app)
- [Referência de API — Widgets](/pt-br/docs/stdlib/term/reference/api-widgets)
- [Comparação com outros frameworks TUI](/pt-br/docs/stdlib/term/comparisons)
- [`core.async`](/pt-br/docs/stdlib/async) — streams assíncronos e temporizadores que dão suporte a `Command` e `Subscription`.
- [`core.sys`](/pt-br/docs/stdlib/sys) — interfaces termios / WinCon de plataforma abaixo da Camada 0.
