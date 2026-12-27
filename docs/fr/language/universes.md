---
sidebar_position: 9
title: Univers et vérification des niveaux
description: "La hiérarchie Type(n), les univers de propositions, les contraintes de niveaux et les limites du polymorphisme d’univers."
locale: "fr"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/fr/docs/language/universes"
---

# Univers {#universes}

Un univers classifie les types. Les types de valeurs ordinaires tels que
`Int` et `Bool` appartiennent à `Type(0)`, également écrit `Type`.
L’univers `Type(0)` appartient lui-même à `Type(1)` ; `Type(1)`
appartient à `Type(2)`, et ainsi de suite.

La plupart des programmes ne nécessitent aucune annotation d’univers :

```verum
fn identity<A>(value: A) -> A { value }
```

Les niveaux d’univers deviennent pertinents lorsqu’une API accepte des
types ou lorsqu’une preuve quantifie sur des types. Ils distinguent un
type de l’univers qui le contient ; un univers n’est pas son propre
habitant.

## Démarrage rapide {#quick-start}

Paramétrez un enregistrement de niveau `Type` (`Identity<T>`) et un
constructeur générique (`wrap<T>`) sur des valeurs ordinaires de `Type 0`
dans un programme exécutable :

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## La hiérarchie {#the-hierarchy}

| Expression | Univers qui la contient |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

En notation mathématique, `Type(n) : Type(n + 1)`. Il s’agit d’une règle
de formation, distincte de la **cumulativité** : un type appartenant à un
univers inférieur peut être considéré dans un univers supérieur lorsque
l’inégalité de niveaux requise est établie. Aucune de ces deux règles ne
permet d’identifier un niveau à son successeur.

Les annotations concrètes utilisent des niveaux entiers positifs ou nuls :

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Cet exemple vérifie une signature au niveau des types. Il n’introduit ni
représentation à l’exécution pour des types arbitraires, ni opération
permettant d’inspecter des preuves.

## Expressions et contraintes de niveaux {#level-expressions-and-constraints}

La représentation interne des niveaux contient des constantes, des
variables, le successeur et le maximum. Le successeur et le maximum
conservent leurs opérandes complets, y compris les expressions imbriquées.
Une variable possède une identité opaque : son identifiant n’est jamais
utilisé comme son niveau numérique.

Les équations suivantes décrivent l’algèbre des niveaux ; il s’agit d’une
notation mathématique, et non d’une syntaxe source supplémentaire :

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Une comparaison de niveaux et une résolution de contraintes répondent à
des questions différentes :

- **Comparaison universelle :** la relation vaut-elle pour toute
  affectation en entiers naturels ? Par exemple, `u ≤ max(u, v)` est
  valide, tandis que `u ≤ v` n’est pas justifié pour des paramètres
  indépendants.
- **Résolution existentielle de contraintes :** existe-t-il une
  affectation des métavariables d’inférence qui satisfait toutes les
  contraintes collectées ? L’affectation doit être vérifiée par rapport
  aux contraintes d’origine avant d’être acceptée.

Trouver une affectation ne prouve pas qu’une relation vaut pour toute
instanciation. Les vérifications de sous-typage et d’égalité ne traitent
pas une variable non résolue comme preuve d’une relation.

L’implémentation borne la taille des expressions, le travail de recherche
et les résultats représentables par le solveur. L’épuisement du budget,
les affectations manquantes, les cycles et le dépassement arithmétique
ne peuvent pas produire une vérification de niveau réussie. Un échec de
recherche bornée ne signifie pas nécessairement que le problème
mathématique non borné correspondant n’a pas de solution.

## Polymorphisme d’univers explicite {#explicit-universe-polymorphism}

Les annotations concrètes `Type` et `Type(n)` sont disponibles sans
activer le polymorphisme d’univers. Les annotations symboliques telles que
`Type(u)` exigent `universe_polymorphism` dans la configuration du
système de types du projet :

```toml
[types]
universe_polymorphism = true
```

L’activation de `universe_polymorphism` requiert `[types].dependent = true`
(activé par défaut). L’API du vérificateur de types et la phase d’analyse
sémantique respectent ce réglage ; les appels CLI autonomes `verum check` et
`verum build` laissent actuellement `universe_polymorphism` désactivé même
lorsqu’il est défini dans `Verum.toml` ou transmis via `--universe-poly`.

Une déclaration introduit un nom de niveau ; les annotations le résolvent
dans cette portée lexicale :

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

La graphie alternative du lieur est `u: Level`. Un paramètre de niveau
n’est ni une valeur à l’exécution ni un type ordinaire. Un niveau non
déclaré est une erreur, et deux déclarations indépendantes utilisant le
nom `u` ont des identités distinctes. Chaque appel reçoit des variables
d’inférence fraîches pour les paramètres de niveau de la déclaration. Les
occurrences répétées d’un même paramètre partagent la substitution de cet
appel ; des appels indépendants ne partagent pas de niveau inféré :

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

