---
sidebar_position: 4
title: term
description: "Framework TUI en 7 couches — E/S brutes, événements, style, rendu, mise en page, widgets, application."
status: partial
locale: "fr"
canonicalId: "stdlib/term"
canonicalSha256: "83f294eaf5b02fe2"
slug: "/fr/docs/stdlib/term"
---

# `core.term` — Framework Terminal / TUI {#core-term-terminal-tui-framework}

Un framework TUI en sept couches. Chaque couche est autonome ; les couches
supérieures sont optionnelles, de sorte que vous pouvez descendre en mode brut
lorsque vous en avez besoin.

```
Couche 6  Framework applicatif    Model, run, Command, Subscription, invites, zones OSC 133
Couche 5  Bibliothèque de widgets Block, Paragraph, List, Table, Chart, Tree, Menu, Dialog, Spinner
Couche 4  Moteur de mise en page  Rect, LayoutConstraint, TermLayout, Flex, FlexLayout, GridLayout
Couche 3  Moteur de rendu         Cell, Buffer, Frame, DiffRender, Viewport, Terminal
Couche 2  Style et couleur        Color, Rgb, Hsl, Style, Theme, Modifier, ColorProfile
Couche 1  Système d’événements    Event, KeyEvent, MouseEvent, InputParser, EventStream
Couche 0  E/S brutes du terminal  RawTerminal, TerminalMode, TerminalSize, EscapeWriter
```

---

## Couche 0 — terminal brut {#layer-0-raw-terminal}

Utilisez les méthodes de `RawTerminal` pour modifier les modes du terminal. Les
champs de `TerminalMode` sont restreints aux modules de backend au sein de
`core.term.raw`. `TerminalSize` expose la grille de cellules et les dimensions
optionnelles en pixels sous forme de champs publics.

`Terminal.backend_mut()` emprunte exclusivement le backend actif. Sur Linux et
macOS, il retourne une référence `PosixTerminal`. Sur Windows, il retourne une
référence `WindowsTerminal`. Les deux types sont disponibles depuis
`core.term.raw` et `core.term` sur leurs cibles respectives.

Le constructeur Windows lit les modes de console pour l’entrée et la sortie
standard. Il peut échouer avec une `StreamError` si l’un des descripteurs est
redirigé. La sortie est mise en tampon. Si un vidage échoue après une écriture
partielle, réessayer le vidage reprend au premier octet non acquitté.

Sur macOS, `core.term.raw.get_terminal_size(fd)` lit la taille de fenêtre de ce
descripteur. Une dimension en pixels nulle est retournée sous forme de
`Maybe.None`. Un descripteur incapable de rapporter une taille de fenêtre
retourne une `StreamError`.

`core.term.raw.screen.query_cursor_position(fd)` envoie une requête DSR sur
`fd` et retourne des coordonnées `(row, column)` indexées à partir de zéro.
Passez le terminal en mode brut avant de l’appeler. Un rapport complet mal
formé retourne `InvalidData`. Un rapport incomplet expire après 100 ms.

`core.term.raw.query_background_color(fd)` envoie OSC 11 sur la sortie
standard et lit la réponse depuis `fd` sous le même délai maximal. Elle accepte
un terminateur BEL ou ST et retourne `Maybe<QueryRgb>`. Les champs publics
`r`, `g` et `b` contiennent des composantes sur huit bits. Une réponse absente
ou mal formée retourne `Maybe.None`.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Chaque forme est une paire BLINKING/STEADY — il n’existe ni `Block`,
// ni `Line` ni `Underline` nu, et la troisième paire est `Bar`, pas `Line`.
type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

type RawTerminal is { ... };
type EscapeWriter is { ... };

type ClearMode is
    | All            // écran entier              (CSI 2 J)
    | Purge          // écran + historique        (CSI 3 J)
    | AfterCursor    // curseur → fin d’écran     (CSI 0 J)
    | BeforeCursor   // début → curseur           (CSI 1 J)
    | CurrentLine    // la ligne                  (CSI 2 K)
    | UntilNewLine;  // curseur → fin de ligne    (CSI 0 K)

type TermCapabilities is { ... };

