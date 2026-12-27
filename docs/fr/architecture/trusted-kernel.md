---
sidebar_position: 9
title: Frontières de confiance du noyau
description: "Le double vérificateur autonome verum_proof (verum-native/1), la frontière hors processus verum_source_proof, l’infrastructure plus large CoreTerm de verum_kernel, ainsi que les garanties exactes du rejeu de certificats, des attestations de solveur et des registres d’audit."
locale: "fr"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/fr/docs/architecture/trusted-kernel"
---

# Frontières de confiance du noyau {#kernel-trust-boundaries}

Verum sépare la construction de preuve de la vérification de preuve. La frontière est
un contrat exécutable : un vérificateur donné accepte un terme donné
à un type donné. Trois crates distincts forment la pile de vérification —
`verum_proof`, `verum_source_proof` et `verum_kernel` — et le seul fait de nommer
un crate n’identifie pas quel contrat de confiance a été exercé.

L’objectif architectural est un langage système dans lequel les preuves, les programmes
exécutables et les hypothèses explicites restent reliés. Une connexion fiable
exige de distinguer les surfaces suivantes.

| Surface | Crate | Entrée et autorité | Ce que l’acceptation établit |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | `Judgment` JSON strict (`profile`, `statement`, `certificate`), vérifié par **les deux** vérificateurs `proof_checker` (substitution + WHNF) et `proof_checker_nbe` (NbE) | Les deux algorithmes acceptent le `Term` clos à `statement == claimed_type` sous le fondement sélectionné (`Intensional` ou `FunctionExtensionality` sur option) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | Même jugement `verum-native/1` dans un processus enfant isolé avec plafonds `setrlimit` du système d’exploitation et supervision par horloge murale | Même verdict du double vérificateur, plus un `WorkerReceipt` vérifié isolant les entrées non fiables du processus hôte |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | `SourceRequest` stricte (`verum-source-pi-id/1` ou `verum-source-finite/1`), analysée via `verum_fast_parser` et élaborée en un jugement `verum-native/1` dans un travailleur isolé | Les octets sources UTF-8 exacts et les intervalles correspondent aux liaisons SHA-256, le décodage borné applique les budgets d’enveloppe JSON et `AdmissionLimits`, et le jugement élaboré passe `verum_proof` ; ne certifie **pas** l’abaissement du compilateur ni l’exécution native |
| `proof_checker::Certificate::verify` & `proof_checker_nbe::verify_certificate` | `verum_proof` (réexporté par `verum_kernel`) | `Term` clos et `claimed_type` | Vérification directe par algorithme unique portant sur les fonctions dépendantes, les paires, les types d’identité, les types de données du premier ordre/indexés et les définitions locales |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | `CoreTerm` nommé plus large, contexte et registres d’axiomes/inductifs | Acceptation selon les règles de cette API et les hypothèses enregistrées |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | Enveloppe `SmtCertificate` et hachage d’obligation attendu | Vérifications de l’enveloppe et association de l’objectif, suivies d’un refus explicite (`KernelError::UnsupportedSmtCertificate`) tant qu’une reconstruction vérifiée règle par règle n’est pas disponible |
| Registres d’audit & `VerificationVerdict::StructuralOnly` | `verum_kernel` | Manifestes de règles, citations et exigences déclarées | Inspection structurelle et enregistrements de provenance (`StructuralOnly`), distincts du rejeu de théorème `Discharged` |

