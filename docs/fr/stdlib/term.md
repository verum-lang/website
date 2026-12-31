---
sidebar_position: 4
title: term
description: "Framework TUI en sept couches — E/S brutes de terminal, événements ANSI, couleurs et styles adaptatifs, rendu à double tampon, mise en page par contraintes/flex/grille, 19 widgets et runtime d'architecture Elm."
status: partial
status_detail: "Les tests de conformité sous l’interpréteur réussissent sur core-tests/term : raw/capabilities et app/accessibility sont complete, app/command est stable, et raw/{clipboard, cursor, escape, mod}, tous les sous-modules style/*, tous les sous-modules event/* (keys, mouse, parser, source, stream, types), tous les sous-modules layout/*, tous les sous-modules render/* (backend, buffer, cell, diff, frame, graphics, viewport), app/{app, prompt, subscription} ainsi que toutes les suites de widgets (y compris canvas et widget/protocol) disposent d’une couverture partielle sous l’interpréteur ; les E/S de backend TTY/OS (termios, wincon, screen) et la parité AOT native sont suivies séparément."
locale: "fr"
canonicalId: "stdlib/term"
canonicalSha256: "a5b1e0b0ad2939b2"
slug: "/fr/docs/stdlib/term"
---

# `core.term` — Framework Terminal / TUI {#core-term-terminal-tui-framework}

`core.term` est le sous-système terminal et TUI en sept couches de Verum (**Anneau 5 — domain** dans `core/rings.toml`). Chaque couche est autonome et expose des protocoles consommés par la couche supérieure, vous permettant de descendre au mode brut de la Couche 0 pour un outil CLI ou de bâtir une application interactive complète sur la Couche 6.

```text
Couche 6  Framework applicatif    Model, run, run_async, Command, Subscription, invites, zones OSC 133
Couche 5  Bibliothèque de widgets 19 widgets (Block, Paragraph, SelectableList, Table, TextArea, Dropdown, Split, ...)
Couche 4  Moteur de mise en page  Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Couche 3  Moteur de rendu         Cell, Buffer, Frame, flush_diff, Viewport, Terminal
Couche 2  Style et couleur        Color, Rgb, Hsl, Lab, Style, Theme, Modifier, ColorProfile
Couche 1  Système d’événements    Event, KeyEvent, MouseEvent, ResizeEvent, InputParser, EventStream
Couche 0  E/S brutes du terminal  RawTerminal, TerminalMode, TerminalSize, EscapeWriter, TermCapabilities
```

## Choisir une couche de `core.term` {#choosing-a-term-layer}

| Objectif | Commencer à | Types clés |
| --- | --- | --- |
| Application TUI interactive complète avec boucle d’état de style Elm | Couche 6 (`core.term.app`) + Couche 5 (`core.term.widget`) | `Model`, `run`, `Command`, `Subscription`, `Block`, `Table`, `TextArea` |
| Calcul de mise en page hors écran, tampons de cellules et tests de diff | Couche 4 (`core.term.layout`) + Couche 3 (`core.term.render`) | `Rect`, `TermLayout`, `FlexLayout`, `GridLayout`, `Buffer`, `flush_diff` |
| Sortie CLI stylée, thèmes et adaptation perceptuelle des couleurs | Couche 2 (`core.term.style`) | `Color`, `Rgb`, `Style`, `Modifier`, `Theme`, `ColorProfile` |
| Séquences d’échappement ANSI bas niveau, mode TTY brut ou analyse d’entrée personnalisée | Couche 0 (`core.term.raw`) + Couche 1 (`core.term.event`) | `RawTerminal`, `EscapeWriter`, `InputParser`, `Event` |

## Démarrage rapide {#quick-start}

Découpez un rectangle de mise en page, appliquez un style à un attribut de cellule et écrivez du texte dans un `Buffer` hors écran sans nécessiter de TTY actif :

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

## Couche 0 — Terminal brut (`core.term.raw`) {#layer-0-raw-terminal-core-term-raw}

