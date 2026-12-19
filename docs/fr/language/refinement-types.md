---
sidebar_position: 4
title: Types de raffinement
description: "Documentation Verum : Types de raffinement."
locale: "fr"
canonicalId: "language/refinement-types"
canonicalSha256: "42073edfaecc35f6"
slug: "/fr/docs/language/refinement-types"
---

# Types de raffinement {#refinement-types}

Un **type de raffinement** est un type accompagné d’un prédicat que toute
valeur de ce type doit satisfaire. Les prédicats sont écrits dans le
fragment de raffinement de Verum — un sous-ensemble décidable sur lequel la couche SMT
peut raisonner directement.

## Syntaxe {#syntax}

Trois formes équivalentes :

```verum
// 1. En ligne, sur une définition de type
type Positive is Int { self > 0 };

// 2. Sur une expression de type
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Sur un champ
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Toutes trois se désucrerisent vers la même construction fondamentale : un type de base `B` plus
un prédicat `P(x)`, noté dans la littérature `{x: B | P(x)}`.

## Ce qui peut figurer dans un prédicat {#what-can-go-in-a-predicate}

Le langage des raffinements est volontairement réduit et décidable :

- **Comparaisons** : `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Connecteurs booléens** : `&&`, `||`, `!`.
- **Arithmétique** : `+`, `-`, `*`, `/`, `%` (la non-linéarité étant acheminée vers le backend doté du noyau non linéaire le plus puissant).
- **Opérations bit à bit** : `&`, `|`, `^`, `<<`, `>>`.
:::info{title="Ce qui nomme la valeur, et ce qui arrive en cas de faute de frappe"}
La forme du prédicat détermine quels noms lient la valeur :

- Un raffinement en ligne accepte `self` ou `it`, comme dans `Int{ it >= 0 }`.
- Un domaine méta en ligne accepte également son nom de paramètre :
  `N: meta USize {N > 0}`.
- Un lieur explicite, tel que `T where |x| x > 0`, lie uniquement `x`.
  Il ne lie pas non plus `it` ni `self`.

**Tout autre nom dans un prédicat doit être dans la portée.** Un nom inconnu
produit `error<E100>: unbound variable in refinement predicate`.
Par exemple, `type P is Int { slef > 0 };` est rejeté parce que `slef`
ne nomme pas la valeur raffinée.

La vérification s’applique au prédicat **propre à une déclaration de type**. Un
raffinement sur un paramètre peut nommer un paramètre frère — `fn
combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` est correct — et ces
noms sont locaux à la fonction, de sorte que cette position n’est pas jugée plutôt
que devinée.
:::

- **Accès aux champs** : `self.field`, `self.field.subfield`.
- **Indexation** : `xs[i]`, `xs[i..j]`.
- **Appels à des fonctions réfléchies** : une fonction utilisateur pure, constituée
  d’une seule expression, est réfléchie dans le solveur comme une définition (voir
  [Réflexion de raffinement](/fr/docs/verification/refinement-reflection)).
- **Quantificateurs** (bornés) : `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Prédicats intégrés** : `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)`, etc.

Les appels de fonction généraux, la récursion, la mutation et les entrées/sorties ne sont **pas** autorisés
dans les prédicats.

### Les appels dépendants préservent la portée lexicale {#dependent-calls-preserve-lexical-scope}

Un prédicat peut dépendre de paramètres de fonction antérieurs. Lors d’un appel, ces
paramètres sont substitués simultanément : une expression provenant de l’appelant
conserve son sens même si ses noms de variables apparaissent également chez l’appelé.
Le sujet propre du prédicat reste lié séparément. Les liaisons locales `let`, de fermeture,
de filtrage et de quantificateur ne peuvent pas capturer de variables de l’appelant ;
un lieur interne peut être renommé pour préserver cette distinction.

Une construction nécessitant une règle de portée ou de transport de type dépendant non
prise en charge produit une erreur de compilation. La préservation de portée à elle seule n’établit pas
que le prédicat est vrai. En particulier, `W0500` signifie que l’obligation n’a
pas été vérifiée et n’est pas appliquée à cet endroit ; une compilation réussie avec
cet avertissement ne constitue ni une preuve ni la promesse d’une vérification à l’exécution.

## Où les raffinements sont vérifiés {#where-refinements-get-checked}

Partout où une valeur passe d’un type non raffiné à un type raffiné.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // un diviseur concret non nul
    if x != 0 {
        divide(10, x);  // OK : le raffinement sensible au flot renforce x
    }
}
```

