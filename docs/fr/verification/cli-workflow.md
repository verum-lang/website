---
sidebar_position: 13
title: "Flux de travail CLI"
description: "Vérifier des contrats Verum, comprendre les échecs de preuve et exploiter les rapports JSON en intégration continue."
locale: "fr"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/fr/docs/verification/cli-workflow"
---

# Flux de travail CLI {#cli-workflow}

Commencez par `verum check` pour repérer les erreurs de syntaxe et de typage. Vérifiez ensuite le contrat avec `verum verify`. L’[exemple](#4-typical-invocations) présente une postcondition satisfaite, une postcondition violée et une division par zéro.

## Démarrage rapide {#quick-start}

Enregistrez ce module autonome pour tester `verum check`, `verum verify` et `verum run --interp` à la suite :

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Aperçu des commandes {#1-command-overview}

Pendant le développement, utilisez `check` et `verify`. Lancez `analyze` pour examiner le projet et `audit` pour revoir les hypothèses. `smt-info` décrit les solveurs disponibles et `smt-stats` lit la télémétrie. Consultez la [référence de la CLI](../tooling/cli.md) pour les autres commandes.

## 2. `verum check` — Contrôler un fichier ou un projet {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Drapeaux {#flags}

Pour un fichier, `--parse-only` s’arrête après l’analyse syntaxique. Utilisez `--script` pour un fichier qui emploie la syntaxe des scripts ou `--workspace` pour un espace de travail. Ces deux options sont incompatibles.

### Codes de sortie {#exit-codes}

Un contrôle réussi renvoie `0`. Une erreur de compilation pendant l’analyse syntaxique ou le typage d’un fichier renvoie `101`. Pour tout autre code non nul, consultez le diagnostic.

## 3. `verum verify` — Vérifier des contrats et des théorèmes {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Avec `FILE`, le vérificateur analyse un seul fichier. Sélectionnez une déclaration avec `--function NAME`. Sans chemin, lancez la commande à la racine du projet. Pour obtenir des rapports distincts, vérifiez chaque fichier séparément avec son propre chemin de sortie.

### Modes de vérification {#mode-flags-layer-1-verificationlevel}

Le mode par défaut est `--mode proof`. `thorough` et `certified` sélectionnent les stratégies correspondantes. Pour un fichier, `cubical` et `dependent` empruntent aussi la voie de la preuve. En mode `runtime`, le projet est contrôlé sans preuve des contrats.

### Choisir une stratégie {#strategy-flags-layer-2-verifystrategy}

`verum verify` refuse `--mode static` et ne propose pas d’option `--strategy`. Pour examiner les demandes `@verify(...)` par déclaration, consultez la [répartition des stratégies](#ladder-dispatch-ladder).

### Sélection du solveur {#solver-selection}

Le choix par défaut est `--solver auto`. Utilisez `--solver capability` pour choisir en fonction des capacités du solveur ou `--solver portfolio` pour demander plusieurs stratégies. Consignez ce choix pour comparer les exécutions.

### Délai et budget {#timeout-and-budget}

`--timeout 60` fixe le délai du solveur en secondes. `--budget 5m` limite la durée d’une vérification de projet. Une requête en cours peut se terminer plus tard. Avec `FILE`, la CLI avertit qu’elle ignore `--budget`.

### Contre-exemples {#counterexamples}

Un résultat `failed` peut contenir le texte d’un modèle dans `counterexample`. Confrontez ses valeurs à la condition violée. L’absence de modèle ou un `timeout` ne suffit pas à établir un [contre-exemple](./counterexamples.md).

### Profilage {#profiling}

`--profile` distingue le temps d’analyse, de préparation des preuves et de vérification. `--profile-obligation` affiche aussi jusqu’à dix des contrôles les plus lents. Les options `--profile-obligation` et `--export PATH` activent chacune le profilage. Ajoutez `--show-cost` pour obtenir des suggestions.

### Export {#export}

`verum verify FILE --export report.json` écrit un rapport de vérification. Utilisez un nouveau chemin à chaque exécution, distinct de celui du fichier source. Une erreur précoce peut laisser un ancien rapport intact.

Le rapport du projet indique le résultat de chaque fichier dans `files[].status`. La stratégie de preuve figure dans `mode`, sauf si `mode` vaut `compare`. Elle figure alors dans `comparison_strategy`. `budget_status` vaut `exhausted` si la limite de temps oblige à omettre un fichier ou une étape de comparaison (`runtime_check`) avec la mention `skipped_budget`. Il vaut `exceeded` si le travail se termine intégralement après le délai. Les deux cas renvoient `105`.

`verum export` et son alias `verum export-proofs` acceptent `typed-ir` et `owl2-fs`. Toute demande de certificat pour Lean, Coq, Agda, Dedukti ou Metamath renvoie `106` avant l’écriture du fichier. Voir l’[export de preuves](./proof-export.md).

### Comparaison et modes interactifs {#comparison-and-interactive-modes}

Pour un projet, `--compare-modes` compare la vérification des preuves au contrôle simple. `--interactive` et `--interactive-tactic` ouvrent la même session interactive. Omettez `FILE` pour ces options.

### Répartition en échelle (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` exécute séparément le répartiteur de stratégies du projet. Dans `theorems[].verdict`, `open` et `timeout` signalent un échec. `dispatch_pending` est un échec pour `thorough` et `certified` et un simple avis sinon. Seul `closed` indique que le répartiteur a clos l’obligation.

Un théorème en attente compte une fois dans `pending_strict` si au moins une stratégie déclarée est `thorough` ou `certified`. Dans `totals`, `dispatch_pending` inclut `pending_strict`. Une valeur positive de `hard_failures` donne le code de sortie `105`. `hard_failures = open + timeout + pending_strict`.

### Vérification incrémentale par cache de clôture (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Pour les projets, `--closure-cache` demande la mise en cache des résultats de théorèmes. `--closure-cache-root PATH` précise aussi le répertoire. Comparez les mêmes [entrées](../tooling/incremental-cache.md) et vérifiez les accès réussis au cache avant de lui attribuer un gain de temps.

### Drapeaux de débogage {#debug-flags}

`--dump-smt DIR` et `--solver-protocol` aident à examiner les requêtes du solveur. `--check-smt-formula FILE` vérifie une formule SMT à part. L’option `--smt-proof-preference` seule ne produit aucun certificat.

La liste des fichiers modifiés obtenue par `--diff` ne garantit pas que la vérification se limite à ces fichiers. Pour isoler un fichier, donnez son chemin.

### Codes de sortie {#exit-codes-1}

Une exécution ordinaire de `verum verify FILE` renvoie `0` en cas de succès. Les erreurs de vérification, dont les obligations violées et les délais dépassés, renvoient `105`. La CLI peut écrire le JSON avant de renvoyer `105`. Les autres erreurs, comme des arguments invalides, peuvent avoir des codes différents.

## 4. Lire trois résultats de vérification {#4-typical-invocations}

Enregistrez ce code dans `sample.vr` dans un nouveau répertoire. Les trois fonctions passent le contrôle de typage. Seule la première satisfait toutes les obligations.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Contrôler l’entrée {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Cette étape détecte les erreurs du code source avant de lancer le vérificateur.

### 4.2 Vérifier la valeur inchangée {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Attendez-vous à `0` et à un seul résultat avec `unchanged` dans `function` et `proved` dans `status`. Le corps renvoie exactement la valeur promise.

### 4.3 Réfuter la postcondition {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Pour `broken`, attendez-vous à `105` et `failed`. Le corps renvoie toujours `x`. Tout modèle où `result = x` contredit l’inégalité stricte. Vérifiez cette relation sans imposer un entier particulier.

### 4.4 Localiser une erreur dans le corps {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Pour `quotient`, attendez-vous à `105` et `failed`. Même sans postcondition explicite, la division doit être sûre. Le modèle donne `b = 0`. Choisissez entre une précondition imposant un diviseur non nul et un traitement du zéro dans le corps.

Ces champs proviennent de `results[0]` dans `quotient.json`. Le modèle est fourni sous forme de texte et sa présentation peut varier.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Contrôler une modification en CI {#4-5-migration-audit}

Vérifiez l’original et une copie dont une seule condition a changé. L’original doit réussir, la déclaration modifiée doit échouer comme prévu et tous les autres résultats doivent rester identiques. Une erreur de syntaxe, un délai dépassé ou un échec sans rapport invalide ce test.

## 5. `verum analyze` — suite d'analyses statiques {#5-verum-analyze-static-analysis-suite}

Examinez l’échappement des références avec `--escape`, l’usage des contextes avec `--context` et la couverture des raffinements avec `--refinement`. `--all` demande les trois analyses.

## 6. `verum smt-stats` — Statistiques du solveur {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` lit les statistiques enregistrées du solveur. Sauvegardez-les avant `--reset`. Le récapitulatif d’une session peut couvrir plusieurs fichiers.

## 7. `verum smt-info` — diagnostics du moteur {#7-verum-smt-info-backend-diagnostics}

Si les mêmes entrées donnent des résultats différents en local et en CI, comparez les sorties de `verum smt-info --json` dans les deux environnements.

## 8. `verum audit` — énumération de la frontière de confiance {#8-verum-audit-trusted-boundary-enumeration}

Utilisez `verum audit --proof-honesty` pour examiner la qualité des preuves et `--framework-axioms` pour revoir les hypothèses. Choisissez `--format json` pour automatiser la lecture de l’audit.

## 9. Référence du fichier de configuration {#9-configuration-file-reference}

Dans le fichier `verum.toml` du projet, définissez un budget de temps par défaut et remplacez-le au besoin dans un profil nommé.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Sélectionnez ce profil de projet avec `verum verify --verify-profile release`. Une valeur explicite de `--budget` est prioritaire.

## 10. Interopérabilité {#10-interoperability}

### 10.1 Contrat des codes de sortie {#10-1-exit-code-contract}

En CI, vérifiez le code de sortie du processus, puis recherchez chaque déclaration attendue dans `results[].function`. Lisez `status` et, s’il existe, `diagnostic`. Rejetez les résultats manquants ou en double.

Comptez séparément `proved` et `tactic_checked`. `no_obligations` indique qu’il n’y avait rien à prouver. `assumed`, `admitted`, `skipped` et `timeout` ne démontrent pas qu’une preuve est achevée.

Pour un théorème, `function` peut contenir `theorem workspace_window_fits`. Conservez le préfixe lors de la comparaison des noms. Pour un test négatif, vérifiez aussi les valeurs attendues dans `counterexample`.

Le total `failed` regroupe trois résultats. Consultez `results[].status` pour chaque déclaration. Une ligne `failed` peut contenir un contre-exemple. Avec `interrupted`, la vérification s’est interrompue. Avec `inconclusive`, elle n’a pas permis de conclure. Dans les deux cas, la question reste ouverte.

### 10.2 Lire le format JSON approprié {#10-2-json-schema-stability}

`verify FILE --export PATH` fournit `results` et des compteurs agrégés. `verify --ladder --ladder-format json` fournit `theorems` et `totals`. `audit --format json` a son propre format. `verum verify` n’a pas d’option générale `--json`.

### 10.3 LSP et Studio {#10-3-lsp}

`--lsp-mode` ou `VERUM_LSP_MODE` produit un diagnostic JSON par ligne. `--export` et les codes de sortie habituels restent actifs. Pour un projet, `--mode runtime` sans comparaison produit du texte brut et ignore `--budget` et `--export`.

[Studio](../tooling/studio.md) utilise `verum-source-replay` pour vérifier une preuve individuelle. Consignez la déclaration et le profil choisis avec le rapport distinct de la CLI.

## 11. Tableau de dépannage rapide {#11-troubleshooting-quick-table}

| Symptôme | Action |
| --- | --- |
| Rapport absent | Vérifiez le répertoire de destination, les diagnostics du fichier source et le mode LSP. |
| Succès inattendu | Vérifiez le nom de la déclaration, la présence de `no_obligations` et si la liste des résultats est vide. |
| Vérification lente | Utilisez `--profile-obligation` pour distinguer le temps du solveur de l’analyse et de la préparation. |
| Certificat absent | Consultez le format demandé et le diagnostic du code `106`. |

## 12. Voir aussi {#12-see-also}

- [Vérification graduelle](./gradual-verification.md)
- [Noyau de confiance](./trusted-kernel.md)
- [Routage SMT](./smt-routing.md)
- [Contre-exemples](./counterexamples.md)
- [Outillage → CLI](../tooling/cli.md)
