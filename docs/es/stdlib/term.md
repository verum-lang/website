---
sidebar_position: 4
title: term
description: "Framework TUI de 7 capas — E/S en crudo, eventos, estilo, renderizado, disposición, widgets y aplicación."
status: partial
locale: "es"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/es/docs/stdlib/term"
---

# `core.term` — Framework de terminal / TUI {#core-term-terminal-tui-framework}

Un framework TUI de siete capas. Cada capa es autocontenida; las capas
superiores son opcionales, por lo que puedes bajar al modo en crudo cuando
lo necesites.

```
Capa 6  Framework de aplicación   Model, run, Command, Subscription, avisos interactivos, zonas OSC 133
Capa 5  Biblioteca de widgets     Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Capa 4  Motor de disposición      Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Capa 3  Motor de renderizado      Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Capa 2  Estilo y color            Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Capa 1  Sistema de eventos        Event, KeyEvent, MouseEvent, InputParser, EventStream
Capa 0  E/S de terminal en crudo  RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Capa 0 — terminal en crudo {#layer-0-raw-terminal}

Usa los métodos de `RawTerminal` para cambiar los modos del terminal. Los
campos de `TerminalMode` están restringidos a los módulos de backend dentro
de `core.term.raw`. `TerminalSize` expone la cuadrícula de celdas y las
dimensiones opcionales en píxeles como campos públicos.

`Terminal.backend_mut()` toma prestado de forma exclusiva el backend activo.
En Linux y macOS devuelve una referencia `PosixTerminal`. En Windows
devuelve una referencia `WindowsTerminal`. Ambos tipos están disponibles
desde `core.term.raw` y `core.term` en sus respectivos destinos.

El constructor de Windows lee los modos de consola para la entrada y la
salida estándar. Puede fallar con un `StreamError` si cualquiera de los
manejadores está redirigido. La salida está almacenada en búfer. Si un
volcado falla tras una escritura parcial, reintentar el volcado reanuda en
el primer byte no reconocido.

En macOS, `core.term.raw.get_terminal_size(fd)` lee el tamaño de ventana de
ese descriptor. Una dimensión en píxeles igual a cero se devuelve como
`Maybe.None`. Un descriptor que no pueda informar un tamaño de ventana
devuelve un `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` envía una petición DSR en
`fd` y devuelve coordenadas `(row, column)` basadas en cero. Pon el
terminal en modo en crudo antes de llamarla. Un informe completo mal
formado devuelve `InvalidData`. Un informe incompleto agota el tiempo de
espera tras 100 ms.

`core.term.raw.query_background_color(fd)` envía OSC 11 por la salida
estándar y lee la respuesta desde `fd` bajo el mismo plazo límite. Acepta un
terminador BEL o ST y devuelve `Maybe<QueryRgb>`. Los campos públicos `r`,
`g` y `b` contienen componentes de ocho bits. Una respuesta ausente o mal
formada devuelve `Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Cada forma es un par BLINKING/STEADY — no existen `Block`,
// `Line` ni `Underline` a secas, y el tercer par es `Bar`, no `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // toda la pantalla              (CSI 2 J)
    | Purge          // pantalla + desplazamiento     (CSI 3 J)
    | AfterCursor    // cursor → fin de pantalla      (CSI 0 J)
    | BeforeCursor   // inicio → cursor               (CSI 1 J)
    | CurrentLine    // la línea                      (CSI 2 K)
    | UntilNewLine;  // cursor → fin de línea         (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` es un PROTOCOLO (`core/term/raw/mod.vr:112`, extiende
// Read + Write), no un tipo que construyas. `termios.vr` y `wincon.vr`
// lo implementan; obtienes uno desde la capa de plataforma.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// UN único setter por modo que recibe un Bool — no existe el par enable_/disable_.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter extiende Write y maneja movimiento del cursor y secuencias de control.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

El escritor toma propiedad de una secuencia completa, de la lista de
parámetros CSI o de la carga útil OSC y DCS. Un backend puede almacenar en
búfer estos valores después de la llamada. Usa `Style` y el `Buffer` de
renderizado para componer estilos en la Capa 3.

Usa la Capa 0 cuando necesites control en crudo o te dirijas a entornos que
las capas superiores no admiten.

