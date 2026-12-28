---
sidebar_position: 12
title: CBGR
description: "Documentation Verum : CBGR (références générationnelles à capacités)."
locale: "fr"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/fr/docs/language/cbgr"
---

# CBGR — Références générationnelles à capacités {#cbgr-capability-based-generational-references}

**CBGR** (références générationnelles à capacités) est le mécanisme de sûreté mémoire par défaut de Verum pour les références `&T`.
Il détecte les accès après libération (*use-after-free*) et les doubles libérations (*double-free*) à l’exécution dans un **budget
de conception `< 15 ns`** par déréférencement (mesuré à **~1,2–1,7 ns** sur des en-têtes chauds) —
plus rapide qu’un `malloc`, plus lent qu’un accès registre.

Cette page explique le principe. Pour les détails des structures de données, voir
**[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)**.

## Le problème {#the-problem}

La gestion manuelle de la mémoire provoque des plantages lorsque vous déréférencez un pointeur après
que son objet a été libéré. Le ramasse-miettes résout ce problème en refusant de
libérer tant que l’objet reste atteignable ; le prix à payer est constitué de pics de latence
et d’une perte de contrôle.

Verum veut le contrôle _et_ la sûreté. CBGR est ce compromis.

## L’idée en un paragraphe {#the-idea-in-one-paragraph}

Chaque allocation sur le tas porte un petit **en-tête** muni d’un **compteur de
génération**. Chaque référence inclut une copie de la génération pour laquelle elle a été
émise. Lors d’un déréférencement, le moteur d’exécution compare les deux. S’ils
correspondent, l’objet est toujours celui pour lequel vous avez obtenu la référence, et
l’accès s’effectue. S’ils diffèrent, l’objet a été libéré (ou
révoqué) et l’accès est rejeté.

## À quoi ressemble une référence {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 octets :**

| Décalage | Taille | Champ          | Rôle                                       |
|---------:|-------:|----------------|--------------------------------------------|
|        0 | 8 o    | `pointer`      | adresse de l’objet                         |
|        8 | 4 o    | `generation`   | compteur lors de l’émission                |
|       12 | 4 o    | `epoch / caps` | époque de portée + vecteur de bits de capacité |

Pour les types non dimensionnés, les tranches, les objets de protocole et les références intérieures, le
moteur d’exécution utilise `FatRef<T>` — 32 octets au total. Il superpose trois champs au-dessus
d’un `ThinRef` : un mot de métadonnées de 8 octets (longueur pour les tranches, pointeur de vtable
pour `dyn`), un décalage de 4 octets (pour les références intérieures) et un champ réservé
de 4 octets pour l’alignement et un usage futur.

## À quoi ressemble un en-tête {#what-a-header-looks-like}

**`AllocationHeader` — 32 octets, `@repr(C, align(32))`, placé immédiatement avant la charge utile de l’objet (`core/mem/header.vr`) :**

| Décalage | Type | Champ | Rôle |
|---------:|------|-------|------|
| 0 | `UInt32` | `size` | taille de la charge utile en octets (hors en-tête) |
| 4 | `UInt16` | `alignment` | alignement utilisateur demandé (validé ≤ 4096) |
| 6 | `UInt16` | `base_offset` | adresse d’en-tête − base malloc (marge d’alignement avant) |
| 8 | `UInt32` | `generation` | compteur de génération courant (atomique ; incrémenté lors de la libération/révocation) |
| 12 | `UInt32` | `epoch_and_caps` | mot atomique compacté : `UInt16` époque (décalage 12, 16 bits faibles) + `UInt16` capacités (décalage 14, 16 bits forts) |
| 16 | `UInt32` | `type_id` | identifiant de type à l’exécution |
| 20 | `UInt32` | `flags` | drapeaux d’état d’allocation |
| 24 | `UInt32` | `ref_count` | compteur de références atomique (commence à 1) |
| 28 | `UInt32` | `total` | étendue totale du malloc (marge avant + en-tête 32 octets + taille utilisateur) |

