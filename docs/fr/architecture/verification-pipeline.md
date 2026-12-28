---
sidebar_position: 14
title: Pipeline de vérification
description: "Le sous-système de vérification SMT — VCGen, routage, portefeuille, extraction de preuves et frontière de rejeu, mise en cache et API de vérification du noyau de confiance."
locale: "fr"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/fr/docs/architecture/verification-pipeline"
---

# Pipeline de vérification {#verification-pipeline}

Cette page documente l’architecture interne du **sous-système de vérification
SMT** de Verum à l’intention des développeurs du compilateur. Le sous-système
dispose de deux points d’invocation dans le pipeline de compilation :

:::note{title="Le choix du solveur est un détail d’implémentation"}
La couche langage dialogue avec un backend SMT abstrait via le trait
d’adaptateur `SmtBackend`. Le compilateur répartit les obligations vers un ou
plusieurs adaptateurs de solveur par l’intermédiaire du routeur de capacités ;
les choix d’adaptateurs particuliers constituent un détail d’implémentation
interne et ne font pas partie du contrat du langage Verum.
:::

- **Phase 3a — vérification des contrats** — acquitte les littéraux
  `contract#"..."` avant que le vérificateur de types ne voie la fonction
  annotée.
- **Phase 4 — vérification par raffinement / dépendante** — s’exécute comme une
  sous-étape de l’analyse sémantique (le `DependentVerifier`), collectant les
  obligations de types de raffinement, les clauses `ensures` / `requires` et les
  invariants de boucle.

Les résultats des deux étapes alimentent la Phase 5 de génération de code VBC
(Verum Bytecode) sous forme d’indications de promotion de niveau et
d’élimination des bornes. Pour le modèle destiné aux utilisateurs, voir
**[Vérification graduelle](/fr/docs/verification/gradual-verification)** ; pour
la politique de sélection des solveurs, voir
**[Routage SMT](/fr/docs/verification/smt-routing)**.

## Démarrage rapide {#quick-start}

