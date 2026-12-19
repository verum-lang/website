---
title: Une TUI simple avec la boucle Elm
description: "Model / update / view — un compteur interactif en 40 lignes."
locale: "fr"
canonicalId: "cookbook/tui"
canonicalSha256: "28e2ff0d5543fe2c"
slug: "/fr/docs/cookbook/tui"
---

# Une TUI minimale {#a-minimal-tui}

Le module `term` de Verum suit l'architecture Elm : un **Model**
détient l'état, **update(msg)** renvoie un nouveau modèle, **view** restitue
le modèle sous forme de cadre (`Frame`).

### Le programme complet {#the-whole-program}

```verum
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Message = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1;       none() }
            Msg.Decrement => { self.count -= 1;       none() }
            Msg.Reset     => { self.count = 0;        none() }
            Msg.Quit      => Command.exit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.area();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        // `new()` ne prend pas de texte — `text(List<Line>)` est l'étape du constructeur.
        Paragraph.new().text([Line.raw(&f"Count: {self.count}")])
            .block(Block.new()
                .title(&" counter ")
                .borders(Borders.All)
                .border_style(Style.new().fg(Color.Cyan)))
            .alignment(Alignment.Centre)
            .style(Style.new().fg(color).bold())
            .render(f, area);
    }

    // Les entrées du terminal arrivent via `handle_event`, et non via une
    // souscription : `Subscription` transporte les temporisateurs et les flux
    // (`interval`, `every`, `once`, `sub_from_stream`, `sub_batch`) et
    // ne possède pas de variante d'événement. La méthode du protocole est
    // `fn handle_event(&self, event: Event) -> Maybe<Self.Msg>`, et
    // renvoyer `Maybe.None` signifie « pas pour moi ».
    fn handle_event(&self, e: Event) -> Maybe<Msg> {
        match e {
            Event.Key(k) => match k.code() {
                KeyCode.Char('+') | KeyCode.Up    => Maybe.Some(Msg.Increment),
                KeyCode.Char('-') | KeyCode.Down  => Maybe.Some(Msg.Decrement),
                KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Maybe.Some(Msg.Quit),
                _ => Maybe.None,
            },
            _ => Maybe.None,
        }
    }
}

async fn main() {
    run(Counter.new()).await.expect("tui");
}
```

Exécutez :

```bash
$ verum run --release
```

Vous voyez :

```
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Appuyez sur **Haut** / **Bas** (ou `+` / `-`) pour modifier le compteur, **R**
pour réinitialiser, **Q** / **Échap** pour quitter.

### Les trois éléments {#the-three-pieces}

**1. Model + Message**. L'enregistrement `Counter` + les variantes `Msg`
énumèrent chaque transition possible.

**2. `update`**. Fonction pure : ancien état + message → nouvel état +
`Command` (effet de bord). `none()` = aucun effet de bord.
`Command.exit()` = quitter l'application.

**3. `view`**. Fonction pure : état → `Frame` dessiné. Les widgets sont
empilés/agencés à l'aide du sous-module `layout`.

**4. `subscriptions`**. Sources d'événements associées à des messages. La plupart des TUI
s'abonnent simplement aux événements clavier ; vous pouvez aussi vous abonner à des temporisateurs
(`interval(1.secs(), |_| Msg.Tick)`) ou à des flux.

### Superposer des widgets {#layering-widgets}

```verum
fn view(&self, f: &mut Frame) {
    let area = f.area();
    let layout = Flex.new(Direction.Vertical)
        .constraints(&[
            LayoutConstraint.Length(3),     // en-tête
            Constraint.Fill,                // corps
            LayoutConstraint.Length(1),     // barre d'état
        ])
        .split(area);

    render_header(f, layout[0]);
    render_body(f, layout[1], self);
    render_status(f, layout[2], self);
}
```

### Liste défilante {#scrollable-list}

```verum
type AppState is { items: List<Text>, list_state: ListState };

implement Model for AppState {
    type Message = Msg;

    fn view(&self, f: &mut Frame) {
        SelectableList.new(&self.items)
            .block(Block.new().title(&"Files").borders(Borders.All))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(&">> ")
            .render(f.area(), f.buffer, &mut self.list_state.clone());
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Up   => self.list_state.previous(self.items.len()),
            Msg.Down => self.list_state.next(self.items.len()),
            _ => (),
        }
        none()
    }
    // ... souscriptions ...
}
```

### Commandes asynchrones {#async-commands}

Déclenchez du travail depuis `update` :

```verum
Msg.Load(path) => {
    let path = path.clone();
    task(async move {
        match fs.read_to_string_async(&path).await {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(e.to_string()),
        }
    })
}
```

`task(async { … })` lance le travail asynchrone ; lorsqu'il se
termine, son résultat est renvoyé à `update` sous forme de message.

### Saisie de texte {#text-input}

```verum
type AppState is { input: TextInputState };

fn view(&self, f: &mut Frame) {
    TextInput.new()
        .placeholder(&"type a name")
        .render(area, f.buffer, &mut self.input.clone());
}

// Chaque événement, transmis tel quel. `handle_event` est la méthode du
// protocole pour les entrées terminal ; `subscriptions` porte temporisateurs et
// flux et renvoie UNE `Subscription`, pas une liste.
fn handle_event(&self, e: Event) -> Maybe<Msg> {
    Maybe.Some(Msg.InputEvent(e))
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputEvent(e) => {
            self.input.handle_event(&e);
            if e.is_enter() {
                // ... soumettre self.input.buffer ...
                self.input.clear();
            }
            none()
        }
        _ => none()
    }
}
```

### Thèmes de couleur {#colour-themes}

```verum
let theme = Theme.dark();          // ou Theme.light()
// ou suivre la couleur d'arrière-plan signalée par le terminal
let theme = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

// Un thème est un enregistrement de champs Style ; `role` en recherche un par son nom.
// Rôles : surface, surface_dim, on_surface, primary, on_primary,
// secondary, on_secondary, error, warning, success, info, border,
// border_focused, divider, text, text_dim, text_muted,
// text_highlight, selection, cursor. Un nom inconnu donne Style.new().
Paragraph.new().text(lines)
    .style(theme.role(&"text"))
    .render(f, area);

// Un thème personnalisé est un littéral d'enregistrement — chaque rôle est nommé explicitement.
// Verum n'a pas de raccourci de mise à jour d'enregistrement : partez d'un thème intégré et
// reliez les champs que vous voulez modifier.
let base = Theme.dark();
let branded = Theme {
    primary: Style.new().fg(Color.TrueColor(Rgb.new(255, 140, 0))),
    text:    base.text,
    surface: base.surface,
    // ... les rôles restants, chacun repris depuis `base`
};
```

### Voir aussi {#see-also}

- **[term](/fr/docs/stdlib/term)** — framework TUI en 7 couches avec tous les
  widgets.
- **[Langage → asynchrone et concurrence](/fr/docs/language/async-concurrency)**
  — ce sur quoi se composent `Command.task` et `Subscription`.