Sources :
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Démarrage rapide {#quick-start}

Exécutez un théorème arithmétique clos vérifié sans axiomes externes en parallèle de son `main` exécutable :

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Où se situe le noyau {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Déclaration source Verum"] --> SP["verum_source_proof<br/>(travailleur isolé : pi-id/1 ou finite/1)"]
    SP --> C["Judgment verum-native/1 clos"]
    P["Producteur direct de certificats"] --> C
    C --> ADM["verum_proof::admission<br/>(décodage strict + bornes structurelles)"]
    ADM --> A["proof_checker (substitution + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(les deux doivent concorder)"]
    B --> V
    S["Résultat du solveur SMT + SmtCertificate"] --> R["Vérifications d’enveloppe et de hachage verum_kernel"]
    R --> W["Refusé : UnsupportedSmtCertificate"]
    F["Déclarations de cadre et manifestes"] --> T["VerificationVerdict::StructuralOnly"]
```

Pour la voie du certificat minimal, la recherche par tactiques et l’élaboration
n’ont pas besoin d’être dignes de confiance pour produire des termes bien typés : le résultat est revérifié.
Toutefois, vérifier un terme n’établit pas que son type revendiqué est bien
l’énoncé voulu par l’utilisateur. Lier les énoncés sources, les définitions importées
et les certificats relève d’une obligation distincte du producteur et du consommateur.

La passerelle entre l’AST et l’objectif minimal refuse explicitement les paramètres de théorème et
les clauses `requires`, les contrats de fonction source et les types de raffinement source.
Ces voies renvoient `UnsupportedExpression` avant même de construire un objectif
du noyau. Les entrées formelles explicites `VerificationGoal` restent une API distincte. Voir la [frontière de la source vers l’objectif](../verification/knowledge-systems.md#source-to-goal-boundary)
pour le fragment accepté et les résultats de refus.

## `verum_proof` et le double vérificateur `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) est le crate autonome et portable
de vérification de termes de preuve ; `verum_kernel::proof_checker` et
`verum_kernel::proof_checker_nbe` sont de minces réexports de ses modules.

Le point d’entrée d’admission `verum_proof::admission::replay` applique un pipeline
strict en plusieurs étapes pour le profil **`verum-native/1`** (intensionnel ; le
vérificateur peut également activer explicitement `verum-native-funext/1` pour
l’extensionalité fonctionnelle, et les artefacts soumis ne peuvent pas renforcer silencieusement le
profil sélectionné) :

1. **Décodage strict et bornes structurelles (`AdmissionLimits`)** : impose un
   nombre maximal d’octets en entrée, une profondeur itérative d’imbrication des conteneurs JSON, un nombre de nœuds
   et une profondeur de terme sans débordement récursif lors de la désérialisation ; rejette les champs
   JSON inconnus ou dupliqués.
2. **Liaison de portée et d’énoncé** : vérifie que toutes les variables de de Bruijn sont
   closes dans leurs lieurs et que `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Double vérification indépendante des termes** : exécute **à la fois** le vérificateur par
   substitution/WHNF (`Certificate::verify_with_foundation`) et le vérificateur par normalisation par évaluation
   (`proof_checker_nbe::verify_certificate_with_foundation`). Les deux
   doivent réussir pour obtenir `ReplayOutcome::Accepted`.
4. **Résultats opérationnels typés et identité du vérificateur** : chaque échec correspond à
   un `ReplayOutcome` explicite (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`) afin que le carburant de normalisation ou les limites
   structurelles ne se déguisent jamais en rejet sémantique. Chaque `Report` porte un
   condensat BLAKE3 `checker_identity()` couvrant la politique d’admission, le profil
   et les sources du vérificateur.

Pour les entrées non fiables, `verum_proof::process` (et le binaire `verum-proof`)
exécute le rejeu dans un processus enfant isolé soumis aux plafonds `setrlimit` du système d’exploitation
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0`, et
`RLIMIT_AS` sur les systèmes Unix autres que macOS) ainsi qu’à une supervision par horloge murale du parent, en vérifiant
le `WorkerReceipt` renvoyé avant d’accepter le verdict.

## Frontière source hors processus `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` fournit une élaboration opt-in sur source exacte au-dessus
du parseur de production (`verum_fast_parser`) et de `verum_proof` :

- **Deux profils explicites** : `verum-source-pi-id/1` élabore une déclaration
  de premier niveau sélectionnée `theorem`, `lemma` ou `corollary` (y compris
  les produits dépendants écrits avec `forall` ou les hypothèses de lois
  dépendantes de rang 2 uniquement sur méta-paramètres `fn<i: meta X>() -> E(...)`
  instanciées par application explicite d’un terme `law(j)`, tout en refusant les
  déclarations dotées d’attributs nécessitant une sémantique explicite) ;
  `verum-source-finite/1` vérifie les contrats d’un fragment source fini total.
- **Liaison exacte à la source** : chaque `SourceReport` lie le condensat SHA-256
  de l’intégralité des octets sources, l’intervalle UTF-8 exact de la déclaration, l’identité de
  l’élaborateur ainsi que le `Report` et le `Judgment` `verum-native/1` embarqués
  (`SourceOutcome` : `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Isolation hors processus et décodage borné des rapports** : les requêtes
  sources non fiables s’exécutent dans un processus travailleur borné
  (`WORKER_LIMITS`, binaire `verum-source-replay`) plutôt qu’en interne dans un
  serveur ou un IDE. Les appelants décodent et valident la sortie du travailleur
  via `SourceReport::decode_for(&bytes, &request)` (ou `SourceReport::decode_bounded`
  + `validate_for`), qui effectue une vérification itérative d’enveloppe JSON en
  espace de pile `O(1)` (`REPORT_JSON_NESTING_LIMIT`) et applique les bornes
  structurelles d’`AdmissionLimits` — prenant en charge des rapports de preuve
  valides dépassant 128 conteneurs JSON sur des piles ordinaires — avant de
  vérifier le profil, la déclaration, les hachages source/intervalle, l’identité
  de l’élaborateur et la cohérence du vérificateur natif.
