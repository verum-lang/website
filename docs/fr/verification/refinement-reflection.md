---
sidebar_position: 2
title: "Réflexion des raffinements"
description: "Les fonctions pures deviennent des définitions SMT, afin que les raffinements et les théorèmes puissent parler le vocabulaire que votre programme utilise déjà."
locale: "fr"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "7f76ea8b58aa56e3"
slug: "/fr/docs/verification/refinement-reflection"
---

# Réflexion des raffinements {#refinement-reflection}

Les prédicats de raffinement et les buts de théorèmes peuvent appeler vos
propres fonctions — mais le solveur ne sait ce que *signifie* un appel que si
la fonction a été **réfléchie** dans la logique SMT. La réflexion est la
manière dont Verum étend le vocabulaire de raffinement avec les prédicats
qu’un programme définit déjà.

Cette page explique ce qui est réfléchi, en quoi une fonction réfléchie se
transforme et où se situe actuellement la frontière.

## Le problème {#the-problem}

Le langage de raffinement est décidable à dessein : arithmétique, booléens,
comparaisons. C’est pourquoi `self.len() > 0` ne demande aucun effort héroïque.

Les invariants réalistes ont besoin de prédicats métier. Un témoin est-il
complet ? Un arbre est-il équilibré ? Une configuration satisfait-elle ses
conditions de couche ? Ce sont les vôtres ; le solveur ne les connaît pas à
moins qu’on ne les lui dise.

La *façon* dont on les lui dit importe. Un `p(w)` non réfléchi parvient au
solveur comme une application opaque sans axiome de définition : les buts qui
le mentionnent ne sont ni vrais ni faux, ils sont sans contrainte — ce qui se
manifeste par un but non prouvé même lorsque le fait est disponible mot pour
mot comme hypothèse.

## Ce qui est réfléchi {#what-gets-reflected}

La réflexion est automatique — il n’y a aucun attribut à écrire. Chaque
fonction du module est proposée au réflecteur, et une fonction est admise
lorsqu’elle est :

- **Pure** — ne déclare aucun contexte (`using [...]` rend une fonction
  inéligible ; son résultat peut dépendre d’un état injecté).
- **Linéaire sans boucle** (*straight-line*) — le corps est une seule
  expression, ou un bloc construit à partir de liaisons `let` et de gardes à
  retour anticipé se terminant par une expression terminale. Tout le reste —
  une boucle, un `match` avec motifs à charge utile, une mutation — refuse
  l’ensemble de la réflexion plutôt que d’en réfléchir une partie.
- **Paramétrée** — les fonctions nullaires sont des constantes, et non des
  définitions qu’il vaut la peine de déplier.
- **Exprimable** — le corps se traduit dans le fragment SMT ci-dessous.

Une fonction qui échoue à l’un de ces critères n’est tout simplement pas
réfléchie : elle reste un symbole non interprété. Aucun axiome incorrect n’est
jamais émis — le traducteur préfère refuser plutôt qu’approximer.

```verum
// Réfléchie : pure, une seule expression, paramétrée.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Réfléchie : les liaisons `let` se replient dans l'expression terminale.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Réfléchie : les gardes à retour anticipé deviennent des `if … else` imbriqués,
// ce qui correspond à l'écriture d'une comparaison lexicographique.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Réfléchie : accès à un champ sur un témoin enregistrement.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Réfléchie : un agrégat sur d'autres fonctions réfléchies.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Ce que le traducteur exprime {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` couvre :