Le paramètre reste rigide pendant la vérification du corps de sa
fonction. Un corps ne peut pas assimiler des niveaux déclarés
indépendants simplement parce qu’un appel pourrait leur affecter la même
valeur. De même, passer une valeur de `Type(2)` à travers `retain_at` ne
justifie pas de la renvoyer comme `Type(1)`.

Une borne appelable peut faire référence au même niveau que sa fonction
englobante :

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Ici, `F: fn() -> Type(u)` contraint le résultat de l’invocation d’un
appelable ; il ne s’agit pas d’une borne de formation `F: Type(u)`. Le
corps de la fonction et ses bornes appelables partagent une unique
substitution de niveau à chaque appel. Les fonctions nommées et les
fermetures doivent satisfaire la borne, et une annotation explicite de
retour de fermeture ne peut pas remplacer le résultat requis. Un alias
immuable d’une fonction polymorphe conserve les quantificateurs et les
bornes de sa déclaration. Les valeurs de fonction typées et les arguments
d’ordre supérieur conservent les obligations en attente jusqu’à ce que
leurs types environnants aient été inférés.

Les imports de fonctions libres préservent les quantificateurs de niveaux
à travers les modules sources et les métadonnées de bibliothèques typées.
Une signature issue des métadonnées est élaborée dans son module
propriétaire selon les règles de vérification des sources. Les schémas
d’archive obsolètes et les lieurs de niveaux mal formés exigent de
recompiler ou de corriger la bibliothèque ; ils ne sont pas interprétés
comme des types non contraints. La publication de métadonnées de
bibliothèque vérifie une signature de fonction libre transportée par
rapport à sa source déclarante, y compris les annotations de niveaux et les
contrats. Un nom court et sa graphie qualifiée par son propriétaire exact
identifient la même déclaration ; un suffixe correspondant dans un autre
module ne le fait pas. Faire correspondre uniquement le nom et le nombre
de paramètres est insuffisant.

L’inférence d’appel gère les égalités structurelles de niveaux, avec
composition vérifiée des substitutions et détection de cycles. Les
équations nécessitant une recherche plus générale sur des expressions
maximum peuvent être refusées. Les bornes de sorte d’univers telles que
`A: Type(u)`, les signatures de rang supérieur portant des univers et les
métadonnées de méthodes autonomes portant des univers sont refusées tant
que leurs règles de formation et de liage ne sont pas entièrement prises en
charge lors de la vérification. Les paramètres d’univers nominaux, y
compris les lieurs de niveaux locaux aux méthodes dans une déclaration
nominale, restent non pris en charge dans les métadonnées de
bibliothèques. Les constantes et les variables statiques dotées
d’annotations d’univers exigent également un porteur de déclaration pris
en charge.

Les métadonnées de bibliothèques préservent les annotations d’univers
concrètes dans les champs d’enregistrements nominaux et les signatures de
protocoles. Les annotations de champs et de méthodes transportées sont
élaborées dans leur module propriétaire ; les arguments de types
ordinaires restent distincts des niveaux d’univers. Les consommateurs du
compilateur et du service de langage utilisent le même chargeur de
déclarations. Par exemple :

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Importer cette déclaration conserve à la fois le niveau de `value` et
l’argument de `extra`. Modifier `read` pour qu’elle renvoie `Type(0)` est
rejeté. Les annotations de résultat de protocole reçoivent les mêmes
vérifications de niveaux, y compris les appels à travers des bornes de
protocoles qualifiées. Le lecteur d’archive vérifie la déclaration
transportée par rapport à la disposition structurelle du descripteur et
rejette les déclarations conflictuelles pour un même propriétaire. Les
imports nommés, les imports par joker et les chaînes de réexportation
conservent le type déclarant canonique dans les métadonnées de
bibliothèque. Les imports de types privés et les liaisons renommées
restent locaux au module de la déclaration : un type sans rapport portant
le même nom ne peut pas suppléer un import manquant. Des métadonnées de
déclaration conflictuelles ou un environnement d’import modifié doivent
être rejetés avant qu’un type mis en cache puisse être réutilisé. Un
chargement de déclaration ayant échoué ne peut certifier ni son type
provisoire ni ses constructeurs de variantes pour une recherche
ultérieure. Ces vérifications n’établissent pas le transport complet et
l’application des bornes génériques de protocole ou d’égalité de types
associés sur chaque chemin d’archive, et ne prouvent ni chaque
disposition à l’exécution ni l’ensemble d’un compilateur.

### Enregistrements dotés d’un champ de type Type {#records-with-a-type-valued-field}

