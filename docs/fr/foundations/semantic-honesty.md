---
sidebar_position: 2
title: Honnêteté sémantique
description: Les noms de types désignent ce que les valeurs signifient, et non la manière dont elles sont stockées.
locale: "fr"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "79bd9957b59478c5"
slug: "/fr/docs/foundations/semantic-honesty"
---

# Honnêteté sémantique {#semantic-honesty}

> Un nom de type est une promesse sur **ce qu’une valeur signifie**,
> et non sur **la manière dont elle est stockée**.

Cette règle unique, appliquée avec constance, explique pourquoi Verum
se lit ainsi — et constitue le premier des
[principes de conception](/fr/docs/foundations/principles) du langage.
Cette page en explique le sens, le coût et ce qu’elle interdit.

## Le problème des noms opérationnels {#the-problem-with-operational-names}

Dans la plupart des langages systèmes, la collection par défaut
s’appelle `Vec<T>` (Rust), `vector<T>` (C++) ou `ArrayList<T>` (Java).
Le nom décrit l’agencement en mémoire : un tableau dynamique à
stockage contigu.

Or les utilisateurs d’une API se soucient rarement de l’agencement
mémoire. Ce qui leur importe, c’est :

- que la collection soit ordonnée ;
- qu’ils puissent ajouter à la fin en temps amorti O(1) ;
- qu’ils puissent indexer en O(1).

Ils n’ont pas besoin de savoir si le stockage est contigu, s’il utilise
une croissance géométrique ou s’il alloue sur le tas. Ce sont des choix
d’implémentation.

Lorsque le nom *est* l’implémentation, trois coûts s’accumulent :

1. **Renommage comme refactorisation.** Passer de `Vec` à `VecDeque`
   parce que vous ajoutez désormais aussi en tête oblige à modifier
   chaque site d’appel — même ceux qui exigent uniquement que le type
   soit ordonné.
2. **API publiques perméables.** Une signature de fonction
   `fn process(xs: &Vec<Int>)` interdit aux appelants de passer un
   `SmallVec`, même si le corps de la fonction ne touche jamais à la
   queue ni à la capacité.
3. **Dérive documentaire.** Les noms de types deviennent des indices
   de micro-optimisation plutôt que des garanties comportementales. Les
   lecteurs ne peuvent plus savoir si `HashMap` a été choisi pour son
   temps moyen en O(1) ou simplement parce que le programmeur ne
   connaissait qu’un seul type de table associative.

Lorsque le nom *est le sens*, l’implémentation peut évoluer — et c’est
précisément ce qu’elle fait.

## Comment Verum nomme les concepts {#how-verum-names-things}

| Concept                           | Type            | Nom rejeté       |
|-----------------------------------|-----------------|------------------|
| Collection ordonnée               | `List<T>`       | `Vec`, `ArrayList` |
| Table d’association clé-valeur    | `Map<K, V>`     | `HashMap`, `Dict` |
| Collection non ordonnée           | `Set<T>`        | `HashSet`         |
| Table d’association ordonnée      | `BTreeMap<K,V>` | `TreeMap`         |
| File à double extrémité           | `Deque<T>`      | `VecDeque`        |
| File de priorité                  | `BinaryHeap<T>` | `PriorityQueue`   |
| Texte UTF-8                       | `Text`          | `String`, `str`   |
| Allocation possédée               | `Heap<T>`       | `Box`             |
| Allocation à comptage de références atomique | `Shared<T>`     | `Arc`, `Rc`, `shared_ptr` |
| Valeur optionnelle                | `Maybe<T>`      | `Option`, `Optional` |
| Résultat faillible                | `Result<T, E>`  | —                 |
| Cellule partagée mutable          | `Cell<T>`       | `RefCell`         |
| Pointeur à durée de vie bornée    | `&T`            | `*const T`, `*mut T` |
| Descripteur externe opaque        | `Opaque<T>`     | `c_void*`         |

### Les cas délicats {#the-tough-cases}

Quelques noms du tableau ci-dessus conservent *encore* une connotation
d’implémentation :

- `BTreeMap<K, V>` — le « B-tree » (arbre B) est une structure de
  données concrète.
- `BinaryHeap<T>` — le « binary heap » (tas binaire) est une structure
  de données concrète.
