---
sidebar_position: 19
title: "Moteur de lint"
description: "Comment verum lint combine un moteur d’analyse textuelle tolérant aux erreurs de syntaxe et un moteur de passes AST basé sur verum_fast_parser avec des règles personnalisées déclaratives et un cache par empreinte de fichier."
locale: "fr"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/fr/docs/architecture/lint-engine"
---

# Architecture du moteur de lint {#lint-engine-architecture}

`verum lint` embarque **deux moteurs coopérants** dans le même binaire,
tous deux invoqués depuis `commands::lint::lint_file` :

1. **Moteur d’analyse textuelle** — rapide, basé sur les lignes, peu coûteux. Il intercepte la
   classe des « rust-ismes » (`Box::new`, `Vec`, `String`, …) et toute règle
   dont la preuve prend la forme d’une expression régulière. Implémenté directement dans
   le module `lint`.
2. **Moteur AST** — analyse directement le fichier vers l’AST du compilateur
   (`verum_ast::Module`) via `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`), puis parcourt le `Module` résultant
   avec le trait de production `verum_ast::Visitor`. Il est utilisé par
   toute règle nécessitant une connaissance structurelle : prédicats de raffinement,
   listes d’attributs, clauses `using [...]`, chemins `mount` et signatures de
   types. Implémenté dans le module `lint_engine`.

   Les arbres syntaxiques sans perte rouge-vert (`verum_parser` / `verum_syntax`)
   sont réservés à l’IDE/LSP (`verum_lsp`) et ne sont utilisés ni par `verum lint` ni
   par le pipeline du compilateur.

Les deux moteurs sont orthogonaux — les règles d’analyse textuelle n’ont pas d’AST, les règles AST
n’ont pas de vue chaîne de caractères. Chacun s’exécute indépendamment par fichier et fusionne
les diagnostics dans une liste unique filtrée par
`LintConfig::effective_level`.

## Démarrage rapide {#quick-start}

