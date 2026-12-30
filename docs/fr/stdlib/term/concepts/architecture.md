---
sidebar_position: 1
title: Architecture
description: "L’architecture en sept couches du framework TUI de Verum et les raisons de cette organisation."
locale: "fr"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/fr/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Guide conceptuel d'architecture pour core.term ; 30 suites sur 33 couvrant les couches 0 à 6 réussissent sous l'interpréteur (raw/capabilities et app/accessibility complete, app/command stable, 18 widgets sur 19 partial), tandis que render/{diff, graphics} et widget/canvas restent non vérifiés."
---

# Architecture {#architecture}

`core.term` est décomposé en sept couches. Chaque couche possède une
responsabilité unique et ne dépend que des couches inférieures, ce qui vous
permet d'intervenir exactement au niveau d'abstraction requis par votre
programme.

```mermaid
flowchart TB
    subgraph L6["Couche 6 — Framework d’application"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Couche 5 — Widgets"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Couche 4 — Mise en page"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Couche 3 — Rendu"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Couche 2 — Style"]
      Color --> Style --> Theme
    end
    subgraph L1["Couche 1 — Événements"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Couche 0 — E/S brutes"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Démarrage rapide {#quick-start}

Composez directement les couches 2, 3 et 4 (`Style`, `Buffer` et `Rect`) sans démarrer la boucle d’événements de la couche 6 :

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Principes de conception {#design-principles}

1. **Réification plutôt que magie.** Les effets de bord sont des valeurs (`Command`, `Subscription`) interprétées par l'environnement d'exécution — `update` reste pur.
2. **S'appuyer sur le langage.** Le framework s'appuie directement sur les protocoles `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` et `AsyncIterator` de `core.async`, ainsi que sur les temporisateurs `core.time.Instant` — sans introduire de runtime distinct ni de primitives `core.sync`.
3. **Composable, pas monolithique.** Les widgets sont de simples types dotés d'une méthode `render` ; les mises en page sont des fonctions pures associant un `Rect` et des contraintes ou pistes enfants à `List<Rect>` (ou `List<List<Rect>>` pour `GridLayout`).
4. **Protocoles plutôt qu'héritage.** `Widget`, `StatefulWidget`, `Styled` et `Shape` sont de petits protocoles ; la composition remplace les hiérarchies profondes de classes.
5. **Unicode de qualité industrielle, partout.** Les grappes de graphèmes constituent partout l'unité de navigation du curseur et de largeur d'affichage, et non les octets UTF-8.

## Couche 0 — E/S brutes {#layer-0-raw-i-o}

Module : `core.term.raw`

| Fichier | Responsabilité |
|---|---|
| `termios.vr` | `PosixTerminal` — sauvegarde et restauration de l'état terminal POSIX via `core.sys.darwin.libsystem` sous macOS et appels système directs `ioctl` (`TCGETS`/`TCSETSF`) sous Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing via `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — utilitaires et constructeurs de séquences CSI / OSC / DCS |
| `screen.vr` | Entrée/sortie d'écran alternatif, requêtes de taille du terminal (`get_terminal_size`) et requête de position du curseur (`query_cursor_position`) |
| `cursor.vr` | Déplacement du curseur, sauvegarde/restauration, visibilité, forme (`CursorShape`) et requête DSR de position |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, plus requête de couleur de fond OSC 11 (`query_background_color`) |
| `clipboard.vr` | Écriture/lecture du presse-papiers OSC 52 (`clipboard_set`, `clipboard_get`) |

Ni `core.term.raw` ni `core.term.event.source` ne déclarent directement la
libc : sous Linux, le contrôle de mode terminal, les lectures, écritures et
l'attente passent par des appels directs `core.sys.linux.syscall` (`ioctl`,
`read`, `write`, `ppoll`) ; sous macOS, ils passent par la frontière
documentée `core.sys.darwin.libsystem` ; sous Windows, ils emploient
`core.sys.windows.kernel32`. Consultez la
[frontière cible stricte](/fr/docs/architecture/no-libc-architecture) pour les
règles de plateforme régissant les programmes AOT générés.

`RawTerminal` étend `Read + Write` : les backends mettent en tampon les
séquences d'échappement sortantes et fournissent des lectures d'octets bruts
ainsi que des assistants de réponse bornée dans le temps (`blocking_read`,
`poll_read`, `query_cursor_position`, `query_background_color`), tandis que le
décodage des flux d'octets en événements structurés relève de la couche 1.

## Couche 1 — Événements {#layer-1-events}

Module : `core.term.event`

Un analyseur d'entrée à automate fini (`InputParser`) traduit les flux
d'octets en événements structurés (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Deux interfaces sont
proposées :

* `EventStream` — synchrone, lecture bloquante (`read`) ou interrogation avec délai (`poll`, `poll_result`).
* `AsyncEventStream` — implémente `AsyncIterator` (pour `for await`) et `Stream`, et fournit `next_event()` pour une branche `select` sous Linux, macOS et Windows.

