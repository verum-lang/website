---
sidebar_position: 31
title: "Réglage du solveur"
description: "Référence complète pour le réglage du moteur de vérification formelle de Verum — budgets, stratégies, profils, surcharges par module, paramètres de sous-systèmes indépendants du solveur et recettes de flux de travail."
locale: "fr"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/fr/docs/verification/solver-tuning"
---

# Réglage du solveur {#solver-tuning}

Cette page constitue le **manuel de l’opérateur** pour le moteur de
vérification indépendant du solveur de Verum : budgets, stratégies, profils,
surcharges par module et paramètres de réglage des sous-systèmes pour
l’élimination de quantificateurs, l’interpolation, la vérification statique,
la logique de séparation, les noyaux insatisfiables, les portefeuilles
parallèles et la mise en cache des résultats.

Si vous souhaitez simplement augmenter le budget d’une fonction, utilisez
`@verify(thorough)` et arrêtez votre lecture ici. Si vous devez borner la
mémoire en CI, régler l’élimination de quantificateurs ou l’interpolation, ou
déboguer une preuve bloquée, cette page est celle à mettre en favori.

Les implémentations de solveurs sous-jacentes sont des composants internes du
compilateur ; les manifestes publics et les options CLI exposent des contrôles
au niveau des stratégies et des sous-systèmes plutôt que des tables propres à
un éditeur de solveur.

## Recettes rapides — du symptôme au réglage {#symptom-to-knob}

| Symptôme | Premier paramètre à ajuster | Emplacement |
|---|---|---|
| Une seule fonction difficile expire | `@verify(thorough)` (délai ×2 + course en portefeuille) | Attribut de fonction |
| Inspecter les requêtes de solveur générées ou les temps par clause | `verum verify --dump-smt <DIR>` / `--profile-obligation` | Option CLI |
| Le build CI passe trop de temps à vérifier | `--timeout <SECS>` ou `[verify] total_budget` | CLI / `verum.toml` |
| Boucles de quantificateurs / `forall` renvoyant `Unknown` | Régler l’élimination de quantificateurs / limites MBQI / E-matching | `[verify.solver.qe]` |
| Preuve de niveau audit exigeant une contre-vérification | `@verify(certified)` ou `verum verify --mode certified` | Attribut / CLI |
| Itération rapide pendant le prototypage | `@verify(runtime)` ou `verum verify --mode runtime` | Attribut / CLI |

---

## Démarrage rapide {#quick-start}

