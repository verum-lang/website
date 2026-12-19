---
sidebar_position: 14
title: Moteur de lint
description: "Documentation Verum : Moteur de lint."
locale: "fr"
canonicalId: "architecture/lint-engine"
canonicalSha256: "a802c703a0a19b4f"
slug: "/fr/docs/architecture/lint-engine"
---

# Architecture du moteur de lint {#lint-engine-architecture}

`verum lint` embarque **deux moteurs coopératifs** dans le même binaire,
tous deux invoqués depuis `commands::lint::lint_file` :

1. **Moteur d'analyse textuelle** — rapide, basé sur les lignes, peu coûteux.
   Détecte la classe des « rust-ismes » (`Box::new`, `Vec`, `String`, …) et
   toute règle dont la preuve est un motif regex. Implémenté en ligne dans le
   module `lint`.
2. **Moteur AST** — analyse le fichier via `verum_lexer` + `verum_parser`,
   parcourt le `Module` résultant avec le trait de production
   `verum_ast::Visitor`. Utilisé par toute règle nécessitant une connaissance
   structurelle : prédicats de raffinement, listes d'attributs, clauses
   `using [...]`, chemins `mount`, signatures de types. Implémenté dans le
   module `lint_engine`.

Les moteurs sont orthogonaux — les règles d'analyse textuelle n'ont pas
d'AST, les règles AST n'ont pas de vue textuelle. Chacun s'exécute
indépendamment par fichier et fusionne les diagnostics dans un unique
`Vec<LintIssue>` filtré par `LintConfig::effective_level`.

## Pourquoi deux moteurs {#why-two-engines}

L'analyse textuelle excelle pour :

- la correspondance de motifs par expression régulière (`\.unwrap\(\)`),
- la vitesse (aucune analyse syntaxique — passe unique, basée sur les lignes),
- le fonctionnement sur des fichiers qui ne sont pas encore syntaxiquement
  valides (état IDE en cours d'édition).

L'analyse AST excelle pour :

- l'introspection d'attributs (`@verify` est-il présent ? `@hot` est-il présent ?),
- l'inspection de forme de type (`TypeKind::Refined { predicate, .. }`),
- la connaissance de la *portée de liaison* d'un nom (importations utilisées vs
  inutilisées, détection de masquage, résolution de `it` dans les prédicats de
  raffinement),
- l'immunité aux faux positifs (un `TODO` dans un littéral chaîne n'est *pas*
  un commentaire TODO dans l'AST).

