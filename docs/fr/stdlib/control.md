---
sidebar_position: 4
title: control
description: "Continuations délimitées — algèbre de termes shift / reset."
status: partial
status_detail: "Les tests de conformité de l'interpréteur dans core-tests/control/continuation couvrent la construction de CcTerm, l'analyse des variables libres, la substitution évitant la capture, la réduction à petits pas, la normalisation à budget borné et l'alpha-équivalence. La remontée générale de shift à travers un contexte d'évaluation et la parité AOT native sont suivies séparément."
locale: "fr"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/fr/docs/stdlib/control"
---

# `core.control` — Continuations délimitées {#core-control-delimited-continuations}

Algèbre de termes et réducteur à petits pas pour les **continuations
délimitées** via `shift` et `reset`.

Le module expose le calcul des continuations sous la forme d'une structure de
données accompagnée de l'analyse des variables libres, de la substitution
évitant la capture, de la réduction à petits pas, de la normalisation à budget
borné et de l'α-équivalence. Les propres primitives de concurrence de Verum —
`async fn`, les fonctions génératrices (`fn*`) et l'échelle d'erreurs
`Result` — n'utilisent pas de continuations de première classe ; elles sont
compilées directement. Ce que ce module vous offre est un moyen de
**modéliser**, de **prouver des propriétés sur**, ou de **traduire** du code
issu de langages qui utilisent effectivement shift/reset : les gestionnaires
d'effets d'OCaml, le `call/cc` délimité de Scheme, les prompts délimités de
Racket, les expressions de calcul de F\# et les systèmes d'effets algébriques.

Utilisez ce module lorsque vous souhaitez :

- Étudier de manière opérationnelle un calcul de continuations délimitées.
- Traduire un programme à gestionnaires d'effets en code Verum sans
  `shift`/`reset` à l'exécution.
- Vérifier des propriétés de programmes à flux de contrôle d'ordre supérieur.

## Choisir un mécanisme de flux de contrôle {#choosing-a-control-flow-mechanism}

| Besoin | Utiliser | Pourquoi |
|---|---|---|
| Erreurs récupérables et retour anticipé | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Compilé directement sans aucune allocation de continuation |
| Concurrence coopérative et annulation structurée | `async fn` + `Nursery` ([`core.async`](./async.md)) | Abaissement en machine à états intégré à l'exécuteur |
| Flux tirés paresseux et coroutines | Fonctions génératrices (`fn*`) + `Iterator` | Abaissement direct en machine à états sans capture sur le tas |
| Modéliser, prouver ou traduire des calculs `shift` / `reset` | `core.control.continuation` | AST `CcTerm` en pur Verum, substitution évitant la capture et réducteur à petits pas à budget borné |

## Organisation du module {#module-shape}

| Fichier | Contenu |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, constructeurs intelligents, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` est le miroir au niveau source du noyau d'analyse
`verum_types::continuation_calculus` du compilateur, livrant à la fois
l'algèbre de termes et un réducteur exécutable à petits pas en pur Verum.

## Démarrage rapide {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Réduire un β-rédex dans reset : reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Capture shift à usage unique : reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Termes {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // valeur atomique
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — une charge utile de valeur atomique. Le champ `Text` est une
  étiquette libre ; le calcul est polymorphe sur le domaine de valeurs.
- `Var`, `Lam`, `App` — le noyau ordinaire du lambda-calcul.
- `Reset` — un **délimiteur**. L'évaluation de `reset M` évalue `M`
  entièrement, et tout `shift` à l'intérieur de `M` capture jusqu'à cette
  frontière.
- `Shift` — **capture de continuation**. À l'intérieur de `reset`, `shift k. M`
  capture le calcul environnant en tant que `k` (une valeur de continuation) et
  évalue `M` avec `k` lié.

`CcTerm` implémente `PartialEq`, `Eq`, `Display` et `Debug`. `PartialEq` / `Eq`
vérifient l'égalité syntaxique (`λx. x` et `λy. y` sont considérés comme
inégaux) ; utilisez `cc_alpha_eq` pour l'α-équivalence.

### Forme des champs {#field-shape}

Les enfants de `Lam`, `App`, `Reset` et `Shift` sont placés dans `Heap<T>` car
`CcTerm` est récursif. L'indirection sur le tas fournit une représentation de
taille fixe pour un arbre syntaxique non borné.

## Constructeurs intelligents {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // constante atomique
public fn cc_var(name: Text) -> CcTerm;                      // variable libre
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-abstraction
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // application
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Utilisez les constructeurs intelligents plutôt que les littéraux de variantes
bruts : tous les champs des variantes de `CcTerm` sont privés au module dans
`core.control.continuation`, et les constructeurs intelligents gèrent
l'enveloppement dans `Heap<T>`.

## Prédicats {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Un terme est une **valeur** s'il ne peut plus se réduire seul. Dans ce calcul,
seuls `Const` et `Lam` sont des valeurs. Les variables, les applications,
`reset` et `shift` ne sont pas des valeurs.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Renvoie `true` si `name` apparaît libre dans `t` — c'est-à-dire non lié par un
`Lam` ou un `Shift` englobant portant le même nom. Utilisé en interne par la
substitution évitant la capture afin de déterminer lorsqu'un α-renommage est
nécessaire.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Substitution évitant la capture {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Substitue `to` à chaque occurrence **libre** de la variable nommée `from` dans
`t`. Respecte la portée des lieurs — ignore les sous-termes masqués sous un
`Lam` ou un `Shift` qui relie `from`, et α-renomme tout lieur qui capturerait
une variable libre de `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Règles de réduction {#reduction-rules}

La sémantique opérationnelle à trois règles de shift/reset :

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
réinitialise le calcul résultant afin que tout `shift` ultérieur dans `E[x]` se
lie à *ce* `reset`, et non à un délimiteur englobant. Dans `cc_step`, la règle
de prompt immédiat se déclenche sous la forme
`reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Ce qui rend `shift`/`reset` puissant {#what-makes-shift-reset-powerful}

Une continuation capturée est une **valeur de première classe** :

- Elle peut être **appelée zéro fois** (abandonner la continuation).
- Elle peut être **appelée une fois** (le cas usuel — comportement de type
  `yield`).
- Elle peut être **appelée plusieurs fois** (recherche non déterministe,
  retour arrière, coroutines).

Presque toute construction de contrôle d'ordre supérieur se ramène à l'un de
ces motifs.

## Encodage des opérateurs de contrôle {#encoding-control-operators}

Les trois motifs ci-dessous illustrent les encodages classiques de shift/reset
dans l'algèbre de termes. Notez que le réducteur à petits pas de `cc_step` ne
déclenche actuellement la capture de shift que directement sous un `Reset`
(`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) avec β-réduction en
appel par nom sur `App(Lam, arg)`, plutôt que de faire remonter `shift` à
travers un contexte d'évaluation environnant arbitraire `E[...]`.