- `Shared<T>` — descripteur unique à comptage de références ; le
  compteur atomique est sémantique (le modèle de concurrence de Verum
  repose sur le partage par défaut), mais le mot « Shared » laisse
  encore transparaître un choix d’implémentation (le comptage de
  références).

La règle est plus nuancée que « ne jamais mentionner de structure de
données ». Elle s’énonce ainsi : *ne laissez jamais le nom engager un
détail d’implémentation susceptible d’évoluer raisonnablement.* Pour
`Map<K, V>`, l’implémentation peut basculer entre Swiss-table, arbre B,
hachage parfait et des stratégies choisies par le profil utilisateur ;
le nom reste inchangé. Pour `BTreeMap<K, V>`, l’« arbre B » est
structurant — l’utilisateur choisit un arbre B pour son parcours
ordonné, ses requêtes d’intervalle en temps logarithmique et son
comportement vis-à-vis du cache. L’appeler simplement `OrderedMap`
serait mensonger (une skip list satisferait au nom sans satisfaire au
contrat).

### `Heap` vs `Box` {#heap-vs-box}

`Heap<T>` désigne une allocation possédée sur le tas. Le nom est
honnête : *la valeur vit sur le tas*. Il ne prétend pas être un
pointeur intelligent. Il ne prétend pas participer au vérificateur
d’emprunts d’une manière magique quelconque. C’est simplement ce qui
maintient une valeur en vie sur le tas.

`Box<T>` possède la même sémantique, mais son nom — dans les langages
qui l’utilisent — met en avant le contenant (une *boîte*), et non le
placement. Verum préfère `Heap<T>` parce que le reste du langage parle
de durées de vie — *où* vit une valeur — tandis que `Box` parle
d’agencement.

## Conséquences concrètes au quotidien {#consequences-you-feel-every-day}

