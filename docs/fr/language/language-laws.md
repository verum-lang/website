---
sidebar_position: 34
title: Lois du langage
description: Des règles de bonne formation qui rendent des classes entières de défauts inexprimables — horizon de visibilité des constructeurs et clarté des égalités booléennes.
locale: "fr"
canonicalId: "language/language-laws"
canonicalSha256: "5d32b3ddcc851c82"
slug: "/fr/docs/language/language-laws"
---

# Lois du langage {#language-laws}

La philosophie de conception de Verum est que les garanties les plus
précieuses sont celles que le langage rend **impossibles à enfreindre** —
non pas détectées par un linter, non pas réparées par le compilateur, mais
tout simplement exclues du langage. Cette page documente les *lois du langage* :
des règles de bonne formation superposées à la grammaire. La précédence et
l’analyse syntaxique ne sont jamais modifiées par une loi — une loi rejette
uniquement les programmes dont le sens serait silencieusement surprenant.

Les lois se déploient en trois étapes : **warn** (par défaut — les violations
compilent avec un diagnostic), **strict** (`VERUM_LANGUAGE_LAWS=strict` —
les violations sont des erreurs), puis à terme strict par défaut avec une
porte de sortie documentée pour l’existant. `VERUM_LANGUAGE_LAWS=legacy` les
désactive entièrement.

:::caution{title="Le mode est uniquement une variable d’environnement"}
Il n’existe pas de drapeau `--language-laws`.
`verum check --language-laws=strict` se termine avec
`error: unexpected argument '--language-laws' found` ; la variable est lue une
fois par processus, définissez-la donc sur la commande :

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn signifie que le programme compile encore, et que la résolution
douteuse a toujours lieu.** C’est précisément le rôle de cette étape, et il
vaut la peine de le constater avant de lire les lois ci-dessous. Ce fichier ne
déclare rien et mentionne un constructeur appartenant à un type de la stdlib
qu’il ne monte jamais :

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Notez ce que fait et ne fait pas le mode strict : il retire la résolution
hors horizon, de sorte que le nom n’a plus rien à quoi se lier et que le refus
arrive comme une **variable non liée** ordinaire. Il n’arrive pas sous la forme
`E430`, et il ne comporte aucune aide de la loi du type « qualifiez-le ou
montez-le ». Reportez-vous au texte de l’avertissement lorsque vous devez
savoir *pourquoi* un nom est devenu non lié en mode strict.

## Loi 1 — Horizon de visibilité des constructeurs {#law-1-constructor-visibility-horizon}

Un constructeur de variante nu (non qualifié) n’est légal que lorsque son
type somme propriétaire se trouve dans l’*horizon de montage* du fichier :

* le type est **déclaré dans le même fichier**, ou
* le type est **nommé par un `mount` explicite** du fichier (directement, ou
  via une liste entre accolades — monter un nom de variante fait entrer son
  type propriétaire dans l’horizon), ou
* le type est l’un des trois **porteurs du prélude** : `Maybe`, `Result`,
  `Ordering` — dont les constructeurs (`Some`, `None`, `Ok`, `Err`, `Less`,
  `Equal`, `Greater`) sont nus partout.

En dehors de l’horizon, écrivez le constructeur qualifié : `Type.Variant`.
Les montages globaux (`mount m.*`) importent des types et des fonctions, mais
n’étendent **pas** l’horizon des constructeurs nus.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // dans l’horizon : monté explicitement
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // qualifié : toujours légal
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430 : constructeur nu hors de l’horizon
                                // de montage de son type — écrivez
                                // `SomeOtherEnum.StrayCase` ou montez-le.
                                // Un AVERTISSEMENT à l’étape par défaut : cette
                                // fonction compile, et `StrayCase` se lie à ce
                                // que la résolution de propriétaire a choisi.
                                // Une erreur uniquement sous
                                // `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Pourquoi {#why}

Deux modules de bibliothèque différents peuvent légitimement réutiliser les
mêmes orthographes de variantes (`UoInsert` comme opération de hook de mise
à jour *et* comme événement d’audit ; une douzaine de types écrivant une
variante `IoError`). Sans règle d’horizon, la résolution d’un constructeur nu
exige des heuristiques globales de départage — et toute heuristique finit
par choisir parfois *silencieusement* le mauvais propriétaire, construisant une
valeur du mauvais type ou avec la mauvaise étiquette. L’horizon fait du
propriétaire un **fait local et déterministe du fichier** : soit exactement un
type monté déclare le nom, soit le programme l’énonce explicitement.

Diagnostics : `E430` (hors horizon, avec une liste « vouliez-vous dire » des
propriétaires candidats) et `E431` (deux types de l’horizon déclarent le même
constructeur — qualifiez pour lever l’ambiguïté).

:::warning{title="`E431` n’existe pas encore"}
`E431` ne figure dans aucune entrée du registre et à aucun site d’émission,
tandis que `E430` et `E432` — nommés au même endroit dans ce registre — sont
tous deux présents.

