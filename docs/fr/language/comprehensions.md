---
sidebar_position: 26
title: Compréhensions
description: Compréhensions de listes, flux, tables associatives, ensembles et générateurs avec une syntaxe de clauses unifiée.
locale: "fr"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/fr/docs/language/comprehensions"
---

# Compréhensions {#comprehensions}

Verum propose cinq formes de compréhension, partageant toutes la même grammaire
de clauses. La seule chose qui diffère est le **conteneur** — ce que
l’expression produit.

| Forme                             | Syntaxe                                | Type de résultat    |
|-----------------------------------|----------------------------------------|---------------------|
| Compréhension de liste            | `[expr for p in iter …]`               | `List<T>`           |
| Compréhension de flux             | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Compréhension de table associative| `{key: val for p in iter …}`           | `Map<K, V>`         |
| Compréhension d’ensemble          | `set{expr for p in iter …}`            | `Set<T>`            |
| Expression génératrice            | `gen{expr for p in iter …}`            | `Iterator<T>` existentiel (`some I: Iterator<Item = T>`) |

La grammaire des clauses est partagée :

```text
for pattern in iterable         // extraire des éléments
let pattern [: Type] = expr     // lier une valeur intermédiaire
if condition                    // filtrer
```

N’importe quel nombre de clauses peut s’enchaîner, dans n’importe quel ordre, après le premier `for`.

Une liste immédiate, un tableau fixe, une table associative ou un ensemble peut stocker des références. Chaque référence conserve la durée de vie du stockage qu’elle désigne, y compris lorsqu’une clause `let` lui donne un nouveau nom. Une fonction peut renvoyer des références vers une tranche d’entrée tant que l’appelant maintient cette tranche en vie. Une référence vers une variable locale ou vers une valeur propre à une itération expire lorsque son propriétaire quitte la portée.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Listes — `[expr for ... ]` {#lists-expr-for}

Une compréhension de liste s’évalue de manière immédiate (*eager*). Son résultat par défaut est une `List<T>`. Lorsque le type attendu est un tableau fixe, un seul intervalle semi-ouvert non filtré peut établir sa longueur exacte. Par exemple, `let sequence: [Int; 3] = [i for i in 1..4];` stocke 1, 2 et 3. Un intervalle `0..N` correspond également à `[T; N]` lorsque `N` est le même paramètre constant. Une borne calculée à l’exécution ou un filtre ne peut pas établir la longueur du tableau.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Le compilateur unifie le type de l’expression pour déterminer le type des éléments ;
annotez la liaison cible pour lever toute ambiguïté si l’inférence échoue.

## Flux — `stream[expr for ...]` {#streams-stream-expr-for}

Syntaxe de compréhension paresseuse pilotée par la demande (*pull-based*), acceptant également un `yield` explicite tel que `stream[yield n for n in source]`. L’expression est vérifiée au type `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Limites actuelles des compréhensions stream[...]"}
Dans le vérificateur de types actuel, une compréhension `stream[...]` produit le type générique `Stream<T>`, qui n’expose pas encore directement les combinateurs `StreamExt` (`take`, `collect`, `next`, …) ni d’implémentation de `Iterator` :

- Appeler `.collect()`, `.take()` ou `.next()` sur une valeur `stream[...]` est rejeté avec `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Itérer sur une valeur `stream[...]` avec `for` est rejeté avec `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Pour des flux asynchrones utilisables avec des combinateurs (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …), construisez un flux concret à l’aide des constructeurs de `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) et des protocoles `Stream` / `StreamExt`.
:::

