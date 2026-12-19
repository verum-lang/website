---
title: "Prédicats adaptés à la réflexion"
description: "Écrire des fonctions pures que le solveur peut déplier, et quoi faire lorsqu’un prédicat sort du fragment."
locale: "fr"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "0743450df7c47cf5"
slug: "/fr/docs/cookbook/logic-functions"
---

# Prédicats adaptés à la réflexion {#reflection-friendly-predicates}

Les types de raffinement et les buts de théorèmes sont plus utiles lorsqu’ils peuvent
appeler les prédicats que votre programme définit déjà. Cela fonctionne lorsque le
prédicat est **réfléchi** — transformé en une définition SMT que le solveur déplie.
La réflexion est automatique : aucun attribut n’est à écrire. Ce que vous contrôlez,
c’est si une fonction *remplit les conditions*.

Le mécanisme, le fragment exact traduit et le SMT-LIB émis sont documentés dans
**[Vérification → Réflexion de raffinements](/fr/docs/verification/refinement-reflection)**.
Cette page explique comment écrire du code qui se place du bon côté de cette limite.

## La forme qui remplit les conditions {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Quatre conditions, toutes vérifiées mécaniquement :

- **Pure** — aucun contexte `using [...]`. Une fonction dont le résultat peut
  dépendre d’un état injecté n’a pas de signification fixe à axiomatiser.
- **Une seule expression** — le corps est une expression unique, ou un bloc
  dont le seul contenu est une expression finale. Un corps à plusieurs instructions
  n’est pas réfléchi.
- **Paramétrée** — une fonction nullaire est une constante, pas une définition
  qui mérite d’être dépliée.
- **Dans le fragment** — arithmétique, comparaisons, connecteurs booléens,
  `if`/`else`, appels à d’autres fonctions réfléchies, `match` sur des variantes
  nullaires, accès aux champs et appels de méthodes de protocole.

Une fonction qui manque l’une de ces conditions n’est pas rejetée — elle reste
simplement un symbole non interprété, et les buts qui la mentionnent restent non
contraints. Ce silence est précisément ce qu’il faut surveiller.

## Prédicats sur les enregistrements {#predicates-over-records}

L’accès aux champs est réfléchi, de sorte que le prédicat d’un enregistrement
témoin est une fonction normale :

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Les deux sont réfléchies : la première via une projection de champ, la seconde via
cette projection plus un appel à la première.

## Prédicats sur les récepteurs de protocole {#predicates-over-protocol-receivers}

Les appels de méthode sont également réfléchis, y compris les chaînes d’appels —
le type du récepteur d’un appel externe est le type de retour de l’appel interne :

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Composer {#composing}

Composez librement ; chaque fonction réfléchie est une définition indépendante et
une fonction composée n’est qu’un appel du point de vue du solveur.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Gardez les feuilles petites. Une feuille qui sort du fragment entraîne tous ses
appelants avec elle — voir ci-dessous.

## Lorsqu’une feuille échoue, l’agrégat est signalé {#when-a-leaf-fails-the-aggregate-is-reported}

Le registre de réflexion se ferme sous son graphe d’appel : si une feuille n’est
pas réfléchissable, toute fonction qui l’appelle est également écartée, car un
bloc mentionnant un symbole non déclaré amène le solveur à rejeter tout le bloc.
L’avertissement nomme la **feuille** :

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Lisez ce message comme un pointeur vers `helper`, et non comme un verdict sur
`chain_predicate`. Rendez la feuille conforme et l’agrégat suivra.

## Récursion {#recursion}

Les prédicats récursifs ne sont **pas** réfléchis aujourd’hui : il n’existe pas
d’encodage récursif vérifié par `decreases`, si bien qu’une fonction qui s’appelle
elle-même reste non interprétée. Les propriétés structurelles sur des données
récursives (tri d’une liste cons, équilibre d’un arbre) sont donc exprimées sous
forme de méthodes de protocole ou de champs d’enregistrement et raisonnées via
leurs projections.

Lorsque la formulation récursive est ce dont vous avez besoin, laissez la fonction
non réfléchie et énoncez ce qu’elle garantit sous forme de clauses `requires` /
`ensures` explicites sur le théorème qui la consomme. C’est honnête : l’obligation
se déplace vers un endroit visible par le lecteur, au lieu de reposer sur un
dépliage qui n’a jamais lieu.

## Lorsqu’un but ne se ferme pas {#when-a-goal-will-not-close}

Demandez au prouveur ce qu’il a fait :

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

La trace nomme chaque tactique, le but qu’elle a affronté, la façon dont un lemme
a été instancié et les deux côtés d’une unification échouée. Deux échecs se
ressemblent de l’extérieur tout en étant opposés à l’intérieur : un prédicat qui
n’a jamais été réfléchi (but non contraint) et une prémisse qui ne figure tout
simplement pas parmi les hypothèses.

## Pièges courants {#pitfalls}

- **La fonction d’exécution et la définition sont une seule et même chose.**
  Comme la réflexion est automatique et lit le corps que vous avez écrit, elles ne
  peuvent pas diverger — mais cela signifie aussi que modifier une `pure fn`
  modifie un axiome. Traitez ces modifications comme ayant un impact sur les preuves.
- **Prédicats d’ordre supérieur.** Une fonction réfléchie ne peut pas prendre de
  fonction en argument ; spécialisez-la.
- **Existentiels non bornés en position négative.** `!exists x: Int. P(x)` demande
  au solveur de prouver l’absence sur tous les entiers ; bornez la recherche ou
  fournissez une preuve.
- **Arithmétique non linéaire sous des quantificateurs.** Passez à la stratégie
  supérieure — consultez **[vérification graduelle](/fr/docs/verification/gradual-verification)**
  pour l’échelle des niveaux et le coût de chaque échelon.

## Voir aussi {#see-also}

- **[Vérification → réflexion de raffinements](/fr/docs/verification/refinement-reflection)**
  — le fragment, les sortes, le SMT-LIB émis, la porte de fermeture.
- **[Honnêteté des preuves](/fr/docs/verification/proof-honesty)** — ce qu’un
  verdict peut revendiquer et comment il doit indiquer sa provenance.
- **[proof](/fr/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  les types de données internes.