---

## Capa 1 — eventos {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Tres campos, no cuatro — no existe `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// La variante de tecla de función es `Fn`, no `F`; la tecla de escape es
// `Escape`, no `Esc`; y no existe `Media(MediaKey)`. `Space` y
// `KeypadBegin` existen realmente y faltaban antes.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // 5 del teclado numérico con bloq num desactivado
    | Null;                              // Ctrl+Espacio o un byte NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` es un REGISTRO de bits con constantes EN MAYÚSCULAS — no
// existe ninguna construcción `bitflags` en el lenguaje.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, no `cols`

type InputParser is { ... };                      // FSM ANSI
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // bloqueante
stream.try_read()      // no bloqueante
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` está en el ASÍNCRONO, y no existe `poll_with_timeout`
// en ninguno de los dos.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Capa 2 — estilo y color {#layer-2-style-colour}

```verum
// Los 16 colores ANSI se nombran base/Dark, no base/Light — `DarkRed`
// es la mitad tenue de `Red`, y no existe ninguna familia `Light*`.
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
    | Ansi256(Int)                  // no `Indexed`, e Int en lugar de UInt8
    | TrueColor(Rgb)                // no `Rgb(Rgb)`
    | FromHsl(Hsl);                 // no `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// El análisis vive en Rgb y responde Maybe, no Result — no existen
// `Color.from_hex` ni `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" o "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Un perfil se PASA a `adapt_color`; nada en core.term detecta
// uno por ti — no existe `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// DOS campos de modificadores, no uno. `Style` admite parches: `add_modifier`
// es lo que un parche ACTIVA y `sub_modifier` lo que DESACTIVA, de modo que
// `.not_italic()` es representable en lugar de un hueco en la API.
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

## Capa 3 — renderizado {#layer-3-rendering}

`Buffer` almacena columnas de terminal. Un grafema puede ocupar dos columnas.
La primera celda guarda su texto y estilo, y la segunda registra la
continuación. Una fusión copia ambas columnas juntas cuando caben dentro del
destino y del rectángulo solicitado.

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

`render_line()` devuelve `" 界"`. Para una cadena de grafemas,
`Buffer.set_string` escribe automáticamente las celdas de continuación y
devuelve la columna siguiente. Usa `in_bounds(x, y)` antes de leer
coordenadas suministradas externamente. `get` toma prestada una celda y
`get_mut` la toma prestada de forma exclusiva. En una celda, `grapheme()`
toma prestado el texto, `style()` lee el estilo y `set_style` preserva su
rol de columna. La igualdad de celdas incluye el color del subrayado.

Un `Frame` da a los widgets su área de dibujo y registra la posición
solicitada del cursor. Un `Viewport` puede cubrir todo el terminal, reservar
un número de filas en línea u ocupar un rectángulo fijo. `Terminal.new()`
abre el terminal del proceso. Su método `draw` renderiza un fotograma y
vuelca la diferencia entre búferes. El backend expone la visibilidad del
cursor, la limpieza y el volcado.

---

## Capa 4 — disposición {#layer-4-layout}

Construye un rectángulo con `Rect.new(x, y, width, height)`. Su origen tiene
signo. Lee sus dimensiones no negativas con `width()` y `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` corta en UNA posición y devuelve el PAR — no es
// el solucionador de restricciones. Dividir por restricciones es `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // orden CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// El tipo es `LayoutConstraint`. (`Constraint` es un tipo distinto en
// core.database.) No existe `Fixed` — el tamaño exacto es `Length` — y
// `Fill` lleva un PESO en lugar de ir solo.
type LayoutConstraint is
    | Length(Int)               // tamaño exacto en celdas
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // numerador, denominador
    | Fill(Int);                // proporción del resto, peso > 0

type Direction is Horizontal | Vertical;

// `Flex` es un TIPO SUMA — cómo se distribuye el espacio libre — no un constructor.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` es lo que divide un Rect. `Fill` lleva un PESO, `margin`
// toma un registro `Margin`, y `split` toma el Rect por valor.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Un motor flexbox separado, para el modelo CSS:
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Las pistas son argumentos del CONSTRUCTOR, no constructores encadenados, y el resultado es una
// lista de filas de Rect — no existe el tipo `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Capa 5 — widgets {#layer-5-widgets}