Conservez les buts de preuve dans l’arithmétique linéaire entière décidable (`QF_LIA`) afin que le solveur SMT les décharge en quelques millisecondes sous le budget par défaut du solveur :

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Comment lire cette page {#how-to-read-this-page}

Chaque sous-section couvre **une structure de configuration** de la pile
de vérification. Pour chacune, vous trouverez :

- **Propriétaire** — quel sous-système détient la structure.
- **Emplacement de configuration** — section du manifeste, option CLI ou
  attribut `@verify`.
- **Par défaut** — la valeur obtenue via `Default::default()`.
- **Effet** — ce que la modification de cette valeur produit réellement.
- **Portée de câblage** — quelle portée de paramètre de l’adaptateur de
  solveur (globale, Config ou Solver) le champ atteint ; voir [la discipline de portée des paramètres](#parameter-scope-discipline)
  pour comprendre pourquoi c’est important.

Chaque champ listé contrôle l’invocation correspondante du solveur.

:::info{title="Configuration dans le manifeste"}
`[verify.solver]` et ses sous-tables sont désérialisés avec
`deny_unknown_fields` : une clé ou une table mal orthographiée fait
échouer l’analyse syntaxique et indique l’élément fautif. Une table
partielle est tout à fait valide — chaque champ dispose d’une valeur par
défaut, de sorte que définir une clé laisse ses voisines et les autres
tables intactes.

Les noms des sous-tables suivent le sous-système de vérification :
`[verify.solver.qe]`, `[verify.solver.interpolation]`,
`[verify.solver.static]`, `[verify.solver.bisimulation]`,
`[verify.solver.sep_logic]`, `[verify.solver.unsat_core]`,
`[verify.solver.optimizer]`, `[verify.solver.parallel]` et
`[verify.solver.cache]`.

Les budgets de vérification de premier niveau (`solver_timeout_ms`,
`default_strategy`, `total_budget`, `slow_threshold`), les profils nommés
`[verify.profiles.<name>]` et les surcharges `[verify.modules."<path>"]`
résident directement sous `[verify]`. Deux structures internes de cette page
— `RefinementConfig` et `SubsumptionConfig` — héritent de leurs budgets
depuis `[verify]` plutôt que d’exposer des tables de manifeste dédiées.
:::

---

## Trois couches de réglage {#three-layers-of-tuning}

Lorsque vous réglez le solveur, la valeur traverse trois couches
imbriquées :

```
verum.toml [verify.*]            ← politique persistante du projet
   ↓
Option CLI (--solver, --timeout) ← surcharge par invocation
   ↓
Attribut @verify(strategy)       ← surcharge par fonction
```

La couche la **plus spécifique** l’emporte. L’ordre de priorité prévu
(de la plus haute à la plus basse ; notez que `[verify.modules."<path>"]` et
`fail_on_divergence` sont actuellement analysés comme des clés prospectives du
manifeste et ne sont pas encore câblés dans la répartition de vérification) :

1. Option CLI (`verum verify --timeout 60`, en secondes entières)
2. Profil actif du manifeste (`[verify.profiles.<name>]` avec
   `--verify-profile <name>`)
3. Surcharge par module dans le manifeste (`[verify.modules."<path>"]`)
4. Sections de premier niveau `[verify]` / `[verify.solver]`
5. Attribut `@verify(strategy)` sur la fonction
6. Valeur par défaut intégrée

Au sein de la couche 4 (manifeste), les structures ci-dessous constituent
le schéma faisant autorité.

---

## Budgets de vérification, profils et surcharges par module {#verification-budgets-profiles-and-module-overrides}

La plupart des projets n’ont besoin que des réglages `[verify]` de premier
niveau, de profils nommés sélectionnés via `verum verify --verify-profile <name>`
et de surcharges par module :

```toml
[verify]
default_strategy      = "formal"     # valeur par défaut de @verify (`verum verify` en CLI utilise `--mode proof` par défaut)
solver_timeout_ms     = 10_000       # budget de base ; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # clé prospective du manifeste

[verify.modules."crypto.signing"]    # clé prospective de surcharge par module
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — sous-typage de types de raffinement {#refinementconfig-refinement-type-subtyping}

**Propriétaire** : `verum_types::refinement::RefinementChecker`.

**Emplacement de configuration** : `[verify]` au niveau supérieur
(`solver_timeout_ms`) et surcharges par module (`[verify.modules."<path>"]`).

**Utilisé quand** : chaque fois que le vérificateur de types prouve un
sous-typage de raffinement `T{φ1} <: T{φ2}` — c’est-à-dire partout où des
types de raffinement apparaissent, y compris les arguments de fonction, les
types de retour et les liaisons `let`.

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `enable_smt` | `true` | Lorsque `false`, bascule vers une subsomption purement syntaxique — rapide mais conservatrice (rejette des programmes valides nécessitant une résolution formelle). |
| `timeout_ms` | `100` | Budget de vérification par requête. La spécification impose 10–500 ms pour les vérifications de raffinement ; les valeurs hors de cet intervalle déclenchent un avertissement lors du contrôle de types. |
| `enable_cache` | `true` | Mémoïse les conditions de vérification selon leur empreinte SHA-256. La désactivation ajoute ~30 % au temps total de vérification. |
| `max_cache_size` | `10 000` | Borne LRU. Chaque entrée occupe ~512 o, soit ~5 Mo pour 10 k entrées. |

**Recette — retour rapide dans l’IDE** :

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # cache plus grand = meilleure réutilisation
```

**Recette — CI stricte** :

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # généreux ; la CI privilégie l’exactitude à la latence
```

---

## QEConfig — élimination des quantificateurs {#qeconfig-quantifier-elimination}

**Propriétaire** : `verum_smt::quantifier_elim::QuantifierEliminator`.

**Utilisé par** : synthèse d’invariants, calcul de la plus faible
précondition, projection de raffinement.

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `timeout_ms` | `5 000` | Budget du solveur par appel d’élimination des quantificateurs (QE). |
| `max_iterations` | `10` | Réservé pour l’élimination itérative des quantificateurs (actuellement inutilisé). |
| `use_qe_lite` | `true` | Essaie d’abord la tactique `qe-light` du solveur — rapide pour l’arithmétique linéaire. |
| `use_qe_sat` | `true` | Prétraite par SAT les formules à forte composante booléenne avant la QE. |
| `use_model_projection` | `true` | Projection guidée par modèle pour les cas non linéaires. |
| `use_skolemization` | `true` | Repli par fonctions de Skolem lorsque QE-lite et la projection échouent. |
| `simplify_level` | `2` | Voir la table des chaînes ci-dessous. |

`simplify_level` correspond à des chaînes croissantes de tactiques du solveur :

| Niveau | Chaîne |
|--------|--------|
| `0` | `skip` (identité — aucune réécriture) |
| `1` | `simplify` |
| `2` (par défaut) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Des niveaux plus élevés produisent des invariants plus compacts et plus
lisibles, mais consomment davantage de temps. `0` est utile lorsque vous
souhaitez transmettre directement le résultat de la QE à un réécrivain en
aval qui possède son propre simplificateur.

---

## InterpolationConfig — interpolation de Craig {#interpolationconfig-craig-interpolation}

**Propriétaire** : `verum_smt::interpolation::InterpolationEngine`.

**Utilisé par** : vérification compositionnelle (découper un but
difficile en A ⇒ I, I ∧ B ⇒ ⊥), synthèse d’invariants inductifs
(utiliser l’interpolant comme invariant candidat).

| Champ | Par défaut | Effet |
|-------|------------|-------|
| `algorithm` | `MBI` | Choix : `McMillan` (basé sur preuve, le plus fort), `Pudlak` (dual, le plus faible), `Dual` (combine les deux), `Symmetric` (évite le biais McMillan/Pudlak), `MBI` (basé sur modèle, natif au solveur), `PingPong` / `Pogo` (spécialisés). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Exécute `simplify` sur le résultat avant de le renvoyer. |
| `timeout_ms` | `Some(5 000)` | Budget du solveur par interpolation ; `None` = illimité (uniquement pour les exécutions hors ligne). |
| `proof_based` | `false` | Réservé pour le repli basé sur preuve. |
| `model_based` | `true` | Réservé pour l’indication de repli MBI. |
| `quantifier_elimination` | `true` | Lorsque `false`, `project_onto_shared` de MBI ignore la QE et renvoie la formule d’origine. La correction de McMillan (`A ⇒ I`) est préservée ; la moitié `I ∧ B ⇒ ⊥` se dégrade. |
| `max_projection_vars` | `100` | Rejette la projection MBI lorsque l’ensemble d’élimination est plus grand — exponentiel dans certaines théories. |

**Recette — grands tas mémoire** :

```toml
[verify.solver.interpolation]
algorithm              = "MBI"
quantifier_elimination = false   # réduction d’environ 30 % de l’encodeur
max_projection_vars    = 50      # abandonne plus tôt en cas d’explosion
```

---

## StaticVerificationConfig — bornes et sûreté {#staticverificationconfig-bounds-safety}

**Propriétaire** : `verum_smt::static_verification::StaticVerifier`.

**Utilisé par** : élimination à la compilation des vérifications à
l’exécution (contrôlée en interne via `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`).

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `timeout_ms` | `30 000` | Temps réel global pour toute la passe du vérificateur. |
| `constraint_timeout_ms` | `100` | Budget du solveur par contrainte — déclenche une dégradation gracieuse (la contrainte reste dans le CFG d’exécution au lieu d’être éliminée). |
| `enable_proofs` | `true` | Demande au solveur la génération de preuves. |
| `enable_unsat_cores` | `true` | Extrait des noyaux insatisfiables minimaux pour les diagnostics. |
| `minimize_cores` | `true` | Itère pour trouver un noyau *minimal* (plus coûteux). |
| `enable_caching` | `true` | Consultations du cache de preuves entre les compilations. |
| `max_cache_size` | `10 000` | Borne LRU sur le cache de preuves. |
| `enable_parallel` | `false` | Réservé — les contextes actuels de l’adaptateur de solveur ne sont pas Send/Sync. |
| `num_workers` | `cpus().max(4)` | Réservé. Plancher à 4, donc une machine à 2 cœurs enregistre quand même 4. |
| `auto_tactics` | `true` | Utilise la sélection automatique de tactiques du solveur lors de la construction des solveurs. |
| `memory_limit_mb` | `Some(4096)` | Plafond mémoire à l’échelle du processus — voir [la discipline de portée des paramètres](#parameter-scope-discipline) pour savoir pourquoi ce paramètre est global et non par solveur. |

---

## Moteur de point fixe — clauses de Horn et relations récursives {#fixedpoint-engine-horn-clauses-and-recursive-relations}

L’API d’intégration Rust `verum_smt::fixedpoint::FixedPointEngine` résout
les clauses de Horn contraintes (CHC) et les relations récursives sur le
solveur interne de point fixe du compilateur. L’enregistrement
d’une relation transfère sa déclaration au moteur et renvoie un handle
partagé. La déclaration conserve exactement les types de ses arguments, y
compris les largeurs de vecteurs de bits et les sortes nommées. Les faits
préservent les valeurs littérales ; les clauses de Horn lient
universellement leurs variables déclarées et conservent leurs contraintes.
`RecursivePredicate.vars`, `DatalogRule.vars` et `CHC.vars` déclarent
explicitement ces lieurs ; les constantes symboliques non déclarées sont
rejetées. Chaque prémisse récursive et chaque garde participent à
l’implication. Les définitions récursives sont entièrement validées avant
l’installation de leurs règles. Le seul enregistrement d’une relation
n’ajoute aucun fait. Un cycle récursif non amorcé ne dérive donc rien dans
le plus petit point fixe.

Pour une requête de dérivabilité, `Sat` signifie que l’atome interrogé
découle des règles enregistrées, et `Unsat` signifie qu’il n’en découle
pas. `Unknown` est non concluant ; il ne doit pas décharger une obligation
de preuve. Définissez les limites du moteur et des ressources via les
paramètres de moteur indépendants du solveur transmis à `set_params`. Une
réponse du solveur ne constitue pas un certificat de preuve vérifié par le
noyau.

`validate_solution` vérifie une interprétation proposée complète par
rapport à chaque règle d’origine, chaque assertion d’arrière-plan et chaque
propriété globale fournie. Chaque relation possède des paramètres
symboliques explicites et distincts dans l’ordre de ses arguments
enregistrés. Son corps doit être une formule de théorie sans quantificateurs
sur ces paramètres ; les références à des prédicats récursifs, les symboles
libres et les définitions de fonctions cachées sont refusés. Les
interprétations manquantes ou inconnues et les discordances de types
d’arguments provoquent des erreurs. Une assertion d’arrière-plan fausse est
vérifiée comme une obligation, plutôt que supposée rendre toute preuve
vacuitaire.

La validation utilise un solveur neuf et n’accepte que lorsque chaque
obligation niée est insatisfiable. `validate_solution_with_config` accepte
une `ContextConfig` pour cette vérification ; un résultat inconnu conserve
sa raison sous forme d’erreur. L’acceptation établit une surapproximation
inductive, et non le plus petit point fixe ni la correction du programme
source. Les réponses brutes aux requêtes sont exposées séparément et ne
sont pas converties en solutions vides. Un corps de prédicat tel que
`x >= 0` est une propriété des états de cette relation, et non un
invariant global inconditionnel.

`RecursiveProgramVerifier.verify_recursive_program` vérifie un
`RecursiveProgram` explicite : déclarations de relations, règles de Horn
et valeurs `VerificationCondition` universellement quantifiées. Chaque
condition lie ses entrées, ses sorties et ses variables intermédiaires,
spécifie les hypothèses de relations atteignables et les contraintes de
chemin, et énonce l’assertion requise. Toutes les relations sont
enregistrées avant les règles, ce qui permet la récursion mutuelle. Les
définitions ou conditions de sûreté manquantes, les relations inconnues,
les variables libres et les types incompatibles provoquent des erreurs ; une
relation intentionnellement vide nécessite une règle explicite à garde
fausse.

Le vérificateur abaisse la négation de chaque assertion vers une nouvelle
relation de violation. Il renvoie `Verified` uniquement lorsque chaque
violation est inatteignable, ou `Refuted` avec l’indice de la condition en
échec et toute réponse brute du backend. Un résultat inconnu est une
erreur, y compris en cas d’épuisement des ressources. Chaque appel utilise
un moteur neuf afin que les modèles précédents et les enregistrements
échoués ne puissent pas affecter les vérifications ultérieures.
`verify_recursive_program_with_params` accepte des paramètres de moteur de
point fixe et de ressources ; l’appel par défaut utilise l’algorithme CHC
SPACER et le délai d’expiration standard de vérification.

Il s’agit de la correction partielle du modèle fourni. L’appelant doit
établir que ses règles couvrent le programme réel et que ses conditions
expriment le contrat voulu. La terminaison fait l’objet d’une vérification
séparée sur le modèle explicite d’auto-appels et la fonction de rang ;
aucun des deux résultats n’établit la correspondance avec le code source
ni ne fournit un certificat vérifié par le noyau.

Il s’agit d’une API Rust d’intégration du solveur, et non d’une annotation
source Verum.

---

## SubsumptionConfig — mécanismes internes du sous-typage de raffinement {#subsumptionconfig-refinement-subtyping-internals}

**Propriétaire** : `verum_smt::subsumption::SubsumptionChecker`.

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `cache_size` | `10 000` | Borne LRU sur le cache de résultats. |
| Délai d’attente par requête | `100` ms | Budget de vérification par requête sur `SubsumptionConfig`. **Mis à jour dynamiquement** à chaque modification de `RefinementConfig.timeout_ms` ou `[verify].solver_timeout_ms` afin que le nouveau budget prenne effet immédiatement. |

Il s’agit d’une structure interne ; vous ne la configurez normalement pas
directement — `[verify].solver_timeout_ms` et `RefinementConfig.timeout_ms`
s’y propagent.

---

## Fonctions de rang sur transitions gardées {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` accepte des paramètres
symboliques explicites, un prédicat de domaine, des arguments successeurs
gardés et une `ContextConfig`. Elle prouve que le domaine implique à la
fois un rang entier non négatif et la contrainte supplémentaire du
candidat. Pour chaque transition, le domaine et la garde de chemin doivent
impliquer que les arguments successeurs simultanés restent dans le domaine
et diminuent strictement le rang. La contrainte supplémentaire est prouvée,
jamais supposée pour masquer des contre-exemples.

Seul `Unsat` pour chaque obligation niée compte comme un succès. `false`
réfute le rang candidat ; il ne prouve pas la non-terminaison. Les
réponses `Unknown` du solveur et les modèles mal formés renvoient des
erreurs. Les paramètres doivent être des constantes symboliques distinctes,
et chaque successeur doit avoir exactement la sorte correspondante. Les
réglages de ressources s’appliquent à chaque obligation.

`RecursiveProgramVerifier::verify_termination` utilise le même vérificateur
avec les paramètres explicites de la fonction et ses auto-appels gardés.
Ce sont des API de modèle Rust ; elles ne certifient ni des corps source
arbitraires, ni des arêtes récursives omises, ni la récursion mutuelle, ni
la sémantique de débordement entier, ni le rejeu dans le noyau. Les
adaptateurs source doivent fournir chaque transition pertinente et tenir
compte de l’exécution intermédiaire.

### Vérification des corps de boucles structurés {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` vérifie un prédicat d’entrée
explicite, un invariant, un corps, une condition de sortie et une
postcondition. L’initialisation doit découler du prédicat d’entrée et des
types scalaires déclarés. La préservation vérifie l’invariant dans l’état
successeur effectif, et la suffisance à la sortie vérifie la
postcondition. `verify_termination_in_domain` utilise le même abaissement
de corps et le vérificateur de rang partagé pour prouver la
non-négativité, la clôture par le domaine et la décroissance stricte.
L’appelant doit également établir l’entrée dans le domaine fourni.

Le corps pris en charge se compose d’expressions `Int` et `Bool`,
d’affectations séquentielles, de liaisons locales simples à portée limitée,
de blocs et de branchements conditionnels. Chaque affectation lit l’état
précédent. Les branches fusionnent via des expressions conditionnelles
typées, préservant les deux chemins sans énumérer les combinaisons de
chemins ; les expressions finales de bloc et les liaisons masquées
conservent leur sens lexical. L’addition, la soustraction, la
multiplication et la négation exécutées doivent rester dans les bornes
d’un entier signé sur 64 bits à chaque étape intermédiaire. Les conditions
de branchement et les opérateurs booléens paresseux gardent ces obligations
de sûreté. Les termes de spécification utilisent l’arithmétique entière
mathématique sur des états source bornés.

Les noms inconnus, les types incompatibles et les effets non pris en
charge renvoient des erreurs. Les appels, les mutations de références ou
d’agrégats, les boucles imbriquées, les transferts de contrôle anticipés,
les gardes de motifs, la division, le reste et les opérations bit à bit
nécessitent une sémantique supplémentaire et sont rejetés. L’ancienne API
`verify_loop_invariant` ne fournit aucune hypothèse d’entrée au-delà des
types ; `verify_termination` ne fournit ni restriction de domaine ni
condition de sortie. Aucune des deux n’infère d’hypothèses manquantes à
partir de l’invariant ou du rang candidat. Ces API Rust vérifient le
fragment d’AST pris en charge ; elles ne certifient ni une sortie
quelconque du compilateur ni ne produisent de certificats du noyau.

### Conditions de cadre scalaires {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` utilise la même transition
source vérifiée pour prouver que chaque variable d’état hors de la liste
`modifies` conserve sa valeur d’origine au retour. Elle vérifie le corps
complet, y compris les blocs imbriqués, les branches, les variables
locales à portée limitée et la sûreté arithmétique intermédiaire. L’API
de commodité `verify_frame_condition` ne suppose que les types déclarés à
l’entrée. Les noms inconnus dans la liste `modifies` provoquent des
erreurs, et autoriser la modification de toutes les variables ne contourne
pas la validation du corps. Seule une obligation prouvée réussit ; les
contre-exemples et les résultats non concluants du solveur sont des
erreurs.

Il s’agit d’un cadre post-état pour le fragment scalaire pris en charge.
Une écriture temporaire suivie d’une restauration peut y satisfaire. Ce
n’est pas une garantie sur l’empreinte d’écriture, le repliement sur le
tas (heap aliasing) ni les interférences concurrentes ; les appels et les
effets mémoire nécessitent leur propre sémantique vérifiée avant que ces
API puissent les accepter.

---

## BisimulationConfig — équivalence coinductive {#bisimulationconfig-coinductive-equivalence}

**Propriétaire** : `verum_smt::coinductive::BisimulationChecker`.

**Portée** : le vérificateur d’observations au niveau des expressions
Rust. Un schéma de type source ne peut pas à lui seul établir un plus
grand point fixe ni la productivité.

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `max_depth` | `100` | Plafond strict sur le dépliage récursif des destructeurs. L’épuisement renvoie `Unknown`. |
| `timeout_ms` | `30 000` | Budget du solveur par requête. |
| `generate_counterexamples` | `true` | Lorsque `false`, laisse l’emplacement du contre-exemple à `None` pour économiser le travail de mise en forme — utile lorsque vous n’avez besoin que de la réponse booléenne. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` vérifie des observations finies ; l’épuisement est non concluant. `CoinductiveHypothesis` ne peut pas décharger des observations récursives non résolues. `GreatestFixpoint` nécessite un modèle résolu et renvoie un résultat inconnu dans l’API purement expressionnelle. `Hybrid` conserve ces limitations. |

### Coinduction sur un modèle typé {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` vérifie une relation candidate
`R` sur des paires d’états symboliques. Les représentations d’état gauche
et droite peuvent avoir des sortes différentes ; chaque état initial et
chaque successeur doit conserver la sorte de son côté. Chaque paire
d’observations doit avoir des sortes correspondantes.

Le modèle fournit les états initiaux, les paires d’observations et les
paires de successeurs. `verify(ContextConfig)` décharge ces obligations :

1. La paire initiale appartient à `R`.
2. Chaque paire dans `R` possède des observations égales, pour **chaque**
   paire d’observations.
3. Chaque paire de successeurs de chaque paire dans `R` appartient à `R`.

Ensemble, les deux dernières obligations énoncent `R ⊆ F(R)`, où `F`
conjoint l’égalité des observations avec l’appartenance de toutes les
paires de successeurs à son argument relationnel. Cet argument n’apparaît
que positivement, donc `F` est monotone. La coinduction donne alors
l’appartenance de la paire initiale au plus grand point fixe de `F`. Les
expressions peuvent dépendre des deux états symboliques : il s’agit d’un
modèle de leur comportement conjoint, et non d’une hypothèse
d’implémentations indépendantes.

Chaque obligation est vérifiée en demandant si sa négation est
satisfiable. Seul `Unsat` la décharge. `CandidateRefuted` identifie
l’obligation en échec et inclut un contre-exemple du solveur lorsqu’il est
disponible ; un candidat réfuté ne prouve pas que les états initiaux ne
sont pas équivalents. `Unknown` reste non concluant, et la politique de
ressources configurée s’applique à chaque requête du solveur.

Cela établit un théorème sur le modèle fourni. Relier les observations et
les successeurs à l’exécution source réelle, prouver la productivité et
rejouer les preuves dans le noyau de preuve Verum sont des obligations
séparées. Le vérificateur purement expressionnel ne construit pas cette
correspondance automatiquement.

---

## SepLogicConfig — logique de séparation {#seplogicconfig-separation-logic}

**Propriétaire** : `verum_smt::separation_logic::SepLogicEncoder`.

**Utilisé par** : vérification de forme du tas (listes chaînées, arbres,
prédicats de graphes).

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `entailment_timeout_ms` | `5 000` | Budget du solveur par implication logique (entailment). |
| `max_unfolding_depth` | `10` | Borne sur le dépliage des prédicats récursifs (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Contrôle `infer_frame` ; lorsque `false`, renvoie un échec typé afin que les appelants n’ayant besoin que de la validité de l’implication évitent le calcul du résidu (~30 % de réduction de l’encodeur sur les grands tas). |
| `enable_symbolic_execution` | `true` | Réservé — fonctionnalité non encore activée par défaut dans l’encodeur. |
| `enable_caching` | `true` | Réservé — l’infrastructure du cache d’encodage existe mais n’est pas encore lue. |

---

## UnsatCoreConfig — extraction de noyau minimal {#unsatcoreconfig-minimal-core-extraction}

**Propriétaire** : `verum_smt::unsat_core::UnsatCoreExtractor`.

**Utilisé par** : signalement d’erreurs de types de raffinement (quelles
clauses se contredisent ?), débogage de recherche de preuves.

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `minimize` | `true` | Itère pour trouver un noyau *minimal*. |
| `quick_extraction` | `false` | Échange la minimalité contre la vitesse — renvoie le premier noyau insatisfiable trouvé par le solveur. |
| `max_iterations` | `100` | Borne sur le nombre d’itérations de minimisation. |
| `timeout_ms` | `Some(10 000)` | Budget du solveur par extraction — regroupé dans le même `Params` qui définit `unsat_core: true`. |
| `proof_based` | `false` | Utilise l’API de preuve du solveur au lieu du suivi d’hypothèses — plus lent mais plus précis. |

---

## ParallelConfig — portefeuille et cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

**Propriétaire** : `verum_smt::parallel::ParallelSolver`.

**Utilisé par** : les modes `@verify(thorough)` et `@verify(certified)` —
plusieurs travailleurs de solveur entrent en course pour décharger le même
but.

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `num_workers` | `cpus()` | Nombre de threads travailleurs. |
| `strategies` | `default_strategies()` | Liste des stratégies par travailleur (logique, tactiques, graine). |
| `timeout_ms` | `Some(30 000)` | Délai d’expiration global. |
| `enable_sharing` | `true` | **Verrou général** — doit être `true` pour *tout* échange entre travailleurs. |
| `enable_lemma_exchange` | `true` | Verrou par fonctionnalité ; effectif uniquement lorsque `enable_sharing` vaut aussi `true`. |
| `race_mode` | `true` | Le premier qui termine arrête les autres. |
| `lemma_exchange_interval_ms` | `500` | Fréquence à laquelle les travailleurs échangent des clauses apprises. |
| `max_lemmas_per_exchange` | `10` | Borne sur la taille de la charge utile par tour. |
| `enable_cube_and_conquer` | `false` | Partitionnement de l’espace de recherche. |
| `cubes_per_worker` | `4` | Cible de partitionnement. |

**Recette — vérification déterministe** :

```toml
[verify.solver.parallel]
enable_sharing  = false   # aucun échange croisé
race_mode       = false   # tous les travailleurs terminent ; résultat stable
num_workers     = 1       # mono-thread pour une reproductibilité totale
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Propriétaire** : `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (sous-système d’optimisation modulo théories).

**Utilisé par** : optimisation modulo théories (raffinement au mieux,
résolution de contraintes souples pondérées).

| Champ | Par défaut | Effet |
|-------|------------|-------|
| `incremental` | `true` | Contrôle la manipulation de portée `push` / `pop`. Lorsque `false`, `push`/`pop` sont sans effet (appariés afin que la pile reste équilibrée). |
| `max_solutions` | `Some(100)` | Plafond pour l’énumération du front de Pareto. Non illimité — un front plus large que 100 est tronqué. |
| `timeout_ms` | `Some(30 000)` | Budget du solveur par requête. |
| `enable_cores` | `true` | Extrait les noyaux insatisfiables pour le débogage des contraintes souples. |
| `method` | `Lexicographic` | `Lexicographic` (par priorité) / `Pareto` (frontière) / `Independent` / `Box` (boîte englobante). |

---

## CacheConfig — cache des résultats de vérification {#cacheconfig-verification-result-cache}

**Propriétaire** : `verum_smt::verification_cache::VerificationCache`.

**Utilisé par** : réutilisation des résultats SMT entre compilations
(`.verum/verify-cache`).

| Champ | Par défaut | Effet |
|-------|-----------:|-------|
| `max_size` | `2 000` | Plafond d’entrées. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Plafond mémoire (octets `u64`). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Expiration des résultats (table TOML `std::time::Duration`). |
| `statistics_driven` | `true` | Lorsque `false`, met tout en cache. Lorsque `true`, conditionne les insertions aux statistiques du solveur. |
| `min_decisions_to_cache` | `1 000` | ≥ ce nombre de décisions SMT → mise en cache. |
| `min_conflicts_to_cache` | `100` | ≥ ce nombre de conflits → mise en cache. |
| `min_solve_time_ms` | `100` | ≥ cette durée écoulée → mise en cache. |
| `distributed_cache` | `None` | Table `DistributedCacheConfig` optionnelle (`{ s3_url, cache_dir, trust, verify_signatures }`) ; pour une simple chaîne d’URL, utilisez `[verify].distributed_cache` au niveau supérieur. |

La mise en cache guidée par les statistiques ne se déclenche que pour les
appelants passant par `VerificationCache::insert_with_stats`. Le chemin
par défaut `get_or_verify` utilise `insert` inconditionnellement, de sorte
que les seuils statistiques ci-dessus ne s’appliquent que lorsque les
appelants fournissent explicitement des statistiques.

---

## Discipline de portée des paramètres {#parameter-scope-discipline}

La couche SMT dispose de trois portées de paramètres distinctes qui ne
sont **pas interchangeables** — même pour une clé de paramètre identique :

| Portée | Mécanisme | Persistance |
|--------|-----------|-------------|
| Globale | Paramètre d’exécution global au processus | À l’échelle du processus ; l’appel le plus récent l’emporte. |
| Contexte | Options de construction du contexte de vérification | Appliquée lors de l’initialisation d’un nouveau contexte. |
| Requête | Paramètres de solveur par requête | Limitée à une unique invocation de vérification. |

Le placement vérifié de la portée pour chaque contrôle de vérification :

| Contrôle | Globale | Contexte | Requête |
|----------|:-------:|:--------:|:-------:|
| Plafond mémoire (`memory_limit_mb`) | Pris en charge | Ignoré | Achemine mal les requêtes |
| Graine de reproductibilité | Pris en charge | Partiel | Pris en charge |
| Sélection automatique de tactiques (`auto_tactics`) | Pris en charge | Pris en charge | Non pris en charge |
| Génération de preuves (`enable_proofs`) | Pris en charge | Pris en charge | Non pris en charge |
| Délai d’expiration (`timeout_ms`) | Partiel | Pris en charge | Pris en charge |
| Extraction de noyaux insatisfiables (`enable_unsat_cores`) | Non pris en charge | Pris en charge | Pris en charge — doit être regroupée dans le même lot de paramètres que le délai d’expiration |
| Stratégie de quantificateurs | n/a | n/a | Pris en charge (option par requête) |

:::warning{title="Ne vous fiez pas à votre intuition"}
Un paramètre qui semble définissable à n’importe quelle portée ne l’est
souvent pas. Le comportement d’ignorance silencieuse de l’adaptateur
implique qu’un mauvais choix produit un mode de défaillance où « la
configuration semble fonctionner », qui ne se révèle que sous forte charge
(`memory_max_size` en est l’exemple canonique : le définir sur `Config`
laisse la compilation réussir mais l’adaptateur ignore la limite ; le
définir sur `Solver` pousse l’adaptateur à mal acheminer des requêtes
simples).

Si vous ajoutez un nouveau paramètre au vérificateur, **vérifiez-le
empiriquement** à chaque portée avant de valider. La suite de conformité du
vérificateur inclut des tests de régression pour chaque paramètre câblé de
cette manière.
:::

### Les appels de paramètres du solveur sont destructifs {#solver-parameter-calls-are-destructive}

Un piège subtil à la frontière de l’adaptateur : appliquer un ensemble de
paramètres à une instance de solveur active *remplace* son état de
paramètres actuel. Le vérificateur regroupe chaque paramètre réglable par
solveur dans une seule application groupée par requête, afin que deux
appels adjacents ne puissent pas effacer accidentellement leurs réglages
mutuels. La suite de conformité comporte un test de régression qui fige ce
comportement de regroupement.

---

## Flux de travail courants {#common-workflows}

### Sensible à la latence (IDE / frappe continue) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # moins coûteux

[verify.solver.cache]
max_size          = 100_000  # fenêtre de réutilisation plus large
ttl               = { secs = 604_800, nanos = 0 }  # 7 jours (table std::time::Duration ; ou définissez [verify].cache_ttl = "7d")
```

### Compilations CI / production {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # supprime le non-déterminisme heuristique
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # déterminisme
race_mode         = false
num_workers       = 1
```

### Débogage approfondi des preuves {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # lent mais précis
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # aucune réutilisation de portée — état propre par requête
```

### Ultra-conservateur (livraison / artefacts certifiés) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Télémétrie et inspection {#telemetry-inspection}

Après une compilation avec `verum build --smt-stats` ou une exécution de
`verum verify`, inspectez ce que chaque réglage a réellement produit :

```bash
verum smt-stats              # lisible par un humain
verum smt-stats --json       # lisible par une machine
verum smt-stats --reset
```

La sortie inclut le nombre total de buts, les temps de résolution moyen et
total, les issues, les compteurs de répartition par stratégie, l’état de
la validation croisée ainsi que, par théorie, le nombre de buts, le
pourcentage résolu et la moyenne en millisecondes. Utilisez-la pour valider
qu’une modification de réglage a bien eu l’effet attendu avant de valider le
manifeste dans votre dépôt.

---

## Voir aussi {#see-also}

- **[Architecture → Intégration SMT](/fr/docs/architecture/smt-integration)** —
  comment les configurations circulent de la session au solveur.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml)** —
  schéma complet de `[verify]`.
- **[Vérification → Routage SMT](./smt-routing.md)** —
  logique de sélection du backend par théorie.
- **[Vérification → Performance](./performance.md)** —
  compromis coût / complétude entre les stratégies.
- **[Vérification → Flux de travail CLI](./cli-workflow.md)** —
  surcharges par invocation et gestion du budget.
