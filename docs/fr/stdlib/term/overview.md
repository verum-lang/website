---
sidebar_position: 1
title: Aperçu
description: "Le framework TUI de Verum — sept couches du terminal brut au moteur d’exécution applicatif."
locale: "fr"
canonicalId: "stdlib/term/overview"
canonicalSha256: "004803cf1a52857b"
slug: "/fr/docs/stdlib/term/overview"
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur core-tests/term : raw/capabilities et app/accessibility sont complete, app/command est stable, et raw/{clipboard, escape, mod}, tous les sous-modules style/*, tous les sous-modules event/* (keys, mouse, parser, source, stream, types), tous les sous-modules layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} ainsi que les suites de widgets disposent d'une couverture partielle ; render/{diff, graphics} et widget/canvas restent non vérifiés."
---

# `core.term` — Framework de terminal / TUI {#core-term-terminal-tui-framework}

Le framework TUI de Verum est une pile en sept couches. Chaque couche est
autonome : utilisez le mode brut pour un shell, le moteur de rendu pour des
sorties scriptées ou le framework applicatif complet pour une application
interactive.

```mermaid
flowchart TB
    L6["Couche 6 — Framework applicatif<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Couche 5 — Bibliothèque de widgets<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Couche 4 — Moteur de mise en page<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Couche 3 — Moteur de rendu<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Couche 2 — Style et couleur<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Couche 1 — Système d’événements<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Couche 0 — E/S terminal brut<br/>termios / WinCon · séquences d’échappement · capacités"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Ce qui le rend prêt pour la production {#what-makes-it-production-grade}

| Domaine | Verum `core.term` |
|---|---|
| **Asynchrone** | `Command.Async(Heap<dyn AppFuture<Msg>>)` et `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`) progressent coopérativement dans la boucle applicative aux côtés des entrées terminal. |
| **Annulation** | Sur `Command.Quit` ou `Ctrl+C`, les plans actifs de commandes et d'abonnements cessent d'être interrogés, `model.on_quit()` s'exécute, `Terminal.restore()` restaure le curseur, l'écran alternatif et le mode brut, et les plans en attente sont abandonnés lorsque la boucle se termine. |
| **Unicode** | Curseur et largeur par grappe de graphèmes (approximation UAX #11 / UAX #29 / UTS #51) — gère les caractères larges CJK, les marques combinantes, les séquences ZWJ, les surcharges de présentation VS15/VS16 et les drapeaux d'indicateurs régionaux. |
| **Mise en page** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Niveau 1 (`FlexLayout`) et CSS Grid Niveau 1 (`GridLayout`), plus des raccourcis et points de rupture selon la largeur. |
| **Style** | Dégradation perceptuelle adaptative CIELAB ; TrueColor → 256 → 16 sans dérive perceptible. |
| **Graphismes** | Kitty, Sixel, iTerm2 et repli Braille — détectés automatiquement via `TermCapabilities`. |
| **Rendu différentiel** | Double tampon, saut rapide par ligne, minimisation des déplacements du curseur, sortie synchronisée (Mode 2026). |
| **Souris / collage / focus** | Souris étendue SGR, événements de focus (Mode 1004), décodage de collage OSC 52 et `RawTerminal.set_bracketed_paste(Bool)` (bascule du Mode 2004 ; l'encadrement CSI `200~`/`201~` n'est pas encore analysé par `InputParser`). |
| **Presse-papiers** | Lecture et écriture OSC 52, intégrées dans `core.term.raw.clipboard`. |
| **Accessibilité** | Zones sémantiques OSC 133 (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Démarrage rapide {#quick-start}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Parcours de lecture {#reading-map}

* **Concepts** — [architecture](./concepts/architecture.md), [modèle Elm](./concepts/elm-pattern.md), [boucle d’événements](./concepts/event-loop.md), [rendu](./concepts/rendering.md), [mise en page](./concepts/layout-system.md).
* **Widgets** — [index de tous les widgets intégrés](./widgets/overview.md) avec des exemples minimaux.
* **Guides** — [commandes asynchrones et abonnements](./guides/async-commands.md), [styles et thèmes](./guides/styling-theming.md), [recettes de mise en page](./guides/layout-guide.md).
* **Exemples** — [compteur](./examples/counter.md), [application TODO](./examples/todo-app.md), [tableau de bord](./examples/dashboard.md).
* **Référence** — toute la surface de l’API organisée par couche dans la [section de référence](./reference/api-widgets.md).
* **Comparaisons** — [comment `core.term` se situe face à Ratatui, Textual, Ink et Bubble Tea](./comparisons.md).