// `RawTerminal` est un PROTOCOLE (`core/term/raw/mod.vr:112`, étend
// Read + Write), pas un type que l’on construit. `termios.vr` et `wincon.vr`
// l’implémentent ; vous en obtenez une instance depuis la couche plateforme.
t.enable_raw_mode() -> IoResult<()>          t.disable_raw_mode() -> IoResult<()>
t.enter_alternate_screen() -> IoResult<()>   t.leave_alternate_screen() -> IoResult<()>
t.size() -> IoResult<TerminalSize>           t.is_tty() -> Bool

// UN seul setter par mode, prenant un Bool — pas de paire enable_/disable_.
t.set_mouse_capture(enable: Bool)   -> IoResult<()>
t.set_focus_events(enable: Bool)    -> IoResult<()>
t.set_bracketed_paste(enable: Bool) -> IoResult<()>
t.set_cursor_visible(visible: Bool) -> IoResult<()>
t.set_cursor_shape(shape: CursorShape) -> IoResult<()>

// EscapeWriter étend Write et gère les déplacements du curseur et les séquences de contrôle.
ew.write_sequence(sequence: Text)              -> IoResult<()>
ew.write_csi(params: List<Int>, final_byte: Byte) -> IoResult<()>
ew.write_osc(code: Int, data: Text)            -> IoResult<()>
ew.write_dcs(data: Text)                       -> IoResult<()>
ew.move_to(col: Int, row: Int)                 -> IoResult<()>
ew.clear(mode: ClearMode)                      -> IoResult<()>
ew.begin_sync()                                 ew.end_sync()
```

Le scripteur prend possession d’une séquence complète, de la liste de
paramètres CSI ou de la charge utile OSC et DCS. Un backend peut mettre ces
valeurs en tampon après l’appel. Utilisez `Style` et le `Buffer` de rendu pour
composer les styles à la couche 3.

Utilisez la couche 0 lorsque vous avez besoin d’un contrôle brut ou que vous
ciblez des environnements que les couches supérieures ne prennent pas en
charge.

---

## Couche 1 — événements {#layer-1-events}

```verum
type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained | FocusLost;

// Trois champs, pas quatre — il n’y a pas de `state`.
type KeyEvent is {
    code: KeyCode,
    modifiers: Modifiers,
    kind: KeyEventKind,
};

// La variante des touches de fonction est `Fn`, pas `F` ; la touche Échap est
// `Escape`, pas `Esc` ; et il n’y a pas de `Media(MediaKey)`. `Space` et
// `KeypadBegin` existent bel et bien et manquaient auparavant.
type KeyCode is
    | Char(Char)
    | Fn(Int)                            // F1–F35
    | Backspace | Enter | Tab | BackTab
    | Escape | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause | Menu
    | KeypadBegin                        // pavé numérique 5 avec Verr. Num. désactivé
    | Null;                              // Ctrl+Espace ou octet NUL

type KeyEventKind is Press | Release | Repeat;

// `Modifiers` est un ENREGISTREMENT de bits avec des constantes en MAJUSCULES — il n’y a
// pas de construction `bitflags` dans le langage pour cela.
type Modifiers is { bits: UInt8 };
// Modifiers.SHIFT / .CTRL / .ALT / .SUPER / .HYPER / .META
// m.contains(flag) -> Bool     m.is_empty() -> Bool
type MouseEvent is { kind: MouseEventKind, column: Int, row: Int, modifiers: Modifiers };
type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved | ScrollDown | ScrollUp | ScrollLeft | ScrollRight;
type MouseButton is Left | Right | Middle;
type ResizeEvent is { columns: Int, rows: Int };   // `columns`, pas `cols`

type InputParser is { ... };                      // automate fini ANSI
InputParser.new() -> InputParser
parser.feed(bytes: &[Byte]) -> List<Event>

type EventStream is { ... };
EventStream.new(...)   EventStream.stdin()
stream.read()          // bloquant
stream.try_read()      // non bloquant
stream.poll(...)       stream.drain_pending()      stream.reset()

// `next()` se trouve sur le flux ASYNCHRONE, et il n’y a de `poll_with_timeout`
// sur aucun des deux.
type AsyncEventStream is { ... };
AsyncEventStream.new(...)   AsyncEventStream.stdin()   astream.next()
```

---

## Couche 2 — style et couleur {#layer-2-style-colour}

```verum
// Les 16 couleurs ANSI sont nommées base/Dark, et non base/Light — `DarkRed`
// est la moitié sombre de `Red`, et la famille `Light*` n’existe pas du tout.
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
    | Ansi256(Int)                  // pas `Indexed`, et Int plutôt que UInt8
    | TrueColor(Rgb)                // pas `Rgb(Rgb)`
    | FromHsl(Hsl);                 // pas `Hsl(Hsl)`