### Des tests plus clairs {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int { ... }
```

ne dit rien sur la manière dont vous transmettez l’argument.
Simulacres, générateurs de propriétés et jeux de test se composent
librement. Dans les langages où le type du paramètre impose un tampon
particulier, chaque adaptateur de test doit allouer exactement
l’agencement annoncé.

### Une documentation plus concise {#documentation-is-shorter}

La documentation d’API se lit comme de la prose. « Renvoie une liste
d’utilisateurs » est à la fois exact et précis. La documentation de
`List<T>` n’a pas besoin de commencer par « un tampon contigu possédé,
extensible et alloué sur le tas contenant des éléments de type `T` » —
parce que `List<T>` en Verum *est* une liste de `T`, un point c’est
tout.

### Une refactorisation locale {#refactoring-is-local}

Remplacer une `List` interne par une `Deque` parce que vous avez
désormais besoin d’un ajout en tête en O(1) ne touche qu’à la
définition et au code qui dépend de la sémantique de file. Le code qui
se contente d’itérer ne change pas.

### Une vérification plus simple {#verification-is-easier}

Les prédicats de raffinement parlent de propriétés logiques —
`self.is_sorted()`, `self.len() > 0` — et non de géométrie de tampons.
Les solveurs SMT raisonnent bien plus facilement sur `List` que sur
`Vec<T, A: Allocator>`. Le paramètre `Allocator` ne porte aucune
information logique ; il n’existe que parce que le langage s’est engagé
à l’exposer.

### Un aiguillage guidé par le profilage est possible {#profile-guided-dispatch-is-possible}

Le compilateur Verum est autorisé à substituer une autre
implémentation sous-jacente pour `List` à partir de données PGO : une
charge de travail mesurée composée majoritairement d’ajouts en tête
peut compiler `List<Int>` en tampon circulaire ; une charge dominée
par des insertions au milieu peut compiler le même `List<Int>` en
corde. Cela n’est possible *que parce que l’utilisateur n’a écrit aucun
engagement sur l’implémentation*.

## Les échappatoires {#the-escape-hatches}

Lorsque vous vous souciez réellement de l’agencement mémoire —
frontières FFI, micro-optimisation de localité de cache, alignement
spécifique — Verum fournit des échappatoires explicites.

### Demander un stockage spécifique via l’atténuation de capacités {#request-a-specific-backing-via-capability-attenuation}

```verum
// Exiger un stockage contigu avec un facteur de croissance :
type PackedList<T> is List<T> with [Contiguous, GrowthFactor<2>];
```

Désormais, `PackedList<Int>` est une `List<Int>` dont
l’implémentation *doit* être contiguë et doubler lors de la
croissance. Le nom atténué exprime un contrat plus fort ; les appelants
qui souhaitent simplement un accès ordonné acceptent toujours
`&List<T>` (le sous-typage de capacités admet le type plus restreint).

### Descendre au stockage brut {#drop-to-the-raw-backing-store}

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

À utiliser lorsque vous devez appeler du code C qui attend un
agencement mémoire précis. `@repr(C)` rend la décision d’agencement
explicite ; le type ne prétend pas être une liste Verum.

### Utiliser une référence à niveaux pour la performance {#use-a-tiered-reference-for-performance}

Le [système de références à trois niveaux](/fr/docs/language/references)
est l’échappatoire la plus courante hors de la couche sémantique :
promouvoir une `&List<T>` en `&checked List<T>` lorsque l’analyse
d’échappement prouve que le compteur CBGR est inutile, ou en
`&unsafe List<T>` lorsque vous assumez la preuve de sûreté.

## Ce que l’honnêteté sémantique n’est *pas* {#what-semantic-honesty-is-not}

- Ce n’est pas « ne mentionner aucune implémentation nulle part ».
  Nous mentionnons les arbres B lorsque l’arbre B est l’objet même du
  choix.
- Ce n’est pas « utiliser des protocoles abstraits partout ». Les
  protocoles constituent une échappatoire plus faible — une fonction
  qui est *uniquement* générique sur `Sequence` paie souvent à la fois
  en temps de compilation et en lisibilité. Les types concrets
  sémantiquement honnêtes sont le choix par défaut ; les protocoles
  génériques servent à la généralisation.
- Ce n’est pas « interdire les noms opérationnels dans le code
  utilisateur ». Si votre programme a légitimement besoin d’une
  `SwissTable`, appelez-la `SwissTable`. La règle s’applique à la
  *surface publique de la bibliothèque standard*.

## Ce que cela coûte {#what-we-pay-for}

L’honnêteté sémantique n’est pas gratuite. Plus précisément :

- **Un peu plus de mécanique de protocoles dans la bibliothèque
  standard.** `List<T>` implémente `Sequence`, `RandomAccess`,
  `MutableSequence` et `FromIterator<T>` afin que les fonctions
  puissent être génériques sur les propriétés garanties. Cela ajoute un
  peu de complexité à la bibliothèque standard.
- **L’aiguillage d’implémentation guidé par le profilage ajoute de la
  complexité** au système de construction. Les données PGO doivent
  être disponibles. Lorsqu’elles ne le sont pas, une implémentation
  par défaut raisonnable est intégrée.
- **Un coût d’apprentissage.** Les apprenants habitués à `Vec` /
  `HashMap` / `Option` passent une ou deux minutes à faire la
  correspondance des noms. Passé ce cap, ils lisent les programmes
  Verum plus vite qu’ils ne lisent leur langage d’origine.

Le compromis est délibéré : une légère augmentation de la complexité
de la bibliothèque standard évite une grande part de remaniement du
code utilisateur tout au long de la vie du langage.

## Où la règle se manifeste {#where-the-rule-shows-up}

- **Collections** — [`stdlib/collections`](/fr/docs/stdlib/collections).
- **Mémoire** — [`stdlib/mem`](/fr/docs/stdlib/mem), [Heap, Shared, Rc].
- **Texte** — [`stdlib/text`](/fr/docs/stdlib/text) (`Text`, et non `String`).
- **Erreurs** — [`stdlib/base`](/fr/docs/stdlib/base)
  (`Maybe`, `Result`, pas d’`Option`).
- **Allocation** — [`cookbook/arenas`](/fr/docs/cookbook/arenas).

## Voir aussi {#see-also}

- **[Principes de conception](/fr/docs/foundations/principles)** — principe 1.
- **[Comparaisons](/fr/docs/foundations/comparisons)** — comment cela
  se présente face à Rust, Swift et Haskell.
- **[Vue d’ensemble du langage](/fr/docs/language/overview)** — où
  l’honnêteté sémantique s’insère dans la pile des types.
- **[`stdlib/collections`](/fr/docs/stdlib/collections)** — le
  catalogue des collections.
