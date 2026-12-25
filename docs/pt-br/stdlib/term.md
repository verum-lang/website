---
sidebar_position: 4
title: term
description: "Framework TUI em 7 camadas — E/S bruta, eventos, estilo, renderização, layout, widgets, app."
status: partial
locale: "pt-br"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/pt-br/docs/stdlib/term"
---

# `core.term` — Framework de terminal / TUI {#core-term-terminal-tui-framework}

Um framework TUI de sete camadas. Cada camada é autocontida; camadas
superiores são opcionais, de modo que você pode descer para o modo bruto quando
precisar.

```
Camada 6  Framework de app         Model, run, Command, Subscription, prompts, zonas OSC 133
Camada 5  Biblioteca de widgets    Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Camada 4  Motor de layout          Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Camada 3  Motor de renderização    Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Camada 2  Estilo e cor             Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Camada 1  Sistema de eventos       Event, KeyEvent, MouseEvent, InputParser, EventStream
Camada 0  E/S bruta de terminal    RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Camada 0 — terminal bruto {#layer-0-raw-terminal}

Use os métodos de `RawTerminal` para alterar modos do terminal. Os campos de
`TerminalMode` são restritos a módulos de backend dentro de `core.term.raw`.
`TerminalSize` expõe a grade de células e dimensões opcionais em pixels como
campos públicos.

`Terminal.backend_mut()` empresta o backend ativo exclusivamente. No Linux
e no macOS retorna uma referência `PosixTerminal`. No Windows retorna uma
referência `WindowsTerminal`. Ambos os tipos estão disponíveis a partir de `core.term.raw`
e `core.term` em seus respectivos alvos.

O construtor do Windows lê os modos de console da entrada e saída
padrão. Ele pode falhar com `StreamError` se algum dos handles estiver redirecionado.
A saída é armazenada em buffer. Se um flush falhar após uma escrita parcial, tentar novamente o
flush retoma a partir do primeiro byte não confirmado.

No macOS, `core.term.raw.get_terminal_size(fd)` lê o tamanho da janela desse
descritor. Uma dimensão de pixel igual a zero é retornada como `Maybe.None`.
Um descritor que não pode relatar um tamanho de janela retorna `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` envia uma requisição DSR em
`fd` e retorna coordenadas `(row, column)` baseadas em zero. Coloque o terminal
em modo bruto antes de chamá-la. Um relatório completo malformado retorna
`InvalidData`. Um relatório incompleto sofre timeout após 100 ms.

`core.term.raw.query_background_color(fd)` envia OSC 11 na saída padrão
e lê a resposta de `fd` sob o mesmo prazo. Aceita terminador BEL ou
ST e retorna `Maybe<QueryRgb>`. Os campos públicos `r`, `g` e `b`
contêm componentes de oito bits. Uma resposta ausente ou malformada retorna
`Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Cada forma é um par BLINKING/STEADY — não há `Block`,
// `Line` ou `Underline` simples, e o terceiro par é `Bar`, não `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // tela inteira           (CSI 2 J)
    | Purge          // tela + scrollback      (CSI 3 J)
    | AfterCursor    // cursor → fim da tela   (CSI 0 J)
    | BeforeCursor   // início → cursor        (CSI 1 J)
    | CurrentLine    // a linha atual          (CSI 2 K)
    | UntilNewLine;  // cursor → fim da linha  (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` é um PROTOCOLO (`core/term/raw/mod.vr:112`, estende
// Read + Write), não um tipo que você constrói. `termios.vr` e `wincon.vr`
// o implementam; você obtém um pela camada de plataforma.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// UM setter por modo, recebendo um Bool — não há par enable_/disable_.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter estende Write e trata movimento do cursor e sequências de controle.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

O escritor assume a posse de uma sequência completa, da lista de parâmetros CSI ou
do payload OSC e DCS. Um backend pode armazenar esses valores em buffer após a chamada.
Use `Style` e o `Buffer` de renderização para compor estilos na Camada 3.

Use a Camada 0 quando precisar de controle bruto ou estiver mirando ambientes
que as camadas superiores não suportam.

---

## Camada 1 — eventos {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Três campos, não quatro — não existe `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// A variante de tecla de função é `Fn`, não `F`; a tecla escape é
// `Escape`, não `Esc`; e não há `Media(MediaKey)`. `Space` e
// `KeypadBegin` são reais e estavam faltando.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // tecla 5 do teclado numérico com numlock desligado
    | Null;                              // Ctrl+Space ou um byte NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` é um REGISTRO de bits com constantes em MAIÚSCULAS — não
