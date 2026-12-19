---
sidebar_position: 4
title: control
description: "Continuations délimitées — algèbre de termes shift / reset."
status: regression-only
locale: "fr"
canonicalId: "stdlib/control"
canonicalSha256: "cbf9a16d6ecd3a0f"
slug: "/fr/docs/stdlib/control"
---

# `core.control` — Continuations délimitées {#core-control-delimited-continuations}

Algèbre de termes pour les **continuations délimitées** via `shift` et `reset`.

Le module expose le calcul des continuations sous la forme d'une structure de
données accompagnée de ses règles de réduction. Les propres primitives de
concurrence de Verum — `async fn`, les fonctions génératrices (`fn*`) et
l'échelle d'erreurs `Result` — n'utilisent pas de continuations de première
classe ; elles sont compilées directement. Ce que ce module vous offre est un
moyen de **modéliser**, de **prouver des propriétés sur**, ou de **traduire**
du code issu de langages qui utilisent effectivement shift/reset : les
gestionnaires d'effets d'OCaml, le `call/cc` de Scheme sous forme délimitée, les
prompts délimités de Racket, les expressions de calcul de F\#, et tout système
d'effets algébriques.

Utilisez ce module lorsque vous souhaitez :

- Étudier de manière opérationnelle un calcul de continuations délimitées.
- Traduire un programme à gestionnaires d'effets en code Verum sans `shift`/`reset` à l'exécution.
- Vérifier des propriétés de programmes à flux de contrôle d'ordre supérieur.

## Organisation du module {#module-shape}

| Fichier           | Contenu                                                                            |
|-------------------|------------------------------------------------------------------------------------|
| `continuation.vr` | Algèbre `CcTerm`, constructeurs intelligents, prédicats, substitution évitant la capture |

Le module est volontairement compact. Il n'y a pas de réducteur ici — la
recherche sur le compilateur de Verum utilise [`verum_types.continuation_calculus`]
(crate Rust) pour le moteur de réduction proprement dit ; la couche en pur Verum
constitue l'algèbre de types.

## Termes {#terms}

```verum
public type CcTerm is
    | Const  { payload: Text }                                       // valeur atomique
    | Var    { name: Text }                                          // x
    | Lam    { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App    { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset  { inner: Heap<CcTerm> }                                 // reset M
    | Shift  { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — une charge utile de valeur atomique. Le champ `Text` est une
  étiquette libre ; le calcul est polymorphe sur le domaine de valeurs.
- `Var`, `Lam`, `App` — le noyau ordinaire du lambda-calcul.
- `Reset` — un **délimiteur**. L'évaluation de `reset M` évalue `M` entièrement,
  mais tout `shift` à l'intérieur de `M` ne capture que jusqu'à cette frontière.
- `Shift` — **capture de continuation**. À l'intérieur de `reset`, `shift k. M`
  capture le calcul environnant en tant que `k` (une valeur de continuation) et
  évalue `M` avec `k` lié.

### Forme des champs {#field-shape}

Les enfants de `Lam`, `App`, `Reset` et `Shift` sont placés dans `Heap<T>` car
`CcTerm` est récursif. L'indirection sur le tas est inévitable pour obtenir une
représentation de taille fixe d'un arbre non borné.

## Constructeurs intelligents {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm                 // constante atomique
public fn cc_var(name: Text) -> CcTerm                      // variable libre
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm       // λ-abstraction
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm            // application
public fn cc_reset(m: CcTerm) -> CcTerm                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm    // shift k. M
```

Préférez les constructeurs intelligents aux constructeurs bruts de variantes —
ils gèrent l'enveloppement dans `Heap<T>` pour vous.

## Prédicats {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Un terme est une **valeur** s'il ne peut plus se réduire seul. Dans ce calcul,
seuls `Const` et `Lam` sont des valeurs. Les variables, les applications, `reset`
et `shift` sont tous des rédèxes (ou contiennent des rédèxes).

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

## Substitution évitant la capture {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Substitue `to` à chaque occurrence **libre** de la variable nommée `from` dans
`t`. Respecte la portée des lieurs — ne substitue pas sous un `Lam` ou un `Shift`
qui relie `from`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e' = cc_substitute(e, "x", cc_const("hello"));
// e' = λy. "hello" y
```

## Règles de réduction {#reduction-rules}

La sémantique opérationnelle à trois règles :

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (lorsque V est une valeur)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (capture-shift)
```

La **β-réduction** est l'application ordinaire de fonction.

**reset-value** stipule : une fois que le sous-calcul délimité atteint une
valeur, le délimiteur est retiré.

**shift-capture** est la règle distinctive. `E` est le contexte d'évaluation —
tout ce qui se trouve strictement à l'extérieur de `shift` mais à l'intérieur
de `reset`. La continuation capturée est `λx. reset E[x]` : une fonction qui,
lorsqu'elle est appelée avec `x`, réinjecte `x` dans le trou de `E` et
réinitialise le calcul résultant afin que le prochain `shift` dans `E[x]` se lie
à *ce* `reset`, et non à un délimiteur englobant.

### Ce qui rend `shift`/`reset` puissant {#what-makes-shift-reset-powerful}