Exécutez une fonction compacte à raffinement qui franchit avec succès à la fois la passe rapide de lint syntaxique et la passe sémantique sur les raffinements et le CBGR :

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Pourquoi deux moteurs {#why-two-engines}

L’analyse textuelle excelle pour :

- la correspondance de motifs sur une expression régulière (`\.unwrap\(\)`),
- la vitesse (aucun parsing — une seule passe, ligne par ligne),
- le fonctionnement sur des fichiers qui ne sont pas encore syntaxiquement valides (état d’édition en cours dans l’IDE).

L’AST excelle pour :

- l’introspection des attributs (`@verify` est-il présent ? `@hot` est-il présent ?),
- l’inspection de la forme des types (`TypeKind::Refined { predicate, .. }`),
- la connaissance de la *portée de liaison* d’un nom (imports utilisés vs inutilisés,
  détection de masquage, résolution de `it` dans les prédicats de raffinement),
- l’immunité aux faux positifs (un `TODO` dans un littéral chaîne n’est *pas* un
  commentaire TODO dans l’AST).

Un moteur unifié faisant les deux à pleine puissance devrait soit reconstruire un
scanner textuel tolérant au parseur (le choix de clippy — et clippy vit
à l’intérieur de rustc), soit perdre la résilience de l’analyse textuelle. La séparation en deux moteurs de Verum
conserve le meilleur de chacun.

## L’interface des passes de lint {#the-lint-pass-interface}

Chaque règle AST est une *passe*. Une passe est une petite unité qui expose
cinq informations sur elle-même ainsi qu’un unique point d’entrée pour l’exécuter :

| Élément         | Rôle |
|-----------------|------|
| `name`          | Identifiant stable référencé par la configuration `[lint]`. |
| `description`   | Résumé d’une ligne destiné à l’utilisateur, affiché par `verum lint --explain`. |
| `default_level` | Sévérité émise par la passe lorsque l’utilisateur ne l’a pas surchargée. |
| `category`      | Catégorie utilisée par les préréglages (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Exécute la passe sur un contexte par fichier et renvoie ses constats bruts. |

L’ensemble des passes forme un **registre statique** : le moteur embarque
toutes les passes disponibles à la compilation et ne comporte aucun chargeur
de greffons. Ajouter une règle revient à ajouter une entrée au registre
et un descripteur à la table des règles — sans script de build et sans
macro d’enregistrement.

Les passes sont généralement sans état — l’état propre à chaque appel réside dans un
visiteur neuf que la passe instancie à l’intérieur de `check`. Ce
visiteur est le visiteur AST de production exporté par `verum_ast` ;
le moteur de lint ne maintient pas de parcours parallèle. Les nouvelles passes
ne surchargent que les méthodes de visite pertinentes pour leur objectif ; chaque
autre nœud se parcourt lui-même par défaut.

## Le contexte de lint {#the-lint-context}

Chaque passe reçoit un contexte par fichier comportant trois champs :

| Champ    | Rôle |
|----------|------|
| `file`   | Chemin en cours de vérification, utilisé pour localiser le diagnostic. |
| `source` | Texte source original, utilisé par les passes ayant besoin de recherches au niveau des octets. |
| `module` | L’AST déjà analysé. |

Les passes voient toujours le module **déjà analysé** — les E/S fichier et
le parsing ont lieu une fois par fichier, et non une fois par passe. Ajouter de nouvelles
passes est pratiquement gratuit.

## Span → (ligne, colonne) {#span-line-column}

Les spans Verum sont des intervalles d’octets. Les diagnostics de lint ont besoin de `(ligne,
colonne)` pour les éditeurs ; le moteur fournit donc un utilitaire qui parcourt
le source une fois par appel (linéaire par rapport à la taille du fichier). Pour une cardinalité
typique de lint — quelques dizaines de problèmes par fichier — ce coût est
négligeable.

## Intégration des moteurs {#engine-integration}

`lint_file` exécute les deux moteurs en séquence :

1. **Lire** le fichier une seule fois.
2. **Les règles d’analyse textuelle** s’exécutent sur le texte brut, à l’aide d’un descripteur
   léger basé sur les lignes produit en une seule passe sur le source. Cette
   étape est tolérante aux erreurs de syntaxe et s’exécute toujours.
3. **Les passes AST** ne s’exécutent que si le fichier est analysé sans erreur. Le
   module analysé est partagé avec chaque passe via le contexte
   de lint.
4. **Agréger** la liste de problèmes résultante et la renvoyer à
   l’appelant.

Si l’analyse syntaxique échoue, les passes AST ne s’exécutent tout simplement pas — les constats
de l’analyse textuelle sont tout de même signalés. Cela confère au linter la même
robustesse qu’un IDE attend d’un fichier en cours de saisie.

## Résolution de la sévérité {#severity-resolution}

Les deux moteurs émettent des problèmes au niveau *par défaut* de chaque règle.
Le filtrage a lieu **après** la collecte : pour chaque problème brut, le
niveau effectif est calculé en parcourant la pile de précédence et
soit le problème est émis au niveau résolu, soit il est écarté
lorsque la règle est désactivée par la configuration.

La pile de précédence est documentée dans
[configuration du lint → pile de précédence](/fr/docs/reference/lint-configuration#precedence-stack) :
`severity_map` → préréglage → disabled / denied / allowed /
warned → défaut.

## Enseignements empruntés {#lessons-borrowed}

| Source | Ce que nous en avons retenu |
|--------|-----------------------------|
| **rustc / clippy** (LateLintPass) | L’idiome « la passe parcourt l’AST » et le modèle de parcours par défaut du visiteur. Nous divergeons par l’absence d’équivalent MIR — chaque passe opère sur l’AST en une seule étape. |
| **scalafix** (découverte des règles) | Modèle de registre statique plutôt qu’un chargeur de greffons. Ajouter une règle = l’ajouter au slice ; ni script de build, ni macro d’enregistrement. |
| **biome / oxc** (JS/TS) | Agrégation des résultats — les passes émettent à l’état brut, le moteur filtre par sévérité en aval. Cohérent avec notre court-circuit `LintLevel::Off`. |
| **golangci-lint** | L’idée d’*exécuter plusieurs linters avec un état de fichier partagé*. Notre séparation en deux moteurs reprend ce principe ; chaque passe partage le `Module` analysé au lieu de réanalyser par règle. |

## Ajouter une nouvelle règle {#adding-a-new-rule}

1. Ajouter une structure avec une implémentation de `LintPass` dans
   le module `lint_engine`.
2. Ajouter une entrée `LintRule { name, level, description, category }` dans
   la constante `LINT_RULES` de `lint.rs` afin que `--list-rules`,
   `--explain` et `--validate-config` la connaissent.
3. Ajouter la structure au slice `PASSES` dans `lint_engine::passes()`.
4. La documenter sous [règles de lint → catégorie](/fr/docs/reference/lint-rules).

C’est tout — aucun autre fichier à modifier. La CLI, les formateurs JSON / GitHub Actions,
la plomberie de `severity_map` / préréglages / `--validate-config`
s’activent tous automatiquement.

## Règles AST définies par l’utilisateur {#user-authored-ast-rules}

Les passes intégrées ne sont pas la seule façon d’ajouter des lints structurels —
`[[lint.custom]]` accepte un bloc `[lint.custom.ast_match]` qui
décrit de manière déclarative une forme AST. `CustomAstRulesPass` lit
chaque règle utilisateur depuis le `LintConfig` chargé et exécute un minuscule `Visitor`
sur le module analysé pour chaque fichier.

Pourquoi une seule passe pour *toutes* les règles AST utilisateur plutôt qu’une passe par
règle :

- Les noms des règles utilisateur vivent dans `LintConfig`, et non dans le registre statique
  `PASSES` — elles sont découvertes à l’exécution, pas à la compilation.
- Chaque sélecteur de règle utilisateur correspond à l’une de quatre formes fixes — il n’y a aucune
  logique fournie par l’utilisateur, uniquement des données. Une seule passe et un seul `match` sur
  `spec.kind` suffisent donc à toutes les couvrir.
- Un seul visiteur par fichier, regroupant toutes les règles, garantit que l’AST n’est parcouru
  qu’une seule fois quel que soit le nombre de règles utilisateur définies.

Les règles AST utilisateur prennent en charge exactement quatre valeurs pour `kind`, chacune
correspondant à une forme AST bien définie :

| `kind`         | Cible de correspondance |
|----------------|-------------------------|
| `method_call`  | Expressions d’appel de méthode (`receiver.name(args)`). |
| `call`         | Expressions d’appel de fonction. |
| `attribute`    | Attributs attachés aux éléments de niveau module. |
| `unsafe_block` | Blocs d’expression `unsafe { ... }`. |

Les règles utilisateur sont des données, pas du code : le sélecteur est l’une des quatre
formes ci-dessus et le moteur aiguille uniquement selon le champ
`kind`. Le diagnostic de chaque règle utilisateur est étiqueté avec le `name`
configuré de la règle, automatiquement repris par chaque formateur
en aval.

Les règles utilisateur participent gratuitement à toutes les fonctionnalités en aval :
`[lint.severity]`, surcharges par fichier, attributs `@allow(...)`,
filtrage `--severity`, `--format sarif|tap|json|github-actions`.

## Cache par empreinte de fichier {#per-file-digest-cache}

Parce que les diagnostics de lint sont déterministes pour un triplet `(source, LintConfig,
verum_cli version)` donné, le linter persiste les résultats par fichier dans
`target/lint-cache/<config-hash>/<source-hash>.json` aux côtés d’un fichier racine
`index.json` (implémenté dans `commands::lint_cache`). Toute modification des
paramètres `[lint]`, des préréglages, des règles personnalisées ou de la version de `verum_cli`
produit un nouveau répertoire `<config-hash>` ; les clés par fichier intègrent à la fois le
chemin du fichier et les octets source afin d’invalider avec précision les règles sensibles au chemin.

Voir **[compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
pour les répertoires de cache distincts dédiés à la compilation et à la vérification.

## Contrat de performance {#performance-contract}

Le linter est conçu autour de budgets de latence prévisibles, aussi bien pour
les exécutions interactives sur un seul fichier que pour les analyses parallèles
de dépôts :

| Scénario | Objectif | Profil de coût |
|----------|----------|----------------|
| Un fichier (~1 000 lignes, toutes règles actives) | `< 5 ms` | Une seule lecture du source, une passe sur les lignes et un parcours d’AST partagé entre toutes les passes enregistrées |
| Analyse à froid d’un dépôt de 100 fichiers (8 threads) | `< 500 ms` | Travail par fichier réparti entre fils d’exécution travailleurs sans état AST mutable partagé |
| Analyse à chaud (cache) d’un dépôt de 100 fichiers (8 threads) | `< 50 ms` | Servi depuis `target/lint-cache/` après vérification de la configuration et du condensat du source |
| Passage à l’échelle parallèle multi-fichiers (200 fichiers) | accélération `>= 1.5x` vs séquentiel | Croissance linéaire avec le nombre de fichiers, protégeant contre les balayages quadratiques accidentels |

La CI soumet continuellement ces budgets à des tests de non-régression sur des
charges mono-fichier et multi-fichiers afin que toute régression accidentelle en
`O(n²)` échoue avant publication.

## Voir aussi {#see-also}

- **[Référence → Règles de lint](/fr/docs/reference/lint-rules)** — chaque règle actuellement vérifiée par le linter.
- **[Référence → Configuration du lint](/fr/docs/reference/lint-configuration)** — le schéma `[lint]`.
- module `lint_engine` — les sources du moteur AST.
- module `lint` — moteur d’analyse textuelle + `LintConfig` + préréglages.