// há construção `bitflags` na linguagem.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, não `cols`

type InputParser is { ... };                      // FSM ANSI
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // bloqueante
stream.try_read()      // não bloqueante
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` está no ASSÍNCRONO, e não há `poll_with_timeout`
// em nenhum dos dois.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Camada 2 — estilo e cor {#layer-2-style-colour}

```verum
// As 16 cores ANSI são nomeadas base/Dark, não base/Light — `DarkRed`
// é a metade escura de `Red`, e não há família `Light*`.
type Color is
    | Reset
    | Black   | DarkGrey
    | Red     | DarkRed
    | Green   | DarkGreen
    | Yellow  | DarkYellow
    | Blue    | DarkBlue
    | Magenta | DarkMagenta
    | Cyan    | DarkCyan
    | White   | Grey
    | Ansi256(Int)                  // não `Indexed`, e Int em vez de UInt8
    | TrueColor(Rgb)                // não `Rgb(Rgb)`
    | FromHsl(Hsl);                 // não `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// O parsing vive em Rgb e responde Maybe, não Result — não há
// `Color.from_hex` nem `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" ou "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Um perfil é passado PARA `adapt_color`; nada em core.term detecta
// um para você — não existe `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// DOIS campos de modificador, não um. `Style` é aplicável por patch: `add_modifier`
// é o que um patch LIGA e `sub_modifier` o que ele DESLIGA, então
// `.not_italic()` é representável em vez de uma lacuna na API.
type Style is {
    fg: Maybe<Color>,
    bg: Maybe<Color>,
    underline_color: Maybe<Color>,
    add_modifier: Modifier,
    sub_modifier: Modifier,
};

Style.new()
    .fg(Color.Red)
    .bg(Color.TrueColor(Rgb.new(10, 10, 30)))
    .bold()
    .underlined()
    .not_italic()

type Theme is { ... };
Theme.dark() -> Theme                Theme.light() -> Theme
Theme.auto_detect(bg_color: Maybe<Rgb>) -> Theme
theme.role(&"primary")               theme.role(&"text_dim")
```

---

## Camada 3 — renderização {#layer-3-rendering}

`Buffer` armazena colunas do terminal. Um grafema pode ocupar duas colunas. A primeira célula guarda seu texto e estilo, e a segunda registra a continuação. Uma mesclagem copia ambas as colunas juntas quando cabem dentro do destino e do retângulo solicitado.

```verum
mount core.term.render.buffer.Buffer;
mount core.term.layout.rect.Rect;
mount core.term.style.style.Style;
mount core.term.style.color.Color;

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

`render_line()` retorna `" 界"`. Para uma string de grafemas, `Buffer.set_string` escreve células de continuação automaticamente e retorna a próxima coluna. Use `in_bounds(x, y)` antes de ler coordenadas fornecidas externamente. `get` empresta uma célula e `get_mut` a empresta exclusivamente. Em uma célula, `grapheme()` empresta o texto, `style()` lê o estilo e `set_style` preserva seu papel de coluna. A igualdade de células inclui a cor de sublinhado.

Um `Frame` fornece aos widgets sua área de desenho e registra a posição solicitada do cursor. Um `Viewport` pode cobrir o terminal inteiro, reservar um número de linhas inline ou ocupar um retângulo fixo. `Terminal.new()` abre o terminal do processo. Seu método `draw` renderiza um quadro e descarrega a diferença entre os buffers. O backend expõe visibilidade do cursor, limpeza e flush.

---

## Camada 4 — layout {#layer-4-layout}

Construa um retângulo com `Rect.new(x, y, width, height)`. Sua origem tem sinal.
Leia suas dimensões não negativas com `width()` e `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` corta em UMA posição e retorna o PAR — ele não
// é o solucionador de restrições. Dividir por restrições é `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // ordem CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// O tipo é `LayoutConstraint`. (`Constraint` é outro tipo em
// core.database.) Não existe `Fixed` — tamanho exato é `Length` — e
// `Fill` carrega um PESO em vez de ficar sozinho.
type LayoutConstraint is
    | Length(Int)               // tamanho exato em células
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // numerador, denominador
    | Fill(Int);                // fatia do restante, peso > 0

type Direction is Horizontal | Vertical;

