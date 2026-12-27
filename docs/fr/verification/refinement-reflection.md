---
sidebar_position: 2
title: "Réflexion des raffinements"
description: "Les fonctions pures deviennent des définitions SMT, afin que les raffinements et les théorèmes puissent parler le vocabulaire que votre programme utilise déjà."
locale: "fr"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/fr/docs/verification/refinement-reflection"
---

# Réflexion des raffinements {#refinement-reflection}

Les prédicats de raffinement et les buts de théorèmes peuvent appeler vos
propres fonctions — mais le moteur de vérification ne sait ce que *signifie* un
appel que si la fonction a été **réfléchie** dans la logique SMT. La réflexion
est la manière dont Verum étend le vocabulaire de raffinement avec les prédicats
qu’un programme définit déjà.

Cette page explique ce qui est réfléchi, en quoi une fonction réfléchie se
transforme et où se situe la frontière de la réflexion.

## Démarrage rapide {#quick-start}

Définissez un prédicat pur sans contexte (`is_even`) et utilisez-le
directement dans une postcondition `@verify(formal)`
(`where ensures is_even(result)`) :

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## Le problème {#the-problem}

Le langage de raffinement est décidable à dessein : arithmétique, booléens,
comparaisons. C’est pourquoi `self.len() > 0` ne nécessite aucune annotation
supplémentaire.

Les invariants réalistes ont besoin de prédicats métier. Un témoin est-il
complet ? Un arbre est-il équilibré ? Une configuration satisfait-elle ses
conditions de couche ? Ce sont les vôtres ; le moteur de vérification ne les
connaît pas à moins qu’on ne les lui dise.

La *façon* dont on les lui dit importe. Un `p(w)` non réfléchi parvient au
moteur de vérification comme une application opaque sans axiome de définition :
les buts qui le mentionnent ne sont ni vrais ni faux, ils sont sans contrainte —
ce qui se manifeste par un but non prouvé même lorsque le fait est disponible
mot pour mot comme hypothèse.

## Ce qui est réfléchi {#what-gets-reflected}

La réflexion est automatique — il n’y a aucun attribut à écrire. Chaque
fonction du module est proposée au réflecteur, et une fonction reçoit un axiome
définitionnel lorsqu’elle est :

- **Sans contexte** — ne déclare aucun contexte (`using [...]` rend une fonction
  inéligible ; son résultat peut dépendre d’un état injecté).
- **Paramétrée et dotée d’un corps** — les fonctions nullaires sont des
  constantes plutôt que des définitions dépliées, et les déclarations sans corps
  n’ont rien à déplier.
- **Repliable en une seule expression** — le corps est une seule expression, ou
  un bloc se terminant par une expression terminale dont les instructions sont
  des liaisons `let`, des réaffectations simples `=` sur des variables
  introduites localement, des gardes à retour anticipé (`if c { return e; }`) et
  des boucles `while` à nombre d’itérations constant (déroulées dans les limites
  de repliement de 256 instructions et du budget de nœuds
  `VERUM_FOLD_TERM_BUDGET`, fixé par défaut à 200 000 nœuds).
- **Exprimable** — le corps replié se traduit dans le fragment SMT-LIB
  ci-dessous.

