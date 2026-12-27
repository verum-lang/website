---
sidebar_position: 2
title: Honnêteté sémantique
description: Les types nomment ce que signifient les valeurs, pas la manière dont elles sont stockées.
locale: "fr"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/fr/docs/foundations/semantic-honesty"
---

# Honnêteté sémantique {#semantic-honesty}

> Un nom de type est une promesse sur **ce que signifie une valeur**,
> pas sur **la manière dont elle est stockée**.

Cette règle unique, appliquée avec constance, explique pourquoi Verum se
lit comme il se lit — et c'est le deuxième des
[principes d'ingénierie](/fr/docs/foundations/principles) du langage.
Cette page explique ce qu'elle signifie, ce qu'elle coûte et ce qu'elle
interdit.

## Démarrage rapide {#quick-start}

Découvrez directement le vocabulaire sémantique de Verum (`Text`, `List`, `Map`, `Maybe`) dans un exemple exécutable :

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## Le problème des noms opérationnels {#the-problem-with-operational-names}

Dans la plupart des langages systèmes, la collection par défaut
s'appelle `Vec<T>` (Rust), `vector<T>` (C++) ou `ArrayList<T>` (Java).
Le nom décrit la disposition mémoire : un tableau redimensionnable à
stockage contigu.

Pourtant, les utilisateurs d'une API se soucient rarement de cette
disposition. Ce qui leur importe, c'est que :

- la collection est ordonnée ;
- ils peuvent ajouter en fin en temps amorti O(1) ;
- ils peuvent indexer en O(1).

Peu leur importe que le stockage soit contigu, que la croissance soit
géométrique ou qu'elle passe par le tas. Ce sont des choix
d'implémentation.

Quand le nom *est* l'implémentation, trois coûts s'accumulent :

1. **Renommage comme refactorisation.** Passer de `Vec` à `VecDeque`
   parce que vous insérez désormais aussi en tête oblige à modifier
   chaque site d'appel — même ceux qui ne demandent qu'une séquence
   ordonnée.
2. **API publiques qui fuient l'implémentation.** Une signature
   `fn process(xs: &Vec<Int>)` interdit un stockage alternatif même
   lorsque le corps ne dépend jamais de la géométrie ou de la capacité
   du tampon.
3. **Dérive documentaire.** Les noms de types deviennent des indices de
   micro-optimisation plutôt que des garanties comportementales. Le
   lecteur ne sait plus si `HashMap` a été choisi pour son O(1) moyen ou
   faute de connaître un autre type de table associative.

Quand le nom *est le sens*, l'implémentation peut évoluer — et elle le
fait.

## Comment Verum nomme les concepts {#how-verum-names-things}

| Concept                                    | Type                    | Nom opérationnel évité    |
|--------------------------------------------|-------------------------|---------------------------|
| Collection ordonnée                        | `List<T>`               | `Vec`, `ArrayList`        |
| Association clé-valeur                     | `Map<K, V>`             | `HashMap`, `Dict`         |
| Ensemble non ordonné                       | `Set<T>`                | `HashSet`                 |
| Association ordonnée                       | `BTreeMap<K, V>`        | `TreeMap`                 |
| File à double extrémité                    | `Deque<T>`              | `VecDeque`                |
| File de priorité                           | `BinaryHeap<T>`         | `PriorityQueue`           |
| Texte UTF-8                                | `Text`                  | `String`, `str`           |
| Allocation possédée sur le tas             | `Heap<T>`               | `Box`                     |
| Allocation partagée à comptage atomique    | `Shared<T>`             | `Arc`, `Rc`, `shared_ptr` |
| Valeur optionnelle                         | `Maybe<T>`              | `Option`, `Optional`      |
| Résultat faillible                         | `Result<T, E>`          | —                         |
| Cellules à mutabilité intérieure           | `Cell<T>`, `RefCell<T>` | —                         |
| Référence gérée à portée lexicale          | `&T`                    | `*const T`, `*mut T`      |
| Élément de tampon brut d'octets            | `Byte`, `Bytes`         | `u8`, `Vec<u8>`           |

### Les cas délicats {#the-tough-cases}

Quelques noms du tableau ci-dessus conservent *encore* une coloration
d'implémentation :

- `BTreeMap<K, V>` — l'« arbre B » est une structure de données
  concrète.
- `BinaryHeap<T>` — le « tas binaire » est une structure de données
  concrète.
- `Shared<T>` — un unique descripteur à comptage de références atomique
  (`core.base.memory`) ; le mot « Shared » nomme la propriété partagée
  entre threads sans scinder le vocabulaire entre `Arc` et `Rc`, tandis
  que `Weak<T>` nomme la référence non propriétaire.
- `Cell<T>` et `RefCell<T>` — `core.base.cell` conserve la distinction
  claire entre la mutabilité intérieure par remplacement de valeur
  (`Cell<T>`) et l'emprunt vérifié dynamiquement à l'exécution
  (`RefCell<T>`), aux côtés de `OnceCell<T>` et `LazyCell<T>`.

La règle est plus souple que « ne jamais mentionner une structure de
données ». Elle s'énonce ainsi : *ne laissez jamais le nom engager un
détail d'implémentation susceptible de changer raisonnablement.* Pour
`Map<K, V>`, la stratégie interne de hachage peut évoluer sans renommer
chaque signature publique ; le nom reste. Pour `BTreeMap<K, V>`,
l'arbre B est structurant — on le choisit pour le parcours ordonné, les
requêtes par intervalle en temps logarithmique et le comportement en
cache. L'appeler simplement `OrderedMap` masquerait le contrat
algorithmique qui motive ce choix.

### `Heap` contre `Box` {#heap-vs-box}

`Heap<T>` est une allocation possédée sur le tas. Le nom est honnête :
*la valeur vit sur le tas*. Il ne prétend pas être un pointeur
intelligent ni participer de manière magique à un vérificateur
d'emprunts. C'est ce qui maintient une valeur en vie sur le tas.

`Box<T>` possède la même sémantique, mais le nom — dans les langages qui
l'emploient — met en avant l'emballage (une *boîte*) plutôt que le
placement. Verum préfère `Heap<T>` car le reste du langage parle de
durées de vie — *où* vit une valeur — alors que `Box` parle de
disposition.

## Conséquences au quotidien {#consequences-you-feel-every-day}

### Des tests plus clairs {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

ne dit rien sur la disposition mémoire sous-jacente. Mocks, générateurs
de propriétés et fixtures se composent librement autour du contrat
sémantique plutôt qu'autour d'un allocateur ou d'une stratégie de
tampon.

### Une documentation plus concise {#documentation-is-shorter}

La documentation d'API se lit comme de la prose. « Renvoie une liste
d'utilisateurs » est à la fois exact et précis. La documentation de
`List<T>` n'a pas besoin de commencer par « un tampon possédé,
extensible, contigu et alloué sur le tas d'éléments `T` » — parce que
`List<T>` en Verum *est* tout simplement une liste de `T`.

### Une refactorisation locale {#refactoring-is-local}

Remplacer un `List` interne par un `Deque` pour obtenir un ajout en
tête en O(1) ne touche que la définition et le code reposant sur la
sémantique de file. Le code qui se contente d'itérer ne change pas.

### Une vérification plus simple {#verification-is-easier}

Les prédicats de raffinement expriment des propriétés logiques —
`self.is_sorted()`, `self.len() > 0` — et non la géométrie d'un tampon.
Le moteur de vérification raisonne bien plus aisément sur `List<T>` que
sur `Vec<T, A: Allocator>`. Le paramètre `Allocator` n'apporte aucune
information logique ; il n'existe que parce que le langage s'est engagé
à l'exposer dans chaque signature de collection.

### Liberté de représentation selon les cibles {#representation-freedom-across-targets}

Parce que le code utilisateur nomme `List<T>` et `Map<K, V>` par leur
contrat sémantique plutôt que par un mécanisme de stockage figé, les
implémentations de la bibliothèque standard et les profils cibles
peuvent ajuster les représentations internes et les allocateurs sans
casser les signatures d'appel. Cette liberté n'existe que *parce que
l'utilisateur n'a pas inscrit d'engagement mémoire superflu*.

## Les échappatoires {#the-escape-hatches}

Lorsque la disposition mémoire compte vraiment — frontières FFI,
localité de cache ou alignement précis — Verum fournit des mécanismes
explicites.

### Demander un contrat de capacités plus étroit {#request-a-narrower-capability-contract}

```verum
// Atténuer une ressource ou un type de contexte aux seules capacités requises :
type ReadOnlyDb is Database with [Read];
```

L'atténuation de capacités restreint ce qu'une API est autorisée à faire
tout en préservant le sous-typage de capacités : les appelants disposant
d'un ensemble plus large (comme `Database with [Read, Write]`) peuvent
le passer là où `Database with [Read]` est attendu.

### Descendre vers des tableaux fixes ou `@repr(C)` {#drop-to-fixed-arrays-or-repr-c-layouts}

Lorsque vous avez besoin d'une disposition contiguë fixe et compacte ou
de traverser une frontière ABI C, rendez la décision mémoire explicite :

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

L'attribut `@repr(C)` et le pointeur brut `*mut Byte` rendent
l'engagement mémoire explicite ; le type ne prétend pas être une
`List<Byte>` sémantique. Les tableaux fixes sur pile (`[T; N]`) et les
tranches (`&[T]`) expriment eux aussi directement la mémoire contiguë
lorsque la disposition fait partie du contrat.

### Utiliser une référence à niveaux pour la performance {#use-a-tiered-reference-for-performance}

Le [système de références à trois niveaux](/fr/docs/language/references)
constitue l'échappatoire la plus courante face aux vérifications à
l'exécution : passez `&List<T>` en `&checked List<T>` lorsque l'analyse
d'échappement prouve que la vérification CBGR est inutile, ou en
`&unsafe List<T>` lorsque vous assumez la preuve de sûreté.

## Ce que l'honnêteté sémantique *n'est pas* {#what-semantic-honesty-is-not}

- Ce n'est pas « ne jamais mentionner d'implémentations ». Nous
  mentionnons les arbres B lorsque l'arbre B est l'objet même du choix.
- Ce n'est pas « utiliser des protocoles abstraits partout ». Les
  protocoles sont une sortie plus faible — une fonction uniquement
  générique sur un protocole abstrait de collection se paie souvent en
  temps de compilation et en lisibilité. Les types concrets
  sémantiquement honnêtes sont la règle ; les protocoles génériques sont
  la généralisation.
- Ce n'est pas « interdire les noms opérationnels dans le code
  utilisateur ». Si votre programme a légitimement besoin d'une
  `SwissTable`, nommez-la `SwissTable`. La règle s'applique à la
  *surface publique de la bibliothèque standard*.

## Ce que cela coûte {#what-we-pay-for}

L'honnêteté sémantique n'est pas gratuite. Plus précisément :

- **Un câblage explicite de protocoles dans la bibliothèque standard.**
  `List<T>` implémente `Index<Int>`, `IndexMut<Int>`, `Length`,
  `IntoIterator`, `FromIterator<T>` et `Extend<T>` afin que les
  fonctions génériques s'appuient exactement sur les propriétés
  comportementales nécessaires sans dépendre d'une stratégie de
  stockage.
- **Une séparation nette entre types sémantiques et types de disposition FFI.**
  Franchir une frontière ABI C impose des enregistrements `@repr(C)`
  explicites, des tableaux `[Byte; N]` compacts ou des pointeurs bruts,
  plutôt que de supposer toute collection standard compatible C.
- **Un coût d'apprentissage.** Les développeurs habitués à `Vec` /
  `HashMap` / `Option` passent une ou deux minutes à associer les noms.
  Ensuite, ils lisent souvent Verum plus vite que leur langage d'origine.

Le compromis est assumé : un léger surcroît de discipline dans la
bibliothèque standard achète une forte réduction du remaniement du code
utilisateur sur la durée de vie du langage.

## Où la règle s'applique {#where-the-rule-shows-up}

- **Collections** — [`stdlib/collections`](/fr/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Mémoire** — [`stdlib/mem`](/fr/docs/stdlib/mem) (références CBGR et allocateurs) et [`stdlib/base`](/fr/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Texte** — [`stdlib/text`](/fr/docs/stdlib/text) (`Text`, pas `String`).
- **Erreurs et valeurs optionnelles** — [`stdlib/base`](/fr/docs/stdlib/base) (`Maybe`, `Result`, pas d'`Option`).
- **Allocation** — [`cookbook/arenas`](/fr/docs/cookbook/arenas).

## Voir aussi {#see-also}

- **[Principes d'ingénierie](/fr/docs/foundations/principles)** — principe 2.
- **[Comparaisons](/fr/docs/foundations/comparisons)** — comment cela se
  compare à Rust, Swift et Haskell.
- **[Aperçu du langage](/fr/docs/language/overview)** — où s'insère
  l'honnêteté sémantique dans la pile des types.
- **[`stdlib/collections`](/fr/docs/stdlib/collections)** — le catalogue
  des collections.