| Verum | SMT-LIB |
|---|---|
| littéraux entiers / booléens / flottants | `42`, `true`, `3.5` |
| paramètres et variables | symboles nus |
| `+ - * / %` | `+ - * div mod` |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` sur des variantes nullaires | chaîne `ite` de droite à gauche gardée par `(= k path_K.A)` |
| `match r { K.A(x) => … }` liant une charge utile | gardé par `(Verum!is!K!A r)`, avec `x` lié à `(Verum!payload!K!A!0 r)` |
| `let x = e; …` | substitué dans ce qui suit |
| `if c { return t; } rest` | `(ite c t rest)` |
| `w.field` | `(Verum!proj!W!field w)` |
| `p.method(args)`, y compris les chaînes | `(Verum!method!P!method p args…)` |

Un constructeur portant une charge utile n’est pas une constante, donc sa
branche ne peut pas tester l’égalité avec une constante. Il reçoit un
**discriminant** — un prédicat sur le scrutinee — et chaque position de charge
utile reçoit une **projection**, ainsi que trois faits : quelque constructeur
est satisfait, deux ne peuvent être satisfaits ensemble, et le discriminant
d’un constructeur nullaire est exactement l’égalité avec sa constante. Ce
dernier point permet à un `match` mêlant les deux sortes de branches de
rester cohérent avec lui-même.

Les lignes d’enregistrement ci-dessous sont ce qui permet à un prédicat sur
un **témoin enregistrement** ou un **récepteur de protocole** d’être réfléchi.
Tous deux s’abaissent en symboles de projection non interprétés sur la sorte
du récepteur : le solveur n’apprend rien sur la *valeur* du champ, seulement
qu’un même récepteur se projette toujours vers une même valeur — ce qui est
exactement ce dont ont besoin un corps en conjonction de champs et une
hypothèse sur le même récepteur pour se rejoindre.

Tout le reste — boucles, branches `match` gardées, un `if` dont le bloc fait
autre chose que retourner une seule valeur, un motif reste `..` — laisse la
fonction non réfléchie plutôt que mal traduite. Exécutez avec
`VERUM_LOG=debug` pour voir à quelle porte une fonction a échoué :

```text
reflection declined `a_guard`: body does not translate: field access
on a value whose named type is unknown to reflection: .None
```

Les lignes `let` et garde sont des substitutions dans un corps auquel le
solveur fait ensuite confiance ; leur ORDRE fait donc partie du contrat : une
garde est repliée avec les liaisons écrites avant elle et aucune de celles
qui suivent, car une liaison qui suit une garde n’est atteinte que lorsque la
garde ne s’est pas déclenchée — ce qui correspond exactement à la branche
`else` que devient cette garde.

## Sortes {#sorts}

Une signature réfléchie doit nommer les mêmes sortes que celles nommées du
côté du but, sinon les deux émettent des symboles conflictuels et le solveur
les traite comme sans rapport. Les deux traducteurs répondent donc à partir
d’une autorité unique :

| Type Verum | Sorte |
|---|---|
| `Int` et la famille des entiers | `Int` |
| famille `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T` | la sorte de `T` — une référence transporte les faits de son référent |
| un type enregistrement ou variante déclaré dans le programme | `Verum!<Name>`, non interprétée |
| une CONSTANTE variante `K.A` | `Verum!K` — la même sorte que portent ses paramètres |
| tout le reste, y compris un générique comme `List<T>` | `Int` |

Un type déclaré par le programme est opaque **sous son propre nom**, jamais
un scalaire. Cette distinction est porteuse : substituer `Int` à un
enregistrement transforme une projection en arithmétique qui ne veut rien dire,
et un solveur peut alors « prouver » des choses à son sujet.

La dernière ligne en est l’autre moitié. `List<Authority>` n’est pas un nom
dont le vérificateur connaît la forme, et chaque générique s’effondrerait dans
la même sorte opaque s’il en recevait une — il reste donc `Int`, qui est ce
que le côté but attribue à une telle valeur, et les deux s’accordent.

Les types qu’un module MONTE (`mount`) comptent comme déclarés : les formes
proviennent de chaque module chargé par la vérification, pas seulement du
fichier en cours de vérification.

## Ce que devient une fonction réfléchie {#what-a-reflected-function-becomes}

Deux lignes par fonction, plus toutes les déclarations dont son corps a besoin :

```smt2
; déclarations dont dépend le corps
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; la fonction elle-même
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Les déclarations de sortes sont émises avant les fonctions qui les utilisent,
et des déclarations identiques provenant de plusieurs fonctions sont émises
une seule fois.

## La porte de clôture {#the-closure-gate}

Un corps qui nomme un symbole jamais déclaré par le bloc fait rejeter par le
solveur **l’intégralité** du bloc — toutes les réflexions du module, pas
seulement celle qui pose problème. Le registre se clôt donc sous son graphe
d’appels : une entrée dont le corps référence quelque chose qui n’est ni
déclaré ni réfléchi est abandonnée, en itérant jusqu’à un point fixe car
abandonner une entrée peut découvrir ses appelants.

Chaque abandon est signalé, jamais silencieux :

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Interpréter cet avertissement comme « l’agrégat n’est pas réfléchissable »
est la mauvaise conclusion — il nomme la *feuille* qui a échoué. Rendez la
feuille réfléchissable et l’agrégat suivra.

## Observer ce qui s’est passé {#seeing-what-happened}

Lorsqu’un but ne se clôt pas, le prouveur s’explique :

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

La trace nomme la tactique, le but auquel elle faisait face, la manière dont
un lemme a été instancié et — lorsque l’unification échoue — les deux côtés de
l’échec. Voir **[Honnêteté des preuves](/fr/docs/verification/proof-honesty)**
pour la discipline plus large à laquelle cela appartient.

## Limite actuelle {#current-boundary}

La réflexion aujourd’hui est **non récursive** : une fonction dont le corps
s’appelle lui-même n’est pas admise, et il n’existe pas d’encodage récursif
vérifié par `decreases`. Les prédicats structurels sur des données récursives
(équilibre d’un arbre, tri d’une liste cons) sont donc énoncés comme des
méthodes de protocole ou des champs d’enregistrement et raisonnés via leurs
projections, plutôt que dépliés.

Les corps à instructions multiples, les boucles et les motifs de variantes
portant une charge utile sont également en dehors du fragment. Lorsqu’un
prédicat en a besoin, la forme honnête consiste à laisser la fonction non
réfléchie et à énoncer les faits qu’elle garantit sous forme de clauses
`requires` / `ensures` explicites sur le théorème qui l’utilise.

## Sujets associés {#related}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification)** —
  les treize stratégies et la place de la couche SMT dans l’échelle.
- **[Routage SMT](/fr/docs/verification/smt-routing)** — quel solveur reçoit
  une obligation, et pourquoi.
- **[Honnêteté des preuves](/fr/docs/verification/proof-honesty)** — ce qu’un
  verdict est autorisé à affirmer, et comment il doit indiquer d’où il vient.
