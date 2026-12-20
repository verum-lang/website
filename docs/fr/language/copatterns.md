---
sidebar_position: 29
title: "Copatterns et coinduction"
description: "Structures de données infinies par observations — `cofix`, corps de copattern et productivité."
locale: "fr"
canonicalId: "language/copatterns"
canonicalSha256: "6a92e244d1a2946f"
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

:::warning{title="Le contrôle de productivité ne peut pas être ce qui le rejette aujourd'hui"}
La définition productive et la définition improductive produisent le **même** diagnostic ; le rejet ne vient donc pas du contrôle de productivité.

    cofix fn nats_from(n: Int) -> Stream<Int> { .head => n, .tail => ... }
      -> error: Type inference for expression kind 'copattern body'
                requires additional context.

    cofix fn bad() -> Stream<Int> { .head => bad().head(), .tail => bad() }
      -> erreur identique

Un corps de copattern ne passe pas du tout le contrôle de types — le témoin échoue exactement comme le sujet — de sorte qu'un test négatif sur le `bad()` de cette page réussirait pour la mauvaise raison. `check_cofix_productivity` existe dans le pipeline et est appelé ; il n'est pas atteint, car l'inférence s'arrête avant. La spécification de conformité `070_copattern_basic.vr` porte `@expect: pass` et signale neuf erreurs.
:::

## Protocoles coinductifs {#coinductive-protocols}

Le protocole auquel répond une fonction `cofix` est ordinaire :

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

Tout protocole dont les méthodes renvoient le même protocole (ou un autre type coinductif) est admissible comme cible d'un `cofix`.

## Exemple commenté : nombres de Hamming {#worked-example-hamming-numbers}

La suite de Hamming (nombres de la forme 2^i · 3^j · 5^k) est un cas d'école de définition coinductive.

:::caution{title="Cet exemple ne compile pas aujourd'hui"}
Il est écrit tel que la fonctionnalité est censée se lire, et non tel qu'elle se comporte actuellement. Deux éléments manquent, tous deux vérifiés :

* les corps de copattern échouent encore à l'inférence, avec le même diagnostic que dans l'avertissement ci-dessus — `hamming()` ne passe donc pas le contrôle de types ;
* `merge3` et `map_stream` ne sont déclarés nulle part dans `core/`, et `.take(10)` n'est pas disponible ici : le protocole `Stream<T>` sur cette page déclare `.head` et `.tail` et rien d'autre.

  ```bash
  grep -rlE '\b(merge3|map_stream)\b' core/ --include='*.vr' | wc -l   # 0
  grep -n 'fn take' core/async/stream.vr                              # :211, :216
  ```

  Les délimiteurs de mot ont leur importance : sans eux, la première commande répond **1**, sur `fn test_map_stream()` dans `core/async/stream.vr` — un test dont le nom contient simplement la chaîne.

  La seconde commande explique pourquoi l'appel semble devoir fonctionner : `core.async.stream` possède bien un `take`, sur un autre `Stream`, asynchrone.

Lisez-le comme la forme de la définition. Le parcours par `.head`/`.tail` dans la section ci-dessus est la partie que vous pouvez écrire aujourd'hui.
:::

```verum
// ne compile pas — voir la mise en garde ci-dessus. `merge3`, `map_stream` et
// `.take` ne sont pas déclarés pour ce `Stream`, et les corps de copattern ne
// s'infèrent pas encore. Ceci montre la forme de la définition, pas un extrait à copier-coller.
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = hamming().take(10).collect();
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
    if n == 0 { List.new() }
    else      { List.prepend(s.head(), take(s.tail(), n - 1)) }
}
```

`take` est ordinaire (inductive) : elle extrait un préfixe fini du flux. On consomme une valeur coinductive par récursion inductive et on la produit par récursion coinductive — les deux ne se mélangent jamais du même côté de la définition.

## Preuves par bisimulation {#bisimulation-proofs}

Pour prouver que deux flux sont égaux, il faut une bisimulation : accord sur `.head`, et une bisimulation sur les deux `.tail`. Le vérificateur l'implémente — `verum_smt::coinductive::CoinductiveChecker` décharge l'égalité de flux via le vérificateur formel — mais il n'est accessible que depuis Rust aujourd'hui. Il n'existe pas de tactique de surface : `bisimulation` n'apparaît nulle part dans `grammar/verum.ebnf`, et le bloc ci-dessous est rejeté avec `expected proof step (have, show, suffices, let, obtain, …)`.

La forme que la syntaxe de surface est censée prendre :

```verum
// pas encore pris en charge : `bisimulation` n'est pas une tactique de surface — voir ci-dessus
theorem nat_plus_zero(n: Int)
    ensures nats_from(n) == map_stream(|x| x + 0, nats_from(n))
{
    proof by bisimulation {
        head_step => by omega,
        tail_step => by induction,
    }
}
```

Consultez [verification/cubical-hott](/fr/docs/verification/cubical-hott) pour les égalités de chemins entre valeurs coinductives et la tactique `cubical`.

## `cofix` et `async` {#cofix-and-async}

`cofix` se compose avec `async`. Une fonction coinductive asynchrone produit un `Stream` dont les observations effectuent des E/S :

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [SensorBus]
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
- **[DSL de preuve](/fr/docs/language/proof-dsl)** — tactique `bisimulation`.
- **[verification/cubical-hott](/fr/docs/verification/cubical-hott)**.