- **Limite de portée** : aucun des deux profils sources ne certifie l’abaissement du compilateur,
  l’exécution en bytecode ou la génération de code natif.

Pour un graphe de preuves Pi/Id, `verum-source-replay --modules-review` propose un objectif à examiner. Conservez l’objectif approuvé séparément des données d’entrée. `verum-source-replay --modules-replay approved.json` compare tout le graphe des imports à cet objectif et transmet chaque jugement clos à `verum-proof` dans le même répertoire. La proposition seule ne valide aucun théorème.

## Le calcul CoreTerm {#the-coreterm-calculus}

Deux langages de termes jouent des rôles distincts :

- **`proof_checker::Term`** utilise des indices de de Bruijn, des expressions de niveau
  d’univers, des fonctions et paires dépendantes, des types d’identité, la réflexivité
  et un éliminateur de transport indexé par les extrémités. Il comporte également des
  déclarations complètes de types de données du premier ordre avec champs et indices dépendants, constructeurs
  possédés, induction indexée et définitions locales vérifiées. Il ne possède aucun constructeur arbitraire `Axiom`, SMT, de raffinement ou cubique.
- **`term::CoreTerm`** est la représentation plus large à lieurs nommés utilisée par
  l’infrastructure d’élaboration et de vérification. Il représente aussi les
  raffinements, opérations cubiques, quotients, types inductifs, modalités et
  axiomes enregistrés. La présence d’un constructeur ne prouve pas que chaque
  usage en langage de surface s’abaisse vers le langage de certificat minimal.

Voir la [référence des règles de termes de preuve](../verification/trusted-kernel.md)
pour le fragment accepté. Les consommateurs doivent nommer le calcul utilisé par un artefact
stocké ; les deux ne peuvent pas être interchangés en modifiant une étiquette de format.

## Règles de typage {#typing-rules}

Le vérificateur de certificat minimal part d’un contexte vide. Il valide
le type revendiqué, infère le type du terme de preuve, puis vérifie la conversion.
Les niveaux d’univers et les substitutions dépendantes font partie de cette vérification.
Un jugement accepté en contexte ouvert est conditionnel à ce contexte ; ce n’est
pas un théorème clos tant que ses hypothèses ne sont pas déchargées ou abstraites.

La fonction nommée `verify_full` reçoit un registre d’axiomes ; `verify_with_inductives`
reçoit en outre un registre d’inductifs. Leurs frontières de confiance incluent les
déclarations vérifiées et les hypothèses explicites utilisées par ces voies. Un audit de registre réussi ne remplace pas
la vérification d’une preuve particulière vis-à-vis de son énoncé complet.

Pour `CoreTerm::Refine` nommé, la formation exige un type de base dans un univers
et un prédicat ouvert de type `Prop` dans le contexte étendu par le lieur du
type de raffinement. Le vérificateur normalise le type de prédicat inféré et impose indépendamment
la restriction de profondeur. Un booléen ordinaire, une valeur de donnée, un type ou la preuve
d’une autre proposition ne peut pas remplacer la proposition elle-même. Un prédicat source
booléen nécessite une réflexion vérifiée vers une proposition avant cette frontière.
La formation établit que le raffinement est un type ; elle ne fournit aucun habitant
et ne prouve aucune instance de son prédicat. Cette règle n’étend pas le calcul
de certificat portable distinct avec un constructeur de raffinement.

## La fonction substitute {#the-substitute-function}

Le vérificateur minimal met en œuvre l’évitement de capture par décalage et
substitution de de Bruijn. L’implémentation plus large `CoreTerm` utilise
des lieurs nommés et la génération de noms frais. Les algorithmes opèrent sur
des supports différents et sont testés séparément.

Un test de substitution peut détecter un défaut concret d’implémentation. Un théorème
métathéorique complet de préservation relierait en plus toutes les entrées,
contextes et réductions admissibles. Ce sont des formes de preuve distinctes.

## Égalité définitionnelle {#definitional-equality}

La conversion dépend du vérificateur choisi et de l’environnement dont il
dispose. Le normaliseur plus large peut déplier les définitions transparentes du registre
lorsqu’on lui fournit leur registre ; un axiome opaque reste opaque. Ainsi,
l’ajout d’un registre peut rendre possibles des égalités qu’un appel sans registre ne peut pas
établir. Le partage de code de normalisation ne rend pas les points d’entrée
interchangeables.

