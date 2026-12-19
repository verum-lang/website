---
sidebar_position: 8
title: Contre-exemples
description: "Documentation Verum : Contre-exemples."
locale: "fr"
canonicalId: "verification/counterexamples"
canonicalSha256: "e4fa6f27de5470d3"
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

## 1. Quand un contre-exemple est émis {#1-when-a-counterexample-is-emitted}

Chacune de ces stratégies produit des contre-exemples en cas d’échec :

| Stratégie    | Émet un contre-exemple en cas d’échec ?                                 |
|--------------|--------------------------------------------------------------------------|
| `Runtime`    | Non — l’assertion à l’exécution panique directement avec la valeur fautive. |
| `Static`     | Oui — erreur de compilation avec contre-exemple.                         |
| `Formal`     | Oui — erreur de compilation avec contre-exemple.                         |
| `Fast`       | Oui — mais la minimisation est ignorée (pour garder des temps de compilation bas). |
| `Thorough`   | Oui — avec minimisation et passe de réduction d’hypothèses.              |
| `Certified`  | Oui — avec minimisation et une note indiquant quels backends ont concordé. |
| `Synthesize` | Le synthétiseur ne renvoie aucun candidat ; le « contre-exemple » est une classe d’entrées pour laquelle aucun corps sous forme close n’existe. |

Les obligations qui renvoient `unknown` (le solveur a dépassé le délai
imparti ou atteint sa limite de ressources) ne produisent PAS de
contre-exemples — le solveur n’a pas pu décider, donc aucune instance
fautive n’a été construite. Un résultat `unknown` est signalé séparément
par un diagnostic qui le distingue de `sat`.

---

## 2. Anatomie d’un contre-exemple {#2-anatomy-of-a-counterexample}

Un contre-exemple complet (avec `--counterexample=full`) contient :

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

Les quatre champs (affectations de variables libres, contradiction,
chaîne de provenance source, corrections suggérées) sont produits dans
l’ordre par des étapes distinctes du pipeline ; voir §4 pour le chemin
d’implémentation.

---

## 3. Modes {#3-modes}

### 3.1 `none` {#3-1-none}

Supprime l’affichage du contre-exemple ; émet tout de même l’erreur. À
utiliser dans les pipelines CI où les artefacts sont collectés
séparément.

### 3.2 `minimal` (par défaut dans `Fast`) {#3-2-minimal-default-in-fast}