`RawTerminal` est un protocole étendant `Read + Write`, implémenté par `PosixTerminal` (Linux/macOS) et `WindowsTerminal` (Windows). `Terminal.backend_mut()` emprunte exclusivement le backend actif.

- Sous Windows, la construction de `WindowsTerminal` interroge les modes de console stdin/stdout et renvoie `StreamError` si l’un des handles est redirigé ; les écritures en tampon reprennent au premier octet non acquitté après un vidage partiel.
- Sous Linux et macOS, `core.term.raw.get_terminal_size(fd)` lit la grille de la fenêtre (renvoyant `Maybe.None` pour des dimensions en pixels nulles et `StreamError` lorsque non pris en charge).
- `core.term.raw.screen.query_cursor_position(fd)` envoie DSR et renvoie des coordonnées `(row, column)` indexées à partir de zéro (requiert le mode brut ; renvoie `InvalidData` sur des réponses mal formées ou expire après 100 ms).
- `core.term.raw.query_background_color(fd)` envoie OSC 11 et renvoie `Maybe<QueryRgb>` (champs `r`, `g`, `b` sur 8 bits) sous la même échéance, en acceptant les terminateurs BEL ou ST.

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
    | All            // écran entier                  (CSI 2 J)
    | Purge          // écran + historique de défil.  (CSI 3 J)
    | AfterCursor    // du curseur jusqu'à la fin     (CSI 0 J)
    | BeforeCursor   // du début jusqu'au curseur     (CSI 1 J)
    | CurrentLine    // ligne courante                (CSI 2 K)
    | UntilNewLine;  // du curseur à la fin de ligne  (CSI 0 K)
```

| Protocole | Opérations clés |
| --- | --- |
| `RawTerminal` | `enable_raw_mode()`, `disable_raw_mode()`, `enter_alternate_screen()`, `leave_alternate_screen()`, `size() -> IoResult<TerminalSize>`, `is_tty() -> Bool`, `set_mouse_capture(Bool)`, `set_focus_events(Bool)`, `set_bracketed_paste(Bool)`, `set_cursor_visible(Bool)`, `set_cursor_shape(CursorShape)` |
| `EscapeWriter` | `write_sequence(Text)`, `write_csi(List<Int>, Byte)`, `write_osc(Int, Text)`, `write_dcs(Text)`, `move_to(Int, Int)`, `clear(ClearMode)`, `begin_sync()`, `end_sync()` |

Chaque modificateur de mode sur `RawTerminal` prend un unique paramètre `Bool` plutôt que des paires activer/désactiver distinctes. `EscapeWriter` prend des charges utiles `Text`/`List<Int>` possédées afin que les backends puissent mettre les séquences en tampon en toute sécurité.

---

## Couche 1 — Événements (`core.term.event`) {#layer-1-events-core-term-event}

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
// Constantes : Modifiers.NONE, .SHIFT, .CTRL, .ALT, .SUPER, .HYPER, .META
// Méthodes   : m.contains(flag) -> Bool, m.is_empty() -> Bool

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
// Méthodes : r.columns() -> Int, r.rows() -> Int
```

### Analyse et diffusion en continu des événements {#parsing-and-streaming-events}

`InputParser` est un analyseur AFD ANSI/UTF-8 à état. Alimentez-le en octets bruts avec `feed(&mut self, data: &[Byte]) -> Int` (renvoyant le nombre de nouveaux événements reconnus) et videz les événements via `next_event(&mut self) -> Maybe<Event>` :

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

- **`EventStream`** : source synchrone (`EventStream.stdin()`, `read()`, `try_read()`, `poll(...)`, `drain_pending()`, `reset()`).
- **`AsyncEventStream`** : source asynchrone (`AsyncEventStream.stdin()`, `next()`).

---

## Couche 2 — Style et couleur (`core.term.style`) {#layer-2-style-color-core-term-style}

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