`generation` (`UInt32` au décalage 8) et `epoch_and_caps` (`UInt32` au
décalage 12) sont adjacents sur une frontière de 8 octets afin de tenir dans
un unique chargement atomique `Acquire` de 64 bits sur le chemin critique ;
libérer ou révoquer un objet les met à jour avec ordonnancement `Release`/`AcqRel`.
Voir **[architecture → fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals#allocationheader)**
pour la disposition exacte des bits.

## La vérification {#the-check}

Dans le code utilisateur, les références ordinaires `&T` et `&mut T` embarquent
automatiquement la validation CBGR, tandis que `&checked T` élide les vérifications à
l'exécution dès que l'analyse d'échappement prouve la sûreté :

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

Conceptuellement, chaque déréférencement de Niveau 0 effectue une vérification de génération et d'époque :

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

Trois chargements, une comparaison, un branchement conditionnel — maintenant la
validation de Niveau 0 bien en deçà du budget de conception `< 15 ns` de Verum
(modèle de références à trois niveaux). Le mécanisme lui-même est décrit dans
[Architecture → fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals).

En AOT natif de niveau 1, la validation à l'exécution (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) et la
révocation (`verum_cbgr_invalidate`) vérifient l'appartenance aux allocations
actives sous le verrou du compartiment du registre d'allocations avant de lire
les champs de génération, d'époque ou de capacités. Cela prévient les fautes
sur les allocations non mappées ou libérées (y compris les grandes pages
rendues au système) et élimine les courses TOCTOU de retrait concurrent sans
masquage de signaux ni lectures d'en-tête non contrôlées après validation.

Le déréférencement vérifié via `ThinRef<T>.try_deref` ou `deref_thin` renvoie
une garde `affine` à portée limitée `ThinRefGuard<T>` (`Deref<Target = T>`,
`as_ref`, `as_ptr`, `release` et `Drop`). Après avoir rejeté les pointeurs nuls
et l'absence de capacité de lecture, il publie un pointeur de danger avec
ordonnancement `SeqCst` avant d'exécuter la validation complète de génération
et d'époque sur tous les niveaux d'exécution y compris AOT (sans contournement
limité au test de nullité) et conserve l'emplacement de danger pendant toutes
les lectures jusqu'à sa destruction, liant statiquement les emprunts dérivés à
la portée de la garde. `Heap<T>.drop` et `cbgr_dealloc` révoquent la génération
immédiatement tout en différant la destruction de la charge utile et la
désallocation physique jusqu'à la libération des gardes de danger actives, avec
récupération déterministe lors de la destruction de la dernière garde
protectrice.

## Pourquoi ne pas se contenter de vérifier les bornes ? {#why-not-just-bounds-check}

La vérification des bornes empêche l’indexation hors limites ; elle ne fait rien contre
les pointeurs périmés après libération. Inversement, CBGR empêche l’accès par pointeur périmé
mais ne vérifie pas lui-même les bornes des indices. Ce sont des mécanismes de sûreté
orthogonaux — et Verum utilise les deux.

## Bouclage du compteur de génération {#generation-wraparound}

Les générations sont sur 32 bits. À raison d’une allocation par objet et par nanoseconde,
le bouclage prend environ 4,3 secondes. Pour éviter la réutilisation d’une génération alors que
d’anciennes références y pointent encore, l’allocateur utilise des **époques** : lorsqu’une
génération sur 32 bits boucle, un CAS atomique fait avancer l’époque sur 16 bits et
réinitialise la génération (les époques avancent explicitement lors du bouclage, et non
sur une horloge périodique en arrière-plan), invalidant les références estampillées avec
des époques antérieures. Ceci est géré automatiquement par le moteur d’exécution.

## Bits de capacité {#capability-bits}

Le mot `epoch / caps` d’une référence est partitionné entre l’identifiant
d’époque et **huit bits de capacité**, tirés d’un ensemble fixe avec
**atténuation monotone** (des capacités ne peuvent qu’être retirées à mesure que
la référence circule) :

| Bit | Nom | Signification |
|-----|-----|---------------|
| 0 | `READ`       | lectures autorisées (activé pour toute référence vivante) |
| 1 | `WRITE`      | écritures autorisées |
| 2 | `EXECUTE`    | la cible est appelable |
| 3 | `DELEGATE`   | peut être transmise à un autre contexte |
| 4 | `REVOKE`     | le détenteur peut révoquer les copies en circulation |
| 5 | `BORROWED`   | il s’agit d’un emprunt, pas d’un propriétaire |
| 6 | `MUTABLE`    | sémantique `&mut` (accès exclusif) |
| 7 | `NO_ESCAPE`  | indication d’optimisation — ne peut pas s’échapper |

C’est ainsi que `Database with [Read]` devient une valeur à l’exécution — la
référence `Database` a le bit `Write` mis à zéro, et un appel à
`Database.write(...)` échoue à une vérification de capacité qui se résume à un ET plus
un branchement (~1 ns).

À la compilation, le sous-typage de capacités impose une atténuation monotone dans
un seul sens :

    une valeur [ReadWrite] là où [Read] est requis    accepté
    une valeur [Read] là où [ReadWrite] est requis    error<E411>

`ReadWrite` accorde `Read` et `Write`, et `Admin` accorde tout, donc
céder une capacité ne demande aucune cérémonie — passez simplement la valeur. En acquérir
une est refusé : « une capacité peut être cédée, jamais acquise ».

Aux points d’appel, l’atténuation s’opère directement d’après l’ensemble de
capacités déclaré par le paramètre. Les références peuvent également être
atténuées explicitement via `r.attenuate(Capability.ReadOnly)` ou
`r.attenuate(Capability.ReadWrite)`, ce qui encode un masque binaire de
capacités CBGR faisant autorité (`READ` ou `READ | WRITE`) et impose une
non-extension monotone au niveau 0 (interpréteur VBC) comme au niveau 1 (AOT
natif) sur `ThinRef`, `FatRef`, les emplacements projetés et les emprunts de
champs exposés. Atténuer une référence en lecture seule ou déjà atténuée avec
`Capability.ReadWrite` ne redonne jamais la permission d’écriture, et les
capacités non prises en charge ou les masques binaires falsifiés sont rejetés
explicitement lors de la génération de code, du décodage du bytecode, du
dispatch de niveau 0 et de l’abaissement de niveau 1. Les autorisations locales
d’emprunt en lecture seule sont également appliquées nativement lors des
écritures brutes de largeur fixe (`store_byte`, `store_i32`, `store_i64` et
`*ptr = value`), si bien qu’un pointeur dérivé d’un emprunt immuable ne peut pas
contourner la protection en lecture seule.

## Quand la vérification est élidée {#when-the-check-is-elided}

Le compilateur émet la vérification CBGR complète (visant `< 15 ns`) pour
`&T`. Il n’émet **rien** pour `&checked T` — l’analyse d’échappement
(l’une des onze analyses à la compilation dans `verum_cbgr`) a prouvé
que la vérification était inutile. La preuve est attestée dans les artefacts de
compilation ; vous pouvez inspecter quelles références ont été promues avec :

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
```

Ou affichez toute la suite d’analyses avec `verum analyze --all`. Sur
du code idiomatique, le taux de promotion typique est de 60 à 95 %.

## Exécution par niveaux {#tiered-execution}

Dans l’interpréteur VBC, les vérifications CBGR s’exécutent en logiciel. Dans le moteur
AOT LLVM, elles sont abaissées en instructions natives et fréquemment
fusionnées par l’optimiseur LLVM lorsqu’elles sont adjacentes ou situées dans des
boucles serrées. Dans les noyaux GPU, CBGR est désactivé par construction (les noyaux
opèrent sur une arène mémoire distincte avec des accès vérifiés statiquement).

## Chiffres de performance {#performance-numbers}

Le budget architectural de Verum pour la validation CBGR de Niveau 0 est
`< 15 ns` par vérification. Les microbenchmarks Criterion dans
`crates/verum_cbgr/benches/production_targets.rs` mesurent les routines de
validation sur le chemin critique bien en deçà de ce budget :

| Opération | Mesuré / cible | Notes |
|-----------|----------------|-------|
| Déréférencement `&checked T` / `&unsafe T` | `0 ns` de surcoût de vérification | Vérifié à la compilation ou preuve manuelle ; aucun chargement d’en-tête CBGR |
| Vérification CBGR `&T` valide | `~1,6 ns` (cible `< 15 ns`) | Validation génération + époque sur en-tête chaud |
| Vérification CBGR `&T` invalide | `~1,2 ns` | Rejet sur chemin rapide lors d’une discordance de génération |
| Lot de 100 vérifications `&T` | `~1,25 ns` / vérification | Validation d’en-tête amortie en cache chaud |

Re-mesurez sur votre matériel cible avec `cargo bench -p verum_cbgr --bench production_targets`.
L’en-tête est placé de manière adjacente à l’allocation afin que les schémas d’accès typiques
le maintiennent dans la même ligne de cache que la charge utile.

## Modèle mental {#mental-model}

Voyez CBGR comme l’**échange d’un faible surcoût constant sur chaque
déréférencement de référence contre l’élimination complète de toute une classe
de vulnérabilités CVE**. À quelques nanosecondes par vérification, ce surcoût est
imperceptible dans la majorité du code. Pour les boucles critiques, l’analyse d’échappement élide la vérification. Pour le code où elle ne le peut pas, vous pouvez demander
explicitement `&checked T` et laisser le compilateur vous indiquer ce qui
doit être restructuré.

## Voir aussi {#see-also}

- **[Références](/fr/docs/language/references)** — les trois niveaux du point de vue
  de l’utilisateur.
- **[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** — le
  moteur d’exécution, l’algorithme d’analyse d’échappement et les détails d’implémentation.
- **[Outillage → analyze](/fr/docs/tooling/cli)** — exécuter le rapport de
  promotion CBGR.
