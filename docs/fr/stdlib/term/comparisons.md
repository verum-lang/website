---
sidebar_position: 6
title: Comparaison
description: "Comment core.term se positionne face à Ratatui, Textual, Ink et Bubble Tea."
locale: "fr"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "09e1440dab4b32a4"
slug: "/fr/docs/stdlib/term/comparisons"
---

# Comparaison avec d’autres frameworks TUI {#comparison-with-other-tui-frameworks}

La pile TUI de Verum arrive tardivement dans un écosystème déjà doté d’options
matures. Elle emprunte librement à chacune d’elles, tout en s’en distinguant sur
quelques choix affirmés.

## En un coup d’œil {#at-a-glance}

| Aspect | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Architecture | TEA — Elm | Immédiat | Réactif / CSS | React + hooks | TEA — Elm |
| Rendu | Double tampon + diff + saut de ligne + sortie synchronisée | Double tampon + diff | Diff + régions modifiées | Diff VDOM | Double tampon + diff |
| Mise en page | Constraint + **Flex** + **Grid** | Constraint uniquement | CSS Grid / Flex | Yoga flex | Lip Gloss manuel |
| Widgets | 20 intégrés | ~20 | ~40 | ~15 via Ink UI | Ensemble Bubbles (~15) |
| Asynchrone | `task(future)` natif | `tokio` à câbler soi-même | `async def`, natif | async/await | `tea.Cmd` = `func() Msg` |
| Abonnements | `Subscription` de première classe | Manuel | Observateurs CSS, réactif | `useEffect` | `tea.Sub` (déprécié — désormais `Cmd`) |
| Annulation | Structurée, automatique | Manuelle | Automatique | Manuelle | Manuelle |
| Unicode | Sensible aux graphèmes ; emoji ZWJ, drapeaux | Via `unicode-width` | Complet | Complet | `runewidth` |
| Souris | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Graphismes | Kitty + Sixel + iTerm2 + repli Braille | Via tiers | Limité | Non | Non |
| Presse-papiers | OSC 52 intégré | Via tiers | Via `pyperclip` | `clipboardy` | `clipboard-go` |
| Accessibilité | Zones OSC 133 | Non | Partielle | Non | Non |
| Profil colorimétrique | Détection auto + sous-échantillonnage CIELAB | Détection auto (naïve) | Variables CSS | Truecolor uniquement | Détection auto |
| Tests | `update` pur, instantané `Buffer` | Terminal simulé | Instantanés `pytest` | `ink-testing-library` | Tests de modèle |

## Ce que Verum fait mieux {#what-verum-does-better}

* **Graphismes prêts à l’emploi.** Kitty + Sixel + iTerm + repli Braille en
  un seul appel de fonction (`create_graphics_renderer(caps, writer)`).
* **Asynchrone structuré.** `task(future)` est lancé sur le même runtime que
  celui qui sous-tend `core.async` ; l’annulation est câblée automatiquement.
* **Adaptation perceptuelle des couleurs.** La distance CIELAB fournit le bon
  repli sur les shells 16 couleurs ; la distance RVB naïve (Ratatui, Bubble Tea)
  n’y parvient pas.
* **Flex + Grid complets.** Ratatui ne propose que `Constraint` ; Verum inclut
  CSS Flex Level 1 ainsi que CSS Grid Level 1 avec les unités `fr` et `minmax()`.
* **Typage fort de bout en bout.** `Command<Msg>` dans Verum est paramétré ;
  celui de Bubble Tea est `func() tea.Msg` avec des charges utiles `interface{}`.

## Ce que Textual fait mieux (aujourd’hui) {#what-textual-does-better-today}

* **CSS déclaratif.** TCSS de Textual est le langage de mise en forme de
  terminal le plus ergonomique. Le constructeur `Theme` + `Style` de Verum est
  équivalent en pouvoir d’expression, mais pas en concision pour les thèmes
  statiques. Cela figure sur la feuille de route — voir le [guide de style et de thèmes](./guides/styling-theming.md).
* **40+ widgets.** La bibliothèque de widgets de Textual est la plus vaste de
  l’industrie. Verum fournit 20 widgets prêts pour la production ; la plupart
  des manquants (`DataTable`, `Switch`, `TabbedContent`, `Markdown`,
  `DirectoryTree`) peuvent être assemblés à partir des primitives existantes en
  moins de 200 lignes.
* **Déploiement web.** Les applications Textual peuvent s’exécuter dans un
  navigateur via `textual serve`. La voie de Verum passe ici par WASM +
  xterm.js ; elle n’est pas encore livrée.

## Ce que le style Ink/React fait mieux {#what-ink-react-style-does-better}

* **Réutilisation des composants.** Les hooks React rendent le partage d’état
  par widget trivial entre composants. `StatefulWidget` de Verum avec un type
  associé `State` est équivalent, mais plus verbeux.

## Notes de migration {#migration-notes}

* **Depuis Ratatui.** La couche de rendu (`Buffer`, `Frame`, `Widget`) est
  presque 1 pour 1 — `Cell`, `set_string`, `set_style`, `get_mut` — si bien
  que le portage des widgets relève surtout d’un exercice de syntaxe. La couche
  `app` diffère (TEA contre immédiat) ; mais si votre application Ratatui
  utilisait `tokio` + une machine à états, vous êtes déjà à mi-chemin de TEA.
* **Depuis Bubble Tea.** L’architecture Elm se transpose directement.
  `tea.Cmd` ↔ `Command` ; `tea.Sub` ↔ `Subscription` ; `tea.Model.Update`
  ↔ `Model.update` ; `tea.Model.View` ↔ `Model.view`. La principale
  différence : les commandes Verum sont typées par `Msg`, et non par
  `interface{}`.
* **Depuis Textual.** Les attributs réactifs deviennent des transitions `Msg`
  explicites dans `update`. Les règles CSS deviennent `Theme` + `Style` au
  moment du rendu. Les observateurs temporisés deviennent
  `Subscription.interval`.