### Protocolos {#protocols}

```verum
// De core/term/widget/protocol.vr. Ambos toman un `Rect` propio y el
// BUFFER — no un `&mut Frame` — y el que tiene estado también se llama
// `render`; no existe `render_stateful`. Observa que los receptores difieren:
// `Widget` toma prestado, `StatefulWidget` consume.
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
| `.borders(Borders.ALL)` | `Borders` es un CONJUNTO DE BITS, no un tipo suma: las constantes son `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, combinadas con `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | NO toma argumento de texto — el texto es un constructor encadenado |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | desplazamiento `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | una sola línea con estilo — el constructor es `from`, y `Line.raw(text)` / `Line.styled(text, style)` construyen una directamente |
| `TextSpan.raw("text")` | un tramo en línea; la forma con estilo es `TextSpan.styled("text", Style.new().fg(Color.Red))` |

El tipo de tramo es `TextSpan`. `Span` a secas no lo es, y no colisiona con
una sola cosa sino con dos — comprobado:

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- el que necesitas
# core/meta/span.vr               Span = MetaSpan   (higiene de macros)
# core/tracing/data.vr            Span              (un span de trazado)
```

Así que `Span.new(…)` escrito por analogía se enlaza con cualquiera de los
otros dos que importen tus `mount`, sin emitir una palabra de queja.

### Widgets interactivos {#interactive-widgets}

Cada línea siguiente se leyó directamente del bloque `implement` que la
declara. Donde la página anterior mostraba una forma plausible pero
inexistente, la real aparece nombrada a su lado — un método encadenado que
nunca existió se lee exactamente igual que uno que sí existe.

```verum
// --- lista seleccionable --------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- tabla ----------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Los anchos de columna son un argumento del CONSTRUCTOR, no un método `.widths(…)`,
// y los tipos de fila/celda son `TableRow` / `TableCell`.
// `TableRow.new` toma los TEXTOS de celda; `TableCell` es para celdas con estilo.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- árbol ----------------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // ruta al nodo seleccionado
    expanded: List<List<Int>>,    // rutas de los nodos expandidos
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- menú -----------------------------------------------------------
// Un menú es vertical; la orientación no es configurable. Las pestañas horizontales
// son `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- entrada de texto -----------------------------------------------
// El estado mantiene `value` más un PAR cursor/anchor — una selección es
// el tramo entre ambos, no un campo `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // campo de contraseña: enmascara el glifo
    .render(area, f.buffer, &mut state)

// --- indicador de progreso (gauge) ----------------------------------
// `.label` toma un `TextSpan`; la variante de texto plano es `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (o .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- pestañas -------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- barra de desplazamiento ----------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// La orientación elige el CONSTRUCTOR; no existe `Scrollbar.new`.
Scrollbar.vertical()                      // o Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- lienzo (canvas) ------------------------------------------------
// Dibuja una diagonal entre las esquinas opuestas. Ambos extremos son visibles.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- minigráfico (sparkline) / gráfico de barras --------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Un gráfico de barras toma GRUPOS de barras; las opciones por barra están en `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- diálogo --------------------------------------------------------
// El cuerpo es un argumento del constructor. No existe `.primary()` en un
// botón: qué botón está resaltado es asunto de `DialogState`, y las dos
// opciones por botón son `.style` y `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- indicador giratorio / notificación -----------------------------
// El conjunto de fotogramas es un argumento del constructor, y los conjuntos
// con nombre son FUNCIONES: `SpinnerFrames.dots()`, o el atajo `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Una notificación se construye a partir de su NIVEL: info / warning / error /
// success. No existe `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Capa 6 — framework de aplicación {#layer-6-application-framework}

Bucle de arquitectura Elm. Implementa `Model` y ejecuta.