- L’analyse hexadécimale vit sur `Rgb.from_hex(hex: &Text) -> Maybe<Rgb>` (plus la fonction utilitaire `core.term.style.color_utils.hex(h: Text) -> Color`).
- L’adaptation perceptuelle des couleurs utilise `Rgb.to_lab()`, `Rgb.to_hsl()`, `Hsl.to_rgb()`, `adapt_color(color, profile)`, `darken`, `lighten`, `lerp_color` et `gradient`.

### Champ de bits `Modifier` (`core.term.style.modifier`) {#modifier-bitfield-core-term-style-modifier}

`Modifier` est un enregistrement de champ de bits `UInt16` doté de constantes SGR en `MAJUSCULES` et d’opérations ensemblistes (`union`, `intersection`, `difference`, `symmetric_difference`, `contains`, `is_empty`, `insert`, `remove`) :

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

### `Style` et `Theme` {#style-and-theme}

`Style` suit à la fois `add_modifier` et `sub_modifier` afin que les correctifs de style puissent à la fois activer et effacer des attributs :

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

Utilisez `Theme.dark()`, `Theme.light()` ou `Theme.auto_detect(bg_color: Maybe<Rgb>)`.

---

## Couche 3 — Rendu (`core.term.render`) {#layer-3-rendering-core-term-render}

`Buffer` stocke des cellules de terminal avec suivi de continuation des graphèmes double largeur. La fusion de tampons préserve à la fois les cellules principales et de continuation lorsqu’elles tiennent dans le rectangle cible :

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

- `Buffer.set_string` écrit automatiquement les graphèmes multi-colonnes et les cellules de continuation et renvoie la colonne suivante. Vérifiez `in_bounds(x, y)` avant d’indexer des coordonnées non fiables.
- `Frame` expose `size() -> Rect`, `width()`, `height()`, `render_widget(&mut self, widget: &(dyn Widget), area: Rect)`, `render_stateful_widget<W: StatefulWidget>(&mut self, widget: W, area: Rect, state: &mut W.State)`, `buffer_mut(&mut self) -> &mut Buffer` et `set_cursor(x, y)`.
- `Viewport` sélectionne `Fullscreen`, `Inline { height }` ou `Fixed { area }`. `Terminal.new()` ouvre le terminal et `draw` calcule le différentiel entre la nouvelle image et le tampon frontal, encadré par une sortie synchronisée (Mode 2026 : `begin_sync()` / `end_sync()`).

---

## Couche 4 — Mise en page (`core.term.layout`) {#layer-4-layout-core-term-layout}

Trois moteurs de mise en page complémentaires opèrent sur `Rect` (`Rect.new(x, y, width, height)`, `width()`, `height()`, `area()`, `inner(margin)`, `centered(w, h)`, `split_horizontal(at)`, `split_vertical(at)`) :

| Moteur | Types et constructeurs | Cas d’usage |
| --- | --- | --- |
| Solveur de contraintes | `TermLayout.{horizontal, vertical}`, `LayoutConstraint` (`Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill(weight)`), `Direction`, `Flex`, `Margin` | En-tête/corps/pied de page classiques et découpages proportionnels |
| Flexbox | `FlexLayout.{row, column}`, `.wrap`, `.justify`, `.align_items`, `.align_content`, `.gap`, `.compute` | Retour à la ligne et alignement CSS Flexbox Niveau 1 |
| Grille | `GridLayout.new(columns, rows)`, `GridTrack` (`Fixed`, `Fr`, `MinMax`, `Auto`), `.column_gap`, `.row_gap`, `.gap`, `.compute(&area)` -> `List<List<Rect>>` | Tableaux de bord bidimensionnels et mises en page multi-volets |

Raccourcis réexportés depuis `core.term` : `header_body_footer`, `sidebar_main`, `centered`, `equal_columns`, `equal_rows`.

---

## Couche 5 — Widgets (`core.term.widget`) {#layer-5-widgets-core-term-widget}

### Protocoles {#protocols}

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

