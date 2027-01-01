---
sidebar_position: 3
title: eval
description: "Algèbre de termes Call-by-Push-Value — fondements pour les propriétés computationnelles et les stratégies d'évaluation."
status: partial
status_detail: "Les tests de conformité de l'interpréteur dans core-tests/eval/cbpv couvrent l'algèbre CbpvTerm, la classification en catégories syntaxiques, le prédicat de valeur canonique, la substitution évitant la capture, la réduction à petits pas, la normalisation à budget borné et l'alpha-équivalence. La parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/fr/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Algèbre de termes et réducteur à petits pas pour le **Call-by-Push-Value**
(CBPV) — le cadre unificateur de Levy qui se situe entre l'appel par valeur
(call-by-value) et l'appel par nom (call-by-name). Ce module est le miroir
visible par l'utilisateur du noyau d'analyse CBPV dans
[`verum_types::cbpv`](/fr/docs/architecture/crate-map), livrant l'algèbre
syntaxique, la classification en catégories syntaxiques, la substitution
évitant la capture, la réduction à petits pas, la normalisation à budget borné
et l'α-équivalence en pur Verum.

Utilisez ce module pour :

- Étudier le CBPV en tant que calcul.
- Traduire entre des programmes CBV (appel par valeur) et CBN (appel par nom).
- Construire des représentations intermédiaires (IR) nécessitant un traitement
  rigoureux des calculs différés (thunks) et forcés.
- Vérifier les propriétés des traductions de stratégies d'évaluation.

## Pourquoi le CBPV ? {#why-cbpv}

Le CBPV sépare la syntaxe en **valeurs** et en **calculs** :

- Une **valeur** est pure, copiable et effaçable — variables, lambdas et
  thunks.
- Un **calcul** est une action potentiellement à effets. Il **doit** être
  séquencé pour produire une valeur ; il ne peut pas être dupliqué
  arbitrairement.

Cette séparation offre un cadre net à la stratégie d'évaluation. L'appel par
valeur (CBV) comme l'appel par nom (CBN) s'encodent tous deux en CBPV :

- CBV = évaluer d'abord les arguments via `SeqTo`, puis transmettre des valeurs.
- CBN = suspendre les arguments en tant que valeurs `thunk (return V)` et les
  forcer via `force` à chaque site d'utilisation.

Le CBPV est la représentation intermédiaire de choix lorsque l'on raisonne à la
fois sur la paresse et sur la strictitude, ce qui explique pourquoi le
compilateur Verum l'utilise pour analyser les fonctions `pure`, abaisser le
méta-code étagé et vérifier la séparation `Async` / `IO`.

## Choisir un modèle d'évaluation {#choosing-an-evaluation-model}

| Modèle | Représentation dans `core.eval.cbpv` | Usage typique |
|---|---|---|
| **Appel par valeur (CBV)** | Séquencer les arguments via `SeqTo`, puis passer des termes `CbpvKind.Value` | Sémantique d'évaluation stricte et abaissement d'IR strict |
| **Appel par nom (CBN)** | Suspendre les arguments avec `Thunk(Return(V))` et `Force` à chaque site d'utilisation | Sémantique d'évaluation paresseuse et preuves de traduction non stricte |
| **Call-by-Push-Value (CBPV)** | Séparation explicite de `CbpvKind.Value` et `CbpvKind.Computation` | Analyse unifiée du mélange strict/paresseux, de la pureté et de l'exécution étagée |
| **Continuations délimitées** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Modélisation de gestionnaires d'effets et de calculs de flot de contrôle d'ordre supérieur |

## Structure du module {#module-shape}