type Rgb is { public r: UInt8, public g: UInt8, public b: UInt8 };
type Hsl is { public h: Float, public s: Float, public l: Float };
type Lab is { public l: Float, public a: Float, public b: Float };

// L’analyse vit sur Rgb et retourne Maybe, pas Result — il n’y a ni
// `Color.from_hex` ni `ColorError`.
Rgb.from_hex(hex: &Text) -> Maybe<Rgb>          // "#RRGGBB" ou "RRGGBB"
hex(h: Text) -> Color                            // core.term.style.color_utils
Rgb.to_hsl() -> Hsl              Hsl.to_rgb() -> Rgb
Rgb.to_lab() -> Lab              adapt_color(color: Color, profile: ColorProfile) -> Color

type ColorProfile is NoColor | Base16 | Ansi256 | TrueColor;
// Un profil est passé EN ENTRÉE à `adapt_color` ; rien dans core.term n’en détecte
// un pour vous — il n’existe pas de `detect_color_profile`.
darken(color: Rgb, amount: Float) -> Rgb    lighten(color: Rgb, amount: Float) -> Rgb
lerp_color(a: Rgb, b: Rgb, t: Float) -> Rgb gradient(start: Rgb, end: Rgb, steps: Int) -> List<Rgb>

type Modifier is bitflags {
    Bold, Dim, Italic, Underline, SlowBlink, RapidBlink,
    Reversed, Hidden, CrossedOut,
};

// DEUX champs de modificateurs, pas un seul. `Style` est surchargeable : `add_modifier`
// est ce qu’un correctif ACTIVE et `sub_modifier` ce qu’il DÉSACTIVE, afin que
// `.not_italic()` soit représentable plutôt qu’une lacune de l’API.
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

## Couche 3 — rendu {#layer-3-rendering}

`Buffer` stocke les colonnes du terminal. Un graphème peut occuper deux
colonnes. La première cellule contient son texte et son style, et la seconde
enregistre la continuation. Une fusion copie les deux colonnes ensemble
lorsqu’elles tiennent dans la destination et dans le rectangle demandé.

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

`render_line()` retourne `" 界"`. Pour une chaîne de graphèmes,
`Buffer.set_string` écrit automatiquement les cellules de continuation et
retourne la colonne suivante. Utilisez `in_bounds(x, y)` avant de lire des
coordonnées fournies de l’extérieur. `get` emprunte une cellule et `get_mut`
l’emprunte exclusivement. Sur une cellule, `grapheme()` emprunte le texte,
`style()` lit le style, et `set_style` préserve son rôle de colonne. L’égalité
entre cellules inclut la couleur de soulignement.

Un `Frame` fournit aux widgets leur zone de dessin et enregistre la position
demandée pour le curseur. Un `Viewport` peut couvrir tout le terminal,
réserver un nombre de lignes en ligne, ou occuper un rectangle fixe.
`Terminal.new()` ouvre le terminal du processus. Sa méthode `draw` effectue le
rendu d’une image et vide la différence entre tampons. Le backend expose la
visibilité du curseur, l’effacement et le vidage.

---

## Couche 4 — mise en page {#layer-4-layout}

Construisez un rectangle avec `Rect.new(x, y, width, height)`. Son origine est
signée. Lisez ses dimensions positives ou nulles avec `width()` et `height()`.