Uniquement les affectations de variables libres. Une ou deux lignes par
variable :

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard` (par défaut dans `Static`, `Formal`) {#3-3-standard-default-in-static-formal}

Affectations de variables libres + un énoncé de contradiction sur une
ligne. Pas de chaîne source, pas de suggestions de correction.

### 3.4 `full` (par défaut dans `Thorough`, `Certified`) {#3-4-full-default-in-thorough-certified}

Les quatre champs tels qu’illustrés au §2.

### 3.5 `json` {#3-5-json}

Lisible par machine. La forme est stable d’une version à l’autre
(versionnée par schéma). Utile pour les intégrations IDE et les tableaux
de bord CI.

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. Pipeline d’extraction {#4-extraction-pipeline}

Un contre-exemple est construit en trois étapes. Tout ce qui figure dans
cette section réside dans `verum_smt::counterexample`.

### 4.1 Étapes 1 et 2 — Extraction de modèle et nommage {#4-1-steps-1-and-2-model-extraction-and-naming}

Lorsque la couche SMT renvoie `sat`, `CounterExampleExtractor::new`
prend le modèle du solveur et `extract(var_names, constraint)` le
parcourt une seule fois, en conservant les constantes dont le nom de
déclaration correspond à l’une des variables demandées et en
convertissant chaque interprétation en une `CounterExampleValue` (`Int`,
`Bool`, `Float`, `Text`, tableaux).

L’extraction et le nommage constituent la MÊME passe, et non deux :
`extract_value` trouve une constante PAR SON NOM VERUM dans les
déclarations du modèle, il n’y a donc pas d’étape brute distincte à
retraduire ensuite.

Implémentation : `verum_smt::counterexample::CounterExampleExtractor` —
`new(&model)` puis `extract(&var_names, constraint)`.

### 4.2 Étape 3 — La ligne de contradiction {#4-2-step-3-the-contradiction-line}

`CounterExample::new` dérive sa `description` des affectations et de la
contrainte violée : une table d’affectations vide donne
`Constraint '<c>' is always false`, sinon la description énumère les
paires `name = value` dans l’ordre trié à côté de la contrainte.

Il s’agit d’une étape de mise en forme sur le modèle, et non d’une
interprétation abstraite du but.

Implémentation : `CounterExample::new` (sa méthode privée
`generate_description`) ; restituée à l’utilisateur par
`CounterExample::format_with_suggestions`.

### 4.4 Étape 4 — Minimisation {#4-4-stage-4-minimization}

Verum applique la minimisation en deux phases — l’une pure, l’autre
appuyée sur le solveur :

**Phase 4a : minimisation syntaxique** (toujours appliquée). Passe pure
sans appel de retour qui supprime toute affectation dont le nom de
variable n’apparaît pas dans la chaîne de la contrainte violée. Les
solveurs SMT rapportent fréquemment des constantes de prédicats
auxiliaires que l’utilisateur n’a jamais écrites ; la passe syntaxique
les retire afin que le contre-exemple ne mentionne que les variables
dont dépend réellement la violation.

Correspondance aux frontières de mots : `x` n’est conservé que lorsque
la contrainte contient `x` en tant que jeton d’identifiant entier — une
correspondance de sous-chaîne dans `xyz` ne compte PAS. Cela rend
l’élagueur conservateur vis-à-vis des faux négatifs (les faux positifs
coûtent peu — on conserve une variable inutilisée ; les faux négatifs
sont des bogues — on masquerait une variable pertinente).

**Phase 4b : minimisation par delta-debugging**
(`CounterExampleMinimizer::minimize`, accessible via
`CounterExampleAnalyzer::minimize`). Elle prend un prédicat `is_failing`
fourni par l’appelant et retire les affectations une par une, en ne
conservant une variable que lorsque sa suppression empêche l’obligation
d’échouer. C’est dans le prédicat qu’a lieu une nouvelle résolution, de
sorte que le coût revient à l’appelant plutôt qu’à cette passe.

Composition du pipeline : `extract → minimize_syntactic → minimize`. La
passe syntaxique réduit le domaine d’entrée pour la passe de
delta-debugging ; un appelant qui ne fournit aucun prédicat n’exécute
que la passe syntaxique (aucun coût de ré-résolution).

Les réductions se font par AFFECTATION (retirer une variable et
retester). Le rétrécissement de valeur à l’intérieur d’une variable —
recherche dichotomique d’un entier vers zéro, réduction d’une `List<T>`
élément par élément — n’est pas implémenté, et il n’y a pas non plus de
délai d’expiration sur cette passe.

### 4.5 Étape 4 — Suggestions {#4-5-step-4-suggestions}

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

### 4.6 Classification des catégories d’échec {#4-6-failure-category-classification}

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
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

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
| Explosion arithmétique non linéaire     | Basculer vers un adaptateur plus puissant via `--solver smt-backend` ; ou décomposer manuellement. |
| Instanciation de quantificateurs non bornés | Ajouter `@trigger` pour aider le solveur à choisir des motifs.     |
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
plus long, accompagnée d’un rappel de tactiques. Les commandes par
obligation sur un contre-exemple — `show failed`, `explain <n>`,
`reduce <var>`, `trace` — ne sont pas implémentées ; une révision
antérieure de cette page les documentait comme si elles l’étaient.

Implémentation : `verum_cli::commands::verify::execute_interactive`.

---

## 9. Ce que les contre-exemples ne sont PAS {#9-what-counterexamples-are-not}

- **Pas des tests.** Exécuter la fonction sur la valeur du
  contre-exemple peut ou non provoquer un plantage ; le contre-exemple
  est un contre-exemple logique à la *spécification*, pas nécessairement
  un plantage à l’exécution.
- **Pas garantis minimaux.** La minimisation est bornée (30 s par
  défaut). Pour de grandes obligations, l’instance rapportée peut encore
  être réductible.
- **Pas une preuve de `P(x)` pour tout autre `x`.** Un contre-exemple
  prouve `¬∀ P`, c’est-à-dire qu’il existe un falsificateur. Il ne dit
  PAS que « presque toutes les entrées falsifient ».
- **Pas stables d’une version de solveur à l’autre.** Différents
  adaptateurs de solveurs peuvent choisir différents modèles pour la
  même requête insatisfiable (ici satisfiable sur le but nié) ; le
  contre-exemple rapporté est celui qui est arrivé le premier dans la
  course du portefeuille.

---

## 10. Extensions {#10-extensions}

- **Delta-debugging au niveau de l’AST** : minimiser le programme, pas
  seulement les entrées, pour isoler la contradiction.
- **Comparaison différentielle de contre-exemples** : lorsqu’une preuve
  se met à échouer, comparer le nouveau contre-exemple avec le dernier
  connu comme valide.
- **Rejeu de contre-exemples** : traiter le contre-exemple comme une
  graine de test par propriétés ; l’injecter dans `cargo run` /
  `verum run` pour exercer la machine concrète.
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