### `yield` (capture à coup unique) {#yield-one-shot-capture}

Un terme utilisant `shift` directement sous `reset` invoque `k` une fois pour
reprendre avec une valeur produite :

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Sous `cc_normalise(producer, 100)`, `k` est lié à `λx. reset x` et le terme se
réduit proprement en `cc_const("yield-value")`.

### Gestion des exceptions (capture à zéro coup) {#exception-handling-zero-shot-capture}

Un `shift` d'abandon ignore la continuation capturée `k` :

```verum
// reset (shift k. "error!")   (le corps ignore k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Comme `k` n'est pas utilisé, la continuation capturée est écartée et
`cc_normalise(with_exception, 100)` se réduit directement en
`cc_const("error!")`.

### Choix non déterministe (capture à coups multiples) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

La continuation `k` est invoquée deux fois à l'intérieur du corps du `shift`,
réduisant les deux branches (`k "left"` et `k "right"`) en arguments de `pair`.

## Pourquoi Verum livre ceci comme bibliothèque et non comme fonctionnalité du langage {#why-verum-ships-this-as-a-library-not-a-language-feature}

La conception de Verum retient un ensemble **restreint et spécialisé** de
mécanismes de contrôle :

- `async fn` pour la suspension (désucré en machine à états, sans
  continuations).
- `fn*` / `async fn*` pour les générateurs (protocole d'itérateur, sans
  continuations).
- `Result<T, E>` + `?` pour les erreurs récupérables (types sommes, sans
  déroulement de pile).
- `panic` + `recover` pour le déroulement de pile (par tâche ; sans capture de
  continuation).

Cet ensemble est **à coût nul**, **interopérable avec le C** et **vérifiable**.
Des continuations délimitées de première classe ajouteraient un coût à
l'exécution — une copie de la pile d'appels lors de la capture — ainsi qu'un
fardeau de vérification. En exposant le calcul sous forme d'algèbre de termes
pure et de réducteur, Verum vous permet de raisonner sur des programmes à base
de continuations tout en gardant l'exécution du langage prévisible.

## Moteur de réduction {#reduction-engine}

Les trois règles de réduction sont livrées sous la forme d'un réducteur à
petits pas aux côtés de l'analyse des variables libres, de la substitution et
de l'α-équivalence :

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` implémente également `PartialEq`, `Eq`, `Display` et `Debug`.

- `cc_step` déclenche β en tête de `App`, les règles valeur et `Shift`
  immédiat à l'intérieur de `Reset`, et réduit sous les congruences (sous la
  tête et l'argument d'`App`, et sous le corps de `Reset`). Un `Shift` en
  dehors de tout `Reset` est bloqué — ce qui correspond à la sémantique
  opérationnelle du contrôle délimité.
- La continuation capturée dans la règle de shift immédiat est réifiée en
  `λx. reset x` avec un `x` frais (choisi de façon à ne pas masquer une
  variable libre dans `body`).
- `cc_normalise(t, gas)` exécute la réduction jusqu'à un point fixe avec un
  budget strict d'étapes, en renvoyant `(final, steps_used)`.
  `steps_used < gas` garantit qu'une forme normale a été atteinte (atteindre
  une forme normale à l'étape `gas` elle-même renvoie `steps_used == gas`).
- `cc_alpha_eq` compare les termes à un renommage cohérent près des lieurs
  `Lam` / `Shift`, via un parcours parallèle avec suivi de portée comme
  [`cbpv_alpha_eq`](/fr/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Statut {#status}

| Fichier | Statut | Suite de conformité |
| --- | --- | --- |
| `mod.vr` | **partial** | — (réexportations chapeau) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Voir aussi {#see-also}

- **[Asynchronisme et concurrence](/fr/docs/language/async-concurrency)** —
  l'approche de Verum pour la suspension.
- **[`stdlib/eval`](/fr/docs/stdlib/eval)** — algèbre de termes
  Call-by-Push-Value et réducteur à petits pas.
- **[`stdlib/logic`](/fr/docs/stdlib/logic)** — logique au niveau des types,
  orthogonale à cette algèbre de contrôle.
- Article : *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