```verum
// Copiado de core/term/app/app.vr. El tipo asociado es `Msg`, no
// `Message`; `subscriptions` devuelve UNA `Subscription`, no una lista; y
// la entrada del terminal llega mediante `handle_event` en lugar de mediante una
// suscripción. `init`, `handle_event`, `subscriptions` y `on_quit`
// tienen todos valores predeterminados — `update` y `view` son los dos que debes escribir.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // predeterminado
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // predeterminado
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // predeterminado
    fn on_quit(&mut self);                                    // predeterminado
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// FUNCIONES LIBRES, no asociadas — `Command.none()` no existe.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// También funciones libres. Reexportadas desde `core.term.app` bajo alias
// donde el nombre colisionaría con el constructor de Command del mismo
// nombre: `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// El envoltorio del entorno de ejecución alrededor del Msg del usuario. Un modelo solo
// observa `Msg`; `AppMessage<Msg>` es lo que hace circular el bucle.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Ejemplo {#example}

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

### Avisos interactivos (sin TUI) {#interactive-prompts-non-tui}

Estos avisos interactivos síncronos leen eventos de teclado de la entrada
estándar. En un aviso de selección, Arriba y Abajo (o `k` y `j`) recorren
las opciones de forma cíclica. Espacio alterna un elemento en una selección
múltiple. Intro acepta el índice resaltado o el conjunto de índices
marcados en su orden original.

Escape cancela. Una selección cancelada o vacía devuelve `Maybe.None` para
`select` y una lista vacía para `multi_select`. Una lista de opciones vacía
retorna antes de que se abra el terminal. En un aviso de confirmación,
Intro acepta la respuesta predeterminada `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` contiene una segunda familia con los mismos
nombres y sin envoltorio `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Importa una u otra;
las formas de retorno difieren.

### Enrutador y paleta de comandos — no incluidos {#router-and-command-palette-not-shipped}

:::caution{title="No incluido"}
`Router`, `Screen` y `CommandPalette` no forman parte del framework de
terminal. Comprobado:

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

El `\b` es esencial: sin él el patrón también coincide con
`public type AppMessage`, que SÍ está incluido, y el comando contradiría el
recuadro del cual es evidencia.

```
```

La búsqueda de declaraciones está acotada a `core/term/`. Otros módulos
definen tipos distintos con nombres superpuestos: `core/net/weft/router.vr`
proporciona un `Router` HTTP y `core/cli/runtime.vr` proporciona una `App`
de línea de comandos. Ninguno proporciona navegación de terminal ni un
constructor de paleta de comandos.

La superficie incluida de la Capa 6 consta de las cinco reexportaciones de
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` — y
nada más:

    Model, AppMessage, run, run_async          el bucle Elm anterior
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Hoy en día, una aplicación multipantalla es un único `Model` cuyo estado
mantiene la pantalla actual, con `handle_event` ramificando sobre ella.
:::

### Zonas de accesibilidad {#accessibility-zones}

`write_semantic_zone` toma el ESCRITOR de escape y una zona — dos
argumentos, no un fotograma y un área — y las zonas son zonas de shell
OSC 133. No existen `Heading` ni `ListItem`; lo más cercano es
`Region { role, label }`, que la declaración marca como extensión futura.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // extensión futura
    | Live { politeness: Politeness };        // futuro: regiones vivas

type Politeness is Off | Polite | Assertive;
```

La superficie — `core/term/app/accessibility.vr` escribe el receptor como
`&mut (dyn EscapeWriter)`:

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Los atajos con nombre, en el mismo archivo:
mark_prompt_start(writer)     mark_command_input(writer)
```

La capa de renderizado emite marcadores OSC 133 conformes al estándar que
pueden consumir shells, multiplexores de terminal y lectores de pantalla.

---

## Modismos transversales {#cross-cutting-idioms}

### Renderizado diferencial {#differential-rendering}

`Terminal.draw(|f| ...)` construye un nuevo `Frame`, calcula la diferencia
respecto al fotograma anterior y emite únicamente las celdas modificadas.
Permite animaciones fluidas sin parpadeo.

### Composición de estilos {#style-composition}

Los estilos son aditivos — `Style.new().fg(Color.Red).bold()` construye de
forma incremental. `Style.reset()` lo limpia todo.

### Disposición adaptable {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Véase también {#see-also}

- **[Primeros pasos → recorrido](/es/docs/getting-started/tour)** — ejemplo rápido de TUI.
- **[async → flujos](/es/docs/stdlib/async)** — flujos de eventos.
- **[sys → terminal en crudo](/es/docs/stdlib/sys)** — termios / kqueue de plataforma.
