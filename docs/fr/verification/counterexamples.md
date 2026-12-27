---
sidebar_position: 8
title: Contre-exemples
description: "Documentation Verum : Contre-exemples."
locale: "fr"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/fr/docs/verification/counterexamples"
---

# Contre-exemples {#counterexamples}

> Lorsque le solveur ne parvient pas à prouver une obligation, il renvoie
> `sat` sur le but nié — une affectation concrète de valeurs qui viole
> l’affirmation. Verum transforme ces modèles bruts en **contre-exemples
> exploitables** qui pointent vers des valeurs réelles dans le code de
> l’utilisateur.

Les contre-exemples sont l’équivalent dans le système de preuve d’un
échec de test accompagné d’une entrée enregistrée. Comprendre ce qu’ils
contiennent, comment ils sont extraits et comment ils sont minimisés
fait la différence entre une correction rapide et une matinée passée à
déchiffrer des vidages bruts de modèles du solveur.

---

## Démarrage rapide {#quick-start}

Vérifiez une fonction totale de différence positive ou nulle
(`non_negative_diff`) avec `@verify(formal)` afin qu’aucun
contre-exemple n’existe pour `ensures result >= 0` :

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Quand un contre-exemple est émis {#1-when-a-counterexample-is-emitted}

| Stratégie | Émet un contre-exemple du solveur en cas d’échec ? |
|---|---|
| `runtime` | Non — les assertions à l’exécution paniquent avec la valeur fautive pendant l’exécution. |
| `static` | Pas de modèle SMT — des diagnostics syntaxiques ou de flux de données sont signalés sans invoquer le solveur. |
| `fast` / `complexity_typed` / `formal` | Oui — lorsque le solveur renvoie `sat` sur le but nié, `verum verify` signale le contre-exemple extrait. |
| `proof` | Pas de modèle SMT sauf si une tactique délègue au SMT ; les échecs de tactique signalent la tactique fautive et le but résiduel. |
| `thorough` / `reliable` / `certified` | Oui — sur `sat`, signale le contre-exemple extrait (et signale tout désaccord de validation croisée). |
| `coherent_static` / `coherent_runtime` / `coherent` | Oui sur les α-obligations déchargées par SMT ; les échecs de moniteur ε / de cohérence signalent leur propre diagnostic de cohérence. |
| `synthesize` | Pas de modèle de contre-exemple ; la synthèse signale lorsqu’aucun corps candidat ne satisfait la spécification. |

Les obligations qui renvoient `unknown` (le solveur a dépassé le délai
imparti ou atteint sa limite de ressources) ne produisent PAS de
contre-exemples — le solveur n’a pas pu décider, donc aucune instance
fautive n’a été construite. Un résultat `unknown` est signalé séparément
par un diagnostic qui le distingue de `sat`.

---

## 2. Anatomie d’un contre-exemple {#2-anatomy-of-a-counterexample}

Lorsque `verum verify` rencontre un contrat ou une obligation de sûreté
falsifiable, il restitue le modèle extrait via
`CounterExample::format_with_suggestions` :

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Chaque contre-exemple restitué comporte jusqu’à trois blocs :

1. **Affectations de variables** (`Counterexample:`) — paires `nom = valeur`
   triées extraites du modèle du solveur (omises lorsque l’obligation violée
   ne contient que des constantes).
2. **Contrainte violée** (`Violates:`) — le texte de l’obligation que le
   modèle falsifie.
3. **Suggestions** (`Suggestions:`) — corrections facultatives en langage
   naturel dérivées de la contrainte violée et des affectations.

---

## 3. Rapports CLI et JSON {#3-cli-and-json-reporting}

`verum verify` affiche directement les contre-exemples dans son rapport de
terminal en cas d’échec (en quittant avec le code `105`). Pour capturer les
mêmes résultats au format JSON exploitable par machine pour les tableaux de
bord CI ou les intégrations d’éditeur, passez `--export <PATH>` lors de la
vérification d’un fichier :

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Chaque entrée en échec dans `results[]` porte le modèle restitué dans son
champ textuel `counterexample` :

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Une entrée `inconclusive` ou `timeout` ne porte pas de contre-exemple car le
solveur n’a produit aucun modèle falsifiant. Voir
[Flux de travail CLI](./cli-workflow.md) pour le schéma complet du rapport
`--export`.

Au niveau de la bibliothèque Rust (`verum_smt::counterexample`), les
appelants peuvent inspecter directement les champs structurés sur
`CounterExample` (`assignments: Map<Text, CounterExampleValue>`,
`description: Text`, `violated_constraint: Text`) et classer les violations
de sûreté à l’exécution via `FailureCategory::meta()`.

---

## 4. Pipeline d’extraction {#4-extraction-pipeline}

Un contre-exemple est construit en cinq étapes dans
`verum_smt::counterexample`.

### 4.1 Extraction de modèle et nommage {#4-1-model-extraction-and-naming}

Lorsque la couche SMT renvoie `sat`, `CounterExampleExtractor::new`
prend le modèle du solveur et `extract(var_names, constraint)` le
parcourt une seule fois, en conservant les constantes dont le nom de
déclaration correspond à l’une des variables demandées et en
convertissant chaque interprétation en une `CounterExampleValue` (`Int`,
`Bool`, `Float`, `Text`, `Array`, `Record` ou `Unknown`).

L’extraction et le nommage constituent la MÊME passe, et non deux :
`extract_value` trouve une constante PAR SON NOM VERUM dans les
déclarations du modèle, il n’y a donc pas d’étape brute distincte à
retraduire ensuite.

Implémentation : `verum_smt::counterexample::CounterExampleExtractor` —
`new(&model)` puis `extract(&var_names, constraint)`.

### 4.2 Mise en forme de la description {#4-2-description-formatting}

`CounterExample::new` dérive sa `description` des affectations et de la
contrainte violée : une table d’affectations vide donne
`Constraint '<c>' is always false`, sinon la description énumère les
paires `name = value` dans l’ordre trié à côté de la contrainte.

Il s’agit d’une étape de mise en forme sur le modèle, et non d’une
interprétation abstraite du but.

Implémentation : `CounterExample::new` (sa méthode privée
`generate_description`) ; restituée à l’utilisateur par
`CounterExample::format_with_suggestions`.

### 4.3 Minimisation {#4-3-minimization}

Verum applique la minimisation en deux phases — l’une pure, l’autre
appuyée sur le solveur :

**Phase 1 : minimisation syntaxique** (toujours appliquée). Passe pure
sans appel de retour (`CounterExample::minimize_syntactic`) qui supprime
toute affectation dont le nom de variable n’apparaît pas dans la chaîne
de la contrainte violée. Les solveurs SMT rapportent fréquemment des
constantes de prédicats auxiliaires que l’utilisateur n’a jamais écrites ;
la passe syntaxique les retire afin que le contre-exemple ne mentionne
que les variables dont dépend réellement la violation.

Correspondance aux frontières de mots : `x` n’est conservé que lorsque
la contrainte contient `x` en tant que jeton d’identifiant entier — une
correspondance de sous-chaîne dans `xyz` ne compte PAS. Cela rend
l’élagueur conservateur vis-à-vis des faux négatifs (les faux positifs
coûtent peu — on conserve une variable inutilisée ; les faux négatifs
sont des bogues — on masquerait une variable pertinente).

**Phase 2 : minimisation par delta-debugging**
(`CounterExampleMinimizer::minimize`, accessible via
`CounterExampleAnalyzer::minimize`). Elle prend un prédicat `is_failing`
fourni par l’appelant et retire les affectations une par une, en ne
conservant une variable que lorsque sa suppression empêche l’obligation
d’échouer. C’est dans le prédicat qu’a lieu une nouvelle résolution, de
sorte que le coût comme tout délai d’expiration par requête reviennent à
l’appelant plutôt qu’à `CounterExampleMinimizer` lui-même.

Composition du pipeline : `extract → minimize_syntactic → minimize`. La
passe syntaxique réduit le domaine d’entrée pour la passe de
delta-debugging ; un appelant qui ne fournit aucun prédicat n’exécute
que la passe syntaxique (aucun coût de ré-résolution).

Les réductions se font par AFFECTATION (retirer une variable et
retester). Le rétrécissement de valeur à l’intérieur d’une variable —
recherche dichotomique d’un entier vers zéro, réduction d’une `List<T>`
élément par élément — n’est pas implémenté, et il n’y a pas non plus de
délai d’expiration intégré distinct sur la passe du minimiseur.

### 4.4 Suggestions {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample, constraint)`
lit le TEXTE DE LA CONTRAINTE et les affectations et émet des conseils
en langage naturel. Les règles dont il dispose aujourd’hui :

- une comparaison numérique dont le témoin la viole — « Add
  precondition: require `x > 0` », en nommant la variable et la borne
  tirées de la contrainte ;
- une contrainte contenant `/` — vérifier la division par zéro ;
- une contrainte mentionnant `length` ou `size` — vérifier que les
  indices restent dans les bornes ;
- sinon un unique repli : « Add stronger preconditions to rule out
  this case ».

La sortie est restituée par `CounterExample::format_with_suggestions`.

La base de règles est une chaîne fixe de `if` sur la chaîne de
contrainte, et non une surface de greffon ni pilotée par l’AST ; il n’y
a aucun module de règles à étendre.

### 4.5 Classification des catégories d’échec {#4-5-failure-category-classification}

Chaque contre-exemple porte une étiquette structurée `FailureCategory`
qui classe le mode de défaillance de sûreté à l’exécution. La catégorie
pilote la répartition des corrections rapides dans l’IDE, les compteurs
de télémétrie et les liens de documentation — les consommateurs
branchent sur la catégorie plutôt que d’analyser la chaîne de
contradiction lisible par l’humain.

La taxonomie est **fermée** (six étiquettes ; les ajouts sont des
événements de version de langage) et se partitionne selon trois axes
orthogonaux via des indicateurs de classification. Le tableau complet :

| Catégorie             | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Deux invariants transversaux sont figés par le test de dérive
`meta_pin_failure_category_round_trip_and_partitions` dans
`verum_smt::counterexample` et se manifestent par un échec de test
s’ils venaient à diverger :

* **Arithmétique ⊕ mémoire** — une catégorie est arithmétique, mémoire
  ou ni l’une ni l’autre (le fourre-tout), jamais les deux. Figé afin
  qu’une future catégorie hybride (par ex. « débordement d’arithmétique
  de pointeur ») impose une reclassification explicite.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — égalité exacte. Chaque
  catégorie nommée possède une garde structurée que l’IDE peut proposer
  (`x != 0` pour `DivisionByZero`, contrôle de bornes pour
  `IndexOutOfBounds`, etc.) ; seul le fourre-tout `Other` n’en a pas.
  L’ajout d’une nouvelle catégorie nommée dépourvue de motif de
  correction rapide est détecté ici.

Chaque variante porte un champ `display_name` (par ex.
`"Division by Zero"`, `"Index Out of Bounds"`) que le format JSON sur le
fil et l’émetteur humain partagent — source unique de vérité pour
l’étiquette de catégorie lisible par l’humain. L’ancienne implémentation
`Display` qui codait en dur les six chaînes d’affichage en ligne se
réduit désormais à une ligne qui lit la table `FailureCategory::meta()`.

La catégorie est exposée dans le JSON sur le fil sous le champ
`category` accompagné du jeu d’indicateurs par variante :

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

Les greffons IDE qui souhaitent afficher un filtre « n’afficher que les
échecs de sûreté mémoire », ou un tableau de bord CI qui souhaite compter
séparément les régressions du domaine arithmétique, branchent sur les
indicateurs de classification plutôt que d’énumérer les noms de
variantes. Les nouvelles catégories sont livrées avec leurs réponses
d’indicateurs pré-décidées dans des tables de paquets de faits de style
`core_metadata`, ce qui signifie que les consommateurs n’ont jamais à
gérer de chemins de repli « catégorie inconnue » — chaque valeur
`FailureCategory` émise par l’environnement d’exécution possède un
paquet de faits complet.

---

## 5. Contre-exemples pour les obligations quantifiées {#5-counterexamples-for-quantified-obligations}

Les affirmations universelles (`forall x in domain. P(x)`) demandent une
attention particulière. Le solveur renvoie un unique `x` qui falsifie
`P` ; le cadre de contre-exemples élabore :

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Les affirmations existentielles (`exists x. P(x)`) signalent
« aucun témoin trouvé dans la profondeur de recherche » avec la
profondeur de recherche utilisée ; l’affirmation peut toujours être
vraie au-delà de cette profondeur — le rapport l’indique explicitement.

---

## 6. Contre-exemples et axiomes de cadre {#6-counterexamples-and-framework-axioms}

Si la preuve utilise un axiome `@framework(id, "citation")` et que la
preuve échoue, le diagnostic énumère la dépendance au cadre :

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Cela aide l’utilisateur à distinguer « il me manque une étape » de
« j’ai cité le mauvais axiome ».

Voir [Axiomes de cadre](./framework-axioms.md).

---

## 7. Lorsque le solveur renvoie `unknown` {#7-when-the-solver-returns-unknown}

Ce n’est pas un contre-exemple : le solveur n’a pas pu décider. Causes
et diagnostics typiques :

| Cause                                   | Mesure d’atténuation                                                   |
|-----------------------------------------|------------------------------------------------------------------------|
| Dépassement de délai (`Timeout`)        | `--timeout 120` (ou stratégie `Thorough`).                             |
| Explosion arithmétique non linéaire     | Basculer vers `--solver portfolio` ou `--mode thorough` ; ou décomposer manuellement. |
| Instanciation de quantificateurs non bornés | Borner le domaine du quantificateur (`forall i in 0..n`), encapsuler les expressions dans des fonctions auxiliaires pures réfléchies afin que l’extraction automatique de motifs produise des têtes non interprétées, ou décomposer manuellement avec des étapes `have`. |
| Prédicat jamais réfléchi                | Vérifier les avertissements de réflexion — une entrée ignorée nomme la feuille. |
| Combinaison de théories à une frontière difficile | Utiliser la stratégie Certified pour mettre les deux backends en course. |

Le diagnostic pour `unknown` est distinct d’un contre-exemple — il
n’affirme PAS que l’affirmation est fausse, seulement que le solveur n’a
pas pu conclure dans un sens ou dans l’autre.

---

## 8. Exploration interactive des contre-exemples {#8-interactive-counterexample-exploration}

`verum verify --interactive` parcourt le projet, dresse la liste des
fichiers présentant des problèmes de vérification et propose une petite
invite dessus :

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

La boucle fonctionne donc par ré-vérification par FICHIER avec un budget
plus long, accompagnée d’un rappel de tactiques. Les sous-commandes
interactives par obligation sur un contre-exemple (`show failed`,
`explain <n>`, `reduce <var>`, `trace`) ne sont pas implémentées.

Implémentation : `verum_cli::commands::verify::execute_interactive`.

---

## 9. Ce que les contre-exemples ne sont PAS {#9-what-counterexamples-are-not}

- **Pas des tests.** Exécuter la fonction sur la valeur du
  contre-exemple peut ou non provoquer un plantage ; le contre-exemple
  est un contre-exemple logique à la *spécification*, pas nécessairement
  un plantage à l’exécution.
- **Pas garantis minimaux.** La minimisation syntaxique ne supprime que
  les variables non référencées, et le delta-debugging par affectation
  ne réduit pas les valeurs scalaires ou de liste individuelles vers zéro
  (toute ré-résolution étant régie par le `--timeout` de l’appelant).
  Pour de grandes obligations, les valeurs rapportées peuvent encore être
  réductibles.
- **Pas une preuve de `P(x)` pour tout autre `x`.** Un contre-exemple
  prouve `¬∀ P`, c’est-à-dire qu’il existe un falsificateur. Il ne dit
  PAS que « presque toutes les entrées falsifient ».
- **Pas stables d’une version de solveur à l’autre.** Différents
  adaptateurs de solveurs peuvent choisir différents modèles pour la
  même requête falsifiable (`sat`) ; le contre-exemple rapporté est celui
  qui est arrivé le premier dans la course du portefeuille.

---

## 10. Extensions {#10-extensions}

- **Delta-debugging au niveau de l’AST** : minimiser le programme, pas
  seulement les entrées, pour isoler la contradiction.
- **Comparaison différentielle de contre-exemples** : lorsqu’une preuve
  se met à échouer, comparer le nouveau contre-exemple avec le dernier
  connu comme valide.
- **Rejeu de contre-exemples** : traiter le contre-exemple comme une
  graine de test par propriétés ; l’injecter dans `verum run` pour
  exercer la machine concrète.
- **Contre-exemples pour les buts riches en quantificateurs** :
  amélioration du rapport de skolémisation afin que les échecs
  « exists x » nomment la borne du quantificateur plutôt qu’une
  constante de Skolem synthétique.
- **Intégration IDE** : contre-exemples en infobulles de survol en
  ligne dans VS Code (voir [LSP](../tooling/lsp.md)).

---

## Voir aussi {#see-also}

- [Routage SMT](./smt-routing.md) — quel backend a produit le verdict
  `sat`.
- [Preuves](./proofs.md) — lorsque vous écrivez une preuve, la tactique
  en échec et son but résiduel sont affichés à la place.
- [Optimisation des performances](./performance.md) — comment profiler
  et accélérer la vérification.
- [Flux de travail CLI](./cli-workflow.md) — les options de
  contre-exemple en contexte.