Les événements souris sont décodés au format SGR Extended (Mode 1006,
`CSI < ... M/m`) via `parse_sgr_mouse`. `RawTerminal.set_mouse_capture(true)`
active le suivi normal, le suivi de tous les événements et l'encodage SGR
Extended (`?1000h`, `?1003h`, `?1006h`) afin que les terminaux rapportent les
entrées souris au format SGR.

## Couche 2 — Style et couleur {#layer-2-style-color}

Module : `core.term.style`

`Color` est un type somme couvrant `Reset`, les 16 couleurs ANSI de base
nommées (`Black` à `White`, plus `DarkGrey` et `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)` et `FromHsl(Hsl)`. Le `ColorProfile` du terminal cible est
détecté au démarrage ; `adapt_color()` abaisse une `Color` vers la meilleure
approximation du terminal selon la distance perceptuelle CIELAB (`Lab`, via
`Rgb.to_lab()`) plutôt que par distance euclidienne RGB naïve, préservant la
luminosité apparente et la teinte sur les terminaux 16 couleurs.

Les thèmes sont de première classe : un `Theme` associe des rôles stylistiques
sémantiques (`surface`, `surface_dim`, `primary`, `secondary`, `error`,
`warning`, `success`, `info`, `text`, `text_muted`, `selection`, `cursor` et
rôles de bordure) plutôt que des couleurs brutes, permettant à une application
de basculer entre mode sombre et clair à l'exécution en remplaçant le thème
sans retoucher chaque widget.

## Couche 3 — Rendu {#layer-3-rendering}

Module : `core.term.render`

Le moteur de rendu utilise un double tampon. À chaque image :

1. L'application dessine les widgets dans `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` émet les séquences d'échappement
   minimales pour faire passer le terminal de `prev` à `next`.
3. Les tampons permutent ; l'ancien `next` devient `prev`.

L'algorithme de différence dispose de trois chemins rapides :

* **Saut par ligne** — une ligne identique dans les deux tampons n'émet aucun octet.
* **Avancement naturel** — des cellules consécutives sur une même ligne ne requièrent aucun déplacement du curseur.
* **Fusion CUF/CUB** — tout saut horizontal du curseur devient un unique `ESC [ n C` / `ESC [ n D`.

L'image entière est encadrée par la sortie synchronisée Mode 2026
(`begin_sync` / `end_sync`) afin que le terminal affiche soit la nouvelle
image complète, soit la précédente complète — jamais un état intermédiaire
déchiré.

## Couche 4 — Mise en page {#layer-4-layout}

Module : `core.term.layout`

Trois moteurs de mise en page, chacun adapté à un besoin précis :

* **`TermLayout` (`Layout`)** — solveur de contraintes en 5 passes découpant un rectangle selon `LayoutConstraint` (`Constraint`) : `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Le plus rapide.
* **`FlexLayout`** — CSS Flexbox Niveau 1, avec retour à la ligne multi-lignes (`FlexWrap`), `grow`, `shrink` et les modes d'alignement `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Niveau 1 avec les variantes `GridTrack` `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` et `Auto` (dimensionné comme `Fr(1.0)`), plus les espacements entre colonnes et lignes.

`TermLayout.split` et `FlexLayout.compute` retournent `List<Rect>`, tandis que
`GridLayout.compute` retourne une grille 2D `List<List<Rect>>` indexée par
`cells[row][col]` — les widgets consomment de simples zones `Rect` quel que
soit le moteur qui les a calculées.

## Couche 5 — Widgets {#layer-5-widgets}

Module : `core.term.widget`

Dix-huit des dix-neuf widgets intégrés implémentent soit `Widget` (sans état —
`render(&self, area: Rect, buf: &mut Buffer)`), soit `StatefulWidget` (avec un
type associé `type State` et
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), tandis que
`TermSplit` (`core.term.widget.split`) expose directement `layout(...)` et
`render_divider(...)`. Consultez
[l'index des widgets](../widgets/overview.md) pour la liste complète.

## Couche 6 — Framework d’application {#layer-6-app-framework}

Module : `core.term.app`

L'architecture Elm : `Model` (`type Msg`,
`update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, plus les méthodes par défaut optionnelles
`init`, `handle_event`, `subscriptions` et `on_quit`), piloté par `run` ou
`run_async`. L'environnement interprète `Command` et `Subscription` comme des
valeurs — `update` demeure pur tandis que les nœuds `AppPlan` actifs progressent
de façon coopérative sur la boucle d'interface via `noop_context()`. `core.term.app` fournit
également des invites interactives (`confirm`, `select`, `input`,
`multi_select`, `password`) ainsi que les zones sémantiques OSC 133
(`SemanticZone`, `write_semantic_zone`).

Voir [Le motif Elm en Verum](./elm-pattern.md) pour une présentation complète.
