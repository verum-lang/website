---
sidebar_position: 1
title: Tutoriels
description: Réalisations guidées en plusieurs étapes. Passez de zéro à un programme fonctionnel.
slug: "/fr/docs/tutorials"
locale: "fr"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Tutoriels {#tutorials}

Des réalisations plus longues, étape par étape. Chaque tutoriel produit un
programme exécutable et enseigne une tranche cohérente du langage. Ils sont
conçus pour être lus **dans n’importe quel ordre** — chacun liste ses prérequis
et couvre bien un domaine conceptuel.

**Prérequis pour tous les tutoriels** :
[Installation](/fr/docs/getting-started/installation) et
[Tour d’horizon du langage](/fr/docs/getting-started/tour).

Vous cherchez de courts extraits orientés tâches ?
Consultez les **[Recettes (Cookbook)](/fr/docs/cookbook)**.

## Démarrage rapide {#quick-start}

Vérifiez votre chaîne d’outils avec un programme de 15 lignes avant de commencer l’un des parcours ci-dessous :

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Choisir un parcours {#picking-a-track}

| Si vous voulez apprendre…                                             | Commencez par                                                         |
|-----------------------------------------------------------------------|-----------------------------------------------------------------------|
| Le langage de bout en bout via un petit projet                             | **[Outil CLI typé](/fr/docs/tutorials/cli-tool)**                        |
| Les tests unitaires, `@test_case`, les tests par propriétés et les benches | **[Guide pratique des tests](/fr/docs/tutorials/testing-walkthrough)**   |
| Les types de raffinement et la vérification formelle                       | **[Types de raffinement](/fr/docs/tutorials/refinement-types)**          |
| Le filtrage par motif, `match`, motifs actifs                         | **[Filtrage par motif](/fr/docs/tutorials/pattern-matching)**              |
| Les protocoles et la programmation générique par traits               | **[Protocoles](/fr/docs/tutorials/protocols)**                            |
| L’injection de contextes (DI)                                         | **[Système de contextes](/fr/docs/tutorials/context-system)**                  |
| Le runtime asynchrone, nursery, select                                | **[Pipeline asynchrone](/fr/docs/tutorials/async-pipeline)**                  |
| Le modèle mémoire et le système de références à trois niveaux         | **[Sûreté mémoire](/fr/docs/tutorials/memory-safety)**                    |
| La construction d’un programme non trivial (analyseur, ML)            | **[Analyseur](/fr/docs/tutorials/parser)** / **[Petit réseau de neurones](/fr/docs/tutorials/small-nn)** |

## Pour les débutants {#for-beginners}

### [Construire un outil CLI typé](/fr/docs/tutorials/cli-tool) — 30 min {#build-a-typed-cli-tool-30-min}

Construisez `wordcount`, un compteur de lignes, de mots et d’octets en ligne
de commande avec des options, des formats de sortie texte/JSON/CSV, des tests
unitaires et un benchmark.

- **Enseigne** : `Result`, propagation d’erreurs `?`, arguments de ligne de
  commande (`core.base.env`), E/S sur fichiers (`core.io.fs`, `Path`), chaînes
  de formatage, tests unitaires dans `tests/` et `@bench`.
- **Prérequis** : aucun.
- **Voir aussi** : [cookbook/cli-tool](/fr/docs/cookbook/cli-tool),
  [cookbook/file-io](/fr/docs/cookbook/file-io),
  [language/error-handling](/fr/docs/language/error-handling).

### [Guide pratique des tests](/fr/docs/tutorials/testing-walkthrough) — 30 min {#testing-walkthrough-30-min}

Construisez une petite bibliothèque d’utilitaires textuels et faites grandir
sa suite d’un simple `@test` jusqu’aux tableaux `@test_case`, à la réduction
et au verrouillage de régressions `@property`, aux formats CI et aux
références `@bench`.

- **Enseigne** : `@test`, `@test_case`, `@property`, réduction intégrée,
  `pbt-regressions.json`, `--interp` vs `--aot`, sorties JUnit / SARIF / TAP
  et références `verum bench`.
- **Prérequis** : aucun.
- **Voir aussi** : [tooling/testing](/fr/docs/tooling/testing),
  [tooling/property-testing](/fr/docs/tooling/property-testing),
  [guides/testing-best-practices](/fr/docs/guides/testing-best-practices).

### [Filtrage par motif](/fr/docs/tutorials/pattern-matching) — 30 min {#pattern-matching-30-min}

Parcourez chaque forme de filtrage par motif en écrivant un mini interpréteur
Scheme : analyse lexicale, syntaxique et évaluation.

- **Enseigne** : `match`, motifs d’enregistrements, déstructuration de variantes,
  gardes (`if` / `where`), motifs `or` et `and`, tests de type `is`.
- **Prérequis** : aucun.
- **Voir aussi** : [language/patterns](/fr/docs/language/patterns),
  [language/active-patterns](/fr/docs/language/active-patterns),
  [language/destructuring](/fr/docs/language/destructuring).

## Pour la théorie des types {#for-type-theory}

### [Types de raffinement](/fr/docs/tutorials/refinement-types) — 45 min {#refinement-types-45-min}

Implémentez un tampon circulaire dont les invariants — non vide, borné, trié —
sont vérifiés par le solveur SMT à la compilation, et non à l’exécution.

- **Enseigne** : `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  `invariant` / `decreases` sur les boucles.
- **Prérequis** : familiarité de base avec `match`.
- **Voir aussi** : [language/refinement-types](/fr/docs/language/refinement-types),
  [verification/smt-routing](/fr/docs/verification/smt-routing),
  [cookbook/refinements](/fr/docs/cookbook/refinements).

### [Protocoles](/fr/docs/tutorials/protocols) — 45 min {#protocols-45-min}

Construisez un petit framework de sérialisation : définissez un protocole
`Serialize`, implémentez-le pour les types de base, dérivez-le pour les types
utilisateur.

- **Enseigne** : `type X is protocol { ... }`, `implement ... for ...`,
  types associés, bornes génériques, extension de protocole via `extends`,
  `@derive`.
- **Prérequis** : génériques.
- **Voir aussi** : [language/protocols](/fr/docs/language/protocols),
  [language/generics](/fr/docs/language/generics),
  [cookbook/write-a-derive](/fr/docs/cookbook/write-a-derive).

## Pour les applications {#for-applications}

### [Construire un service HTTP vérifié](/fr/docs/tutorials/http-service) — 60 min {#build-a-verified-http-service-60-min}

Un mini raccourcisseur d’URL avec des routes typées par raffinement, du stockage
injecté par contexte et de la concurrence structurée.

- **Enseigne** : routage, raffinements, `nursery`, travailleurs bornés par
  `Semaphore`, tests avec simulations fournies, `@verify(formal)` avec
  invariants de boucle.
- **Prérequis** : tutoriel CLI (pour la structure du projet).
- **Voir aussi** : [cookbook/http-server](/fr/docs/cookbook/http-server),
  [language/async-concurrency](/fr/docs/language/async-concurrency).

### [Construire un service HTTP/3 vérifié](/fr/docs/tutorials/h3-service) — 75 min {#build-a-verified-http-3-service-75-min}

Construisez `tickr`, un service HTTP/3 de streaming d’événements sur QUIC et
TLS 1.3 avec des sujets typés par raffinement et une diffusion bornée par
`nursery`.

- **Enseigne** : configuration de certificats TLS 1.3, `H3Server`, écouteurs
  QUIC, sujets d’abonnement typés par raffinement, streaming Server-Sent
  Events et observabilité.
- **Prérequis** : tutoriel de service HTTP ou recette de serveur HTTP/3.
- **Voir aussi** : [cookbook/h3-server](/fr/docs/cookbook/h3-server),
  [cookbook/refinements](/fr/docs/cookbook/refinements).

### [Système de contextes](/fr/docs/tutorials/context-system) — 30 min {#context-system-30-min}

Prenez une fonction existante et refactorisez-la progressivement d’un état global
implicite vers du `using [...]` entièrement explicite.

- **Enseigne** : `context`, `provide`, contextes conditionnels
  (`if cfg.feature`), contextes nommés/aliasés, contextes négatifs pour les
  preuves de pureté.
- **Prérequis** : tutoriel CLI.
- **Voir aussi** : [language/context-system](/fr/docs/language/context-system),
  [`stdlib/context`](/fr/docs/stdlib/context).

## Pour les bibliothèques {#for-libraries}

### [Écrire un analyseur syntaxique à partir de zéro](/fr/docs/tutorials/parser) — 45 min {#write-a-parser-from-scratch-45-min}

Analyse syntaxique par combinateurs pour un petit DSL arithmétique.

- **Enseigne** : types de fonctions, succès/échec basé sur `Maybe`,
  composition de combinateurs, AST récursif avec `Heap<T>`, tests par
  propriétés.
- **Prérequis** : génériques, motifs.
- **Voir aussi** : [cookbook/regex](/fr/docs/cookbook/regex),
  [language/functions](/fr/docs/language/functions).

## Pour les systèmes {#for-systems}

### [Une structure de données vérifiée](/fr/docs/tutorials/verified-data-structure) — 60 min {#a-verified-data-structure-60-min}

Implémentez une liste triée et prouvez l’invariant de tri avec
`@verify(formal)`.

- **Enseigne** : réflexion des raffinements, invariants, prédicats réfléchis,
  invariants de boucle, `decreases` pour la terminaison.
- **Prérequis** : tutoriel sur les types de raffinement.
- **Voir aussi** : [language/refinement-types](/fr/docs/language/refinement-types),
  [language/proof-dsl](/fr/docs/language/proof-dsl),
  [cookbook/calc-proofs](/fr/docs/cookbook/calc-proofs).

### [Sûreté mémoire](/fr/docs/tutorials/memory-safety) — 45 min {#memory-safety-45-min}

Construisez une structure de données autoréférentielle (une liste doublement
chaînée) trois fois : avec `&T` (Niveau 0 par défaut), avec `&checked T` là où
l’analyse d’échappement l’admet, et avec `&unsafe T` où vous rédigez vous-même
l’obligation de preuve.

- **Enseigne** : le modèle de références à trois niveaux, CBGR (références
  générationnelles à capacités), étiquettes de génération, `ThinRef` / `FatRef`,
  mutabilité intérieure sûre via `Cell` / `RefCell`, analyse d’échappement,
  quand le Niveau 1 est automatique.
- **Prérequis** : aucun (mais la partie sur la propriété est dense).
- **Voir aussi** : [language/memory-model](/fr/docs/language/memory-model),
  [language/references](/fr/docs/language/references),
  [language/cbgr](/fr/docs/language/cbgr),
  [cookbook/arenas](/fr/docs/cookbook/arenas).

## Pour la concurrence {#for-concurrency}

### [Un pipeline asynchrone avec contre-pression](/fr/docs/tutorials/async-pipeline) — 55 min {#an-async-pipeline-with-backpressure-55-min}

Fan-out/fan-in avec des canaux bornés, logique de nouvelle tentative et arrêt
gracieux sur réception d’un signal d’interruption.

- **Enseigne** : canaux, `select`, `Semaphore`, motif superviseur, gestion des
  signaux, contrats d’étapes typés par raffinement, annulation structurée,
  gestionnaires de délai d’expiration sur `nursery`.
- **Prérequis** : tutoriel sur le système de contextes.
- **Voir aussi** : [language/async-concurrency](/fr/docs/language/async-concurrency),
  [cookbook/channels](/fr/docs/cookbook/channels),
  [cookbook/scheduler](/fr/docs/cookbook/scheduler),
  [cookbook/resilience](/fr/docs/cookbook/resilience).

## Pour le ML / calcul numérique {#for-ml-numerics}

### [Entraîner un petit réseau de neurones](/fr/docs/tutorials/small-nn) — 45 min {#train-a-small-neural-net-45-min}

Classifieur MNIST utilisant `math.nn` avec différentiation automatique.

- **Enseigne** : tenseurs, formes statiques, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, boucle d’entraînement, vérification de formes via des
  types dépendants.
- **Prérequis** : les types de raffinement sont utiles mais pas obligatoires.
- **Voir aussi** : [`stdlib/math`](/fr/docs/stdlib/math),
  [cookbook/shape-safe](/fr/docs/cookbook/shape-safe).

## Et après les tutoriels ? {#what-s-next-after-tutorials}

- **[Recettes (Cookbook)](/fr/docs/cookbook)** — recettes courtes et ciblées
  pour les tâches courantes.
- **[Référence du langage](/fr/docs/language/overview)** — descriptions
  normatives de chaque fonctionnalité.
- **[Bibliothèque standard](/fr/docs/stdlib/overview)** — le catalogue complet
  des API.
- **[Architecture](/fr/docs/architecture/overview)** — comment s’articulent le
  compilateur, VBC (Verum Bytecode), les niveaux d’exécution et les backends SMT.
