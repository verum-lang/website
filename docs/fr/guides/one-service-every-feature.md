---
sidebar_position: 8
title: Un service, chaque fonctionnalité
description: Un registre de paquets construit avec les fonctionnalités que Verum possède et que la plupart des langages n'ont pas — chacune justifiant sa place sur une règle réelle.
locale: "fr"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/fr/docs/guides/one-service-every-feature"
---

# Un service, chaque fonctionnalité {#one-service-every-feature}

Un registre de paquets est un bon terrain pour voir à quoi sert Verum. Il obéit à des règles
qui comptent et s'énoncent simplement : une version publiée ne revient jamais
en arrière, un jeton de téléversement ne se dépense qu'une fois, une signature doit être enregistrée,
le temps est une entrée plutôt qu'un fait ambiant. Chaque règle ci-dessous est
exprimée dans le système de types ou prouvée par le compilateur, et chaque section
indique ce qu'aurait coûté l'alternative.

Rien ici n'est théorique : les extraits ci-dessous sont des passages ciblés
tirés d'un service de registre de paquets compilé et exécutable, omettant
le code répétitif de stockage et d'utilitaires lorsqu'il ne porte pas sur la
fonctionnalité illustrée.

## L'invariant vit dans le type {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Un *type de raffinement* porte son prédicat. `Component` n'est pas « un `Int`
que l'on valide dans le constructeur » — ce sont les entiers qui ne sont pas
négatifs, et le compilateur le sait partout où le type apparaît.

L'alternative est un constructeur intelligent accompagné d'un commentaire, et l'invariant
doit être rétabli à chaque point d'utilisation parce que le type l'a oublié.

## La règle centrale est prouvée, pas testée {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` est déchargé par le moteur de vérification formelle pour **toutes** les entrées. Une suite de tests
échantillonne ; ceci ne le fait pas.

Les deux fonctions transportent des faits au niveau des enregistrements à travers la frontière de preuve :

