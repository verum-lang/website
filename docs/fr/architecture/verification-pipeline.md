---
sidebar_position: 8
title: Pipeline de vérification
description: "Le sous-système de vérification SMT — VCGen, routage, portefeuille, extraction de preuves, mise en cache."
locale: "fr"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "8382ac41064143a8"
slug: "/fr/docs/architecture/verification-pipeline"
---

# Pipeline de vérification {#verification-pipeline}

Cette page documente l’architecture interne du **sous-système de vérification
SMT** de Verum à l’intention des développeurs du compilateur. Le sous-système
possède deux points d’invocation dans le pipeline de compilation :

:::note{title="Le choix du solveur est un détail d'implémentation"}
La couche langage dialogue avec un backend SMT abstrait. La version
actuelle répartit les requêtes vers un ou plusieurs adaptateurs de solveurs via
le routeur de capacités ; un solveur natif Verum figure sur la feuille de route.
Les noms de solveurs spécifiques mentionnés ci-dessous sont des notes sur
l’implémentation actuelle et ne font pas partie du contrat du langage Verum.
:::

- **Phase 3a — vérification des contrats** — décharge les littéraux
  `contract#"..."` avant que le vérificateur de types ne voie la fonction
  annotée.
- **Phase 4 — vérification des raffinements / dépendante** — s’exécute comme
  une sous-étape de l’analyse sémantique (le `DependentVerifier`), collectant
  les obligations de types de raffinement, les clauses `ensures` / `requires`
  et les invariants de boucle.

Les résultats de ces deux étapes alimentent la génération de code VBC (Verum
Bytecode) de la Phase 5 sous forme d’indices de promotion de niveau et
d’élimination des contrôles de bornes. Pour le modèle orienté utilisateur, voir
**[Vérification graduelle](/fr/docs/verification/gradual-verification)** ; pour
la politique de sélection des solveurs, voir **[Routage SMT](/fr/docs/verification/smt-routing)**.

## Aperçu des sous-phases {#sub-phase-overview}

La numérotation interne (5.1–5.7) ci-dessous correspond aux étapes internes
propres au sous-système — le travail du solveur, et non les phases publiques
du pipeline.

| Sous-phase | Étape | Résumé |
|---|---|---|
| **5.1** | Collecte des obligations | types de raffinement, `requires` / `ensures`, invariants de boucle, indices CBGR |
| **5.2** | Encodage SMT | `verum_smt::expr_to_smtlib` + injection des définitions reflétées |
| **5.3** | Routeur de capacités | classification par théories → adaptateur / portefeuille |
| **5.4** | Exécuteur | synchrone / portefeuille / validation croisée, délai maximal par obligation |
| **5.5** | Extraction de preuves et certification | journal du solveur → terme de preuve Verum (vérifié mécaniquement si `@verify(certified)`) |
| **5.6** | Mise en cache | empreinte SMT-LIB → résultat, `target/smt-cache/` |
| **5.7** | Élimination des bornes et indices CBGR | informe la Phase 6 des accès tableau prouvés sûrs et des niveaux de référence |

```mermaid
flowchart TD
    IN[["HIR vérifié<br/>(issu de la phase 4)"]]
    S1["5.1 · Collecte des obligations<br/><i>raffinements, ensures/requires,<br/>invariants de boucle, indices CBGR</i>"]
    S2["5.2 · Encodage SMT<br/><i>expr_to_smtlib + définitions reflétées</i>"]
    S3["5.3 · Routeur de capacités<br/><i>classification par théories →<br/>adaptateur / portefeuille</i>"]
    S4["5.4 · Exécuteur<br/><i>synchrone · portefeuille ·<br/>validation croisée · délai maximal</i>"]
    S5["5.5 · Extraction de preuves et certification<br/><i>journal du solveur → terme de preuve Verum</i>"]
    S6["5.6 · Mise en cache<br/><i>empreinte SMT-LIB → résultat</i>"]
    S7["5.7 · Élimination des bornes et indices CBGR<br/><i>accès tableau sûrs · niveaux</i>"]
    OUT[["HIR annoté + certificats de preuve"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Collecte des obligations {#5-1-obligation-collection}

Parcourt le HIR typé et émet une `VerificationObligation` pour chaque
assertion logique devant être satisfaite :

Chaque `VerificationObligation` porte un identifiant, une catégorie (`kind`), les
liaisons visibles dans la portée qui constituent son contexte, un prédicat
objectif, l’intervalle source dont elle provient et un mode de vérification
(`runtime` / `static` / `smt` / `portfolio` / `certified`).

L’énumération `ObligationKind` couvre chaque raison pouvant déclencher une
obligation :

| Catégorie | Source |
|---|---|
| `RefinementWellFormed` | Un type de raffinement tel que `Int { self > 0 }`. |
| `RefinementSubsumption` | Une frontière de rétrécissement / sous-typage. |
| `Precondition` | Une clause `where requires`. |
| `Postcondition` | Une clause `where ensures`. |
| `LoopInvariant` | Une clause `invariant`. |
| `LoopTermination` | Une clause `decreases`. |
| `ArrayBounds` | Un accès `xs[i]` avec un indice non trivial. |
| `ContextCapability` | Une vérification de subsomption de capacité. |
| `ReferencePromotion` | Requête de promotion de niveau (`&T → &checked T`). |
| `PatternExhaustiveness` | Une vérification d’exhaustivité de `match`. |

Sources : `verum_compiler::phases::verification_phase::collect_obligations`
ainsi que des points d’accroche dans `verum_types::infer` qui émettent des
obligations pendant l’analyse de flot.

## 5.2 — Encodage SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` traduit les expressions Verum en SMT-LIB 2.6. Le
traducteur gère :

- Types primitifs → sortes SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Types algébriques de données → `declare-datatypes` SMT.
- Prédicats reflétés → `declare-fun` plus un axiome définitoire quantifié
  universellement (sans encodage récursif).
- Instanciations génériques → sortes SMT monomorphisées.
- Types cubiques / de chemin → projetés vers leur contenu computationnel.

Injection des définitions reflétées : le sous-ensemble des fonctions reflétées
accessibles depuis l’obligation courante est collecté (par fermeture
transitive), et leurs corps sont émis sous forme de `(define-fun-rec …)` avant
le `(assert (not goal))` de l’obligation.

## 5.3 — Routeur de capacités {#5-3-capability-router}

`verum_smt::capability_router` classe chaque obligation selon son usage des
théories. Le classifieur parcourt l’AST de l’objectif et l’étiquette avec les
théories qu’il sollicite ; le routeur associe ensuite cet ensemble de théories
à un choix d’adaptateur.

| Forme d’AST rencontrée | Étiquette de théorie ajoutée |
|---|---|
| Add / Sub / Mul | LIA |
| Mul de deux non-constantes | NIA (non linéaire) |
| Bit-and / Bit-or / Shift | BV |
| Index / Length | Array |
| Concat / Matches | String |
| Forall / Exists | Quantifier |

La correspondance entre l’ensemble d’étiquettes obtenu et le choix d’adaptateur
suit les règles ci-dessous. Le routeur ne nomme aucun solveur particulier — il
sélectionne l’adaptateur le mieux classé dont les capacités déclarées couvrent
l’ensemble d’étiquettes. Lorsque le mode portefeuille est actif, plusieurs
adaptateurs concourent en parallèle.

| Ensemble d’étiquettes | Choix d’adaptateur |
|---|---|
| Sous-ensemble de `LIA ∪ BV ∪ Array ∪ Quantifier` | Adaptateur le plus performant en arithmétique linéaire. |
| Contient `String` ou `NIA` | Adaptateur le plus performant sur ces théories. |
| Contient `FiniteModelFinding` | Adaptateur annonçant la recherche de modèles finis. |
| Sinon (et mode portefeuille activé) | Met en concurrence les adaptateurs disponibles en parallèle. |
| Sinon | Adaptateur classé par défaut. |

## 5.4 — Exécuteur {#5-4-executor}

Trois stratégies d’exécution :

| Mode | Comportement | Déclencheur |
|---|---|---|
| **Single** | Envoie au solveur choisi par le routeur ; attend le résultat | `@verify(formal)` |
| **Portfolio** | Les deux solveurs plus la recherche de preuve en parallèle ; la première réponse l’emporte | `@verify(thorough)` / `@verify(reliable)` |
| **Cross-validate** | Portefeuille plus une technique orthogonale ; exige l’accord ; erreur en cas de désaccord | `@verify(certified)` |

Délai maximal : 5 s par défaut par obligation, configurable via
`verum.toml [verify] solver_timeout_ms`. En cas de dépassement du délai, la
stratégie de repli (`other-solver` par défaut) réessaie avec le solveur non
privilégié.

## 5.5 — Extraction de preuves et certification {#5-5-proof-extraction-certification}

Pour les obligations `@verify(certified)` :

1. Il est demandé au solveur d’émettre un journal de preuve (`(set-option :produce-proofs true)`).
2. Le journal est analysé en un AST d’étapes d’inférence.
3. Les étapes sont normalisées dans l’énumération `ProofTerm` de Verum :

```verum
type ProofTerm is
    | ByAssumption(obligation_id: UInt64)
    | ByReflexivity
    | BySymmetry(Heap<ProofTerm>)
    | ByTransitivity { left: Heap<ProofTerm>, right: Heap<ProofTerm> }
    | ByInduction    { base: Heap<ProofTerm>, step: Heap<ProofTerm> }
    | ByTactic       { name: Text, args: List<ProofTerm> }
    | ByAxiom        { axiom: Text }
    | BySubst        { lhs: Expr, rhs: Expr, proof: Heap<ProofTerm> }
    | ByCase         { scrutinee: Expr, arms: List<ProofTerm> };
```

4. Un vérificateur contrôle chaque étape par rapport aux axiomes et au
   contexte — c’est la vérification mécanique.
5. En cas de succès, le terme de preuve est sérialisé dans la section
   `proof_certificates` de l’archive VBC.

**Effacement des preuves** (par défaut, contrôlé par `[codegen] proof_erasure`) :
les termes de preuve sont marqués et retirés avant la génération de code VBC de
la Phase 5. Le binaire final ne supporte **aucun coût de vérification de preuve à
l’exécution** — seules subsistent les métadonnées nécessaires pour reconstruire
les preuves hors ligne.

## 5.6 — Mise en cache {#5-6-caching}

**Clé** : SHA-256 du texte de la requête SMT-LIB plus le tuple de version du
solveur.

**Stockage** : `target/smt-cache/`, un fichier par obligation, la valeur étant
`Result` (sat / unsat / unknown / timeout) plus un bloc binaire de preuve
optionnel.

**Invalidation** :
- Modification du texte de l’obligation → nouveau hachage, aucun succès en cache.
- Mise à niveau du solveur → discordance du tuple de version, invalidation.
- Manuelle : supprimer `target/.verum-cache/smt/` ou exécuter `verum clean --all`.

Taux de succès observé : 60–70 % sur des compilations incrémentales typiques.

## 5.7 — Élimination des bornes et indices CBGR {#5-7-bounds-elimination-cbgr-hints}

Les résultats du vérificateur sont transmis vers l’avant à la génération de
code VBC de la Phase 5 et à la monomorphisation de la Phase 6 :

- **Élimination des bornes de tableau** : si le solveur prouve `i < xs.len()`
  pour chaque site d’appel, le contrôle de bornes est supprimé avant la
  génération de code.
- **Promotion de niveau de référence** : si l’analyse d’échappement et les
  résultats de raffinement prouvent qu’une référence `&T` n’est jamais stockée
  au-delà de sa portée, elle est promue en `&checked T` — la génération de
  code émet `RefChecked` au lieu de `Ref`, à coût nul.
- **Élision de capacité** : un `Database with [Read]` qui n’atteint jamais une
  méthode exigeant `Write` ignore le contrôle de capacité.

La sortie du sous-système transporte une `HintTable` consommée par la
génération de code VBC et par des passes ultérieures tenant compte des
raffinements (`passes/cbgr_integration.rs`).

## Performance {#performance}

Mesures empiriques sur un projet mixte de 50 K-LOC, Apple M3 Max :

| Mélange de théories | Nombre | Médiane (ms) | p95 | Répartition par adaptateur |
|---|---:|---:|---:|---|
| LIA uniquement | 2 100 | 8 | 35 | adaptateur d’arithmétique linéaire |
| LIA + bitvector | 940 | 14 | 60 | adaptateur d’arithmétique linéaire |
| LIA + string | 110 | 45 | 180 | adaptateur compatible chaînes |
| Non linéaire (NIA) | 42 | 320 | 1800 | adaptateur compatible non linéaire |
| Cubique / chemin | 18 | 120 | 400 | tactique cubique → couche SMT |
| **global** | 3 210 | 12 | 85 | — |

## Télémétrie {#telemetry}

`VERUM_SMT_TELEMETRY=1` émet un flux JSONL vers
`.verum/telemetry/routing.jsonl` :

```json
{"obligation": "search/postcond#3", "theories": ["lia","array"], "routed": "primary", "ms": 8, "result": "unsat"}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "string-capable", "ms": 72, "result": "unsat"}
{"obligation": "crypto/invariant#7", "theories": ["lia","bv"], "routed": "portfolio", "primary_ms": 20, "complementary_ms": 35, "agreed": true}
```

Utilisé pour ajuster le routeur de capacités et détecter les régressions lors
des mises à niveau de solveurs.

## Noyau de confiance {#trusted-kernel}

La vérification dispose de chemins de contrôle distincts. Le calcul nommé
`CoreTerm` est vérifié par `verum_kernel` ; les certificats portables utilisent
le calcul plus restreint `verum_proof` avec des vérificateurs direct et par
normalisation par évaluation. Un rejeu Lean indépendant couvre une sélection de
formes de certificats portables. Le succès d’une vérification dans une
représentation n’établit pas la couverture de l’autre.

### API de vérification {#checking-apis}

| Point d’entrée | Rôle |
|---|---|
| `infer` | Inférer le type d’un terme nommé à partir de son contexte et de son registre d’axiomes. |
| `verify_full` | Vérifier la bonne formation de l’objectif et comparer le type de la preuve à l’objectif dans le fragment sans inductifs. |
| `infer_with_inductives` | Inférer avec un registre explicite de déclarations inductives. |
| `verify_with_inductives` | Vérifier la bonne formation de l’objectif et une preuve par rapport à ce registre. |
| `replay_smt_cert` | Reconstruire le témoin d’un certificat pris en charge ; un verdict du solveur seul est insuffisant. |

L’élimination inductive ordinaire vérifie la famille complète de branches,
l’appartenance des constructeurs, l’instanciation des paramètres et les
hypothèses récursives. Les constructeurs portent leur déclaration propriétaire ;
une variable locale portant la même orthographe n’est pas un constructeur. Les
champs récursifs proviennent de la déclaration avant la substitution de
paramètres. La récursion imbriquée exige une positivité stricte vérifiée à
partir de la définition du conteneur, plutôt que supposée à partir de son nom.

La conversion de types préserve la liaison lexicale et distingue les variables
libres des variables liées. Les paramètres de type et les champs de
constructeurs doivent respecter l’univers de la déclaration. Le schéma de
déclaration ne fournit pas encore un télescope séparé de paramètres d’univers
pour chaque paramètre de type de données.

Les déclarations sont vérifiées avant admission. Les définitions transparentes
doivent avoir des corps clos et bien typés à leurs types déclarés. Les types
inductifs mutuellement dépendants sont admis atomiquement après vérification
des types de champs, des bornes d’univers, de la portée des paramètres et de la
positivité stricte vis-à-vis de chaque membre du groupe. Les noms de types
inconnus constituent des erreurs. Les registres conservent les identités de
dépendance et rejettent un environnement ultérieur qui remplace une dépendance
par une autre déclaration portant le même nom.

L’élimination de quotient prend en charge les applications respectant la
relation vers un type de résultat constant. `QuotElim` porte une preuve
`respect` explicite : des entrées reliées doivent produire des sorties égales.
La formation, l’introduction, la fonction de cas et cette preuve sont vérifiées
dans le noyau. Un motif de quotient véritablement dépendant est refusé tant
que la cohérence du transport dépendant n’est pas prise en charge. Le transport
ordinaire vérifie que le chemin relie les types et que la valeur habite son
type source.

### Base informatique de confiance {#trusted-computing-base}