```text
rect.area() -> Int              rect.contains(x, y) -> Bool
rect.left() / .right() / .top() / .bottom() -> Int
rect.is_empty() -> Bool         rect.centered(width, height) -> Rect
rect.intersection(&other) -> Rect               rect.union(&other) -> Rect
rect.inner(margin: Margin) -> Rect
// `split_horizontal` coupe à UNE position et retourne la PAIRE — ce n’est
// pas le solveur de contraintes. Le découpage par contraintes est `TermLayout`.
rect.split_horizontal(at: Int) -> (Rect, Rect)
rect.split_vertical(at: Int) -> (Rect, Rect)

type Margin is { top: Int, right: Int, bottom: Int, left: Int };   // ordre CSS
Margin.uniform(n) / .horizontal(n) / .vertical(n) / .symmetric(h, v)

// Le type est `LayoutConstraint`. (`Constraint` est un autre type dans
// core.database.) Il n’y a pas de `Fixed` — la taille exacte est `Length` — et
// `Fill` porte un POIDS plutôt que de se suffire à lui-même.
type LayoutConstraint is
    | Length(Int)               // taille exacte en cellules
    | Min(Int) | Max(Int)
    | Percentage(Int)           // 0..=100
    | Ratio(Int, Int)           // numérateur, dénominateur
    | Fill(Int);                // part du reste, poids > 0

type Direction is Horizontal | Vertical;

// `Flex` est une ÉNUMÉRATION — la manière dont l’espace libre est distribué — pas un builder.
type Flex is Start | Center | End | SpaceBetween | SpaceAround;

// `TermLayout` est ce qui découpe un Rect. `Fill` porte un POIDS, `margin`
// prend un enregistrement `Margin`, et `split` prend le Rect par valeur.
TermLayout.horizontal() / TermLayout.vertical() -> TermLayout
    .constraints(cs: List<LayoutConstraint>)
    .margin(m: Margin)          // { top, right, bottom, left }
    .flex(f: Flex) / .spacing(n)
    .split(area: Rect) -> List<Rect>

// Un moteur flexbox distinct, pour le modèle CSS :
FlexLayout.row() / .column()
    .wrap(..) .justify(..) .align_items(..) .align_content(..) .gap(..)
    .compute(..)

type GridLayout is { ... };
type GridTrack is Fixed(Int) | Fr(Float) | MinMax(Int, Int) | Auto;

// Les pistes sont des arguments de CONSTRUCTEUR, pas des builders, et le résultat est
// une liste de lignes de Rect — il n’existe pas de type `GridAreas`.
GridLayout.new(columns: List<GridTrack>, rows: List<GridTrack>) -> GridLayout
    .column_gap(n) / .row_gap(n) / .gap(n)
    .compute(&area: &Rect) -> List<List<Rect>>
```

---

## Couche 5 — widgets {#layer-5-widgets}

### Protocoles {#protocols}

```verum
// Issus de core/term/widget/protocol.vr. Les deux prennent un `Rect` possédé et le
// BUFFER — pas un `&mut Frame` — et la version à état s’appelle aussi
// `render` ; il n’existe pas de `render_stateful`. Notez la différence des récepteurs :
// `Widget` emprunte, `StatefulWidget` consomme.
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

### Widgets primitifs {#primitive-widgets}

```verum
Block.new()
```

| | |
|---|---|
| `.title("  Title  ")` |  |
| `.title_alignment(Alignment.Center)` | Left \| Center \| Right |
| `.borders(Borders.ALL)` | `Borders` est un ENSEMBLE DE BITS, pas un type somme : les constantes sont `NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, combinées avec `.union(…)` |
| `.border_type(BorderType.Rounded)` | None \| Plain \| Rounded \| Double \| Thick \| Custom { chars } |
| `.border_style(Style.new().fg(Color.Cyan))` |  |
| `.padding(Margin.uniform(1))` |  |
| `.style(Style.new().bg(Color.TrueColor(Rgb.new(10, 10, 30))))` |  |
| `Paragraph.new()` | ne prend AUCUN argument texte — le texte est passé via un builder |
| `.text([Line.raw("body"), Line.styled("hi", st)])` | `List<Line>` |
| `.block(Block.new().borders(Borders.ALL))` |  |
| `.alignment(Alignment.Left)` |  |
| `.wrap(Wrap.WordWrap)` | NoWrap \| WordWrap \| CharWrap |
| `.scroll((0, 0))` | décalage `(x, y)` |
| `.style(Style.new().fg(Color.White))` |  |
| `Line.from(spans)` | une ligne stylée unique — le constructeur est `from`, et `Line.raw(text)` / `Line.styled(text, style)` en construisent une directement |
| `TextSpan.raw("text")` | un segment en ligne ; la forme stylée est `TextSpan.styled("text", Style.new().fg(Color.Red))` |

Le type de segment est `TextSpan`. Un `Span` nu n’est pas le bon, et il en
existe non pas un autre, mais deux — vérifié :

```
grep -rnE '^ *public type (Span|TextSpan)\b' core/ --include='*.vr'
# core/term/widget/paragraph.vr   TextSpan   <- celui que vous voulez
# core/meta/span.vr               Span = MetaSpan   (hygiène des macros)
# core/tracing/data.vr            Span              (un span de traçage)
```