- `rank` reçoit un enregistrement dont les *champs* portent des raffinements (`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). Le vérificateur propage chaque raffinement de champ
  dans le contexte de preuve afin que la combinaison linéaire soit prouvée
  non négative sans répéter les contraintes dans `requires`.
- `bump_patch` retourne un littéral d'enregistrement et énonce sa postcondition sur
  un champ de `result`. Les initialiseurs explicites `field: value` dans un
  littéral d'enregistrement retourné lient directement chaque champ de `result`, de sorte que
  `result.patch > v.patch` se décharge statiquement lui aussi.

Lorsqu'une postcondition ne tient pas, le compilateur ne se contente pas de refuser —
il renvoie les valeurs qui la mettent en défaut :

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

C'est toute la différence entre « votre preuve a échoué » et « voici votre
contre-exemple ».

## Dépenser un jeton est une propriété à la compilation {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Rejouer un jeton de publication est une attaque de la chaîne d'approvisionnement. `affine` fait de la
seconde utilisation une **erreur de compilation**, détectée là où l'erreur est écrite —
plutôt qu'une contrainte d'unicité découverte à l'autre bout d'un
appel réseau, une fois la deuxième requête déjà acceptée.

## Perdre un enregistrement d'audit est aussi une erreur de compilation {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum sépare deux obligations que la plupart des langages fusionnent :

| Modificateur | Obligation | Abandon |
|---|---|---|
| `affine` | au plus une fois | autorisé — le client a abandonné |
| `linear` | exactement une fois | **rejeté** — l'enregistrement serait perdu |

```
error<E303>: linear value `r` must be consumed exactly once
```

La sémantique de déplacement de Rust vous donne la première ligne. La seconde — une valeur qui
ne peut être abandonnée silencieusement — est ce dont a besoin un journal de transparence, et c'est
une garantie différente.

## Le compilateur décide ce qui est pur {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Les propriétés computationnelles — dont `Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `Divergent` et `FFI` — sont **inférées à partir du
corps**. `pure` n'est pas une promesse que le compilateur croit sur parole ;
c'est une affirmation qu'il vérifie :

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Notez ce qui *n'est pas* refusé : une `pure fn` peut affecter ses propres variables locales. Une
boucle accumulant dans `let mut acc` est aussi pure que le pliage (fold) dont elle est issue,
car aucun appelant ne peut l'observer. Les propriétés computationnelles suivent
les effets de bord observables, pas la mutabilité syntaxique.

En Haskell, cette stratification se fait à la main avec des transformateurs de monades. Ici elle
est inférée, et l'annotation est confrontée à l'inférence.

## Le temps est une entrée, pas un fait ambiant {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

La clause `using [Clock]` fait partie de la signature : le lecteur voit de quelles
capacités ambiantes une fonction a besoin, et un test fournit une horloge fixe
sans toucher au code testé.

C'est de l'injection de dépendances sous forme de construction du langage plutôt que d'un
framework. Pas de conteneur, pas de variable globale, pas de réflexion — et l'exigence
est visible dans le type.

## Une taille fait partie du type {#a-size-is-part-of-the-type}

Un registre stocke des empreintes (digests). Une empreinte complète fait 32 octets et un aperçu
d'affichage en fait 8 ; les confondre est le genre de bogue qui finit avec deux
paquets partageant la même adresse.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Passer la courte là où la longue est attendue est une erreur de compilation,
et le compilateur précise quelles largeurs :

```
error<E400>: Type mismatch: expected '32', found '8'
```

Ni une assertion à l'exécution, ni un commentaire au-dessus de la constante, ni une convention
de revue de code. C++ y parvient avec les templates et le paie en diagnostics ;
la plupart des langages n'y parviennent pas du tout.

## Une affirmation sur la conception est une déclaration {#a-claim-about-the-design-is-a-declaration}

`requires` et `ensures` décrivent ce qu'une fonction promet. Ils ne
peuvent pas décrire ce que la conception garantit dans son ensemble — « une republication ne
peut jamais faire reculer un paquet » est une affirmation sur la *relation*
entre deux opérations, et il n'y a pas une unique fonction à laquelle l'accrocher.

Dans la plupart des langages, une telle affirmation vit dans un document de conception et dérive avec le temps.
Ici, c'est une déclaration que le compilateur décharge :

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

Le second exemple est la règle qu'un registre rate lorsqu'il compacte une
version dans un entier avec trop peu de place : `1.2.1000` ne doit pas
dépasser `1.3.0`. Exprimée en théorème, la largeur de champ devient une propriété *prouvée*
de l'encodage plutôt qu'un commentaire à côté d'une constante —
changez le `1000` dans `rank` et la compilation s'arrête.

Une preuve qui ne peut pas échouer ne prouve rien, voici donc le témoin négatif.
Élargir la borne à `patch < 2000` admet `patch = 1500`, l'affirmation
cesse de tenir, et le théorème est refusé :

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Les théorèmes sont déchargés à la compilation. Rien ne les exécute ; ce qui s'exécute, c'est
le code ordinaire qui s'appuie sur ce qu'ils ont établi.

## Trois niveaux de référence, choisis selon l'usage {#three-tiers-of-reference-chosen-per-use}

Un miroir de registre distribue les octets des paquets. Les copier à chaque requête est
du gaspillage ; distribuer un pointeur brut est ainsi que les miroirs récoltent des CVE. La plupart des
langages tranchent cette question une fois pour toutes, pour tout le programme :

- un ramasse-miettes — sûr, et vous payez à chaque allocation pour toujours ;
- C — gratuit, et l'argument de sûreté repose sur une convention de revue ;
- Rust — gratuit et sûr, mais la durée de vie doit être prouvable à chaque étape,
  de sorte que les formes qu'il ne sait pas prouver ne sont pas exprimables.

Verum en fait une décision par référence, avec une valeur par défaut sûre :

```verum
type Blob is { name: Text, size: Int };

// niveau 0 — rien à écrire, et la référence est vérifiée par génération
pure fn describe(b: &Blob) -> Text { b.name }

// niveau 1 — le même accès avec la vérification supprimée PAR PREUVE
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Niveau | Syntaxe | Coût | Qui porte l'argument de sûreté |
|---|---|---|---|
| 0 | `&T` | budget `< 15 ns` | l'exécution — une comparaison de génération au déréférencement |
| 1 | `&checked T` | 0 | le compilateur — l'analyse d'échappement l'a prouvé |
| 2 | `&unsafe T` | 0 | vous, et c'est écrit noir sur blanc |

`&checked` est une affirmation plus forte que `&T`, et non plus faible : une référence
que le compilateur ne peut pas prouver **ne peut pas s'écrire ainsi**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

L'ensemble des niveaux est fermé, lui aussi — `&totallyfake T` est une erreur d'analyse syntaxique, pas un
modificateur inconnu ignoré silencieusement.

Ce qui importe, c'est le sens de la charge de la preuve. Le Niveau 0 est ce que vous obtenez en
n'écrivant rien, si bien que le cas irréfléchi est le cas sûr, et descendre
vers un niveau moins coûteux est délibéré, local et visible pour le lecteur.

## Ce que tout cela forme au total {#what-this-adds-up-to}

Chacune des fonctionnalités ci-dessus a remplacé quelque chose : un commentaire de validation, un test qui
échantillonne, une contrainte de base de données, une convention de revue de code, un framework
de mocking, une variable globale. C'est là tout l'enjeu — non pas que le langage possède beaucoup de
fonctionnalités, mais que chacune prenne en charge un travail que l'alternative faisait
mal.
