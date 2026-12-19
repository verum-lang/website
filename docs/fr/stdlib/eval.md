---
sidebar_position: 3
title: eval
description: Algèbre de termes Call-by-Push-Value — fondements pour les effets et les stratégies d'évaluation.
status: regression-only
locale: "fr"
canonicalId: "stdlib/eval"
canonicalSha256: "37707d28933641dc"
slug: "/fr/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Algèbre de termes pour le **Call-by-Push-Value** (CBPV) — le cadre unificateur de Levy qui se situe entre l'appel par valeur (call-by-value) et l'appel par nom (call-by-name). Ce module constitue l'interface utilisateur du noyau d'analyse CBPV dans [`verum_types.cbpv`](/fr/docs/architecture/crate-map) ; le crate Rust effectue la réduction, tandis que ce module Verum vous fournit l'algèbre syntaxique.

Utilisez ce module pour :

- Étudier le CBPV en tant que calcul.
- Traduire entre des programmes CBV (appel par valeur) et CBN (appel par nom).
- Construire des représentations intermédiaires (IR) nécessitant un traitement rigoureux des calculs différés (thunks) et forcés.
- Vérifier les propriétés des traductions avec suivi des effets.

## Pourquoi le CBPV ? {#why-cbpv}

Le CBPV sépare la syntaxe en **valeurs** et en **calculs** :

- Une **valeur** est pure, copiable et effaçable. Les fonctions, variables, littéraux numériques et thunks sont tous des valeurs.
- Un **calcul** est une action potentiellement à effets. Il **doit** être séquencé pour produire une valeur ; il ne peut pas être dupliqué arbitrairement.

Cette séparation offre un cadre net aux effets et à la stratégie d'évaluation. L'appel par valeur (CBV) comme l'appel par nom (CBN) s'encodent tous deux en CBPV :

- CBV = « chaque argument est un calcul `return V` ».
- CBN = « chaque argument est une valeur `thunk (return V)` ».

Le CBPV est la représentation intermédiaire de choix lorsque vous vous souciez à la fois de la paresse et de la strictitude, ce qui explique pourquoi le compilateur Verum l'utilise pour analyser les fonctions `pure`, abaisser le méta-code multi-étapes et vérifier la séparation `Async` / `IO`.

## Structure du module {#module-shape}

| Fichier    | Contenu                                                                             |
|------------|-------------------------------------------------------------------------------------|
| `cbpv.vr`  | `CbpvKind`, `CbpvTerm`, constructeurs intelligents, prédicat de sorte, prédicat de canonicité |

## Sortes {#kinds}

```verum
public type CbpvKind is Value | Computation;
```

Chaque terme CBPV possède exactement une sorte. Connaître la sorte d'un terme permet au compilateur de rejeter des incohérences telles que forcer directement un calcul ou renvoyer un calcul suspendu comme une valeur.

