---
title: "Quand utiliser `&checked T` vs `&T` vs `&unsafe T`"
description: "Trois niveaux de référence, une seule décision."
locale: "fr"
canonicalId: "cookbook/references"
canonicalSha256: "4c2f3beb60e872c1"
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
  Si le compilateur ne parvient pas à le prouver, vous obtenez une erreur vous
  indiquant exactement ce qui pose problème.
- **Non, et je suis prêt à le prouver moi-même** → `&unsafe T`.

### 3. Sinon {#3-otherwise}

`&T`. À **1,2–1,7 ns**, la vérification est invisible dans la quasi-totalité du code.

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

Si le compilateur ne peut pas prouver la sûreté, la fonction est rejetée —
c’est l’engagement. La transcription qui l’illustrait sur cette page a été
retirée plutôt que corrigée : chaque transcription `error[V####]: ... --> file:line:col`
vérifiée ailleurs sur ce site s’est avérée fabriquée dans sa forme (la véritable
sortie de `verum verify` est un rapport par fonction avec un contre-exemple brut,
et non un diagnostic ancré à la source — consultez
[outillage → LSP](/fr/docs/tooling/lsp#diagnostics) pour un exemple capturé),
et ce cas précis n’avait pas été reproduit indépendamment avant la découverte de
ce problème.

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

```
function             total   tier0   tier1   tier2   promoted
process                  42       3      39       0     39/42 (92.9%)
tight_loop                8       0       8       0      8/8  (100%)
vec_sum                  64      44      18       2     18/64 (28.1%)
```

- **tier0** = `&T` avec une vérification CBGR (références générationnelles à capacités) à l’exécution.
- **tier1** = `&checked T` (ou promue).
- **tier2** = `&unsafe T`.

Un faible taux de promotion sur une fonction chaude signifie que le compilateur
a dû conserver la vérification. Examinez pourquoi — c’est souvent parce que :

- La référence est stockée dans un enregistrement (rompt le suivi d’échappement).
- Elle est retournée par une fonction dont toutes les entrées sont détenues en
  propre (rien à emprunter).
- Elle traverse une frontière de fonction opaque (fermetures, objets de
  protocole, suspensions asynchrones).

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

L’utilisation de `Shared<T>` comporte un pointeur + un compteur de références ;
`&T` comporte un pointeur + une génération + une époque et des capacités. En
pratique, la version `Shared` s’inline mieux.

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
