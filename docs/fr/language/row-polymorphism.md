---
sidebar_position: 10
title: Polymorphisme de rangées
description: "Les types enregistrement ouverts sont analysés aujourd’hui ; ce qu’ils vérifient et ce qui n’est pas encore implémenté."
locale: "fr"
canonicalId: "language/row-polymorphism"
canonicalSha256: "d0fee0e172cf0d72"
slug: "/fr/docs/language/row-polymorphism"
---

# Polymorphisme de rangées {#row-polymorphism}

> **En bref.** Le **type** `{ x: Int | r }` — « un enregistrement contenant au moins
> `x: Int`, où `r` représente le reste » — fait partie de la grammaire et
> est analysé aujourd’hui. Il ne contraint **encore** rien : un enregistrement sans
> `x` est accepté là où un tel champ est requis. La moitié de la conception située
> au niveau des expressions (littéraux d’enregistrement anonymes, éclatement par barre
> verticale, prédicats d’absence) n’est pas implémentée du tout.

:::warning{title="État — mesuré, et non planifié"}
Chaque ligne du tableau en fin de page a été mesurée avec
`verum check`, chaque sonde différant de son témoin sur une seule
valeur. Trois fonctionnalités que cette page qualifiait auparavant de **Stables**
ne fonctionnent pas. Lisez le tableau avant de vous appuyer sur cette fonctionnalité.
:::

## L’idée {#the-idea}

Un type enregistrement fermé `{ x: Int, y: Int }` nomme exactement deux champs. Un
type **ouvert**, `{ x: Int | r }`, est censé signifier « au moins `x: Int` ; `r`
capture tout ce qui s’y trouve par ailleurs », afin qu’une même fonction serve tout
enregistrement qui porte les champs qu’elle lit effectivement :

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Telle est la conception. Ce qui suit présente l’état réel de l’implémentation.

## Ce qui est analysé et fonctionne {#what-parses-and-works}

**Types enregistrement ouverts dans une signature.** `grammar/verum.ebnf:1403` donne :

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

ainsi `{ x: Float, y: Float | r }` est syntaxiquement valide dans toute position de type, et
l’analyseur syntaxique le construit (`TypeKind::Record { fields, row_var }`). Une fonction
déclarée ainsi compile, et un `Point` qui lui est passé est accepté.

Notez que la grammaire n’admet qu’**une seule** variable de rangée, pas une liste : `{ x: Int | r, s }`
n’appartient pas au langage.

**Mise à jour d’enregistrement, avec la syntaxe à virgule.** Une mise à jour fonctionnelle existe —
`field_inits` se termine par une clause optionnelle `'..' , expression` :

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok : b provient de base
```

Elle exige le **type nommé** devant et une **virgule** avant `..`.

## Ce qui ne fonctionne pas encore {#what-does-not-work-yet}

**Le type enregistrement ouvert ne contraint rien.** Ces deux appels sont acceptés :

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // accepté — correct
dist(Only { z: 1.0 });            // ÉGALEMENT accepté — devrait être refusé
```

Le second appel passe un enregistrement qui ne possède ni `x` ni `y`. Le type de rangée
est actuellement une syntaxe sans vérification, de sorte qu’il documente l’intention
sans l’appliquer.

**Les littéraux d’enregistrement anonymes n’existent pas.** `record_expr = path , '{' ,
field_inits , '}'` exige un type nommé, donc :

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

les accolades sont analysées comme un **bloc**, et `a` comme une expression.

**L’éclatement par barre verticale n’est pas la syntaxe de mise à jour — et il signifie
silencieusement autre chose.** Cette page montrait auparavant `{ c: 3 | ..base }`. Avec un type
nommé devant, il est analysé comme un *OU bit à bit* entre `3` et l’*intervalle*
`..base` :

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Utilisez la syntaxe avec virgule ci-dessus.

**Les prédicats d’absence provoquent une erreur d’analyse syntaxique.** `where r # y` — la contrainte
que cette page décrivait comme propagée à travers l’inférence — ne figure ni dans la grammaire
ni dans l’analyseur syntaxique :

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

Par conséquent, le message d’erreur que citait cette page (« row `r` must lack field
`x` ») ne peut pas être produit par le compilateur.

## État d’avancement {#status}

| Fonctionnalité | État | Mesuré |
|---|---|---|
| Analyse du type enregistrement ouvert (`{ x: T \| r }`) | **Fonctionne** | accepté dans une signature |
| *Vérification* du type enregistrement ouvert | **Non implémenté** | un enregistrement sans les champs nommés est accepté |
| Mise à jour d’enregistrement `P { a: 5, ..base }` | **Fonctionne** | 0 erreur |
| Littéral d’enregistrement anonyme `{ a: 1 }` | **Non implémenté** | E100 — analysé comme un bloc |
| Éclatement par barre verticale `{ a: 5 \| ..base }` | **Non implémenté** | analysé comme un OU bit à bit avec un intervalle |
| Prédicat d’absence `where r # y` | **Non implémenté** | erreur d’analyse E032 |
| Deux variables de rangée `{ x: T \| r, s }` | **Absent de la grammaire** | une seule variable de rangée |
| Dispatch de protocole fondé sur les rangées | **Non implémenté** | — |

## Voir aussi {#see-also}

- [Types](./types.md) — les enregistrements et leur forme fermée.
- [Génériques](./generics.md) — les paramètres de type.
- [Référence de grammaire — Types](../reference/grammar-ebnf.md#2-7-types) — la
  production formelle `record_type`, qui fait autorité ici.
