---
sidebar_position: 4
title: term
description: "Framework TUI de siete capas — E/S de terminal sin procesar, eventos ANSI, color y estilos adaptativos, renderizado con doble búfer, disposición por restricciones/flex/cuadrícula, 19 widgets y entorno de ejecución con arquitectura Elm."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en core-tests/term: raw/capabilities y app/accessibility son complete, app/command es stable, y raw/{clipboard, cursor, escape, mod}, todos los submódulos de style/*, todos los submódulos de event/* (keys, mouse, parser, source, stream, types), todos los submódulos de layout/*, todos los submódulos de render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} y todas las suites de widgets (incluidos canvas y widget/protocol) cuentan con cobertura parcial en el intérprete; la E/S de backends TTY/SO (termios, wincon, screen) y la paridad AOT nativa se rastrean por separado."
locale: "es"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/es/docs/stdlib/term"
---

# `core.term` — Framework de terminal / TUI {#core-term-terminal-tui-framework}

`core.term` es el subsistema de terminal y TUI de siete capas de Verum (**Anillo 5 — domain** en `core/rings.toml`). Cada capa es autocontenida y expone protocolos consumidos por la capa superior, de modo que puede descender hasta el modo sin procesar de la Capa 0 para una herramienta CLI o construir una aplicación interactiva completa sobre la Capa 6.

```text
Capa 6  Framework de aplicación  Model, run, run_async, Command, Subscription, avisos interactivos, zonas OSC 133
Capa 5  Biblioteca de widgets    19 widgets (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Capa 4  Motor de disposición     Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Capa 3  Motor de renderizado     Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Capa 2  Estilo y color           Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Capa 1  Sistema de eventos       Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Capa 0  E/S de terminal en bruto RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Elegir una capa de `core.term` {#choosing-a-term-layer}

| Objetivo | Comenzar en | Tipos principales |
| --- | --- | --- |
| Aplicación TUI interactiva completa con bucle de estado al estilo Elm | Capa 6 (`core.term.app`) + Capa 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Cálculo de disposición fuera de pantalla, búferes de celdas y pruebas de diferencias | Capa 4 (`core.term.layout`) + Capa 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Salida CLI con estilo, temas y adaptación perceptual de color | Capa 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Secuencias de escape ANSI de bajo nivel, modo TTY sin procesar o análisis de entrada personalizado | Capa 0 (`core.term.raw`) + Capa 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Inicio rápido {#quick-start}

Divida un rectángulo de disposición, estilice un atributo de celda y escriba texto en un `Buffer` fuera de pantalla sin requerir un TTY activo:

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

## Capa 0 — Terminal sin procesar (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` es un protocolo que extiende `Read + Write`, implementado por `PosixTerminal` (Linux/macOS) y `WindowsTerminal` (Windows). `Terminal.backend_mut()` toma prestado en exclusiva el backend activo.

- En Windows, construir `WindowsTerminal` consulta los modos de consola de stdin/stdout y devuelve `StreamError` si cualquiera de los manejadores está redirigido; las escrituras en búfer se reanudan en el primer byte no confirmado tras un vaciado parcial.
- En Linux y macOS, `core.term.raw.get_terminal_size(fd)` lee la cuadrícula de la ventana (devolviendo `Maybe.None` si las dimensiones en píxeles son cero y `StreamError` cuando no está soportado).
- `core.term.raw.screen.query_cursor_position(fd)` envía DSR y devuelve coordenadas `(row, column)` basadas en cero (requiere modo sin procesar; devuelve `InvalidData` ante respuestas mal formadas o expira tras 100 ms).
- `core.term.raw.query_background_color(fd)` envía OSC 11 y devuelve `Maybe<QueryRgb>` (campos de 8 bits `r`, `g`, `b`) bajo el mismo plazo límite, aceptando terminadores BEL o ST.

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
    | All            // pantalla completa           (CSI 2 J)
    | Purge          // pantalla + desplazamiento   (CSI 3 J)
    | AfterCursor    // del cursor al final         (CSI 0 J)
    | BeforeCursor   // del inicio al cursor        (CSI 1 J)
    | CurrentLine    // línea actual                (CSI 2 K)
    | UntilNewLine;  // del cursor al fin de línea  (CSI 0 K)
```

| Protocolo | Operaciones principales |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Cada configurador de modo en `RawTerminal` recibe un único parámetro `Bool` en lugar de pares separados de activación/desactivación. `EscapeWriter` recibe cargas útiles en propiedad `Text`/`List<Int>` para que los backends puedan almacenar secuencias en búfer de forma segura.

---

## Capa 1 — Eventos (`core.term.event`) {#layer-1-events-core-term-event}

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
// Métodos: r.columns() -> Int, r.rows() -> Int
```

### Análisis y flujo de eventos {#parsing-and-streaming-events}

`InputParser` es un analizador DFA con estado ANSI/UTF-8. Alimente bytes sin procesar con `feed(&mut self, data: &[Byte]) -> Int` (que devuelve el recuento de eventos recién reconocidos) y extraiga los eventos mediante `next_event(&mut self) -> Maybe<Event>`:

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

- **`EventStream`**: origen síncrono (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`**: origen asíncrono (`AsyncEventStream.stdin()`, `next()`).

---

## Capa 2 — Estilo y color (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- El análisis hexadecimal reside en `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (además de la función auxiliar `core.term.style.color_utils.hex(h: Text) -> Color`).
- La adaptación perceptual del color usa `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` y `gradient`.

### Campo de bits `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` es un registro de campo de bits `UInt16` con constantes SGR en `MAYÚSCULAS` y operaciones de conjuntos (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`):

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

### `Style` y `Theme` {#style-and-theme}

`Style` rastrea tanto `add_modifier` como `sub_modifier` para que los parches de estilo puedan activar y desactivar atributos:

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

Use `Theme.dark()`, `Theme.light()` o `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Capa 3 — Renderizado (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` almacena celdas de terminal con seguimiento de continuación de grafemas de doble ancho. Fusionar búferes preserva tanto la celda inicial como la de continuación cuando caben dentro del rectángulo de destino:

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

- `Buffer.set_string` escribe automáticamente grafemas multicolumna y celdas de continuación y devuelve la columna siguiente. Compruebe `in_bounds(x, y)` antes de indexar coordenadas no confiables.
- `Frame` expone `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` y `set_cursor(x, y)`.
- `Viewport` selecciona `Fullscreen`, `Inline { height }` o `Fixed { area }`. `Terminal.new()` abre el terminal y `draw` calcula las diferencias entre el nuevo fotograma y el búfer frontal envueltas en salida sincronizada (Modo 2026: `begin_sync()` / `end_sync()`).

---

## Capa 4 — Disposición (`core.term.layout`) {#layer-4-layout-core-term-layout}

Tres motores de disposición complementarios operan sobre `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`):

| Motor | Tipos y constructores | Caso de uso |
| --- | --- | --- |
| Solucionador de restricciones | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | Cabecera/cuerpo/pie clásicos y divisiones proporcionales |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Ajuste de línea y alineación CSS Flexbox Nivel 1 |
| Cuadrícula | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Paneles bidimensionales y disposiciones multipanel |

Atajos reexportados desde `core.term`: `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Capa 5 — Widgets (`core.term.widget`) {#layer-5-widgets-core-term-widget}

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

Observe que `Widget.render` toma prestado `&self`, mientras que `StatefulWidget.render` consume `self` y escribe en `&mut Buffer` junto con `&mut Self.State`. Dentro de `Model.view(&self, frame: &mut Frame)`, llame a `frame.render_widget(&widget, area)` para widgets sin estado y a `frame.render_stateful_widget(widget, area, &mut state)` para widgets con estado (o tome prestada la cuadrícula de celdas subyacente mediante `frame.buffer_mut()` al invocar funciones auxiliares de renderizado personalizadas como `TermSplit.render_divider`).

### Los 19 widgets integrados {#all-19-built-in-widgets}

Las 19 estructuras de widgets y sus tipos de estado se reexportan tanto desde `core.term.widget` como desde `core.term` (con cuatro alias cortos: `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split`; los nombres completos `TextSpan`, `TableRow` y `TermGauge` residen en sus submódulos hoja, y los enumerados complementarios como `CanvasMode` residen en `core.term.widget`):

| Widget | Tipo de estado | Constructores clave y notas |
| --- | --- | --- |
| `Block` | Sin estado | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Sin estado | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))`; líneas construidas con `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` con selección cursor/ancla e historial de deshacer/rehacer |
| `TextArea` | `TextAreaState` | Editor multilínea: `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` con `handle_key`, deshacer/rehacer, copiar/cortar/pegar |
| `Dropdown<T>` | `DropdownState` | Selector con búsqueda: `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` con `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Disposición redimensionable de dos paneles: `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Sin estado | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Sin estado | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Sin estado | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Sin estado | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Sin estado | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` sobre `List<TreeItem<T>>` con expansión/selección basada en rutas |
| `Menu` | `MenuState` | Menú vertical con `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (o `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Sin estado | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Desambiguación de nombres: TextSpan frente a Span"}
En `core.term.widget.paragraph`, el tipo de tramo con estilo en línea se llama `TextSpan` (reexportado como `Span` por `core.term.widget` y `core.term`). Dado que `core.tracing.data.Span` comparte el nombre corto `Span`, prefiera importar `TextSpan` desde `core.term.widget.paragraph` al combinar código TUI con módulos de trazado.
:::

---

## Capa 6 — Framework de aplicación (`core.term.app`) {#layer-6-application-framework-core-term-app}

La Capa 6 implementa The Elm Architecture (TEA): `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, avisos interactivos y marcadores de accesibilidad OSC 133.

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

- **Constructores de comandos** (funciones libres en `core.term.app`): `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Constructores de suscripciones** (funciones libres en `core.term.app`, con alias donde los nombres colisionan con `Command`): `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Puntos de entrada**:
  - `run<M: Model>(model: M) -> IoResult<()>` — entrada síncrona que ejecuta el bucle cooperativo de sondeo (cola `AppPlan` sondeada con `noop_context()` + `EventStream` síncrono).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — envoltorio `async fn` que delega en el mismo bucle síncrono de sondeo (actualmente bloquea el hilo llamador sin ceder el control a un ejecutor externo).

### Ejemplo completo de contador {#complete-counter-example}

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
    // Entrada síncrona; dentro de una `fn main` asíncrona utilice `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Avisos interactivos (sin TUI) {#interactive-prompts-non-tui}

Los avisos síncronos en `core.term.app` leen eventos de teclado desde stdin (Arriba/Abajo o `k`/`j` recorren las opciones; Espacio alterna en `multi_select`; Intro acepta; Escape cancela devolviendo `Maybe.None` o una lista vacía; las opciones vacías retornan de inmediato sin abrir el terminal):

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` define una familia independiente con nombres superpuestos y sin envoltorio `IoResult` — importe solo una familia en un mismo ámbito.

:::note{title="Aplicaciones multipantalla"}
`core.term.app` no incluye un enrutador de pantallas dedicado ni un widget de paleta de comandos; represente la navegación multipantalla como un tipo suma en el estado de su `Model` y conmute sobre él dentro de `update`, `view` y `handle_event`.
:::

### Zonas semánticas OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` reexporta `SemanticZone`, `Politeness` y `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Cuatro marcadores de conveniencia residen en `core.term.app.accessibility`:

| Auxiliar | Secuencia OSC 133 | Significado |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Inicio del indicador de entrada (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Inicio de la entrada de comando (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Inicio de la salida de comando (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Finalización del comando (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` también define `Region { role: Text, label: Text }` y `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — portapapeles OSC 52, los 12 emisores de secuencias ANSI de cursor, constantes de escape y tipos de terminal sin procesar |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — protocolo `Model` de Elm, `AppMessage`, diálogos interactivos y suscripciones |
| `core.term.widget` (todos los widgets más `protocol`: `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Adaptadores de E/S TTY/WinCon de plataforma — requieren entornos de prueba de terminal interactivos |

## Véase también {#see-also}

- [Visión general y mapa de lectura de TUI](/es/docs/stdlib/term/overview) — guía completa multipágina, conceptos, recetas y referencias de API.
- [Referencia de API — Framework de aplicación](/es/docs/stdlib/term/reference/api-app)
- [Referencia de API — Widgets](/es/docs/stdlib/term/reference/api-widgets)
- [Comparación con otros frameworks TUI](/es/docs/stdlib/term/comparisons)
- [`core.async`](/es/docs/stdlib/async) — flujos asíncronos y temporizadores que respaldan `Command` y `Subscription`.
- [`core.sys`](/es/docs/stdlib/sys) — interfaces de plataforma termios / WinCon por debajo de la Capa 0.