Une affirmation de preuve dépend du vérificateur effectivement invoqué, de son
implémentation et de son environnement d’exécution, ainsi que de toutes les
hypothèses fournies via son contexte ou son registre d’axiomes. Le rejeu
indépendant n’ajoute un contrôle distinct que pour l’énoncé exact et la
représentation de certificat qu’il accepte. Le compilateur Rust, les dépendances
liées et l’environnement d’exécution restent intégrés à la frontière de
vérification native.

Les tactiques, l’élaboration et la recherche par solveur sont destinées à
produire des éléments de preuve en vue d’une vérification. Leur sortie, une
entrée d’audit ou un arbre de preuve diagnostique reconstruit ne constituent pas
en eux-mêmes une acceptation de preuve. Voir [honnêteté des preuves](/fr/docs/verification/proof-honesty)
pour la distinction entre élément de preuve et métadonnées d’audit.

### Limitations actuelles {#current-limitations}

L’élimination inductive supérieure est refusée car l’API à termes nommés ne
vérifie pas encore la preuve de cohérence de chemin requise. Ses données de
déclaration et de signature ne doivent pas être interprétées comme une preuve
inductive supérieure acceptée.

Le calcul de certificats portables prend en charge les déclarations inductives
du premier ordre, les constructeurs propriétaires, l’induction dépendante et
les définitions locales transparentes. Ses vérificateurs par substitution et
par normalisation par évaluation ainsi que le vérificateur de référence Lean
indépendant rejouent ce fragment. Les champs récursifs directs reçoivent des
hypothèses d’induction explicites. Les types des champs de constructeurs
peuvent dépendre des champs précédents ; la construction substitue leurs
valeurs effectives, et l’induction préserve ces dépendances tout en insérant
les hypothèses récursives. Les auto-références et les références anticipées
dans les types de champs sont rejetées. Les familles indexées portent un
télescope d’indices vérifié, des indices de résultat de constructeur et des
champs récursifs directs à des indices explicites. Leurs motifs d’induction
quantifient à la fois sur les indices et sur les valeurs. Les groupes
mutuellement récursifs ainsi que la récursion imbriquée ou à valeur fonctionnelle
restent hors de ce fragment portable. Les déclarations nommées doivent être
traduites et vérifiées ; elles ne deviennent pas automatiquement des certificats
portables. L’élimination générale de types enregistrement dépendants et les
contrôles à preuve altérée sont rejoués par
`verification/certificates/check_dependent_constructors.py`. La préservation
générale de longueur de vecteurs indexés et les contrôles d’indices malformés
sont rejoués par `verification/certificates/check_indexed_induction.py`.

L’introduction de paires dépendantes utilise la famille attendue : pour un
objectif `Σ(y : A). B(y)`, le vérificateur contrôle la première valeur au type
`A` et la seconde au type `B(first)`. Ce type attendu se propage à travers les
fonctions, les arguments, les champs de constructeurs, les branches d’induction
et l’élimination d’identité. Un témoin apparié à une preuve portant sur une
autre valeur est rejeté. Les algorithmes portables de substitution et de
normalisation par évaluation ainsi que le rejeu Lean indépendant vérifient ces
règles. Cela n’établit pas la correction complète du vérificateur ni n’étend
la grammaire prise en charge des déclarations inductives.

Les familles attendues atteignent également les introductions via des
définitions locales transparentes, y compris les chaînes d’alias et les
utilisations sous des lieurs ultérieurs. Chaque définition est vérifiée avant
utilisation, même lorsqu’elle reste inutilisée. Cela ne raffine pas le type
déclaré d’un résultat de fonction arbitraire ni d’une hypothèse de contexte :
ceux-ci conservent leurs types énoncés. Normaliser une expression non vérifiée
effacerait des obligations pertinentes.

Le vérificateur de référence Lean utilise des opérations totales pour le
parcours de lieurs, la substitution et la réduction faible en tête bornée par
carburant. Des preuves générales établissent la composition des parcours,
l’annulation élévation/abaissement et la substitution après insertion d’un
lieur frais, y compris dans les champs de types de données imbriqués. Ces
preuves concernent les opérations exécutables sur les termes ; la préservation
du typage, l’algorithme complet de vérification et la correspondance avec
l’implémentation Rust restent des obligations distinctes. Le module de preuve
est `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` prouve la préservation de la portée par
extension de contexte, élévation et substitution, et que tout certificat
accepté par le vérificateur de référence possède une preuve close et un
objectif clos. L’admission native et le rejeu indépendant vérifient la portée
avant la normalisation. La portée établit que les variables sont liées ; elle
n’établit ni le typage ni la correction logique.

`VerumExternalReplay.ReductionScope` prouve que toute réduction faible en tête
bornée par carburant préserve la portée, y compris l’induction sur les
constructeurs et les exécutions tronquées.
`VerumExternalReplay.ReductionSemantics` relie chaque résultat de l’évaluateur
à une suite finie d’étapes explicites bêta, let, projection, transport
d’identité et induction. Les règles ne supposent pas la correction de
l’évaluateur. L’épuisement du carburant peut laisser un terme réductible, de
sorte que l’accessibilité n’implique pas la normalité. Ces résultats n’établissent
pas encore la préservation du typage ni la correspondance avec le vérificateur Rust.

Les certificats de politique d’exécution vérifient également l’identité
conditionnelle d’action et de continuation, la préservation des files
étrangères, le refus de crédit après erreur ou déroulement (`unwind`), et la
préservation des reçus à travers l’interprétation. Une interprétation échouée
reste inadmissible après les transformations ultérieures. La confirmation de
transport et l’éligibilité au crédit de résultat sont des faits distincts. Ce
sont des lois générales du modèle de politique explicite, vérifiées aux côtés
de contrôles de rejet de politique altérée ; la correspondance avec le code
applicatif, la consommation affine, la fidélité des adaptateurs et la livraison
durable restent des obligations distinctes. Le point d’entrée reproductible est
`verification/certificates/check_dispatch_contract.py`.

La localité du support des candidats est vérifiée comme un contrat conditionnel
séparé. Pour un candidat valide fixé, la préservation de l’appartenance et des
témoins de support sur un domaine admis non vide préserve l’admission de ce
même domaine. Le support temporel et le support événementiel peuvent avoir des
témoins différents. La sélection dans l’ensemble éligible conserve l’appartenance
à l’univers complet de la situation ; la comparaison d’identité exige le même
domaine et le même contexte de notation. Ces lois au niveau des prédicats ne
prouvent ni les seuils arithmétiques, ni la confiance statistique, ni la
complétude de l’optimiseur, ni la correspondance applicative. L’extension de
l’univers complet peut modifier le coût de sélection. Le point d’entrée
reproductible du vérificateur est
`verification/certificates/check_candidate_locality.py`.