Un champ antérieur de type `Type` peut déterminer le type d’un champ
ultérieur. Dans cet exemple, choisir `Int` pour `carrier` exige une
valeur de type `Witness<Int>` pour `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

La déclaration établit la dépendance. Les arguments nommés peuvent
apparaître dans n’importe quel ordre. Dans `repack`, les deux projections
proviennent de la même liaison immuable. Étant donné un second paramètre
`y: &Pack`, remplacer `x.witness` par `y.witness` échoue car aucune
égalité n’est établie entre les deux porteurs.

Dans `repack_alias`, le vérificateur peut remonter le corps de `forward`
jusqu’à son entrée. Un alias local immuable préserve cette identité. Si
un assistant choisit entre deux références, son type de retour seul ne
permet pas d’identifier quel porteur a fourni le témoin. Le vérificateur
rejette une projection dépendante à travers ce résultat.

Pour changer de porteur, construisez le remplacement complet accompagné
d’un témoin pour le nouveau porteur. Une expression d’extension qui hérite
d’un ancien témoin doit satisfaire la même vérification. Les écritures
directes dans le porteur et les emprunts mutables de ce champ sont
rejetés. Pour les projections dépendantes, utilisez une valeur locale
immuable ou une référence partagée. Une liaison mutable peut recevoir un
remplacement complet. Une fois qu’une projection identifie le récepteur
dans le type d’un témoin, appeler une méthode avec `&mut self` sur ce
récepteur est également rejeté. Une méthode déclarée avec `&self` peut
toujours l’inspecter. La même règle s’applique lorsque le récepteur est
un champ ou que la méthode provient d’une borne de protocole.

La bibliothèque standard utilise cette relation dans `core.math.hott.NType`.
Son champ `truncation` a pour type `IsTrunc<carrier, N>`, de sorte que le
porteur du récepteur et son indice entier de troncature comptent tous
deux. Les champs ont une visibilité de module.

Les archives VBC (Verum Bytecode) conservent l’enregistrement déclarant et
la position du champ du porteur, et préservent l’indice `meta` `N` dans
l’ordre des paramètres génériques. Cela préserve la déclaration ; cela ne
fournit pas une exécution complète des types dépendants. Le code
exécutable comportant une projection de type de champ non substituée est
rejeté par l’interpréteur et par l’AOT. Les arguments génériques ambigus
susceptibles de masquer une dépendance de porteur sont également rejetés
tant que leurs rôles de type ou de valeur ne sont pas établis à partir de
la déclaration cible.

Une signature vérifiée ne fournit pas de représentation à l’exécution
pour des types arbitraires. L’algèbre des niveaux n’implique pas non plus
la prise en charge d’`imax`, de niveaux infinis ou d’une arithmétique
arbitraire à l’intérieur de `Type(...)`.

## Propositions et calcul {#propositions-and-computation}

`Prop` classifie les propositions ; `Bool` est un type de données doté des
valeurs discernables `true` et `false`. Évaluer une expression booléenne
et construire une preuve d’une proposition sont des opérations
différentes.

La stratification en univers n’établit à elle seule ni l’indifférence aux
preuves ni l’effacement sûr des preuves. Ceux-ci dépendent des règles
d’égalité et d’élimination du vérificateur de preuves ainsi que du
backend d’exécution. Il serait donc erroné de déduire d’une vérification
d’univers réussie une égalité arbitraire entre termes de preuve, ou
l’autorisation d’éliminer une preuve vers des données à l’exécution.

Voir le [DSL de preuve](./proof-dsl.md) pour la construction de preuves
vérifiées et les [types de raffinement](./refinement-types.md) pour les
obligations portant sur des valeurs ordinaires.

## Frontière de vérification {#verification-boundary}

L’implémentation des niveaux utilise une forme normale finie constituée
d’une constante et de termes variable-plus-décalage. Des preuves Lean
indépendantes établissent la sémantique de normalisation et la correction
de sa règle d’ordre universel. Les vérifications par rejeu lient une forme
normale produite à son expression source exacte, y compris les identités
de variables et les opérandes imbriqués, avant de dériver une inégalité
de niveaux. Un témoin sans rapport ne peut pas certifier une expression
différente.

Le rejeu indépendant vérifie également la correspondance exacte entre
déclarations et métavariables ainsi que les expressions de niveaux
résolues produites par l’instanciation native. Le théorème de substitution
préserve la dénotation sous accord explicite des valuations ; les
métavariables non résolues restent quantifiées universellement. Pour les
exemples résolus, l’affectation fournie est vérifiée par rapport à chaque
liaison avant qu’une équation ne soit certifiée. Cela distingue une
substitution valide d’un simple indicateur de succès du solveur.

Ce résultat concerne l’algèbre des niveaux et ses témoins vérifiés. Il ne
constitue pas une preuve de l’ensemble du compilateur, de
l’environnement d’exécution, de l’élaborateur polymorphe ou de la
cohérence du langage. De même, le statut de succès d’un solveur SMT seul
ne certifie pas une affectation d’univers : l’implémentation réévalue les
contraintes d’origine et la substitution résultante.

## Voir aussi {#see-also}

- [Types dépendants](./dependent-types.md)
- [Types de raffinement](./refinement-types.md)
- [DSL de preuve](./proof-dsl.md)
- [Référence de la grammaire — Types](../reference/grammar-ebnf.md#2-7-types)
