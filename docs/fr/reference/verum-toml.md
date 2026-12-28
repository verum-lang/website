---
sidebar_position: 6
title: Verum.toml
description: "Documentation Verum : Verum.toml."
locale: "fr"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/fr/docs/reference/verum-toml"
---

# `Verum.toml` — Référence du manifeste {#verum-toml-manifest-reference}

Le manifeste canonique d'un projet est `Verum.toml`. L'interface en ligne de commande lit également l'orthographe héritée `verum.toml`, en donnant la priorité au fichier canonique lorsque les deux existent. L'échafaudage de projet écrit encore l'orthographe en minuscules. Conservez un seul manifeste par projet.

Cette page décrit le schéma de l'outil CLI hôte. L'[API `core.cog.manifest`](/fr/docs/stdlib/cog#manifest) côté Verum dispose d'un schéma distinct et n'est pas l'analyseur utilisé par la CLI hôte.

## Démarrage rapide {#quick-start}

Modélisez les paramètres des profils de développement et de publication en code
Verum en parallèle du manifeste `Verum.toml` de votre projet :

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Exemple minimal {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — identité du paquet {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # obligatoire
version     = "0.1.0"                # obligatoire
authors     = ["Alice <a@example.com>"]
description = "Une brève description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

La section `[cog]` est uniquement destinée aux métadonnées. `edition`, `profile`, `rust-min`, `readme`, `documentation` et `verification` ne sont **pas** des champs reconnus — les concepts correspondants résident dans les sections ci-dessous.

## `[language]` — profil de langage {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Profil | Unsafe | Types dépendants | Public cible |
|--------|--------|------------------|--------------|
| `application` (par défaut) | ✗ | sur activation | ~80 % des utilisateurs — sans `unsafe`, raffinements + vérifications à l'exécution |
| `systems`                  | ✓ | ✓ | allocateurs, pilotes, code système |
| `research`                 | ✗ | ✓ + vérification requise | code centré sur les preuves (preuves formelles, sans `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Notez l'orthographe avec **trait de soulignement** : `dev_dependencies`, et non `dev-dependencies`.

Champs détaillés de dépendance : `version`, `path`, `git`, `branch`, `tag`, `rev`, `features`, `optional` et `default-features` (alias `default_features`). Les champs inconnus sont rejetés, notamment `ipfs`, `registry`, `package` et `workspace`.

Pour la publication de sources, chaque entrée de `[dependencies]` requiert une contrainte de version explicite valide. Les entrées détaillées conservent la liste des fonctionnalités et les deux options booléennes. Les champs de source (`path`, `git`, `branch`, `tag`, `rev`) sont refusés même lorsqu'une version est présente ; la publication ne les réécrit pas. Un `"*"` explicite est accepté, tandis qu'une version manquante provoque une erreur. Voir [Paquets Cog](/fr/docs/tooling/cog-packages#dependencies).

### Contraintes de version {#version-requirements}

La publication accepte la syntaxe des contraintes de version de Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — exactement 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — intervalle explicite.
- `0` et `^0` admettent les versions stables `0.x`. `^0.0` admet les versions stables `0.0.x`.

Indiquez un seul joker (`*`, `x` ou `X`) ou jusqu’à 32 comparaisons séparées par des
virgules. Toutes doivent être satisfaites. Les espaces ASCII sont autorisés autour
des opérateurs et des virgules. La chaîne vide, `||` et `>=1.4 <2.0` sont refusés.
Voir les [règles des pré-versions](/fr/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

La CLI accepte `verum build --features gpu` et `--all-features`. La publication préserve les déclarations de fonctionnalités et les options de dépendance. L'activation côté consommateur des dépendances optionnelles, des fonctionnalités par défaut et de l'unification transitive des fonctionnalités n'est pas encore entièrement intégrée ; déclarer ces champs ne garantit pas que toutes les arêtes de dépendance seront sélectionnées correctement.

## `[build]` — paramètres de compilation de base {#build-basic-build-settings}

```toml
[build]
# Paramètres actifs
windows_subsystem = "console"        # console | gui (Windows PE uniquement ; --windows-subsystem prime)
strict_codegen    = false            # promeut les contournements tolérants de classe bogue en erreurs fatales (--strict-codegen prime)

# Paramètres prospectifs (analysés et validés, pas encore câblés dans le pipeline de build)
target            = "native"         # contrôle actif : [llvm].target_triple ou --target en CLI
opt_level         = 2                # contrôle actif : [profile.<dev|release>].opt_level
incremental       = true             # prospectif
lto               = false            # contrôle actif : [linker].lto ou --lto en CLI
codegen_units     = 16               # prospectif
panic             = "unwind"         # prospectif (unwind | abort)
```

:::note{title="Champs [build] actifs et prospectifs"}
Seuls `windows_subsystem` et `strict_codegen` sous `[build]` sont câblés dans le pipeline de build. Les autres champs (`target`, `opt_level`, `incremental`, `lto`, `codegen_units` et `panic`) sont analysés et validés par le chargeur de manifeste, qui émet un diagnostic de débogage lorsqu'ils prennent une valeur autre que celle par défaut, mais n'affectent pas encore la génération de code. Utilisez `[llvm].target_triple` / `--target`, `[profile.<dev|release>].opt_level` et `[linker].lto` / `--lto` pour un contrôle actif.
:::

`windows_subsystem` contrôle si les exécutables Windows PE allouent une fenêtre de console au démarrage (`/SUBSYSTEM:CONSOLE` contre `/SUBSYSTEM:WINDOWS`) et est ignoré sur les cibles non Windows. L'ordre de priorité est `--windows-subsystem`, puis `[build].windows_subsystem`, puis un attribut source `@gui` / `@console` sur `fn main`, puis `console`.

`strict_codegen = true` promeut les contournements tolérants de classe bogue lors de l'abaissement VBC en erreurs fatales de compilation tout en continuant de tolérer les omissions irréductibles. L'ordre de priorité est `VERUM_STRICT_CODEGEN=1`, puis `--strict-codegen`, puis `[build].strict_codegen`, puis `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Surcharges par profil. Quatre sous-tables existent — `[profile.dev]`, `[profile.release]`, `[profile.test]` et `[profile.bench]` — chacune portant les dix mêmes clés facultatives :

```toml
[profile.release]
tier             = "1"               # "0" interpréteur | "1" aot (alias acceptés)
verification     = "certified"       # voir le tableau « niveaux de vérification » ci-dessous
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # omettre pour laisser le choix au compilateur
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` accepte les chaînes `"0"`, `"interpreter"`, `"interp"` pour le mode interpréteur et `"1"`, `"aot"`, `"release"`, `"native"` pour la compilation AOT. `cbgr_checks` est en kebab-case, correspondant au [modèle de références à trois niveaux](/fr/docs/language/cbgr) : `optimized` laisse l'analyse d’échappement élider les vérifications qu'elle peut prouver sûres, `proven` ne vérifie que ce qui n'a pas pu être prouvé et `audit-points` restreint les vérifications aux points frontières. Chaque clé et chaque sous-table sont facultatives ; un `[profile.release]` absent retombe sur les valeurs par défaut release du compilateur.

### Niveaux de vérification — échelle à treize stratégies {#verification-levels-fourteen-strategy-ladder}

Le champ `verification` de chaque sous-table `[profile.*]` accepte l'une des quatorze chaînes en minuscules : les treize stratégies de vérification admises par la grammaire plus la sentinelle `none` réservée à l'outillage. Les stratégies sont ordonnées sur une échelle d'ordinaux ν strictement monotone afin que les promotions soient toujours vérifiées dans un seul sens (souple → strict).

Comme `VerificationLevel` se désérialise avec des noms de variantes en minuscules (sans traits de soulignement), `[profile.*].verification` écrit les trois stratégies à plusieurs mots sans traits de soulignement (`complexitytyped`, `coherentstatic`, `coherentruntime`), tandis que les attributs `@verify(...)` au niveau du source utilisent les orthographes avec traits de soulignement de la grammaire (`complexity_typed`, `coherent_static`, `coherent_runtime`). `[verify].default_strategy` est validé par rapport aux neuf stratégies de solveur/vérification (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`) et rejette `complexity_typed`, `coherent_static`, `coherent_runtime` et `coherent`.

| `[profile.*].verification` | Orthographe `@verify(...)` | Ordinal ν | Stratégie | Quand la choisir |
|----------------------------|----------------------------|:---------:|-----------|------------------|
| `none` | *(outillage uniquement)* | — | Non vérifié (sentinelle réservée à l'outillage — ne correspond à aucun attribut `@verify(...)`) | Jamais sélectionnée automatiquement ; uniquement par surcharge explicite. |
| `runtime` | `runtime` | 0 | Assertions à l'exécution ; aucune preuve formelle | Valeur par défaut pour le profil `application`. |
| `static` | `static` | 1 | Flux de données + CBGR | Raffinements trivialement décidables sans SMT. |
| `fast` | `fast` | 2 | Routeur de capacités avec délai réduit (≤ 100 ms / objectif) | Tolérant à UNKNOWN ; développement itératif. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Vérification en arithmétique bornée (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀) ; temps polynomial ; CI ≤ 30 s | Protocoles cryptographiques, temps réel, embarqué. |
| `formal` | `formal` | ω | Vérification SMT complète (stratégie par défaut) | Valeur `dev` par défaut pour le profil `research`. |
| `proof` | `proof` | ω + 1 | Bloc de tactiques utilisateur + re-vérification par le noyau (domine SMT ; admet l'induction) | Théorèmes / lemmes fondamentaux. |
| `thorough` | `thorough` | ω · 2 | Course en portefeuille avec délai étendu ; `decreases` / `invariant` / `frame` obligatoires | Détecte les spécifications manquantes. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + accord inter-solveurs : deux adaptateurs doivent tous deux retourner UNSAT | UNKNOWN en cas de désaccord. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + matérialisation de certificat + export multiformat | Valeur `release` par défaut pour le profil `research` ; requis pour l'export `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Cohérence opérationnelle faible — certificat α + assertion ε symbolique ; polynomial en `\|P\|·\|φ\|` ; CI ≤ 60 s | Solution de repli en production pour le code exigeant la cohérence. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Cohérence opérationnelle hybride — certificat α + moniteur ε à l'exécution ; borné par trace ; CI ≤ 5 min | Cohérence hybride ; surveillance à l'exécution acceptable. |
| `coherent` | `coherent` | ω · 2 + 5 | Cohérence opérationnelle stricte — vérification bidirectionnelle α/ε ; simplement exponentielle ; CI ≤ 30 min | Code critique pour la sûreté exigeant une cohérence opérationnelle complète. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Recherche inverse de preuve (synthèse) ; trous comblés par l'adaptateur SyGuS via le routeur de capacités | Coût non borné — sur activation explicite uniquement. |

**Sens** — `@verify(proof)` sur une fonction compilée sous `@verify(runtime)` est toujours accepté (souple → strict, monotone en ordinal ν). L'inverse exige une nouvelle preuve et est rejeté par la passe d'inférence de niveau.

Voir [Vérification graduelle](/fr/docs/verification/gradual-verification) pour l'ordre complet en coordonnées ν, le tableau de répartition du routeur de capacités et le compromis coût / complétude par stratégie.

## `[verify]` — vérification formelle {#verify-formal-verification}

```toml
[verify]
# Comportement de base
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # écrit .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # prospectif : analysé et validé, pas encore câblé

# Paramètres de budget / profilage — voir `docs/verification/performance.md` et
# `docs/verification/cli-workflow.md` pour le flux de travail.
total_budget            = "120s"          # fait échouer le build au-delà de cette durée réelle
slow_threshold          = "5s"            # signale les fonctions plus lentes que ce seuil
profile_slow_functions  = true            # active le profileur lorsque --profile est fourni
profile_threshold       = "1s"            # ne profile que les fonctions dépassant ce seuil

# Cache sur disque
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # évince les entrées plus anciennes que cette durée

# Cache CI partagé — S3 ou Redis, lit et écrit les preuves entre les exécutions.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Surcharge par module prospective (analysée et validée, pas encore câblée dans la répartition).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Profils nommés — sélectionnés via `verum verify --verify-profile <nom>`.
# Héritage actif : indicateur CLI > profil > [verify] > défaut.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Champs [verify] prospectifs"}
`[verify.modules."<path>"]` et `[verify].fail_on_divergence` sont analysés et validés par le chargeur de manifeste (émettant une trace de débogage lorsqu'ils sont définis), mais ne sont pas encore câblés dans le pipeline de répartition de la vérification. Les profils nommés sous `[verify.profiles.<name>]`, `default_strategy`, `solver_timeout_ms`, `enable_telemetry`, `persist_stats` et `[verify.solver.*]` sont actifs.
:::

Multiplicateurs de délai propres aux stratégies : `fast 0.3×`, `thorough 2×`, `certified 3×`, `synthesize 5×`.

Priorité active (de la plus haute → à la plus basse) :

1. Indicateur CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `[verify.profiles.<name>]` actif si `--verify-profile <name>` est défini.
3. Section `[verify]` de premier niveau.
4. Valeur par défaut intégrée.

*(Les tables réservées `[verify.modules."module.path"]` sont analysées mais ne sont pas encore consultées lors de la répartition.)*

Durées lisibles par l'humain : suffixes `s`, `m`, `h`, `d` (ou un entier nu = secondes).

### `[verify.solver]` — réglage du moteur de vérification {#verify-solver-verification-engine-tuning}

Tables de configuration indépendantes du solveur pour les sous-systèmes de vérification formelle de Verum (élimination de quantificateurs, interpolation, élimination statique des bornes, bisimulation, logique de séparation, extraction de noyaux insatisfiables, optimisation, portefeuille parallèle et cache de vérification inter-builds). Voir [Architecture → Intégration SMT → Paramètres de configuration](/fr/docs/architecture/smt-integration#configuration-knobs) pour la matrice complète et les portées de paramètres. Les moteurs de solveurs sous-jacents sont des composants internes du compilateur et ne se configurent pas via des sections de manifeste propres à un éditeur.

:::info{title="Une clé mal orthographiée ici est une ERREUR, pas un détail ignoré"}
`[verify.solver]` et ses sous-tables sont désérialisés avec `deny_unknown_fields`. Écrire `[verify.solver.sep-logic]` (avec un tiret) ou `max_unfoldng_depth` fait échouer l'analyse du manifeste et nomme la clé fautive, au lieu de l'ignorer silencieusement.

Deux conséquences à retenir :

* **Une table partielle est parfaitement valide.** Chaque champ possède une valeur par défaut, donc `[verify.solver.qe] simplify_level = 0` laisse les six autres clés de cette table — ainsi que les tables voisines — exactement telles quelles.
* **Les valeurs sont lues une seule fois, très tôt.** `verum build` et `verum verify` installent ce bloc avant le début de tout travail de vérification ; la couche de vérification refuse une installation ultérieure plutôt que de laisser un composant s'exécuter avec le manifeste et un autre avec les valeurs par défaut.
:::

```toml
[verify.solver]
# Mode de répartition des stratégies
backend                 = "auto"          # auto | portfolio | capability (alias : capability-based, smart)

# Élimination de quantificateurs
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=ignorer | 1=simplifier | 2=+propager-valeurs | 3=+simplifier-ctx
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Interpolation
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # si false, project_onto_shared renvoie l'entrée telle quelle
max_projection_vars     = 100             # MBI abandonne lorsque l'ensemble d'élimination dépasse cette limite

# Vérification statique (élimination des bornes)
[verify.solver.static]
timeout_ms              = 30_000          # global
constraint_timeout_ms   = 100             # par contrainte
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Bisimulation
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Logique de séparation
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # mettre à false pour ignorer le calcul du résidu (~30 % de réduction d'encodeur)

# Extraction de noyaux insatisfiables (unsat-core)
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Optimiseur (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # si false, push/pop sont sans effet
max_solutions           = 100             # plafond du front de Pareto ; le champ est
                                          # `Maybe<usize>`, donc une sentinelle négative
                                          # ne peut pas être analysée — omettez la clé
                                          # pour la valeur par défaut, qui est 100
                                          # (`unwrap_or(100)`), et NON illimitée
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Portefeuille parallèle
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # verrou global au-dessus de enable_lemma_exchange
enable_lemma_exchange   = true            # effectif uniquement si enable_sharing vaut aussi true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Cache de vérification (réutilisation des résultats de vérification entre builds)
[verify.solver.cache]
max_size                = 2_000           # entrées
max_size_bytes          = 524_288_000     # octets entiers (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # table std::time::Duration (30 jours)
statistics_driven       = true            # ne met en cache que les requêtes coûteuses
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Discipline de portée des paramètres de vérification"}
Chaque réglage de cette section est câblé à une portée précise à l'intérieur de la couche de vérification (globale au processus, par contexte ou par requête). La correspondance n'est pas interchangeable — affecter un paramètre à la mauvaise portée peut le rendre silencieusement inopérant. Le vérificateur choisit la portée appropriée pour chaque clé, et le manuel d'exploitation [Vérification → Réglage des solveurs → Discipline de portée des paramètres](/fr/docs/verification/solver-tuning#parameter-scope-discipline) documente chaque option exposée par le manifeste.
:::

### Récapitulatif : comment le manifeste parvient au vérificateur {#recap-how-the-manifest-reaches-the-verifier}

La chaîne complète lorsque vous définissez une valeur dans `verum.toml` :

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← une fois, avant tout travail de vérification
    ↓ (verum_smt::config::effective)
Constructeurs de sous-systèmes (QuantifierEliminator::new, StaticVerifier,
                                SeparationLogic::new, SepLogicEncoder::new)
    ↓ (consulté par la méthode du vérificateur)
Configuration interne du moteur de vérification
    ↓ (câblage par appel sur chaque nouveau contexte de requête)
Paramètres par requête du vérificateur
```

`Default::default()` n'est délibérément PAS redirigé via la configuration installée — seuls les constructeurs `new()` la consultent. Un test ou un appelant qui demande les valeurs par défaut littérales les obtient toujours, quel que soit le contenu d'un manifeste ailleurs.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Indiquez l'URL de base de votre registre sans `/api/v1` ; les commandes de gestion de paquets ajoutent le chemin de l'API. `publish`, `search` et `install` lisent ce paramètre dans le manifeste actif. Définissez-le explicitement car les valeurs par défaut hors projet et avec manifeste diffèrent. Un manifeste invalide est signalé au lieu de sélectionner un registre de secours. Voir [Paquets Cog](/fr/docs/tooling/cog-packages#configure-a-registry) pour le flux de publication et ses limites.

## Sections de fonctionnalités du langage {#language-feature-sections}

Neuf sections orthogonales pilotent chacune un sous-système. Chaque champ possède une valeur par défaut pertinente ; n'incluez que ceux que vous souhaitez modifier.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # sur activation ; rare et coûteux
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = nombre de processeurs logiques
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = valeur par défaut du système d'exploitation
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # chemin MLIR pour le code @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Pour une compilation native, `debug_info` dans `[codegen]` a priorité sur `debug` dans le profil choisi. Si vous omettez `debug_info`, `dev` active par défaut les informations de débogage et `release` les désactive. `none` les désactive explicitement. `line` et `full` activent les mêmes informations de débogage LLVM. `debug_assertions` est indépendant de ce réglage.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=exécution, 1=meta fn, 2+=multi-étapes
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Les commandes sur fichiers (`check`, `build`, `run` et `verify`) utilisent le manifeste dont dépend le fichier source, puis appliquent les surcharges explicites de la CLI. Elles utilisent la même frontière de projet que le chargement des modules : le répertoire du manifeste, ses sous-répertoires immédiats et son arborescence `src`. Un fichier autonome sans lien avec le projet utilise les paramètres par défaut, même lorsque la commande est lancée depuis un répertoire de projet.

`unsafe_allowed = false` s'applique également à l'intérieur des fermetures, du travail différé et des déclarations imbriquées. `ffi = false` rejette les déclarations externes ; `ffi_boundary = "strict"` émet un avertissement pour une déclaration externe sans `unsafe`, tandis que `"lenient"` omet cet avertissement.

Un `mls_level` élevé active les vérifications de classification sur les déclarations et les frontières de contextes configurées. Cela ne constitue pas une preuve de sécurité du flux d'information à travers le graphe d'appels ; voir les [frontières de classification](/fr/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC et LLVM AOT doivent concorder
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # graine hexadécimale 64 bits facultative pour le rejeu (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Configuration du protocole Debug Adapter Protocol (DAP) pour l'intégration IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = sélection automatique ; utilisé avec --transport socket
show_erased_proofs = false
```

`verum dap` refuse de démarrer lorsque `dap_enabled = false`.

## `[linker]` — édition de liens native {#linker-native-linking}

Contrôle complet de l'éditeur de liens (analysé par `verum_compiler`) :

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # true par défaut sur toutes les plateformes
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Surcharges à la portée du profil :

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Configuration du backend LLVM et sections prospectives de build natif. Seule la section `[llvm]` est activement consommée par la génération de code ; `[optimization]`, `[lto]`, `[pgo]` et `[cross_compile]` sont analysées et validées par le chargeur de manifeste mais ne sont pas encore câblées dans le pipeline de build.

```toml
# Actif : consommé par le backend LLVM
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # triplet cible pour la génération de code LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # séparées par des virgules, préfixées par `+`/`-`

# Prospectif : analysé et validé, pas encore câblé dans la génération de code
[optimization]
level    = 3           # contrôle actif : [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # contrôle actif : [linker].lto = "thin" | "full" ou --lto
mode    = "thin"

[pgo]
enabled      = true    # pas encore câblé dans le backend LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # contrôle actif : [llvm].target_triple ou --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # pas encore câblé
linker  = "clang"                               # pas encore câblé
```

:::warning{title="Sections prospectives : [optimization], [lto], [pgo] et [cross_compile]"}
Le chargeur de manifeste analyse et valide `[optimization]`, `[lto]`, `[pgo]` et `[cross_compile]` (en journalisant un diagnostic lorsque des valeurs autres que celles par défaut sont présentes), mais aucune de ces quatre sections n'alimente actuellement le pipeline de build ou d'édition de liens. Utilisez plutôt les contrôles actifs :

- **Triplet cible / compilation croisée :** `[llvm].target_triple` ou `--target <TRIPLE>` (voir [Installation → Compilation croisée de programmes Verum](/fr/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Niveau d'optimisation :** `[profile.<dev|release>].opt_level`. La valeur par défaut est `0` pour `dev` et `3` pour `release`. Si vous omettez `debug_assertions`, les assertions de débogage ne sont actives qu’au niveau `0`.
- **LTO :** `[linker].lto = "thin" | "full"` (ou `[profile.release.linker].lto`) ou `--lto thin|full`.
- **PGO, sysroot personnalisé et pilote d'éditeur de liens personnalisé :** passez les indicateurs de plateforme via `[linker].extra_flags` ou directement à votre éditeur de liens système.
:::

Contrôles actifs du manifeste et leurs équivalents en ligne de commande (au moment du build) :

| Champ TOML actif | Indicateur CLI |
|------------------|----------------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` sélectionne ce profil et conserve la valeur explicite de `opt_level`, y compris `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| émission d'artefacts | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Les indicateurs CLI **surchargent toujours** les contrôles actifs du manifeste pour le build courant ; les valeurs de `Verum.toml` décrivent la base de référence du projet.

## `[lint]` — politique du linter {#lint-linter-policy}

La section `[lint]` pilote `verum lint`. Elle prend en charge la sévérité par règle, les profils, les surcharges par fichier, les couches d'architecture nommées, l'application de conventions de nommage, ainsi que les politiques propres à Verum concernant les raffinements, capacités, contextes, niveaux CBGR et vérifications.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Schéma complet, chaque paramètre, chaque préréglage et la pile de priorité : **[Référence → Configuration du linter](/fr/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # affiche en ligne les coûts de niveau CBGR / raffinement
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Généré automatiquement. Fige les versions exactes de toutes les dépendances transitives. À versionner pour les projets binaires ; facultatif pour les bibliothèques.

## Surcharges en ligne de commande (`-Z`) {#cli-overrides-z}

Toute valeur du manifeste peut être surchargée en ligne de commande sans modifier le fichier :

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Priorité (de la plus basse → à la plus haute) :

1. Valeurs par défaut intégrées
2. Valeurs de `verum.toml`
3. Indicateurs CLI de haut niveau (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Surcharges `-Z KEY=VALUE`

Les clés invalides produisent une erreur descriptive listant tous les préfixes valides. Les fautes de frappe déclenchent des suggestions « vouliez-vous dire » par distance d'édition.

## Inspection et validation {#inspecting-validating}

```bash
verum config show              # ensemble de fonctionnalités résolu lisible par l'humain
verum config show --json       # JSON lisible par machine
verum config validate          # code de sortie 0 si valide, non nul avec diagnostics
```

`verum config show` valide `verum.toml` après application des options de la ligne de commande. La commande affiche la valeur explicite de `debug_info` en tenant compte de `-Z codegen.debug_info=<MODE>`. Si aucune valeur n’est précisée, elle utilise `[profile.dev].debug` et affiche `line` pour `true` et `none` pour `false`. Le champ JSON est `features.codegen.debug_info`.

## Voir aussi {#see-also}

- **[Paquets Cog](/fr/docs/tooling/cog-packages)** — chaîne de distribution.
- **[Système de build](/fr/docs/tooling/build-system)** — comment le manifeste pilote le compilateur.
- **[Commandes CLI](/fr/docs/reference/cli-commands)** — sous-commandes `verum` qui consomment ces paramètres.
