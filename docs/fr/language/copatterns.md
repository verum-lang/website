---
sidebar_position: 29
title: "Copatterns et coinduction"
description: "Structures de données infinies par observations — `cofix`, corps de copattern et productivité."
locale: "fr"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/fr/docs/language/copatterns"
---

# Copatterns et coinduction {#copatterns-coinduction}

La plupart des données en Verum sont **inductives** : construites par des constructeurs, consommées par filtrage par motif. Les listes sont `Nil | Cons(head, tail)` ; on les construit de bas en haut, on les déstructure de haut en bas.

Les données coinductives sont à l'opposé : **construites par observations, consommées étape par étape, potentiellement infinies**. Un `Stream<Int>` n'est pas une liste finie d'entiers — c'est une promesse de répondre, pour tout entier naturel *n*, « quel est le *n*-ième élément ? ».

La syntaxe de Verum pour cela est le modificateur de fonction `cofix` accompagné d'un **corps de copattern**.

## La forme de base {#the-basic-shape}

Définition inductive, par contraste :

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Coinductive — un `Stream<T>` défini par ses observations `.head` et `.tail` :

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Chaque branche répond à une observation. La valeur complète est la *fonction d'observation* : demandez `.head`, obtenez `n` ; demandez `.tail`, obtenez la continuation.

Le flux résultant est paresseux — aucun travail n'a lieu tant qu'une observation n'est pas déclenchée. `nats_from(0).tail().tail().head()` s'évalue à `2` sans construire de liste infinie.

## Grammaire {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

Ce corps n'est valide *que* sur les fonctions marquées `cofix`. Chaque branche associe une **observation** — un `.name` désignant une méthode de protocole — à l'expression à renvoyer lorsque cette observation est déclenchée.

## Productivité {#productivity}

Pour qu'une fonction `cofix fn` soit bien définie, chaque observation doit **progresser** — elle doit produire *quelque chose* avant de récurser. Le contrôle de productivité est structurel :

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // progression : fournit 1
    .tail => ones(),            // appel terminal sur soi-même, mais .head a été servi
}
```

Une définition qui récurse dans `.head` sans constructeur de garde est destinée à être rejetée :

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // aucune progression
    .tail => bad(),
}
```

C'est le dual du contrôle de terminaison de l'induction : l'induction exige que l'entrée rétrécisse ; la coinduction exige que la sortie croisse.

:::warning{title="Limitation de l'inférence de types pour les copatterns"}
L'analyseur syntaxique accepte les fonctions `cofix` dotées de corps de
copattern et le compilateur câble la vérification structurelle de productivité
(`check_cofix_productivity`), mais l'inférence de types pour les expressions de
type `copattern body` est incomplète et signale
`Type inference for expression kind 'copattern body' requires additional context`
tant pour les définitions productives qu'improductives avant que le contrôle de
productivité ne s'exécute.
:::

## Protocoles et types coinductifs {#coinductive-protocols}

Le protocole auquel répond une fonction `cofix` peut être déclaré comme un
protocole ordinaire :

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

La grammaire fournit également des définitions de types dédiées `coinductive`
et `codata` (`coinductive_def`) pour déclarer des types directement par leurs
observations (soit sous forme de destructeurs de méthode, soit sous forme de
champs d'enregistrement) :

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Graphie sous forme d'enregistrement (`codata` est un identifiant contextuel) :
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Tout protocole ou type coinductif dont les observations renvoient le même type
(ou un autre type coinductif) est admissible comme cible d'un `cofix`.

## Exemple commenté : nombres de Hamming {#worked-example-hamming-numbers}

La suite de Hamming (nombres de la forme 2^i · 3^j · 5^k) est un cas d'école de définition coinductive.

:::caution{title="Définition coinductive illustrative"}
`merge3` et `map_stream` sont des combinateurs de flux définis par
l'utilisateur plutôt que des exports de `core/` (`map_stream` et `take` sont
présentés dans la section suivante ; `core.async.stream` fournit un `Stream`
asynchrone sans rapport). Les corps de copattern sont également soumis à la
limitation d'inférence de types signalée ci-dessus : considérez cette
définition comme une illustration de la forme des copatterns plutôt que comme
un extrait exécutable.
:::

```verum
// Forme illustrative de copattern (dépend de `merge3` et `map_stream` définis
// par l'utilisateur, et soumise à la limitation d'inférence ci-dessus).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Combinateurs : `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Une bibliothèque coinductive a un aspect familier :

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` est ordinaire (inductive) : elle extrait un préfixe fini du flux. On consomme une valeur coinductive par récursion inductive et on la produit par récursion coinductive — les deux ne se mélangent jamais du même côté de la définition.

## Preuves par bisimulation {#bisimulation-proofs}

Prouver que deux flux sont égaux exige une bisimulation : accord sur `.head`,
et une relation de bisimulation sur les deux observations `.tail`. Bien que le
sous-système de vérification inclue un contrôle interne de bisimulation
coinductive (`CoinductiveChecker`), `bisimulation` n'est pas une tactique de
surface dans `grammar/verum.ebnf` — écrire `proof by bisimulation` dans un
source Verum est rejeté par l'analyseur d'étapes de preuve.

Consultez [verification/cubical-hott](/fr/docs/verification/cubical-hott) pour
les égalités de chemins et la tactique `cubical`.

## `cofix` et `async` {#cofix-and-async}

`cofix` se compose avec `async`. Une fonction coinductive asynchrone produit un `Stream` dont les observations effectuent des E/S :

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Chaque observation effectue une lecture sur le bus ; le flux est infini tant que le bus sous-jacent n'échoue pas.

## Relation avec les générateurs (`fn*`) {#relationship-with-generators-fn}

Les générateurs (`fn*`) sont la contrepartie impérative. Un générateur utilise `yield` pour produire des valeurs étape par étape, mais sa forme est une **fonction** dont le contrôle revient à l'appelant à chaque point de suspension. Une définition `cofix` est une **donnée** : un objet répondant aux observations à la demande.

| Caractéristique                    | Générateur `fn*`         | Flux `cofix`            |
|------------------------------------|--------------------------|-------------------------|
| Forme                              | impérative avec `yield`  | observationnelle        |
| Protocole requis                   | `Iterator`               | défini par l'utilisateur|
| Résultat naturel                   | `Iterator<T>`            | type coinductif         |
| Preuves par bisimulation           | indirectes               | directes via `cofix`    |
| Se compose avec `async`            | oui                      | oui                     |

Utilisez les générateurs pour les producteurs centrés sur le flot de contrôle ; utilisez `cofix` pour les valeurs infinies centrées sur le flot de données.

## Voir aussi {#see-also}

- **[Motifs](/fr/docs/language/patterns)** — pour la déstructuration **inductive**.
- **[Fonctions → générateurs](/fr/docs/language/functions#generator-functions)**.
- **[DSL de preuve](/fr/docs/language/proof-dsl)** — preuves structurées et tactiques de surface.
- **[verification/cubical-hott](/fr/docs/verification/cubical-hott)**.