Notez que `Widget.render` emprunte `&self` tandis que `StatefulWidget.render` consomme `self` et écrit dans `&mut Buffer` aux côtés de `&mut Self.State`. Dans `Model.view(&self, frame: &mut Frame)`, appelez `frame.render_widget(&widget, area)` pour les widgets sans état et `frame.render_stateful_widget(widget, area, &mut state)` pour les widgets à état (ou empruntez la grille de cellules sous-jacente via `frame.buffer_mut()` lors de l’appel à des auxiliaires de rendu personnalisés tels que `TermSplit.render_divider`).

### Les 19 widgets intégrés {#all-19-built-in-widgets}

Les 19 structures de widgets et leurs types d’état sont réexportés à la fois depuis `core.term.widget` et `core.term` (avec quatre alias courts : `TextSpan as Span`, `TableRow as Row`, `TermGauge as Gauge`, `TermSplit as Split` ; les noms complets `TextSpan`, `TableRow`, `TermGauge` résident dans leurs sous-modules feuilles, et les énumérations associées telles que `CanvasMode` résident dans `core.term.widget`) :

| Widget | Type d’état | Constructeurs clés et remarques |
| --- | --- | --- |
| `Block` | Sans état | `Block.new().title(Text).title_alignment(Alignment).borders(Borders.ALL).border_type(BorderType.Rounded).border_style(Style).padding(Margin)` |
| `Paragraph` | Sans état | `Paragraph.new().text(List<Line>).block(Block).alignment(Alignment).wrap(Wrap.WordWrap).scroll((x, y))` ; lignes construites avec `Line.raw(Text)` / `Line.styled(Text, Style)` / `Line.from(List<TextSpan>)` |
| `SelectableList` | `ListState` | `SelectableList.new(items).block(Block).highlight_style(Style).highlight_symbol(">> ")` |
| `Table` | `TableState` | `Table.new(rows, widths).header(TableRow).footer(TableRow).column_spacing(Int).highlight_style(Style).highlight_spacing(HighlightSpacing)` |
| `TextInput` | `TextInputState` | `TextInput.new().placeholder(Text).mask('*')` avec sélection curseur/ancre et historique annuler/rétablir |
| `TextArea` | `TextAreaState` | Éditeur multi-lignes : `TextArea.new().block(Block).line_numbers(true).wrap(WrapMode.WordWrap).tab_width(4)` avec `handle_key`, annuler/rétablir, copier/couper/coller |
| `Dropdown<T>` | `DropdownState` | Sélecteur avec recherche : `Dropdown.new(items, label_fn).placeholder(Text).searchable(true).max_visible(8)` avec `DropdownState.handle_key(&dropdown, ke)` |
| `Split` (`TermSplit`) | `SplitState` | Mise en page redimensionnable à deux volets : `Split.horizontal()` / `Split.vertical()`, `.min_first(n).min_second(n).show_divider(true)`, `.layout(area, &state)` -> `(first, divider, second)`, `.render_divider(area, buf, &state)` |
| `Gauge` (`TermGauge`) | Sans état | `TermGauge.new().ratio(0.72).label_text("72%").gauge_style(Style)` |
| `Tabs` | Sans état | `Tabs.new(titles).select(index).divider("\|")` |
| `Scrollbar` | `ScrollbarState` | `Scrollbar.vertical()` / `Scrollbar.horizontal()`, `.thumb_style(Style).no_arrows()` |
| `Canvas` | Sans état | `Canvas.new().mode(CanvasMode.Block).x_bounds(x0, x1).y_bounds(y0, y1).paint(shape)` |
| `Sparkline` | Sans état | `Sparkline.new(values).max(100.0).style(Style)` |
| `BarChart` | Sans état | `BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])]).bar_width(3).bar_gap(1)` |
| `Tree` | `TreeState` | `Tree.new(items)` sur `List<TreeItem<T>>` avec déploiement/sélection par chemin |
| `Menu` | `MenuState` | Menu vertical avec `MenuItem.new(label).shortcut(text)`, `MenuItem.separator()`, `.submenu(...)` |
| `Dialog` | `DialogState` | `Dialog.new(body).title(title).buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")]).width_percent(40)` |
| `Spinner` | `SpinnerState` | `Spinner.dots()` (ou `Spinner.new(SpinnerFrames.dots())`), `.label_text(text).style(Style)` |
| `Notification` | Sans état | `Notification.info(msg)` / `.warning(msg)` / `.error(msg)` / `.success(msg)`, `.title(t).width(40)` |

