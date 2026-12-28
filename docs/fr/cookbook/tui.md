---
title: Une TUI simple avec la boucle Elm
description: "Model / update / view — un compteur interactif avec core.term."
locale: "fr"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/fr/docs/cookbook/tui"
---

# Une TUI minimale {#a-minimal-tui}

Le module `core.term` de Verum suit l'architecture Elm : un **Model** détient
l'état, **`update(&mut self, msg)`** met à jour l'état et renvoie un `Command`,
et **`view(&self, frame)`** dessine le modèle dans un `Frame`.

### Le programme complet {#the-whole-program}

```verum
mount core.io.IoResult;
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
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

Exécution :

```bash
$ verum run --release
```

Vous obtenez :

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Appuyez sur **Haut** / **Bas** (ou `+` / `-`) pour modifier le compteur, **R**
pour le réinitialiser et **Q** / **Échap** (ou **Ctrl+C**) pour quitter.
Utilisez `run_async(model).await` pour piloter une TUI depuis un point d'entrée
`async`.

### Les trois éléments {#the-three-pieces}

**1. Model + `Msg`**. L'enregistrement `Counter` et le type somme `Msg`
énumèrent chaque transition d'état. `Model` déclare `type Msg;`.

**2. `update`**. Transition d'état : modifie `self` et renvoie un
`Command<Msg>` décrivant tout effet de bord. `none()` renvoie `Command.Noop` ;
`quit()` renvoie `Command.Quit` pour quitter proprement.

**3. `view`**. Fonction de rendu pure : état → `Frame` dessiné. Les widgets
sans état se rendent via `f.render_widget(&widget, area)`, et les zones sont
découpées avec `core.term.layout`.

Les entrées terminal (clavier, souris, redimensionnement, collage, focus)
arrivent par `handle_event(&self, event: Event) -> Maybe<Self.Msg>`. Les
sources temporisées ou basées sur des flux utilisent
`subscriptions(&self) -> Subscription<Self.Msg>` avec
`core.term.app.subscription.{interval, every, once, from_stream, batch}`
(réexportés depuis `core.term.app` sous les noms `interval`, `every`, `once`,
`sub_from_stream` et `sub_batch`).

### Empiler des widgets {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // en-tête
            LayoutConstraint.Fill(1),       // corps
            LayoutConstraint.Length(1),     // barre d'état
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Liste défilante {#scrollable-list}

`SelectableList` implémente `StatefulWidget` (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
et prend une `List<Line>` par valeur. Comme le tampon interne de `Frame` est
privé, enveloppez les widgets à état dans un adaptateur `Widget` dont la
méthode `render` reçoit `buf: &mut Buffer`, puis appelez
`f.render_widget(&adapter, area)` :

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

Suivez l'indice sélectionné dans votre modèle (ou utilisez
`ListState.previous(total)` / `ListState.next(total)` lors d'un rendu direct
dans un `Buffer`) et passez l'adaptateur à `f.render_widget(&list_view, f.size())`
dans `Model.view`.

### Commandes asynchrones {#async-commands}

Déclenchez un travail différé depuis `update` en renvoyant `Command.Async` avec
un type implémentant `AppFuture<Msg>` (interrogé coopérativement par la boucle
d'exécution via `poll_msg`), ou `Command.Perform(fn)` pour un thunk synchrone :

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

Lorsque `poll_msg` renvoie `Poll.Ready(msg)`, l'environnement d'exécution
achemine `msg` vers `Model.update`.

### Saisie de texte {#text-input}

`TextInputState` fournit une édition monoligne de style Emacs via
`handle_key(ke: KeyEvent) -> Bool`, ainsi que `select_all()`, `copy()` et
`clear()`. Transférez les événements clavier depuis `handle_event` :

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

Tout comme `SelectableList`, `TextInput` implémente `StatefulWidget` et se rend
avec `TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
sur un `&mut Buffer`.

### Thèmes de couleurs {#colour-themes}

`Theme` fournit `Theme.dark()`, `Theme.light()` et
`Theme.auto_detect(bg_color: Maybe<Rgb>)`. Interrogez les styles sémantiques
par nom de rôle avec `theme.role(&name)` (`surface`, `surface_dim`,
`on_surface`, `primary`, `on_primary`, `secondary`, `on_secondary`, `error`,
`warning`, `success`, `info`, `border`, `border_focused`, `divider`, `text`,
`text_dim`, `text_muted`, `text_highlight`, `selection`, `cursor` ; un nom
inconnu renvoie `Style.new()`).

```verum
let theme = Theme.dark();          // ou Theme.light()
// ou suivre la couleur de fond du terminal signalée via OSC 11
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Personnaliser un widget en modifiant le Style issu d'un rôle
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

Les champs de rôle de `Theme` sont privés dans `core.term.style.theme` ;
personnalisez le style de chaque widget à partir de `theme.role(&name)` grâce
aux constructeurs de `Style` et à `.patch(...)`.

### Voir aussi {#see-also}

- **[term](/fr/docs/stdlib/term)** — framework TUI en 7 couches avec tous ses
  widgets.
- **[Langage → async et concurrence](/fr/docs/language/async-concurrency)** —
  futures, flux et ordonnancement coopératif sur lesquels s'appuient
  `Command.Async` et `Subscription`.
