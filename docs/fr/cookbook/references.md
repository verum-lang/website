---
title: "Quand utiliser &checked T vs &T vs &unsafe T"
description: "Trois niveaux de référence, une seule décision."
locale: "fr"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/fr/docs/cookbook/references"
---

# Niveaux de référence — arbre de décision {#reference-tiers-a-decision-flowchart}

**Dans l’ordre, posez-vous les questions suivantes :**

### 1. Est-ce que les 1,2–1,7 ns par déréférencement m’importent ? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **Non** → utilisez `&T`. Le choix par défaut pour plus de 90 % du code.
- **Oui** → continuez.

### 2. Le compilateur peut-il prouver que la référence ne survit jamais à sa cible ? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Oui, automatiquement** — l’analyse d’échappement promeut `&T` vers `&checked T`.
  Coût : 0 ns. Vous n’avez rien à faire.
- **Oui, mais je veux le garantir** — demandez explicitement `&checked T`.
  Si l’analyse d’échappement ne peut pas prouver l’absence d’échappement, le
  compilateur refuse la promotion au lieu de se rabattre silencieusement sur une
  vérification à l’exécution.
- **Non, et je suis prêt à le prouver moi-même** → `&unsafe T`.

### 3. Sinon {#3-otherwise}

`&T`. À **1,2–1,7 ns** (bien en deçà de la cible de 15 ns), la vérification est
invisible dans la quasi-totalité du code.

## Démarrage rapide {#quick-start}

Utilisez les références `&T` par défaut pour les API courantes et `&checked T`
de manière explicite lorsque vous souhaitez une vérification d’échappement sans
surcoût à la compilation :

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Comparaison des trois niveaux {#three-tier-comparison}

| Niveau | Syntaxe | Coût par déréférencement | Autorité de sûreté | Déclencheurs / cas d’usage typiques |
|---|---|---|---|---|
| **Niveau 0** | `&T` / `&mut T` | ~1,2–1,7 ns (cible &lt; 15 ns) | Vérification CBGR génération + époque à l’exécution | Choix par défaut pour plus de 90 % du code ; références stockées dans des collections, retournées ou traversant des frontières opaques |
| **Niveau 1** | `&checked T` / `&checked mut T` | 0 ns | Analyse d’échappement à la compilation | Boucles internes critiques et noyaux numériques lorsque vous souhaitez une erreur de compilation si un emprunt s’échappe accidentellement |
| **Niveau 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Preuve `// SAFETY:` documentée par l’appelant | Frontières FFI, allocateurs personnalisés dans `core.mem` et structures de données sans verrou vérifiées |

---

## Cas par défaut {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // déréférencement vérifié par CBGR
}
```

95 % du temps, c’est ce que vous voulez. L’analyse d’échappement élimine
généralement la vérification lors de la compilation AOT.

---

## `&checked T` explicite {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Utilisez `&checked T` lorsque :

- La fonction se trouve sur un chemin critique en performance (confirmé par profilage).
- Vous voulez que le compilateur refuse du code qui nécessiterait des vérifications
  à l’exécution.
- L’appelant détient naturellement une référence pendant toute la durée de l’appel
  (locale à la pile, sans stockage intermédiaire).

Lorsque l’analyse d’échappement ne peut pas établir qu’une référence `&checked T`
reste dans la durée de vie de sa cible — par exemple si elle est stockée dans un
champ mutable, s’échappe de sa portée ou franchit une frontière opaque — le
compilateur refuse la promotion. Conservez `&T` sur ces sites, restructurez le
code pour éviter que l’emprunt ne s’échappe, ou utilisez `&unsafe T` accompagné
d’un argument de sûreté explicite. Consultez
[outillage → LSP](/fr/docs/tooling/lsp#diagnostics) pour la présentation des
diagnostics du compilateur.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: les appelants garantissent dst.len() >= src.len() et que
    // les régions ne se chevauchent pas.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Utilisez `&unsafe T` lorsque :

- Vous écrivez des enveloppes FFI — les pointeurs proviennent de code C.
- Vous implémentez des primitives dans `core.mem`.
- Vous avez besoin d’un coût nul ET le compilateur ne peut pas prouver la sûreté
  ET vous savez formuler dans un commentaire pourquoi c’est sûr.

Chaque utilisation de `&unsafe T` doit être justifiée. Convention :

```verum
// SAFETY: <l'invariant sur lequel vous vous appuyez, et comment il est garanti>.
let out: &unsafe T = ...;
```

---

## Inspection de la promotion {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = `&T` avec une vérification CBGR à l’exécution.
- **Tier 1** = `&checked T` (explicite ou promue automatiquement).
- **Tier 2** = `&unsafe T`.

Un faible taux de promotion sur une fonction chaude signifie que le compilateur
a dû conserver la vérification. Examinez pourquoi — parmi les raisons courantes
signalées par `--escape` :

- La référence s’échappe de sa portée ou est stockée dans un champ mutable.
- Elle franchit une frontière async/await ou de gestion d’exceptions.
- Elle est passée à une fonction externe ou traverse une frontière opaque
  (fermetures, objets de protocole).
- L’allocation ne domine pas toutes les utilisations ou l’indice de confiance
  tombe sous le seuil de promotion.

---

## Idiomes {#idioms}

### Emprunt éphémère dans une boucle {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item est &Item, promu
    process(item);
}
```

Presque toujours un `&checked` à coût nul.

### Référence stockée → prenez-en plutôt la propriété {#stored-reference-own-it-instead}

```verum
// Est accepté par l'analyseur, mais `'a` est ignoré — il ne garantit rien
type Cache<'a> is { data: &'a Map<Key, Value> };

// Exprimez votre intention : l'enregistrement possède un handle compté
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` stocke un handle sur le tas avec comptage de références ; `&T`
transporte une `ThinRef` de 16 octets (pointeur + génération +
époque/capacités) ou une `FatRef` de 32 octets. Pour les enregistrements de
longue durée de vie, détenir un `Shared<T>` exprime proprement la frontière de
propriété et évite de maintenir des références au Tier 0.

### Appels chaînés {#chained-methods}

```verum
user.address.city.name       // chaque déréf `.` coûte 1,2–1,7 ns sauf promotion
```

L’optimiseur regroupe généralement les vérifications CBGR adjacentes en une
seule validation en tête de chaîne.

---

## Voir aussi {#see-also}

- **[Langage → CBGR](/fr/docs/language/cbgr)** — fonctionnement de la vérification.
- **[Architecture → Mécanismes internes de CBGR](/fr/docs/architecture/cbgr-internals)**
  — structures de données, analyse d’échappement, algorithme de promotion.
- **[Performance](/fr/docs/guides/performance)** — quand même 1,2–1,7 ns comptent.