:::note{title="Désambiguïsation de nom : TextSpan vs Span"}
Dans `core.term.widget.paragraph`, le type de segment stylé en ligne se nomme `TextSpan` (réexporté en tant que `Span` par `core.term.widget` et `core.term`). Comme `core.tracing.data.Span` partage le nom court `Span`, préférez monter `TextSpan` depuis `core.term.widget.paragraph` lorsque vous combinez du code TUI avec les modules de traçage.
:::

---

## Couche 6 — Framework applicatif (`core.term.app`) {#layer-6-application-framework-core-term-app}

La Couche 6 implémente The Elm Architecture (TEA) : `Model`, `Command<Msg>`, `Subscription<Msg>`, `run` / `run_async`, invites interactives et marqueurs d’accessibilité OSC 133.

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

- **Constructeurs de commandes** (fonctions libres dans `core.term.app`) : `none()`, `perform(f)`, `task(fut)`, `batch(cmds)`, `sequence(cmds)`, `tick(delay, f)`, `quit()`.
- **Constructeurs d’abonnements** (fonctions libres dans `core.term.app`, munies d’alias lorsque les noms entrent en collision avec `Command`) : `sub_none()`, `interval(period, f)`, `every(period, f)`, `once(delay, f)`, `sub_from_stream(stream)`, `sub_batch(subs)`.
- **Points d’entrée** :
  - `run<M: Model>(model: M) -> IoResult<()>` — point d’entrée synchrone exécutant la boucle de scrutation coopérative (file `AppPlan` scrutée avec `noop_context()` + `EventStream` synchrone).
  - `run_async<M: Model>(model: M) -> IoResult<()>` — enveloppe `async fn` déléguant à la même boucle de scrutation synchrone (bloque actuellement le thread appelant sans céder la main à un exécuteur externe).

### Exemple complet de compteur {#complete-counter-example}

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
    // Entrée synchrone ; dans une fonction async main utilisez `run_async(Counter { count: 0 }).await`.
    run(Counter { count: 0 })
}
```

### Invites interactives (hors TUI) {#interactive-prompts-non-tui}

Les invites synchrones dans `core.term.app` lisent les événements clavier depuis stdin (Haut/Bas ou `k`/`j` font défiler les options ; Espace bascule dans `multi_select` ; Entrée valide ; Échap annule vers `Maybe.None` ou une liste vide ; des options vides reviennent immédiatement sans ouvrir le terminal) :

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

// confirm(message: Text)                         -> IoResult<Bool>
// select(message: Text, options: &List<Text>)    -> IoResult<Maybe<Int>>
// multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
// input(message: Text)                           -> IoResult<Text>
// password(message: Text)                        -> IoResult<Text>
```

`core.shell.interactive` définit une famille distincte avec des noms qui se chevauchent et sans enveloppe `IoResult` — ne montez qu’une seule famille dans une même portée.

:::note{title="Applications multi-écrans"}
`core.term.app` ne fournit pas de routeur d’écrans ni de widget de palette de commandes dédié ; représentez la navigation multi-écrans par un type somme dans l’état de votre `Model` et aiguillez dessus dans `update`, `view` et `handle_event`.
:::

### Zones sémantiques OSC 133 (`core.term.app.accessibility`) {#osc-133-semantic-zones-core-term-app-accessibility}

`core.term.app` réexporte `SemanticZone`, `Politeness` et `write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>`. Quatre marqueurs utilitaires vivent dans `core.term.app.accessibility` :