L’analyse sensible au flot du compilateur restreint `x` à l’intérieur de la branche `if`
de `Int` à `Int { self != 0 }`, de sorte que le second appel réussit.

### Quelles positions portent une vérification {#which-positions-carry-a-check}

« Partout où une valeur s’écoule vers un type raffiné » est l’intention. Les
positions qui portent effectivement cette vérification aujourd’hui sont les suivantes :

| Où le raffinement est écrit | Vérifié |
|---|---|
| Le type d’un paramètre | oui |
| Un type de retour | oui |
| Le type d’un champ d’enregistrement | oui |
| Une annotation `let`, y compris par déstructuration | oui |
| Une charge utile de variante — `Consistent(Int{it >= 0})` | oui |
| Derrière un **type nommé** — `type Positive is Int{it > 0}` | oui |
| Dans un **argument générique** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **non** |

La ligne des types nommés mérite d’être mentionnée explicitement parce que c’est
l’écriture que les programmes utilisent réellement — vous nommez le type métier une fois
(`Positive`, `Port`, `NonEmpty`) et vous utilisez ce nom partout par la
suite. Une valeur que le compilateur peut réfuter est
refusée à la compilation (`error<E500>: refinement constraint failed`),
tandis qu’une obligation non résolue exige d’inspecter le diagnostic et
le mode de vérification ; il ne faut pas supposer qu’elle dispose d’une vérification à l’exécution.

Une archive de bibliothèque conserve à la fois la représentation de base déclarée et le
prédicat d’origine d’un raffinement nommé. La disposition mémoire et la propriété utilisent la base ;
le typage et les vérifications générées à l’exécution utilisent le prédicat de la déclaration
sélectionnée. Les imports qualifiés et renommés préservent ce propriétaire, même lorsqu’un
autre module déclare le même nom de type. La représentation de base ne
prouve pas le prédicat et n’établit pas d’égalité sémantique avec le type de base.
Les requêtes d’identité de type VBC (Verum Bytecode) rejettent les porteurs raffinés lorsque leur prédicat ne peut
pas être représenté, plutôt que de renvoyer l’identité du type de base.

Une fois que la génération de bytecode sélectionne un prédicat à l’exécution, l’échec à le résoudre ou à
le compiler est une erreur ; le compilateur ne peut pas omettre silencieusement son assertion.
Les vérifications de charge utile de variante exigent de même la déclaration du type sélectionné :
un nom de constructeur et une étiquette seuls ne suffisent pas. Les vérifications à l’exécution préservent
les deux noms implicites de sujet (`it` et `self`), ou uniquement le lieur explicite
lorsqu’il en est déclaré un.

Pour les annotations nommées de paramètre, de retour et de liaison, l’abaissement à l’exécution suit
la chaîne d’alias déclarée et vérifie chaque prédicat dans son propre module, sous
ses arguments de type et de valeur déclarés. Les variables locales du consommateur ainsi que les fonctions
auxiliaires ou constantes portant le même nom ne peuvent pas remplacer ces liaisons. Un prédicat compilé
doit produire `Bool` ; un entier ou un itérateur n’est pas une valeur de vérité.
Les prédicats de charge utile de variante non générique conservent également leur module de déclaration.

