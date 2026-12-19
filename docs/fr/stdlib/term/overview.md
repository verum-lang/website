---
sidebar_position: 1
title: Aperçu
description: "Le framework TUI de Verum — sept couches du terminal brut au moteur d’exécution applicatif."
locale: "fr"
canonicalId: "stdlib/term/overview"
canonicalSha256: "b47b5fafedaaa7d9"
slug: "/fr/docs/stdlib/term/overview"
---

# `core.term` — Framework terminal / TUI {#core-term-terminal-tui-framework}

Le framework TUI de Verum est une pile à sept couches. Chaque couche est autonome :
utilisez le mode brut pour un shell, le moteur de rendu pour une sortie scriptée, ou le
framework applicatif complet pour une application interactive.

```mermaid
flowchart TB
    L6["Couche 6 — Framework applicatif<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Couche 5 — Bibliothèque de widgets<br/>Block · Paragraph · List · Table · Tree · Canvas · …"]
    L4["Couche 4 — Moteur de mise en page<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Couche 3 — Moteur de rendu<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Couche 2 — Style &amp; couleur<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Couche 1 — Système d’événements<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Couche 0 — E/S brutes du terminal<br/>termios · séquences d’échappement · capacités"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Ce qui le rend prêt pour la production {#what-makes-it-production-grade}

| Domaine | Verum `core.term` |
|---|---|
| **Asynchrone** | De première classe : `Command.Async(Future)` aboutit directement dans le moteur d’exécution via `core.async`. Les abonnements s’exécutent comme des tâches détachées. |
| **Annulation** | Chaque tâche lancée observe un `CancellationToken` ; le nettoyage lors de `Quit` est automatique. |
| **Unicode** | Curseur et largeur par grappe de graphèmes (approximation UAX #29 + UTS #51) — les émojis ZWJ, les tons de peau et les drapeaux s’affichent correctement. |
| **Mise en page** | CSS Flexbox Niveau 1 (`flex-grow`/`shrink`/`basis`) et CSS Grid Niveau 1, pas uniquement `Constraint`. |
| **Style** | Réduction adaptative des couleurs perceptuelle en CIELAB ; TrueColor → 256 → 16 sans dérive perceptible. |
| **Graphismes** | Kitty, Sixel, iTerm2 et repli Braille — détectés automatiquement depuis `TermCapabilities`. |
| **Rendu différentiel** | Double tampon, saut rapide par ligne, minimisation des mouvements du curseur, sortie synchronisée (Mode 2026). |
| **Souris / collage / focus** | Souris étendue SGR, collage encadré (Mode 2004), événements de focus (Mode 1004). |
| **Presse-papiers** | Lecture et écriture OSC 52, intégrées à `raw.clipboard`. |
| **Accessibilité** | Zones sémantiques OSC 133 (Prompt / CommandInput / CommandOutput / CommandEnd / Régions actives). |

## Démarrage rapide {#quick-start}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is {
    counter: Int,
};

type Msg is Increment | Decrement;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.counter = self.counter + 1; none() }
            Decrement => { self.counter = self.counter - 1; none() }
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up   => Some(Increment),
                KeyCode.Down => Some(Decrement),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { counter: 0 })
}
```

## Plan de lecture {#reading-map}

* **Concepts** — [architecture](./concepts/architecture.md), [modèle Elm](./concepts/elm-pattern.md), [boucle d’événements](./concepts/event-loop.md), [rendu](./concepts/rendering.md), [mise en page](./concepts/layout-system.md).
* **Widgets** — [index de chaque widget intégré](./widgets/overview.md) avec des exemples minimaux.
* **Guides** — [commandes asynchrones et abonnements](./guides/async-commands.md), [styles et thèmes](./guides/styling-theming.md), [recettes de mise en page](./guides/layout-guide.md).
* **Exemples** — [compteur](./examples/counter.md), [application TODO](./examples/todo-app.md), [tableau de bord](./examples/dashboard.md).
* **Référence** — toute la surface d’API organisée par couche dans la [section de référence](./reference/api-widgets.md).
* **Comparaisons** — [comment `core.term` se positionne face à Ratatui, Textual, Ink et Bubble Tea](./comparisons.md).