Exécutez un module unique qui met en œuvre de bout en bout la collecte d’obligations, l’encodage SMT et la décharge de théorème :

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Vue d’ensemble des sous-phases {#sub-phase-overview}

La numérotation interne (5.1–5.7) ci-dessous correspond aux étapes propres au
sous-système — le travail du solveur, et non les phases publiques du pipeline.

| Sous-phase | Étape                                       | Résumé                                                                                     |
|------------|---------------------------------------------|--------------------------------------------------------------------------------------------|
| **5.1**    | Collecte des obligations                    | types de raffinement, `requires` / `ensures`, invariants de boucle, indications CBGR       |
| **5.2**    | Encodage SMT                                | `verum_smt::expr_to_smtlib` + injection de définitions réfléchies                          |
| **5.3**    | Routeur de capacités                        | classification par théories → adaptateur / portefeuille                                    |
| **5.4**    | Exécuteur                                   | synchrone / portefeuille / validation croisée, délai d’expiration par obligation           |
| **5.5**    | Extraction de preuves et frontière de rejeu | extraction de journaux de diagnostic du solveur ; le noyau refuse les traces SMT opaques (`UnsupportedSmtCertificate`) |
| **5.6**    | Mise en cache                               | empreinte SMT-LIB → résultat, `target/smt-cache/`                                          |
| **5.7**    | Élimination des bornes et indications CBGR  | informer la Phase 5 de génération de code VBC et la Phase 6 de monomorphisation des accès tableaux prouvés sûrs et des niveaux de référence |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(issu de la Phase 4)"]]
    S1["5.1 · Collecte des obligations<br/><i>raffinement, ensures/requires,<br/>invariants de boucle, indications CBGR</i>"]
    S2["5.2 · Encodage SMT<br/><i>expr_to_smtlib + définitions réfléchies</i>"]
    S3["5.3 · Routeur de capacités<br/><i>classification par théories →<br/>adaptateur / portefeuille</i>"]
    S4["5.4 · Exécuteur<br/><i>synchrone · portefeuille ·<br/>validation croisée · délai</i>"]
    S5["5.5 · Extraction de preuves et frontière de rejeu<br/><i>extraction de journaux solveur · frontière explicite du noyau</i>"]
    S6["5.6 · Mise en cache<br/><i>empreinte SMT-LIB → résultat</i>"]
    S7["5.7 · Élimination des bornes et indications CBGR<br/><i>accès tableaux sûrs · niveaux</i>"]
    OUT[["TypedAST annoté + preuves de vérification"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Collecte des obligations {#5-1-obligation-collection}

Parcourt le `TypedAST` (et le MIR de la piste de vérification lorsqu’il est abaissé) et émet une `VerificationObligation` par assertion logique
devant être vérifiée :

Chaque `VerificationObligation` porte un identifiant, une catégorie (`kind`),
les liaisons visibles dans la portée qui constituent son contexte, un prédicat
objectif, l’intervalle source dont elle provient et un mode de vérification
(`runtime` / `static` / `smt` / `portfolio` / `certified`).

Deux énumérations `ObligationKind` modélisent les obligations transportées
dans `verum_verification` :

- **`verum_verification::context::ObligationKind`** : `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination` et `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (formes canoniques
  de télémétrie et de diagnostic) : `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety` et `UserGoal`.

| Catégorie | Source |
|---|---|
| `RefinementConstraint` / `Refinement` | Un type de raffinement tel que `Int { self > 0 }` ou une frontière de rétrécissement. |
| `Precondition` | Une clause `where requires`. |
| `Postcondition` | Une clause `where ensures`. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Une clause `invariant` sur une boucle. |
| `Termination` | Une mesure de terminaison `decreases`. |
| `MemorySafety` | Une vérification CBGR / de sûreté des références. |
| `DataRaceFreedom` | Une vérification de sûreté concurrente. |
| `Assertion` / `UserGoal` / `Custom` | Des assertions explicites et des objectifs de preuve fournis par l’utilisateur. |

Sources : `verum_verification::context`, `verum_verification::proof_validator`,
ainsi que des points d’ancrage dans
`verum_compiler::phases::verification_phase` et `verum_types::infer` qui
émettent des obligations lors de l’analyse de flux.

## 5.2 — Encodage SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` traduit les expressions Verum vers SMT-LIB 2.6. Le
traducteur prend en charge :

- Types primitifs → sortes SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Types algébriques de données → `declare-datatypes` SMT.
- Prédicats réfléchis → `declare-fun` accompagné d’un axiome de définition
  universellement quantifié (sans encodage récursif).
- Instanciations génériques → sortes SMT monomorphisées.
- Types cubiques / de chemin → projetés sur leur contenu computationnel.

Injection des définitions réfléchies : le sous-ensemble des fonctions
réfléchies atteignables depuis l’obligation courante est collecté (par
fermeture transitive), et leurs corps sont émis sous forme de
`(define-fun-rec …)` avant l’instruction `(assert (not goal))` de l’obligation.

## 5.3 — Routeur de capacités {#5-3-capability-router}

`verum_smt::capability_router` classe chaque obligation selon les théories
utilisées. Le classifieur parcourt l’AST de l’objectif et l’étiquette avec les
théories qu’il sollicite ; le routeur fait ensuite correspondre cet ensemble de
théories à un choix d’adaptateur.

| Forme d’AST rencontrée                 | Étiquette de théorie ajoutée |
|----------------------------------------|------------------------------|
| Addition / Soustraction / Multiplication | LIA                        |
| Multiplication de deux non-constantes  | NIA (non linéaire)           |
| ET / OU bit à bit / Décalage           | BV                           |
| Indexation / Longueur                  | Array                        |
| Concaténation / Correspondance         | String                       |
| Pour tout / Il existe                  | Quantifier                   |

La correspondance entre l’ensemble d’étiquettes résultant et le choix d’un
adaptateur suit les règles ci-dessous. Le routeur ne désigne aucun solveur
spécifique : il choisit l’adaptateur le mieux classé dont les capacités
déclarées couvrent l’ensemble des étiquettes. Lorsque le mode portefeuille est
actif, plusieurs adaptateurs entrent en concurrence.

| Ensemble d’étiquettes                            | Choix d’adaptateur |
|--------------------------------------------------|--------------------|
| Sous-ensemble de `LIA ∪ BV ∪ Array ∪ Quantifier` | Adaptateur le plus performant en arithmétique linéaire. |
| Contient `String` ou `NIA`                       | Adaptateur le plus performant sur ces théories. |
| Contient `FiniteModelFinding`                    | Adaptateur déclarant la recherche de modèles finis. |
| Sinon (et mode portefeuille activé)              | Lancer en parallèle les adaptateurs disponibles. |
| Sinon                                            | Adaptateur classé par défaut. |

## 5.4 — Exécuteur {#5-4-executor}

Trois stratégies d’exécution :

| Mode | Comportement | Déclencheur |
|---|---|---|
| **Single** | Envoyer au solveur choisi par le routeur ; attendre le résultat | `@verify(formal)` |
| **Portfolio** | Les deux solveurs plus recherche de preuve en parallèle ; la première réponse l’emporte | `@verify(thorough)` / `@verify(reliable)` |
| **Cross-validate** | Portefeuille plus une technique orthogonale ; exiger la concordance ; erreur en cas de désaccord | `@verify(certified)` |

Délai d’expiration : 10 s (`10_000` ms) par défaut par obligation, configurable via
`verum.toml [verify] solver_timeout_ms`. En cas d’expiration, la stratégie de
repli (`other-solver` par défaut) réessaie avec l’autre solveur.

## 5.5 — Extraction et certification des preuves {#5-5-proof-extraction-certification}

Lorsque l’extraction de preuves est activée, `verum_smt::proof_extraction` peut
demander des objets de preuve et des noyaux insatisfaisables minimaux à partir
d’une réponse `unsat` du solveur et les normaliser en arbres de preuve de
diagnostic structurés à des fins d’inspection, de mise en cache et d’export.

:::caution{title="Frontière de rejeu des certificats SMT"}
Les journaux de preuve des solveurs constituent des **indices de diagnostic**,
et non des certificats de preuve rejoués par le noyau. Dans `verum_kernel`,
`replay_smt_cert` et `replay_smt_cert_with_obligation` valident l’enveloppe
`SmtCertificate` (version de schéma, étiquette de backend reconnue, trace non
vide, étiquette de règle et hachage d’obligation fourni par l’appelant), puis
**refusent explicitement les traces opaques de solveur avec
`KernelError::UnsupportedSmtCertificate`**.

L’inspection structurelle des métadonnées du solveur ou des citations d’audit
sans preuve rejouée de manière indépendante de la proposition énoncée produit
`VerificationVerdict::StructuralOnly`, et non l’acquittement du théorème.
L’acceptation vérifiée par machine en dehors de la frontière de confiance du
solveur repose sur des termes de preuve natifs clos vérifiés par `verum_proof`
(doubles vérificateurs par substitution et par normalisation par évaluation
`verum-native/1`) ; voir
**[Frontières de confiance du noyau](/fr/docs/architecture/trusted-kernel)**.
:::

**Effacement des preuves** (activé par défaut, contrôlé par
`[codegen] proof_erasure = true`) : les déclarations de preuve et le contenu de
preuve fantôme sont effacés avant la Phase 5 de génération de code VBC afin que
l’exécutable compilé ne supporte aucun coût de vérification de preuve à
l’exécution.

## 5.6 — Mise en cache {#5-6-caching}

**Clé** : SHA-256 du texte de requête SMT-LIB canonicalisé, complété par le
n-uplet de version du solveur et le hachage de configuration.

**Stockage** : `.verum/verify-cache`, indexé par empreinte d’obligation, stockant
le résultat de la vérification (`sat` / `unsat` / `unknown` / `timeout`) ainsi
que les métadonnées associées.

**Invalidation** :
- Modification du texte de l’obligation → nouveau hachage, défaut de cache.
- Mise à jour du solveur ou changement de configuration → discordance du n-uplet
  de version ou du hachage de configuration, invalidation.
- Manuelle : supprimer `.verum/verify-cache` ou exécuter `verum clean --all`.

L’acceptation par le cache réutilise les verdicts de vérification stockés pour
des obligations inchangées ; elle ne promeut pas le verdict d’un solveur SMT en
une preuve native vérifiée par le noyau.

## 5.7 — Élimination des bornes et indications CBGR {#5-7-bounds-elimination-cbgr-hints}

Les résultats du vérificateur alimentent en aval la Phase 5 de génération de code
VBC et la Phase 6 de monomorphisation :

- **Élimination des bornes de tableau** : si le solveur prouve `i < xs.len()`
  pour chaque site d’appel, la vérification des bornes est supprimée avant la
  génération de code.
- **Promotion de niveau des références** : si l’analyse d’échappement + les
  résultats de raffinement prouvent qu’une référence `&T` n’est jamais stockée
  au-delà de sa portée, elle est promue en `&checked T` — la génération de code
  émet `RefChecked` au lieu de `Ref`, à coût nul.
- **Élision de capacité** : un `Database with [Read]` qui n’atteint jamais de
  méthode exigeant `Write` omet la vérification de capacité.

La sortie du sous-système transporte `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults` et
`SmtVerificationResults`) consommés par la génération de code VBC et par des
passes ultérieures tenant compte des raffinements
(`passes/cbgr_integration.rs`).

## Performances {#performance}

La latence de vérification varie fortement selon le fragment de théorie et la
taille de l’obligation :

| Fragment de théorie | Routage et profil de coût |
|---|---|
| `LIA` uniquement / `LIA + BV` | Fragments linéaires et de vecteurs de bits décidables acheminés vers l’adaptateur principal d’arithmétique linéaire ; généralement rapides dans les budgets de délai par défaut. |
| `LIA + String` | Routés vers des adaptateurs prenant en charge les chaînes ; le coût de recherche croît avec les contraintes sur les chaînes et les interactions de longueur. |
| Non linéaire (`NIA`) | Routés vers des adaptateurs capables de traiter le non-linéaire ou vers des courses en portefeuille ; nettement plus coûteux et sensibles aux budgets de délai. |
| Cubique / chemin | Décomposés par la tactique cubique avant de transmettre les sous-obligations décidables à la couche SMT. |

Mesurez la distribution et les temps réels pour une base de code donnée à
l’aide de `verum build --smt-stats`, `verum smt-stats`, ou
`[verify].enable_telemetry` / `[verify].persist_stats`.

## Télémétrie {#telemetry}

L’exécution de `verum build --smt-stats` (ou l’activation de
`[verify].persist_stats = true` dans `verum.toml`) persiste les statistiques
de routage agrégées et les temps des solveurs dans
`.verum/state/smt-stats.json`, qui peuvent être inspectés ou réinitialisés
avec `verum smt-stats [--json] [--reset]`.

Utilisé pour ajuster le routeur de capacités et détecter les régressions lors
des mises à niveau des solveurs.

## Noyau de confiance {#trusted-kernel}

La vérification emprunte des chemins de contrôle distincts. Le calcul nommé
`CoreTerm` est vérifié par `verum_kernel` ; les certificats clos portables
utilisent la crate plus restreinte `verum_proof` (doubles vérificateurs par
substitution et par normalisation par évaluation `verum-native/1`, avec une
frontière de travailleur hors processus), et l’élaboration sur option à partir
de la source exacte utilise `verum_source_proof`. Un rejeu indépendant en Lean
couvre une sélection de formes de certificats portables. Une vérification
réussie dans une représentation n’établit pas la couverture des autres.

### API de vérification {#checking-apis}

| Point d’entrée | Rôle |
|---|---|
| `verum_proof::admission::replay` | Décoder strictement un `Judgment` `verum-native/1`, appliquer les bornes structurelles et exiger l’acceptation par les deux vérificateurs (substitution et NbE). |
| `verum_source_proof::replay` | Élaborer une déclaration source sélectionnée (`verum-source-pi-id/1` ou `verum-source-finite/1`), déléguer à `verum_proof` et lier les hachages SHA-256 et les intervalles de la source. |
| `infer` | Inférer le type d’un `CoreTerm` nommé à partir de son contexte et de son registre d’axiomes dans `verum_kernel`. |
| `verify_full` | Vérifier la bonne formation de l’objectif et comparer le type de la preuve à l’objectif dans le fragment `CoreTerm` sans inductifs. |
| `infer_with_inductives` | Inférer à l’aide d’un registre explicite de déclarations inductives. |
| `verify_with_inductives` | Vérifier la bonne formation de l’objectif et une preuve vis-à-vis de ce registre. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Valider une enveloppe `SmtCertificate` et le hachage d’obligation fourni par l’appelant, puis refuser les traces opaques de solveur avec `KernelError::UnsupportedSmtCertificate`. |

L’élimination inductive ordinaire vérifie la famille complète des branches,
l’appartenance des constructeurs, l’instanciation des paramètres et les
hypothèses récursives. Les constructeurs portent leur déclaration d’origine ;
une variable locale portant le même nom n’est pas un constructeur. Les champs
récursifs proviennent de la déclaration avant la substitution des paramètres. La
récursion imbriquée exige une positivité stricte vérifiée à partir de la
définition du conteneur, plutôt que supposée d’après son nom.

La conversion de types préserve la liaison lexicale et distingue les variables
libres des variables liées. Les paramètres de type et les champs des
constructeurs doivent respecter l’univers de la déclaration. Le schéma de
déclaration ne fournit pas de télescope distinct de paramètres d’univers
pour chaque paramètre de type de données.

Les déclarations sont vérifiées avant admission. Les définitions transparentes
doivent posséder des corps clos et bien typés à leurs types déclarés. Les
inductifs mutuellement dépendants sont admis atomiquement après vérification des
types de champs, des bornes d’univers, de la portée des paramètres et de la
positivité stricte vis-à-vis de chaque membre du groupe. Les noms de types
inconnus constituent des erreurs. Les registres conservent l’identité des
dépendances et rejettent tout environnement ultérieur qui remplace une
dépendance par une autre déclaration du même nom.

L’élimination quotient prend en charge les applications respectant la relation
vers un type résultat constant. `QuotElim` porte une preuve explicite `respect` :
des entrées reliées doivent produire des sorties égales. La formation,
l’introduction, la fonction de cas et cette preuve sont vérifiées dans le noyau.
Un motif de quotient véritablement dépendant est refusé car la cohérence du
transport dépendant se situe en dehors des règles prises en charge par le noyau. Le transport ordinaire vérifie que
le chemin relie des types et que la valeur habite son type source.

### Base de confiance informatique {#trusted-computing-base}

Une revendication de preuve dépend du vérificateur effectivement invoqué, de son
implémentation et de son environnement d’exécution, ainsi que de toute hypothèse
fournie via son contexte ou son registre d’axiomes. Le rejeu indépendant ajoute
une vérification distincte uniquement pour l’énoncé exact et la représentation de
certificat qu’il accepte. Le compilateur Rust, les dépendances liées et
l’environnement d’exécution restent partie intégrante de la frontière de
vérification native.

Les tactiques, l’élaboration et la recherche par solveur sont destinées à
produire des indices à vérifier. Leur sortie, une entrée d’audit, un diagnostic
`VerificationVerdict::StructuralOnly` ou un arbre de preuve diagnostique
reconstruit ne constitue pas en soi une acceptation de preuve. Voir
[honnêteté des preuves](/fr/docs/verification/proof-honesty) pour la distinction
entre preuve et métadonnées d’audit.

### Limitations actuelles {#current-limitations}

L’élimination inductive supérieure est refusée car l’API à termes nommés ne
vérifie pas la preuve de cohérence de chemin requise. Ses données de
déclaration et de signature ne doivent pas être interprétées comme une preuve
inductive supérieure acceptée.

Le calcul de certificats portables prend en charge les déclarations inductives
du premier ordre, les constructeurs avec appartenance, l’induction dépendante et
les définitions locales transparentes. Ses vérificateurs par substitution et par
normalisation par évaluation ainsi que le vérificateur de référence indépendant
en Lean rejouent ce fragment. Les champs récursifs directs reçoivent des
hypothèses d’induction explicites. Les types des champs de constructeurs
peuvent dépendre des champs précédents ; la construction substitue leurs valeurs
effectives et l’induction préserve ces dépendances tout en insérant les
hypothèses récursives. Les auto-références et les références anticipées dans les
types de champs sont rejetées. Les familles indexées portent un télescope
d’indices vérifié, des indices de résultat de constructeur et des champs
récursifs directs à des indices explicites. Leurs motifs d’induction quantifient
à la fois sur les indices et sur les valeurs. Les groupes mutuellement récursifs
ainsi que la récursion imbriquée ou à valeur de fonction restent en dehors de ce
fragment portable. Les déclarations nommées doivent être traduites et vérifiées ;
elles ne deviennent pas automatiquement des certificats portables.
L’élimination générale d’enregistrements dépendants et les contrôles de preuves
altérées sont rejoués par
`verification/certificates/check_dependent_constructors.py`. La préservation
générale de la longueur des vecteurs indexés et les contrôles d’indices mal
formés sont rejoués par `verification/certificates/check_indexed_induction.py`.

L’introduction de paires dépendantes utilise la famille attendue : pour un
objectif `Σ(y : A). B(y)`, le vérificateur contrôle la première valeur à `A` et
la seconde à `B(first)`. Ce type attendu se propage à travers les fonctions, les
arguments, les champs de constructeurs, les branches d’induction et
l’élimination de l’identité. Un témoin apparié à une preuve portant sur une
autre valeur est rejeté. Les algorithmes portables de substitution et de
normalisation par évaluation ainsi que le rejeu indépendant en Lean vérifient
ces règles. Cela n’établit pas la correction logique complète du vérificateur et
n’étend pas la grammaire des déclarations inductives prises en charge.

Les familles attendues atteignent également les introductions à travers des
définitions locales transparentes, y compris les chaînes d’alias et les
utilisations sous des lieurs ultérieurs. Chaque définition est vérifiée avant
emploi, même lorsqu’elle n’est pas utilisée. Cela ne raffine pas le type déclaré
d’un résultat de fonction arbitraire ni d’une hypothèse de contexte : ceux-ci
conservent leurs types déclarés. Normaliser une expression non vérifiée
effacerait des obligations pertinentes.

Le vérificateur de référence en Lean utilise des opérations totales pour la
traversée des lieurs, la substitution et la réduction de tête faible bornée par
un carburant (`fuel`). Des preuves générales établissent la composition des
traversées, l’annulation relèvement/abaissement et la substitution après
insertion d’un lieur frais, y compris pour des champs de types de données
imbriqués. Ces preuves portent sur les opérations exécutables sur les termes ;
la préservation du typage, l’algorithme complet de vérification et la
correspondance avec l’implémentation Rust restent des obligations distinctes. Le
module de preuve est `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` prouve la préservation de la portée sous
extension du contexte, relèvement et substitution, ainsi que le fait que tout
certificat accepté par le vérificateur de référence possède une preuve et un
objectif clos. L’admission native et le rejeu indépendant vérifient la portée
avant la normalisation. La portée établit que les variables sont liées ; elle
n’établit ni le typage ni la correction logique.

`VerumExternalReplay.ReductionScope` prouve que toute réduction de tête faible
bornée par un carburant préserve la portée, y compris pour l’induction sur les
constructeurs et les exécutions tronquées. `VerumExternalReplay.ReductionSemantics`
relie chaque résultat d’évaluateur à une suite finie d’étapes explicites bêta,
`let`, projection, transport d’identité et induction. Les règles ne supposent
pas la correction de l’évaluateur. L’épuisement du carburant peut laisser un
terme réductible, de sorte que l’atteignabilité n’implique pas la normalité. Ces
résultats n’établissent pas la préservation du typage ni la correspondance
avec le vérificateur Rust.

Les certificats de politique d’exécution vérifient également l’identité
conditionnelle de l’action et de la continuation, la préservation de la file
étrangère, le refus de crédit après erreur ou déroulement (`unwind`), et la
préservation des reçus à travers l’interprétation. Une interprétation échouée
reste inadmissible après les transformations ultérieures. La confirmation de
transport et l’éligibilité au crédit de résultat sont des faits distincts. Il
s’agit de lois générales du modèle explicite de politique, vérifiées en
parallèle avec des contrôles de rejet de politiques altérées ; la correspondance
avec le code applicatif, la consommation affine, la fidélité des adaptateurs et
la livraison durable restent des obligations distinctes. Le point d’entrée
reproductible est `verification/certificates/check_dispatch_contract.py`.

La localité du support des candidats est vérifiée comme un contrat conditionnel
distinct. Pour un candidat valide fixé, préserver l’appartenance et les témoins
de support sur un domaine admis non vide préserve l’admission de ce même
domaine. Le support temporel et le support événementiel peuvent posséder des
témoins différents. La sélection au sein de l’ensemble éligible conserve
l’appartenance à l’univers complet de la situation ; la comparaison d’identité
exige le même domaine et le même contexte d’évaluation. Ces lois au niveau des
prédicats ne prouvent ni seuils arithmétiques, ni confiance statistique, ni
complétude de l’optimiseur, ni correspondance applicative. L’élargissement de
l’univers complet peut modifier le coût de sélection. Le point d’entrée
reproductible du vérificateur est
`verification/certificates/check_candidate_locality.py`.

L’exécution finie générale et la préservation des observations sont vérifiées à
l’aide de ce fragment. L’énoncé exige la commutation des étapes à chaque action
admissible exécutée et préserve les états visités, la terminaison et les charges
utiles de refus. Il n’établit ni sélection de programme, ni apprentissage, ni
effets externes réels, ni la correspondance d’une implémentation arbitraire avec
ces prémisses. Voir
[certificats de trace généraux](/fr/docs/architecture/differential-lean-checker#general-trace-certificates).

L’initialisation rétrospective dispose d’un critère constructif : sur chaque
fibre d’historique atteignable occupée, l’état interrogé possède une unique
valeur compatible si et seulement si la requête est constante sur cette fibre.
Aucune valeur n’est requise pour un diagnostic inatteignable. Le raffinement
transporte toute la famille d’états compatibles en conservant chaque témoin
d’historique ; il ne sélectionne pas un représentant arbitraire et ne réinitialise
pas l’état à une valeur par défaut. Ces énoncés sont prouvés dans
`VerumExternalReplay.DiagnosticFactorization` et rejoués nativement via
`verification/certificates/check_diagnostic_fibres.py`. Le critère d’unicité
ne fournit pas à lui seul un algorithme de reconstruction exécutable.

Les transports exacts à une étape se composent également : si chaque plongement
commute avec son exécution partielle via `Option.map`, leur composé commute lui
aussi. La définitude est préservée et reflétée ; l’injectivité du composé exige
en outre l’injectivité des deux plongements. Ces lois conditionnelles disposent
de preuves Lean directes dans `VerumExternalReplay.ExactTransports` et d’un
rejeu portable via `verification/certificates/check_exact_transports.py`. Elles
ne vérifient ni une grammaire d’acquisition, ni un apprenant, ni une
implémentation, ni une généralisation empirique.

Les programmes à registres finis typés disposent d’un théorème de préservation
structurelle distinct dans `VerumExternalReplay.TypedPrograms`. Les références
indexées par le contexte autorisent les entrées et les registres antérieurs, y
compris les résultats intermédiaires partagés ; des listes d’arguments
hétérogènes imposent la signature de chaque primitive. La traduction développe
chaque primitive source en un programme cible fini, avec substitution évitant la
capture et épissure de continuation. Sous correspondance exacte des primitives
et des littéraux, le théorème préserve l’intégralité du résultat d’exécution
`Option` sur chaque entrée traduite, y compris l’échec sur une instruction dont
le résultat est inutilisé.

Les sortes source et cible peuvent différer, et plusieurs sortes source peuvent
correspondre à une même sorte cible. Le réétiquetage des registres préserve les
positions, et les programmes développés peuvent utiliser des sortes
intermédiaires hors de l’image de cette application. La définitude est préservée
et reflétée ; la réflexion d’un résultat particulier exige en plus une
traduction injective des valeurs pour cette sorte de résultat. Ces énoncés
couvrent les opérations partielles déterministes pures et les programmes finis
stricts. Ils n’établissent ni effets, ni exécution récursive, ni coûts en
ressources, ni correspondance compilateur/runtime. Le rejeu et les contrôles de
preuves altérées sont disponibles via
`verification/external/lean/check_typed_programs.py`.

`ProgramTotality` dérive des conditions de succès exactes à partir de cette IR
typée. Un certificat fournit une précondition d’entrée et une relation de
sortie ; sa précondition la plus faible est satisfaite exactement lorsque
l’évaluateur existant renvoie une valeur vérifiant cette relation. Les preuves de
domaine des primitives se composent avec les contrats de continuation et
l’épissure prouvée de programmes. La même condition s’applique à travers
l’abaissement de code fini, de sorte que les appels défaillants inutilisés, les
opérandes non résolus et les appelés absents ne peuvent disparaître d’un
argument de totalité. Les conditions closes sont décidables lorsque le prédicat
de sortie est décidable. Ces lois couvrent le code fini strict ; la complétion
des ressources natives, l’exécution récursive et la correspondance Branch/Fold
nécessitent des preuves distinctes.

Le calcul portable natif vérifie la même loi générale de macro-préservation, y
compris ses corollaires de définitude et de réflexion injective des résultats.
Les références indexées par le contexte, les environnements hétérogènes, la
substitution et l’épissure de continuation sont des définitions vérifiées
ordinaires. Les environnements sont des produits dépendants dérivés ; les preuves
utilisent l’induction structurelle et le transport d’identité sans supposer
l’extensionalité fonctionnelle. Les deux algorithmes natifs et le vérificateur
indépendant de rejeu Lean valident les certificats générés via
`verification/certificates/check_typed_programs.py`. Des contrôles à preuve
modifiée rejettent les prémisses de correspondance et d’injectivité omises. Les
contrôles d’exécution couvrent les sortes source fusionnées, les sortes
intermédiaires propres à la cible, les instructions défaillantes inutilisées et
la capture de registres.

Le certificat natif quantifie sur les porteurs de sortes et de valeurs de
l’univers de base ; le théorème Lean direct autorise des niveaux d’univers
indépendants. Il s’agit de résultats de préservation de modèle. La
correspondance avec l’élaboration du langage source et le compilateur/runtime
réel reste une obligation distincte. Un producteur de certificats nommé n’est
pas l’élaborateur du langage source Verum.

Les observateurs partiels purs utilisent un état initial, une opération de mise à
jour et une opération de lecture distincte. Le rejeu concorde avec le pliage en
ligne sur toute suite finie ordonnée d’événements. La commutation de l’état
initial, de la mise à jour et de la lecture implique la préservation exacte des
observations et la réflexion de la définitude ; ces transports se composent. Les
produits exigent les deux composantes : leurs domaines de mise à jour et de
lecture sont les intersections des domaines respectifs des composantes. Une
lecture indéfinie ne bloque pas silencieusement les mises à jour d’état, et un
produit en attente ne peut pas renvoyer uniquement la sortie d’une seule
composante.

Les observateurs peuvent partager l’exécution de mise à jour lorsqu’ils ont des
états initiaux égaux et des mises à jour partielles déterministes pures
extensionnellement égales sur le même historique ordonné.
`VerumExternalReplay/SharedUpdates.lean` prouve que chaque lecture distincte
reçoit le même état résultant. Une mise à jour échouée conserve sa première
position d’échec, l’état précédent, l’événement d’entrée et l’erreur ; l’ajout
d’événements ne peut effacer ni remplacer ce refus. Des noms, hachages ou
sorties échantillonnées égaux n’établissent pas la prémisse, et un état mutable
caché de l’hôte l’invalide. Ces lois justifient la factorisation du calcul du
modèle ; la propriété native, l’ordonnancement et les coûts en ressources
nécessitent toujours des preuves de correspondance indépendantes.

`VerumExternalReplay/SealedAppend.lean` lie la preuve d’ajout vérifiée à la
source, aux identités exactes d’historique prédécesseur et successeur, ainsi
qu’à la longueur complète du préfixe. Des contenus égaux sous des identités
différentes n’autorisent pas la réutilisation. Une preuve manquante sélectionne
le balayage existant ; une preuve discordante refuse la frontière. L’induction
sur des frontières contiguës acceptées préserve la source et les événements
d’origine. Poursuivre l’évaluateur de mise à jour existant sur le suffixe exact
préserve son résultat, y compris le premier refus. Ces lois exigent des
historiques immuables et une égalité d’événements licite et stable ; un `Arc` ne
prouve à lui seul aucune de ces prémisses. La comptabilisation native du travail
et la propriété conservée restent des vérifications distinctes.

`VerumExternalReplay/PersistentEvents.lean` relie les forêts de blocs immuables
aux listes ordonnées d’événements. Chaque branche doit mettre en cache son
nombre exact d’événements, et la longueur externe d’un instantané doit égaler la
somme sur ses racines. Sous ces invariants, la recherche dans l’arbre et
l’instantané concorde avec l’indexation de liste, y compris à la borne finale.
Les fusions ordonnées avec retenue préservent le prédécesseur suivi du nouveau
suffixe ; les ajouts achevés préservent les anciens indices et exposent les
indices du suffixe au bon décalage. Poursuivre l’évaluateur de mise à jour
partagé préserve donc son résultat et son premier refus. Des tailles de blocs
différentes et des bifurcations conservées ne modifient pas la séquence
d’événements. Lier les identités d’événements aux propriétaires réels à
l’exécution, vérifier les transitions natives et justifier les bornes
d’équilibrage ou de ressources sont des obligations distinctes. Ces lois de
représentation ne remplacent pas la vérification payée d’égalité de préfixe.

`check_persistent_history_export.py` vérifie les opérations natives figées d’ajout
par rapport à cette représentation, en conservant les identités exactes de
l’instantané, du nœud et du propriétaire d’entrée. Il vérifie les refus de
travail, l’ordre de publication, l’indexation et les compteurs de propriétaires
conservés ; les capacités de stockage signalées ne sont vérifiées qu’en tant
que bornes inférieures. Des champs de cycle de vie manquants ou des schémas
inconnus font refuser le rejeu. Le schéma étendu des arêtes vérifie également
les propriétaires d’ajout renvoyés, l’empoisonnement après un déroulement
(`unwind`) du compteur de travail, le comportement de réessai et les frontières
d’itérateurs mixtes avant/arrière. Les étiquettes ne tiennent pas lieu
d’identité de propriétaire ; la durée de vie du curseur suit les opérations
enregistrées. Ces exports finis utilisent des origines abstraites et
n’établissent ni la propriété physique à l’exécution, ni un comportement
arbitraire en cas de panique, ni la correction de l’ensemble du moteur.

`check_periodic_routing_export.py` vérifie une projection distincte de routage
automatique natif : chaque action physique reçoit au plus son unique bail
d’acquisition, les frontières périodiques préservent le propriétaire en attente,
et un premier refus de rétention reste persistant. Les reçus réglés doivent
conserver leurs allocations réelles et concorder avec les totaux du registre.
Des exécutions natives indépendantes couvrent un droit nul, un matérialiseur en
pause et un refus de capacité sur plusieurs fenêtres de rétention. Ces
exécutions ne comportent pas de titulaires installés ; elles n’établissent ni
les décisions de rétention ou de préjudice sur les titulaires, ni une propriété
cachée de la VM, ni un théorème universel de raffinement.

`VerumExternalReplay/ObservableLasso.lean` couvre une trajectoire autonome
d’états finis qui se referme en revenant à un état antérieur. Pour les états
`0..n-1` se refermant en `r`, la projection chronologique `i mod p` préserve
chaque transition exactement lorsque la période positive `p` divise `n-r`. Faire
correspondre l’étiquette exacte de chaque état à l’étiquette en `i mod p`
préserve alors toutes les observations finies à travers le modèle d’exécution
partagé. Un transitoire interne invisible est autorisé : les états
`0,1,2,1,2,…` avec les étiquettes `0,1,0` produisent le cycle observable pur
`0,1,0,1,…`.

Le plus petit candidat valide est la plus petite période positive de l’ensemble
du mot observable infini. Réciproquement, toute période observable pure positive
implique que la longueur brute du cycle est un candidat valide, si bien que le
rejet exhaustif de la famille bornée de candidats prouve l’absence de
périodicité pure. La preuve utilise la périodicité modulo les restes et les plus
grands diviseurs communs ; elle n’infère pas une période à partir d’un seul
échantillon fini. Une période observable arbitraire non minimale n’a pas à
diviser la longueur concrète du cycle. L’utilisation native exige un porteur clos
complet, des étiquettes immuables exactes et la correspondance avec l’exécution
réelle des mises à jour et des lectures. La liaison des révisions et la
propriété courante de publication sont des obligations supplémentaires ; ces
résultats n’établissent ni la période d’un environnement physique ni l’efficacité
de l’acquisition.

La construction d’observateur spécialise le théorème des programmes typés à des
lignes d’entrées hétérogènes arbitraires d’événements et de requêtes de lecture.
La substitution de registres représente une liaison explicite des entrées, y
compris les références répétées ou réordonnées. Les deux vérificateurs natifs et
le rejeu indépendant en Lean valident les certificats complets de préservation et
de définitude des observateurs de programmes typés via
`verification/certificates/check_partial_observers.py`. Les théorèmes Lean directs
et les contrôles de preuves causales sont vérifiés via
`verification/external/lean/check_partial_observers.py`. La préservation des
états visités réutilise également le modèle d’exécution à raffinement
conservateur.

Chaque théorème porte sur un historique ordonné depuis son origine déclarée. Des
historiques indépendants ne peuvent être combinés en additionnant leurs états
finaux, et un état suffisant pour un observateur n’a pas à prendre en charge un
autre observateur. Ces résultats supposent la correspondance énoncée des
primitives pures et des entrées. Ils n’établissent ni un apprenant, ni un
adaptateur d’exécution concret, ni la provenance physique des événements, ni les
coûts en ressources. L’indéfinitude sémantique et l’épuisement des budgets de
vérification ou d’exécution sont distincts.

Le format d’export d’observateur pris en charge peut être vérifié par rapport à
ce modèle avec `verification/external/lean/check_observer_export.py`.
L’extraction préserve les arbres de code finis avec appartenance, les appels
lexicaux, l’arité déclarée des opérandes, chaque instruction stricte, la sortie
explicite ou sur le dernier registre, et les liaisons d’entrées ordonnées.
L’abaissement utilise une substitution de registres et une épissure vérifiées.
Le modèle sémantique concret représente l’arithmétique 64 bits vérifiée, le
compactage d’octets avec troncature et les refus exacts des primitives. Les
classifications fournies des refus de primitives sont vérifiées explicitement ;
un refus de ressource ne peut pas être substitué à une indéfinitude sémantique.

Le modèle opérationnel conserve les positions d’arrêt, les registres de préfixe,
les compteurs de répartition et la comptabilisation structurelle du travail.
L’admission d’observateur vérifie la largeur de l’interface et des entrées,
partage l’allocation de répartition entre les lectures et les mises à jour, et
facture la sélection de racine séparément de l’exécution du corps. Le théorème
`execute_projection` dans
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
prouve que toute exécution finie qui se termine ou est refusée sémantiquement
possède le même résultat partiel que l’abaissement typé. Un arrêt sur budget ne
donne aucune conclusion sur la définitude du calcul pur.

Chaque égalité exportée est vérifiée par le noyau Lean vis-à-vis d’un instantané
privé du modèle. Les rapports conservent les sources des preuves, identifient le
modèle, les octets d’export et de vérificateur, et auditent les axiomes des
théorèmes. Une réexécution échouée remplace un verdict antérieur ; seul un
rapport complet portant `status: verified` établit l’acceptation. Les
observations réelles peuvent ainsi être vérifiées pour leurs refus exacts et le
travail cumulé, y compris les échecs survenant après l’achèvement d’un corps.
Cette comptabilisation modélise le compteur borné exporté et les compteurs
64 bits, avec des liaisons valides et des états de budget atteignables. Elle
n’établit ni le comportement d’un compteur arbitraire, ni des bornes physiques
de temps ou de mémoire, ni la propriété étrangère, ni le comportement en cas de
panique, ni la provenance des événements. La conformité finie est distincte
d’une preuve universelle du runtime étranger et du rejeu natif de certificats
Verum.

Le modèle de cycle de vie dans `VerumExternalReplay/ObserverOwnership.lean`
vérifie l’identité d’instance avant l’identité d’état. Une validation
(`commit`) rejetée conserve sa préparation d’origine et laisse la destination
inchangée. Une nouvelle allocation d’état invalide les préparations antérieures
même lorsque sa valeur est inchangée. Les lectures conservent leur coupe
immuable ; une bifurcation (`fork`) dispose d’un propriétaire d’instance
indépendant. Relier ces identités aux allocations actives et aux constructeurs
privés constitue une obligation explicite d’implémentation étrangère ; le modèle
n’établit ni la sûreté mémoire affine ni le comportement en cas de panique.

`VerumExternalReplay/ObserverInstallation.lean` vérifie le chemin
sémantique d’installation : un préfixe de récepteur compatible ne contient
aucune lacune et est rejoué depuis l’état initial de la définition. Un
historique conservé contradictoire sous la même origine est refusé. Les
vérifications structurelles de refus préservent l’ordre natif : une coupe
invalide précède les comparaisons d’historique, les comparaisons
d’entraînement précèdent les comparaisons fraîches, et le premier conflit
précède la première lacune. Les coupes sont relatives à la naissance du langage
d’entrée dans le journal ; une position globale d’événement ne peut pas se
substituer à cette longueur relative. L’admission, la fidélité d’origine et les
refus de ressources à l’exécution restent des obligations distinctes.

`VerumExternalReplay/ExactNames.lean` prouve qu’une table en ajout seul de clés
exactes attribue des noms stables et injectifs au sein d’un unique espace de
noms partagé. Une clé peut contenir à la fois l’entrée complète et une sortie
structurée arbitraire. Les noms existants restent disponibles à capacité
maximale ; refuser une nouvelle clé préserve la table. Les bifurcations doivent
partager l’espace de noms pour que ces garanties s’appliquent d’une branche à
l’autre. Des tables indépendantes peuvent attribuer le même numéro à des clés
différentes, si bien que des étiquettes numériques d’époque égales n’établissent
pas à elles seules une propriété commune. Il s’agit de lois générales du
modèle ; les observations d’implémentation figées sont vérifiées séparément.

`verification/external/lean/check_lifecycle_export.py` vérifie l’export distinct
de cycle de vie. Il préserve les valeurs structurées complètes, les identités
de source typées, les historiques ordonnés et les classes d’identité
d’allocation conservées. Des propriétaires répétés doivent conserver leurs
définitions et charges utiles immuables ; les nouvelles bifurcations et
préparations doivent posséder des identités fraîches. L’installation est rejouée
de manière indépendante à partir du préfixe du récepteur. Les vérifications de
nommage conservent la table partagée à travers les observations et contrôlent
les frais de comparaison ainsi que le comportement de refus.

Une invocation reprenable peut signaler `Suspended` avec sa phase
d’observateur, le motif de refus de travail ou de répartition, le compteur
cumulé de répartition et la présence explicite d’une erreur de compteur. Le
vérificateur de cycle de vie préserve cet état comme un refus de ressource sans
construire de rapport d’exécution. Il vérifie la monotonie observable du budget
et borne le delta de répartition de l’allocation courante par le compteur cumulé
d’invocations. Ces métadonnées ne transportent pas les cadres, opérandes ou
droits de propriété conservés nécessaires à la reprise. La correction de la
continuation exige des preuves de transition d’état distinctes ; l’ancien rejeu
d’exécutions achevées ne l’établit pas.

`verification/external/lean/check_transfer_export.py` vérifie le code transféré
par rapport à la carte portable d’origine et à son triplet corrélé déclaré
initialiseur/mise à jour/lecture. Le calculateur de score exact préserve
l’alphabet figé complet pour chaque contexte, y compris les résultats non
observés, et regroupe les enfants selon les valeurs complètes de lecture dans
chaque contexte. Il vérifie le KT enfant à la fois par rapport au KT parent et
au maximum de vraisemblance empirique du parent, en utilisant une arithmétique
exacte et des seuils stricts de sélection et de risque. La confirmation compare
le score conjoint à l’entraînement et applique les seuils de la famille
d’origine ; elle n’exige pas que le score sur données fraîches seul réussisse
indépendamment. Un récepteur installé doit avoir acheté l’entraînement et
confirmé la validation conjointe ; recalculer correctement une décision négative
n’établit pas l’admission.

L’installation et l’état courant constituent des frontières de rejeu
distinctes. Le vérificateur plie le préfixe d’installation d’origine et
l’historique courant complet vis-à-vis de leurs coupes conservées respectives,
contrôle les préfixes immuables et les preuves ultérieures, et rejette tout
instantané apparié au mauvais historique. La publication bifurque l’observateur
installé, de sorte que le propriétaire publié diffère du propriétaire
d’installation conservé. Sans observations de transitions, ces vérifications
n’établissent que les valeurs aux extrémités et la séparation des identités.
Lorsque la trace native d’origine est fournie, le vérificateur suit les
validations de rattrapage, la bifurcation de publication et les lectures dans
leur ordre réel. Chaque validation réussie doit consommer le prochain événement
de l’historique conservé. Ses coupes avant/après, ses valeurs complètes et son
rapport d’exécution de corps exposé doivent concorder avec le modèle
indépendant ; les transitions manquantes, identités réutilisées et rapports
modifiés sont rejetés.

Les rapports de corps sont rejoués avec un travail de modèle suffisant. Ils ne
reconstruisent pas le budget de travail natif et ne certifient pas les coûts
d’allocation. L’adaptateur n’établit pas non plus la provenance physique des
événements, les transitions refusées ou non observées, la validité à un temps
d’arrêt arbitraire ni les limites d’entrée sur l’alphabet complet.

`VerumExternalReplay/RetainedExecution.lean` dote la VM conservée de cadres
explicites, de portées lexicales, de registres, de préfixes d’arguments résolus
et de phases d’instruction. Une vue source immuable unique fournit la répartition,
les opérandes et la sortie sélectionnée de chaque portée. L’adaptateur de code
fini avec appartenance préserve ces observations ; résoudre une instruction ne
copie pas la liste d’instructions environnante. Les exécutions atomique, par
phases et sans compteur partagent les mêmes transitions et la même interface
source. `RetainedExecutionTrace.lean` prouve que les services achevés à partir
du même état et d’une sémantique fixée ont des états finaux et des résultats
ordonnés de rappels identiques, quel que soit le découpage. Il prouve aussi
l’immuabilité des allocations d’origine, la consommation monotone et la
comptabilité exacte à travers les octrois. Les tentatives refusées demeurent dans
l’historique du service ; des octrois atomiques sous-dimensionnés écartés ne
s’additionnent pas pour former une instruction admise. Il s’agit de lois du
modèle ; leur application à une implémentation exige des observations des
transitions d’origine et un adaptateur sémantique explicite.

`VerumExternalReplay/WorkDrain.lean` fournit un contrat de terminaison et de
composition pour un service qui consomme un octroi de travail existant. Chaque
rappel qui se poursuit doit soit réduire le travail restant, soit abaisser un
rang de phase conservé à travail inchangé. Les étapes payées peuvent
réinitialiser le rang ; les passages de relais non payés ne peuvent former de
cycle. Un rappel peut sinon céder explicitement la main (`yield`), en
préservant son état et en rendant le contrôle sans revendiquer l’achèvement. Les
octrois nuls n’invoquent jamais le rappel, et les cessions, résultats achevés
et refus conservent leur état exact, leur travail restant et leurs effets
ordonnés.

`GuardedDrain.lean` construit ce contrat de progression à partir d’une garde
d’exécution. Un rappel en attente qui augmente le travail est refusé ; celui
qui ne dépense aucun travail et n’abaisse pas son rang cède la main. La garde
conserve tout l’état du rappel, le travail et les effets, et préserve les
résultats prêts/refusés déjà renvoyés. Elle ne masque pas un compteur invalide
en écrêtant sa valeur. La comptabilisation bornée du travail continue donc
d’exiger un compteur monotone. Un encodage fini prouvé des rangs préserve la
comparaison lexicographique d’un ordinal borné inversé, d’un niveau de cycle de
vie et d’une phase locale, sans ajouter d’arithmétique à l’implémentation
native. Inverser un ordinal non borné ne fournirait pas le même argument de
terminaison.

Le pilote utilise directement le rappel fourni, sans limite arbitraire
d’itérations ni coût supplémentaire pour la boucle externe. Les preuves
composent les invariants de rappel, la comptabilité et la correspondance des
transitions, et rejettent une exécution tronquée qui dispose encore de travail
et d’une progression en attente. Appliquer ce contrat à un service natif exige
des preuves pour son rang de progression et pour chaque rappel réel, y compris
les refus de ressources. Des compteurs finaux égaux ou le seul rejeu d’une
boucle interne de calcul de score n’établissent pas cette correspondance. Le
contrat ne prouve pas non plus une borne de temps réel ni la terminaison à
l’intérieur des rappels étrangers.

`check_guarded_driver_export.py` vérifie les observations figées d’un pilote
natif par rapport à `GuardedDrainTrace.lean` : chaque octroi de travail, paire
travail/rang de rappel et cession ou épuisement explicite doit respecter la garde
et préserver la continuité au sein de son octroi. Un octroi nul ne peut contenir
aucun rappel. Ces vérifications utilisent les plages finies d’ordinal, de niveau
et de phase de la représentation native exportée. La provenance des sources et
des binaires doit être établie séparément. Les retours externes prêts et refusés
suivent la branche source inspectée ; le paquet n’observe pas ces valeurs de
retour externes séparément. Les projections de rang omettent également les
charges utiles de transactions conservées, de sorte que ce rejeu n’établit pas
la propriété complète du récepteur ni de la VM.

`check_service_export.py` vérifie les opérations réelles au sein d’un service
conservé : achèvement de la validation, porte de publication payée, préparation
du récepteur et installation. Chaque opération exportée doit rejoindre la
projection d’instantané complète de son prédécesseur. Le vérificateur de pilote
existant contrôle la consommation de travail, la progression de phase et l’arrêt ;
les résultats externes observés séparément doivent concorder avec l’opération
finale. Les octrois nuls ne contiennent aucune opération, et tant les erreurs de
publication que les récepteurs bloqués conservent leurs faits réels de travail
et de propriété.

L’adaptateur vérifie les identités de tentative, de définition, de publication,
d’admission de signature et de plancher installé au sein de chaque trace. La
lignée physique et l’ordinal restent fixes durant le service ; l’installation
fait avancer l’époque de sortie tout en conservant la liaison source d’origine.
Les identités `Arc` sont des étiquettes opaques locales au processus, si bien que
des exécutions indépendantes sont comparées par un renommage bijectif au sein de
chaque trace. L’issue de publication prise en charge conserve une signature en
attente de sa source. Les instantanés omettent les charges utiles de la VM,
l’état d’allocation et les autres entrées de file ; ces vérifications établissent
la correspondance de contrôle et de propriété exportée, et non le raffinement
complet de la VM, la correction FIFO ou la terminaison dans un rappel.

`check_preaction_export.py` vérifie la frontière d’enregistrement exposée. Un
prédicteur conservé doit concorder avec ses allocations de requête/événement, et
la garde d’instantané courante native doit concorder avec la révision du
prédicteur et les identités de score appris. Les propriétaires bifurqués restent
distincts même lorsque leurs valeurs coïncident. `RetainedOwnership.lean`
vérifie chaque enregistrement par rapport à sa liaison antérieure : les
allocations conservées d’échantillon, de requête, d’événement et de prédicteur ne
peuvent changer sous la même clé de propriétaire/invocation. Une suppression ou
un remplacement observé retire cette liaison, qui ne peut réapparaître
ultérieurement. Ces propriétés se composent sur toute la séquence acceptée de
points de contrôle, y compris les observations portant sur des propriétaires
sans rapport. Les évaluations enregistrées et tardives sont comparées aux
enregistrements observés précédemment et aux identités d’invocations achevées.
Les points de contrôle d’invocation fournis doivent respecter le modèle de
phases : l’annulation et une livraison inconnue ne peuvent devenir un
achèvement. Le modèle fournit un chemin de transition possible entre points de
contrôle ; les phases intermédiaires omises ne sont pas traitées comme des
observations.

L’adaptateur vérifie également que les refus d’invocation et de cible exposés
préservent le runtime, l’enregistrement et la frontière du récepteur. Le
prédicat natif de correspondance de capture reste une observation : ce paquet
n’expose pas séparément ses entrées d’égalité d’emplacement et de présence. Le
constructeur privé de l’enregistrement relie le prédicteur à son instantané ;
vérifier les champs exposés ne prouve ni ce constructeur ni l’allocateur. Les
charges utiles de transactions en attente, l’ordonnancement du registre,
l’exécution de la VM et l’arithmétique des scores exigent leurs propres preuves.
Une étiquette de phase seule ne peut établir la propriété à travers la
prédiction, l’observation et l’apprentissage.

`verification/external/lean/check_retained_execution_export.py` rejoue les
observations figées de la machine native par rapport à `RetainedNative.lean`.
Il vérifie les cadres liés à la source, les opérandes résolus, l’ordre des
rappels, les gardes actives, l’ordre d’admission, les imputations partielles de
travail et les rapports de consommation. Les appels de primitives interrompus
conservent leur empoisonnement et le travail facturé ; aucune valeur de retour
n’est inventée pour un déroulement (`unwind`). Les exécutions complètes et
découpées doivent partager leur source réelle, leur sémantique et leur autorité
d’entrée avant que leurs états finaux et flux de rappels ne soient comparés.

`verification/external/lean/check_retained_invocation_export.py` étend cette
frontière à l’appel englobant. Il vérifie la coupe conservée et la propriété des
entrées, les préfixes de liaison payés, l’allocation d’origine immuable, les
imputations de répartition par service, la préservation d’un corps achevé face à
un travail de sortie refusé, et la lecture sélectionnée ou mise à jour
préparée. Les valeurs de liaison et de sortie sont rejouées de manière
indépendante en Lean ; les classes d’identité d’allocation et les instantanés
d’enveloppes intermédiaires sont vérifiés par le protocole d’extraction. Aucun
de ces deux vérificateurs n’authentifie l’exportateur ni ne prouve la pureté de
rappels arbitraires, le succès des allocations, le comportement d’installation et
de validation non observé ou la correction native universelle.

`VerumExternalReplay/AffineService.lean` sépare la propriété conservée, un
résultat consommé et l’empoisonnement. Ses lois génériques prouvent que les
réessais consommés préservent le résultat antérieur et ne peuvent ni modifier la
charge utile ni émettre d’effets ; l’empoisonnement prévaut sur la
consommation. La classification des erreurs est indépendante de la propriété :
une défaillance terminale de ressource consomme l’appel, tandis qu’une
suspension à une limite d’origine immuable conserve l’état sans promettre de
progression ultérieure.

L’adaptateur d’invocation préserve le défaut d’état terminal de l’ancien
schéma et prend explicitement en charge le schéma corrigé. Les réessais
terminaux corrigés conservent `AlreadyReturned`, `Undefined` ou `Resource` selon
le cas, sans travail, rappels ni publication répétés. Le rejeu lie les retours
normaux et les gardes d’entrée au modèle de cycle de vie affine. Les
observations conservées exercent les réessais via l’appel englobant ; elles
n’exercent pas la garde de consommation de l’invocation directe ni chaque
classification et projection de reprenabilité. Ces branches exigent leurs
propres observations natives. Le succès de ces rejeux finis ne lève pas non
plus les échecs dans la suite d’intégration plus large du producteur.

`VerumExternalReplay/RetainedNames.lean` modélise une comparaison ou une
insertion admise dans un balayage de noms exacts reprenable. Son invariant de
préfixe vérifié survit aux ajouts dans la table partagée. Un travail refusé
préserve le curseur ; un nommage réussi se projette vers l’interneur exact et
préserve l’injectivité entre les branches. Cela exige la même clé complète et
le même propriétaire d’espace de noms, des mises à jour sérialisées en ajout
seul, une comparaison exacte et le succès de l’allocation. Cela n’établit pas
la correspondance avec des continuations natives sans observations de leur état.

`verification/external/lean/check_retained_names_export.py` vérifie un export
distinct de curseurs de nommage natifs après l’évaluation du corps. Les octrois
de zéro et d’une unité sont vérifiés par rapport à la transition de balayage
conservée. L’export transporte les identités réelles du curseur et du
propriétaire d’entrée, la requête complète et la valeur sélectionnée, la coupe
native et l’espace de noms appartenant au curseur. Les ajouts chronologiques de
frères et les octrois de capacité sont vérifiés sur la même table. Les
instantanés manquants, les clés substituées et les progressions non observées
sont rejetés. Cette frontière couvre le nommage ; elle ne vérifie pas
l’évaluation de VM précédente ni n’authentifie les identités de pointeurs
exportées. L’intégration continue rejoue les observations figées d’origine des
curseurs natifs et rejette les propriétaires d’entrée, positions de balayage,
résultats de frères, tables partagées et frontières de capacité altérés. La
requête conservée doit également partager son propriétaire d’entrée natif réel
et son contenu complet avec l’appel qui a produit la valeur sélectionnée.

L’adaptateur sémantique d’observateur acquis modélise les opérations 64 bits
vérifiées, les traces d’événements du plus ancien au plus récent, les requêtes
et les résultats structurés. La capacité de trace primitive constitue un refus
de ressource ; une donnée manquante constitue une indéfinitude sémantique. Des
contrôles synthétiques positifs et d’export corrompu valident le vérificateur
lui-même. L’acceptation d’une implémentation exige que son export figé réel et
les identités enregistrées du producteur passent le rejeu ; ces seuls contrôles
ne constituent pas une preuve à l’exécution. La frontière exclut l’échec de
l’allocateur, les compteurs arbitraires, les cibles 32 bits, la correction de
l’apprentissage et l’inscription par défaut.

Les versions d’adaptateur sont explicites. `AcquiredV1` conserve l’ancien
format d’événement ; `AcquiredV2` exige un champ optionnel `pose` sur chaque
événement et prend en charge `Unit`, `Zero`, `EmptyTrace`, `Identity`,
`EventPose` et `QueryPose`. Une pose historique absente produit un refus de
donnée manquante, tandis qu’un zéro présent est une valeur. Les versions,
primitives, champs inconnus et combinaisons de versions non prises en charge
sont rejetés ; les nouveaux champs ne sont jamais inférés à partir de l’état
courant actif.

`VerumExternalReplay/SensoryPort.lean` spécifie les instantanés sensoriels
immuables comme un schéma exact et des octets de corps capturés avec
l’observation. La présence du port fait partie de l’identité d’interface ; le
contenu de la charge utile reste une donnée ordinaire. Une charge utile vide
présente diffère d’un port absent. Les lectures d’événements et de requêtes
exposent les mêmes octets capturés, et un indicateur d’interface falsifié ne
peut fabriquer une donnée manquante. Le modèle prend en charge la longueur en
octets et l’accès indexé sans interpréter le schéma ni récupérer le contenu à
partir d’une clé compacte.

Les preuves préservent les valeurs capturées sous de futurs ajouts d’historique
et établissent la concordance entre les mises à jour en ligne et le rejeu sur
des événements complets. L’installation rejette une charge utile ou une présence
modifiée même lorsque les champs scalaires antérieurs concordent.
`verification/external/lean/check_sensory_export.py` rejoue les exports figés
de cycle de vie sensoriel natifs avec une définition explicite `AcquiredV3`. Le
format utilise `sensory: true` pour un port source présent et un objet schéma/corps
pour une charge utile capturée ; les ports et charges utiles absents omettent le
champ. Les valeurs `false` explicites, `null`, non-octets et les champs inconnus
sont rejetés. L’adaptateur préserve les métadonnées d’interface falsifiées afin
que le modèle doive reproduire le refus de donnée manquante signalé. Les anciens
adaptateurs conservent leur vocabulaire fermé.

Les exports conjoints sélectionnent le même adaptateur explicite pour
l’initialisation, les grammaires structurelles, les programmes matérialisés,
les états conservés et le rejeu d’historique. `AcquiredV3` prend également en
charge les ports ordinaires sans données sensorielles et la primitive vérifiée
`Succ` ; déclarer `AcquiredV2` n’autorise pas cette primitive. Le nommage
structurel et indexé peut porter `declared_triples: null`, mais une déclaration
de famille corrélée non nulle exige son propre adaptateur. Les champs inconnus
demeurent des erreurs.

La section de rejeu physique transporte une définition et se relie à la première
installation réussie. La vérification contrôle le préfixe complet d’historique
installé, le pliage du suffixe depuis l’état installé, le pliage complet depuis
l’initialiseur et l’égalité des états sémantiques actif et rejoué signalés. Les
refus pour historique modifié conservent la demande complète d’installation.
Lorsque l’export omet les coupes d’instance avant/après, il ne fournit aucune
preuve de préservation de cadre actif. Les valeurs de rejeu physique n’ont pas
d’identifiants de propriétaire distincts ; des charges utiles égales
n’établissent pas l’identité nominale. La propriété est vérifiée à travers les
opérations de cycle de vie qui fournissent effectivement ces identifiants. Ces
vérifications finies et ces lois universelles du modèle n’établissent ni la
temporisation de capture matérielle native, ni la propriété de l’allocateur, ni
la correspondance pour des exécutions natives arbitraires.

`VerumExternalReplay/SignatureCatalogues.lean` sépare la publication immuable de
signatures de la sélection spécifique au consommateur des appels initiaux, de
mise à jour et de lecture. L’identité source et la sémantique d’exécution doivent
concorder avant qu’une phase quelconque soit incluse. Une discordance de port
peut exclure la mise à jour ou la lecture tout en conservant l’initialiseur. Les
lois de projection universelles préservent l’ordre ainsi que les identités
exactes de signature et de corps ; des numéros de version égaux ou des
programmes imprimés égaux ne peuvent se substituer aux propriétaires nominaux.

`verification/external/lean/check_signature_catalogue_export.py` rejoue de
manière indépendante les transitions de catalogue exportées. Il vérifie le
parcours des parents, les indices de phase, l’identité du corps, l’arité, le
travail payé, le refus de capacité et le passage de relais au constructeur. Une
continuation doit commencer à un état conservé observé sous la même source, la
même sémantique et les mêmes ports ; la capacité peut augmenter lors d’un
réessai. Un passage de relais réussi exige un catalogue complet et non pris et
ne modifie que son état pris. Les échecs d’allocation ne sont pas modélisés comme
des refus de capacité.

Le rapport de rejeu sépare les événements de catalogue vérifiés des événements de
publication, d’édition de liens, de mise en file, de gel et d’exécution non
vérifiés. Ses preuves finies n’établissent ni l’exécution arbitraire de la VM ni
l’admission empirique. L’export conserve les propriétaires de signature et de
corps mais n’identifie pas chaque instance mutable de bibliothèque une fois le
parcours achevé. Par conséquent, des valeurs d’état conservé concordantes ne
peuvent authentifier la propriété entre des instances distinctes aux contenus
identiques.

`VerumExternalReplay/SourceCalibration.lean` modélise la calibration détenue par
la source, les contrôles préliminaires bornés et la propriété des jetons
préparés. Sa relation de représentation compare l’appartenance au support tout
en préservant les métadonnées exactes de source, de révision et de
propriétaire ; des tables natives triées n’ont pas à être égales à des listes
ordonnées par insertion.

`verification/external/lean/check_source_calibration_export.py` vérifie les
transitions figées de profil, les refus préliminaires typés, les instantanés
immuables de déclaration et le piétinement (`stuttering`) du service. Son export
versionné de calibration ajoute des ordinaux de réservation prospectifs et des
identités de lignes d’ouverture. Le modèle de réservation existant vérifie que
la déclaration dépense l’ordinal suivant avant l’admission, que les tentatives
conservées le préservent, et que les observations physiques n’allouent ni ne
remboursent un regard (`look`). Les lignes d’ouverture doivent suivre la
frontière figée de calibration dans l’ordre source. L’ancien schéma reste
strict et ne fournit aucune preuve de ce type. Il s’agit de projections des
propriétaires visibles de la découverte ; elles n’établissent ni un inventaire
global des risques, ni l’identité réelle d’allocation, ni la fidélité des
charges utiles de lignes. Les états initiaux sont des frontières fournies. Le
rapport identifie séparément les projections manquantes de couche de coupe, les
jetons préparés et les épines dorsales de matérialiseur : l’accord de profil ne
peut à lui seul établir la propriété ou la causalité de ces opérations. La
comptabilisation logique du travail ne prouve pas le parcours exact de
l’instantané. Ces vérifications établissent une correspondance finie pour la
projection énoncée, sans prouver l’agenda complet de l’observateur ni la
validité statistique.

`VerumExternalReplay/ActionCapture.lean` sépare l’observation du résultat d’une
action d’une observation ultérieure de naissance reprise. Chacune dispose d’une
présence optionnelle indépendante ; des données terminales manquantes ne peuvent
être reconstruites à partir de l’état courant ou repris. Une action échouée peut
fournir un résultat uniquement lorsque son état terminal appartient à la même
opération d’action et possède une portée d’action. L’échec d’origine, y compris
son détail diagnostique, reste un échec. Les données reprises exigent un
résultat terminal réussi avec reprise ; elles ne transforment pas un
redémarrage échoué en succès.

La cible sémantique complète conserve la nature du résultat observé et les
octets exacts de schéma/corps. Le statut de reprise est distinct. Le successeur
continu est le résultat pour une étape ou un refus ordinaire, la naissance
distincte pour un redémarrage réussi, et absent après un échec ou un état
terminal arrêté. Une garde de successeur compare exactement deux observations
présentes. Réussir avec des données manquantes n’établit aucune égalité et ne
fournit aucun octet manquant.

Le modèle conserve la coupe de répartition et l’observation pré-action
séparément de l’achèvement. Il rejette l’attachement pour une autre action et
dérive la requête uniquement à partir de la demande conservée. Démarrer une
invocation efface son emplacement de capture précédent, y compris lorsque la
valeur d’action se répète. La demande conserve la valeur d’action complète ; une
requête sensorielle utilise un encodeur d’octets explicitement fourni. Cela
n’établit pas une sérialisation injective pour des types d’action arbitraires.

`VerumExternalReplay/ActionTargetWire.lean` encode la nature du résultat et les
deux champs sensoriels délimités par la longueur. Son décodeur est un inverse à
gauche pour les champs dont les longueurs tiennent dans des entiers non signés
de 64 bits, prouvant que des encodages égaux impliquent des cibles sémantiques
égales. Chaque matérialisation réussie se décode vers la cible d’origine et
tient dans la capacité totale explicite en octets. L’alphabet complet d’octets
est pris en charge ; les champs vides restent distincts des observations
absentes. Le succès de l’allocation native est une obligation distincte.

`verification/external/lean/check_action_capture_export.py` rejoue les
observations figées et structurées de constructeur et d’exécution. Il vérifie
l’acceptation du constructeur ou le refus exact, chaque champ de capture
renvoyé, les octets cibles ou le refus de donnée manquante, l’action répartie à
valeur d’octets, la requête sensorielle pré-action conservée et les octets
d’admission réels. L’étape d’échec, le contexte et la cause sont préservés en
tant que données. Le chargeur JSON partagé rejette les clés dupliquées et les
constantes numériques non-JSON telles que `NaN` et `Infinity`, y compris dans
les métadonnées hors projection de modèle. Le décodeur rejette les champs
inconnus, les résultats ambigus et les observations de capacité d’allocateur
pour lesquelles cet export ne fournit aucune preuve.

Ces observations finies n’établissent ni la temporisation de capture native, ni
l’égalité licite pour des types d’action arbitraires, ni l’effacement effectif
d’emplacement, ni les appels de garde de successeur, ni la fidélité physique de
l’adaptateur. Les lois générales correspondantes du modèle demeurent
conditionnelles à ces obligations d’implémentation. Ni le format filaire ni le
rejeu n’établissent une règle de décision sur les prévisions ou une
normalisation sur un sous-ensemble mémorisé de résultats possibles.

`verification/external/lean/check_joint_export.py` accepte un export conjoint
distinct du producteur. Il recalcule l’initialiseur d’origine et le rapport
d’exécution, l’état de préfixe du récepteur, la transition de bifurcation et le
rejeu complet. Il vérifie le reçu de définition nominale conservé, la cohérence
d’origine famille/indice/regard ainsi que l’arithmétique exacte des charges
Uniform ou Kraft, en préservant l’autorité déclarée du candidat. Les grands
entiers natifs conservent leur représentation décimale canonique ; ils ne sont
jamais arrondis à un rang en virgule flottante ou de taille machine. Les mots de
code structurels et les métadonnées de profil d’admission sont conservés
explicitement. Le schéma conjoint d’origine préserve ces mots sans affirmer de
correspondance de programme. Le schéma à témoin structurel inclut les
catalogues immuables réels, les adresses avec appartenance, les adresses
natives décodées et les deux programmes matérialisés.
`VerumExternalReplay/StructuralNames.lean` recalcule de manière indépendante le
décodage, l’encodage et la matérialisation à longueur gamma et à largeur fixe.
Le rejeu vérifie les catalogues complets, les portées d’opérandes, les racines
sélectionnées et les bibliothèques capturées, puis lie les résultats aux
programmes acquis d’initialiseur, de mise à jour et de lecture. Les noms qui
passent le décodage dans le même catalogue immuable possèdent des adresses
structurelles uniques. Ces vérifications ne prouvent ni la correspondance
d’indice d’énumération, ni la cardinalité de grammaire, ni la sommabilité Kraft,
ni les coûts exacts de compteur d’audit, ni l’admission statistique, ni
l’évaluation de frais en virgule flottante. Une nouvelle déclaration de
confiance est une nouvelle prémisse de producteur, non une preuve d’indépendance
par rapport aux preuves antérieures. L’intégration continue rejoue également un
export natif figé issu de l’acquisition automatique ordinaire, en vérifiant son
initialiseur d’origine, son reçu d’autorité conservé, l’historique du récepteur
et la concordance bifurcation/actif/rejeu complet. Les historiques longs
composent des égalités de transition vérifiées par le noyau sans élargir les
limites de preuve. Ces preuves couvrent le producteur identifié et les
observations exportées ; les seuls contrôles synthétiques n’établissent pas la
correspondance native, et le comportement de lecture conjoint n’est pas exporté
ici.

`CompositionalFamily` prouve un décompte exact pour un espace fini sans
doublons d’alternatives d’instructions, de choix d’opérandes, de noms de
programmes enfants et de registres de sortie. Une branche inclut les deux
familles d’enfants ; un pli (`fold`) inclut sa famille de corps complète. Les
décomptes utilisent des produits et des sommes sans énumérer chaque nom. Les
dépendances doivent précéder leur déclaration parente, et les propriétaires
répétés, enfants manquants et largeurs de corps incompatibles sont refusés. La
condition de branchement ajoutée doit tenir dans la largeur d’indice d’entrée
native, même lorsqu’une famille d’enfants est vide. Avant de projeter les
arités, un constructeur vérifié générique contrôle l’unicité des identités de
primitives, l’unicité des valeurs littérales et l’existence d’un ensemble non
vide d’alternatives d’instructions. Sa spécification prouve à la fois les
conditions d’acceptation et de rejet. Des primitives distinctes peuvent partager
une même arité ; les appels capturés demeurent des alternatives distinctes même
lorsque leurs corps sont égaux, conformément au contrat de déclaration natif.
`check_compositional_census.py` vérifie ce recensement des déclarations et le
dénominateur de regards payés Uniform vis-à-vis d’un export figé d’acquisition
natif. Son codec source préserve les identités de primitives du producteur et
les valeurs complètes Bit/Sequence, et valide la structure des programmes
capturés. D’autres vocabulaires de primitives et de valeurs exigent leur propre
codec lié à la source. Ces vérifications n’établissent pas que les programmes
capturés s’exécutent avec succès, ni la correspondance entre les indices
d’énumération natifs et les mots de code, la correction du codec de mots,
l’exécution VM Branch/Fold, les bornes de ressources ou la qualité
d’acquisition. Ceux-ci nécessitent des preuves de correspondance distinctes.

`DeclarationCoverage` prouve la couverture des arbres de programmes lexicaux
finis sur un alphabet fixé et validé de primitives et de littéraux. Il calcule
des bornes distinctes pour les instructions par corps, la profondeur
d’imbrication et la largeur d’entrée des enfants. Tout arbre bien formé
appartient à la famille de déclarations stratifiée sous n’importe quelles
bornes satisfaisant ces exigences. Les deux corps de branchement sont
sélectionnés indépendamment dans leur catalogue partagé d’enfants ; les plis
(`fold`) exigent des ports d’accumulateur et d’élément. La vérification
d’appartenance préserve les portées d’opérandes, les corps non vides, les
sorties sélectionnées et les largeurs exactes d’enfants, et son théorème de
correction écarte les arbres mal formés. Ce théorème concerne le schéma
mathématique de déclaration. Les contrôles de débordement du constructeur natif,
les limites de rétention et d’allocation, le renommage et la matérialisation
d’indice de bibliothèque, les transitions de curseur et la progression de
l’ordonnanceur exigent des preuves de correspondance distinctes. Augmenter les
bornes mathématiques ne prouve pas qu’une machine finie puisse construire ou
parcourir la déclaration résultante.

Les jeux de tests figés de cycle de vie natifs exercent les refus de validation
étrangers et périmés, la validation réussie, les lectures conservées et
courantes, l’installation et le rejeu de récepteur, les échecs structurels
d’installation et le nommage exact à travers les bifurcations. Ils vérifient
également l’épuisement canonique de budget et la capacité de trace acquise à
travers la frontière réelle de refus à l’exécution. L’intégration continue
rejoue ces observations vis-à-vis du modèle et rejette les mutations qui
rétablissent les classifications erronées de refus. Cette acceptation
appartient au producteur figé identifié ; des modifications ultérieures de la
source exigent de nouvelles preuves, et les échecs de régression natifs sans
rapport demeurent distincts.

`verification/external/lean/check_physical_read_export.py` rejoue les lectures
et validations natives conservées aux frontières physiques mesurées. Il vérifie
le propriétaire et la coupe chronologiques, les résultats complets de
requête/mise à jour et les rapports d’exécution, les ports d’événements
antérieurs, les transitions d’espace de noms et le comportement de la table
terminale. Les requêtes hypothétiques sont vérifiées comme requêtes ; la
correspondance physique exige en outre une lecture dont les ports complets et
le nom concordent avec l’état antérieur ou successeur mesuré. La clé brute
`Next` du corpus et le nom acquis de la table de transition sont vérifiés
séparément. Une issue `End` ne doit avoir aucun successeur de table, même si le
runtime a déjà repris un autre épisode.

L’intégration continue conserve les observations figées complètes de successeur
et terminales dans des jeux de tests compressés sans perte. Leur provenance
enregistre l’export d’origine, le JSON compact, le binaire producteur et les
hachages de source. Les faits sur traces longues sont prouvés à partir des
listes complètes d’événements, compilées une fois dans un instantané privé du
modèle et importées par lots bornés d’assertions ; chaque théorème généré reçoit
le même audit d’axiomes.

Le schéma `synarc-physical-observer-read-v2` exige des métadonnées explicites de
préfixe inférieur. Le vérificateur actuel accepte un premier plancher observé
sans planchers inférieurs ni dictionnaire de niveaux, vérifie que le plancher
existe et utilise l’époque d’entrée de base, et prouve que chaque entrée de
requête et de mise à jour égale son observation brute. Les préfixes non vides
exigent des preuves de projection supplémentaires et sont rejetés. L’ancien
schéma n’accepte pas ces nouveaux champs et n’infère pas leurs valeurs. Toute
correction de schéma appliquée à un export figé enregistre à la fois les
hachages d’origine et dérivés et préserve chaque observation.

La recherche d’issue du producteur figé identifié concorde avec l’identité
complète de l’échantillon, l’époque, le temps et l’événement, et rejette les
enregistrements concordants multiples. Il s’agit d’un audit de la source figée
du producteur, distinct du rejeu par le noyau de ses observations exportées. Le
rejeu fini n’établit ni l’admission d’origine du budget de travail, ni la
fidélité générale de projection des préfixes inférieurs, ni la fidélité à un
monde arbitraire, ni le retrait. Des modifications ultérieures du producteur
exigent un nouveau rejeu figé ; la réussite de ces observations n’implique pas
que des régressions natives sans rapport réussissent.

`VerumExternalReplay/ObserverRetirement.lean` spécifie le retrait conditionnel
d’un observateur acquis partiel. Seul un reçu d’indéfinitude sémantique détenu
par l’instance et la coupe courantes peut supprimer l’observateur défaillant et
son suffixe dépendant. Le vocabulaire et l’époque antérieurs sont restaurés
tandis que le préfixe survivant conserve ses états d’observateur courants. Le
stockage des reçus est borné, et les réessais consomment une unique allocation
de travail partagée et strictement décroissante.

Le retrait préserve l’enregistrement physique complet qui lui est fourni. Avant
une action, cela permet de réessayer la sélection et la préparation lorsque le
langage antérieur les admet encore dans le budget restant. Après une action,
l’enregistrement fourni doit déjà contenir l’action validée et l’issue. La
continuation ne crée une arête que lorsque la coupe d’origine se projette
exactement à l’époque restaurée et que la valeur suivante est définie par les
observateurs validés survivants. L’épuisement des ressources et le refus de
source étrangère ne constituent pas des contre-exemples sémantiques. Il s’agit
de lois conditionnelles du modèle : des reçus fidèles, des transitions natives
atomiques, des enregistrements physiques et une comptabilisation réelle du
travail exigent des preuves d’implémentation figées. Les seuls contrôles de
modèle n’établissent pas cette correspondance.

`check_retirement_export.py` vérifie le contrat de frontière
`synarc-observer-retirement-v1`. Son producteur doit prendre de manière
indépendante des instantanés à l’entrée de la tentative active, au point situé
immédiatement avant la première mutation de représentation, et à la sortie.
L’instantané de prévalidation inclut donc toutes les mises à jour précédentes
des observateurs inférieurs survivants. Les reçus réussis comme les refus de
ressources sont comparés à ces observations ; un reçu ne peut fournir ses
propres preuves avant/après. Le vérificateur rejoue le résultat typé
`Undefined`, compare les identités réelles d’instance/état et les ports
physiques, préserve le préfixe courant et l’issue validée, et vérifie le
journal complet en ajout seul avec imputations pondérées d’emplacements. Le
travail consommé avant un refus ultérieur reste consommé. Le modèle utilise la
longueur du journal comme révision logique ; des comparaisons distinctes
vérifient l’identité de coupe native. La couverture native est signalée
séparément pour `BeforeAct`, `AfterAct` et les préfixes survivants non vides.
L’intégration continue conserve un export natif figé couvrant les deux
frontières d’action, les refus de ressources et un observateur inférieur
survivant avancé. Ses octets d’origine sont rejoués vis-à-vis du modèle, y
compris les coupes de prévalidation indépendantes. Des mutations synthétiques
vérifient le comportement de rejet. Ces preuves finies n’établissent pas la
correction pour des exécutions arbitraires et ne remplacent pas la revue des
points d’ancrage d’instantané du producteur.

`VerumExternalReplay/CommonDescriptionCost.lean` prouve la loi exacte de
classement pour un corpus et une interprétation de codage fixés : minimiser le
coût de description complet équivaut à maximiser le gain de codage commun moins
les frais de nom propres au candidat. Les coûts de contexte non sélectionnés
s’annulent uniquement lorsqu’ils sont inchangés ; les frais de domaine et de
nom restent dus. La preuve utilise un groupe additif ordonné exact, et non une
réassociation en virgule flottante. L’évaluation correcte des logarithmes, les
identités partagées de corpus et d’alphabet, les preuves d’admission et la
correspondance native d’évaluation restent des obligations distinctes.

`VerumExternalReplay/EnumerableMass.lean` spécifie l’allocation exacte pour une
famille dénombrable sans exiger sa cardinalité totale. Un registre de masse
restante borne toute somme partielle finie ; les poids de regards payés
indépendamment valent `1 / ((j + 1) * (j + 2))`. Combiner la masse de
programme et la masse de regard préserve cette borne. Pour un nom de préfixe de
longueur `L`, la masse allouée vaut exactement `1 / (2^L * (j + 1) * (j + 2))`.
Les mots invalides ou inutilisés ne redistribuent pas leur masse, et les
mesures répétées exigent des noms de regards payés distincts.

Le modèle arithmétique dans `VerumExternalReplay/ExactMass.lean` utilise des
dénominateurs entiers positifs et une multiplication croisée exacte. La
composition de codecs préserve à la fois les valeurs décodées et les suffixes
non lus. Un témoin d’énumération distinct fournit un indice stable pour chaque
code, un décodage exact et un travail cumulé fini pour l’atteindre à mesure que
le budget croît. Une masse positive seule ne prouve pas un ordonnancement
équitable. La loi de décodeur au niveau de l’interface est une prémisse. Les
certificats de preuve natifs concrets dans
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
dérivent le décodage préservant les suffixes et la propriété sans préfixe pour
des arbres d’analyse binaire avec rejet explicite, y compris les champs à
largeur fixe, les trous ordinaux rejetés, les coupures gamma et les arbres de
continuation dépendant de la valeur. Ils dérivent la sous-probabilité de
Kraft, la masse gamma non dépensée exacte, les prix de mots concaténés ainsi que
la somme finie et la queue de regards payés. Les mêmes termes de preuve sont
vérifiés de manière indépendante en Lean, avec des listes d’axiomes vides. Il
s’agit de certificats portables, et non de tactiques supplémentaires de preuve
source Verum ou d’une traduction générale de Rust.

Pour un en-tête gamma/opcode émis et un reste arbitraire, les certificats
prouvent la longueur exacte `1 + opcodeWidth + 2*high + restLength`. Son minimum
obligatoire donne une borne optimiste de prix dyadique. Le mot complet émis
détermine toujours la charge du candidat ; la borne d’en-tête ne peut pas
remplacer cette charge.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
rejoue des catalogues natifs figés complets, des mots de code et des corps
matérialisés vis-à-vis d’un analyseur structurel indépendant. Il vérifie
l’ordre lexical des enfants Branch/Fold, les champs récursifs
ancêtre/membre/arité, les suffixes non lus arbitraires et les prix exacts. Les
rapports distinguent les contrôles effectivement sélectionnés des entrées de
catalogue inutilisées, et les reçus de candidats conjoints des composants
énumérés isolément. La modification d’un propriétaire, d’un ordre d’enfants,
d’un corps, d’un mot, d’une arête récursive ou d’un prix est rejetée. Les
observations natives de travail sont vérifiées pour leur cohérence arithmétique
et d’allocation ; cela ne constitue ni un théorème général de coût ni une
preuve de propriété physique de pointeur.

Les lois universelles de code et les observations natives finies ont des
portées différentes. La correspondance générale entre le codec Rust et son
modèle, le parcours exhaustif, l’exécution récursive de VM, l’intégration
native de borne d’ouverture et la calibration statistique restent des
obligations distinctes. Le protocole de préfixe ne réinterprète pas les noms
finis-uniformes conservés.

La [masse d’événements classifiés](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
borne une probabilité d’objectif à partir d’ensembles disjoints d’issues
achevées correctement classifiées : la borne inférieure est la masse connue pour
atteindre l’objectif ; la borne supérieure est un moins la masse connue pour ne
pas l’atteindre. Le travail inconnu, mal formé, non visité ou non terminant ne
justifie pas de renormaliser ces masses. Le modèle rationnel exact admet toute
complétion d’objectif hors porteur compatible avec le budget de masse restant.
L’ajout de preuves de classification ou de nouveaux noms uniques avec des
anciens poids inchangés resserre l’intervalle. Une borne inférieure strictement
supérieure à la borne supérieure d’une autre action établit un classement
strict en une étape.

Les [processus STOP/BIT partiels](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
fournissent des poids d’événements achevés pour des noyaux binaires causaux
dont la masse sortante est au plus un. Une banque KT figée munie d’un sélecteur
partiel constitue un tel noyau : les sélections indéfinies contribuent zéro sans
conditionner les chemins restants. Chaque coupe finie énumère des blocs
complets suivis d’un STOP final, possède des noms uniques et une masse totale
d’au plus un, et gagne de la masse de manière monotone à mesure que la coupe
croît. Une largeur de bloc positive fixe rend injectifs les noms filaires
aplatis. Ces poids peuvent alimenter directement les lois d’événements
classifiés. Associer un refus ou une non-terminaison native à une sélection
indéfinie, l’analyse fidèle et la pureté du sélecteur exigent encore une
correspondance d’implémentation ; le théorème n’établit ni une terminaison
presque sûre ni une procédure de décision exécutable pour la divergence.

Il s’agit de lois de modèle Lean réutilisables. Les poids d’événements achevés,
des rappels de classification fidèles et purs, et la correspondance entre une
prévision apprise et la dynamique physique restent des prémisses. Les bornes de
recherche de préfixe ne peuvent fournir une masse d’événement achevé. La
sémantique en mesure infinie et la correspondance d’implémentation native
exigent des preuves distinctes.

`VerumExternalReplay/CanonicalProduct.lean` prouve quand un produit rationnel
exact peut omettre une seconde passe de normalisation après simplification
croisée. Les deux entrées doivent déjà posséder un numérateur et un
dénominateur premiers entre eux ; le couple résultant égale alors exactement le
produit ordinaire entièrement normalisé. Les numérateurs nuls sont pris en
charge, tandis que la division exige un diviseur positif. Un témoin canonique
porté par un accumulateur préserve cet invariant au fil des produits. Des
fractions brutes ne peuvent acquérir ce témoin sans normalisation ni preuve.
Les comparaisons strictes conservent leur résultat exact. Le modèle prouve
également la terminaison et la correction de la réduction euclidienne exacte des
restes, y compris le tri initial des opérandes et le chemin rapide unitaire.
Appliquer ces lois à un auxiliaire arithmétique natif exige encore de vérifier
ses constructeurs, frontières de mutation et comportements en cas d’échec ; le
théorème arithmétique seul ne fournit aucune borne de temps d’exécution.

`VerumExternalReplay/AdditiveTraversal.lean` prouve une recherche exhaustive de
produit par somme des coûts des composantes. Chaque couche de coût doit être
finie, sans doublons, et décrire exactement son appartenance. Chaque n-uplet
admis appartient alors à un compartiment et est atteint en un préfixe fini,
même pour des supports infinis. Les supports finis peuvent avoir des tailles
différentes ou être vides. Une instance dyadique isole l’ordinal zéro et
regroupe les ordinaux positifs dans `[2^(e-1), 2^e)` ; l’écrêtage préserve les
valeurs d’origine des composantes. La position de parcours ne remplace ni un
nom existant ni une allocation de probabilité. Il s’agit de garanties
d’énumération, et non de bornes sur le temps d’exécution natif ou le travail ;
une implémentation reprenable doit préserver séparément son curseur et sa
provenance.

`VerumExternalReplay/RectangularNames.lean` préserve les noms d’origine
lorsqu’un produit rectangulaire fini change son ordre de service. La coordonnée
maximale des composantes sélectionne une coquille ; des tailles de boîte
écrêtées et un ordre explicite de départage définissent le rang d’origine. Le
décodage par recherche dichotomique et le classement sont réciproques sur
leurs domaines valides, et des n-uplets valides distincts ont des noms
distincts. Les noms hors plage et les produits vides sont refusés. Les preuves
utilisent des entiers naturels non bornés ; les implémentations sur mots
machines exigent en outre une arithmétique intermédiaire représentable. Un
compteur de service ne peut remplacer un nom d’origine, et le prochain nom d’un
curseur n’identifie pas un matérialiseur déjà conservé. La propriété à
l’exécution et la correspondance de pause exigent des preuves distinctes.

`VerumExternalReplay/ExactCardinality.lean` prouve la préservation des
décomptes structurels finis lorsque les résultats achevés sont mémoïsés par
identité immuable de propriétaire. Un rang de dépendance décroissant construit
le décompte unique pour un graphe acyclique de déclarations. Les références
répétées contribuent tout de même des facteurs de choix indépendants : une
branche utilisant deux fois le même enfant contribue le carré de son décompte.
Des décomptes égaux ne rendent pas interchangeables des propriétaires distincts.

Les ensembles d’opérandes incluent les entrées, les littéraux et les registres
antérieurs. Élaguer une alternative d’arité positive exige un ensemble
d’opérandes vide à chaque position représentée ; les alternatives nullaires
conservent leur unique n-uplet d’opérandes vide. Les langages enfants vides
renvoient zéro sans entrée de mémo. La publication n’expose qu’un décompte
achevé, et l’induction sur les publications préserve l’exactitude. La
récurrence inclut le choix du registre de sortie pour chaque corps non vide. Il
s’agit de lois arithmétiques et de niveau d’achèvement du modèle. Les tests
natifs figés vérifient les comportements concrets de recensement, de
réutilisation et de refus ; ils n’établissent ni une bijection universelle
d’énumération native, ni une latence bornée des grands entiers, ni une
progression d’allocation.

`check_dyadic_ownership_export.py` vérifie la projection exportée finie de
propriété dyadique vis-à-vis des modèles de nom d’origine et de parcours additif.
Chaque sélection émise possède un propriétaire conservé ; un nom d’énumération
en attente est distinct du travail émis. Les vérifications préservent
l’identité d’initialiseur pendant que la matérialisation est en pause, exigent
un travail évalué avant la promotion et conservent le refus signalé lors du
transfert du travail vers l’ensemble inconnu. Les étapes à travail nul et
l’extension de capacité préservent l’état exporté. Le format est explicitement
versionné et ne se replie pas sur l’interprétation par famille corrélée.

Le format de propriété plus riche vérifie en outre l’identité d’initialiseur à
travers la promotion, les identités exactes de recherche et de source lors de
la matérialisation, ainsi que l’autorité de regard payé, son indice et son
dénominateur ensemble. Les motifs d’arrêt typés distinguent un manque de
travail d’une limite immuable de répartition ; la reprenabilité dépend aussi de
l’état d’exécution conservé. Les opérations explicites de réessai refusé
préservent l’état conservé. Les extensions de capacité prennent le maximum de
la limite existante et de l’octroi demandé, de sorte qu’un octroi plus petit est
sans effet. Un propriétaire parqué et son refus doivent rester intacts ou être
transférés ensemble vers l’ensemble inconnu ; un candidat achevé ne peut
revenir vers un matérialiseur antérieur. L’absence de champs requis fait
refuser la vérification plutôt que de sélectionner une interprétation plus
ancienne. Un texte diagnostique opaque n’est pas utilisé comme sémantique de VM.

Le format avec autorité de provenance préserve également le propriétaire exact
de grammaire et son autorité source à travers la matérialisation, la promotion
de candidat et l’inscription de membre. Une grammaire conservée correspond à
une autorité immuable ; des grammaires différentes peuvent partager une
autorité. Les autorités de source et de provenance utilisent un unique espace
d’identités, tandis que les identités de grammaire, de recherche,
d’initialiseur et de regard payé restent distinctes. La provenance doit exister
avant l’initialisation et ne peut disparaître une fois conservée. Les champs
manquants ne sélectionnent pas un ancien format.

Ces liaisons concernent des identités d’autorité. L’identité exacte d’objet de
provenance et son lien avec la définition exécutable, les événements
d’allocation/paiement de regard et les reçus privés d’invocation restent des
obligations distinctes. Exécuter un test natif figé et vérifier sa projection
exportée n’établit pas la correction pour chaque exécution à l’exécution.

`VerumExternalReplay/AcquisitionScheduling.lean` sépare les adresses de
déclaration, les ouvertures payées et les tours de service. Son énumération
diagonale atteint chaque profondeur positive finie et chaque tour de preuve.
Dans la projection de la file sur des identités stables de tentatives avec
appartenance, une entrée ayant `k` prédécesseurs est sélectionnée en au plus
`k + 1` tours de service lorsque les nouvelles arrivées et les tentatives
inachevées entrent en queue. Seule l’ouverture consomme un regard payé ; une
source non ouverte différée pour cause de ressource reçoit le regard courant
lorsqu’elle finit par s’ouvrir. Un refus de ressource ne fournit aucune
évaluation sémantique négative.

Un tour de source fixé conserve les identités nominales de propriétaires même
lorsque leurs positions de stockage changent. Lorsque chaque propriétaire
ordonnancé reste disponible, la sélection renvoie exactement le préfixe figé du
registre ; les nouveaux venus attendent le tour suivant. Perdre un
propriétaire fait refuser la sélection plutôt que de le substituer ou de
l’ignorer.

La recherche persistante alterne une frontière ininterrompue avec un curseur de
revisite. Les révisions de profil remplacent le curseur de revisite sans
réinitialiser ce tour ni la frontière. Pour un curseur dont le successeur réussi
augmente son rang d’une unité, `n` déclarations achevées font avancer le rang de
la frontière d’au moins `floor(n / 2)`, même avec des révisions et suspensions
entrelacées. Une déclaration compte lorsque son adresse et son successeur sont
conservés : l’ouverture peut ensuite manquer de travail. Réessayer une adresse
existante, un successeur refusé et une interrogation ordinaire de service ne
comptent pas comme de nouvelles déclarations.

Lorsqu’un curseur de revisite est disponible, le décompte est exact : commencer
par un tour de frontière donne `ceil(n / 2)` avancées de frontière, tandis que
commencer par un tour de revisite donne `floor(n / 2)`. Les révisions
conservent la phase ; les suspensions préservent l’état entier. La prémisse de
disponibilité importe : sans curseur de revisite, le repli peut faire avancer la
frontière aux deux tours. Il s’agit de décomptes de déclarations achevées, et
non de bornes sur les appels ou le temps d’exécution.

L’application de ces bornes exige une propriété conservée, des profils
d’admission compatibles, des rappels qui retournent, du travail utilisable
après capture et routage, ainsi qu’un travail atomique suffisant ou de
véritables continuations de VM. La projection d’ordonnancement ne prouve pas que
ces ressources deviendront disponibles ni que les charges utiles de
continuation archivées restent intactes. Achever l’admission d’une déclaration
exige aussi de véritables observations entrantes ; l’équité CPU seule ne peut
achever la collecte. La borne n’établit ni la vitesse d’acquisition, ni une
rétention infinie en mémoire fixe, ni la conformité native de l’ordonnanceur.
`check_acquisition_scheduling.py` vérifie les preuves et rejette les
affirmations altérées sur la substitution de propriétaires, les
réinitialisations de frontière, les refus de ressources, les prix et le
stockage.

`VerumExternalReplay/FiniteDecoder.lean` prouve une limite empirique pour une
représentation fixée sur une cohorte étiquetée finie. Si `n[z,y]` compte les
observations de valeur de représentation `z` et d’étiquette `y`, aucun décodeur
déterministe de cette représentation ne peut étiqueter correctement plus de
`sum_z max_y n[z,y]` observations. Une étiquette majoritaire sélectionnée de
manière constructive dans chaque fibre atteint la borne. Tout état ou
historique de décodeur utilisé pour distinguer les observations doit être
inclus dans la représentation. Les observations répétées conservent leur
multiplicité ; des étiquettes conflictuelles dans une même fibre empêchent un
décodage parfait même lorsque l’entrée brute elle-même a été conservée.

Si la représentation grossière se factorise à travers une représentation plus
fine, tout décodeur grossier peut être relevé vers la représentation plus fine,
de sorte que son meilleur décompte atteignable ne peut décroître. Cela décrit
les distinctions disponibles, et non le fait qu’un apprenant les acquière ou les
exploite. La preuve exige un encodage fidèle des classes d’égalité réelles de
la cohorte et du domaine fini d’étiquettes. Elle ne certifie pas un extracteur
natif et n’extrapole pas l’exactitude d’entraînement à de nouvelles
observations. `test_finite_decoder.py` vérifie le graphe de preuve constructif
et rejette les bornes qui écartent les répétitions, inversent le raffinement ou
transfèrent un résultat propre à une cohorte vers des données non vues.

`VerumExternalReplay/CategoricalPrediction.lean` prouve la prédiction exacte
de Dirichlet à demi-comptes sur alphabet fini : une étiquette de compte `c` a
pour probabilité `(2*c + 1) / (2*total + K)`, où `K` est la taille fixée de
l’alphabet. Chaque observation est évaluée avant que son compte soit
incrémenté. Les étiquettes inconnues sont refusées. Les preuves établissent des
probabilités de chemin positives, la normalisation sur tout arbre futur fini,
des comptes indépendants pour chaque contexte et la normalisation lorsque le
contexte suivant est choisi à partir des observations antérieures. Un suffixe
mis en réserve part des comptes d’entraînement fournis ; composer des
échantillons préserve chaque facteur et chaque compte sans réinitialiser le
prédicteur.

`VerumExternalReplay/CommonWindow.lean` sépare la réévaluation descriptive de
l’admission. Au sein de chaque contexte commun, les deux partitions utilisent le
même alphabet déclaré, y compris les issues absentes de la fenêtre observée.
Leurs ensembles de cellules, comptes conservés et sélecteurs peuvent différer.
La sélection de contexte utilise le préfixe précédant l’issue suivante. Le
modèle prouve que les deux partitions acceptent exactement les mêmes mots finis
et que chaque distribution somme à un sur cet espace complet de mots. Les
étiquettes inconnues sont refusées ; le support n’est pas élargi à partir des
issues en cours d’évaluation. Fixer la déclaration avant l’admission reste une
obligation source.

Pour des probabilités enfants `q_old`, `q_new` et une référence positive
partagée `p`, le rapport `(q_new / p) / (q_old / p)` égale `q_new / q_old`.
L’ancien enfant doit également avoir une probabilité positive. La comparaison
conserve le nom d’origine et les masses de regards payés : son rapport pondéré
est `(q_new * mass_new) / (q_old * mass_old)`. Les fractions équivalentes non
réduites sont acceptées. Le vérificateur d’obligations du modèle exige la même
identité de fenêtre conservée, le même support ordonné et la même valeur de
référence ; des lignes égales dans des fenêtres détenues séparément ne
satisfont pas cette exigence d’identité. L’égalité de pointeurs natifs dépend
d’une construction immuable pour établir les autres propriétés. Ces lois ne
rejouent pas une implémentation étrangère et n’établissent pas une garantie
statistique d’admission. Un score descriptif de remplacement ne peut créer de
nouvelles preuves ni d’autorité d’installation.

`check_common_window_export.py` rejoue les probabilités KT du parent et des deux
enfants à partir de lectures natives exportées et du support commun déclaré. Il
vérifie les taux de compression exportés et l’annulation de la référence
partagée. Chaque contexte conserve son propre alphabet, y compris les
étiquettes non observées. Les champs de prix d’origine doivent concorder avec
leurs facteurs déclarés de nom et de regard ; une allocation à usage unique
n’invente pas un regard payé.

Ce rejeu prend en entrée les lectures et l’observation de propriétaire partagé.
Les descriptions de débogage de programme et les métadonnées de requête ne
prouvent ni l’exécution de la VM ni l’accès causal. L’export n’expose pas
l’étape native de comparaison pondérée par les prix, de sorte que sa
correspondance reste une obligation distincte. Des scores concordants
n’établissent ni que le support a été déclaré avant les issues, ni une
autorisation d’admission statistique.

`VerumExternalReplay/CausalCoding.lean` fournit un noyau de prédiction binaire
dont les probabilités dépendent de l’état conservé avant l’observation de chaque
bit. L’espace complet des mots finis est normalisé depuis chaque état initial.
L’évaluation en continuation préserve l’état entraîné et chaque facteur de
probabilité. Un masque XOR résiduel fixé avant le corps préserve sa longueur et
permute cet espace, y compris lorsque le masque est plus court ou plus long que
le corps. Choisir le masque ou l’état initial à partir du corps en cours
d’évaluation ne satisfait pas ce contrat.

`VerumExternalReplay/BinaryPrediction.lean` instancie ce noyau à l’aide du
prédicteur catégoriel à demi-comptes existant. Son théorème de correspondance
identifie à la fois la vraisemblance exacte de chemin et les comptes finaux
conservés avec l’évaluation catégorielle. Chaque corps fini de bits possède une
masse positive. La bibliothèque exacte de fractions prouve également
l’annulation d’un facteur positif commun dans un rapport de vraisemblance, de
sorte que des facteurs de longueur identiques peuvent être simplifiés dans les
deux scores sans modifier le rapport.

`VerumExternalReplay/KTMerge.lean` compare deux mots binaires initialisés
séparément avec leur concaténation sous le même prédicteur KT exact. Pour deux
mots de seize zéros, le rapport de fusion vaut
`315208830571481 / 62142696120150 > 3` ; pour seize zéros suivis de seize uns,
il vaut `1 / 601080390 < 1`. Un poids de nommage fixé à `1/3` autorise donc le
premier achat et refuse le second. L’égalité au prix ne procure aucun gain. Les
deux paires de mots ont une probabilité positive sous la même source IID
équitable, de sorte qu’une loi de source partagée n’impose ni des effectifs
d’échantillons concordants ni une fusion rentable.

Il s’agit de probabilités de mots ordonnés, et non de probabilités d’événements
de comptage avec facteurs multinomiaux. Les preuves identifient les fractions à
l’évaluation séquentielle ; elles n’infèrent ni un temps universel d’achat, ni
une impossibilité d’apprentissage binaire, ni une garantie de sélection
adaptative, ni un regret fini indépendant de la source à partir d’une
approximation asymptotique. L’audit d’axiomes Lean n’autorise que les dépendances
héritées d’extensionalité propositionnelle et de correction des quotients.
Vérifier les inégalités entières correspondantes avec les tactiques de théorèmes
de Verum constitue une vérification distincte : les métadonnées d’acquittement
des tactiques ne sont pas un certificat natif rejouable par le noyau.

`VerumExternalReplay/PositionPrediction.lean` modélise des cellules compteurs
indépendantes sélectionnées par des clés exactes. Il prouve que l’évaluation
d’un corps vis-à-vis de compteurs figés concorde avec l’évaluation
incrémentale lorsque le schéma de positions est injectif. Cette condition
importe : réutiliser une cellule à l’intérieur du corps modifie les
probabilités ultérieures. Le prédicteur résiduel utilise les octets complets de
contexte et la position de bit comme clé ; la référence brute utilise la
position de bit seule.

`VerumExternalReplay/ResidualPrediction.lean` rejoue les lignes d’octets
achevées dans l’ordre du bit de poids faible en premier, en préservant les deux
banques de compteurs et le rapport exact à travers l’entraînement, l’évaluation
sur données fraîches et la continuation en ligne. Son adaptateur strict
d’export natif vérifie chaque frontière fournie, y compris toutes les clés et
tous les comptes alloués, et consomme l’ensemble du flux. Les témoins de
transition intermédiaires sont des indices de calcul non fiables : Lean prouve
chaque transition avant de la réutiliser dans le théorème de flux complet. Le
vérificateur audite les axiomes des théorèmes et lie les identités de l’export,
du modèle et du producteur à un instantané de rejeu immuable.

Cela établit la correspondance pour les preuves fournies sur lignes achevées.
Cela ne prouve ni l’exécution native de la VM, ni la causalité physique avant
observation, ni le comportement sur transaction partielle, ni les refus de
débordement, ni des garanties statistiques d’arrêt. Ceux-ci exigent leurs
propres preuves d’implémentation et hypothèses explicites.

`VerumExternalReplay/FiniteWire.lean` combine ce noyau avec une loi de longueur
propre. La loi conserve la masse à chaque coupe finie et prouve que la masse
restante devient inférieure à toute tolérance rationnelle positive. La
conservation seule ne suffit pas : une distribution peut laisser une masse
positive sur des corps infinis. La loi géométrique concrète attribue à la
longueur `n` la masse `2^-(n+1)` et prouve que sa queue s’annule à la limite.
Une largeur d’unité fixe prend en charge les longueurs en bits ou en octets ;
l’évaluation dérive la longueur du corps complet et refuse les unités
incomplètes.

`VerumExternalReplay/AdaptiveLength.lean` étend cette loi propre avec un
histogramme partagé des longueurs d’octets achevées. Avec un compte `C(n)` et
un total `N = sum C(n)`, la longueur suivante a pour probabilité
`(C(n) + 2^-(n+1)) / (N+1)`. Un préfixe de `m` octets utilise la queue
inclusive `(sum(n >= m) C(n) + 2^-m) / (N+1)`. Les preuves établissent la
conservation exacte, une queue évanouissante, un support positif pour les
longueurs non vues et un incrément de compte par ligne achevée, y compris les
lignes vides. Partager ce facteur positif entre le candidat et la référence
préserve exactement leur rapport de vraisemblance ; il modifie toujours leurs
probabilités absolues.

`VerumExternalReplay/AdaptiveResidual.lean` compose la banque apprise de
longueurs avec les prédicteurs positionnels conservés. Sa partition de
préfixes inclut l’arrêt à la longueur d’octets courante et l’ensemble des 256
octets suivants possibles. Cela exige un noyau causal commun, un état conservé
et un masque fixé à travers les longueurs finales ; une normalisation séparée à
chaque longueur n’implique pas cette cohérence. L’adaptateur de lignes achevées
vérifie l’histogramme appris vis-à-vis de chaque frontière fournie. Des
adaptateurs distincts de requête native et de frontière vérifient les
probabilités exactes du candidat et de la référence, les prévisions conservées,
les banques privées de lignes partielles, ainsi que les résultats observés de
refus et de publication vis-à-vis d’enregistrements figés. Les historiques
répétés réutilisent des preuves de transition vérifiées par le noyau ; chaque
prévision et requête fournie conserve néanmoins sa propre assertion vérifiée.
Ces rejeux finis ne prouvent ni chaque exécution native, ni les défaillances
d’allocateur, ni les chemins de débordement, ni les événements physiques
d’échantillonnage.

`VerumExternalReplay/AtomicPublication.lean` modélise une publication qui
détient à la fois une révision d’observateur et une banque apprise immuable.
L’admission exige les identités exactes de la coupe de lecture et de la banque
précédente. Une mise à jour vérifiée prouve également que sa transition préparée
appartient à cette lecture ; cet invariant de constructeur privé justifie la
validation d’observateur sous-jacente. Les refus étrangers et périmés
conservent les deux composantes publiées et renvoient la même mise à jour. Un
transfert rejeté vers un frère préserve donc l’autorité de la mise à jour auprès
de son propriétaire d’origine.

`VerumExternalReplay/PredictiveReplay.lean` compose les lectures
pré-événement, les mises à jour de VM et l’apprentissage sur cible complète.
Rejouer une queue conservée par morceaux donne le même résultat que de la
rejouer d’un bloc. Chaque ligne achevée ajoute un échantillon et une
observation de longueur, y compris une cible vide. Faire avancer uniquement la
VM ne peut donc pas produire la frontière apprise cohérente pour une queue non
vide. `VerumExternalReplay/ResidualContinuation.lean` relie l’évaluation
incrémentale des bits à cette opération sur ligne complète. Une étape distincte
de fin de ligne publie l’échantillon, le total de bits et l’observation de
longueur ; traiter le dernier bit ne suffit pas. Les étapes atomiques
d’évaluation refusées conservent tout le curseur privé, et des pauses
arbitraires préservent le résultat achevé sans compter la ligne deux fois.

`verification/external/lean/check_predictive_transactions.py` relie ces lois à
un flux complet d’événements natifs figés. Il vérifie les identités conservées
de coupe, d’entrée, de score et de modèle ; évalue les programmes de lecture et
de mise à jour exportés ; et compare chaque état observé de calculateur de score
partiel à un préfixe vérifié du modèle incrémental. L’admission de validation est
dérivée des identités réelles de coupe et de score. Les refus doivent conserver
les deux composantes publiées et renvoyer la même mise à jour. Les nouvelles
identités de révision, de score et de modèle ne peuvent réutiliser
d’allocations conservées antérieures, même lorsque leurs charges utiles
concordent. Les prévisions figées conservent leurs comptes de modèle d’origine
à travers les validations ultérieures. Les preuves de préfixes partagés sont
vérifiées avant réutilisation, et chaque observation fournie conserve sa propre
obligation.

Les frontières initiales de score et les encodages de rappels explicitement
déclarés sont des prémisses d’entrée pour ce rejeu transactionnel. Un appel de
préparation de VM peut progresser avant un refus ultérieur de ressource ; la loi
de curseur inchangé s’applique à une étape atomique d’évaluation refusée. Les
cadres internes de VM et les classifications natives d’erreur exigent des
preuves de continuation distinctes. Ces observations finies n’établissent pas
un comportement universel natif de débordement, d’allocateur, d’empoisonnement
ou de causalité physique.

L’expressivité constitue une obligation distincte de la propriété, de la
normalisation et d’un rejeu réussi. `AcquiredBytes` modélise un langage de
primitives d’observateur acquis dont les opérations préservent les feuilles de
chaînes d’octets existantes. Une sortie réussie ne peut contenir que des
chaînes d’octets provenant de ses entrées, de l’historique conservé ou des
littéraux finis du programme. L’indexation d’octets produit un nombre ;
l’appariement, la sélection et l’extraction sensorielle ne construisent pas de
nouvelle chaîne d’octets. La preuve relève cet invariant à travers la sémantique
existante des programmes typés et le code fini avec appels imbriqués. Un
décodeur exact `(Bytes context, Bytes mask)` préserve la même restriction.

Le modèle prouve une transformation séparante dépendant de l’entrée : ajouter un
octet à une entrée ne peut être implémenté pour toute entrée finie par aucun
ancien programme fixé. L’argument général tient compte de ses littéraux finis ;
le cas sans littéraux possède déjà un contre-exemple d’un octet. Le résultat
pour des entrées non bornées ne suppose pas qu’une machine native dispose de
ressources illimitées. La source Rust figée possède une correspondance revue avec
le modèle de primitives ; cette revue n’est pas une traduction vérifiée par
machine de la sémantique Rust.

`ProgramProperties` fournit un contrat général d’extension : les anciens
programmes plongés doivent préserver leur sémantique partielle exacte, tandis
qu’une expressivité supplémentaire stricte exige un comportement qu’aucun ancien
programme ne peut réaliser. Des constructeurs généraux de séquences instancient
ce contrat à titre d’exemple de modèle. Cela ne prétend pas que ces seuls
constructeurs procurent l’universalité. L’itération structurelle, les
continuations conservées, la simulation sémantique d’autres architectures,
l’acquisition et le coût computationnel exigent d’autres preuves. Les rappels
de décodeurs externes arbitraires et la VM complète sortent du modèle de
primitives préservant les octets.

`ConditionalExpressiveness` sépare un modèle probabiliste normalisé de la classe
de dépendances qu’il peut exprimer. Avec le modèle, le contexte, le masque et
la longueur fixés, des facteurs positionnels indépendants obéissent à
`P(00) × P(11) = P(01) × P(10)`. Des facteurs communs de longueur et de bits
restants préservent cette identité. La loi strictement positive avec des
probabilités diagonales `3/8` et hors diagonale `1/8` la viole, bien qu’elle
soit normalisée. Cela isole une limite d’indépendance plutôt qu’un problème de
lissage de masse nulle.

Le modèle existant de noyau causal peut conserver le préfixe cible et réalise
cette loi corrélée. Les modèles positionnels s’y plongent exactement, et un
théorème général de transport exige à la fois la concordance des probabilités
et la préservation des transitions d’état futures. Il s’agit de résultats
sémantiques d’expressivité. Ils ne prouvent ni l’acquisition, ni l’efficacité
computationnelle, ni la correspondance d’implémentation native, et n’imposent
aucune limitation de ce type aux mélanges ni à d’autres familles de modèles. Les
preuves de normalisation et de propriété du modèle positionnel natif restent
valides.

`check_expressiveness_export.py` vérifie des témoins séparants natifs figés.
Il rejoue des lignes d’entraînement complètes, des prévisions, des masses
ponctuelles exactes et l’événement de conditionnement déclaré. Il évalue
également un ancien programme de mise à jour pré-événement sur des ordres
d’issues opposés, en comparant les valeurs de VM résultantes, les banques
apprises complètes, les octets cibles renvoyés et les identités nominales
observées. Le rejeu utilise le plongement exact dans le contrat dépendant de
l’issue. Les identités enregistrées de source, de binaire et de journal lient
les données fournies ; des contrôles stricts rejettent les programmes, droits
de propriété et probabilités altérés. Il s’agit d’observations finies avec une
prémisse explicite de banque graine et de rappel, et non d’un rejeu du cycle de
vie causal plus récent ni d’une preuve d’exécution native arbitraire.

`FrozenTraining` sépare les paramètres conservés par une prévision de son chemin
causal évolutif et de son delta d’entraînement en attente. Le chemin peut
dépendre des bits cibles antérieurs ; l’évaluation lit toujours la banque de
paramètres d’origine. Les visites répétées d’une même cellule statistique
accumulent leur multiplicité complète. La ligne complète publie ce delta une
seule fois. Le découpage par blocs et les étapes d’évaluation refusées
préservent le résultat final, et une ligne partielle ne peut renvoyer une
banque achevée.

Cette distinction importe lorsque les clés présentent des alias. En partant
d’une cellule KT binaire vide, deux bits nuls ont une vraisemblance figée de
`1/4`. Mettre à jour cette cellule entre les bits produit au contraire `3/8` :
un contrat de prévision différent. Le modèle générique prouve l’égalité avec la
prévision figée déclarée sans exiger de clés distinctes, et conserve le
théorème de normalisation sur corps finis.

`StoppedProcess` étend la prédiction causale aux blocs complets avec un choix
STOP à chaque frontière. Une probabilité ponctuelle inclut son STOP final ; un
cylindre de préfixe l’omet. Chaque coupe finie de continuations possibles,
conjointement avec sa queue restante, égale ce même cylindre. L’interface
d’évaluation refuse les blocs partiels ou surdimensionnés. Une borne uniforme
de continuation fournit une queue géométrique et un seuil fini explicite pour
chaque tolérance d’erreur positive, prouvant qu’aucune masse ne demeure sur les
sorties infinies. Des probabilités d’arrêt positives à des préfixes individuels
ne fournissent pas à elles seules cette garantie.

`ContextualStop` instancie ce modèle avec des cellules KT STOP et BIT
distinctes. Un sélecteur total reçoit la nature de la décision et les bits bruts
déjà révélés dans l’ordre du plus récent au plus ancien. Il choisit un contexte
et une inversion optionnelle de l’issue ; l’évaluation lit une unique banque
figée tout au long de la ligne. Les issues canoniques d’entraînement préservent
l’inversion et chaque visite répétée de cellule, y compris le STOP final. Si
chaque compte STOP figé est au plus `C`, l’une ou l’autre issue possède une
probabilité d’au moins `1 / (4*C + 2)`, uniformément sur les préfixes. Cela
établit une terminaison propre sans exiger des clés de contexte distinctes. Les
comptes natifs à largeur fixe exigent une arithmétique plus large avant que leur
somme ne soit doublée.

Il s’agit de lois exactes du modèle. La correspondance exige toujours que le
sélecteur réel, l’ordre des bits sur le fil, l’arithmétique des compteurs, les
pauses conservées et la publication sur ligne complète concordent avec elles. Un
sélecteur indéfini constitue un refus, et l’épuisement des ressources conserve
le travail en attente ; ni l’un ni l’autre ne peut être réinterprété comme une
issue de probabilité nulle. Le modèle positionnel natif reste un contrat pris
en charge distinct.

L’adaptateur d’export contextuel figé vérifie chaque tentative native fournie
pour son jeu de tests de sélecteur déclaré : ordre brut de préfixe, contexte et
inversion sélectionnés, refus de travail, banques figées et en attente,
probabilités exactes ponctuelles et de référence, ainsi que l’étape distincte de
publication de ligne achevée. La comparaison de banques creuses couvre à la fois
les clés fournies et les clés attendues ; une comparaison vérifiée du support
prouve la concordance des comptes à chaque clé. Les visites répétées conservent
leur multiplicité complète.
`verification/external/lean/check_contextual_rows_export.py` lie le rejeu aux
identités figées de source et d’artefact. Cette vérification de projection finie
n’établit ni la totalité d’un sélecteur acquis arbitraire, ni le raffinement
Branch/Fold natif, ni le comportement de l’allocateur, ni la propriété de
pointeur.

`PartialPrediction` fournit un contrat distinct pour les sélecteurs partiels.
Chaque décision résolue possède une paire normalisée de poids ; les sélections
refusées et en attente conservent des issues explicites et leur masse entrante.
Une trace achevée réussie vaut exactement le produit de ses facteurs résolus.
Chaque coupe finie conserve la masse totale à travers les feuilles achevées,
refusées et en attente, tandis que la portion achevée vaut au plus un. Chaque
trace finie réussie apparaît dans toutes les coupes suffisamment profondes, de
sorte que la borne n’omet pas les succès difficiles.

Un produit défini sur un préfixe borne donc la masse des continuations finies
réussies. L’égalité exige des preuves supplémentaires de totalité et de queue
évanouissante. Une sélection indéfinie reste un refus typé, les pauses sur
ressource restent en attente, et l’épuisement de l’horizon de preuve préserve
la masse non résolue. L’interface STOP/BIT partielle utilise le même protocole de
blocs et admet le modèle arrêté total comme cas particulier. La correspondance
native et la totalité du sélecteur exigent toujours leurs propres preuves.

`OutcomeTransitions` donne à l’exécution en ligne et au rejeu d’historique un
même contrat de ligne achevée. La prédiction précède l’issue ; la même issue
capturée pilote à la fois la transition d’état et l’apprentissage. Une capture
issue d’une autre répartition conservée est refusée. Les anciennes mises à jour
s’y plongent en ignorant l’issue, ce qui prouve leur limite : des historiques
pré-événement égaux donnent des résultats de VM égaux quel que soit l’ordre des
issues. Le modèle se compose avec l’entraînement sur ligne figée et la garde de
publication nominale existante. Le décodage d’état et de banque demeure une
prémisse explicite.

Une implémentation doit conserver les issues réelles achevées indépendamment de
la sélection d’échantillons d’entraînement, préserver leur ordre et leur
propriété de répartition, et utiliser la même sémantique de mise à jour lors de
l’acquisition, de l’installation et de l’exécution en ligne. La comparaison
d’ancres seule n’établit pas d’où provient une capture physique. Ces modèles
spécifient les obligations de correspondance ; ils ne certifient pas chaque
chemin natif et ne remplacent pas le rejeu lié à la source.

`CausalJournal` sépare un événement physique achevé de la disponibilité de ses
octets cibles. La liaison vérifie un journal complet et l’ancre de révision
conservée exacte. La répartition clôt ce journal jusqu’à l’achèvement ; une
action étrangère ou une livraison non observée renvoie l’invocation conservée.
Une publication réussie préserve l’historique antérieur, remplit l’emplacement
réservé et conserve l’issue réelle. Une action connue sans octets de capteur peut
être enregistrée, tandis que sa cible reste indisponible. L’ancienne
confirmation ne transporte aucune issue et ne peut être traitée comme un rejeu
causal complet. La projection de capture concorde avec la sémantique cible
existante et ignore les octets de redémarrage. L’identité native d’ancre et
d’emplacement, la fidélité des rappels et le comportement interne du curseur
exigent des preuves de correspondance distinctes.

`check_physical_causal_export.py` vérifie les réservations physiques figées,
les échecs structurés d’action, les octets cibles exacts et les observations
complètes de publication du journal. Le rejeu vérifie chaque conjonction
exportée de la garde de propriété, la fraîcheur de l’emplacement réservé, les
refus conservés, l’ordre indépendant d’achèvement et la préservation des
anciennes entrées. Les rapports distinguent `captured_publications`, qui
conservent les issues achevées, de `legacy_publications`, qui enregistrent les
événements sans issues. La préparation est vérifiée pour la continuité de
l’étage externe, l’inchangement de la propriété publiée et les bornes de budget
de travail. Les comparaisons de pointeurs et de racines natives restent des
observations d’exécution fournies ; les curseurs internes d’arbre, le
comportement de l’allocateur et la vérité de l’adaptateur physique se situent en
dehors de cette preuve.

`CausalObservation` relie le contrat de ligne achevée à un rappel scalaire
natif déclaré : décoder l’issue exacte de huit octets en ordre petit-boutiste,
l’ajouter aux entrées pré-événement conservées et préserver leur identifiant
d’interface. Les largeurs erronées et octets hors plage sont refusés. La
lecture utilise toujours la requête pré-issue ; la mise à jour exécute le
programme acquis exporté sur les entrées complétées.

`AcquiredCausalObservation` étend ce contrat aux événements structurés,
requêtes, traces et octets exacts d’issue. Les deux adaptateurs utilisent la même
loi de complétion d’entrée : ajouter une valeur décodée tout en préservant
l’interface et l’ensemble du préfixe d’entrée. Le décodeur d’octets dispose
d’un aller-retour prouvé et ne peut créer d’alias entre des représentations
filaires acceptées distinctes. L’admission de ligne du récepteur compare la
source, la requête et le contexte complets pré-événement, y compris les données
sensorielles, la pose et l’action. Une vérification distincte du journal exige
la même entrée pré-événement et la représentation filaire complète de l’issue.
Il s’agit de lois du modèle ; l’adaptateur natif doit toujours fournir les
lignes comparées et les observations de publication pour établir la
correspondance d’implémentation.

`check_causal_snapshot.py` rejoue les historiques exportés complets, y compris
les observations avant chaque lecture évaluée, et vérifie l’installation par
rapport à l’historique conservé. Les banques d’entraînement et d’évaluation sur
données fraîches, les branches d’ordre d’issue, les entrées de mise à jour
complétées, les lectures finales, les prévisions et la publication nominale
sont vérifiés conjointement. Des contrôles stricts rejettent les historiques,
états, entrées d’issue, valeurs de banque falsifiés et révisions réutilisées. Les
identités source et de reçu natif sont conservées avec l’export figé. Cela
établit la correspondance pour les instantanés exportés. La fidélité de capture
native, l’autorité du journal physique, l’identité de pointeur d’interface,
l’acceptation d’acquisition et les continuations internes de VM demeurent hors
de cette preuve ; la sémantique du rappel scalaire et l’association entre
l’export et le programme sont des prémisses explicites.

La sérialisation typée sans perte est une obligation distincte. L’aller-retour
de son décodeur prouve l’injectivité, et le réencodage identifie l’image
canonique, en excluant les alias acceptés. Restreindre les probabilités filaires
à cette image donne une masse totale d’au plus un. Elle est normalisée à une
longueur choisie exactement lorsque la masse omise est nulle ; le XOR ne lève
pas cette condition. Ces modèles exécutables établissent la comptabilité de
masse, sans établir une représentation apprise, une correspondance de
calculateur de score natif, une dominance du modèle nul ou une borne
statistique à horizon infini.

### Maximum KT à effectifs fixes {#fixed-count-kt-maximum}

Les certificats de preuve natifs établissent le maximum KT exact lorsque
l’histogramme complet par issue est fixé. Pour une taille d’alphabet déclarée
`K > 0`, définissons `R(a,n) = product(i < n, a + 2*i)`. Une cellule ayant les
effectifs `n_y` possède une vraisemblance `product_y R(1,n_y) / R(K,sum_y n_y)`.
Parmi toutes les partitions finies préservant chaque effectif d’issue, le
maximum vaut `product_y (R(1,n_y) / R(K,n_y))`.

La preuve construit une partition atteignant cette valeur : une cellule pure par
issue, y compris pour les coordonnées d’effectif nul. Elle dérive la positivité,
la scission, la fusion, la préservation de l’histogramme complet, la suppression
de cellule nulle et la division par la vraisemblance empirique fixée du parent.
Une loi distincte de plage de facteurs relie le parcours groupé des compteurs
partant de zéro au même produit montant. Des effectifs totaux égaux ou le
nombre d’issues observées ne peuvent remplacer l’histogramme complet ni
l’alphabet déclaré.

Les [certificats arithmétiques constructifs](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
utilisent l’induction et l’élimination de l’identité. Les deux algorithmes de
vérification natifs contrôlent leurs termes de preuve ; le rejeu indépendant en
Lean vérifie les termes exacts avec des listes d’axiomes vides. Le producteur
partage les lemmes vérifiés via des applications ordinaires et des produits
équilibrés, évitant toute expansion répétée sans élargir le noyau de confiance.
Il s’agit de certificats portables, et non de tactiques supplémentaires du
langage source.

Le [rejeu du calculateur de score figé](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
reconstruit les effectifs à partir des coordonnées ordonnées de contexte, de
cellule et d’issue, puis vérifie en Lean les fractions exactes KT et de
vraisemblance du parent ainsi que l’enveloppe. Les comparaisons de fractions
exigent des numérateurs et dénominateurs positifs. Le rejeu lie les identités
de l’export, du modèle capturé, du producteur et du vérificateur, et exige une
liste de candidats fixée de manière indépendante. Il s’agit d’une correspondance
finie d’export ; la traduction Rust, les lois génériques `Clone`/`Ord`, la
correction de l’implémentation `BigUint` et la propriété physique restent des
obligations distinctes. La borne est diagnostique : elle n’autorise ni un
prédicteur, ni l’admission, ni l’élagage, ni la réévaluation tarifaire.

### Capacité aveugle aux résultats {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` prouve une borne supérieure fine
sur la vraisemblance KT enfant divisée par le maximum de vraisemblance
empirique du parent. Pour une taille d’alphabet positive fixée `K` et `n`
observations, posons `q = n / K` et `r = n % K`, en division entière. Avec la
factorielle montante `(a)_m` et `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, la borne
est `G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, avec `0^0 = 1`. La preuve couvre
toute partition finie de raffinement de largeur `K` et construit une partition
atteignant l’égalité : des totaux d’étiquettes équilibrés scindés en enfants à
étiquette pure. Les contextes vides contribuent un ; les bornes se multiplient
d’un contexte à l’autre.

`VerumExternalReplay/CapacityRecurrence.lean` prouve la mise à jour exacte à
une observation, y compris le passage de quotient. La borne n’est pas monotone
en fonction du nombre d’échantillons : par exemple, `G(8,1) = 1/8` mais
`G(8,2) = 1/16`. Elle peut écarter un seuil à un préfixe particulier ; elle ne
peut justifier d’écarter définitivement un candidat ni d’en accepter un sans son
score exact. Un contexte singleton possède une capacité `1/K`, de sorte que le
raffinement de contextes d’état exact uniques ne peut à lui seul fournir une
généralisation prédictive partagée sur des états non vus.

Ces preuves d’arithmétique rationnelle utilisent les axiomes standard de Lean
`propext`, `Classical.choice` et `Quot.sound`. Elles établissent un maximum
algébrique fini, et non une borne d’erreur statistique, une exécution native ou
la correction de la comptabilisation des ressources. Le vérificateur fini de
rejeu natif conserve sa propre politique d’axiomes plus étroite.

Pour une vraisemblance parent positive et un `alpha*q` positif, la comparaison
exacte `Q / Pmax > 1 / (alpha*q)` équivaut à `alpha*q*Q > Pmax`. Ici `q` est
la masse allouée de programme et de regard. La comparaison distincte de
préférence de code `q*Qchild > QparentPredictive` n’établit pas une borne de
faux positifs sous toutes les hypothèses nulles.

`VerumExternalReplay/FiniteAdmission.lean` prouve une borne d’erreur finie
conditionnelle sur un espace d’issues commun dont les atomes sont des chemins
d’expérience complets. Si la masse prédictive somme à au plus un et que le
maximum de vraisemblance du parent domine point par point la vraie probabilité
nulle, la probabilité de rejet d’un test est au plus `alpha*q`. L’union sur une
famille finie payée vaut au plus `alpha*sum(q)`, donc au plus `alpha` lorsque
les allocations somment à au plus un. Des événements de rejet qui se
chevauchent n’exigent aucune hypothèse d’indépendance. Une sélection dépendant
des données n’est couverte que lorsque son rejet implique le rejet de l’un de
ces mêmes tests payés. Chaque entrée répétée est facturée ; un nouveau nom ou
regard n’est pas gratuit. Utilisez `0 < alpha < 1` pour un niveau d’erreur non
trivial.

`VerumExternalReplay/FiniteRisk.lean` étend ce fondement aux premiers
franchissements à des horizons finis arbitraires. Une masse prédictive positive
ou nulle s’écoule de chaque historique vers son ensemble complet d’issues
suivantes possibles sans augmenter. Les historiques de premier franchissement
forment une coupe : les descendants d’un franchissement antérieur ne sont pas
comptés à nouveau. Le modèle prouve que leur masse égale l’événement de chemin
complet sous un flux nul conservatif. Si la masse nulle est bornée par une
enveloppe `D`, alors le franchissement `D <= alpha*q*Q` a une masse
d’événement d’au plus `alpha*q`. Cette comparaison n’utilise aucune division et
reste définie sur les historiques de masse nulle ; le rapport lui-même n’a pas
à être une surmartingale. Une famille finie et prédéclarée d’allocation totale
d’au plus un présente un risque d’union d’au plus `alpha`, y compris pour des
événements qui se chevauchent.

La publication différée est couverte lorsque chaque chemin publié conserve un
franchissement de seuil antérieur authentique issu de cette même expérience.
L’événement de chemin sélectionné est alors un sous-ensemble de l’événement de
franchissement, de sorte que sa probabilité obéit à la même borne. La sélection
peut dépendre de l’historique fini complet ; elle n’a pas à publier le
franchissement le plus précoce. Cela n’autorise ni un nouveau prédicteur, ni
une frontière d’expérience rétrospective, ni une allocation modifiée, ni un reçu
de franchissement inventé. Une implémentation doit préserver la propriété et le
préfixe causal qui relient la publication à son franchissement d’origine.

Le théorème exige des branches d’issues complètes, une masse prédictive causale
et une domination nulle point par point. Il n’infère pas ces propriétés à
partir d’une trace native réussie. La sémantique de probabilité à horizon
infini, les déclarations adaptatives, la propriété conservée des lignes et le
calcul exact de vraisemblance de l’implémentation exigent leurs propres preuves
de correspondance.

Il s’agit de garanties conditionnelles explicites. La preuve ne dérive pas à
partir des effectifs la domination de vraisemblance nulle, la sélection causale
de contexte ni un protocole valide d’entraînement figé et d’évaluation. Le
prédicteur de chaque test doit posséder une masse totale d’au plus un sur le
même espace d’échantillonnage complet ; un score marginal ou de préfixe seul ne
fournit pas cette prémisse. L’arrêt à horizon infini, les mises à jour natives
de comptes, les identités d’alphabet, le calcul de vraisemblance et les
décisions réelles d’admission exigent encore des preuves distinctes.

La formation de chemin dépendant nommé vérifie la preuve du chemin de base, le
porteur de la famille et les deux fibres aux extrémités. La réduction homogène
exige une véritable preuve de réflexivité ; des extrémités de boucle égales
seules sont insuffisantes. Voir
[réductions cubiques](/fr/docs/verification/cubical-hott#computational-univalence)
pour les frontières du vérificateur environnant et des prouveurs externes.

Le transport de chemin ordinaire vérifie la valeur source par rapport au type
gauche du chemin et renvoie son type droit. Seule une preuve réflexive se
calcule vers la valeur source. Le transport cubique généralisé avec une face de
régularité n’est pas pris en charge par ce terme nommé.

Les termes nommés bruts `CoreTerm::HComp` et `CoreTerm::Glue` sont refusés
(`UnsupportedCubical`) car la liaison générale de dimensions, les éléments
partiels arbitraires et les équivalences de recollement dépendantes arbitraires
se situent en dehors du vérificateur de noyau nommé. Leur syntaxe brute ne peut
autoriser des réductions de face. Séparément,
`crates/verum_kernel/src/total_glue.rs` fournit des règles dérivées de
recollement strict (`GlueIndex`, `TotalGlue`, `GlueEquivalence`, `GlueCover`,
`PartialGlue`) pour les isomorphismes stricts sur le fragment borné
`Pi`/`Sigma`/`Path` sur une face impliquée ou un recouvrement partiel fini, en
rejouant les projections ainsi que les substitutions d’intervalles ou de termes
à travers les jugements ordinaires du noyau ; ces règles dérivées n’attribuent
ni règles de typage ni règles de réduction aux termes `CoreTerm::Glue`
arbitraires ou aux équivalences dépendantes générales. L’algèbre canonique
partagée des faces (`cofibration.rs`) et son abaissement d’analyseur à portée,
conjointement avec l’algèbre d’intervalles de De Morgan (`interval.rs`) et la
portée explicite des dimensions dans `Context`, ne remplacent pas la
composition de Kan générale. L’élimination inductive supérieure est refusée car
la preuve de cohérence des chemins n’est pas vérifiée.

La correction logique complète du calcul nommé et la couverture bout-en-bout
complète des preuves de surface n’ont pas été établies. L’export externe de
preuves demeure soumis aux restrictions décrites dans
[export de preuves](/fr/docs/verification/proof-export).

## Voir aussi {#see-also}

- **[Intégration SMT](/fr/docs/architecture/smt-integration)** — le sous-système
  SMT environnant (adaptateurs de solveurs, tactiques de recherche de preuves).
- **[Vérification → vérification graduelle](/fr/docs/verification/gradual-verification)**
  — modèle destiné aux utilisateurs, attribut `@framework(...)`, audit de la
  frontière de confiance.
- **[Vérification → routage SMT](/fr/docs/verification/smt-routing)** —
  politique de sélection des solveurs.
- **[stdlib de preuve → PCC](/fr/docs/stdlib/proof#proof-carrying-code-pcc-vr)**
  — format des certificats.
