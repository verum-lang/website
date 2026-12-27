---
sidebar_position: 10
title: Polymorphisme de rangées
description: "Syntaxe des types enregistrement ouverts, mises à jour fonctionnelles d’enregistrements et limites actuelles du contrôle de types."
locale: "fr"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/fr/docs/language/row-polymorphism"
---

# Polymorphisme de rangées {#row-polymorphism}

> **Résumé.** Le **type** enregistrement ouvert `{ x: Int | r }` — « un enregistrement
> contenant au moins `x: Int`, où `r` représente le reste » — fait partie de la grammaire
> et est analysé en position de type. Le vérificateur de types n’impose **pas encore**
> de contraintes de rangée : un enregistrement sans `x` est accepté là où un tel champ
> est requis. La moitié au niveau des expressions (littéraux d’enregistrement anonymes,
> mises à jour par barre verticale et prédicats d’absence) n’est pas implémentée.

:::warning{title="Limites actuelles du contrôle de types"}
Chaque limite du tableau ci-dessous peut être reproduite directement en exécutant
`verum check` sur l’extrait correspondant de cette page. Lisez le tableau d’état
avant de vous appuyer sur les types enregistrement ouverts pour la sûreté structurelle.
:::

## Démarrage rapide {#quick-start}

Utilisez dès aujourd’hui une projection de protocole étroite pour accepter tout enregistrement exposant un champ commun en attendant la maturation des enregistrements ouverts polymorphes par rangées :

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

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

**Types enregistrement ouverts dans une signature.** `grammar/verum.ebnf` (production `record_type`) donne :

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

## Limites actuelles {#current-limitations}

**Le type enregistrement ouvert ne contraint rien.** Ces deux appels sont acceptés :

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // accepté — correct
dist(Only { z: 1.0 });            // ÉGALEMENT accepté — pas encore refusé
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

**La syntaxe avec barre verticale n’est pas une mise à jour d’enregistrement.**
Écrire `{ a: 5 | ..base }` avec un type nommé devant est analysé comme un
*OU bit à bit* entre `5` et l’*intervalle* `..base` :

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Utilisez la syntaxe avec virgule (`P { a: 5, ..base }`) ci-dessus.

**Les prédicats d’absence provoquent une erreur d’analyse syntaxique.** `where r # y`
ne figure ni dans la grammaire ni dans l’analyseur syntaxique :

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## État d’avancement {#status}

| Fonctionnalité | État | Comportement |
|---|---|---|
| Analyse du type enregistrement ouvert (`{ x: T \| r }`) | **Fonctionne** | accepté dans les signatures de types |
| *Vérification* du type enregistrement ouvert | **Non implémenté** | un enregistrement sans les champs nommés est accepté |
| Mise à jour d’enregistrement `P { a: 5, ..base }` | **Fonctionne** | compile avec 0 erreur |
| Littéral d’enregistrement anonyme `{ a: 1 }` | **Non implémenté** | `E100` — analysé comme un bloc |
| Éclatement par barre verticale `{ a: 5 \| ..base }` | **Non implémenté** | analysé comme un OU bit à bit avec un intervalle |
| Prédicat d’absence `where r # y` | **Non implémenté** | erreur d’analyse `E032` |
| Deux variables de rangée `{ x: T \| r, s }` | **Absent de la grammaire** | une seule variable de rangée |
| Dispatch de protocole fondé sur les rangées | **Non implémenté** | — |

## Voir aussi {#see-also}

- [Types](./types.md) — les enregistrements et leur forme fermée.
- [Génériques](./generics.md) — les paramètres de type.
- [Référence de grammaire — Types](../reference/grammar-ebnf.md#2-7-types) — la
  production formelle `record_type`, qui fait autorité ici.