La construction d’enregistrement et l’affectation de champ, y compris l’affectation composée,
sélectionnent le champ à partir de l’application d’enregistrement déclarée complète. Leurs vérifications
à l’exécution suivent les alias de champ raffinés dans le module propriétaire. Les bibliothèques compilées
conservent les déclarations et les dépendances auxiliaires nécessaires pour effectuer ces
vérifications chez un nouveau consommateur ; une déclaration ou un prédicat indisponible empêche
la génération de bytecode.

Les prédicats dépendant d’autres valeurs de champs stockées ainsi que les charges utiles de variantes
génériques entièrement instanciées manquent encore d’un transport complet de portée de déclaration.
La prise en charge des annotations nommées n’établit pas ces garanties.

La dernière ligne est celle qu’il faut connaître, car rien à la
déclaration ne la signale : le raffinement est accepté, se lit comme une garantie,
et aucune vérification n’est émise. Cela vient de l’*instanciation* d’un générique dont la
propre déclaration (`Result<T, E>`) ne porte aucun raffinement, de sorte qu’aucun site de
déclaration ne détient le prédicat.

Si vous avez besoin de la garantie à cet endroit, placez-la là où elle est portée — un type
nommé avec un champ raffiné, ou un type de retour raffiné sur la fonction qui
produit la valeur :

```verum
// Non vérifié : le raffinement voyage sur un argument de type.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// le raffinement est le type de retour.
fn count() -> Int{it >= 0} { 0 }
```

### Lire et remplacer des valeurs composées {#reading-and-replacing-compound-values}

Un raffinement préserve la structure lisible de son porteur. Les projections de tuples
telles que `.0` et `.1` fonctionnent à travers les raffinements nommés, les alias et les références
des trois niveaux. L’indice et le type résultat sont vérifiés par rapport au porteur ;
un raffinement d’un scalaire ne transforme pas ce scalaire en tuple.

Lire un champ ne donne pas la permission de modifier la valeur englobante.
L’affectation projetée et l’emprunt mutable de champ sont rejetés lorsqu’ils
exposeraient une partie d’un porteur raffiné à la mutation. Remplacez plutôt la valeur entière par
une autre valeur satisfaisant son type déclaré. Cette restriction
s’applique également à travers les alias et les références retournés par des fonctions ; le compilateur
ne prouve pas encore la préservation des invariants pour des mises à jour de champs arbitraires.

Les méthodes sélectionnées via des alias conservent leurs propriétés computationnelles déclarées
et leurs obligations génériques. Un appelant pur ne peut pas acquérir le droit d’appeler une
méthode impure en passant par un alias.

## Motifs courants {#common-patterns}

### Non nul / positif {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Intervalles bornés {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Collections raffinées par leur longueur {#length-refined-collections}

```verum
type NonEmpty<T>          is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>  is List<T> { self.len() >= N };
type ExactLen<T, const N: Int> is List<T> { self.len() == N };
```

### Tri / structure {#sortedness-structure}

```verum
type Sorted<T: Ord>       is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash> is List<T> { self.is_unique() };
type Palindrome           is Text   { self == self.reversed() };
```

### Forme textuelle {#textual-shape}

