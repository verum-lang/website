---
sidebar_position: 6
title: Comparaison
description: "Comment core.term se positionne face à Ratatui, Textual, Ink et Bubble Tea."
status: partial
status_detail: "Aperçu comparatif de l’architecture de core.term ; 30 suites sur 33 dans core-tests/term réussissent sous l’interpréteur (raw/capabilities et app/accessibility complete, app/command stable, 18 widgets sur 19 partial), tandis que render/{diff, graphics} et widget/canvas restent non vérifiés."
locale: "fr"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/fr/docs/stdlib/term/comparisons"
---

# Comparaison avec d’autres frameworks TUI {#comparison-with-other-tui-frameworks}

La pile TUI de Verum s’inspire des frameworks de terminal établis tout en s’intégrant directement au runtime asynchrone, au modèle mémoire CBGR et au système de protocoles de Verum.

## Démarrage rapide {#quick-start}

Exécutez une transition TEA `update` minimale accompagnée d’un instantané `Buffer` sans tête, sans attacher de TTY actif :

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## En un coup d’œil {#at-a-glance}

| Aspect | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Architecture | TEA — Elm | Immédiat | Réactif / CSS | React + hooks | TEA — Elm |
| Rendu | Double tampon + diff + saut de ligne + sortie synchronisée | Double tampon + diff | Diff + régions modifiées | Diff VDOM | Double tampon + diff |
| Mise en page | Constraint + **Flex** + **Grid** | Constraint uniquement | CSS Grid / Flex | Yoga flex | Lip Gloss manuel |
| Widgets | 19 intégrés | ~20 | ~40 | ~15 via Ink UI | Ensemble Bubbles (~15) |
| Asynchrone | `task(future)` natif | `tokio` câblé manuellement | `async def`, natif | async/await | `tea.Cmd` = `func() Msg` |
| Abonnements | `Subscription` de première classe | Manuel | Observateurs CSS, réactif | `useEffect` | `tea.Sub` (remplacé par `Cmd`) |
| Annulation | Structurée, automatique | Manuelle | Automatique | Manuelle | Manuelle |
| Unicode | Sensible aux graphèmes ; emoji ZWJ, drapeaux | Via `unicode-width` | Complet | Complet | `runewidth` |
| Souris | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Graphismes | Kitty + Sixel + iTerm2 + repli Braille | Via tiers | Limité | Non | Non |
| Presse-papiers | OSC 52 intégré | Via tiers | Via `pyperclip` | `clipboardy` | `clipboard-go` |
| Accessibilité | Zones OSC 133 | Non | Partielle | Non | Non |
| Profil colorimétrique | Détection auto + sous-échantillonnage CIELAB | Détection auto (RVB) | Variables CSS | Truecolor uniquement | Détection auto |
| Tests | `update` pur, instantané `Buffer` | Terminal simulé | Instantanés `pytest` | `ink-testing-library` | Tests de modèle |

## Ce que Verum fait mieux {#what-verum-does-better}

- **Graphismes prêts à l’emploi.** Kitty + Sixel + iTerm2 + repli Braille est sélectionné automatiquement à partir de `TermCapabilities`.
- **Asynchrone structuré.** `task(fut)` accepte des valeurs `AppFuture<Msg>` avancées coopérativement dans la boucle d’interface aux côtés des plans `Subscription` ; les plans en attente cessent d’être interrogés et sont abandonnés proprement à la sortie.
- **Adaptation perceptuelle des couleurs.** La distance CIELAB offre un repli fidèle sur les terminaux 16 couleurs là où la distance RVB naïve dérive.
- **Flex + Grid complets.** Aux côtés des contraintes `TermLayout`, Verum embarque CSS Flexbox Level 1 (`FlexLayout`) et CSS Grid Level 1 (`GridLayout`) avec les unités `Fr` et `MinMax`.
- **Typage fort de bout en bout.** `Command<Msg>` et `Subscription<Msg>` sont paramétrés par le type `Msg` de votre application plutôt que par des charges utiles non typées.

## Là où Textual offre davantage {#what-textual-does-better-today}

- **CSS déclaratif.** Le TCSS de Textual est un langage dédié au style de terminal. Le couple `Theme` + constructeur `Style` de Verum obtient le même rendu explicitement en code — voir le [guide de thématisation](./guides/styling-theming.md).
- **Catalogue de widgets intégrés plus vaste.** Textual fournit plus de 40 widgets. Verum en fournit 19 intégrés ; des composants composites supplémentaires (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) peuvent être composés à partir des primitives existantes `Widget` / `StatefulWidget`.
- **Déploiement web.** Les applications Textual peuvent s’exécuter dans un navigateur via `textual serve`. Le déploiement navigateur des TUI Verum via WASM + xterm.js n’est pas implémenté.

## Ce qu’Ink / l’approche React font mieux {#what-ink-react-style-does-better}

- **Réutilisation de composants.** Les hooks React rendent le partage d’état par widget léger entre composants. Le `StatefulWidget` de Verum avec type `State` associé est explicite et statiquement typé mais plus verbeux.

## Notes de migration {#migration-notes}

- **Depuis Ratatui.** La couche de rendu (`Buffer`, `Frame`, `Widget`) correspond étroitement (`Cell`, `set_string`, `set_style`, `get_mut`), tandis que la couche 6 utilise TEA (`Model` / `update` / `view`) plutôt qu’une boucle événementielle immédiate.
- **Depuis Bubble Tea.** L’architecture Elm correspond directement : `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Depuis Textual.** Les attributs réactifs deviennent des transitions `Msg` explicites dans `update`. Les règles CSS deviennent `Theme` + `Style` au moment du rendu. Les observateurs de minuterie deviennent des abonnements par fonction libre tels que `interval(period, || Msg.Tick)` depuis `core.term.app`.

### Modèle TEA minimal en Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