Ainsi, un `Span.new(…)` écrit par analogie se liera à l’un ou l’autre des
deux autres selon ce que vos `mount` importent, sans le moindre avertissement.

### Widgets interactifs {#interactive-widgets}

Chaque ligne ci-dessous a été lue directement depuis le bloc `implement` qui la
déclare. Là où l’ancienne page comportait une forme d’apparence plausible, la
vraie forme est indiquée juste à côté — un builder qui n’a jamais existé se lit
exactement comme un qui existe.

```verum
// --- liste sélectionnable -------------------------------------------
type ListState is { selected: Maybe<Int>, offset: Int };
SelectableList.new(items)                 // items: List<Line>
    .block(Block.new())
    .highlight_style(Style.new().reversed())
    .highlight_symbol(">> ")
    .render(area, f.buffer, &mut state)

// --- tableau --------------------------------------------------------
type TableState is { selected: Maybe<Int>, offset: Int };
// Les largeurs de colonnes sont un argument de CONSTRUCTEUR, pas un builder `.widths(…)`,
// et les types de ligne/cellule sont `TableRow` / `TableCell`.
// `TableRow.new` prend les TEXTES des cellules ; `TableCell` sert aux cellules stylées.
Table.new(rows, [LayoutConstraint.Length(8), LayoutConstraint.Fill(1)])
    .header(TableRow.new(["id", "name"]))
    .footer(TableRow.new(["", "2 rows"]))
    .column_spacing(1)
    .highlight_style(Style.new().bold())
    .highlight_spacing(HighlightSpacing.WhenSelected)

// --- arborescence ---------------------------------------------------
type TreeState is {
    selected: Maybe<List<Int>>,   // chemin vers le nœud sélectionné
    expanded: List<List<Int>>,    // chemins des nœuds dépliés
    offset: Int,
};
Tree.new(items)                           // items: List<TreeItem<T>>
    .render(area, f.buffer, &mut state)

// --- menu -----------------------------------------------------------
// Un menu est vertical ; l’orientation n’est pas configurable. Les onglets
// horizontaux sont `Tabs`.
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([MenuItem.new("JSON")]),
])
    .highlight_style(Style.new().reversed())
    .shortcut_style(Style.new().dim())
    .render(area, f.buffer, &mut state)

// --- saisie de texte ------------------------------------------------
// L’état conserve `value` plus une PAIRE curseur/ancre — une sélection est
// l’intervalle entre les deux, et non un champ `Maybe<(Int, Int)>`.
type TextInputState is {
    value: Text, cursor: Int, anchor: Int, scroll_offset: Int,
    undo: List<InputSnapshot>, redo: List<InputSnapshot>, history_cap: Int,
};
TextInput.new()
    .placeholder("type…")
    .mask('*')                            // champ mot de passe : masque le glyphe
    .render(area, f.buffer, &mut state)

// --- jauge ----------------------------------------------------------
// `.label` prend un `TextSpan` ; la version texte brut est `.label_text`.
TermGauge.new()
    .ratio(0.72)                          // 0.0..=1.0   (ou .percent(72))
    .label_text("72%")
    .gauge_style(Style.new().fg(Color.Green))

// --- onglets --------------------------------------------------------
Tabs.new(titles)                          // titles: List<Text>
    .select(current_index)
    .divider("|")

// --- barre de défilement --------------------------------------------
type ScrollbarState is {
    content_length: Int, position: Int, viewport_length: Int,
};
// L’orientation choisit le CONSTRUCTEUR ; il n’y a pas de `Scrollbar.new`.
Scrollbar.vertical()                      // ou Scrollbar.horizontal()
    .thumb_style(Style.new().fg(Color.DarkGrey))
    .no_arrows()
    .render(area, f.buffer, &mut state)

// --- canevas --------------------------------------------------------
// Trace une diagonale entre les coins opposés. Les deux extrémités sont visibles.
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)

// --- graphique sparkline / histogramme ------------------------------
Sparkline.new(values)                     // values: List<Float>
    .max(100.0)
    .style(Style.new().fg(Color.Green))

// Un histogramme prend des GROUPES de barres ; les options par barre sont sur `Bar`.
BarChart.new([BarGroup.new([Bar.new(3.0).label("mon")])])
    .bar_width(3)
    .bar_gap(1)

// --- boîte de dialogue ----------------------------------------------
// Le corps est un argument de constructeur. Il n’y a pas de `.primary()` sur un
// bouton : savoir quel bouton est mis en surbrillance relève de `DialogState`, et
// les deux options par bouton sont `.style` et `.focused_style`.
Dialog.new("Delete this file?")
    .title("Confirm")
    .buttons([DialogButton.new("Cancel"), DialogButton.new("Delete")])
    .width_percent(40)
    .render(area, f.buffer, &mut state)    // state: DialogState

// --- indicateur de chargement / notification ------------------------
// Le jeu d’images est un argument de constructeur, et les jeux nommés sont des
// FONCTIONS : `SpinnerFrames.dots()`, ou le raccourci `Spinner.dots()`.
Spinner.dots()                            // = Spinner.new(SpinnerFrames.dots())
    .label_text("working…")
    .style(Style.new().fg(Color.Yellow))

// Une notification est construite à partir de son NIVEAU : info / warning / error /
// success. Il n’y a pas de `Notification.new`.
Notification.warning("disk nearly full")
    .title("storage")
    .width(40)
    .render(area, f.buffer)
```