La préservation générale de l’exécution finie et de l’observation est vérifiée
à l’aide de ce fragment. L’énoncé exige la commutation des pas pour chaque
action admissible exécutée et préserve les états visités, la terminaison et les
charges utiles de refus. Il n’établit ni la sélection de programme, ni
l’apprentissage, ni les effets externes réels, ni la correspondance d’une
implémentation arbitraire avec ces prémisses. Voir
[certificats généraux de trace](/fr/docs/architecture/differential-lean-checker#general-trace-certificates).

L’initialisation rétrospective possède un critère constructif : sur chaque
fibre d’historique accessible occupée, l’état interrogé possède une valeur
compatible unique si et seulement si la requête est constante sur cette fibre.
Aucune valeur n’est requise pour un diagnostic inaccessible. Le raffinement
transporte la famille complète d’états compatibles en conservant chaque témoin
d’historique ; il ne sélectionne pas de représentant arbitraire et ne
réinitialise pas l’état à une valeur par défaut. Ces énoncés sont prouvés dans
`VerumExternalReplay.DiagnosticFactorization` et rejoués nativement via
`verification/certificates/check_diagnostic_fibres.py`. Le critère d’unicité
ne fournit pas en lui-même un algorithme exécutable de reconstruction.

Les transports exacts en une étape se composent également : si chaque plongement
commute avec son exécution partielle via `Option.map`, leur composé le fait
aussi. La définition est préservée et reflétée ; l’injectivité du composé exige
en outre l’injectivité des deux plongements. Ces lois conditionnelles disposent
de preuves Lean directes dans `VerumExternalReplay.ExactTransports` et d’un
rejeu portable via `verification/certificates/check_exact_transports.py`. Elles
ne vérifient ni une grammaire d’acquisition, ni un apprenant, ni une
implémentation, ni une généralisation empirique.

Les programmes finis typés à registres disposent d’un théorème distinct de
préservation structurelle dans `VerumExternalReplay.TypedPrograms`. Les
références indexées par le contexte autorisent les entrées et les registres
précédents, y compris les résultats intermédiaires partagés ; les listes
d’arguments hétérogènes imposent la signature de chaque primitive. La
traduction développe chaque primitive source en un programme cible fini, avec
substitution évitant la capture et raccordement de continuation. Sous
correspondance exacte des primitives et des littéraux, le théorème préserve
intégralement le résultat d’exécution `Option` sur chaque entrée traduite, y
compris l’échec à une instruction dont le résultat est inutilisé.

Les sortes source et cible peuvent différer, et plusieurs sortes source peuvent
correspondre à une même sorte cible. Le réétiquetage des registres préserve les
positions, et les programmes développés peuvent utiliser des sortes
intermédiaires hors de l’image de cette application. La définition est préservée
et reflétée ; la réflexion d’un résultat particulier exige en outre une
traduction de valeurs injective pour cette sorte de résultat. Ces énoncés
couvrent les opérations partielles déterministes pures et les programmes finis
stricts. Ils n’établissent ni les effets, ni l’exécution récursive, ni les coûts
en ressources, ni la correspondance compilateur/environnement d’exécution. Le
rejeu et les contrôles à preuve altérée sont disponibles via
`verification/external/lean/check_typed_programs.py`.

`ProgramTotality` dérive des conditions de succès exactes à partir de cette RI
typée. Un certificat fournit une précondition d’entrée et une relation de
sortie ; sa plus faible précondition est satisfaite exactement lorsque
l’évaluateur existant renvoie une valeur satisfaisant cette relation. Les
preuves de domaine des primitives se composent avec les contrats de
continuation et le raccordement prouvé de programmes. La même condition
s’applique à travers l’abaissement du code fini, de sorte que les appels
inutilisés qui échouent, les opérandes non résolus et les appelés absents ne
peuvent pas disparaître d’un argument de totalité. Les conditions closes sont
décidables lorsque le prédicat de sortie est décidable. Ces lois couvrent le
code fini strict ; l’achèvement natif des ressources, l’exécution récursive et
la correspondance Branch/Fold nécessitent des preuves distinctes.

Le calcul portable natif vérifie la même loi générale de préservation de
macros, y compris ses corollaires de définition et de réflexion injective des
résultats. Les références indexées par le contexte, les environnements
hétérogènes, la substitution et le raccordement de continuation sont des
définitions ordinaires vérifiées. Les environnements sont des produits
dépendants dérivés ; les preuves utilisent l’induction structurelle et le
transport d’identité sans supposer l’extensionalité fonctionnelle. Les deux
algorithmes natifs et le vérificateur indépendant de rejeu Lean valident les
certificats générés via `verification/certificates/check_typed_programs.py`. Les
contrôles à preuve modifiée rejettent l’omission des prémisses de correspondance
et d’injectivité. Les contrôles d’exécution couvrent les sortes source
fusionnées, les sortes intermédiaires propres à la cible, les instructions
inutilisées en échec et la capture de registres.

Le certificat natif quantifie sur les porteurs de sortes et de valeurs de
l’univers de base ; le théorème Lean direct autorise des niveaux d’univers
indépendants. Ce sont des résultats de préservation de modèle. La
correspondance avec l’élaboration du langage source et le véritable
compilateur/environnement d’exécution reste une obligation distincte. Un
producteur de certificats nommé n’est pas l’élaborateur du langage source Verum.

Les observateurs partiels purs utilisent un état initial, une opération de mise
à jour et une opération de lecture distincte. Le rejeu concorde avec le pliage
en ligne sur tout historique fini ordonné d’événements. La commutation de l’état
initial, de la mise à jour et de la lecture implique la préservation exacte de
l’observation et la réflexion de la définition ; ces transports se composent. Les
produits exigent les deux composantes : leurs domaines de mise à jour et de
lecture sont les intersections des domaines respectifs des composantes. Une
lecture indéfinie ne bloque pas silencieusement les mises à jour d’état, et un
produit en attente ne peut pas renvoyer la sortie d’une seule composante.

Les observateurs peuvent partager l’exécution des mises à jour lorsqu’ils ont
des états initiaux égaux et des mises à jour partielles déterministes pures
extensionnellement égales sur le même historique ordonné.
`VerumExternalReplay/SharedUpdates.lean` prouve que chaque lecture distincte
reçoit le même état résultant. Une mise à jour échouée conserve sa première
position d’échec, son état précédent, son événement d’entrée et son erreur ;
l’ajout d’événements ne peut ni effacer ni remplacer ce refus. Des noms,
hachages ou sorties échantillonnées égaux n’établissent pas la prémisse, et un
état hôte mutable caché l’invalide. Ces lois justifient la factorisation du
calcul du modèle ; la propriété native, l’ordonnancement et les coûts en
ressources nécessitent encore des preuves de correspondance indépendantes.

`VerumExternalReplay/SealedAppend.lean` lie la preuve d’ajout vérifiée à la
source, aux identités exactes de l’historique prédécesseur et successeur, ainsi
qu’à la longueur complète du préfixe. Des contenus égaux sous des identités
différentes n’autorisent pas la réutilisation. L’absence de preuve sélectionne
le balayage existant ; une preuve discordante refuse la frontière. L’induction
sur des frontières acceptées contiguës préserve la source et les événements
d’origine. Poursuivre l’évaluateur de mise à jour existant sur le suffixe exact
préserve son résultat, y compris le premier refus. Ces lois exigent des
historiques immuables et une égalité d’événements légitime et stable ; un `Arc`
ne prouve en soi aucune de ces deux prémisses. La comptabilisation native du
travail et la propriété conservée restent des vérifications distinctes.

`VerumExternalReplay/PersistentEvents.lean` relie les forêts de blocs immuables
aux listes ordonnées d’événements. Chaque branche doit mettre en cache son
nombre exact d’événements, et la longueur externe d’un instantané doit égaler
la somme sur ses racines. Sous ces invariants, la recherche dans l’arbre et
dans l’instantané concorde avec l’indexation de liste, y compris à la borne
finale. Les fusions ordonnées avec retenue préservent le prédécesseur suivi du
nouveau suffixe ; les ajouts achevés préservent les anciens indices et exposent
les indices du suffixe au bon décalage. Poursuivre l’évaluateur de mise à jour
partagé préserve donc son résultat et son premier refus. Des tailles de blocs
différentes et des embranchements (`forks`) conservés ne modifient pas la
séquence d’événements. Lier les identités d’événements aux véritables
propriétaires à l’exécution, vérifier les transitions natives et justifier les
bornes d’équilibre ou de ressources constituent des obligations distinctes. Ces
lois de représentation ne remplacent pas la vérification payée d’égalité de
préfixe.

`check_persistent_history_export.py` vérifie les opérations natives figées
d’ajout par rapport à cette représentation, en conservant les identités exactes
d’instantané, de nœud et de propriétaire d’entrée. Il vérifie les refus de
travail, l’ordre de publication, l’indexation et les décomptes de propriétaires
conservés ; les capacités de stockage rapportées ne sont vérifiées qu’en tant
que bornes inférieures. Des champs de cycle de vie manquants ou des schémas
inconnus refusent le rejeu. Le schéma étendu des cas limites vérifie également
les propriétaires d’ajout renvoyés, l’empoisonnement après un déroulement du
compteur de travail, le comportement de réessai et les bornes d’itérateurs
mixtes avant/arrière. Les étiquettes ne remplacent pas l’identité du
propriétaire ; la durée de vie du curseur suit les opérations enregistrées. Ces
exports finis utilisent des origines abstraites et n’établissent ni la propriété
physique à l’exécution, ni le comportement arbitraire en cas de panique, ni la
correction de l’ensemble du moteur.

`check_periodic_routing_export.py` vérifie une projection native distincte de
routage automatique : chaque action physique reçoit au plus son unique bail
d’acquisition, les frontières périodiques préservent le propriétaire en attente,
et un premier refus de rétention demeure persistant. Les reçus réglés doivent
conserver leurs attributions réelles et concorder avec les totaux du registre.
Des exécutions natives indépendantes couvrent le droit nul, un matérialiseur en
pause et le refus de capacité sur plusieurs fenêtres de rétention. Ces
exécutions ne comportent pas de titulaires installés ; elles n’établissent ni
la rétention de titulaires ou les décisions de préjudice, ni la propriété cachée
de la VM, ni un théorème universel de raffinement.

`VerumExternalReplay/ObservableLasso.lean` couvre une trajectoire d’état finie
autonome qui se referme en revenant à un état antérieur. Pour des états `0..n-1`
se refermant en `r`, la projection chronologique `i mod p` préserve exactement
chaque transition lorsque la période positive `p` divise `n-r`. Faire
correspondre l’étiquette exacte de chaque état à l’étiquette en `i mod p`
préserve alors toutes les observations finies à travers le modèle d’exécution
partagé. Un transitoire interne invisible est autorisé : des états
`0,1,2,1,2,…` avec des étiquettes `0,1,0` produisent le cycle observable pur
`0,1,0,1,…`.

Le plus petit candidat valide est la plus petite période positive de l’ensemble
du mot observable infini. Réciproquement, toute période observable pure positive
implique que la longueur brute du cycle est un candidat valide, de sorte que le
rejet exhaustif de la famille bornée de candidats prouve l’absence de
périodicité pure. La preuve utilise la périodicité modulo les restes et les
plus grands diviseurs communs ; elle n’infère pas une période à partir d’un
seul échantillon fini. Une période observable arbitraire non minimale n’a pas
nécessairement à diviser la longueur concrète du cycle. L’utilisation native
exige un porteur clos complet, des étiquettes immuables exactes et la
correspondance avec l’exécution réelle des mises à jour et des lectures. La
liaison de révision et la propriété courante de publication constituent des
obligations supplémentaires ; ces résultats n’établissent ni la période d’un
environnement physique ni l’efficacité d’acquisition.

La construction de l’observateur spécialise le théorème des programmes typés
à des lignes arbitraires hétérogènes d’entrées d’événements et de requêtes de
lecture. La substitution de registres représente la liaison explicite des
entrées, y compris les références répétées ou réordonnées. Les vérificateurs
natifs et le rejeu Lean indépendant valident ensemble les certificats complets
de préservation d’observateur et de définition des programmes typés via
`verification/certificates/check_partial_observers.py`. Les théorèmes Lean
directs et les contrôles de preuve causale sont vérifiés via
`verification/external/lean/check_partial_observers.py`. La préservation des
états visités réutilise également le modèle d’exécution à raffinement
conservatif.

Chaque théorème concerne un historique ordonné depuis son origine déclarée.
Des historiques indépendants ne peuvent pas être combinés en additionnant leurs
états finaux, et un état suffisant pour un observateur ne soutient pas
nécessairement un autre observateur. Ces résultats supposent la correspondance
énoncée des primitives pures et des entrées. Ils n’établissent ni un apprenant,
ni un adaptateur d’exécution concret, ni la provenance physique des événements,
ni les coûts en ressources. L’indéfinition sémantique et l’épuisement des
budgets de vérification ou d’exécution sont distincts.

Le format d’export d’observateur pris en charge peut être vérifié par rapport
à ce modèle avec `verification/external/lean/check_observer_export.py`.
L’extraction préserve les arbres finis de code détenus, les appels lexicaux,
l’arité déclarée des opérandes, chaque instruction stricte, la sortie explicite
ou par dernier registre, ainsi que les liaisons d’entrée ordonnées.
L’abaissement utilise la substitution vérifiée de registres et le raccordement.
Le modèle sémantique concret représente l’arithmétique 64 bits vérifiée,
l’empaquetage tronquant d’octets et les refus exacts de primitives. Les
classifications fournies de refus de primitives sont vérifiées explicitement ;
un refus de ressource ne peut pas être substitué à une indéfinition sémantique.

Le modèle opérationnel conserve les positions d’arrêt, les registres de
préfixe, les comptes de distribution et la comptabilisation structurelle du
travail. L’admission de l’observateur vérifie la largeur de l’interface et des
entrées, partage la dotation de distribution entre lectures et mises à jour, et
facture la sélection de racine séparément de l’exécution du corps. Le théorème
`execute_projection` dans
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
prouve que toute exécution finie qui s’achève ou est refusée sémantiquement
possède le même résultat partiel que l’abaissement typé. Un arrêt pour budget
ne fournit aucune conclusion sur la définition du calcul pur.

Chaque égalité exportée est vérifiée par le noyau Lean par rapport à un
instantané privé du modèle. Les rapports conservent les sources de preuve,
identifient les octets du modèle, de l’export et du vérificateur, et auditent
les axiomes des théorèmes. Une réexécution échouée remplace un verdict
antérieur ; seul un rapport complet avec `status: verified` établit
l’acceptation. Les observations réelles peuvent donc être vérifiées quant aux
refus exacts et au travail cumulé, y compris les échecs survenus après
l’achèvement d’un corps. Cette comptabilisation modélise le compteur borné
exporté et les compteurs 64 bits, avec des liaisons valides et des états de
budget atteignables. Elle n’établit ni le comportement arbitraire d’un compteur,
ni des bornes physiques de temps ou de mémoire, ni la propriété étrangère, ni le
comportement en cas de panique, ni la provenance des événements. La conformité
finie est distincte d’une preuve universelle de l’environnement d’exécution
étranger et du rejeu natif de certificats Verum.

Le modèle de cycle de vie dans `VerumExternalReplay/ObserverOwnership.lean`
vérifie l’identité d’instance avant l’identité d’état. Une validation (`commit`)
rejetée conserve sa préparation d’origine et laisse la destination inchangée.
Une allocation d’état fraîche invalide les préparations antérieures même lorsque
sa valeur est inchangée. Les lectures conservent leur coupure immuable ; un
embranchement possède un propriétaire d’instance indépendant. Relier ces
identités aux allocations vivantes et aux constructeurs privés est une
obligation explicite d’implémentation étrangère ; le modèle n’établit ni la
sûreté mémoire affine ni le comportement en cas de panique.

`VerumExternalReplay/ObserverInstallation.lean` vérifie le chemin sémantique
d’installation : un préfixe compatible du récepteur ne contient aucun trou et
est rejoué depuis l’état initial de la définition. Un historique conservé
conflictuel sous la même origine est refusé. Les vérifications structurelles de
refus préservent l’ordre natif : une coupure invalide précède les comparaisons
d’historique, les comparaisons d’entraînement précèdent les comparaisons
fraîches, et le premier conflit précède le premier trou. Les coupures sont
relatives à la naissance du langage d’entrée dans le journal ; une position
globale d’événement ne peut pas se substituer à cette longueur relative.
L’admission, la fidélité d’origine et les refus de ressources à l’exécution
restent des obligations distinctes.

`VerumExternalReplay/ExactNames.lean` prouve qu’une table en ajout uniquement
de clés exactes attribue des noms stables et injectifs au sein d’un même espace
de noms partagé. Une clé peut contenir à la fois l’entrée complète et une
sortie structurée arbitraire. Les noms existants restent disponibles à
capacité ; le refus d’une nouvelle clé préserve la table. Les embranchements
doivent partager l’espace de noms pour que ces garanties s’appliquent entre
branches. Des tables indépendantes peuvent attribuer le même numéro à des clés
différentes, de sorte que des étiquettes numériques d’époque égales n’établissent
pas à elles seules une propriété commune. Ce sont des lois générales de modèle ;
les observations figées d’implémentation sont vérifiées séparément.

`verification/external/lean/check_lifecycle_export.py` vérifie l’export distinct
de cycle de vie. Il préserve les valeurs structurées complètes, les identités
typées de source, les historiques ordonnés et les classes d’identité
d’allocation conservées. Des propriétaires répétés doivent conserver leurs
définitions et leurs charges utiles immuables ; les nouveaux embranchements et
préparations doivent posséder des identités fraîches. L’installation est rejouée
indépendamment depuis le préfixe du récepteur. Les vérifications de nommage
conservent la table partagée à travers les observations et contrôlent les
frais de comparaison et le comportement de refus.

Une invocation reprenable peut signaler `Suspended` avec sa phase
d’observateur, son motif de refus de travail ou de distribution, son compteur
cumulé de distribution et la présence explicite d’une erreur de compteur. Le
vérificateur de cycle de vie préserve ceci comme un refus de ressource sans
construire de rapport d’exécution. Il vérifie la monotonie observable du budget
et borne le delta de distribution de l’allocation courante par le compteur
cumulé d’invocations. Ces métadonnées ne transportent pas les trames, opérandes
ou propriétés conservés nécessaires à la reprise. La correction de la
continuation exige des preuves distinctes de transition d’état ; l’ancien
rejeu d’exécution achevée ne l’établit pas.

`verification/external/lean/check_transfer_export.py` vérifie le code transféré
par rapport à la carte portable d’origine et à son triplet déclaré corrélé
initialiseur/mise à jour/lecture. Le scoreur exact préserve l’alphabet figé
complet pour chaque contexte, y compris les issues non observées, et regroupe
les enfants selon les valeurs complètes de lecture dans chaque contexte. Il
vérifie le KT enfant par rapport au KT parent et au maximum de vraisemblance
empirique du parent, en utilisant l’arithmétique exacte et des seuils stricts
de sélection et de risque. La confirmation compare le score conjoint à
l’entraînement et applique les seuils de la famille d’origine ; elle n’exige
pas que le score sur données fraîches seul réussisse indépendamment. Un
récepteur installé doit avoir acheté l’entraînement et confirmé la validation
conjointe ; recalculer correctement une décision négative n’établit pas
l’admission.

L’installation et l’état courant sont des frontières de rejeu distinctes. Le
vérificateur plie le préfixe d’installation d’origine et l’historique courant
complet par rapport à leurs coupures respectives conservées, vérifie les
préfixes immuables et les preuves ultérieures, et rejette un instantané
apparié au mauvais historique. La publication embranche l’observateur installé,
de sorte que le propriétaire publié diffère du propriétaire d’installation
conservé. Sans observations de transition, ces vérifications n’établissent que
les valeurs aux extrémités et la séparation des identités. Lorsque la trace
native d’origine est fournie, le vérificateur suit les validations de
rattrapage, l’embranchement de publication et les lectures dans leur ordre
réel. Chaque validation réussie doit consommer l’événement suivant de
l’historique conservé. Ses coupures avant/après, ses valeurs complètes et le
rapport d’exécution de corps exposé doivent concorder avec le modèle
indépendant ; les transitions manquantes, les identités réutilisées et les
rapports modifiés sont rejetés.

Les rapports de corps sont rejoués avec un travail modèle suffisant. Ils ne
reconstruisent pas le budget de travail natif et ne certifient pas les coûts
d’allocation. L’adaptateur n’établit pas non plus la provenance physique des
événements, les transitions refusées ou non observées, la validité arbitraire
du temps d’arrêt ou les limites d’entrée sur lettre entière.

`VerumExternalReplay/RetainedExecution.lean` dote la VM conservée de trames
explicites, de portées lexicales, de registres, de préfixes d’arguments résolus
et de phases d’instruction. Une vue source immuable unique fournit à chaque
portée sa distribution, ses opérandes et sa sortie sélectionnée. L’adaptateur de
code fini détenu préserve ces observations ; la résolution d’une instruction ne
copie pas la liste d’instructions qui l’entoure. Les exécutions atomique, par
phases et sans compteur partagent les mêmes transitions et la même interface
source. `RetainedExecutionTrace.lean` prouve que les services achevés depuis
le même état et la même sémantique fixée ont des états finaux identiques et
des résultats de rappels ordonnés identiques, quel que soit le découpage. Il
prouve également l’immuabilité des dotations d’origine, l’usage monotone et la
comptabilisation exacte à travers les allocations. Les tentatives refusées
restent dans l’historique du service ; les allocations atomiques sous-dimensionnées
écartées ne s’additionnent pas pour former une instruction admise. Ce sont des
lois de modèle ; leur application à une implémentation exige des observations
de transition d’origine et un adaptateur sémantique explicite.

`VerumExternalReplay/WorkDrain.lean` fournit un contrat de terminaison et de
composition pour un service qui draine une allocation de travail existante.
Chaque rappel qui se poursuit doit soit réduire le travail restant, soit
abaisser un rang de phase conservé à travail inchangé. Les étapes payées
peuvent réinitialiser le rang ; les passages de relais non payés ne peuvent pas
former de cycle. Un rappel peut à la place céder explicitement la main
(`yield`), en préservant son état et en rendant le contrôle sans revendiquer
l’achèvement. Les allocations nulles n’invoquent jamais le rappel, et les
cessions, résultats achevés et refus conservent exactement leur état, leur
travail restant et leurs effets ordonnés.

`GuardedDrain.lean` construit ce contrat de progression à partir d’une garde
d’exécution. Un rappel en attente qui augmente le travail est refusé ; un rappel
qui ne dépense aucun travail et n’abaisse pas son rang cède la main. La garde
conserve tout l’état, le travail et les effets du rappel, et préserve les
résultats déjà renvoyés prêts ou refusés. Elle ne masque pas un compteur
invalide en écrêtant sa valeur. La comptabilisation bornée du travail exige
donc toujours un compteur monotone. Un encodage prouvé de rang fini préserve
la comparaison lexicographique d’un ordinal borné inversé, d’un niveau de cycle
de vie et d’une phase locale, sans ajouter d’arithmétique dans
l’implémentation native. Inverser un ordinal non borné ne fournirait pas le
même argument de terminaison.

Le pilote utilise directement le rappel fourni, sans limite arbitraire
d’itérations ni coût supplémentaire pour la boucle externe. Les preuves
composent les invariants de rappel, la comptabilisation et la correspondance de
transition, et rejettent une exécution tronquée qui dispose encore de travail
et de progression en attente. Appliquer ce contrat à un service natif exige
des preuves pour son rang de progression et chaque rappel réel, y compris les
refus de ressources. Des compteurs finaux égaux ou le seul rejeu d’une boucle
interne de notation n’établissent pas cette correspondance. Le contrat ne
prouve pas non plus une borne d’horloge murale ni la terminaison à l’intérieur
de rappels étrangers.

`check_guarded_driver_export.py` vérifie les observations natives figées du
pilote par rapport à `GuardedDrainTrace.lean` : chaque allocation de travail,
paire travail/rang de rappel, et cession explicite ou épuisement doit suivre la
garde et préserver la continuité au sein de son allocation. Une allocation nulle
ne peut contenir aucun rappel. Ces vérifications utilisent les plages finies
d’ordinal, de niveau et de phase de la représentation native exportée. La
provenance du source et du binaire doit être établie séparément. Les retours
externes prêts et refusés suivent la branche source inspectée ; le paquet
n’observe pas ces valeurs de retour externes séparément. Les projections de rang
omettent également les charges utiles de transaction conservées, de sorte que ce
rejeu n’établit pas la propriété complète du récepteur ou de la VM.

`check_service_export.py` vérifie les opérations réelles au sein d’un service
conservé : achèvement de la validation, porte de publication payée, préparation
du récepteur et installation. Chaque opération exportée doit rejoindre la
projection complète de l’instantané de son prédécesseur. Le vérificateur de
pilote existant contrôle la consommation de travail, la progression de phase et
l’arrêt ; les résultats externes observés séparément doivent concorder avec
l’opération finale. Les allocations nulles ne contiennent aucune opération, et
les erreurs de publication comme les récepteurs bloqués conservent leurs faits
réels de travail et de propriété.

L’adaptateur vérifie les identités de tentative, de définition, de publication,
d’admission de signature et de palier installé au sein de chaque trace. La
lignée physique et l’ordinal restent fixes pendant le service ; l’installation
fait avancer l’époque de sortie tout en conservant la liaison source d’origine.
Les identités `Arc` sont des étiquettes opaques locales au processus, de sorte
que des exécutions indépendantes sont comparées par un renommage bijectif au
sein de chaque trace. Le résultat de publication pris en charge conserve une
signature en attente de sa source. Les instantanés omettent les charges utiles
de la VM, l’état d’allocation et les autres entrées de file ; ces
vérifications établissent la correspondance exportée de contrôle et de
propriété, et non le raffinement complet de la VM, la correction FIFO ou la
terminaison à l’intérieur d’un rappel.

`check_preaction_export.py` vérifie la frontière d’enregistrement exposée. Un
prédicteur conservé doit concorder avec ses allocations de requête/événement, et
la garde d’instantané courant native doit concorder avec les identités de
révision et de score appris du prédicteur. Les propriétaires embranchés restent
distincts même lorsque leurs valeurs concordent. `RetainedOwnership.lean`
vérifie chaque enregistrement par rapport à sa liaison antérieure : les
allocations conservées d’échantillon, de requête, d’événement et de prédicteur
ne peuvent pas changer sous la même clé propriétaire/invocation. Une
suppression ou un remplacement observé retire cette liaison, qui ne peut plus
réapparaître ultérieurement. Ces propriétés se composent sur toute la séquence
de points de contrôle acceptés, y compris les observations de propriétaires non
liés. Les évaluations enregistrées et tardives sont comparées aux
enregistrements observés précédemment et aux identités d’invocations
achevées. Les points de contrôle d’invocation fournis doivent suivre le modèle
de phase : l’annulation et la livraison inconnue ne peuvent pas devenir un
achèvement. Le modèle fournit un chemin de transition possible entre points de
contrôle ; les phases intermédiaires omises ne sont pas traitées comme des
observations.

L’adaptateur vérifie également que les refus exposés d’invocation et de cible
préservent l’environnement d’exécution, l’enregistrement et la frontière du
récepteur. Le prédicat natif de correspondance de capture reste une
observation : ce paquet n’expose pas séparément ses entrées d’égalité
d’emplacement et de présence. Le constructeur privé de l’enregistrement lie le
prédicteur à son instantané ; vérifier les champs exposés ne prouve ni ce
constructeur ni l’allocateur. Les charges utiles de transaction en attente,
l’ordonnancement du registre, l’exécution de la VM et l’arithmétique des
scores exigent leurs propres preuves. Une étiquette de phase ne peut à elle
seule établir la propriété tout au long de la prédiction, de l’observation et
de l’apprentissage.

`verification/external/lean/check_retained_execution_export.py` rejoue les
observations figées de la machine native par rapport à `RetainedNative.lean`. Il
vérifie les trames liées à la source, les opérandes résolus, l’ordre des
rappels, les gardes actives, l’ordre d’admission, les charges partielles de
travail et les rapports consommateurs. Les appels de primitives interrompus
conservent leur empoisonnement et le travail facturé ; aucune valeur de retour
n’est inventée pour un déroulement (`unwind`). Les exécutions complètes et
découpées doivent partager leurs véritables autorités de source, de sémantique
et d’entrée avant que leurs états finaux et flux de rappels soient comparés.

`verification/external/lean/check_retained_invocation_export.py` étend cette
frontière à l’appel englobant. Il vérifie la coupure et la propriété d’entrée
conservées, les préfixes de liaison payés, la dotation d’origine immuable, les
charges de distribution par service, la préservation d’un corps achevé face à
un travail de sortie refusé, ainsi que la lecture sélectionnée ou la mise à
jour préparée. Les valeurs de liaison et de sortie sont rejouées
indépendamment en Lean ; les classes d’identité d’allocation et les instantanés
d’enveloppe intermédiaires sont vérifiés par le protocole d’extraction. Aucun
des deux vérificateurs n’authentifie l’exportateur ni ne prouve la pureté
arbitraire des rappels, le succès des allocations, le comportement d’installation
et de validation non observé, ou la correction native universelle.

`VerumExternalReplay/AffineService.lean` sépare la propriété conservée, un
résultat consommé et l’empoisonnement. Ses lois génériques prouvent que les
réessais consommés préservent le résultat antérieur et ne peuvent ni modifier la
charge utile ni émettre d’effets ; l’empoisonnement prévaut sur la
consommation. La classification des erreurs est indépendante de la propriété :
un échec terminal de ressource consomme l’appel, tandis qu’une suspension à une
limite d’origine immuable conserve l’état sans promettre de progression
ultérieure.

L’adaptateur d’invocation préserve le défaut d’état terminal du schéma
d’origine et prend explicitement en charge le schéma corrigé. Les réessais
terminaux corrigés conservent `AlreadyReturned`, `Undefined` ou `Resource`
selon le cas, sans travail, rappels ni publication répétés. Le rejeu lie les
retours normaux et les gardes d’entrée au modèle de cycle de vie affine. Les
observations conservées exercent les réessais à travers l’appel englobant ;
elles n’exercent pas la garde consommée de l’invocation directe ni chaque
projection de classification et de capacité de reprise. Ces branches
nécessitent leurs propres observations natives. Le succès de ces rejeux finis
ne supplante pas non plus les échecs dans l’exécution d’intégration plus large
du producteur.

`VerumExternalReplay/RetainedNames.lean` modélise une comparaison ou une
insertion admise dans un balayage reprenable de noms exacts. Son invariant de
préfixe vérifié survit aux ajouts dans la table partagée. Le travail refusé
préserve le curseur ; le nommage réussi se projette vers l’interneur exact et
préserve l’injectivité entre branches. Cela exige la même clé complète et le
même propriétaire d’espace de noms, des mises à jour sérialisées en ajout
uniquement, une comparaison exacte et une allocation réussie. Cela n’établit
pas la correspondance avec les continuations natives sans leurs observations
d’état.

`verification/external/lean/check_retained_names_export.py` vérifie un export
distinct des curseurs natifs de nommage après l’évaluation du corps. Les
allocations de zéro et d’une unité sont vérifiées par rapport à la transition
de balayage conservé. L’export transporte les identités réelles du curseur et
du propriétaire d’entrée, la requête complète et la valeur sélectionnée, la
coupure native et l’espace de noms détenu par le curseur. Les ajouts
chronologiques de frères et les allocations de capacité sont vérifiés par
rapport à la même table. Les instantanés manquants, les clés substituées et les
progressions non observées sont rejetés. Cette frontière couvre le nommage ;
elle ne vérifie pas l’évaluation précédente de la VM ni n’authentifie les
identités de pointeurs exportées. La CI rejoue les observations natives figées
d’origine du curseur et rejette les propriétaires d’entrée, positions de
balayage, résultats de frères, tables partagées et bornes de capacité altérés.
La requête conservée doit également partager son véritable propriétaire d’entrée
natif et son contenu complet avec l’appel qui a produit la valeur sélectionnée.

L’adaptateur sémantique de l’observateur acquis modélise les opérations 64 bits
vérifiées, les traces d’événements du plus ancien au plus récent, les requêtes
et les issues structurées. La capacité de trace primitive est un refus de
ressource ; les données manquantes constituent une indéfinition sémantique. Des
contrôles synthétiques positifs et d’export corrompu valident le vérificateur
lui-même. L’acceptation d’une implémentation exige que son export figé réel et
ses identités de producteur enregistrées réussissent le rejeu ; ces contrôles
seuls ne constituent pas une preuve à l’exécution. La frontière exclut l’échec
de l’allocateur, les compteurs arbitraires, les cibles 32 bits, la correction de
l’apprentissage et l’inscription par défaut.

Les versions d’adaptateur sont explicites. `AcquiredV1` conserve l’ancien
format d’événement ; `AcquiredV2` exige un champ optionnel `pose` sur chaque
événement et prend en charge `Unit`, `Zero`, `EmptyTrace`, `Identity`,
`EventPose` et `QueryPose`. Une pose historique absente produit un refus de
données manquantes, tandis qu’un zéro présent est une valeur. Les versions,
primitives, champs inconnus et combinaisons de versions non prises en charge
sont rejetés ; les nouveaux champs ne sont jamais inférés à partir de l’état
vivant courant.

`VerumExternalReplay/SensoryPort.lean` spécifie les instantanés sensoriels
immuables comme un schéma exact et des octets de corps capturés avec
l’observation. La présence du port fait partie de l’identité d’interface ; le
contenu de la charge utile reste une donnée ordinaire. Une charge utile vide
présente diffère d’un port absent. Les lectures d’événement et de requête
exposent les mêmes octets capturés, et un indicateur d’interface falsifié ne
peut pas fabriquer des données manquantes. Le modèle prend en charge la
longueur en octets et l’accès indexé sans interpréter le schéma ni récupérer le
contenu depuis une clé compacte.

Les preuves préservent les valeurs capturées sous de futurs ajouts à
l’historique et établissent l’accord entre les mises à jour en ligne et le
rejeu sur les événements complets. L’installation rejette une charge utile ou
une présence modifiée même lorsque les champs scalaires antérieurs concordent.
`verification/external/lean/check_sensory_export.py` rejoue les exports natifs
figés de cycle de vie sensoriel avec une définition explicite `AcquiredV3`. Le
format utilise `sensory: true` pour un port source présent et un objet
schéma/corps pour une charge utile capturée ; les ports et charges utiles
absents omettent le champ. Les valeurs `false` explicites, `null`, non-octets
et les champs inconnus sont rejetés. L’adaptateur préserve les métadonnées
d’interface falsifiées afin que le modèle doive reproduire le refus de données
manquantes rapporté. Les anciens adaptateurs conservent leur vocabulaire fermé.

Les exports conjoints sélectionnent le même adaptateur explicite pour
l’initialisation, les grammaires structurelles, les programmes matérialisés,
les états conservés et le rejeu d’historique. `AcquiredV3` prend également en
charge les ports ordinaires sans données sensorielles et la primitive vérifiée
`Succ` ; déclarer `AcquiredV2` n’autorise pas cette primitive. Le nommage
structurel et indexé peut porter `declared_triples: null`, mais une déclaration
de famille corrélée non nulle exige son propre adaptateur. Les champs inconnus
restent des erreurs.

La section de rejeu physique transporte une définition et renvoie vers la
première installation réussie. La vérification contrôle le préfixe complet
d’historique installé, le pliage du suffixe depuis l’état installé, le pliage
complet depuis l’initialiseur, et l’égalité des états sémantiques vivant et
rejoué rapportés. Les refus sur historique modifié conservent la demande
complète d’installation. Lorsque l’export omet les coupures d’instance
avant/après, il ne fournit aucune preuve de préservation de trame vivante. Les
valeurs de rejeu physique n’ont pas d’identifiants de propriétaire distincts ;
des charges utiles égales n’établissent pas d’identité nominale. La propriété
est vérifiée à travers les opérations de cycle de vie qui fournissent
effectivement ces identifiants. Ces vérifications finies et lois universelles
de modèle n’établissent ni la synchronisation de capture des périphériques
natifs, ni la propriété d’allocateur, ni la correspondance pour des exécutions
natives arbitraires.

`VerumExternalReplay/SignatureCatalogues.lean` sépare la publication de
signature immuable de la sélection spécifique au consommateur des appels
initiaux, de mise à jour et de lecture. L’identité source et la sémantique
d’exécution doivent concorder avant qu’une phase soit incluse. Une discordance
de port peut exclure la mise à jour ou la lecture tout en conservant
l’initialiseur. Les lois universelles de projection préservent l’ordre ainsi
que les identités exactes de signature et de corps ; des numéros de version
égaux ou des programmes imprimés égaux ne peuvent pas se substituer aux
propriétaires nominaux.

`verification/external/lean/check_signature_catalogue_export.py` rejoue
indépendamment les transitions de catalogue exportées. Il vérifie le parcours
parent, les indices de phase, l’identité de corps, l’arité, le travail payé,
le refus de capacité et le passage de relais du constructeur. Une continuation
doit commencer à un état conservé observé sous la même source, la même
sémantique et les mêmes ports ; la capacité peut augmenter lors d’un réessai.
Un passage de relais réussi exige un catalogue complet non encore pris et ne
modifie que son état pris. Les échecs d’allocation ne sont pas modélisés comme
des refus de capacité.

Le rapport de rejeu sépare les événements de catalogue vérifiés des événements
non vérifiés de publication, de liaison, de mise en file, de gel et d’exécution.
Sa preuve finie n’établit ni l’exécution arbitraire de la VM ni l’admission
empirique. L’export conserve les propriétaires de signature et de corps mais
n’identifie pas chaque instance mutable de bibliothèque une fois le parcours
achevé. Par conséquent, des valeurs d’état conservées concordantes ne peuvent
pas authentifier la propriété entre instances distinctes au contenu identique.

`VerumExternalReplay/SourceCalibration.lean` modélise la calibration détenue
par la source, les contrôles préalables bornés et la propriété de jeton préparé.
Sa relation de représentation compare l’appartenance au support tout en
préservant exactement les métadonnées de source, de révision et de
propriétaire ; des tables natives triées n’ont pas nécessairement à égaler des
listes ordonnées par insertion.

`verification/external/lean/check_source_calibration_export.py` vérifie les
transitions de profil figées, les refus préalables typés, les instantanés
immuables de déclaration et le bégaiement de service. Son export de calibration
versionné ajoute des ordinaux prospectifs de réservation et des identités de
ligne d’ouverture. Le modèle de réservation existant vérifie que la déclaration
dépense l’ordinal suivant avant l’admission, que les tentatives conservées le
préservent et que les observations physiques n’allouent ni ne remboursent un
regard. Les lignes d’ouverture doivent suivre la frontière de calibration figée
dans l’ordre source. L’ancien schéma reste strict et ne fournit aucune preuve de
ce type. Ce sont des projections des propriétaires visibles de la découverte ;
elles n’établissent ni un inventaire global de risque, ni une identité réelle
d’allocation, ni la fidélité des charges utiles de lignes. Les états initiaux
sont des frontières fournies. Le rapport identifie séparément les projections
manquantes de couche de coupure, les jetons préparés et les épines de
matérialiseur : l’accord de profil ne peut à lui seul établir la propriété ou la
causalité de ces opérations. La comptabilisation logique du travail ne prouve
pas le parcours exact d’instantané. Ces vérifications établissent une
correspondance finie pour la projection énoncée, sans prouver le programme
complet de l’observateur ni la validité statistique.

`VerumExternalReplay/ActionCapture.lean` sépare l’observation d’issue d’une
action d’une observation ultérieure de naissance reprise. Chacune possède une
présence optionnelle indépendante ; des données terminales manquantes ne
peuvent pas être reconstruites à partir de l’état courant ou repris. Une action
échouée ne peut fournir une issue que lorsque son terminal appartient à la même
opération d’action et possède la portée d’action. L’échec d’origine, y compris
son détail diagnostique, reste un échec. Les données reprises exigent un
résultat terminal réussi avec reprise ; elles ne transforment pas un
redémarrage échoué en succès.

La cible sémantique complète conserve le type d’issue observé et les octets
exacts de schéma/corps. Le statut de reprise est distinct. Le successeur qui se
poursuit est l’issue pour une étape ou un refus ordinaire, la naissance
distincte pour un redémarrage réussi, et absent après un échec ou un terminal
arrêté. Une garde de successeur compare exactement deux observations présentes.
Passer avec des données manquantes n’établit aucune égalité et ne fournit aucun
octet manquant.

Le modèle conserve la coupure de distribution et l’observation pré-action
séparément de l’achèvement. Il rejette l’attachement pour une autre action et
dérive la requête uniquement de la requête conservée. Démarrer une invocation
efface son emplacement de capture précédent, y compris lorsque la valeur
d’action se répète. La requête conserve la valeur d’action complète ; une
requête sensorielle utilise un encodeur d’octets explicitement fourni. Cela
n’établit pas une sérialisation injective pour des types d’action arbitraires.

`VerumExternalReplay/ActionTargetWire.lean` encode le type d’issue et les deux
champs sensoriels délimités par longueur. Son décodeur est un inverse à gauche
pour les champs dont les longueurs tiennent dans des entiers non signés sur 64
bits, prouvant que des encodages égaux impliquent des cibles sémantiques
égales. Chaque matérialisation réussie se décode en la cible d’origine et
tient dans la capacité totale explicite en octets. L’alphabet complet d’octets
est pris en charge ; les champs vides restent distincts des observations
absentes. Le succès d’allocation native est une obligation distincte.

`verification/external/lean/check_action_capture_export.py` rejoue les
observations figées structurées de constructeur et d’exécution. Il vérifie
l’acceptation du constructeur ou le refus exact, chaque champ de capture
renvoyé, les octets cibles ou le refus de données manquantes, l’action
distribuée à valeur d’octets, la requête sensorielle pré-action conservée et les
octets réels d’admission. L’étape d’échec, le contexte et la cause sont
préservés en tant que données. Le chargeur JSON partagé rejette les clés
dupliquées et les constantes numériques non-JSON telles que `NaN` et
`Infinity`, y compris dans les métadonnées hors d’une projection de modèle. Le
décodeur rejette les champs inconnus, les résultats ambigus et les
observations de capacité d’allocateur pour lesquelles cet export ne fournit
aucune preuve.

Ces observations finies n’établissent ni la synchronisation native de capture,
ni une égalité légitime pour des types d’action arbitraires, ni l’effacement
effectif d’emplacement, ni les appels de garde de successeur, ni la fidélité
physique des adaptateurs. Les lois générales de modèle correspondantes restent
conditionnelles à ces obligations d’implémentation. Ni le format filaire ni le
rejeu n’établissent de règle de décision sur des prévisions ou de normalisation
sur un sous-ensemble mémorisé d’issues possibles.

`verification/external/lean/check_joint_export.py` accepte un export conjoint
distinct du producteur. Il recalcule l’initialiseur d’origine et le rapport
d’exécution, l’état du préfixe du récepteur, la transition d’embranchement et
le rejeu complet. Il vérifie le reçu conservé de définition nominale, la
cohérence d’origine famille/indice/regard et l’arithmétique exacte des frais
Uniform ou Kraft, en préservant l’autorité déclarée du candidat. Les grands
entiers natifs conservent leur représentation décimale canonique ; ils ne sont
jamais arrondis vers un rang en virgule flottante ou de taille machine. Les mots
de code structurels et les métadonnées de profil d’admission sont conservés
explicitement. Le schéma conjoint d’origine préserve ces mots sans affirmer de
correspondance de programme. Le schéma à témoin structurel inclut les véritables
catalogues immuables, les adresses détenues, les adresses décodées natives et
les deux programmes matérialisés.
`VerumExternalReplay/StructuralNames.lean` recalcule indépendamment le
décodage, l’encodage et la matérialisation en longueur gamma et en largeur fixe.
Le rejeu vérifie les catalogues complets, les portées d’opérandes, les racines
sélectionnées et les bibliothèques capturées, puis lie les résultats aux
programmes d’initialisation, de mise à jour et de lecture acquis. Les noms qui
réussissent le décodage dans le même catalogue immuable possèdent des adresses
structurelles uniques. Ces vérifications ne prouvent ni la correspondance
d’indice d’énumération, ni la cardinalité de grammaire, ni la sommabilité de
Kraft, ni les coûts exacts de compteur d’audit, ni l’admission statistique, ni
l’évaluation des frais en virgule flottante. Une déclaration de confiance
fraîche est une nouvelle prémisse du producteur, et non une preuve
d’indépendance vis-à-vis des preuves antérieures. La CI rejoue également un
export natif figé issu de l’acquisition automatique ordinaire, en vérifiant
son initialiseur d’origine, son reçu d’autorité conservé, l’historique du
récepteur et l’accord entre embranchement, état vivant et rejeu complet. Les
longs historiques composent des égalités de transition vérifiées par le noyau
sans élargir les limites de preuve. Cette preuve couvre le producteur identifié
et les observations exportées ; les contrôles synthétiques seuls n’établissent
pas la correspondance native, et le comportement de lecture conjoint n’est pas
exporté ici.

`CompositionalFamily` prouve un décompte exact pour un espace fini sans
doublon d’alternatives d’instructions, de choix d’opérandes, de noms de
programmes enfants et de registres de sortie. Un branchement inclut les deux
familles enfants ; un pli (`fold`) inclut sa famille complète de corps. Les
décomptes utilisent des produits et des sommes sans énumérer chaque nom. Les
dépendances doivent précéder leur déclaration parente, et les propriétaires
répétés, enfants manquants et largeurs de corps incompatibles sont refusés. La
condition de branchement ajoutée doit tenir dans la largeur d’indice d’entrée
native, même lorsqu’une famille enfant est vide. Avant de projeter les arités,
un constructeur générique vérifié contrôle l’unicité des identités de
primitives, l’unicité des valeurs littérales et un ensemble non vide
d’alternatives d’instructions. Sa spécification prouve à la fois les conditions
d’acceptation et de rejet. Des primitives distinctes peuvent partager une
arité ; les appels capturés restent des alternatives distinctes même lorsque
leurs corps sont égaux, conformément au contrat de déclaration natif.
`check_compositional_census.py` vérifie ce recensement de déclaration et le
dénominateur de regard payé Uniform par rapport à un export natif d’acquisition
figé. Son codec source préserve les identités de primitives du producteur et
les valeurs complètes Bit/Sequence, et valide la structure des programmes
capturés. D’autres vocabulaires de primitives et de valeurs exigent leur propre
codec lié à la source. Ces vérifications n’établissent ni que les programmes
capturés s’exécutent avec succès, ni la correspondance entre les indices
natifs d’énumération et les mots de code, ni la correction du codec de mots, ni
l’exécution VM Branch/Fold, ni les bornes de ressources, ni la qualité
d’acquisition. Celles-ci exigent des preuves de correspondance distinctes.

`DeclarationCoverage` prouve la couverture d’arbres de programmes lexicaux finis
sur un alphabet fixé et validé de primitives et de littéraux. Il calcule des
bornes distinctes pour les instructions par corps, la profondeur d’imbrication
et la largeur d’entrée enfant. Tout arbre bien formé appartient à la famille
de déclarations en couches sous n’importe quelles bornes satisfaisant ces
exigences. Les deux corps d’un branchement sont sélectionnés indépendamment à
partir de leur catalogue enfant partagé ; les plis exigent des ports
d’accumulateur et d’élément. La vérification d’appartenance préserve les
portées d’opérandes, les corps non vides, les sorties sélectionnées et les
largeurs exactes d’enfants, et son théorème de correction exclut les arbres
malformés. Ce théorème concerne le schéma mathématique de déclaration. Les
contrôles de débordement du constructeur natif, les limites de rétention et
d’allocation, le renommage et la matérialisation d’indices de bibliothèque, les
transitions de curseur et la progression de l’ordonnanceur exigent des preuves
de correspondance distinctes. Augmenter les bornes mathématiques ne prouve pas
qu’une machine finie puisse construire ou rechercher la déclaration résultante.

Les jeux de tests natifs de cycle de vie conservés exercent les refus de
validation étrangers et périmés, la validation réussie, les lectures
conservées et courantes, l’installation et le rejeu de récepteur, les échecs
structurels d’installation et le nommage exact entre embranchements. Ils
vérifient également l’épuisement canonique du budget et la capacité de trace
acquise à travers la véritable frontière de refus à l’exécution. La CI rejoue
ces observations par rapport au modèle et rejette les mutations qui
rétablissent des classifications de refus incorrectes. Cette acceptation
appartient au producteur figé identifié ; des modifications ultérieures du
source exigent de nouvelles preuves, et des échecs de régression natifs non
liés restent distincts.

`verification/external/lean/check_physical_read_export.py` rejoue les lectures
et validations natives conservées aux frontières physiques mesurées. Il vérifie
le propriétaire et la coupure chronologiques, les résultats complets de
requête/mise à jour et les rapports d’exécution, les ports d’événements
antérieurs, les transitions d’espace de noms et le comportement terminal de
table. Les requêtes hypothétiques sont vérifiées comme des requêtes ; la
correspondance physique exige en outre une lecture dont les ports complets et
le nom concordent avec l’état antérieur ou successeur mesuré. La clé brute
`Next` du corpus et le nom acquis de table de transition sont vérifiés
séparément. Une issue `End` ne doit avoir aucun successeur de table, même si
l’environnement d’exécution a déjà repris un autre épisode.

La CI conserve les observations complètes figées de successeur et terminales
dans des jeux de tests compressés sans perte. Leur provenance enregistre
l’export d’origine, le JSON compact, ainsi que les hachages du binaire
producteur et du source. Les faits de longues traces sont prouvés à partir des
listes complètes d’événements, compilés une fois dans un instantané privé du
modèle et importés par lots bornés d’assertions ; chaque théorème généré reçoit
le même audit d’axiomes.

Le schéma `synarc-physical-observer-read-v2` exige des métadonnées explicites
de préfixe inférieur. Le vérificateur actuel accepte un premier palier observé
sans paliers inférieurs ni dictionnaire de niveaux, vérifie que le palier
existe et utilise l’époque d’entrée de base, et prouve que chaque entrée de
requête et de mise à jour égale son observation brute. Les préfixes non vides
exigent des preuves de projection supplémentaires et sont rejetés. L’ancien
schéma n’accepte pas ces nouveaux champs ni n’infère leurs valeurs. Toute
correction de schéma appliquée à un export figé enregistre les hachages
d’origine et dérivés et préserve chaque observation.

La recherche d’issue du producteur figé identifié concorde avec l’identité
complète de l’échantillon, l’époque, le temps et l’événement, et rejette les
enregistrements correspondants multiples. Il s’agit d’un audit du source figé
du producteur, distinct du rejeu par le noyau de ses observations exportées. Le
rejeu fini n’établit ni l’admission du budget de travail d’origine, ni la
fidélité générale de projection de préfixe inférieur, ni la fidélité arbitraire
du monde, ni le retrait. Des modifications ultérieures du producteur exigent
un nouveau rejeu figé ; le succès de ces observations n’implique pas que des
régressions natives non liées réussissent.

`VerumExternalReplay/ObserverRetirement.lean` spécifie le retrait conditionnel
d’un observateur acquis partiel. Seul un reçu d’indéfinition sémantique détenu
par l’instance et la coupure courantes peut retirer l’observateur défaillant et
son suffixe dépendant. Le vocabulaire et l’époque antérieurs sont restaurés
tandis que le préfixe survivant conserve ses états d’observateur courants. Le
stockage des reçus est borné, et les réessais consomment une dotation de
travail partagée strictement décroissante.

Le retrait préserve l’enregistrement physique complet qui lui est fourni. Avant
une action, cela permet de réessayer la sélection et la préparation lorsque le
langage antérieur les admet encore dans le budget restant. Après une action,
l’enregistrement fourni doit déjà contenir l’action et l’issue validées. La
continuation ne crée une arête que lorsque la coupure d’origine se projette
exactement à l’époque restaurée et que la valeur suivante est définie par les
observateurs validés survivants. L’épuisement des ressources et le refus de
source étrangère ne constituent pas des contre-exemples sémantiques. Ce sont
des lois conditionnelles de modèle : des reçus fidèles, des transitions natives
atomiques, des enregistrements physiques et une comptabilisation réelle du
travail exigent des preuves figées d’implémentation. Les contrôles de modèle
seuls n’établissent pas cette correspondance.

`check_retirement_export.py` vérifie le contrat de frontière
`synarc-observer-retirement-v1`. Son producteur doit capturer indépendamment
un instantané de l’entrée de la tentative vivante, du point précédant
immédiatement la première mutation de représentation et de la sortie.
L’instantané de pré-validation inclut donc toutes les mises à jour précédentes
des observateurs inférieurs survivants. Les reçus réussis comme les refus de
ressources sont comparés à ces observations ; un reçu ne peut pas fournir sa
propre preuve avant/après. Le vérificateur rejoue le résultat typé `Undefined`,
compare les identités réelles d’instance/état et les ports physiques, préserve
le préfixe courant et l’issue validée, et contrôle le journal complet en ajout
uniquement avec des charges d’emplacement pondérées. Le travail consommé avant
un refus ultérieur reste consommé. Le modèle utilise la longueur du journal
comme révision logique ; des comparaisons distinctes vérifient l’identité de
coupure native. La couverture native est rapportée séparément pour BeforeAct,
AfterAct et les préfixes survivants non vides. La CI conserve un export natif
figé couvrant les deux frontières d’action, les refus de ressources et un
observateur inférieur survivant avancé. Ses octets d’origine sont rejoués par
rapport au modèle, y compris les coupures indépendantes de pré-validation.
Des mutations synthétiques vérifient le comportement de rejet. Cette preuve
finie n’établit pas la correction pour des exécutions arbitraires et ne
remplace pas la revue des points d’accroche d’instantané du producteur.

`VerumExternalReplay/CommonDescriptionCost.lean` prouve la loi exacte de
classement pour un corpus et une interprétation de codage fixés : minimiser le
coût complet de description équivaut à maximiser le gain de codage commun
moins les frais de nom propres au candidat. Les coûts de contexte non
sélectionnés s’annulent uniquement lorsqu’ils sont inchangés ; les frais de
domaine et de nom restent payables. La preuve utilise un groupe additif ordonné
exact, et non une réassociation en virgule flottante. L’évaluation correcte des
logarithmes, les identités partagées de corpus et d’alphabet, les preuves
d’admission et la correspondance de notation native restent des obligations
distinctes.

`VerumExternalReplay/EnumerableMass.lean` spécifie l’allocation exacte pour
une famille dénombrable sans exiger sa cardinalité totale. Un registre de masse
restante borne chaque somme partielle finie ; les poids de regard payés
indépendamment valent `1 / ((j + 1) * (j + 2))`. La combinaison de la masse de
programme et de regard préserve cette borne. Pour un nom préfixe de longueur
`L`, la masse allouée vaut exactement `1 / (2^L * (j + 1) * (j + 2))`. Les mots
invalides ou inutilisés ne redistribuent pas leur masse, et les mesures
répétées exigent des noms de regard payés distincts.

Le modèle arithmétique dans `VerumExternalReplay/ExactMass.lean` utilise des
dénominateurs entiers positifs et une multiplication croisée exacte. La
composition de codecs préserve à la fois les valeurs décodées et les suffixes
non lus. Un témoin d’énumération distinct fournit un indice stable pour chaque
code, un décodage exact et un travail cumulé fini pour l’atteindre à mesure
que le budget croît. Une masse positive seule ne prouve pas un ordonnancement
équitable. La loi du décodeur au niveau de l’interface est une prémisse. Les
certificats de preuve natifs concrets dans
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
dérivent le décodage préservant les suffixes et la propriété sans préfixe pour
les arbres d’analyse binaires à rejet explicite, y compris les champs à largeur
fixe, les trous d’ordinaux rejetés, les coupures gamma et les arbres de
continuation dépendant de la valeur. Ils dérivent la sous-probabilité de Kraft,
la masse gamma non dépensée exacte, les prix de mots concaténés ainsi que la
somme finie et la queue des regards payés. Les mêmes termes de preuve sont
vérifiés indépendamment en Lean, avec des listes d’axiomes vides. Ce sont des
certificats portables, et non des tactiques supplémentaires de preuve source
Verum ni une traduction Rust générale.

Pour un en-tête gamma/opcode émis et un reste arbitraire, les certificats
prouvent la longueur exacte `1 + opcodeWidth + 2*high + restLength`. Son
minimum obligatoire fournit une borne optimiste de prix dyadique. Le mot émis
complet détermine toujours les frais du candidat ; la borne d’en-tête ne peut
pas remplacer ces frais.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
rejoue des catalogues natifs figés complets, des mots de code et des corps
matérialisés par rapport à un analyseur structurel indépendant. Il vérifie
l’ordre lexical des enfants Branch/Fold, les champs récursifs
d’ancêtre/membre/arité, les suffixes arbitraires non lus et les prix exacts.
Les rapports distinguent les contrôles effectivement sélectionnés des entrées
de catalogue inutilisées, et les reçus conjoints de candidats des composants
énumérés isolément. Modifier un propriétaire, un ordre d’enfants, un corps, un
mot, une arête récursive ou un prix est rejeté. Les observations de travail
natives sont vérifiées pour la cohérence arithmétique et de dotation ; ce
n’est ni un théorème général de coût ni une preuve de propriété physique de
pointeur.

Les lois universelles de code et les observations natives finies ont des
portées différentes. La correspondance générale entre le codec Rust et son
modèle, le parcours exhaustif, l’exécution récursive de la VM, l’intégration
native des bornes d’ouverture et la calibration statistique restent des
obligations distinctes. Le protocole préfixe ne réinterprète pas les noms
finis uniformes conservés.

[La masse d’événements classifiés](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
borne la probabilité d’un objectif à partir d’ensembles disjoints d’issues
achevées correctement classifiées : la borne inférieure est la masse connue pour
satisfaire l’objectif ; la borne supérieure est un moins la masse connue pour ne
pas le satisfaire. Le travail inconnu, malformé, non visité ou non terminant ne
justifie pas de renormaliser ces masses. Le modèle rationnel exact admet tout
achèvement d’objectif hors porteur qui tient dans le budget de masse restant.
Ajouter des preuves de classification ou de nouveaux noms uniques avec des
poids anciens inchangés resserre l’intervalle. Une borne inférieure strictement
supérieure à la borne supérieure d’une autre action établit un classement
strict en une étape.

[Les processus partiels STOP/BIT](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
fournissent des poids d’événements achevés pour des noyaux binaires causaux
dont la masse sortante vaut au plus un. Une banque KT figée dotée d’un
sélecteur partiel constitue un tel noyau : les sélections indéfinies
contribuent zéro sans conditionner les chemins restants. Chaque coupure finie
énumère des blocs complets suivis d’un STOP final, possède des noms uniques et
une masse totale d’au plus un, et gagne de la masse de manière monotone à
mesure que la coupure grandit. Une largeur de bloc positive fixe rend les noms
filaires aplatis injectifs. Ces poids peuvent alimenter directement les lois
d’événements classifiés. Associer un refus ou une non-terminaison native à une
sélection indéfinie, assurer une analyse fidèle et la pureté du sélecteur
exigent encore une correspondance d’implémentation ; le théorème n’établit ni
la terminaison presque sûre ni une procédure de décision exécutable pour la
divergence.

Ce sont des lois de modèle Lean réutilisables. Les poids d’événements achevés,
les rappels de classification fidèles et purs, et la correspondance entre une
prévision apprise et la dynamique physique restent des prémisses. Les bornes de
recherche de préfixes ne peuvent pas fournir de masse d’événement achevé. La
sémantique en mesure infinie et la correspondance d’implémentation native
exigent des preuves distinctes.

`VerumExternalReplay/CanonicalProduct.lean` prouve quand un produit rationnel
exact peut omettre une seconde passe de normalisation après simplification
croisée. Les deux entrées doivent déjà avoir un numérateur et un dénominateur
premiers entre eux ; la paire résultante égale alors exactement le produit
ordinaire entièrement normalisé. Les numérateurs nuls sont pris en charge,
tandis que la division exige un diviseur positif. Un témoin canonique porté
par un accumulateur préserve cet invariant à travers les produits. Les
fractions brutes ne peuvent pas acquérir ce témoin sans normalisation ni
preuve. Les comparaisons strictes conservent leur résultat exact. Le modèle
prouve également la terminaison et la correction de la réduction euclidienne
exacte du reste, y compris le tri initial des opérandes et le chemin rapide
unitaire. Appliquer ces lois à un auxiliaire arithmétique natif exige encore
de vérifier ses constructeurs, ses frontières de mutation et son comportement
en échec ; le théorème arithmétique seul ne fournit aucune borne de temps
d’exécution.

`VerumExternalReplay/AdditiveTraversal.lean` prouve la recherche exhaustive de
produits par somme des coûts des composantes. Chaque couche de coût doit être
finie, sans doublons, et décrire exactement son appartenance. Chaque tuple
admis appartient alors à un compartiment et est atteint dans un préfixe fini,
même pour des supports infinis. Les supports finis peuvent avoir des tailles
différentes ou être vides. Une instance dyadique garde l’ordinal zéro isolé et
regroupe les ordinaux positifs dans `[2^(e-1), 2^e)` ; l’écrêtage préserve les
valeurs d’origine des composantes. La position de parcours ne remplace pas un
nom existant ni une allocation de probabilité. Ce sont des garanties
d’énumération, et non des bornes sur le temps d’exécution ou le travail natifs ;
une implémentation reprenable doit conserver séparément son curseur et sa
provenance.

`VerumExternalReplay/RectangularNames.lean` préserve les noms d’origine
lorsqu’un produit rectangulaire fini change son ordre de service. La coordonnée
maximale des composantes sélectionne une coquille ; les tailles de boîte
écrêtées et un ordre explicite de départage définissent le rang d’origine. Le
décodage par recherche dichotomique et le classement sont inverses sur leurs
domaines valides, et des tuples valides distincts ont des noms distincts. Les
noms hors plage et les produits vides sont refusés. Les preuves utilisent des
entiers naturels non bornés ; les implémentations en mots machine exigent en
outre une arithmétique intermédiaire représentable. Un compteur de service ne
peut pas remplacer un nom d’origine, et le nom suivant d’un curseur n’identifie
pas un matérialiseur déjà conservé. La propriété à l’exécution et la
correspondance de pause exigent des preuves distinctes.

`VerumExternalReplay/ExactCardinality.lean` prouve la préservation des
décomptes structurels finis lorsque les résultats achevés sont mémoïsés par
identité immuable de propriétaire. Un rang de dépendance décroissant construit
le décompte unique pour un graphe acyclique de déclarations. Les références
répétées contribuent toujours des facteurs de choix indépendants : un
branchement utilisant deux fois le même enfant contribue le carré de son
décompte. Des décomptes égaux ne rendent pas des propriétaires distincts
interchangeables.

Les réserves d’opérandes incluent les entrées, les littéraux et les registres
précédents. Élaguer une alternative d’arité positive exige une réserve
d’opérandes nulle à chaque position représentée ; les alternatives nullaires
conservent leur unique tuple vide d’opérandes. Les langages enfants vides
renvoient zéro sans entrée de mémoïsation. La publication n’expose qu’un
décompte achevé, et l’induction sur les publications préserve l’exactitude.
La récurrence inclut le choix du registre de sortie pour chaque corps non vide.
Ce sont des lois de modèle arithmétiques et au niveau de l’achèvement. Les
tests natifs figés vérifient le recensement concret, la réutilisation et le
comportement de refus ; ils n’établissent ni une bijection d’énumération native
universelle, ni une latence bornée de grands entiers (`bigint`), ni une
progression d’allocation.

`check_dyadic_ownership_export.py` vérifie la projection finie exportée de
propriété dyadique par rapport aux modèles de noms d’origine et de parcours
additif. Chaque sélection émise possède un propriétaire conservé ; un nom
d’énumération en attente est distinct du travail émis. Les vérifications
préservent l’identité d’initialiseur pendant que la matérialisation est en
pause, exigent du travail évalué avant la promotion et conservent le refus
rapporté lors du transfert du travail vers l’ensemble inconnu. Les étapes à
travail nul et l’extension de capacité préservent l’état exporté. Le format est
explicitement versionné et ne se rabat pas sur l’interprétation par famille
corrélée.

Le format de propriété enrichi vérifie en outre l’identité d’initialiseur à
travers la promotion, les identités exactes de recherche et de source pendant
la matérialisation, ainsi que l’autorité, l’indice et le dénominateur de regard
payé ensemble. Des motifs d’arrêt typés distinguent la pénurie de travail
d’une limite immuable de distribution ; la capacité de reprise dépend aussi de
l’état d’exécution conservé. Les opérations explicites de réessai refusées
préservent l’état conservé. Les extensions de capacité prennent le maximum de
la limite existante et de l’allocation demandée, de sorte qu’une allocation
plus petite est sans effet. Un propriétaire stationné et son refus doivent
rester intacts ou être transférés ensemble dans l’ensemble inconnu ; un
candidat achevé ne peut pas revenir à un matérialiseur antérieur. L’absence de
champs requis refuse la vérification plutôt que de sélectionner une
interprétation plus ancienne. Le texte diagnostique opaque n’est pas utilisé
comme sémantique de la VM.

Le format avec autorité de provenance préserve également le propriétaire exact
de grammaire et son autorité source à travers la matérialisation, la promotion
de candidat et l’inscription de membre. Une grammaire conservée correspond à
une autorité immuable ; des grammaires différentes peuvent partager une
autorité. Les autorités de source et de provenance utilisent un unique espace
d’identités, tandis que les identités de grammaire, de recherche,
d’initialiseur et de regard payé restent distinctes. La provenance doit exister
avant l’initialisation et ne peut pas disparaître une fois conservée. Les
champs manquants ne sélectionnent pas un format plus ancien.

Ces liaisons concernent les identités d’autorité. L’identité exacte de l’objet
de provenance et son lien avec la définition exécutable, les événements
d’allocation/paiement de regard et les reçus d’invocation privés restent des
obligations distinctes. Exécuter un test natif figé et vérifier sa projection
exportée n’établit pas la correction pour toute exécution à l’exécution.

`VerumExternalReplay/AcquisitionScheduling.lean` sépare les adresses de
déclaration, les ouvertures payées et les tours de service. Son énumération
diagonale atteint chaque profondeur positive finie et chaque tour de preuve.
Dans la projection de la file vers des identités de tentative détenues stables,
une entrée ayant `k` prédécesseurs est sélectionnée en au plus `k + 1` tours
de service lorsque les nouvelles arrivées et les tentatives inachevées entrent
en queue. Seule l’ouverture consomme un regard payé ; une source non ouverte
différée par manque de ressources reçoit le regard courant lorsqu’elle finit
par s’ouvrir. Un refus de ressource ne fournit aucune évaluation sémantique
négative.

Un tour de source fixé conserve les identités nominales de propriétaires même
lorsque leurs positions de stockage changent. Lorsque tous les propriétaires
ordonnancés sont encore disponibles, la sélection renvoie exactement le préfixe
figé de l’effectif ; les nouveaux arrivants attendent le tour suivant. Perdre un
propriétaire refuse la sélection plutôt que de le substituer ou de le sauter.

La recherche persistante alterne une frontière ininterrompue et un curseur de
revisite. Les révisions de profil remplacent le curseur de revisite sans
réinitialiser ce tour ni la frontière. Pour un curseur dont le successeur
réussi augmente son rang de un, `n` déclarations achevées font avancer le rang
de frontière d’au moins `floor(n / 2)`, même avec des révisions et des
suspensions entrelacées. Une déclaration compte lorsque son adresse et son
successeur sont conservés : l’ouverture peut ensuite manquer de travail.
Réessayer une adresse existante, un successeur refusé et une interrogation
ordinaire de service ne comptent pas comme nouvelles déclarations.

Lorsqu’un curseur de revisite est disponible, le décompte est exact : commencer
par un tour de frontière donne `ceil(n / 2)` avancées de frontière, tandis que
commencer par un tour de revisite donne `floor(n / 2)`. Les révisions
conservent la phase ; les suspensions préservent l’état entier. La prémisse de
disponibilité importe : sans curseur de revisite, le repli peut faire avancer
la frontière sur les deux tours. Ce sont des décomptes de déclarations
achevées, et non des bornes sur les appels ou le temps d’exécution.

L’application de ces bornes exige une propriété conservée, des profils
d’admission compatibles, des rappels qui rendent la main, du travail utilisable
après capture et routage, et un travail atomique suffisant ou de véritables
continuations de VM. La projection d’ordonnancement ne prouve pas que ces
ressources deviendront disponibles ni que les charges utiles de continuation
archivées restent intactes. Achever l’admission d’une déclaration exige aussi
de véritables observations entrantes ; l’équité CPU seule ne peut pas achever
la collecte. La borne n’établit ni la vitesse d’acquisition, ni la rétention
infinie en mémoire fixe, ni la conformité native de l’ordonnanceur.
`check_acquisition_scheduling.py` vérifie les preuves et rejette les
affirmations altérées concernant la substitution de propriétaire, les
réinitialisations de frontière, les refus de ressources, les prix et le
stockage.

`VerumExternalReplay/FiniteDecoder.lean` prouve une limite empirique pour une
représentation fixée sur une cohorte étiquetée finie. Si `n[z,y]` compte les
observations de valeur de représentation `z` et d’étiquette `y`, aucun
décodeur déterministe de cette représentation ne peut étiqueter correctement
plus de `sum_z max_y n[z,y]` observations. Une étiquette majoritaire
sélectionnée constructivement dans chaque fibre atteint la borne. Tout état ou
historique de décodeur utilisé pour distinguer des observations doit être
inclus dans la représentation. Les observations répétées conservent leur
multiplicité ; des étiquettes conflictuelles dans une même fibre empêchent un
décodage parfait même lorsque l’entrée brute elle-même a été conservée.

Si la représentation grossière se factorise à travers une représentation plus
fine, chaque décodeur grossier peut être relevé vers la représentation plus
fine, de sorte que son meilleur décompte atteignable ne peut pas décroître.
Cela décrit les distinctions disponibles, et non si un apprenant les acquerra
ou les exploitera. La preuve exige un encodage fidèle des classes d’égalité
réelles de la cohorte et du domaine fini d’étiquettes. Elle ne certifie ni un
extracteur natif ni n’extrapole la précision d’entraînement à de nouvelles
observations. `test_finite_decoder.py` vérifie le graphe de preuve constructif
et rejette les bornes qui écartent les répétitions, inversent le raffinement
ou transfèrent un résultat spécifique à une cohorte vers des données non vues.

`VerumExternalReplay/CategoricalPrediction.lean` prouve la prédiction exacte
de Dirichlet à demi-effectif sur alphabet fini : une étiquette d’effectif `c`
possède la probabilité `(2*c + 1) / (2*total + K)`, où `K` est la taille fixée
de l’alphabet. Chaque observation est notée avant que son effectif ne soit
incrémenté. Les étiquettes inconnues sont refusées. Les preuves établissent
des probabilités de chemin positives, la normalisation sur tout arbre fini
futur, des effectifs indépendants pour chaque contexte et la normalisation
lorsque le contexte suivant est choisi à partir d’observations antérieures. Un
suffixe réservé part des effectifs d’entraînement fournis ; la composition
d’échantillons préserve chaque facteur et chaque effectif sans réinitialiser
le prédicteur.

`VerumExternalReplay/CommonWindow.lean` sépare la réévaluation descriptive de
l’admission. Au sein de chaque contexte commun, les deux partitions utilisent
le même alphabet déclaré, y compris les issues absentes de la fenêtre
observée. Leurs ensembles de cellules, effectifs conservés et sélecteurs
peuvent différer. La sélection de contexte utilise le préfixe précédant
l’issue suivante. Le modèle prouve que les deux partitions acceptent exactement
les mêmes mots finis et que chaque distribution somme à un sur cet espace
complet de mots. Les étiquettes inconnues sont refusées ; le support n’est pas
élargi à partir des issues en cours de notation. Fixer la déclaration avant
l’admission reste une obligation source.

Pour des probabilités enfants `q_old`, `q_new` et une référence positive
partagée `p`, le rapport `(q_new / p) / (q_old / p)` égale `q_new / q_old`.
L’ancien enfant doit également avoir une probabilité positive. La comparaison
conserve les masses d’origine de nom et de regard payé : son rapport pondéré
vaut `(q_new * mass_new) / (q_old * mass_old)`. Les fractions non réduites
équivalentes sont acceptées. Le vérificateur d’obligations du modèle exige la
même identité de fenêtre conservée, le même support ordonné et la même valeur
de référence ; des lignes égales dans des fenêtres détenues séparément ne
satisfont pas cette exigence d’identité. L’égalité de pointeurs natifs dépend
d’une construction immuable pour établir les autres propriétés. Ces lois ne
rejouent pas une implémentation étrangère ni n’établissent une garantie
statistique d’admission. Un score descriptif de remplacement ne peut pas créer
de nouvelle preuve ni d’autorité d’installation.

`check_common_window_export.py` rejoue les probabilités KT du parent et des
deux enfants à partir des lectures natives exportées et du support commun
déclaré. Il vérifie les rapports de compression exportés et l’annulation de la
référence partagée. Chaque contexte conserve son propre alphabet, y compris les
étiquettes non observées. Les champs de prix d’origine doivent concorder avec
leurs facteurs déclarés de nom et de regard ; une allocation à usage unique
n’invente pas un regard payé.

Ce rejeu prend les lectures et l’observation de propriétaire partagé comme
entrées. Les descriptions de débogage de programme et les métadonnées de
requête ne prouvent ni l’exécution de la VM ni l’accès causal. L’export
n’expose pas l’étape native de comparaison pondérée par les prix, de sorte que
sa correspondance reste une obligation distincte. Des scores concordants
n’établissent ni que le support a été déclaré avant les issues ni n’autorisent
l’admission statistique.

`VerumExternalReplay/CausalCoding.lean` fournit un noyau binaire de prédiction
dont les probabilités dépendent de l’état conservé avant que chaque bit ne soit
observé. L’espace complet des mots finis est normalisé depuis chaque état
initial. La notation en continuation préserve l’état entraîné et chaque facteur
de probabilité. Un masque XOR résiduel fixé avant le corps préserve sa
longueur et permute cet espace, y compris lorsque le masque est plus court ou
plus long que le corps. Choisir le masque ou l’état initial à partir du corps
en cours de notation ne satisfait pas ce contrat.

`VerumExternalReplay/BinaryPrediction.lean` instancie ce noyau à l’aide du
prédicteur catégoriel à demi-effectif existant. Son théorème de correspondance
identifie à la fois la vraisemblance exacte de chemin et les effectifs finaux
conservés avec la notation catégorielle. Tout corps binaire fini possède une
masse positive. La bibliothèque de fractions exactes prouve également
l’annulation d’un facteur positif commun dans un rapport de vraisemblance, de
sorte que des facteurs de longueur identiques peuvent être annulés des deux
scores sans modifier le rapport.

`VerumExternalReplay/KTMerge.lean` compare deux mots binaires initialisés
séparément avec leur concaténation sous le même prédicteur KT exact. Pour deux
mots de seize zéros, le rapport de fusion vaut
`315208830571481 / 62142696120150 > 3` ; pour seize zéros suivis de seize uns,
il vaut `1 / 601080390 < 1`. Un poids de nommage fixé à `1/3` permet donc le
premier achat et refuse le second. L’égalité au prix ne procure aucun gain.
Les deux paires de mots ont une probabilité positive sous la même source IID
équitable, de sorte qu’une loi source partagée n’impose ni des effectifs
d’échantillons concordants ni une fusion rentable.

Ce sont des probabilités de mots ordonnés, et non des probabilités d’événements
de comptage avec facteurs multinomiaux. Les preuves identifient les fractions à
la notation séquentielle ; elles n’infèrent ni un temps d’achat universel, ni
une impossibilité d’apprentissage binaire, ni une garantie de sélection
adaptative, ni un regret fini indépendant de la source à partir d’une
approximation asymptotique. L’audit d’axiomes Lean n’autorise que les
dépendances héritées d’extensionalité propositionnelle et de correction de
quotient. Vérifier les inégalités entières correspondantes avec les tactiques
de théorème de Verum constitue un contrôle distinct : les métadonnées de
décharge par tactique ne sont pas un certificat de noyau rejouable nativement.

`VerumExternalReplay/PositionPrediction.lean` modélise des cellules de
compteurs indépendantes sélectionnées par clés exactes. Il prouve que noter un
corps par rapport à des compteurs figés concorde avec la notation incrémentale
lorsque le calendrier de positions est injectif. Cette condition importe :
réutiliser une cellule au sein du corps modifie les probabilités ultérieures.
Le prédicteur résiduel utilise les octets complets de contexte et la position
du bit comme clé ; la référence brute utilise uniquement la position du bit.

`VerumExternalReplay/ResidualPrediction.lean` rejoue les lignes d’octets
achevées dans l’ordre du bit de poids faible au bit de poids fort, en
préservant les deux banques de compteurs et le rapport exact à travers
l’entraînement, l’évaluation fraîche et la continuation en direct. Son
adaptateur d’export natif strict vérifie chaque frontière fournie, y compris
toutes les clés et tous les effectifs alloués, et consomme l’ensemble du flux.
Les témoins intermédiaires de transition sont des indices de calcul non fiables :
Lean prouve chaque transition avant de la réutiliser dans le théorème du flux
complet. Le vérificateur audite les axiomes des théorèmes et lie les identités
d’export, de modèle et de producteur à un instantané de rejeu immuable.

Cela établit la correspondance pour la preuve de lignes achevées fournie. Cela
ne prouve ni l’exécution native de la VM, ni la causalité physique
pré-observation, ni le comportement des transactions partielles, ni les refus
de débordement, ni les garanties statistiques d’arrêt. Ceux-ci exigent leurs
propres preuves d’implémentation et des hypothèses explicites.

`VerumExternalReplay/FiniteWire.lean` combine ce noyau avec une loi de
longueur propre. La loi conserve la masse à chaque coupure finie et prouve que
la masse restante devient inférieure à toute tolérance rationnelle positive. La
conservation seule est insuffisante : une distribution peut laisser une masse
positive sur des corps infinis. La loi géométrique concrète attribue à la
longueur `n` la masse `2^-(n+1)` et prouve que sa queue s’annule. Une largeur
d’unité fixe prend en charge les longueurs en bits ou en octets ; la notation
dérive la longueur du corps complet et refuse les unités incomplètes.

`VerumExternalReplay/AdaptiveLength.lean` étend cette loi propre avec un
histogramme partagé de longueurs d’octets achevées. Avec un effectif `C(n)` et
un total `N = sum C(n)`, la longueur suivante possède la probabilité
`(C(n) + 2^-(n+1)) / (N+1)`. Un préfixe de `m` octets utilise la queue
inclusive `(sum(n >= m) C(n) + 2^-m) / (N+1)`. Les preuves établissent la
conservation exacte, une queue qui s’annule, un support positif pour les
longueurs non vues et un incrément d’effectif par ligne achevée, y compris les
lignes vides. Partager ce facteur positif entre le candidat et la référence
préserve exactement leur rapport de vraisemblance ; cela modifie tout de même
leurs probabilités absolues.

`VerumExternalReplay/AdaptiveResidual.lean` compose la banque de longueurs
apprise avec les prédicteurs positionnels conservés. Sa partition de préfixes
inclut l’arrêt à la longueur courante en octets et les 256 octets suivants
possibles. Cela exige un noyau causal commun, un état conservé et un masque
fixé à travers les longueurs finales ; une normalisation séparée à chaque
longueur n’implique pas cette cohérence.
L’adaptateur de lignes achevées vérifie l’histogramme appris par rapport à
chaque frontière fournie. Des adaptateurs natifs distincts de requête et de
frontière vérifient les probabilités exactes du candidat et de la référence,
les prévisions conservées, les banques privées de lignes partielles et les
résultats observés de refus et de publication par rapport aux enregistrements
figés. Les historiques répétés réutilisent des preuves de transition vérifiées
par le noyau ; chaque prévision et requête fournie conserve néanmoins sa propre
assertion vérifiée. Ces rejeux finis ne prouvent ni chaque exécution native,
ni les défaillances d’allocateur, ni les chemins de débordement, ni chaque
événement physique d’échantillonnage.

`VerumExternalReplay/AtomicPublication.lean` modélise une publication qui
détient à la fois une révision d’observateur et une banque apprise immuable.
L’admission exige les identités exactes de la coupure de lecture et de la
banque précédente. Une mise à jour vérifiée prouve également que sa transition
préparée appartient à cette lecture ; cet invariant de constructeur privé
justifie la validation (`commit`) sous-jacente de l’observateur. Les refus
étrangers et périmés conservent les deux composantes publiées et renvoient la
même mise à jour. Le transfert rejeté vers un frère préserve donc l’autorité
de la mise à jour chez son propriétaire d’origine.

`VerumExternalReplay/PredictiveReplay.lean` compose les lectures
pré-événement, les mises à jour de la VM et l’apprentissage sur cible complète.
Rejouer une queue conservée par morceaux donne le même résultat que la rejouer
en une fois. Chaque ligne achevée ajoute un échantillon et une observation de
longueur, y compris une cible vide. Faire avancer uniquement la VM ne peut donc
pas produire la frontière apprise cohérente pour une queue non vide.
`VerumExternalReplay/ResidualContinuation.lean` relie la notation incrémentale
bit par bit à cette opération sur ligne complète. Une étape distincte de fin de
ligne publie l’échantillon, le total de bits et l’observation de longueur ; le
traitement du dernier bit est insuffisant. Les étapes atomiques de notation
refusées conservent l’intégralité du curseur privé, et des pauses arbitraires
préservent le résultat achevé sans compter la ligne deux fois.

`verification/external/lean/check_predictive_transactions.py` relie ces lois à
un flux complet d’événements natifs figé. Il vérifie les identités conservées
de coupure, d’entrée, de score et de modèle ; évalue les programmes de lecture
et de mise à jour exportés ; et compare chaque état observé de scoreur partiel
à un préfixe vérifié du modèle incrémental. L’admission de la validation est
dérivée des identités réelles de coupure et de score. Les refus doivent
conserver les deux composantes publiées et renvoyer la même mise à jour. Les
identités fraîches de révision, de score et de modèle ne peuvent pas réutiliser
des allocations conservées antérieures, même lorsque leurs charges utiles
concordent. Les prévisions figées conservent leurs effectifs de modèle
d’origine à travers les validations ultérieures. Les preuves de préfixe
partagées sont vérifiées avant réutilisation, et chaque observation fournie
conserve sa propre obligation.

Les frontières de score initiales et les encodages de rappels explicitement
déclarés sont des prémisses d’entrée pour ce rejeu de transactions. Un appel de
préparation de la VM peut gagner en progression avant un refus ultérieur de
ressource ; la loi de curseur inchangé s’applique à une étape atomique de
notation refusée. Les trames internes de la VM et les classifications natives
d’erreurs nécessitent des preuves de continuation distinctes. Ces observations
finies n’établissent ni un comportement natif universel de débordement,
d’allocateur, d’empoisonnement, ni un comportement universel de causalité
physique.

L’expressivité est une obligation distincte de la propriété, de la
normalisation et du rejeu réussi. `AcquiredBytes` modélise un langage de
primitives d’observateur acquis dont les opérations préservent les feuilles de
chaînes d’octets existantes. Une sortie réussie ne peut contenir que des
chaînes d’octets issues de ses entrées, de l’historique conservé ou des
littéraux finis du programme. L’indexation d’octets produit un nombre ;
l’appariement, la sélection et l’extraction sensorielle ne construisent pas de
nouvelle chaîne d’octets. La preuve élève cet invariant à travers la sémantique
existante des programmes typés et le code fini à appels imbriqués. Un décodeur
exact `(Bytes context, Bytes mask)` préserve la même restriction.

Le modèle prouve une transformation séparante dépendant de l’entrée : ajouter un
octet à une entrée ne peut être implémenté pour toute entrée finie par aucun
ancien programme fixé. L’argument général tient compte de ses littéraux finis ;
le cas sans littéraux possède déjà un contre-exemple d’un octet. Le résultat
sur entrées non bornées ne suppose pas qu’une machine native dispose de
ressources illimitées. Le source Rust figé possède une correspondance relue
avec le modèle de primitives ; cette relecture n’est pas une traduction
vérifiée mécaniquement de la sémantique Rust.

`ProgramProperties` fournit un contrat d’extension général : les anciens
programmes plongés doivent préserver leur sémantique partielle exacte, tandis
qu’une expressivité additionnelle stricte exige un comportement qu’aucun ancien
programme ne peut réaliser. Des constructeurs généraux de séquences instancient
ce contrat comme exemple de modèle. Ce n’est pas une affirmation selon
laquelle ces constructeurs seuls fournissent l’universalité. L’itération
structurelle, les continuations conservées, la simulation sémantique d’autres
architectures, l’acquisition et le coût computationnel exigent des preuves
supplémentaires. Les rappels de décodeur externes arbitraires et la VM complète
se situent hors du modèle de primitives préservant les octets.

`ConditionalExpressiveness` sépare un modèle de probabilité normalisé de la
classe de dépendances qu’il peut exprimer. Avec le modèle, le contexte, le
masque et la longueur fixés, les facteurs positionnels indépendants obéissent à
`P(00) × P(11) = P(01) × P(10)`. Les facteurs communs de longueur et de bits
restants préservent cette identité. La loi strictement positive avec des
probabilités diagonales `3/8` et des probabilités hors diagonale `1/8` la
viole, bien qu’elle soit normalisée. Cela isole une limite d’indépendance plutôt
qu’un problème de lissage de masse nulle.

Le modèle existant à noyau causal peut conserver le préfixe cible et réalise
cette loi corrélée. Les modèles positionnels se plongent exactement, et un
théorème général de transport exige à la fois l’accord des probabilités et la
préservation des transitions d’état futures. Ce sont des résultats sémantiques
d’expressivité. Ils ne prouvent ni l’acquisition, ni l’efficacité
computationnelle, ni la correspondance d’implémentation native, et n’imposent
aucune limitation de ce type aux mélanges ni aux autres familles de modèles.
Les preuves de normalisation et de propriété du modèle positionnel natif
restent valides.

`check_expressiveness_export.py` vérifie des témoins séparants natifs figés.
Il rejoue des lignes d’entraînement complètes, des prévisions, des masses
ponctuelles exactes et l’événement de conditionnement déclaré. Il évalue
également un ancien programme de mise à jour pré-événement sur des ordres
d’issues opposés, en comparant les valeurs de VM résultantes, les banques
apprises entières, les octets cibles renvoyés et les identités nominales
observées. Le rejeu utilise le plongement exact dans le contrat dépendant des
issues. Les identités enregistrées du source, du binaire et du journal lient
les données fournies ; des contrôles stricts rejettent les programmes, la
propriété et les probabilités altérés. Ce sont des observations finies avec une
prémisse explicite de banque graine et de rappel, et non un rejeu du cycle de
vie causal plus récent ni une preuve d’exécution native arbitraire.

`FrozenTraining` sépare les paramètres conservés par une prévision de son
chemin causal évolutif et de son delta d’entraînement en attente. Le chemin
peut dépendre des bits cibles antérieurs ; la notation lit toujours la banque
de paramètres d’origine. Les visites répétées à la même cellule statistique
accumulent leur multiplicité complète. La ligne achevée publie ce delta une
seule fois. Le découpage par blocs et les étapes de notation refusées
préservent le résultat final, et une ligne partielle ne peut pas renvoyer de
banque achevée.

Cette distinction importe lorsque des clés entrent en alias. En partant d’une
cellule KT binaire vide, deux bits zéro ont une vraisemblance figée de `1/4`.
Mettre à jour cette cellule entre les bits produit plutôt `3/8` : un contrat de
prévision différent. Le modèle générique prouve l’égalité avec la prévision
figée déclarée sans exiger de clés distinctes, et conserve le théorème de
normalisation sur corps finis.

`StoppedProcess` étend la prédiction causale aux blocs complets dotés d’un
choix STOP à chaque frontière. Une probabilité ponctuelle inclut son STOP
final ; un cylindre de préfixe l’omet. Chaque coupure finie de continuations
possibles, jointe à sa queue restante, égale ce même cylindre. L’interface de
notation refuse les blocs partiels ou surdimensionnés. Une borne uniforme de
continuation fournit une queue géométrique et un seuil de coupure fini
explicite pour chaque tolérance d’erreur positive, prouvant qu’aucune masse ne
subsiste sur les sorties infinies. Des probabilités d’arrêt positives à des
préfixes individuels ne fournissent pas à elles seules cette garantie.

`ContextualStop` instancie ce modèle avec des cellules KT distinctes STOP et
BIT. Un sélecteur total reçoit le type de décision et les bits bruts déjà
révélés dans l’ordre du plus récent au plus ancien. Il choisit un contexte et
une inversion optionnelle d’issue ; la notation lit une unique banque figée
tout au long de la ligne. Les issues canoniques d’entraînement préservent
l’inversion et chaque visite répétée de cellule, y compris le STOP final. Si
chaque effectif figé STOP vaut au plus `C`, l’une ou l’autre issue possède une
probabilité d’au moins `1 / (4*C + 2)`, uniformément sur les préfixes. Cela
établit la terminaison propre sans exiger de clés de contexte distinctes. Les
effectifs natifs à largeur fixe exigent une arithmétique plus large avant que
leur somme soit doublée.

Ce sont des lois exactes de modèle. La correspondance exige encore que le
sélecteur réel, l’ordre des bits sur le fil, l’arithmétique des compteurs, les
pauses conservées et la publication de ligne achevée concordent avec elles. Un
sélecteur indéfini est un refus, et l’épuisement des ressources conserve le
travail en attente ; ni l’un ni l’autre ne peut être réinterprété comme une
issue de probabilité nulle. Le modèle positionnel natif reste un contrat pris
en charge distinct.

L’adaptateur d’export contextuel figé vérifie chaque tentative native fournie
pour son jeu de tests de sélecteur déclaré : ordre du préfixe brut, contexte
sélectionné et inversion, refus de travail, banques figées et en attente,
probabilités ponctuelles et de référence exactes, et étape distincte de
publication de ligne achevée. La comparaison de banques creuses couvre à la
fois les clés fournies et les clés attendues ; une comparaison vérifiée de
support prouve l’accord des effectifs à chaque clé. Les visites répétées
conservent leur multiplicité complète.
`verification/external/lean/check_contextual_rows_export.py` lie le rejeu aux
identités figées du source et de l’artefact. Ce contrôle fini de projection
n’établit ni la totalité d’un sélecteur acquis arbitraire, ni le raffinement
natif Branch/Fold, ni le comportement d’allocateur, ni la propriété de
pointeur.

`PartialPrediction` fournit un contrat distinct pour les sélecteurs partiels.
Chaque décision résolue possède une paire normalisée de poids ; les sélections
refusées et en attente conservent des issues explicites et leur masse
entrante. Une trace achevée réussie possède exactement le produit de ses
facteurs résolus. Chaque coupure finie conserve la masse totale à travers les
feuilles achevées, refusées et en attente, tandis que la portion achevée vaut
au plus un. Chaque trace finie réussie apparaît dans toutes les coupures
suffisamment profondes, de sorte que la borne n’omet pas les succès difficiles.

Un produit défini sur préfixe borne donc la masse des continuations finies
réussies. L’égalité exige des preuves supplémentaires de totalité et de queue
évanescente. Une sélection indéfinie reste un refus typé, les pauses de
ressources restent en attente, et l’épuisement de l’horizon de preuve préserve
la masse non résolue. L’interface partielle STOP/BIT utilise le même protocole
de bloc et admet le modèle arrêté total comme cas particulier. La
correspondance native et la totalité du sélecteur exigent toujours leurs propres
preuves.

`OutcomeTransitions` donne à l’exécution en direct et au rejeu d’historique un
contrat unique sur ligne achevée. La prédiction précède l’issue ; la même issue
capturée pilote à la fois la transition d’état et l’apprentissage. Une capture
provenant d’une autre distribution conservée est refusée. Les anciennes mises à
jour s’y plongent en ignorant l’issue, ce qui prouve leur limitation : des
historiques pré-événement égaux donnent des résultats de VM égaux quel que soit
l’ordre des issues. Le modèle se compose avec l’entraînement sur ligne figée et
la garde nominale de publication existante. Le décodage d’état et de banque
reste une prémisse explicite.

Une implémentation doit conserver les issues achevées réelles indépendamment
de la sélection d’échantillons d’entraînement, préserver leur ordre et la
propriété de distribution, et utiliser la même sémantique de mise à jour
pendant l’acquisition, l’installation et l’exécution en direct. La comparaison
d’ancre seule n’établit pas d’où provient une capture physique. Ces modèles
spécifient les obligations de correspondance ; ils ne certifient pas chaque
chemin natif et ne remplacent pas le rejeu lié à la source.

`CausalJournal` sépare un événement physique achevé de la disponibilité de ses
octets cibles. La liaison vérifie un journal complet et l’ancre de révision
conservée exacte. La distribution ferme ce journal jusqu’à l’achèvement ; une
action étrangère ou une livraison non observée renvoie l’invocation conservée.
Une publication réussie préserve l’historique antérieur, remplit l’emplacement
réservé et conserve l’issue réelle. Une action connue sans octets de capteur
peut être enregistrée, tandis que sa cible reste indisponible. L’ancienne
confirmation ne porte aucune issue et ne peut pas être traitée comme un rejeu
causal complet. La projection de capture concorde avec la sémantique cible
existante et ignore les octets de redémarrage. L’identité d’ancre et
d’emplacement native, la fidélité des rappels et le comportement interne de
curseur exigent des preuves de correspondance distinctes.

`check_physical_causal_export.py` vérifie les réservations physiques figées,
les échecs d’action structurés, les octets cibles exacts et les observations
complètes de publication de journal. Le rejeu vérifie chaque terme de conjonction
exporté de garde de propriété, la fraîcheur de l’emplacement réservé, les refus
conservés, l’ordre d’achèvement indépendant et la préservation des anciennes
entrées. Les rapports distinguent `captured_publications`, qui conservent les
issues achevées, de `legacy_publications`, qui enregistrent les événements sans
issues. La préparation est vérifiée quant à la continuité de l’étape externe,
à l’invariance de la propriété publiée et aux bornes de budget de travail. Les
comparaisons de pointeurs et de racines natives restent des observations
d’exécution fournies ; les curseurs internes d’arbre, le comportement
d’allocateur et la vérité de l’adaptateur physique sont hors de cette preuve.

`CausalObservation` relie le contrat sur ligne achevée à un rappel scalaire
natif déclaré : décoder l’issue exacte en petit-boutiste sur huit octets,
l’ajouter aux entrées pré-événement conservées et préserver leur identifiant
d’interface. Les mauvaises largeurs et les octets hors plage sont refusés. La
lecture utilise toujours la requête pré-issue ; la mise à jour exécute le
programme acquis exporté sur les entrées complétées.

`AcquiredCausalObservation` étend ce contrat aux événements structurés, aux
requêtes, aux traces et aux octets d’issue exacts. Les deux adaptateurs
utilisent la même loi de complétion d’entrée : ajouter une valeur décodée tout
en préservant l’interface et l’intégralité du préfixe d’entrée. Le décodeur
d’octets possède un aller-retour prouvé et ne peut pas créer d’alias entre fils
acceptés distincts. L’admission de ligne du récepteur compare la source, la
requête et le contexte complets pré-événement, y compris les données
sensorielles, la pose et l’action. Une vérification distincte du journal exige
la même entrée pré-événement et le fil complet d’issue. Ce sont des lois de
modèle ; l’adaptateur natif doit toujours fournir les lignes comparées et les
observations de publication pour établir la correspondance d’implémentation.

`check_causal_snapshot.py` rejoue les historiques complets exportés, y compris
les observations précédant chaque lecture évaluée, et vérifie l’installation
par rapport à l’historique conservé. Les banques d’entraînement et d’évaluation
fraîche, les branches d’ordre d’issues, les entrées de mise à jour complétées,
les lectures finales, les prévisions et la publication nominale sont vérifiés
ensemble. Des contrôles stricts rejettent les historiques, états, entrées
d’issues, valeurs de banques falsifiés et révisions réutilisées. Les identités
de la source et du reçu natif sont conservées avec l’export figé. Cela établit
la correspondance pour les instantanés exportés. La fidélité native de capture,
l’autorité physique du journal, l’identité de pointeur d’interface,
l’acceptation d’acquisition et les continuations internes de la VM restent hors
de cette preuve ; la sémantique du rappel scalaire et l’association entre
export et programme sont des prémisses explicites.

La sérialisation typée sans perte est une obligation distincte. L’aller-retour
de son décodeur prouve l’injectivité, et le ré-encodage identifie l’image
canonique, en excluant les alias acceptés. Restreindre les probabilités filaires
à cette image donne une masse totale d’au plus un. Elle est normalisée à une
longueur choisie exactement lorsque la masse omise est nulle ; le XOR ne
supprime pas cette condition. Ces modèles exécutables établissent la
comptabilisation de la masse, sans établir de représentation apprise, de
correspondance avec un scoreur natif, de dominance du modèle nul ou de borne
statistique à horizon infini.

### Maximum KT à effectifs fixes {#fixed-count-kt-maximum}

Les certificats de preuve natifs établissent le maximum KT exact lorsque
l’histogramme complet par issue est fixé. Pour une taille d’alphabet déclarée
`K > 0`, définissons `R(a,n) = product(i < n, a + 2*i)`. Une cellule ayant les
effectifs `n_y` a pour vraisemblance `product_y R(1,n_y) / R(K,sum_y n_y)`.
Parmi toutes les partitions finies préservant chaque effectif d’issue, le
maximum vaut `product_y (R(1,n_y) / R(K,n_y))`.

La preuve construit une partition atteignant cette valeur : une cellule pure par
issue, y compris les coordonnées à effectif nul. Elle dérive la positivité, le
découpage, la fusion, la préservation de l’histogramme complet, la suppression
de cellule nulle et la division par la vraisemblance empirique fixée du parent.
Une loi distincte sur plage de facteurs relie le parcours groupé de compteurs
démarrant à zéro au même produit montant. Des effectifs totaux égaux ou le
nombre d’issues observées ne peuvent pas remplacer l’histogramme complet ni
l’alphabet déclaré.

Les [certificats arithmétiques constructifs](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
utilisent l’induction et l’élimination d’identité. Les deux algorithmes natifs
de vérification vérifient leurs termes de preuve ; le rejeu Lean indépendant
vérifie les termes exacts avec des listes d’axiomes vides. Le producteur
partage les lemmes vérifiés via des applications ordinaires et des produits
équilibrés, évitant l’expansion répétée sans élargir le noyau de confiance. Ce
sont des certificats portables, et non des tactiques supplémentaires du langage
source.

Le [rejeu de scoreur figé](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
reconstruit les effectifs à partir des coordonnées ordonnées de contexte, de
cellule et d’issue, puis vérifie en Lean les fractions exactes de KT et de
vraisemblance du parent ainsi que l’enveloppe. Les comparaisons de fractions
exigent des numérateurs et dénominateurs positifs. Le rejeu lie les identités
de l’export, du modèle capturé, du producteur et du vérificateur, et exige une
liste de candidats fixée indépendamment. Il s’agit d’une correspondance
d’export fini ; la traduction Rust, les lois génériques `Clone`/`Ord`, la
correction d’implémentation de BigUint et la propriété physique restent des
obligations distinctes. La borne est diagnostique : elle n’autorise ni
prédicteur, ni admission, ni élagage, ni réévaluation tarifaire.

### Capacité aveugle aux issues {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` prouve une borne supérieure finie
exacte sur la vraisemblance KT enfant divisée par le maximum de vraisemblance
empirique du parent. Pour une taille d’alphabet positive fixée `K` et `n`
observations, posons `q = n / K` et `r = n % K`, avec division entière. Avec
la factorielle montante `(a)_m` et `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, la
borne vaut `G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, avec `0^0 = 1`. La
preuve couvre chaque partition finie de raffinement de largeur `K` et construit
une partition atteignant l’égalité : des totaux d’étiquettes équilibrés scindés
en enfants à étiquette pure. Les contextes vides contribuent un ; les bornes
se multiplient entre contextes.

`VerumExternalReplay/CapacityRecurrence.lean` prouve la mise à jour exacte à
une observation, y compris le passage au quotient suivant. La borne n’est pas
monotone par rapport au nombre d’échantillons : par exemple, `G(8,1) = 1/8`
mais `G(8,2) = 1/16`. Elle peut exclure un seuil à un préfixe particulier ; elle
ne peut pas justifier d’écarter définitivement un candidat ni d’en accepter un
sans son score exact. Un contexte singleton a une capacité de `1/K`, de sorte
que raffiner des contextes uniques d’état exact ne peut pas à lui seul fournir
une généralisation prédictive partagée à travers des états non vus.

Ces preuves d’arithmétique rationnelle utilisent les axiomes standard de Lean
`propext`, `Classical.choice` et `Quot.sound`. Elles établissent un maximum
algébrique fini, et non une borne d’erreur statistique, une exécution native ou
la correction de la comptabilisation des ressources. Le vérificateur de rejeu
natif fini conserve sa propre politique d’axiomes plus restrictive.

Pour une vraisemblance parentale positive et un `alpha*q` positif, la
comparaison exacte `Q / Pmax > 1 / (alpha*q)` équivaut à `alpha*q*Q > Pmax`.
Ici, `q` est la masse allouée de programme et de regard. La comparaison
distincte de préférence de code `q*Qchild > QparentPredictive` n’établit pas
une borne de faux positifs sous toutes les hypothèses nulles.

`VerumExternalReplay/FiniteAdmission.lean` prouve une borne d’erreur finie
conditionnelle sur un espace d’issues commun dont les atomes sont des chemins
d’expérience complets. Si la masse prédictive somme à au plus un et que le
maximum de vraisemblance du parent domine point par point la véritable
probabilité nulle, la probabilité de rejet d’un test vaut au plus `alpha*q`.
L’union sur une famille payée finie vaut au plus `alpha*sum(q)`, donc au plus
`alpha` lorsque les allocations somment à au plus un. Les événements de rejet
qui se chevauchent n’exigent aucune hypothèse d’indépendance. Une sélection
dépendant des données n’est couverte que lorsque son rejet implique que l’un de
ces mêmes tests payés rejette. Chaque entrée répétée est facturée ; un nouveau
nom ou regard n’est pas gratuit. Utilisez `0 < alpha < 1` pour un niveau
d’erreur non trivial.

`VerumExternalReplay/FiniteRisk.lean` étend ce fondement aux premiers
franchissements à des horizons finis arbitraires. Une masse prédictive
positive ou nulle s’écoule de chaque historique vers son ensemble complet
d’issues suivantes possibles sans augmenter. Les historiques de premier
franchissement forment une coupure : les descendants d’un franchissement
antérieur ne sont pas comptés à nouveau. Le modèle prouve que leur masse égale
l’événement complet de chemin sous un flux nul conservatif. Si la masse nulle
est bornée par une enveloppe `D`, alors franchir `D <= alpha*q*Q` possède une
masse d’événement d’au plus `alpha*q`. Cette comparaison n’utilise aucune
division et reste définie sur les historiques de masse nulle ; le rapport
lui-même n’a pas besoin d’être une surmartingale. Une famille finie pré-déclarée
d’allocation totale au plus un possède un risque d’union d’au plus `alpha`, y
compris pour les événements qui se chevauchent.

La publication différée est couverte lorsque chaque chemin publié conserve un
véritable franchissement de seuil antérieur issu de cette même expérience.
L’événement de chemin sélectionné est alors un sous-ensemble de l’événement de
franchissement, de sorte que sa probabilité obéit à la même borne. La
sélection peut dépendre de l’historique fini complet ; elle n’a pas besoin de
publier le franchissement le plus précoce. Cela n’autorise ni un nouveau
prédicteur, ni une frontière d’expérience rétrospective, ni une allocation
modifiée, ni un reçu de franchissement inventé. Une implémentation doit
préserver la propriété et le préfixe causal qui relient la publication à son
franchissement d’origine.

Le théorème exige des branches d’issues complètes, une masse prédictive causale
et une domination nulle point par point. Il n’infère pas ces propriétés à
partir d’une trace native réussie. La sémantique de probabilité à horizon
infini, les déclarations adaptatives, la propriété conservée des lignes et le
calcul exact de vraisemblance de l’implémentation exigent leurs propres preuves
de correspondance.

Ce sont des garanties conditionnelles explicites. La preuve ne déduit ni la
dominance de vraisemblance nulle, ni la sélection causale de contexte, ni un
protocole valide figé d’entraînement et d’évaluation à partir d’effectifs. Le
prédicteur de chaque test doit avoir une masse totale d’au plus un sur le même
espace complet d’échantillons ; un score marginal ou de préfixe seul ne
fournit pas cette prémisse. L’arrêt à horizon infini, les mises à jour natives
d’effectifs, les identités d’alphabet, le calcul de vraisemblance et les
décisions réelles d’admission exigent toujours des preuves distinctes.

La formation nommée de chemin dépendant vérifie la preuve de chemin de base,
le porteur de famille et les deux fibres d’extrémités. La réduction homogène
exige une véritable preuve de réflexivité ; des extrémités de boucle égales
seules sont insuffisantes. Voir
[réductions cubiques](/fr/docs/verification/cubical-hott#computational-univalence)
pour les frontières environnantes du vérificateur et du prouveur externe.

Le transport de chemin ordinaire vérifie la valeur source par rapport au type
gauche du chemin et renvoie son type droit. Seule une preuve réflexive se
calcule vers la valeur source. Le transport cubique généralisé avec une face
de régularité n’est pas pris en charge par ce terme nommé.

`HComp` et `Glue` nommés sont refusés car leur liaison de dimension, leurs
éléments partiels et leurs obligations de cohérence ne sont pas encore
vérifiés. Leur syntaxe brute ne peut pas autoriser de réductions de faces.
L’algèbre canonique partagée de faces et son abaissement par analyseur à
portée, ainsi que l’algèbre distincte d’intervalles de De Morgan à portée de
dimension explicite, ne remplacent pas ces jugements. L’élimination inductive
supérieure est également refusée dans l’attente de la cohérence de chemin.

La correction complète du calcul nommé et la couverture complète de bout en
bout des preuves de surface n’ont pas été établies.
L’export de preuves externes reste soumis aux restrictions décrites dans
[export de preuves](/fr/docs/verification/proof-export).

## Voir aussi {#see-also}

- **[Intégration SMT](/fr/docs/architecture/smt-integration)** — le
  sous-système SMT environnant (adaptateurs de solveurs, tactiques de
  recherche de preuves).
- **[Vérification → vérification graduelle](/fr/docs/verification/gradual-verification)** — modèle
  orienté utilisateur, attribut `@framework(...)`, audit de la frontière de confiance.
- **[Vérification → routage SMT](/fr/docs/verification/smt-routing)** —
  politique de sélection des solveurs.
- **[stdlib proof → PCC](/fr/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  format des certificats.
