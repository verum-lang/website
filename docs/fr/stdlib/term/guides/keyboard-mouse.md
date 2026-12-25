---
sidebar_position: 4
title: Clavier et souris
description: "Gérer les entrées à chaque niveau — du filtrage de motifs sur KeyCode à la souris SGR."
locale: "fr"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "18ee3b7d2337a064"
slug: "/fr/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "Guide sur la gestion du clavier et de la souris SGR dans core.term.event ; core-tests/term/event/{keys, types} restent non vérifiés dans INVENTORY.md."
---

# Clavier et souris {#keyboard-mouse}

## Événements clavier {#key-events}

Une entrée clavier arrive sous la forme `Event.Key(ke)`. Lisez son code de touche avec
`ke.code()` et testez ses drapeaux de modificateurs avec `ke.modifiers()`. L'`InputParser`
ANSI émet `KeyEventKind.Press` pour les séquences de touches qu'il reconnaît.

### Filtrage de motifs {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // la variante est `Fn`, pas `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Motifs courants {#common-patterns}

* **Navigation de style Vim** — `KeyCode.Char('j') | KeyCode.Down` dans une seule branche.
* **Raccourcis globaux** — interceptez avant la répartition par mode dans `handle_event` :
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Changements de mode** — stockez un `Mode` dans votre modèle et filtrez dessus en premier.

## Événements souris {#mouse-events}

En mode SGR, un rapport de souris arrive sous la forme `Event.Mouse(me)`. L'analyseur
convertit la colonne et la ligne en base 1 du terminal en une position en base 0.
Utilisez `me.kind()` pour distinguer les actions des boutons, les déplacements et la molette. Shift,
Alt et Ctrl restent accessibles via `me.modifiers()`.

Variantes de `MouseEventKind` :

* `Down(button)` / `Up(button)` / `Drag(button)` avec `button: Left | Right | Middle`
* `Moved` — pointeur sur le terminal sans bouton enfoncé
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Détection de zone {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // clic à l'intérieur du widget
}
```

### Gestion du glisser-déposer {#drag-handling}

Conservez un drapeau `dragging: Bool` dans l'état et utilisez `Drag(button)` tant qu'il est
actif. La méthode `handle_mouse` du widget `Split` illustre ce motif.

## Événements de collage {#paste-events}

Si le collage encadré (bracketed paste) est activé (par défaut dans le framework d'application), l'ensemble
du contenu collé arrive en un seul `Event.Paste(Text)` — jamais
entrelacé avec des frappes clavier. Cela est important pour les invites de mot de passe et toute
saisie susceptible d'être exploitée par une usurpation de collage.

## Événements de focus {#focus-events}

`Event.FocusGained` / `Event.FocusLost` sur les terminaux prenant en charge le mode 1004.
Utile pour :

* mettre en pause les animations / minuteurs lorsque la fenêtre est en arrière-plan
* afficher un marqueur « édition en cours » pour les invites shell
* rafraîchir des données qui ont pu changer pendant la perte de focus

## Répartiteurs par défaut {#default-dispatchers}

Les widgets dotés d'une gestion clavier intégrée exposent `handle_key(ke)` qui retourne
`Bool` :

| Widget | Raccourcis |
|---|---|
| `TextInput` | Style Emacs (voir [référence](../reference/api-widgets.md#textinput)) |
| `TextArea` | Style Emacs simplifié + Entrée insère un saut de ligne |
| `Dropdown` | Haut/Bas/PgPréc/PgSuiv/Début/Fin/Entrée/Échap/Retour arrière pour la recherche |
| `Split` via `SplitState.handle_resize_key` | Redimensionnement avec Ctrl+Flèche |

Votre `handle_event` doit :

1. Distribuer d'abord les raccourcis globaux.
2. Router vers le `handle_key` du widget ayant le focus.
3. Revenir aux actions au niveau de l'application en dernier recours.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Global
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Par widget focalisé
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Puis dans `update` :

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