---

## Couche 6 — framework applicatif {#layer-6-application-framework}

Boucle de type architecture Elm. Implémentez `Model` et lancez.

```verum
// Copié depuis core/term/app/app.vr. Le type associé est `Msg`, pas
// `Message` ; `subscriptions` retourne UNE `Subscription`, pas une liste ; et
// l’entrée du terminal arrive via `handle_event` plutôt que par un
// abonnement. `init`, `handle_event`, `subscriptions` et `on_quit` ont tous
// des valeurs par défaut — `update` et `view` sont les deux méthodes obligatoires.
type Model is protocol {
    type Msg;
    fn init(&self) -> Command<Self.Msg>;                   // par défaut
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg>;  // par défaut
    fn subscriptions(&self) -> Subscription<Self.Msg>;        // par défaut
    fn on_quit(&mut self);                                    // par défaut
}

type Command<Msg> is Noop | Perform(fn() -> Msg) | Async(...)
                   | Batch(...) | Sequence(...) | Tick(...) | Quit;
// FONCTIONS LIBRES, pas des méthodes associées — `Command.none()` n’existe pas.
none()            perform(|| msg)        task(future)
batch(cmds)       sequence(cmds)         tick(delay, || msg)
quit()

type Subscription<Msg> is None | Interval(Duration, fn() -> Msg)
                   | Every(Duration, fn(Instant) -> Msg)
                   | Once(Duration, fn() -> Msg)
                   | StreamSub(Heap<dyn AppStream<Msg>>)
                   | Batch(List<Subscription<Msg>>);
// Également des fonctions libres. Réexportées depuis `core.term.app` sous des alias
// lorsque le nom entrerait en collision avec le constructeur de Command du même
// nom : `none` -> `sub_none`, `batch` -> `sub_batch`,
// `from_stream` -> `sub_from_stream`.
sub_none()        interval(period, || msg)      every(period, |at| msg)
once(delay, || msg)   sub_from_stream(stream)   sub_batch(subs)

// L’enveloppe du runtime autour du Msg de l’utilisateur. Un modèle n’observe jamais
// que `Msg` ; `AppMessage<Msg>` est ce que fait circuler la boucle.
type AppMessage<Msg> is User(Msg) | TermEvent(Event) | Tick(Instant) | Quit;

fn run<M: Model>(initial: M) -> IoResult<()>    
```

### Exemple {#example}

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

### Invites interactives (hors TUI) {#interactive-prompts-non-tui}

Ces invites synchrones lisent des événements clavier depuis l’entrée standard.
Dans une invite à choix, Haut et Bas (ou `k` et `j`) bouclent à travers les
options. Espace coche ou décoche un élément dans une sélection multiple. Entrée
valide l’indice en surbrillance ou l’ensemble des indices cochés dans leur
ordre d’origine.

Échap annule. Une sélection annulée ou vide retourne `Maybe.None` pour `select`
et une liste vide pour `multi_select`. Une liste d’options vide retourne avant
même l’ouverture du terminal. Dans une invite de confirmation, Entrée accepte
la réponse par défaut `false`.

```verum
mount core.term.app.{confirm, select, multi_select, input, password};

confirm(message: Text)                        -> IoResult<Bool>
select(message: Text, options: &List<Text>)   -> IoResult<Maybe<Int>>
multi_select(message: Text, opts: &List<Text>) -> IoResult<List<Int>>
input(message: Text)                          -> IoResult<Text>
password(message: Text)                       -> IoResult<Text>
```

