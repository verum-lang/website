---
sidebar_position: 8
title: "Intégration SMT"
description: "Comment verum_smt traduit les obligations vers SMT-LIB, route les théories entre adaptateurs de solveurs, exécute des portefeuilles, met en cache les résultats et applique la frontière de confiance entre solveur et noyau."
locale: "fr"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/fr/docs/architecture/smt-integration"
---

# Intégration SMT {#smt-integration}

`verum_smt` est le pont entre le vérifieur de types et le sous-système
SMT. Il s’exécute durant la **Phase 3a** (vérification des contrats) et la
sous-étape de raffinement / vérifieur dépendant de la **Phase 4** (analyse
sémantique) — voir le
**[pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
pour les étapes internes au sous-système (5.1–5.7 ci-dessous suivent la
numérotation propre au sous-système SMT, et non les phases publiques de
compilation).

:::note{title="Sur le choix du solveur"}
La couche de vérification de Verum est **indépendante du backend** au
niveau du langage. Le compilateur distribue les obligations à des
adaptateurs de solveurs derrière un routeur par capacités via le trait
d’adaptateur `SmtBackend`. C’est le contrat de l’adaptateur avec le reste du
compilateur qui est déterminant, et non un solveur externe particulier.
:::

## Démarrage rapide {#quick-start}

Exécutez un théorème arithmétique acheminé via le traducteur SMT de Verum et déchargé automatiquement aux côtés du code exécutable :

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Architecture {#architecture}

```mermaid
flowchart TD
    IN[["Obligation (IR typée)"]]
    ES["expr_to_smtlib<br/><i>IR typée → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>injecter les définitions réfléchies</i>"]
    CR["capability_router<br/><i>classifier la théorie → choisir l’adaptateur</i>"]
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

Chaque boîte en amont de `CACHE` vit dans `verum_smt`. La frontière avec le
reste du compilateur est le trait d’adaptateur `SmtBackend`
(`backend_trait.rs` + `solver.rs`), avec `PortfolioSolver` dans
`solver_adapters.rs` et les métadonnées de capacité dans
`solver_capability.rs` ; les adaptateurs concrets sont placés derrière des
drapeaux de fonctionnalités (*feature flags*) afin que le même pipeline de
compilation puisse être lié à un autre jeu de solveurs sans toucher au
vérifieur.

## Traduction {#translation}

`expr_to_smtlib.rs` parcourt une expression de raffinement ou de contrat et
émet du SMT-LIB :

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Les types de données, les génériques et les types de raffinement sont encodés
dans le système natif de types de données / sortes du solveur via l’API
abstraite de l’adaptateur — le vérifieur n’intègre jamais de syntaxe
spécifique à un adaptateur dans son propre code.

## Réflexion de raffinement {#refinement-reflection}

Une fonction réfléchie devient une déclaration accompagnée d’un axiome
définitionnel :

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Cela signifie que les définitions réfléchies sont de première classe dans
le langage des obligations — les prédicats de raffinement peuvent les
appeler, et l’adaptateur SMT voit la même structure de récursion que le
vérifieur.

## Routage par capacités {#capability-routing}

`capability_router.rs` classe chaque obligation selon les théories qu’elle
sollicite (arithmétique linéaire / non linéaire, vecteur de bits, tableau,
chaîne de caractères, modèle fini, types de données récursifs, alternance
de quantificateurs, …). La classification est mécanique : le routeur
parcourt l’arbre SMT-LIB, étiquette chaque nœud avec sa contribution
théorique, fait l’union des étiquettes jusqu’à obtenir la signature de
l’obligation, et consulte cette signature dans une table de capacités qui
sait quels adaptateurs peuvent prouver quoi.

La sortie du routeur est une liste ordonnée d’adaptateurs par obligation, et
non un choix unique — l’exécuteur (ci-dessous) décide d’exécuter le meilleur
adaptateur seul, de mettre deux adaptateurs en course ou d’exécuter un
portefeuille.

## Sélecteur de backend {#backend-switcher}

`backend_switcher.rs` implémente quatre stratégies d’exécution au-dessus du
classement fourni par le routeur :

- **Manual** — un adaptateur fixe, en ignorant le classement.
- **Auto** — le premier adaptateur du classement ; stratégie par défaut pour
  les obligations peu coûteuses.
- **Fallback** — tente le premier adaptateur ; en cas de dépassement de
  délai ou de résultat `unknown`, se replie en suivant le classement.
- **Portfolio** — met plusieurs adaptateurs en course en parallèle.

## Portefeuille {#portfolio}

`portfolio_executor.rs` :

1. Lance chaque adaptateur disponible sur la même obligation.
2. Attend le premier résultat concluant, ou l’expiration du délai maximal.
3. Effectue une validation croisée :
   - tous les adaptateurs renvoient `unsat` → accepté.
   - tous renvoient `sat` (contre-exemple) → rejeté, un contre-exemple est
     affiché à l’utilisateur.
   - les adaptateurs divergent (l’un renvoie `unsat`, un autre `sat`) →
     le **désaccord** est signalé comme une erreur bloquante et n’est jamais
     résolu silencieusement.
   - les dépassements de délai sont traités selon la politique configurée
     (voir *Paramètres de configuration* ci-dessous).

Utilisé pour `@verify(thorough)` et `@verify(certified)`. Un désaccord est
traité comme un bogue de la couche SMT, et non comme un verdict de
vérification — l’obligation n’avance pas.

## Mise en cache {#caching}

Chaque obligation possède une empreinte SMT-LIB canonisée (SHA-256). Les
résultats de preuve sont mis en cache par projet sous `.verum/verify-cache`.
Règles d’invalidation :

- **Succès de cache** : revalide le résultat enregistré par rapport à
  l’empreinte de l’obligation courante ; en cas de correspondance,
  l’obligation est court-circuitée et le résultat est réutilisé.
- **Mise à niveau d’adaptateur** : les empreintes incluent la version de
  l’adaptateur, de sorte qu’une mise à niveau d’adaptateur invalide
  partiellement les entrées tout en conservant toute obligation dont
  l’adaptateur n’a pas changé de version.
- **Mise à niveau du compilateur** : `config_hash` participe à l’empreinte,
  si bien qu’un changement de version du compilateur nettoie le cache par
  effet de bord.

## Télémétrie et statistiques de routage {#telemetry-routing-statistics}

Chaque appel `check()` d’un adaptateur enregistre le choix de routage,
l’issue (SAT / UNSAT / unknown), le temps écoulé et la classe de théorie
dans un `Arc<RoutingStats>` partagé sur la `Session`. La CLI expose ces
données :

```bash
verum build --smt-stats      # enregistre les stats dans .verum/state/smt-stats.json
verum smt-stats              # affiche un rapport lisible par un humain
verum smt-stats --json       # sortie JSON lisible par machine
verum smt-stats --reset      # réinitialise après affichage
```

Le `Context` de la session (`verum_smt/context.rs`) enregistre
automatiquement à chaque appel `check()` lorsqu’un collecteur de
statistiques de routage est installé via `context.with_routing_stats(arc)`.
La phase de vérification des contrats et le vérifieur de raffinement
branchent tous deux automatiquement le collecteur de la session.

## Recherche de preuves {#proof-search}

`proof_search.rs` implémente les primitives de tactiques :

- `auto` — appel à l’adaptateur avec la configuration par défaut.
- `omega` — fragment linéaire entier (Presburger).
- `ring` — réécriture par axiomes d’anneau.
- `simp [rules]` — réécriture de simplification.
- `induction` — induction structurelle.
- `cases` — disjonction de cas.

Les tactiques se composent via le langage de combinateurs de `tactics.rs` ;
les utilisateurs les scriptent via l’attribut `@verify` et la surface DSL
de preuve documentés dans
**[Vérification → preuves](/fr/docs/verification/proofs)**.

## Extraction de preuves et frontière de rejeu {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` demande aux solveurs des objets de preuve et
des noyaux d’insatisfiabilité (*unsat cores*) lors d’une réponse `unsat`,
les analyse en journaux de preuves diagnostiques structurés et prend en
charge l’exportation de ces structures à des fins d’inspection et de mise en
cache.

:::caution{title="Frontière de rejeu des certificats SMT"}
La reconstruction complète règle par règle des termes de preuve SMT dans
le noyau de confiance n’est **pas** implémentée. Dans `verum_kernel`,
`replay_smt_cert` et `replay_smt_cert_with_obligation` valident l’enveloppe
`SmtCertificate` (version du schéma, étiquette de backend reconnue, trace
non vide, étiquette de règle et hachage d’obligation fourni par l’appelant),
puis **refusent explicitement les traces opaques de solveurs avec
`KernelError::UnsupportedSmtCertificate`**.

Une inspection diagnostique ou structurelle sans dérivation rejouée de
manière indépendante dans le noyau produit `VerificationVerdict::StructuralOnly`
— jamais une décharge de théorème. Par conséquent, **les solveurs SMT
restent à l’intérieur de la frontière de confiance pour les obligations
déchargées par SMT**. Retirer les solveurs de la base de confiance
(*trusted computing base*) ne s’applique qu’aux preuves vérifiées
directement comme termes de preuve natifs clos sous `verum_proof`
(`verum-native/1`) ; voir
**[Frontières de confiance du noyau](/fr/docs/architecture/trusted-kernel)**.
:::

## Tactique cubique {#cubical-tactic}

`cubical_tactic.rs` traite les obligations cubiques / HoTT qu’un solveur
SMT ordinaire ne peut pas décharger :

- Réduction de chemins.
- Cohérence des HIT.
- Normalisation du transport.
- Simplification Glue / unglue.
- Réécritures de théorie des catégories (associativité, lois d’identité, …).

Elle décompose les obligations en fragments plus petits, envoie ceux qui
sont décidables à la couche SMT et applique le système de réécriture cubique
pour le reste.

## Caractéristiques de performance {#performance-characteristics}

La latence de résolution dépend principalement des théories sollicitées par
chaque obligation ainsi que des délais maximaux et budgets de portefeuille
configurés :

| Fragment théorique | Profil typique de solveur |
|---|---|
| Arithmétique linéaire entière (`LIA`) et vecteurs de bits à largeur fixe (`BV`) | Fragments décidables traités rapidement sur le chemin par défaut à un seul adaptateur. |
| Tableaux + quantificateurs | Sensible à l’instanciation des déclencheurs et à la profondeur des définitions réfléchies ; borné par le délai maximal par requête. |
| Chaînes de caractères et arithmétique non linéaire (`NIA`) | Coût de recherche sensiblement plus élevé ; routé vers des adaptateurs spécialisés ou des courses en portefeuille. |
| Réécriture cubique / de chemins | Décomposé par `cubical_tactic.rs` avant de transmettre les sous-obligations décidables au SMT. |

Mesurez la répartition réelle des obligations et les temps de résolution
sur votre projet avec `verum build --smt-stats`, `verum smt-stats`, ou
`[verify].enable_telemetry` / `[verify].persist_stats` dans `verum.toml`, et
réutilisez les verdicts des obligations inchangées d’une compilation à
l’autre via `.verum/verify-cache`.

## Paramètres de configuration {#configuration-knobs}

Le vérifieur expose ses réglages via des structures de configuration
typées, chacune dotée d’une implémentation `Default` correspondant aux
valeurs par défaut de la spécification. Les champs décrits ci-dessous sont
les paramètres de **niveau langage** — ils décrivent un comportement qu’un
auteur de projet Verum peut raisonnablement configurer, et non des
paramètres internes de solveur propres à un adaptateur. Le réglage
spécifique à un adaptateur relève de la propre surface de configuration de
cet adaptateur.

### `RefinementConfig` — vérification des types de raffinement {#refinementconfig-refinement-type-verification}

Utilisée par `RefinementChecker::check_with_smt` et
`verify_refinement_with_assumptions` pour les requêtes de sous-typage par
raffinement (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Champ            | Défaut   | Effet |
|------------------|---------:|-------|
| `enable_smt`     | `true`   | Active le chemin SMT ; lorsque `false`, se replie sur une subsomption purement syntaxique. |
| `timeout_ms`     |   `100`  | Budget par requête. |
| `enable_cache`   | `true`   | Met en cache les conditions de vérification selon leur empreinte SHA-256. |
| `max_cache_size` | `10 000` | Borne sur la taille de la table de cache ; les entrées les plus anciennes sont évincées en cas de dépassement. |

Le délai maximal atteint la couche SMT via le mutateur typé du trait
d’adaptateur, jamais en écrivant des clés de paramètres propres à un
solveur depuis le vérifieur.

### `QEConfig` — élimination de quantificateurs {#qeconfig-quantifier-elimination}

Utilisée par `QuantifierEliminator` pour la synthèse d’invariants, le
calcul de plus faible précondition et la projection de raffinements.

| Champ                  | Défaut  | Effet |
|------------------------|--------:|-------|
| `timeout_ms`           | `5 000` | Budget par requête. |
| `use_qe_lite`          | `true`  | Chemin rapide d’élimination de quantificateurs en arithmétique linéaire. |
| `use_qe_sat`           | `true`  | Élimination de quantificateurs prétraitée par SAT pour les formules riches en booléens. |
| `use_model_projection` | `true`  | Projection guidée par modèle pour les cas non linéaires. |
| `use_skolemization`    | `true`  | Repli par skolémisation. |
| `simplify_level`       |     `2` | Chaîne progressive de simplification (`0` ignorer, `1` simplifier, `2` simplifier + propager, `3+` plus simplification contextuelle). |

### `InterpolationConfig` — interpolation de Craig {#interpolationconfig-craig-interpolation}

Utilisée par `InterpolationEngine` pour la vérification compositionnelle et
la synthèse d’invariants inductifs.

| Champ                    | Défaut       | Effet |
|--------------------------|--------------|-------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Exécute un simplificateur d’interpolants sur le résultat. |
| `timeout_ms`             | `5 000`      | Budget par requête. |
| `quantifier_elimination` | `true`       | Lorsque `false`, la projection ignore l’EQ — la moitié `A ⇒ I` de McMillan reste saine ; la moitié `I ∧ B ⇒ ⊥` perd en précision. |
| `max_projection_vars`    | `100`        | Rejette la projection MBI lorsque l’ensemble d’élimination dépasse cette borne — exponentiel en nombre de variables pour certaines théories. |

### `StaticVerificationConfig` — vérification des bornes et de la sûreté {#staticverificationconfig-bounds-safety-verification}

Utilisée par `StaticVerifier` pour l’élimination à la compilation des
vérifications à l’exécution.

| Champ                  | Défaut   | Effet |
|------------------------|---------:|-------|
| `timeout_ms`           | `30 000` | Temps horloge global pour le vérifieur. |
| `constraint_timeout_ms`|    `100` | Budget par contrainte. |
| `enable_proofs`        |  `true`  | Demande la génération de preuves. |
| `enable_unsat_cores`   |  `true`  | Extrait des noyaux d’insatisfiabilité minimaux. |
| `minimize_cores`       |  `true`  | Itère pour trouver un noyau minimal. |
| `enable_caching`       |  `true`  | Consultations du cache de preuves. |
| `max_cache_size`       | `10 000` | Borne sur le nombre d’entrées du cache de preuves. |
| `auto_tactics`         |  `true`  | Utilise la sélection automatique de tactiques de l’adaptateur. |
| `memory_limit_mb`      |  `4096`  | Plafond mémoire à l’échelle du processus. |

### `SubsumptionConfig` — sous-typage par raffinement {#subsumptionconfig-refinement-subtyping}

Utilisée en interne par `SubsumptionChecker`.

| Champ            | Défaut   | Effet |
|------------------|---------:|-------|
| `cache_size`     | `10 000` | Borne LRU sur le cache des résultats de subsomption. |
| Délai d’attente des requêtes de subsomption | `100` ms | Budget par requête sur `SubsumptionConfig` ; mis à jour dynamiquement à chaque modification de `[verify].solver_timeout_ms` ou `RefinementConfig.timeout_ms`. |

### `BisimulationConfig` — bisimulation coinductive {#bisimulationconfig-coinductive-bisimulation}

Utilisée par `BisimulationChecker` pour les vérifications par observation
finie. Une limite de dépliage ou une fermeture récursive non résolue
renvoie `Unknown`. Les schémas de types n’établissent pas de preuves de
plus grand point fixe ni de productivité. Pour les modèles typés explicites,
voir [coinduction au niveau du modèle](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Champ                       | Défaut       | Effet |
|-----------------------------|--------------|-------|
| `max_depth`                 |        `100` | Plafond strict sur le dépliage des destructeurs récursifs. |
| `timeout_ms`                |     `30 000` | Budget par requête. |
| `generate_counterexamples`  |       `true` | Lorsque `false`, laisse vide l’emplacement de contre-exemple afin d’économiser le travail de formatage. |
| `infinite_strategy`         | `BoundedUnfolding` | L’une des stratégies `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — logique de séparation {#seplogicconfig-separation-logic}

Utilisée par `SepLogicEncoder` pour la vérification de forme du tas.

| Champ                     | Défaut  | Effet |
|---------------------------|--------:|-------|
| `entailment_timeout_ms`   | `5 000` | Budget par implication. |
| `max_unfolding_depth`     |    `10` | Borne sur le dépliage des prédicats récursifs. |
| `enable_frame_inference`  | `true`  | Active `infer_frame` ; lorsque `false`, renvoie un échec typé afin que les appelants n’ayant besoin que de la validité de l’implication évitent le calcul résiduel. |

### `UnsatCoreConfig` — extraction de noyaux d’insatisfiabilité minimaux {#unsatcoreconfig-minimal-unsat-core-extraction}

Utilisée par `UnsatCoreExtractor`.

| Champ              | Défaut    | Effet |
|--------------------|----------:|-------|
| `minimize`         |    `true` | Itère pour trouver un noyau minimal. |
| `quick_extraction` |   `false` | Échange la minimalité contre la vitesse. |
| `max_iterations`   |     `100` | Borne sur le nombre d’itérations de minimisation. |
| `timeout_ms`       |  `10 000` | Budget par extraction. |
| `proof_based`      |   `false` | Utilise l’API de preuve de l’adaptateur au lieu du suivi d’hypothèses. |

### `ParallelConfig` — portefeuille + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

Utilisée par `ParallelSolver` pour la résolution multi-stratégies /
multi-fils.

| Champ                        | Défaut      | Effet |
|------------------------------|-------------|-------|
| `num_workers`                | `cpus()`    | Nombre de fils d’exécution. |
| `strategies`                 | `default_strategies()` | Liste des stratégies par travailleur. |
| `timeout_ms`                 | `30 000`    | Délai maximal global. |
| `enable_sharing`             | `true`      | Interrupteur principal pour tout échange entre travailleurs. |
| `enable_lemma_exchange`      | `true`      | Interrupteur par fonctionnalité ; effectif uniquement lorsque `enable_sharing` est également vrai. |
| `race_mode`                  | `true`      | Le premier travailleur concluant met fin aux autres. |
| `lemma_exchange_interval_ms` |       `500` | Fréquence d’échange des clauses apprises entre travailleurs. |
| `max_lemmas_per_exchange`    |        `10` | Borne sur la taille de charge utile par tour d’échange. |
| `enable_cube_and_conquer`    |     `false` | Partitionnement de l’espace de recherche. |
| `cubes_per_worker`           |         `4` | Cible de partitionnement. |

### `OptimizerConfig` — optimisation MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Utilisée par `SmtOptimizer` pour l’optimisation de contraintes souples.

| Champ            | Défaut             | Effet |
|------------------|--------------------|-------|
| `incremental`    | `true`             | Contrôle la manipulation de portée `push` / `pop`. Lorsque `false`, `push` / `pop` sont sans effet (appariés afin que la pile reste équilibrée). |
| `max_solutions`  | `Some(100)`        | Plafond pour l’énumération du front de Pareto — borné, et non illimité. |
| `timeout_ms`     | `30 000`           | Budget par requête. |
| `enable_cores`   | `true`             | Extrait des noyaux d’insatisfiabilité pour le débogage des contraintes souples. |
| `method`         | `Lexicographic`    | L’une des méthodes `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — cache des résultats de vérification {#cacheconfig-verification-result-cache}

Utilisée par `VerificationCache` pour la réutilisation des résultats SMT
entre compilations.

| Champ                    | Défaut        | Effet |
|--------------------------|---------------|-------|
| `max_size`               | `2 000`       | Plafond d’entrées LRU. |
| `max_size_bytes`         | `500 MB`      | Plafond mémoire. |
| `ttl`                    | `30 days`     | Expiration des résultats. |
| `statistics_driven`      | `true`        | Lorsque `false`, met tout en cache ; lorsque `true`, conditionne les insertions aux statistiques de travail par requête (décisions / conflits / temps écoulé) afin que les requêtes triviales ne polluent pas le cache. |
| `min_decisions_to_cache` | `1 000`       | Seuil du filtre piloté par les statistiques. |
| `min_conflicts_to_cache` | `100`         | Seuil du filtre piloté par les statistiques. |
| `min_solve_time_ms`      | `100`         | Seuil du filtre piloté par les statistiques. |

## Couches de câblage {#wiring-layers}

Un même réglage conceptuel peut devoir être câblé à plusieurs couches, car
les appelants peuvent le désactiver indépendamment. Le vérifieur suit cette
hiérarchie lors de la propagation d’un paramètre :

```text
intention de l’appelant (option CLI / verum.toml / attribut @verify)
    ↓
Options au niveau de la session (CompilerOptions)
    ↓
Configuration de phase (p. ex. VerificationPhaseConfig)
    ↓
Configuration de sous-système (p. ex. RefinementConfig)
    ↓
Mutateurs du trait d’adaptateur (typés ; jamais de clés de paramètres brutes du solveur)
```

Lorsqu’un paramètre est documenté mais qu’une couche de cette chaîne fait
défaut, le champ est **inerte** — il paraît configurable, mais les couches
inférieures ignorent la modification. La CI du vérifieur verrouille chaque
champ de configuration par des paires de branches sans déclenchement / avec
déclenchement, de sorte qu’un câblage incomplet constitue un échec net de
test et non une option ignorée en silence.

## Voir aussi {#see-also}

- **[Vérification → routage SMT](/fr/docs/verification/smt-routing)** —
  politique de routage orientée utilisateur.
- **[Vérification → réflexion de raffinement](/fr/docs/verification/refinement-reflection)**
  — quelles fonctions sont réfléchies, et ce qu’elles deviennent.
- **[Vérification → preuves](/fr/docs/verification/proofs)** — le DSL de
  tactiques.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml)** — comment les
  champs du manifeste se projettent sur ces configurations.