Une continuation capturée est une **valeur de première classe** :

- Elle peut être **appelée zéro fois** (abandonner la continuation).
- Elle peut être **appelée une fois** (le cas usuel — comportement de type `yield`).
- Elle peut être **appelée plusieurs fois** (recherche non déterministe,
  retour arrière, coroutines).

Presque toute construction de contrôle d'ordre supérieur se ramène à l'un de ces
motifs.

## Encodage des opérateurs de contrôle {#encoding-control-operators}

### `yield` (capture à coup unique) {#yield-one-shot-capture}

Un générateur qui produit une valeur une fois et reprend :

```verum
// reset ( ... shift k. (yield_value, k) ... )
let producer =
    cc_reset(
        cc_app(
            cc_lam("x", cc_app(cc_var("consume"), cc_var("x"))),
            cc_shift("k", cc_const("yield-value"))
        )
    );
```

Après réduction, `k` est lié au contexte capturé `consume _`. La valeur produite
par le générateur est `"yield-value"` ; invoquer `k` sur une nouvelle entrée
fait avancer le générateur.

### Gestion des exceptions (capture à zéro coup) {#exception-handling-zero-shot-capture}

Une exception qui ignore la continuation capturée :

```verum
// reset ( ... shift k. handler ... )     (ignore k)
let with_exception =
    cc_reset(
        cc_app(
            cc_lam("x", cc_var("use_result")),
            cc_shift("k",
                cc_const("error!")          // le corps ignore k
            )
        )
    );
```

Comme `k` n'est pas utilisé, le calcul environnant est **interrompu** et
remplacé par la valeur du corps du shift. C'est exactement ainsi que `throw` et
`try/recover` sont désucrés dans certains langages.

### Choix non déterministe (capture à coups multiples) {#non-deterministic-choice-multi-shot-capture}

```verum
// shift k. (k "left", k "right")
let choice_body =
    cc_shift("k",
        cc_app(
            cc_app(cc_var("pair"),
                   cc_app(cc_var("k"), cc_const("left"))),
            cc_app(cc_var("k"), cc_const("right"))
        )
    );

let non_det = cc_reset(cc_app(cc_var("consume"), choice_body));
```

La continuation `k` est invoquée deux fois. Le résultat est une paire de ce que
la continuation produirait pour chacune des deux entrées possibles — le
non-déterminisme angélique classique.

## Pourquoi Verum livre ceci comme bibliothèque et non comme fonctionnalité du langage {#why-verum-ships-this-as-a-library-not-a-language-feature}

La conception de Verum retient un ensemble **restreint et spécialisé** de
mécanismes de contrôle :

- `async fn` pour la suspension (désucré en machine à états, sans continuations).
- `fn*` / `async fn*` pour les générateurs (protocole d'itérateur, sans continuations).
- `Result<T, E>` + `?` pour les erreurs récupérables (types sommes, sans déroulement de pile).
- `panic` + `recover` pour le déroulement de pile (par tâche ; sans capture de continuation).

Cet ensemble est **à coût nul**, **interopérable avec le C** et **vérifiable**.
Des continuations délimitées de première classe ajouteraient un coût à
l'exécution — une copie de la pile d'appels lors de la capture — ainsi qu'un
fardeau de vérification. En exposant le calcul sous forme d'algèbre de termes
pure, Verum vous permet de raisonner sur des programmes à base de continuations
tout en gardant l'exécution du langage prévisible.

## Moteur de réduction {#reduction-engine}

Les trois règles documentées sont livrées sous la forme d'un réducteur à petits
pas aux côtés de la substitution et de l'α-équivalence :

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

- `cc_step` déclenche β en tête de `App`, les règles valeur/shift à
  l'intérieur de `Reset`, et réduit sous les congruences (sous la tête et
  l'argument d'`App`, sous le corps de `Reset`). Un `Shift` en dehors de tout
  `Reset` est bloqué — ce qui correspond à la sémantique opérationnelle du
  contrôle délimité.
- La continuation capturée dans la règle shift-capture est réifiée en
  `λx. reset x` avec un `x` frais (choisi de façon à ne pas masquer par erreur
  une variable libre dans `body`).
- `cc_normalise(t, gas)` exécute `cc_step` jusqu'à un point fixe avec un budget
  strict d'étapes, en renvoyant `(final, steps_used)`. `steps_used < gas`
  signifie qu'une forme normale a été atteinte.
- `cc_alpha_eq` compare les termes à un renommage cohérent près des lieurs
  `Lam` / `Shift`, via la même technique de suivi de profondeur que
  [`cbpv_alpha_eq`](/fr/docs/stdlib/eval).

```verum
// reset (shift k. k 5) ↦ reset (5 5) … via la continuation réifiée
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Voir aussi {#see-also}

- **[Asynchronisme et concurrence](/fr/docs/language/async-concurrency)** —
  l'approche de Verum pour la suspension.
- **[`stdlib/eval`](/fr/docs/stdlib/eval)** — un autre module de réduction de
  termes : l'évaluation d'expressions à la compilation.
- **[`stdlib/logic`](/fr/docs/stdlib/logic)** — logique au niveau des types,
  orthogonale à cette algèbre d'exécution.
- Article : *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