`core.shell.interactive` propose une seconde famille portant les mêmes noms,
sans enveloppe `IoResult` — `confirm(prompt: &Text) -> Bool`,
`select<T: Clone>(prompt: &Text, options: &[(Text, T)]) -> T`,
`input_default`, `input_validated`, `input_required`. Importez l’une ou
l’autre ; les formes de retour diffèrent.

### Routeur et palette de commandes — non livrés {#router-and-command-palette-not-shipped}

:::caution{title="Non livré"}
`Router`, `Screen` et `CommandPalette` ne font pas partie du framework
terminal. Vérifié :

```
grep -rlE '^ *(public )?type (App|Router|Screen|CommandPalette)\b' \
    core/term/ --include='*.vr' | wc -l          # 0
```

Le `\b` est essentiel : sans lui, le motif correspond aussi à
`public type AppMessage`, qui EST livré, et la commande contredirait
l’encadré qu’elle sert à prouver.

```
```

La recherche de déclarations est restreinte à `core/term/`. D’autres modules
définissent des types différents aux noms qui se recoupent :
`core/net/weft/router.vr` fournit un `Router` HTTP, et `core/cli/runtime.vr`
fournit un `App` en ligne de commande. Aucun ne fournit de constructeur de
navigation terminal ou de palette de commandes.

La surface livrée de la couche 6 correspond aux cinq réexports de
`core/term/app/mod.vr` — `grep '^public mount' core/term/app/mod.vr` — et
rien d’autre :

    Model, AppMessage, run, run_async          la boucle Elm ci-dessus
    Command  + none/perform/task/batch/sequence/tick/quit
    Subscription + none/interval/every/once/from_stream/batch
    confirm, select, input, multi_select, password
    SemanticZone, Politeness, write_semantic_zone

Une application multi-écrans est aujourd’hui un unique `Model` dont l’état
porte l’écran courant, avec `handle_event` qui aiguille dessus.
:::

### Zones d’accessibilité {#accessibility-zones}

`write_semantic_zone` prend le SCRIPTEUR d’échappement et une zone — deux
arguments, pas un frame et une aire — et les zones sont des zones shell
OSC 133. Il n’y a ni `Heading` ni `ListItem` ; ce qui s’en rapproche le plus
est `Region { role, label }`, que la déclaration marque comme une extension
future.

```verum
type SemanticZone is
    | Prompt                                  // OSC 133;A
    | CommandInput                            // OSC 133;B
    | CommandOutput                           // OSC 133;C
    | CommandEnd { exit_code: Int }           // OSC 133;D
    | Region { role: Text, label: Text }      // extension future
    | Live { politeness: Politeness };        // futur : régions dynamiques

type Politeness is Off | Polite | Assertive;
```

La surface — `core/term/app/accessibility.vr` écrit le récepteur sous la
forme `&mut (dyn EscapeWriter)` :

```text
write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone)
    -> IoResult<()>

// Les raccourcis nommés, même fichier :
mark_prompt_start(writer)     mark_command_input(writer)
```

La couche de rendu émet des marqueurs OSC 133 conformes aux standards que les
shells, multiplexeurs de terminaux et lecteurs d’écran peuvent exploiter.

---

## Idiomes transversaux {#cross-cutting-idioms}

### Rendu différentiel {#differential-rendering}

`Terminal.draw(|f| ...)` construit un nouveau `Frame`, calcule la différence
avec l’image précédente et n’émet que les cellules modifiées. Cela permet des
animations fluides sans scintillement.

### Composition de styles {#style-composition}

Les styles sont additifs — `Style.new().fg(Color.Red).bold()` se construit de
manière incrémentale. `Style.reset()` réinitialise tout.

### Mise en page réactive {#responsive-layout}

```verum
let layout = if area.width() > 120 {
    TermLayout.horizontal().constraints(cs)
} else {
    TermLayout.vertical().constraints(cs)
};
```

---

## Voir aussi {#see-also}

- **[Premiers pas → visite guidée](/fr/docs/getting-started/tour)** — exemple
  TUI rapide.
- **[async → flux](/fr/docs/stdlib/async)** — flux d’événements.
- **[sys → terminal brut](/fr/docs/stdlib/sys)** — termios / kqueue de la plateforme.