| Fonction auxiliaire | Séquence OSC 133 | Signification |
| --- | --- | --- |
| `mark_prompt_start(writer)` | `OSC 133;A` | Début de l’invite (`SemanticZone.Prompt`) |
| `mark_command_input(writer)` | `OSC 133;B` | Début de la saisie de commande (`SemanticZone.CommandInput`) |
| `mark_command_output(writer)` | `OSC 133;C` | Début de la sortie de commande (`SemanticZone.CommandOutput`) |
| `mark_command_end(writer, exit_code)` | `OSC 133;D;<code>` | Fin de la commande (`SemanticZone.CommandEnd { exit_code }`) |

`SemanticZone` définit également `Region { role: Text, label: Text }` et `Live { politeness: Politeness }` (`Off`, `Polite`, `Assertive`).

---

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.term.raw.capabilities` | **complete** | [core-tests/term/raw/capabilities](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw/capabilities) |
| `core.term.app.accessibility` | **complete** | [core-tests/term/app/accessibility](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/accessibility) |
| `core.term.app.command` | **stable** | [core-tests/term/app/command](https://github.com/verum-lang/verum/tree/main/core-tests/term/app/command) |
| `core.term.raw.{clipboard, cursor, escape, mod}` | **partial** | [core-tests/term/raw](https://github.com/verum-lang/verum/tree/main/core-tests/term/raw) — presse-papiers OSC 52, les 12 émetteurs de séquences ANSI de curseur, constantes d’échappement et types de terminal brut |
| `core.term.event` (`keys`, `mouse`, `parser`, `source`, `stream`, `types`) | **partial** | [core-tests/term/event](https://github.com/verum-lang/verum/tree/main/core-tests/term/event) |
| `core.term.style` (`color`, `color_utils`, `convert`, `hyperlink`, `modifier`, `profile`, `style`, `text_builder`, `theme`) | **partial** | [core-tests/term/style](https://github.com/verum-lang/verum/tree/main/core-tests/term/style) |
| `core.term.layout` (`constraint`, `rect`, `flex`, `grid`, `responsive`, `shortcuts`) | **partial** | [core-tests/term/layout](https://github.com/verum-lang/verum/tree/main/core-tests/term/layout) |
| `core.term.render` (`backend`, `buffer`, `cell`, `diff`, `frame`, `graphics`, `viewport`) | **partial** | [core-tests/term/render](https://github.com/verum-lang/verum/tree/main/core-tests/term/render) |
| `core.term.app.{app, prompt, subscription}` | **partial** | [core-tests/term/app](https://github.com/verum-lang/verum/tree/main/core-tests/term/app) — protocole Elm `Model`, `AppMessage`, invites et abonnements |
| `core.term.widget` (tous les widgets plus `protocol` : `barchart`, `block`, `canvas`, `dialog`, `dropdown`, `gauge`, `input`, `list`, `menu`, `notification`, `paragraph`, `protocol`, `scrollbar`, `sparkline`, `spinner`, `split`, `table`, `tabs`, `textarea`, `tree`) | **partial** | [core-tests/term/widget](https://github.com/verum-lang/verum/tree/main/core-tests/term/widget) |
| `core.term.raw.{screen, termios, wincon}` | **unverified** | Adaptateurs d’E/S TTY/WinCon de plateforme — nécessitent des montages de terminal interactifs |

## Voir aussi {#see-also}

- [Aperçu TUI et carte de lecture](/fr/docs/stdlib/term/overview) — guide complet multi-pages, concepts, recettes et références d’API.
- [Référence d’API — Framework applicatif](/fr/docs/stdlib/term/reference/api-app)
- [Référence d’API — Widgets](/fr/docs/stdlib/term/reference/api-widgets)
- [Comparaison avec d’autres frameworks TUI](/fr/docs/stdlib/term/comparisons)
- [`core.async`](/fr/docs/stdlib/async) — flux asynchrones et temporisateurs sous-tendant `Command` et `Subscription`.
- [`core.sys`](/fr/docs/stdlib/sys) — interfaces termios / WinCon de plateforme sous la Couche 0.