## Termes {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (C)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // C to x. C'     (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // C V            (C)
```

- `Var` — référence de variable (**valeur**).
- `Lam` — abstraction de fonction (**calcul**). Contrairement au λ-calcul ordinaire, une lambda est un calcul et non une valeur, car la forcer exécute son corps.
- `Thunk` — calcul suspendu, détenu comme une valeur.
- `Return` — élève une valeur en un calcul trivial.
- `SeqTo` — séquencement : exécute le producteur, lie la valeur retournée et poursuit avec le corps.
- `Force` — exécute un thunk.
- `App` — applique un calcul de fonction à un argument valeur.

## Constructeurs intelligents {#smart-constructors}

Privilégiez ces fonctions aux constructeurs bruts de variantes — elles enveloppent les enfants dans `Heap<T>` :

```verum
public fn cbpv_var(name: Text) -> CbpvTerm
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm
```

## Prédicats {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Renvoie la sorte syntaxique de `t`. N'échoue jamais — chaque terme bien formé possède une sorte unique.

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")),      CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Un terme est **canonique** s'il est en forme normale : `Var`, `Lam`, `Thunk`, ou `Return(V)` où `V` est lui-même canonique. Les termes canoniques sont des valeurs qu'un observateur peut inspecter sans réduction supplémentaire.

```verum
assert(cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Règles de réduction {#reduction-rules}

```
(λx. C) V                     ↦   C[x := V]                         (β)
force (thunk C)               ↦   C                                  (force/thunk)
(return V) to x. C            ↦   C[x := V]                         (bind)
```

Ces trois règles sont complètes pour le CBPV pur. Les effets les étendent — une implémentation réelle ajoute des règles pour `IO`, `State` et consorts ; l'algèbre pure ci-dessus est celle sur laquelle opère le vérificateur `pure` de Verum.

## Surface de substitution et de réduction {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

- `cbpv_substitute` **évite la capture** : lors de la descente sous un lieur qui capturerait une variable libre du terme de remplacement, ce lieur est α-renommé avec un nom frais.
- `cbpv_step` restitue le terme dans chacune des branches (`Stepped` / `Normal`) afin que l'itération n'exige pas `Clone` — le type algébrique porte des enfants `Heap<CbpvTerm>` et la possession est transmise tout au long de la boucle.
- `cbpv_normalise(t, gas)` exécute le réducteur à petits pas jusqu'à un point fixe avec un budget strict d'étapes. Renvoie `(final_term, steps_used)` ; `steps_used < gas` signifie qu'une forme normale a été atteinte, `steps_used == gas` signifie que le budget a été épuisé sur une réduction qui ne termine pas (par ex. `ω = thunk (force x)`).
- `cbpv_alpha_eq` compare deux termes à un renommage cohérent près des variables liées, via des contextes de renommage suivant la profondeur (approche par niveaux de de Bruijn).

```verum
let prog   = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                      cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y ; steps == 1.
```

## Exemple détaillé — encodage CBV vs CBN {#worked-example-cbv-vs-cbn-encoding}

Considérons l'expression `(λx. x + x) (1 + 2)`.

### Encodage CBV (l'argument est un `return V`) {#cbv-encoding-argument-is-a-return-v}

```verum
// Source : (λx. x + x) (1 + 2)
// CBV :    (1 + 2) to y. (λx. x + x) y

let arg = cbpv_return(/* 1 + 2 encodé */);
let fn_ = cbpv_lam("x", /* x + x */);

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_, cbpv_var("y")));
```

L'argument est **évalué en premier**, puis lié, puis transmis à la fonction.

### Encodage CBN (l'argument est un `thunk (return V)`) {#cbn-encoding-argument-is-a-thunk-return-v}

```verum
// CBN :    (λx. (force x) + (force x)) (thunk (return (1 + 2)))

let arg  = cbpv_thunk(cbpv_return(/* 1 + 2 */));
let fn_  = cbpv_lam(
    "x",
    /* cbpv_force(x) + cbpv_force(x) — utilise x deux fois, réexécute */
);

let program = cbpv_app(fn_, arg);
```

En CBN, l'argument est suspendu ; chaque utilisation de `x` dans le corps de la fonction force de nouveau le thunk — le calcul de `1 + 2` s'exécute deux fois.

Le CBPV rend ces deux formes syntaxiquement explicites. Le compilateur peut choisir l'un ou l'autre encodage — ou une analyse peut décider lequel est le plus rapide par site d'appel.

## Utilisation par le compilateur Verum {#use-by-the-verum-compiler}

Le compilateur traduit des constructions de niveau utilisateur vers le CBPV pour la vérification :

- Corps de `pure fn` → un calcul CBPV pur.
- Corps de `async fn` → un calcul CBPV avec effets `IO`/`Async`.
- `@const expr` → un calcul CBPV évalué à la compilation.
- `yield` de générateur `fn*` → un `SeqTo` CBPV avec un lieur reprenable.

Cette correspondance n'est pas exposée en tant qu'API utilisateur — ce module est l'*algèbre de termes* produite par ces traductions.

## Limitations {#limitations}

Le module est volontairement minimal :

- Aucun réducteur intégré — utilisez `cbpv_is_canonical` + le filtrage par motif pour piloter un réducteur pas à pas si vous en avez besoin.
- Aucun jugement de typage — l'usage prévu se situe après le contrôle de types (le noyau Rust vérifie déjà les sortes).
- Aucune couche d'effets — Verum suit les effets de bord à l'aide de PROPRIÉTÉS COMPUTATIONNELLES inférées depuis le code, et non via des opérateurs CBPV ni un système d'effets.

## Relation avec `core.control` {#relationship-to-core-control}

Les deux modules exposent des algèbres de termes pour l'étude du flot de contrôle :

| Module             | Calcul                                           |
|--------------------|--------------------------------------------------|
| `core.control`     | Continuations délimitées (shift/reset).          |
| `core.eval`        | Call-by-push-value (CBPV).                       |

Ils sont **orthogonaux** — chacun convient à un type d'étude sémantique différent. Le CBPV est le cadre canonique pour la sémantique monadique et l'analyse d'effets ; shift/reset est le cadre canonique pour le contrôle expressif (coroutines, retour sur trace, gestionnaires).

## Voir aussi {#see-also}

- **[`stdlib/control`](/fr/docs/stdlib/control)** — continuations délimitées.
- **[Fonctions → modificateurs](/fr/docs/language/functions#function-modifiers)** — `pure` utilise le fragment pur du CBPV.
- **[Architecture → pipeline de compilation](/fr/docs/architecture/compilation-pipeline)** — la place du CBPV dans l'abaissement.
- Article : *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