Un moteur unifié faisant les deux à pleine puissance devrait soit reconstruire
un scanner textuel tolérant au parseur (le choix de clippy — et clippy vit à
l'intérieur de rustc), soit perdre la résilience de l'analyse textuelle. La
séparation en deux moteurs de Verum conserve le meilleur de chacun.

## L'interface des passes de lint {#the-lint-pass-interface}

Chaque règle AST est une *passe*. Une passe est une petite unité qui expose
cinq informations sur elle-même ainsi qu'un unique point d'entrée qui
l'exécute :

| Élément         | Rôle |
|-----------------|------|
| `name`          | Identifiant stable référencé par la configuration `[lint]`. |
| `description`   | Résumé d'une ligne destiné à l'utilisateur affiché par `verum lint --explain`. |
| `default_level` | La sévérité émise par la passe lorsque l'utilisateur ne l'a pas surchargée. |
| `category`      | Catégorie utilisée par les préréglages (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Exécute la passe sur un contexte par fichier et renvoie ses résultats bruts. |

L'ensemble des passes est un **registre statique** : le moteur embarque toutes
les passes disponibles à la compilation et il n'y a aucun chargeur de plugins.
Ajouter une règle revient à ajouter une entrée au registre et un descripteur à
la table des règles — sans script de build ni macro d'enregistrement.

Les passes sont typiquement sans état — l'état par appel réside dans un
visiteur neuf que la passe construit à l'intérieur de `check`. Le visiteur est
le visiteur AST de production exporté par `verum_ast` ; le moteur de lint ne
maintient pas de parcours parallèle. Les nouvelles passes ne surchargent que
les méthodes de visite pertinentes pour leur objectif ; chaque autre nœud se
parcourt lui-même par défaut.

## Le contexte de lint {#the-lint-context}

Chaque passe reçoit un contexte par fichier comportant trois champs :

| Champ    | Rôle |
|----------|------|
| `file`   | Le chemin vérifié, utilisé pour localiser le diagnostic. |
| `source` | Le texte source d'origine, utilisé par les passes nécessitant des recherches au niveau des octets. |
| `module` | L'AST déjà analysé. |

Les passes voient toujours le module **déjà analysé** — les E/S fichier et
l'analyse syntaxique n'ont lieu qu'une fois par fichier, et non une fois par
passe. Ajouter de nouvelles passes est pratiquement gratuit.

## Span → (ligne, colonne) {#span-line-column}

Les spans Verum sont des intervalles d'octets. Les diagnostics de lint ont
besoin de `(ligne, colonne)` pour les éditeurs ; le moteur fournit donc un
assistant qui parcourt la source une fois par appel (linéaire en la taille du
fichier). Pour la cardinalité typique du lint — quelques dizaines de problèmes
par fichier — ce coût est négligeable.

## Intégration des moteurs {#engine-integration}

`lint_file` exécute les deux moteurs en séquence :

1. **Lire** le fichier une seule fois.
2. **Les règles d'analyse textuelle** s'exécutent sur le texte brut, à l'aide
   d'un descripteur léger basé sur les lignes produit par une passe unique sur
   la source. Cette étape tolère les erreurs syntaxiques et s'exécute toujours.
3. **Les passes AST** ne s'exécutent que si le fichier est analysé sans erreur.
   Le module analysé est partagé entre toutes les passes via le contexte de lint.
4. **Agréger** la liste des problèmes résultante et la renvoyer à l'appelant.

Si l'analyse syntaxique échoue, les passes AST ne se déclenchent tout
simplement pas — les résultats de l'analyse textuelle sont tout de même
signalés. Cela confère au linter la même robustesse qu'un IDE attend d'un
fichier à moitié saisi.

## Résolution de sévérité {#severity-resolution}

Les deux moteurs émettent les problèmes au niveau *par défaut* de chaque règle.
Le filtrage s'effectue **après** la collecte : pour chaque problème brut, le
niveau effectif est calculé en parcourant la pile de précédence et soit le
problème est émis au niveau résolu, soit il est ignoré lorsque la règle est
désactivée par configuration.

La pile de précédence est documentée dans
[configuration du lint → pile de précédence](/fr/docs/reference/lint-configuration#precedence-stack) :
`severity_map` → preset → disabled / denied / allowed / warned → default.

## Leçons empruntées {#lessons-borrowed}

| Source | Ce que nous avons repris |
|--------|--------------|
| **rustc / clippy** (LateLintPass) | L'idiome « la passe parcourt l'AST » et le motif du visiteur qui parcourt par défaut. Nous divergeons par l'absence d'équivalent MIR — chaque passe opère en une seule étape sur l'AST. |
| **scalafix** (découverte de règles) | Modèle de registre statique plutôt qu'un chargeur de plugins. Ajouter une règle = ajouter à la tranche ; pas de script de build, pas de macro d'enregistrement. |
| **biome / oxc** (JS/TS) | Agrégation des résultats — les passes émettent à l'état brut, le moteur filtre par sévérité en aval. Cohérent avec notre court-circuit `LintLevel::Off`. |
| **golangci-lint** | L'idée d'*exécuter plusieurs linters avec un état de fichier partagé*. Notre séparation en deux moteurs reprend ce principe ; chaque passe partage le `Module` analysé plutôt que de réanalyser par règle. |

## Ajouter une nouvelle règle {#adding-a-new-rule}

1. Ajoutez une structure avec une implémentation `LintPass` dans le module
   `lint_engine`.
2. Ajoutez une entrée `LintRule { name, level, description, category }` dans la
   constante `LINT_RULES` de `lint.rs` afin que `--list-rules`, `--explain` et
   `--validate-config` la voient.
3. Ajoutez la structure à la tranche `PASSES` dans `lint_engine::passes()`.
4. Documentez-la sous [règles de lint → catégorie](/fr/docs/reference/lint-rules).

C'est tout — aucun autre fichier n'est modifié. La CLI, les formateurs JSON /
GitHub Actions, la plomberie `severity-map` / preset / `--validate-config`
s'activent automatiquement.

## Règles AST définies par l'utilisateur {#user-authored-ast-rules}

Les passes intégrées ne sont pas le seul moyen d'ajouter des règles de lint
structurelles — `[[lint.custom]]` accepte un bloc `[lint.custom.ast_match]` qui
décrit une forme AST de manière déclarative. `CustomAstRulesPass` lit chaque
règle utilisateur depuis la `LintConfig` chargée et exécute un minuscule
`Visitor` sur le module analysé par fichier.

Pourquoi une seule passe pour *toutes* les règles AST utilisateur plutôt qu'une
passe par règle :

- Les noms des règles utilisateur résident dans `LintConfig`, et non dans le
  registre statique `PASSES` — elles sont découvertes à l'exécution, non à la
  compilation.
- Le motif de correspondance de chaque règle utilisateur appartient à l'une des
  quatre formes fixes — il n'y a aucune logique fournie par l'utilisateur,
  uniquement des données. Une seule passe et un seul `match` sur `spec.kind`
  les couvrent donc toutes.
- Un seul visiteur par fichier, regroupant toutes les règles, garantit que l'AST
  n'est parcouru qu'une seule fois quel que soit le nombre de règles utilisateur
  définies.

Les règles AST utilisateur prennent en charge exactement quatre valeurs de
`kind`, chacune correspondant à une forme AST bien définie :

| `kind`         | Correspond à |
|----------------|-----------------|
| `method_call`  | Expressions d'appel de méthode (`receiver.name(args)`). |
| `call`         | Expressions d'appel de fonction. |
| `attribute`    | Attributs attachés aux éléments de niveau module. |
| `unsafe_block` | Blocs d'expression `unsafe { ... }`. |

Les règles utilisateur sont des données, pas du code : le comparateur est l'une
des quatre formes ci-dessus et le moteur répartit uniquement selon le champ
`kind`. Chaque diagnostic de règle utilisateur est étiqueté avec le `name`
configuré de la règle, automatiquement repris par chaque formateur en aval.

Les règles utilisateur bénéficient gratuitement de toutes les fonctionnalités en
aval : `[lint.severity]`, surcharges par fichier, attributs `@allow(...)`,
filtrage `--severity`, `--format sarif|tap|json|github-actions`.

## Contrat de performance {#performance-contract}

Le linter possède trois modèles de coût distincts, chacun verrouillé par des
tests afin qu'une régression future fasse échouer la CI plutôt que de passer
inaperçue en revue :

| Scénario | Cible | Où c'est vérifié |
|----------|--------|---------------------|
| Un fichier d'environ 1 KLOC, toutes règles actives | < 5 ms | benchmark criterion `lint_single_file` |
| Analyse à froid de 100 fichiers, 8 fils | < 500 ms | benchmark criterion `lint_repo_parallel` + test d'intégration plafonnant le temps réel à 2 s |
| Analyse avec cache chaud de 100 fichiers, 8 fils | < 50 ms | benchmark criterion `lint_cache_hit` + test d'intégration plafonnant le temps réel à 1 s |
| Exécuteur parallèle vs séquentiel sur 200 fichiers | dans ±50 % | `lint_perf_contract::parallel_speedup_is_at_least_1_5x` (plancher anti-régression catastrophique) |

Exécutez les benchmarks avec :

```bash
cargo bench -p verum_cli --bench lint_throughput
cargo bench -p verum_cli --bench lint_throughput -- --save-baseline main
cargo bench -p verum_cli --bench lint_throughput -- --baseline main
```

Les tests d'intégration s'exécutent dans le cadre de `cargo test -p verum_cli`
et ont des plafonds de temps réel délibérément fixés à ~3× les cibles criterion
afin de ne pas fluctuer sur des exécuteurs lents tout en détectant les cas où
quelqu'un réintroduit un comportement en O(n²).

## Voir aussi {#see-also}

- **[Référence → Règles de lint](/fr/docs/reference/lint-rules)** — chaque règle actuellement vérifiée par le linter.
- **[Référence → Configuration du lint](/fr/docs/reference/lint-configuration)** — le schéma `[lint]`.
- Module `lint_engine` — le code source du moteur AST.
- Module `lint` — moteur d'analyse textuelle + `LintConfig` + préréglages.
