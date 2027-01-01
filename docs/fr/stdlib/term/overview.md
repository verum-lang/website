---
sidebar_position: 1
title: Aperçu
description: "Le framework TUI de Verum — sept couches du terminal brut au moteur d’exécution applicatif."
locale: "fr"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/fr/docs/stdlib/term/overview"
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur core-tests/term : raw/capabilities et app/accessibility sont complete, app/command est stable, et raw/{clipboard, escape, mod}, tous les sous-modules style/*, tous les sous-modules event/* (keys, mouse, parser, source, stream, types), tous les sous-modules layout/*, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} ainsi que les suites de widgets (y compris une couverture partielle de widget/canvas) disposent d'une couverture partielle ; render/{diff, graphics} restent non vérifiés."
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

## Choisir une couche de terminal {#choosing-a-terminal-layer}

| Besoin | Couche et module | API principale |
| --- | --- | --- |
| Application TUI interactive complète avec boucle d’état de style Elm et commandes asynchrones | Couche 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Composants d’interface réutilisables (bordures, paragraphes, tableaux, listes, arbres, onglets) | Couche 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Découpage réactif de zones par boîtes, Flexbox et Grid | Couche 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Tampons de cellules sans écran / hors écran et rendu différentiel | Couche 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Dégradation perceptuelle des couleurs, thèmes et gardes d’hyperliens OSC-8 | Couche 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Analyse des événements clavier, souris SGR, focus et collage | Couche 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Contrôle TTY brut, constructeurs de séquences d’échappement ANSI/OSC, presse-papiers, sondes de capacités | Couche 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Démarrage rapide {#quick-start}

### Rendu pur de widget hors écran (exécutable sans TTY) {#pure-term-render}

Effectuez le rendu d’un widget `Block` bordé dans un `Buffer` en mémoire sans aucune E/S terminal :

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### Application interactive d’architecture Elm {#interactive-term-app}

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