// `Flex` é uma ENUM — como o espaço livre é distribuído — não um builder.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` é o que divide um Rect. `Fill` carrega um PESO, `margin`
// recebe um registro `Margin`, e `split` recebe o Rect por valor.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Um motor flexbox separado, para o modelo CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Trilhas são argumentos do CONSTRUTOR, não builders, e o resultado é uma
// lista de linhas de Rect — não existe tipo `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Camada 5 — widgets {#layer-5-widgets}

### Protocolos {#protocols}

```verum
// De core/term/widget/protocol.vr. Ambos recebem um `Rect` possuído e o
// BUFFER — não um `&mut Frame` — e o com estado também se chama
// `render`; não existe `render_stateful`. Note que os receptores diferem:
// `Widget` empresta, `StatefulWidget` consome.
type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
}
type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
}
type Styled is protocol {
    fn style(self, style: Style) -> Self;
}
```

### Widgets primitivos {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` é um CONJUNTO DE BITS, não um tipo soma: as constantes são `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, combinadas com `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | NÃO recebe argumento de texto — o texto é um builder |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | deslocamento `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | uma única linha estilizada — o construtor é `from`, e `Line.raw(text)` / `Line.styled(text, style)` constroem uma diretamente |
| `TextSpan.raw("text")` | um trecho inline; a forma estilizada é `TextSpan.styled("text", Style.new().fg(Color.Red))` |

O tipo de span é `TextSpan`. `Span` puro não é ele, e não é outra coisa
apenas, mas duas — verificado:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- o que você quer
# core/meta/span.vr               Span = MetaSpan   (higiene de macros)
# core/tracing/data.vr            Span              (um span de tracing)
```

Portanto `Span.new(…)` escrito por analogia se vincula a qualquer um dos outros dois
que seus `mount`s trouxerem, sem uma palavra de reclamação.

### Widgets interativos {#interactive-widgets}

Cada linha abaixo foi lida diretamente do bloco `implement` que a declara.
Onde a página mais antiga trazia uma forma plausível, a forma real é
nomeada ao lado dela — um builder que nunca existiu lê-se exatamente como um
que existe.

```verum
// --- lista selecionável ---------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- tabela ---------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// As larguras das colunas são argumento do CONSTRUTOR, não um builder
// `.widths(…)`, e os tipos de linha/célula são `TableRow` / `TableCell`.
// `TableRow.new` recebe os TEXTOS das células; `TableCell` é para células estilizadas.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- árvore ---------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // caminho até o nó selecionado
    expanded: List<List<Int>>,    // caminhos dos nós expandidos
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- menu -----------------------------------------------------------
// Um menu é vertical; orientação não é ajustável. Abas horizontais são
// `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- entrada de texto -----------------------------------------------
// O estado mantém `value` mais um PAR cursor/âncora — uma seleção é
// o intervalo entre eles, não um campo `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // campo de senha: mascara o glifo
    .render(area, f.buffer, &mut state)

// --- medidor (gauge) ------------------------------------------------
// `.label` recebe um `TextSpan`; o de texto simples é `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (ou .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- abas -----------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- barra de rolagem -----------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// A orientação escolhe o CONSTRUTOR; não existe `Scrollbar.new`.
Scrollbar.vertical()                      // ou Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- canvas ---------------------------------------------------------
// Pinta uma diagonal entre os cantos opostos. Ambas as extremidades são visíveis.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- sparkline / gráfico de barras ----------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Um gráfico de barras recebe GRUPOS de barras; os ajustes por barra ficam em `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- diálogo --------------------------------------------------------
// O corpo é argumento do construtor. Não há `.primary()` em um
// botão: qual botão está destacado é responsabilidade de `DialogState`, e
// os dois ajustes por botão são `.style` e `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- spinner / notificação ------------------------------------------
// O conjunto de quadros é argumento do construtor, e os conjuntos nomeados são
// FUNÇÕES: `SpinnerFrames.dots()`, ou o atalho `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Uma notificação é construída a partir de seu NÍVEL: info / warning / error /
// success. Não existe `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Camada 6 — framework de aplicação {#layer-6-application-framework}

Loop no estilo da arquitetura Elm. Implemente `Model` e execute.

