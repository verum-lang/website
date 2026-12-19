---
sidebar_position: 7
title: "Intégration SMT"
description: "Documentation Verum : Intégration SMT."
locale: "fr"
canonicalId: "architecture/smt-integration"
canonicalSha256: "e5c5aba492cc8732"
slug: "/fr/docs/architecture/smt-integration"
---

# Intégration SMT {#smt-integration}

`verum_smt` est la passerelle entre le vérificateur de types et le sous-système
SMT. Il s’exécute durant la **Phase 3a** (vérification de contrats)
et la sous-étape de raffinement / vérificateur dépendant de la **Phase 4**
(analyse sémantique) — voir le
**[pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
pour les étapes internes au sous-système (5.1–5.7 ci-dessous suivent la
numérotation propre au sous-système SMT, et non les phases publiques de compilation).

:::note{title="Sur le choix du solveur"}
La couche de vérification de Verum est **agnostique vis-à-vis du backend** au niveau
du langage. La version actuelle embarque un portefeuille d’adaptateurs de solveurs
derrière un routeur de capacités ; un solveur SMT natif à Verum intégré dans l’arborescence
figure sur la feuille de route et se branchera sur le même trait
d’adaptateur. Partout où il est fait allusion à un solveur externe spécifique ci-dessous,
lisez-le comme *l’implémentation actuelle* — c’est le contrat du sous-système
avec le reste du compilateur qui est structurant, et non le solveur particulier.
:::

## Architecture {#architecture}

```mermaid
flowchart TD
    IN[["Obligation (IR typé)"]]
    ES["expr_to_smtlib<br/><i>IR typé → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>injecter les définitions réfléchies</i>"]
    CR["capability_router<br/><i>classer la théorie → choisir l’adaptateur</i>"]
    A1[["Adaptateur A"]]
    A2[["Adaptateur B"]]
    PF["portfolio_executor"]
    CACHE[["cache + télémétrie"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Chaque boîte en amont de `CACHE` vit dans `verum_smt`. La frontière
avec le reste du compilateur est le trait d’adaptateur `SmtBackend`
(`solver_adapters.rs` + `solver_capability.rs`) ; les adaptateurs concrets
sont placés derrière des drapeaux de fonctionnalités (feature flags) afin que le même pipeline
de compilation puisse être lié à un jeu de solveurs différent sans
toucher au vérificateur.

## Traduction {#translation}

`expr_to_smtlib.rs` parcourt une expression de raffinement / de contrat et
émet du SMT-LIB :

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Les types algébriques de données, les génériques et les types de raffinement sont encodés dans le
système natif de types de données / sortes du solveur via l’API abstraite
d’adaptateur — le vérificateur n’intègre jamais de syntaxe spécifique à un adaptateur
dans son propre code.

## Réflexion de raffinement {#refinement-reflection}

Une fonction réfléchie devient une déclaration accompagnée d’un axiome de définition :

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Cela signifie que les définitions réfléchies sont de première classe dans le langage
d’obligations — les prédicats de raffinement peuvent les appeler, et l’adaptateur SMT
voit la même structure de récursion que le vérificateur.

## Routage par capacités {#capability-routing}

`capability_router.rs` classe chaque obligation selon les théories
qu’elle touche (arithmétique linéaire / non linéaire, vecteur de bits, tableau,
chaîne de caractères, modèle fini, types de données récursifs, alternance de quantificateurs,
…). La classification est mécanique : le routeur parcourt l’arbre
SMT-LIB, étiquette chaque nœud avec sa contribution théorique, fait l’union des
étiquettes jusqu’à la signature de l’obligation et recherche cette signature
dans une table de capacités qui sait quels adaptateurs peuvent prouver quoi.

La sortie du routeur est une liste classée d’adaptateurs par obligation, et non
un choix unique — l’exécuteur (ci-dessous) décide s’il faut exécuter
le premier adaptateur seul, mettre deux adaptateurs en course ou exécuter un portefeuille.

## Sélecteur de backend {#backend-switcher}

`backend_switcher.rs` implémente quatre stratégies d’exécution au-dessus
du classement du routeur :

- **Manual** — un adaptateur fixe, ignorant le classement.
- **Auto** — l’adaptateur en tête du classement ; la valeur par défaut pour les
  obligations peu coûteuses.
- **Fallback** — essayer l’adaptateur en tête ; en cas de dépassement de délai / unknown,
  se replier le long du classement.
- **Portfolio** — mettre plusieurs adaptateurs en course en parallèle.

## Portefeuille {#portfolio}

`portfolio_executor.rs` :

1. Lance chaque adaptateur disponible sur la même obligation.
2. Attend le premier résultat concluant, ou l’expiration du délai imparti.
3. Effectue une validation croisée :
   - tous les adaptateurs renvoient `unsat` → accepté.
   - tous renvoient `sat` (contre-exemple) → rejeté, un contre-exemple est
     affiché à l’utilisateur.
   - les adaptateurs sont en désaccord (l’un `unsat`, un autre `sat`) →
     le **désaccord** est signalé comme une erreur bloquante, jamais résolu
     silencieusement.
   - les dépassements de délai sont gérés selon la politique configurée (voir *Configuration* ci-dessous).

Utilisé pour `@verify(thorough)` et `@verify(certified)`. Un
désaccord est traité comme un bogue de la couche SMT, non comme un verdict
de vérification — l’obligation ne progresse pas.

## Mise en cache {#caching}

Chaque obligation possède une empreinte canonisée depuis SMT-LIB
(SHA-256). Les résultats de preuves sont mis en cache par projet sous
`target/smt-cache/`. Règles d’invalidation :

- **Succès de cache** : re-valider le résultat enregistré par rapport à
  l’empreinte de l’obligation courante ; s’il correspond, l’obligation
  est court-circuitée et le résultat est réutilisé.
- **Mise à niveau d’adaptateur** : les empreintes incluent la version de l’adaptateur,
  de sorte qu’une mise à niveau d’adaptateur invalide les entrées concernées tout en conservant
  toute obligation dont l’adaptateur n’a pas changé de version.
- **Mise à niveau du compilateur** : `config_hash` participe à
  l’empreinte, de sorte qu’une montée de version du compilateur nettoie le cache par
  effet de bord.

## Télémétrie et statistiques de routage {#telemetry-routing-statistics}

Chaque appel `check()` d’adaptateur enregistre le choix de routage, l’issue
(SAT / UNSAT / unknown), le temps écoulé et la classe de théorie dans un
`Arc<RoutingStats>` partagé sur la `Session`. Le CLI expose ces
données :

```bash
verum build --smt-stats      # persister les stats dans .verum/state/smt-stats.json
verum smt-stats              # afficher un rapport lisible par l’humain
verum smt-stats --json       # JSON exploitable par machine
verum smt-stats --reset      # effacer après affichage
```

Le `Context` de la session (`verum_smt/context.rs`) enregistre automatiquement à
chaque appel `check()` lorsqu’un collecteur de statistiques de routage est installé
via `context.with_routing_stats(arc)`. Tant la phase de vérification des
contrats que le vérificateur de raffinement branchent automatiquement le
collecteur de la session.

## Recherche de preuves {#proof-search}

`proof_search.rs` implémente les primitives de tactiques :

- `auto` — appel d’adaptateur avec la configuration par défaut.
- `omega` — fragment linéaire des entiers (Presburger).
- `ring` — réécriture par axiomes d’anneau.
- `simp [rules]` — réécriture de simplification.
- `induction` — induction structurelle.
- `cases` — disjonction de cas.

Les tactiques se composent via le langage de combinateurs `tactics.rs` ; les utilisateurs
les orchestrent au moyen de l’attribut `@verify` et de la surface DSL de preuves
documentés dans
**[Vérification → preuves](/fr/docs/verification/proofs)**.

## Extraction de preuves {#proof-extraction}

`proof_extraction.rs` extrait un terme de preuve à partir d’une réponse `unsat`.
Chaque adaptateur émet un journal de preuve ; le traducteur
normalise les journaux natifs de l’adaptateur vers la représentation de termes de preuve
de Verum, que le
**[noyau de confiance](/fr/docs/architecture/trusted-kernel)** peut ensuite
revérifier indépendamment. C’est ce qui retire le solveur SMT
de la base de confiance (TCB).

## Tactique cubique {#cubical-tactic}

`cubical_tactic.rs` traite les obligations cubiques / HoTT qu’un
SMT ordinaire ne peut pas décharger :

- Réduction de chemins.
- Cohérence des HITs.
- Normalisation du transport.
- Simplification glue / unglue.
- Réécritures de théorie des catégories (associativité, lois d’identité, …).

Elle décompose les obligations en fragments plus petits, répartit les fragments
décidables vers la couche SMT, et applique le système de réécriture
cubique pour le reste.

## Performances {#performance}

Répartition typique des obligations, mesurée sur un projet Verum de 50 KLOC :

| Théorie         | Nombre | Temps moyen (ms) |  p95 |
|-----------------|-------:|-----------------:|-----:|
| LIA seule       |  2 100 |                8 |   35 |
| LIA + bitvector |    940 |               14 |   60 |
| LIA + chaîne    |    110 |               45 |  180 |
| Non linéaire    |     42 |              320 | 1800 |
| Cubique         |     18 |              120 |  400 |

Globalement : environ **92 %** des obligations sont déchargées en moins de
50 ms.

## Paramètres de configuration {#configuration-knobs}

Le vérificateur expose ses réglages via des structures de configuration
typées, chacune dotée d’un `Default` correspondant aux valeurs par défaut de la spécification. Les
champs décrits ci-dessous sont les paramètres **au niveau du langage** — ils
décrivent un comportement qu’un auteur de projet Verum peut raisonnablement
configurer, et non des paramètres internes propres à un solveur d’adaptateur. Le réglage
spécifique à un adaptateur appartient à la surface de configuration propre à cet adaptateur.

### `RefinementConfig` — vérification des types de raffinement {#refinementconfig-refinement-type-verification}

Utilisée par `RefinementChecker::check_with_smt` et
`verify_refinement_with_assumptions` pour les requêtes de sous-typage de
raffinement (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Champ            | Défaut   | Effet |
|------------------|---------:|-------|
| `enable_smt`     | `true`   | Active le chemin SMT ; lorsque `false`, se replie sur la subsomption purement syntaxique. |
| `timeout_ms`     |   `100`  | Budget par requête. |
| `enable_cache`   | `true`   | Met en cache les conditions de vérification par empreinte SHA-256. |
| `max_cache_size` | `10 000` | Borne de la table de cache ; les entrées les plus anciennes sont évincées en cas de débordement. |

Le délai maximal atteint la couche SMT via le setter de timeout typé du trait
d’adaptateur, et non en écrivant des clés de paramètres spécifiques à un solveur
depuis le vérificateur.

### `QEConfig` — élimination des quantificateurs {#qeconfig-quantifier-elimination}

Utilisée par `QuantifierEliminator` pour la synthèse d’invariants,
le calcul de plus faible précondition et la projection de raffinements.

| Champ                  | Défaut  | Effet |
|------------------------|--------:|-------|
| `timeout_ms`           | `5 000` | Budget par requête. |
| `use_qe_lite`          | `true`  | Chemin rapide d’élimination des quantificateurs en arithmétique linéaire. |
| `use_qe_sat`           | `true`  | Élimination des quantificateurs prétraitée par SAT pour les formules riches en booléens. |
| `use_model_projection` | `true`  | Projection guidée par modèle pour les cas non linéaires. |
| `use_skolemization`    | `true`  | Repli par skolémisation. |
| `simplify_level`       |     `2` | Chaîne de simplification progressive (`0` ignorer, `1` simplifier, `2` simplifier + propager, `3+` plus simplification contextuelle). |

### `InterpolationConfig` — interpolation de Craig {#interpolationconfig-craig-interpolation}

Utilisée par `InterpolationEngine` pour la vérification compositionnelle et
la synthèse d’invariants inductifs.

| Champ                    | Défaut       | Effet |
|--------------------------|--------------|-------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Exécute un simplificateur d’interpolants sur le résultat. |
| `timeout_ms`             | `5 000`      | Budget par requête. |
| `quantifier_elimination` | `true`       | Lorsque `false`, la projection saute l’EQ — la moitié `A ⇒ I` de McMillan reste saine ; la moitié `I ∧ B ⇒ ⊥` perd en précision. |
| `max_projection_vars`    | `100`        | Rejette la projection MBI lorsque l’ensemble d’élimination dépasse ce seuil — exponentiel en nombre de variables pour certaines théories. |

### `StaticVerificationConfig` — vérification des bornes / de sûreté {#staticverificationconfig-bounds-safety-verification}

Utilisée par `StaticVerifier` pour l’élimination à la compilation des
vérifications à l’exécution.

| Champ                  | Défaut   | Effet |
|------------------------|---------:|-------|
| `timeout_ms`           | `30 000` | Délai global horloge murale pour le vérificateur. |
| `constraint_timeout_ms`|    `100` | Budget par contrainte. |
| `enable_proofs`        |  `true`  | Demande la génération de preuves. |
| `enable_unsat_cores`   |  `true`  | Extrait des noyaux insatisfiables minimaux. |
| `minimize_cores`       |  `true`  | Itère pour trouver un noyau minimal. |
| `enable_caching`       |  `true`  | Consultations du cache de preuves. |
| `max_cache_size`       | `10 000` | Borne sur les entrées du cache de preuves. |
| `auto_tactics`         |  `true`  | Utilise la sélection automatique de tactiques de l’adaptateur. |
| `memory_limit_mb`      |  `4096`  | Plafond mémoire à l’échelle du processus. |

### `SubsumptionConfig` — sous-typage de raffinement {#subsumptionconfig-refinement-subtyping}

Utilisée en interne par `SubsumptionChecker`.

| Champ            | Défaut   | Effet |
|------------------|---------:|-------|
| `cache_size`     | `10 000` | Borne LRU sur le cache des résultats de subsomption. |
| `smt_timeout_ms` |    `100` | Budget par requête ; mis à jour dynamiquement afin que chaque changement de `RefinementConfig.timeout_ms` prenne effet immédiatement. |

### `BisimulationConfig` — bisimulation coinductive {#bisimulationconfig-coinductive-bisimulation}

Utilisée par `BisimulationChecker` pour les vérifications d’observation finie. Une limite
de dépliage ou une fermeture récursive non résolue renvoie `Unknown`. Les schémas de types
n’établissent pas de preuves de plus grand point fixe ou de productivité. Pour des modèles typés
explicites, voir [coinduction sur un modèle typé](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Champ                       | Défaut       | Effet |
|-----------------------------|--------------|-------|
| `max_depth`                 |        `100` | Plafond strict sur le dépliage de destructeurs récursifs. |
| `timeout_ms`                |     `30 000` | Budget par requête. |
| `generate_counterexamples`  |       `true` | Lorsque `false`, laisse l’emplacement de contre-exemple vide pour économiser le travail de formatage. |
| `infinite_strategy`         | `BoundedUnfolding` | L’une des valeurs `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — logique de séparation {#seplogicconfig-separation-logic}

Utilisée par `SepLogicEncoder` pour la vérification de forme du tas.

| Champ                     | Défaut  | Effet |
|---------------------------|--------:|-------|
| `entailment_timeout_ms`   | `5 000` | Budget par implication. |
| `max_unfolding_depth`     |    `10` | Borne sur le dépliage de prédicats récursifs. |
| `enable_frame_inference`  | `true`  | Active `infer_frame` ; lorsque `false`, renvoie un échec typé afin que les appelants qui n’ont besoin que de la validité de l’implication évitent le calcul résiduel. |

### `UnsatCoreConfig` — extraction de noyau insatisfiable minimal {#unsatcoreconfig-minimal-unsat-core-extraction}

Utilisée par `UnsatCoreExtractor`.

| Champ              | Défaut    | Effet |
|--------------------|----------:|-------|
| `minimize`         |    `true` | Itère pour trouver un noyau minimal. |
| `quick_extraction` |   `false` | Échange la minimalité contre la vitesse. |
| `max_iterations`   |     `100` | Borne sur le nombre d’itérations de minimisation. |
| `timeout_ms`       |  `10 000` | Budget par extraction. |
| `proof_based`      |   `false` | Utilise l’API de preuve de l’adaptateur plutôt que le suivi d’hypothèses. |

### `ParallelConfig` — portefeuille + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

Utilisée par `ParallelSolver` pour la résolution multi-stratégies /
multi-threads.

| Champ                       | Défaut      | Effet |
|-----------------------------|-------------|-------|
| `num_workers`               | `cpus()`    | Nombre de threads. |
| `strategies`                | `default_strategies()` | Liste de stratégies par travailleur. |
| `timeout_ms`                | `30 000`    | Délai maximal global. |
| `enable_sharing`            | `true`      | Interrupteur principal pour tout échange entre travailleurs. |
| `enable_lemma_exchange`     | `true`      | Interrupteur par fonctionnalité ; effectif uniquement lorsque `enable_sharing` vaut aussi `true`. |
| `race_mode`                 | `true`      | Le premier travailleur concluant interrompt les autres. |
| `lemma_exchange_interval_ms`|       `500` | Fréquence d’échange des clauses apprises entre travailleurs. |
| `max_lemmas_per_exchange`   |        `10` | Borne sur la taille de la charge utile par cycle d’échange. |
| `enable_cube_and_conquer`   |     `false` | Partitionnement de l’espace de recherche. |
| `cubes_per_worker`          |         `4` | Cible de partitionnement. |

### `OptimizerConfig` — optimisation MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Utilisée par `SmtOptimizer` pour l’optimisation sous contraintes souples.

| Champ            | Défaut             | Effet |
|------------------|--------------------|-------|
| `incremental`    | `true`             | Active la manipulation de portées `push` / `pop`. Lorsque `false`, push / pop sont sans effet (appariés afin que la pile reste équilibrée). |
| `max_solutions`  | `Some(100)`        | Plafond pour l’énumération du front de Pareto — une borne, non pas illimité. |
| `timeout_ms`     | `30 000`           | Budget par requête. |
| `enable_cores`   | `true`             | Extrait des noyaux insatisfiables pour le débogage des contraintes souples. |
| `method`         | `Lexicographic`    | L’une des valeurs `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — cache des résultats de vérification {#cacheconfig-verification-result-cache}

Utilisée par `VerificationCache` pour la réutilisation des résultats SMT d’une compilation à l’autre.

| Champ                   | Défaut        | Effet |
|-------------------------|---------------|-------|
| `max_size`              | `2 000`       | Plafond d’entrées LRU. |
| `max_size_bytes`        | `500 MB`      | Plafond mémoire. |
| `ttl`                   | `30 days`     | Expiration des résultats. |
| `statistics_driven`     | `true`        | Lorsque `false`, met tout en cache ; lorsque `true`, conditionne les insertions aux statistiques de travail par requête (décisions / conflits / temps écoulé) afin que les requêtes triviales ne polluent pas le cache. |
| `min_decisions_to_cache`| `1 000`       | Seuil pour le filtre guidé par statistiques. |
| `min_conflicts_to_cache`| `100`         | Seuil pour le filtre guidé par statistiques. |
| `min_solve_time_ms`     | `100`         | Seuil pour le filtre guidé par statistiques. |

## Couches de câblage {#wiring-layers}

Un même réglage conceptuel peut devoir être câblé à plusieurs
couches, car les appelants peuvent le désactiver indépendamment. Le vérificateur
suit cette hiérarchie lorsqu’il achemine un paramètre de réglage :

```text
intention de l’appelant (option CLI / verum.toml / attribut @verify)
    ↓
Options de niveau session (CompilerOptions)
    ↓
Configuration de phase (p. ex. VerificationPhaseConfig)
    ↓
Configuration de sous-système (p. ex. RefinementConfig)
    ↓
Setters du trait d’adaptateur (typés ; jamais de clés de paramètres brutes de solveur)
```

Lorsqu’un paramètre est documenté mais qu’une couche de cette chaîne manque,
le champ est **inerte** — il paraît configurable, mais les couches
inférieures ignorent le changement. La CI du vérificateur verrouille chaque
champ de configuration avec des paires de branches sans déclenchement / avec déclenchement afin qu’un
câblage incomplet provoque un échec strict aux tests, et non une option ignorée
silencieusement.

## Voir aussi {#see-also}

- **[Vérification → Routage SMT](/fr/docs/verification/smt-routing)** —
  politique de routage exposée à l’utilisateur.
- **[Vérification → Réflexion de raffinement](/fr/docs/verification/refinement-reflection)**
  — quelles fonctions sont réfléchies et ce qu’elles deviennent.
- **[Vérification → Preuves](/fr/docs/verification/proofs)** — le
  DSL de tactiques.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml)** —
  comment les champs du manifeste correspondent à ces configurations.