La situation qu’il décrit n’est pas diagnostiquée du tout, et se résout
silencieusement selon l’ordre du source :

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // compile sans erreur ; se lie à B, le DERNIER déclarant
```

Passer ce `x` à une fonction attendant `A` est refusé ; l’accepter comme `B`
est accepté. Inversez les deux déclarations et la réponse s’inverse avec
elles.

Tant que le diagnostic n’est pas arrivé, qualifiez le constructeur —
`A.Pending` — lorsque plus d’un type dans l’horizon déclare ce nom. La règle
énoncée par cette page est celle qui est visée ; le compilateur ne l’applique
pas encore.
:::

## Loi 2 — Clarté de l’égalité booléenne {#law-2-boolean-equality-clarity}

À l’intérieur d’une chaîne nue `&&` / `||`, un `==` ou `!=` dont **les deux
opérandes sont `Bool`** doit être parenthésé lorsque son conjoint frère est
également un atome booléen :

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // explicite : correct
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432 : s’analyse comme `a && (a == a)`,
                                // ce qui vaut simplement `a` — avec des opérandes
                                // Bool les DEUX lectures passent le contrôle de types,
                                // l’erreur d’analyse est donc silencieuse
{
    a
}
```

Les comparaisons ordinaires ne sont pas affectées — `x == a || x == b` et
`n >= 0 && flag == true` restent exactement tels quels.

### Pourquoi {#why-1}

`==` lie plus fortement que `&&` en Verum, comme dans la plupart des
langages, et cela ne changera pas — un changement de précédence réanalyserait
silencieusement des programmes existants, le seul risque de migration pire que
n’importe quelle erreur. Le problème est plus restreint : lorsque les opérandes
sont booléens, les *deux* lectures passent le contrôle de types, donc rien ne
vous signale que le programme signifie autre chose que ce qu’il dit. Dans les
clauses `requires`/`ensures`, c’est le pire mode de défaillance possible — une
loi booléenne mal énoncée peut devenir une tautologie et *se prouver de façon
vacuitaire*. La loi convertit cette divergence silencieuse en `E432`, qui
affiche l’analyse réelle à côté des deux lectures parenthésées.

## Loi 3 — Liaison irréfutable {#law-3-irrefutable-binding}

Trois positions lient exactement une fois sur exactement une valeur, de sorte
qu’un motif utilisé dans l’une d’elles doit réussir à chaque fois : un
**paramètre de fonction** (mis en correspondance avec ce que l’appelant passe),
un **`let`** simple, et la **clause `let` d’une compréhension** (liée une fois
par ligne).

```verum
let n = 5;
let 7 = n;                       // E429 : un littéral correspond à une valeur parmi tant d’autres
let 1..=9 = n;                   // E429 : un intervalle, même objection
let 1 | 2 = n;                   // E429 : une alternative peut échouer

set{ y for x in xs let 7 = x }   // E429 : la clause lie une fois par ligne
```

Le cas réfutable dispose de sa propre production — `let … else { … }` — et
une compréhension filtre avec une clause `if` *avant* de lier :

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Pourquoi {#why-2}

Un motif qui ne correspond pas ne lie rien, et rien ne le signale. Le cas du
paramètre a été mesuré en premier : `fn handle(Event.Keypress(code): Event)`
appelé avec `Event.Click(999)` a renvoyé un descripteur de variante brut depuis
une fonction déclarée comme renvoyant `Int` — pas une panique, pas la charge
utile, une mauvaise valeur du mauvais type. Le cas de la compréhension est
pire, car son abaissement est une liaison inconditionnelle sans test de
correspondance : la liaison contient un emplacement de charge utile non vérifié
et la première lecture de champ dessus déréférence null.

Contrairement aux lois 1 et 2, celle-ci n’est pas échelonnée — E429 est une
erreur dans les trois positions, sans mode avertissement, car il n’existe
aucune lecture sous laquelle le programme était censé fonctionner.

:::caution{title="La moitié variante n’est pas encore appliquée"}
`let Maybe.Some(x) = v;` sans `else` est toujours accepté et lie toujours une
charge utile non vérifiée. Décider de la réfutabilité pour une variante
nécessite le type résolu — `let UserId(n) = id;` sur un newtype à une seule
variante correspond toujours et doit rester légal — alors que la vérification
qui lève E429 lit la syntaxe du motif. L’arborescence ne comporte aucun
`let Type.Variant(…)` qualifié sans `else`, et les cinq endroits qui en
déstructurent un utilisent déjà `let … else`. Le recensement tient en une
ligne, et le nombre qu’elle affiche est celui qui compte :

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Cinq lignes sur stderr, et `0` — aucune d’entre elles sans `else`. Écrivez-le
de cette façon chaque fois que le type comporte plus d’une variante.
:::

## Interaction avec la vérification {#interaction-with-verification}

Les lois 1 et 2 existent d’abord pour la surface de preuve. Un `ensures`
vacuitaire est pire qu’un `ensures` qui échoue ; un constructeur lié au
mauvais propriétaire produit une obligation sur le mauvais type. Sous
`@verify(thorough)` et le profil déterministe, le mode strict de ces lois est
impliqué. La loi 3 n’a besoin d’aucun échelonnement — une liaison qui n’a pas
eu lieu ne peut pas porter une obligation de preuve sur sa propre valeur.