Un vérificateur borné peut échouer à achever une conversion. Les consommateurs doivent conserver
ce résultat de ressource plutôt que d’inférer que la proposition est fausse.
Le [profil du système de connaissances](../verification/knowledge-systems.md)
spécifie comment préserver cette distinction dans les preuves de vérification stockées.

## `AxiomRegistry` {#axiomregistry}

Le registre consigne les déclarations nommées, les types déclarés et l’attribution
de cadre. Les définitions transparentes et les hypothèses opaques ont des rôles
différents : une définition a un corps à vérifier ; un postulat étend ce qui peut être
supposé. Une référence bibliographique décrit la provenance d’une hypothèse,
non un terme de preuve établissant cette hypothèse.

La classification par profil de fondement peut mettre au jour des incompatibilités déclarées
et des citations non résolues. Elle ne prouve pas la cohérence relative et ne
construit pas d’interprétation fidèle entre des fondements arbitraires.

## Le certificat SMT {#the-smt-certificate}

`SmtCertificate` transporte une version d’enveloppe, une identité de backend, des octets de trace,
un hachage d’obligation et des métadonnées de diagnostic. Le noyau exécutable valide
l’enveloppe avant de signaler `UnsupportedSmtCertificate` : une sortie opaque de solveur
n’a pas de reconstruction vérifiée et ne peut produire ni témoin d’axiome ni preuve.
Les enveloppes mal formées conservent leurs erreurs de validation spécifiques.

`replay_smt_cert_with_obligation` compare en outre le hachage attendu fourni
avant de refuser les éléments non pris en charge. Cela détecte une enveloppe destinée à une
autre obligation ; un hachage concordant n’est ni une preuve ni une autorisation
d’admettre le résultat du solveur. Le hachage attendu doit provenir de l’objectif consommateur,
et non du certificat lui-même.

L’admission exige une reconstruction vérifiée règle par règle ou une procédure de décision
vérifiée appliquée à l’obligation exacte. Les diagnostics et traces de solveur restent
des éléments utiles pour l’investigation, mais ne sont pas des dérivations `.vproof` minimales.
L’inventaire abstrait des règles enregistre `K_Smt` comme `Unsupported` et l’exclut
des règles d’inférence exportées et des agrégats de théorèmes. Dans `verum_kernel::verdict`,
les inspections structurelles, les audits de manifeste et les vérifications de citations renvoient
`VerificationVerdict::StructuralOnly` — explicitement distinct de
`VerificationVerdict::Discharged` — afin que des observations diagnostiques ne confèrent jamais
l’autorité de décharge d’un théorème.

## Énumération de la TCB {#tcb-enumeration}

Pour un certificat minimal clos, la frontière d’exécution inclut le
vérificateur choisi, le décodeur de certificat, la chaîne d’outils/l’environnement d’exécution hôte et la machine.
La frontière de signification inclut en outre la correspondance entre
`claimed_type` et l’énoncé voulu par l’utilisateur.

Les voies plus larges ajoutent leurs propres hypothèses : registres, attestations de solveur,
hypothèses de preuve étrangères ou sémantique de compilation. Gardez ces dépendances
attachées au résultat. L’auto-hébergement change le langage d’implémentation ;
il ne supprime pas en soi la confiance envers le compilateur et n’établit pas la cohérence.

`KernelV0Kernel` appelle le vérificateur direct de certificat avant d’inspecter
son manifeste d’amorçage et les exigences métathéoriques déclarées. Il ajoute donc
des contrôles de politique, plutôt qu’un troisième algorithme indépendant de vérification de termes.
Voir [vérification différentielle](../verification/two-kernel-architecture.md).

## Couverture de tests {#test-coverage}

Exécuter depuis un dépôt de travail du langage Verum :

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Les commandes d’audit utilisent le binaire `verum` présent dans le chemin sélectionné. Enregistrez son
identité et conservez des témoins positifs et de rejet avec le rapport. Une suite qui réussit
fournit des preuves pour les cas exercés ; un manifeste propre ou la concordance
entre vérificateurs n’est pas une preuve de la correction de l’implémentation complète.

## Voir aussi {#see-also}

- [Profil de vérification du système de connaissances](../verification/knowledge-systems.md)
  — vérifications reproductibles et contrat d’intégration Noesis.
- [Vérificateur de termes de preuve de confiance](../verification/trusted-kernel.md)
  — règles, langage de certificats et limites.
- [Vérification par prouveur externe](./external-prover-verification.md)
  — ce qu’établit l’acceptation par un outil étranger.
- [Pipeline de vérification](./verification-pipeline.md)
  — intégration côté compilateur.