Lorsqu’une fonction déclarée `pure` (et qui n’est ni `async`, ni génératrice, ni
`extern`, ni `throws`) possède un corps qui ne peut pas être replié ou traduit —
par exemple, une boucle à borne dynamique ou un opérateur non pris en charge —
la réflexion émet une **déclaration opaque** `(declare-fun f (S…) R)` sans
axiome définitionnel. Cela préserve la congruence (`f(x) == f(x)`) et maintient
bien formés les buts qui nomment `f` sans risquer d’introduire un axiome
incorrect. Les fonctions non `pure`, nullaires, sans corps ou porteuses de
contextes sont entièrement refusées. Aucun axiome incorrect n’est jamais émis —
le traducteur refuse ou reste opaque plutôt que d’approximer.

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
| `& \| ^` sur des entiers | aller-retour signé 64 bits `int2bv` / `bv2nat` |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` sur des variantes nullaires | chaîne `ite` de droite à gauche gardée par `(= k path_K.A)` |
| `match r { K.A(x) => … }` liant une charge utile | gardé par `(Verum!is!K!A r)`, avec `x` lié à `(Verum!payload!K!A!0 r)` |
| `let x = e; …` et réaffectation locale simple `x = e;` | substitués dans ce qui suit |
| `if c { return t; } rest` | `(ite c t rest)` |
| boucle `while` à nombre d’itérations constant | déroulée par repliement constant de la condition sur les liaisons courantes |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (accès positionnel sur tuple ou newtype) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (indexation) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, y compris les chaînes | `(Verum!method!P!method p args…)` |
| `e as T` (conversion élargissante) | traduit `e` directement |

Un constructeur portant une charge utile n’est pas une constante, donc sa
branche ne peut pas tester l’égalité avec une constante. Il reçoit un
**discriminant** — un prédicat sur le scrutinee — et chaque position de charge
utile reçoit une **projection**, ainsi que trois faits : quelque constructeur
est satisfait, deux ne peuvent être satisfaits ensemble, et le discriminant
d’un constructeur nullaire est exactement l’égalité avec sa constante. Ce
dernier point permet à un `match` mêlant les deux sortes de branches de
rester cohérent avec lui-même.

Les lignes d’enregistrement, d’accès positionnel, d’indexation et de méthode
sont ce qui permet à un prédicat sur un **témoin enregistrement**, un
**newtype** ou un **récepteur de protocole** d’être réfléchi. Elles s’abaissent
en symboles de projection non interprétés sur la sorte du récepteur : le moteur
de vérification n’apprend rien sur la *valeur* du champ, seulement qu’un même
récepteur se projette toujours vers une même valeur — ce qui est exactement ce
dont ont besoin un corps en conjonction de champs et une hypothèse sur le même
récepteur pour se rejoindre.

Tout ce qui sort de ce fragment — les boucles `while` dont le nombre
d’itérations n’est pas constant, les affectations composées (`+=`), les
écritures dans des champs ou des indices, les motifs `let` déstructurants, les
branches `match` gardées, un `if` dont le bloc fait autre chose que retourner
une seule valeur ou un corps dépassant les budgets de repliement — retombe sur
une déclaration opaque (pour les fonctions `pure`) ou refuse la réflexion plutôt
que de produire une traduction erronée. Exécutez avec `VERUM_LOG=debug` pour
voir quelle porte une fonction a rencontrée :

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

Les lignes `let`, réaffectation locale et garde sont des substitutions dans un
corps auquel le moteur de vérification fait ensuite confiance ; leur ORDRE fait
donc partie du contrat : une garde est repliée avec les liaisons écrites avant
elle et aucune de celles qui suivent, car une liaison qui suit une garde n’est
atteinte que lorsque la garde ne s’est pas déclenchée — ce qui correspond
exactement à la branche `else` que devient cette garde.

## Sortes {#sorts}

Une signature réfléchie doit nommer les mêmes sortes que celles nommées du
côté du but, sinon les deux émettent des symboles conflictuels et le moteur de
vérification les traite comme sans rapport. Les deux traducteurs répondent donc
à partir d’une autorité unique :

| Type Verum | Sorte |
|---|---|
| `Int` et la famille des entiers | `Int` |
| famille `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | la sorte de `T` — les trois niveaux de référence transportent les faits de leur référent |
| types raffinés `T{ ... }` | la sorte de `T` |
| un enregistrement, une variante, un newtype ou une instanciation générique (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, non interprétée |
| une constante de variante `K.A` | `Verum!K` — la même sorte que portent ses paramètres |
| le propre paramètre de type nu `T` de la fonction dans `fn f<T>(x: T)` | `Int` |
| tout autre type structurel non nommé | `Verum!<Tag>` — balise de forme partagée avec le traducteur de buts |

Un type déclaré par le programme est opaque **sous son propre nom**, jamais
un scalaire. Cette distinction est porteuse : substituer `Int` à un
enregistrement transforme une projection en arithmétique qui ne veut rien dire,
et un moteur de décharge peut alors « prouver » des choses sans rapport à son
sujet. Les instanciations génériques telles que `Hash<32>` ou `List<Authority>`
partagent la sorte opaque de leur constructeur de base (`Verum!Hash`,
`Verum!List`) afin que les projections de champs et de méthodes se résolvent à
travers les instanciations.

Le propre paramètre de type nu d’une fonction (`T` dans
`fn ident<T>(x: T) -> T`) constitue l’autre moitié : il représente le type de
l’appelant plutôt qu’un type nominal déclaré dans le module, si bien que la
signature réfléchie comme le côté but l’associent tous deux à `Int` afin qu’ils
s’accordent sur chaque site d’appel.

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
une seule fois. Une fonction `pure` opaque n’émet que sa ligne `(declare-fun …)`
et les lignes `(declare-sort …)` requises, sans axiome `(assert (forall …))`.

## La porte de clôture {#the-closure-gate}

Un corps qui nomme un symbole jamais déclaré par le bloc fait rejeter par le
moteur de vérification **l’intégralité** du bloc — toutes les réflexions du
module, pas seulement celle qui pose problème. Le registre se clôt donc sous son
graphe d’appels : une entrée dont le corps référence quelque chose qui n’est ni
déclaré ni réfléchi est abandonnée, en itérant jusqu’à un point fixe car
abandonner une entrée peut découvrir ses appelants.

Chaque abandon est signalé, jamais silencieux :

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Interpréter cet avertissement comme « l’agrégat n’est pas réfléchissable »
est la mauvaise conclusion — il nomme la *feuille* qui a échoué. Rendez la
feuille réfléchissable (ou marquez-la `pure` afin qu’elle reçoive une
déclaration opaque) et l’agrégat suivra.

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

## Frontière de la réflexion {#current-boundary}

La réflexion est **non récursive** : une fonction dont le corps s’appelle
lui-même n’est pas dépliée, et il n’existe pas d’encodage récursif vérifié par
`decreases`. Les prédicats structurels sur des données récursives (équilibre
d’un arbre, tri d’une liste cons) sont donc énoncés comme des méthodes de
protocole ou des champs d’enregistrement et raisonnés via leurs projections,
plutôt que dépliés.

Les boucles dont le nombre d’itérations n’est pas constant, les branches `match`
gardées, les affectations composées, les écritures dans des champs ou des
indices et les conversions d’entiers rétrécissantes se trouvent également en
dehors du fragment déplié. Lorsqu’un prédicat en a besoin, laissez la fonction
non réfléchie (ou opaque sous `pure`) et énoncez les faits qu’elle garantit sous
forme de contrats `requires` / `ensures` explicites sur la fonction ou le
théorème qui l’utilise.

## Sujets associés {#related}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification)** —
  les treize stratégies et la place de la couche SMT dans l’échelle.
- **[Routage SMT](/fr/docs/verification/smt-routing)** — comment le routage de
  vérification distribue une obligation, et pourquoi.
- **[Honnêteté des preuves](/fr/docs/verification/proof-honesty)** — ce qu’un
  verdict est autorisé à affirmer, et comment il doit indiquer d’où il vient.
