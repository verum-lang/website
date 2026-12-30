---
sidebar_position: 4
title: Rendu
description: "Cellules, tampons, calcul de différences, sortie synchronisée — comment une trame devient des octets pour le terminal."
locale: "fr"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/fr/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Guide conceptuel de core.term.render ; core-tests/term/render/viewport et le rendu de widgets sur Buffer sans terminal réussissent sous l'interpréteur (partial), tandis que core-tests/term/render/{diff, graphics} restent non vérifiés."
---

# Rendu {#rendering}

Une `Frame` est une vue en écriture seule sur un `Buffer`. Un `Buffer` est une
`List<RenderCell>` plate indexée par `y * width + x` (`core.term.render`
réexporte `RenderCell` sous le nom `Cell`). Chaque cellule stocke un groupe de graphèmes
étendu (texte UTF-8) ainsi que son `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // cluster étendu UAX #29, ex. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // seconde cellule d'un cluster large
};
```

## Démarrage rapide {#quick-start}

Allouez un `Buffer` sans tête, écrivez du texte stylé aux coordonnées des cellules et vérifiez les bornes :

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## Double tampon {#double-buffering}

Le `Terminal` possède deux tampons :

```mermaid
flowchart LR
    V[model.view] -->|écrit| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T[Octets du terminal]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` remplit `next`.
* `flush_diff` parcourt `prev` et `next` cellule par cellule et émet les séquences
  d'échappement minimales pour effectuer la transition `prev → next` sur le terminal réel.
* Les tampons sont échangés ; l'ancien `next` devient le nouveau `prev`.

Pour un modèle qui dessine directement, appelez `terminal.begin_frame()?` pour effacer le
tampon de dessin et récupérer les redimensionnements du terminal. Passez `terminal.frame_mut()` à
la vue, puis appelez `terminal.present()?` pour écrire les modifications et appliquer la
position de curseur demandée. `terminal.draw(callback)` exécute ces mêmes trois
étapes.

Après `terminal.init()?`, appelez `terminal.restore()` pour restaurer le curseur,
quitter l'écran alternatif et rétablir les paramètres d'entrée d'origine. La restauration
tente chaque étape acquise et retourne la première erreur d'E/S. Vous pouvez réessayer
après une erreur. Répéter une restauration réussie ne produit aucune sortie sur le terminal.

## Algorithme de diff {#diff-algorithm}

`flush_diff` dispose de trois chemins rapides :

| Chemin rapide | Déclencheur | Octets émis |
|---|---|---|
| **Saut de ligne** | Ligne entière identique dans `prev` et `next` | 0 |
| **Avance naturelle** | La cellule suivante est `(cursor_x + 1, cursor_y)` | 0 (juste la cellule) |
| **CUF/CUB unique** | Le déplacement est horizontal sur la même ligne | `ESC [ n C` ou `ESC [ n D` |
| Repli | Tout autre déplacement | `CUP (y;x)` absolu |

Les transitions de style sont regroupées : des cellules successives ayant le même style partagent
une seule séquence SGR. Lorsqu'un modificateur est *effacé* (par ex. passage de gras à
non gras), l'algorithme émet `CSI 0 m` pour réinitialiser puis rétablit
le style cible — la plupart des terminaux ne disposent pas d'un SGR sur un seul octet pour « retirer le gras ».

## Sortie synchronisée (Mode 2026) {#synchronized-output-mode-2026}

La trame entière est enveloppée :

```
ESC [ ? 2026 h   (début de mise à jour synchronisée)
 … tout le diff …
ESC [ ? 2026 l   (fin)
```

Les terminaux compatibles mettent en tampon l'intégralité de la séquence et soit valident de manière atomique,
soit restent sur l'ancienne trame — sans déchirement. Les terminaux incompatibles ignorent la
séquence de mode privé DECSET/DECRST (`?2026h` / `?2026l`) et affichent comme si elle n'existait pas.

## Largeurs de cellules (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (accessible via `Cell.width()`) est calculé par
`grapheme_width()`, qui approxime UAX #11 + UTS #51 :

* **0 colonne** — marques combinantes (Mn/Me, nombreux scripts), ZWJ, sélecteurs
  de variante, format BiDi, trait d'union conditionnel.
* **2 colonnes** — East Asian Wide / Fullwidth, idéogrammes unifiés CJC,
  syllabes hangul, Extended_Pictographic.
* **forçage de présentation emoji** — une base pictographique + `U+FE0F` (VS16)
  est forcée à 2 colonnes ; un pictographe + `U+FE0E` (VS15) revient à 1.
* **drapeaux** — deux symboles d'indicateur régional adjacents dans le cluster s'affichent
  ensemble sur 2 colonnes.

Les clusters larges occupent deux cellules adjacentes ; la seconde est marquée `skip` afin que le
moteur de rendu par diff n'émette pas un demi-glyphe parasite.

## Modes de fenêtre d'affichage {#viewport-modes}

```verum
// Réexporté par `core.term.render` sous le nom `Viewport` (alias de `RenderViewport`)
public type Viewport is
    | Fullscreen                       // prend le contrôle de tout le terminal
    | Inline { public height: Int }    // dernières `height` lignes, historique au-dessus
    | Fixed { public area: Rect };     // rectangle explicite, pour l'intégration
```

`core.term.render.viewport` définit `Viewport` (`RenderViewport`) pour modéliser
la géométrie de rendu en plein écran, en ligne et en zone fixe. Actuellement,
`Terminal.new()` initialise toujours `Fullscreen` et `Terminal.enter()` bascule
systématiquement vers l'écran alternatif ; les sessions en ligne et en zone fixe
doivent être gérées directement via `RawTerminal` et `Buffer` / `flush_diff`.

## Protocoles graphiques {#graphics-protocols}

Module : `core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` sélectionne automatiquement :

1. **Protocole graphique Kitty** (APC base64, prioritaire)
2. **Sixel** accepte les pixels RGB24. Les autres formats retournent `IoErrorKind.Unsupported` avant que le moteur de rendu n'écrive une séquence de contrôle.
3. **Images en ligne iTerm2** (OSC 1337)
4. **Repli Braille** (U+2800..U+28FF, fonctionne partout)

## Leviers de performance {#performance-knobs}

* **Allocations.** `Buffer.new(w, h)` alloue une `List<RenderCell>` de taille
  `w * h` ; le redimensionnement est rare. Évitez de construire des `Buffer`s jetables par trame —
  mutez le tampon de la trame sur place.
* **Ordre d'application du style.** `buf.set_style(rect, style)` modifie chaque cellule ;
  préférez passer directement le style cible à `Buffer.set_string` et `RenderCell.set_char`
  pour éviter la seconde passe.
* **Sensibilité du saut de ligne.** Si votre application redessine tout à l'identique
  à chaque trame, le chemin rapide au niveau ligne garantit qu'aucun octet n'est émis et que
  la boucle bloque dans `poll` pendant tout le budget de trame.
