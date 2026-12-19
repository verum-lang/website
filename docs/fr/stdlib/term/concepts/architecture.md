---
sidebar_position: 1
title: Architecture
description: "L’architecture en sept couches du framework TUI de Verum et les raisons de cette organisation."
locale: "fr"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "cc13e5c9a2acb32b"
slug: "/fr/docs/stdlib/term/concepts/architecture"
---

# Architecture {#architecture}

`core.term` est décomposé en sept couches. Chaque couche a une responsabilité
unique et ne dépend que des couches situées en dessous d’elle, ce qui vous
permet d’intervenir exactement au niveau d’abstraction dont votre programme a
besoin.

```mermaid
flowchart TB
    subgraph L6["Couche 6 — Framework applicatif"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Couche 5 — Widgets"]
      W1["Block · Paragraph"]
      W2["List · Table · Tree"]
      W3["Canvas · Chart"]
      W4["Input · TextArea · Dropdown · Split"]
    end
    subgraph L4["Couche 4 — Mise en page"]
      Rect --> Constraint --> Flex --> Grid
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
      Termios --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Principes de conception {#design-principles}

1. **Réification plutôt que magie.** Les effets de bord sont des valeurs (`Command`, `Subscription`) interprétées par le runtime — `update` reste pur.
2. **Utiliser le langage.** Le framework est un consommateur de `core.async` (canaux, spawn, temporisateurs, annulation) et de `core.sync` (atomiques, futex), et non une réimplémentation.
3. **Composable plutôt que monolithique.** Les widgets sont de simples types dotés d’une méthode `render` ; les mises en page sont des fonctions pures allant de `Rect` + enfants vers `List<Rect>`.
4. **Les protocoles plutôt que l’héritage.** `Widget`, `StatefulWidget`, `Styled`, `Shape` sont de petits protocoles ; la composition remplace les hiérarchies de classes profondes.
5. **Unicode de qualité industrielle, toujours.** Les grappes de graphèmes constituent partout l’unité de navigation du curseur et de largeur d’affichage, jamais les octets UTF-8.

## Couche 0 — E/S brutes {#layer-0-raw-i-o}

Module : `core.term.raw`

| Fichier | Responsabilité |
|---|---|
| `termios.vr` | Sauvegarde et restauration de l’état du terminal POSIX via libSystem sur macOS et des ioctl directs sur Linux |
| `wincon.vr` | Console Host Windows / activation VT (`@ffi("kernel32")`) |
| `escape.vr` | `EscapeWriter` — assistants CSI / OSC / DCS / SS3 |
| `screen.vr` | Entrée/sortie de l’écran alternatif |
| `cursor.vr` | Forme et visibilité du curseur |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities` |
| `clipboard.vr` | Lecture/écriture du presse-papiers OSC 52 |

La déclaration libc de `termios.vr` est une dépendance d’implémentation
actuelle ; `core/term/event/source.vr` déclare également `poll` de libc. Les
gestionnaires de l’interpréteur hôte peuvent utiliser la libc, mais le code
terminal AOT généré doit respecter la [frontière stricte de cible](/fr/docs/architecture/no-libc-architecture) :
appels système directs sur Linux et points d’entrée libSystem autorisés sur
macOS. Ce tableau ne constitue pas une preuve qu’un programme terminal généré
est déjà conforme.

La couche brute n’alloue jamais et ne lit jamais l’entrée du terminal — elle se
contente d’écrire des octets. La lecture relève de la couche 1.

## Couche 1 — Événements {#layer-1-events}

Module : `core.term.event`

Un petit analyseur d’entrée à automate fini à pile traduit les flux d’octets en
événements structurés (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Deux interfaces
frontales existent :

* `EventStream` — synchrone, interrogation bloquante ou temporisée.
* `AsyncEventStream` implémente `AsyncIterator` pour `for await`. Sur Linux et macOS, il fournit également `next_event()` pour une branche de `select`.

Les événements souris sont analysés au format SGR étendu (1006) par défaut.
L’analyseur comprend aussi les encodages X10, Xterm normal et urxvt.

## Couche 2 — Style et couleur {#layer-2-style-color}

Module : `core.term.style`

`Color` est une somme de `Base16 | Ansi256 | Rgb | Hsl | Lab`. Le `ColorProfile`
du terminal cible est détecté une fois au démarrage ; `adapt_color()` abaisse
une `Color` vers la meilleure approximation du terminal à l’aide de la distance
perceptuelle CIELAB plutôt qu’avec une distance euclidienne RVB naïve, ce qui
préserve la luminosité apparente et la teinte sur les shells 16 couleurs.

Les thèmes sont de première classe : un `Theme` attribue des rôles sémantiques
(`surface`, `primary`, `accent`, `error`, `success`, `muted`) plutôt que des
couleurs brutes, de sorte qu’une application puisse basculer entre sombre et
clair à l’exécution en remplaçant le thème plutôt qu’en modifiant chaque
widget.

## Couche 3 — Rendu {#layer-3-rendering}

Module : `core.term.render`

Le moteur de rendu utilise un double tampon. À chaque image :

1. L’application dessine les widgets dans `next: Buffer`.
2. `flush_diff(prev, next)` émet les séquences d’échappement minimales pour
   faire passer le terminal de `prev` à `next`.
3. Les tampons sont échangés ; l’ancien `next` devient `prev`.

L’algorithme de diff possède trois chemins rapides :

* **Saut par ligne** — une ligne identique dans les deux tampons n’émet aucun octet.
* **Avancement naturel** — des cellules consécutives sur la même ligne ne nécessitent aucun déplacement du curseur.
* **Fusion CUF/CUB** — tout saut horizontal du curseur devient un unique `ESC [ n C` / `ESC [ n D`.

L’ensemble de l’image est enveloppé dans une sortie synchronisée Mode 2026 afin
que le terminal affiche soit la nouvelle image complète, soit la précédente
complète — jamais un état intermédiaire déchiré.

## Couche 4 — Mise en page {#layer-4-layout}

Module : `core.term.layout`

Trois moteurs de mise en page, chacun adapté à un problème différent :

* **`Constraint`** — solveur linéaire pour découper un rectangle selon `Length`, `Percentage`, `Ratio`, `Min`, `Max`, `Fill`. Le plus rapide.
* **`Flex`** — CSS Flexbox Level 1 complet, y compris le retour à la ligne multi-lignes, `flex-grow`, `flex-shrink`, et toutes les variantes de `justify-content` / `align-items` / `align-content`.
* **`Grid`** — CSS Grid Level 1 avec les unités `fr`, `minmax()` et les pistes `auto`.

Tous trois retournent `List<Rect>` — le moteur choisi est un détail
d’implémentation qui ne fuit pas dans les widgets.

## Couche 5 — Widgets {#layer-5-widgets}

Module : `core.term.widget`

Chaque widget implémente soit `Widget` (sans état — fonction pure de
`(self, Rect, Buffer)`), soit `StatefulWidget` (avec un type associé `State`).
La bibliothèque fournit actuellement vingt widgets ; consultez l’[index des
widgets](../widgets/overview.md) pour la liste complète.

## Couche 6 — Framework applicatif {#layer-6-app-framework}

Module : `core.term.app`

L’architecture Elm : `Model`, `update(msg) -> Command`, `view(frame)`,
`subscriptions() -> Subscription`. Le runtime interprète `Command` et
`Subscription` comme des valeurs — `update` est pur, tous les effets de bord
sont réifiés et exécutés sur le runtime asynchrone avec annulation structurée.

Voir [Le motif Elm dans Verum](./elm-pattern.md) pour un traitement complet.