```verum
// Copiado de core/term/app/app.vr. O tipo associado é `Msg`, não
// `Message`; `subscriptions` retorna UMA `Subscription`, não uma lista; e
// a entrada de terminal chega por `handle_event` em vez de por uma
// subscription. `init`, `handle_event`, `subscriptions` e `on_quit`
// têm todos implementações padrão — `update` e `view` são os dois que você deve escrever.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // padrão
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // padrão
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // padrão
    fn on_quit(&mut self);                                    // padrão
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// FUNÇÕES LIVRES, não associadas — `Command.none()` não existe.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Também funções livres. Reexportadas de `core.term.app` sob aliases
// onde o nome colidiria com o construtor de Command de mesmo
// nome: `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// O envelope do runtime em volta do próprio Msg do usuário. Um modelo apenas
// observa `Msg`; `AppMessage<Msg>` é o que o loop faz circular internamente.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Exemplo {#example}

```verum
type Counter is { count: Int, running: Bool };
type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Quit      => { self.running = false; Command.exit() }
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new().title(&" counter ").borders(Borders.All))
            .render(f, area);
    }

    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up   => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down => Maybe.Some(Msg.Decrement),
                KeyCode.Char('q') | KeyCode.Escape  => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter { count: 0, running: true }).await.expect("tui");
}
```

### Prompts interativos (não TUI) {#interactive-prompts-non-tui}

Estes prompts síncronos leem eventos de tecla da entrada padrão. Em um prompt de
escolha, Seta para Cima e Seta para Baixo (ou `k` e `j`) dão a volta pelas opções. Espaço
alterna um item em uma seleção múltipla. Enter aceita o índice
destacado ou o conjunto de índices marcados em sua ordem original.

Escape cancela. Uma seleção cancelada ou vazia retorna `Maybe.None` para
`select` e uma lista vazia para `multi_select`. Uma lista de opções vazia retorna
antes de o terminal abrir. Em um prompt de confirmação, Enter aceita a
resposta padrão `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` carrega uma segunda família com os mesmos nomes e
sem o wrapper `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Monte uma ou
outra; os formatos de retorno diferem.

### Roteador e paleta de comandos — não disponíveis {#router-and-command-palette-not-shipped}

:::caution{title="Não disponível"}
`Router`, `Screen` e `CommandPalette` não fazem parte do framework
de terminal. Verificado:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

O `\b` é estrutural: sem ele o padrão também casa com
`public type AppMessage`, que É distribuído, e o comando
contradiria a caixa da qual é evidência.

```
```

A busca de declarações tem escopo restrito a `core/term/`. Outros módulos definem
tipos diferentes com nomes sobrepostos: `core/net/weft/router.vr` fornece
um `Router` HTTP, e `core/cli/runtime.vr` fornece um `App` de linha de comando.
Nenhum dos dois fornece navegação de terminal ou um construtor de paleta de comandos.

A superfície entregue da Camada 6 são as cinco reexportações de
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` —
e nada mais:

    Model, AppMessage, run, run_async          o loop Elm acima
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Hoje, um app multitela é um único `Model` cujo estado guarda a tela
atual, com `handle_event` alternando com base nela.
:::

### Zonas de acessibilidade {#accessibility-zones}

`write_semantic_zone` recebe o ESCRITOR de escape e uma zona — dois
argumentos, não um frame e uma área — e as zonas são zonas de shell
OSC 133. Não há `Heading` nem `ListItem`; o mais próximo é
`Region { role, label }`, que a declaração marca como uma extensão
futura.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // extensão futura
    | Live { politeness: Politeness };        // futuro: regiões ao vivo

type Politeness is Off | Polite | Assertive;
```

A superfície — `core/term/app/accessibility.vr` grafa o receptor como
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Os atalhos nomeados, mesmo arquivo:
mark_prompt_start(writer)     mark_command_input(writer)
```

A camada de renderização emite marcadores OSC 133 compatíveis com os padrões que
shells, multiplexadores de terminal e leitores de tela podem consumir.

---

## Expressões idiomáticas transversais {#cross-cutting-idioms}

### Renderização diferencial {#differential-rendering}

`Terminal.draw(|f| ...)` constrói um novo `Frame`, calcula a diferença em relação ao
quadro anterior e emite apenas as células alteradas. Permite animações suaves
sem cintilação.

### Composição de estilos {#style-composition}

Estilos são aditivos — `Style.new().fg(Color.Red).bold()` constrói
incrementalmente. `Style.reset()` limpa tudo.

### Layout responsivo {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Veja também {#see-also}

- **[Primeiros Passos → tour](/pt-br/docs/getting-started/tour)** — exemplo rápido
  de TUI.
- **[async → streams](/pt-br/docs/stdlib/async)** — fluxos de eventos.
- **[sys → terminal bruto](/pt-br/docs/stdlib/sys)** — termios / kqueue da plataforma.