Utilisez un validateur explicite retournant `Bool`. `Text.matches` est un itérateur de
sous-chaînes, pas un prédicat d’expression régulière, et ne peut pas établir un raffinement
de texte. Les [identifiants de configuration](/fr/docs/stdlib/configuration#error-taxonomy) de la
bibliothèque standard utilisent un validateur d’octets pour une grammaire de nommage ASCII bornée.

## Prouver le raffinement à la construction {#proving-the-refinement-at-construction}

Lorsque vous créez une valeur raffinée, le solveur SMT doit prouver que le
prédicat est vérifié.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // sûr : xs.len() > 0, donc xs[0] est bien défini
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Raffinement de xs promu dans cette branche.
        let nonempty: &NonEmpty<T> = xs;  // décharge : xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Postconditions comme raffinements {#postconditions-as-refinements}

`where ensures P` est un raffinement sur le type de retour :

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

Le `self` dans le raffinement du type de retour désigne la valeur de retour ;
`result` peut également être utilisé dans la clause `ensures`.

## Vérifications automatiques d’implication {#automatic-implication-checks}

Le vérificateur de sous-typage peut prouver des implications entre des raffinements directs sur `Int`
sans appeler de solveur. Il prend en charge les littéraux booléens, les conjonctions,
les disjonctions et les comparaisons du sujet du raffinement avec un littéral entier sans suffixe
représentable par `Int`. Il préserve la liaison enregistrée :
`self` et `it` nomment le sujet implicite, tandis qu’un lieur explicite ne nomme que
son propre sujet.

Une comparaison en tête peut omettre le sujet. La précédence usuelle des opérateurs
s’applique, de sorte que `== 1 || == 2 && > 1` signifie `it == 1 || (it == 2 && it > 1)`.
La valeur `1` satisfait la première alternative.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Ce vérificateur construit une dérivation booléenne bornée et vérifie son certificat
par rapport aux expressions exactes et au sens de l’implication. L’affaiblissement numérique utilise
les règles de comparaison entière sans débordement aux bornes. Les appels,
variables libres, opérations arithmétiques sur le sujet, comparaisons personnalisées et prédicats
en virgule flottante nécessitent d’autres mécanismes de vérification ; ils ne deviennent pas valides
du simple fait que leur texte source se ressemble.

Une implication non prouvée ou un budget de recherche épuisé ne fournit aucune preuve.
En particulier, savoir qu’une valeur a le type `Int` n’établit pas un
raffinement arbitraire de `Int`. Ce chemin automatique est distinct des obligations
appuyées sur SMT et n’établit pas que chaque position du langage applique ses
raffinement ; les limitations ci-dessous demeurent applicables.

## Preuve de protocole {#protocol-evidence}

Une implémentation de protocole appartient à son type récepteur exact. Une conversion de valeur
d’un raffinement vers son porteur ne transfère pas de témoin de protocole. Réciproquement,
une implémentation pour le porteur ne prouve pas que les producteurs ou les méthodes
mutantes préservent un raffinement. Déclarez et vérifiez l’implémentation requise
pour le type raffiné lui-même.

Les implémentations du porteur et du type raffiné peuvent avoir des sorties associées différentes ; une
obligation vérifie la sortie de l’implémentation correspondante. Un récepteur symbolique
ne peut pas emprunter un témoin raffiné concret sans preuve issue de ses propres bornes.

## Lien avec SMT {#relation-to-smt}

Les raffinements sont :
- **Écrits** dans la syntaxe d’expressions de Verum ;
- **Traduits** en SMT-LIB à la compilation ;
- **Déchargés** par la couche SMT (le routeur de capacités choisit l’adaptateur) ;
- **Effacés** du binaire final.

Lorsque le solveur ne parvient pas à prouver une obligation, `verum verify` la signale
par fonction avec un contre-exemple brut — et non la transcription `error[...]` ancrée dans la source
montrée dans d’anciennes ébauches de cette page, qui ne correspondait à la sortie réelle ni dans son format ni dans son contenu.

**La transcription de cet exemple a été retirée, et non corrigée, et l’affirmation
sous-jacente est désormais une question ouverte plutôt qu’un fait
documenté.** Testé directement : une fonction avec `requires b != 0`, appelée
avec un argument littéral `0`, a été vérifiée avec `verum verify` et
**n’a pas échoué** — l’appelée et l’appelant ont tous deux rapporté `Proved`.
Le fait que des obligations côté appelant comme `input != 0` ci-dessus soient réellement
appliquées au site d’appel n’est pas confirmé sur le binaire actuel ; ne vous
fiez pas à cette affirmation particulière de la page tant que ce point n’est pas résolu.

## Limitations {#limitations}

- **Les prédicats hors du fragment décidable sont signalés, et non
  rejetés.** Le compilateur accepte le prédicat, avertit que la
  contrainte n’est pas appliquée et poursuit — ce qui correspond au fonctionnement normal de la
  vérification graduelle, mais ce n’est pas la même chose qu’un
  rejet, alors que cette page disait auparavant « rejetés ». Vérifié sur le binaire actuel. Chaque ligne a été exécutée aux DEUX polarités —
  une fois avec une valeur de champ qui satisfait le prédicat et une fois avec une valeur
  qui le viole — car un diagnostic sur le seul cas fautif
  ne permet pas de distinguer une décision d’un refus systématique.

  | prédicat | violé | satisfait |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | propre |
  | `Int{it * 2 >= 10}` | `error<E500>` | propre |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | propre |
  | `Int{f"{it}" == "…"}` | `error<E500>` | propre |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  Les quatre premiers sont décidés : ils refusent une valeur qui les viole et
  acceptent une valeur qui les satisfait. Les deux derniers ne le sont pas, et ils l’indiquent
  aux deux polarités plutôt que de deviner — un prédicat qui recourt à
  une fonction que le solveur ne peut pas déplier, ou qui indexe une liste, est analysé et
  laissé non appliqué.

  Le tableau montre à la fois des valeurs satisfaisantes et des valeurs violantes. Un diagnostic sur
  le seul cas violant ne peut pas distinguer une décision valide d’un
  refus systématique du prédicat.

  Deux lacunes plus modestes ont été comblées avec lui, toutes deux découvertes en faisant varier la VALEUR
  plutôt que le prédicat. Une valeur négative ou parenthésée perdait auparavant
  totalement le verdict — `Int{[it][0] >= 10}` avertissait sur `5` et
  ne disait rien sur `-5` ou sur `(5)`, parce que la vérification demandait si
  l’expression était un littéral alors que `-5` est une négation D’un littéral. Et un
  prédicat qui est un simple NOM plutôt qu’un appel —
  `Int{is_positive}`, ou la syntaxe `where` `Int where is_positive` —
  était refusé pour une valeur satisfaisante pour la même raison que la forme
  d’appel. Les deux émettent désormais `W0500` pour toute valeur.

  L’avertissement nomme le prédicat et indique quoi faire :

  > le raffinement `{… >= 10}` n’a PAS été vérifié par rapport à une valeur connue
  > à la compilation (le solveur SMT a renvoyé `unknown`), la contrainte n’est donc
  > pas appliquée ici — exprimez le prédicat en termes décidés par le solveur
  > (comparaisons, arithmétique, `&&`/`||`/`!`), ou vérifiez-le explicitement dans le
  > code

  Deux conséquences en découlent pour quiconque s’appuie sur un raffinement. Un prédicat qui
  compile sans avertissement a été *vérifié* ; un prédicat qui compile avec
  `W0500` a été *analysé*. Et l’avertissement ne se déclenche que lorsque la valeur
  est connue à la compilation — le solveur répond `unknown` pour tout
  prédicat portant sur une valeur qu’il n’a pas encore vue, de sorte qu’un raffinement sur un
  paramètre de fonction ne porte aucun signal de ce type à la déclaration.

- **Les prédicats récursifs ne sont pas réfléchis** : il n’existe pas d’encodage
  récursif vérifié par `decreases`, de sorte qu’une fonction qui s’appelle elle-même
  reste non interprétée et ses buts restent non contraints.
- **La mutation n’est pas exprimable** : les prédicats de raffinement sont purs ;
  `self.is_sorted()` parle d’un instantané, pas d’un invariant continu.

Pour les invariants qui traversent la mutation, voir
**[Contrats](/fr/docs/verification/contracts)** et les invariants de boucle dans
**[Fonctions](/fr/docs/language/functions)**.

## Exemples détaillés {#worked-examples}

### Un enregistrement de compte bancaire raffiné (frontières du système) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Le solveur SMT décharge les postconditions — à condition que l’appelant
établisse `from != to` et `from.balance >= amount`.

### Un invariant vérifié de liste triée {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

Le [tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)
parcourt cet exemple complet avec les invariants de boucle et la fusion.

## Lien avec le noyau de confiance {#relation-to-the-trusted-kernel}

Les types de raffinement atteignent le noyau sous la forme du constructeur `Refine { base, binder,
predicate }` dans `verum_kernel.CoreTerm`. La règle du noyau est :

> `base` habite un certain `Universe(u)` ; `predicate` est bien typé sous
> le contexte étendu ctx ∪ `binder : base` ; le raffinement vit dans
> `Universe(u)` également.

Lorsque le prédicat n’est pas syntaxiquement trivial, la décharge SMT
s’effectue en dehors de la TCB : `verum_smt` produit un `SmtCertificate`
que `replay_smt_cert` du noyau redérive en un témoin `CoreTerm`
vérifiable. Un bogue du solveur ne peut pas faire accepter un faux raffinement.

Voir **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**
pour la règle `Refine` et l’architecture de confiance associée.

## Paramètres de configuration {#configuration-knobs}

Le `RefinementChecker` expose quatre champs de configuration destinés à l’utilisateur,
tous honorés par le consommateur (aucune défense inerte) :

| Champ            | Défaut  | Ce qu’il contrôle                                       |
|------------------|---------|---------------------------------------------------------|
| `enable_smt`     | `true`  | Interrupteur principal pour la subsomption par SMT. Lorsque `false`, seul le vérificateur syntaxique s’exécute ; les obligations purement SMT renvoient `Unknown`. |
| `timeout_ms`     | `100`   | Délai maximal SMT par requête, transmis au backend via la méthode de trait `SmtBackend::set_timeout_ms(ms)` **avant chaque invocation de `check`**. Les backends propagent la valeur au solveur sous-jacent via `set_params({"timeout": ms})`. |
| `enable_cache`   | `true`  | Mémoïsation des conditions de vérification (VC). La clé de cache est `hash(predicate, value)` ; les obligations identiques court-circuitent. |
| `max_cache_size` | `10000` | Évince le dixième le plus bas lorsque le cache atteint ce nombre d’entrées (élagage de style LRU). |

Les backends personnalisés implémentent le trait `SmtBackend` et peuvent
surcharger `set_timeout_ms` pour transmettre le budget par requête.
Les backends qui ne le surchargent pas héritent d’une implémentation par défaut sans effet — l’extension
du trait est volontairement compatible au niveau source afin que les implémentations
externes compilent sans modification lorsque de nouveaux verrous sont
ajoutés.

## Références croisées {#cross-references}

- **[Livre de recettes → motifs de raffinement](/fr/docs/cookbook/refinements)** —
  les idiomes que vous utiliserez réellement.
- **[Livre de recettes → validation](/fr/docs/cookbook/validation)** — les raffinements
  aux frontières du système.
- **[Livre de recettes → prédicats adaptés à la réflexion](/fr/docs/cookbook/logic-functions)**
  — étendre le vocabulaire des raffinements.
- **[Livre de recettes → débogage SMT](/fr/docs/cookbook/smt-debug)** — lorsque le
  solveur ne parvient pas à prouver votre obligation.
- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)**
  — utilisation de bout en bout avec invariants de boucle.
- **[Vérification → vérification graduelle](/fr/docs/verification/gradual-verification)**
  — les neuf stratégies opérationnelles (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)
  et l’architecture d’acheminement à deux couches.
- **[Vérification → réflexion de raffinement](/fr/docs/verification/refinement-reflection)**
  — le fragment qui se réfléchit, et le verrou de fermeture qui empêche une
  mauvaise feuille d’empoisonner le module.
- **[Vérification → axiomes de cadre](/fr/docs/verification/framework-axioms)**
  — postuler des résultats pertinents pour le raffinement issus des mathématiques
  externes (monotonie de la métrique quantique de Petz, bornes de Bures, ...).
- **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**
  — la règle `Refine` et comment la décharge SMT reste hors de la TCB.