Les compréhensions de flux acceptent toute source itérable ou `Stream<T>`, comme les lignes d’un texte :

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Voir [`stdlib/async`](/fr/docs/stdlib/async) pour les combinateurs de `Stream` et `StreamExt`
(`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Tables associatives — `{key: val for ... }` {#maps-key-val-for}

Produit une `Map<K, V>`. Distinguée d’un littéral de table associative par le mot-clé `for`
après l’expression de valeur.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Inverser clés/valeurs :
let inverse = {v: k for (k, v) in original};
```

L’expression de clé est évaluée en premier, puis la valeur ; les clés en double
suivent le comportement documenté de la table (voir [`stdlib/collections`](/fr/docs/stdlib/collections)).

## Ensembles — `set{expr for ... }` {#sets-set-expr-for}

Le préfixe `set` lève l’ambiguïté avec un bloc et un littéral de table associative. Produit un
`Set<T>`.

```verum
// `split_once` renvoie `Maybe<(Text, Text)>` — les deux moitiés de part et d'autre
// du séparateur. Il n'existe pas de `Text.after_at`.
//
// Une clause est `if <expression>`, `let <pattern> = <expression>`, ou un autre
// `for` (grammaire : `comprehension_clause`). Il n'y a pas de `if let` : la garde
// et la liaison sont deux clauses, dans cet ordre.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Une clause let doit être irréfutable — elle ne filtre pas"}

La clause `let` d’une compréhension lie une fois par ligne et doit toujours
correspondre. Écrire un motif de variante qualifié réfutable tel que
`let Maybe.Some((_, domain)) = email.split_once(&"@")` est rejeté à la
compilation avec `error<E429>: a qualified variant pattern cannot bind in a
comprehension's 'let' clause — the clause binds once per row and must always
match`.

Filtrez d’abord avec une clause `if`, puis liez avec `let` :

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` filtre d'abord, puis `let` lie la valeur correspondante.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Générateurs — `gen{expr for ... }` {#generators-gen-expr-for}

La plus paresseuse des formes de conteneur — aucune matérialisation, aucune mécanique de
flux, juste le protocole itérateur. Une expression `gen{…}` s’évalue
en un `Generator<T>` ; une fonction peut le renvoyer sous ce nom
concret ou le masquer derrière la syntaxe canonique de type de retour
existentiel `some I: Iterator<Item = T>` (la grammaire accepte également
`implement Protocol` et `impl Protocol` pour les types de protocoles statiques,
tandis que `some` est la forme existentielle idiomatique ; voir
[Génériques → Types existentiels](/fr/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Consommez un générateur via le protocole itérateur (ou masquez-le derrière
`some I: Iterator<Item = T>`) :

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Limite actuelle des expressions gen{...}"}
Bien que `core.async.generator.Generator<T>` implémente `Iterator`, le type
générique `Generator<T>` inféré pour une expression `gen{...}` ne raccorde pas
encore la résolution des méthodes de `Iterator` dans le vérificateur de types :
appeler `.collect()` ou `.next()` produit `error<E400>` et l’itérer avec `for`
produit `error<E405>`. Pour des itérateurs paresseux exécutables,
utilisez les constructeurs de `core.async.generator` (`Generator.from_fn`,
`generator_from_fn`, `generator_unfold`, `generator_range`, `generator_repeat`,
`generator_successors`) ou définissez une fonction génératrice (`fn*`).
:::

Note sur l’analyseur syntaxique : directement en position d’itérable (`for v in gen{…}`),
l’accolade `{` est lue comme le corps de la boucle — liez d’abord le générateur à un `let`,
ou mettez-le entre parenthèses `(gen{…})`. C’est la même règle de levée d’ambiguïté que
pour les littéraux d’enregistrement dans les conditions `if`.

Une expression génératrice est le moyen le plus simple de renvoyer un itérateur
sans définir un type d’itérateur nommé. Pour les itérateurs à état — ceux
avec des points `yield` — définissez plutôt une fonction génératrice (`fn*`). Voir
**[Générateurs dans les fonctions](/fr/docs/language/functions#generator-functions)**.

## Clauses en détail {#clauses-in-detail}

### Clause `for` {#for-clause}

Une compréhension de liste utilise le même itérateur et le même type d’élément qu’une boucle `for`. Itérer sur une liste empruntée prête chaque élément, si bien qu’une expression peut inspecter ses champs tandis que l’appelant conserve la liste.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Plusieurs clauses `for` s’imbriquent (la plus à gauche est la plus externe) :

```verum
[(a, b)
    for a in xs
    for b in ys]       // Produit cartésien de xs × ys
```

### Clause `let` {#let-clause}

Lie une valeur intermédiaire — évite de recalculer une valeur dans le corps et
les clauses suivantes :

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Clause `if` {#if-clause}

Filtre. S’exécute une fois que toutes les clauses `for`/`let` précédentes sont dans la portée :

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // disque de rayon r
```

## Littéraux de flux {#stream-literals}

Au-delà des compréhensions, les flux disposent d’une syntaxe **littérale** pour les formes
courantes :

```verum
let fives  = stream[5, 5, 5, ...];       // cycle infini de 5
let nats   = stream[0, 1, 2, ...];       // motif détecté : 0, 1, 2, 3, ...
let counts = stream[0..];                // intervalle infini croissant
let lazy_r = stream[0..100];             // [0, 100) paresseux
let inc    = stream[0..=100];            // [0, 100] paresseux
```

Les littéraux de flux sont acceptés par l’analyseur (`stream_literal_expr`) et
disposent d’un abaissement VBC, mais l’inférence de types autonome sur les
littéraux de flux exige actuellement un contexte de type supplémentaire. Pour
des flux exécutables, utilisez les constructeurs de
`core.async.stream` (`iter`, `stream_once`, `stream_empty`, `stream_repeat`,
`stream_repeat_n`, `stream_from_fn`, `stream_unfold`, `interval` ; voir
[`stdlib/async`](/fr/docs/stdlib/async)).

## Motifs de flux {#stream-patterns}

Le pendant des littéraux et compréhensions de flux est le **filtrage par
motif** sur des préfixes de flux :

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` est un identifiant qui capture le reste du flux (toujours
paresseux). `stream[...all]` lie le flux entier sans le consommer.

Les motifs de flux consomment les éléments **paresseusement** : `stream[a, b, ...rest]`
extrait exactement deux valeurs et laisse `rest` disponible pour la suite de
l’itération.

## Désucrage (pour les curieux) {#desugaring-for-the-curious}

Une compréhension équivaut à des appels imbriqués sur le protocole itérateur
sous-jacent. Par exemple :

```verum
[f(x) for x in xs if p(x)]
```

se désucre en :

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Le compilateur émet directement la forme imbriquée pour les conteneurs autres que les
listes : `Stream`, `Map`, `Set` et l’existentiel
`some I: Iterator`. Aucune `List` intermédiaire n’est allouée.

## Quand choisir quelle forme {#when-to-choose-which}

| Si vous avez besoin                                      | Utilisez                         |
|----------------------------------------------------------|----------------------------------|
| D’une collection en mémoire dès maintenant               | **compréhension de liste**       |
| D’entrées infinies ou coûteuses                          | **compréhension de flux**        |
| D’une structure de recherche indexée par clés calculées  | **compréhension de table associative** |
| De déduplication                                         | **compréhension d’ensemble**     |
| D’un itérateur à transmettre à un autre combinateur      | **expression génératrice**       |

## Grammaire {#grammar}

Extrait de la [référence de la grammaire](/fr/docs/reference/grammar-ebnf) :

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Voir aussi {#see-also}

- **[Motifs](/fr/docs/language/patterns)** — déstructuration dans les clauses `for`/`let`.
- **[Fonctions → générateurs](/fr/docs/language/functions#generator-functions)** — la forme `fn*`.
- **[`stdlib/async`](/fr/docs/stdlib/async)** — API de `Stream`.
- **[`stdlib/collections`](/fr/docs/stdlib/collections)** — `List`, `Map`, `Set`.