| Fichier | Contenu |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, constructeurs intelligents, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Démarrage rapide {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) se réduit en une étape en return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Liaison séquentielle : (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Sortes {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Chaque terme CBPV possède une unique catégorie syntaxique (`CbpvKind.Value` ou
`CbpvKind.Computation`). `CbpvKind` implémente `PartialEq`, `Eq`, `Display` et
`Debug`.

## Termes {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

Dans l'encodage unifié de `core.eval.cbpv`, les deux catégories syntaxiques
partagent un unique type algébrique classifié par `cbpv_kind_of` :

- `Var` — référence de variable (**valeur**).
- `Lam` — **valeur** lambda dont le corps est un calcul.
- `Thunk` — calcul suspendu, encapsulé comme une **valeur**.
- `Return` — élève une valeur en un **calcul** trivial.
- `SeqTo` — **calcul** de séquencement : exécute le producteur, lie la valeur
  retournée à `binder` et poursuit avec `body`.
- `Force` — **calcul** qui exécute un calcul différé (thunk).
- `App` — **calcul** appliquant un terme fonction à un argument valeur.

`CbpvTerm` implémente `PartialEq`, `Eq`, `Display` et `Debug`. `PartialEq` /
`Eq` vérifient l'égalité syntaxique ; utilisez `cbpv_alpha_eq` pour
l'α-équivalence.

## Constructeurs intelligents {#smart-constructors}

Privilégiez ces fonctions aux constructeurs bruts de variantes — elles
enveloppent les enfants dans `Heap<T>` :

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Prédicats {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Renvoie la catégorie syntaxique de `t`. N'échoue jamais — chaque terme bien
formé possède une sorte unique (`Var`, `Lam`, `Thunk` → `CbpvKind.Value` ;
`Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Renvoie `true` si `t` est une **valeur canonique** — précisément `Lam` ou
`Thunk` (ni un `Var` non instancié, ni un nœud de calcul tel que `Return`,
`SeqTo`, `Force` ou `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Règles de réduction {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Ces trois règles sont complètes pour le CBPV pur. `cbpv_step` les applique au
niveau supérieur et sous les congruences (sous `Force`, sous le producteur de
`SeqTo`, sous les opérandes d'`App` et sous `Return`).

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

`CbpvStep` implémente `PartialEq`, `Eq`, `Display` et `Debug`.

- `cbpv_occurs_free` vérifie si `name` apparaît libre dans `t` (non lié par un
  `Lam.param` ou un `SeqTo.binder` englobant).
- `cbpv_substitute` **évite la capture** : lors de la descente sous un lieur
  qui capturerait une variable libre du terme de remplacement, ce lieur est
  α-renommé avec un nom frais.
- `cbpv_step` restitue le terme dans chacune des branches (`Stepped` /
  `Normal`) afin que l'itération n'exige pas de clonage — le type algébrique
  porte des enfants `Heap<CbpvTerm>` et la possession est transmise tout au
  long de la boucle.
- `cbpv_normalise(t, gas)` exécute le réducteur à petits pas jusqu'à un point
  fixe avec un budget strict d'étapes. Renvoie `(final_term, steps_used)` ;
  `steps_used < gas` signifie qu'une forme normale a été atteinte,
  `steps_used == gas` signifie que le budget a été épuisé sur une réduction
  qui ne termine pas (par ex. `ω = thunk (force x)`).
- `cbpv_alpha_eq` compare deux termes à un renommage cohérent près des
  variables liées à l'aide d'une pile de portées parallèle.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y ; steps == 1.
```

## Exemple détaillé — encodage CBV vs CBN {#worked-example-cbv-vs-cbn-encoding}

Considérons l'application d'une fonction `f` à un calcul d'argument `arg`.

### Encodage CBV (évaluer `arg` en premier via `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV : (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Le producteur de l'argument s'exécute **en premier**, lie sa valeur retournée à
`y`, puis passe `y` dans `fn_val`.

### Encodage CBN (suspendre `arg` en tant que `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN : (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

En CBN, l'argument est suspendu comme un thunk ; chaque `cbpv_force` sur `x`
dans le corps de la fonction réexécute le calcul suspendu.

Le CBPV rend les deux formes syntaxiquement explicites afin que les analyses
puissent inspecter et transformer uniformément l'évaluation stricte et
l'évaluation paresseuse.

## Utilisation par le compilateur Verum {#use-by-the-verum-compiler}

Le compilateur traduit des constructions de niveau utilisateur vers le CBPV
dans `verum_types::cbpv` pour l'analyse de l'ordre d'évaluation :

- Corps de `pure fn` → un calcul CBPV pur.
- Corps de `async fn` → un calcul CBPV doté des propriétés `IO`/`Async`.
- Expressions `@const` → calculs CBPV évalués à la compilation.
- `yield` de générateur `fn*` → un `SeqTo` CBPV avec un lieur reprenable.

L'abaissement interne du compilateur n'est pas exposé en tant qu'API
utilisateur — ce module fournit l'algèbre de termes et le réducteur
correspondants côté utilisateur.

## Limitations {#limitations}

Le module est volontairement ciblé :

- Aucun vérificateur statique de jugements de sortes/types — `cbpv_kind_of`
  classifie les nœuds individuellement, tandis que la vérification complète des
  sortes et des types réside dans `verum_types::cbpv`.
- Aucune couche d'effets algébriques — Verum suit les effets de bord à l'aide
  de **propriétés computationnelles** inférées depuis le code, et non via des
  opérateurs d'effets CBPV ni un système d'effets algébriques.

## Relation avec `core.control` {#relationship-to-core-control}

Les deux modules exposent des algèbres de termes et des réducteurs à petits pas
pour l'étude du flot de contrôle et de l'évaluation :

| Module | Calcul |
|---|---|
| `core.control` | Continuations délimitées (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Ils sont **orthogonaux** — chacun convient à un type d'étude sémantique
différent. Le CBPV est le cadre canonique pour la sémantique monadique et
l'analyse de l'ordre d'évaluation ; shift/reset est le cadre canonique pour le
contrôle délimité expressif (coroutines, retour sur trace, gestionnaires).

## Statut {#status}

| Fichier | Statut | Suite de conformité |
| --- | --- | --- |
| `mod.vr` | **partial** | — (réexportations chapeau) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Voir aussi {#see-also}

- **[`stdlib/control`](/fr/docs/stdlib/control)** — continuations délimitées.
- **[Fonctions → modificateurs](/fr/docs/language/functions#function-modifiers)**
  — `pure` utilise le fragment pur du CBPV.
- **[Architecture → pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — la place du CBPV dans l'abaissement.
- Article : *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy,
  2003).
