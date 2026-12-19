---
sidebar_position: 9
title: Frontières de confiance du noyau
description: "Le vérificateur de termes de preuve, l’infrastructure CoreTerm élargie, et les garanties exactes du rejeu de certificats, des attestations de solveurs et des registres d’audit."
locale: "fr"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "0c211b3592854380"
slug: "/fr/docs/architecture/trusted-kernel"
---

# Frontières de confiance du noyau {#kernel-trust-boundaries}

Verum sépare la construction de preuve de la vérification de preuve. La
frontière est un contrat exécutable : un vérificateur donné accepte un terme
donné à un type donné. Le nom `verum_kernel` seul n’identifie pas ce contrat ;
la crate contient à la fois le petit calcul de termes de preuve et un ensemble
plus large de mécanismes de vérification et d’audit.

L’objectif architectural est un langage système dans lequel les preuves, les
programmes exécutables et les hypothèses explicites restent reliés. Une
liaison fiable exige de distinguer les surfaces suivantes.

| Surface | Entrée et autorité | Ce que l’acceptation établit |
|---|---|---|
| `proof_checker::Certificate::verify` | `Term` clos et `claimed_type` | La paire satisfait les règles implémentées de fonctions dépendantes, paires, identité et induction ordinaire |
| `proof_checker_nbe::verify_certificate` | Le même langage de certificats | Un second algorithme de vérification rend son verdict sur la même paire |
| `infer` / `verify_full` | `CoreTerm` élargi, contexte et registres | Acceptation selon les règles de cette API et les hypothèses enregistrées |
| `replay_smt_cert_with_obligation` | Enveloppe SMT et condensat d’obligation attendu | Contrôles d’enveloppe et association au but, suivis d’un refus explicite tant qu’une reconstruction vérifiée n’est pas disponible |
| Registres d’audit | Manifestes de règles, citations et prérequis déclarés | Dépendances enregistrées et contrôles de politique, avec leur couverture déclarée |

Sources : [`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs),
[`infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Où se situe le noyau {#where-the-kernel-sits}

```mermaid
flowchart LR
    P["Construction de preuve"] --> C["Terme .vproof clos + type revendiqué"]
    C --> A["Vérificateur direct de termes de preuve"]
    C --> B["Vérificateur comparatif NbE"]
    A --> V["Verdict de terme typé"]
    B --> D["Audit différentiel"]
    A --> D
    S["Résultat du solveur + enveloppe"] --> R["Vérifications d’enveloppe et d’obligation"]
    R --> W["Refusé : aucune reconstruction de preuve vérifiée"]
    F["Déclarations de cadre"] --> T["Inventaire des hypothèses et fondements"]
```

Pour la voie des certificats minimaux, il n’est pas nécessaire de faire
confiance à la recherche par tactiques ni à l’élaboration pour produire des
termes bien typés : le résultat est vérifié à nouveau. Toutefois, vérifier un
terme n’établit pas que son type revendiqué corresponde à l’énoncé voulu par
l’utilisateur. Relier les énoncés source, les définitions importées et les
certificats constitue une obligation distincte du producteur et du
consommateur.

La passerelle AST-vers-but-minimal refuse explicitement les paramètres de
théorème et les clauses `requires`, les contrats de fonction source et les
types de raffinement source. Ces voies renvoient `UnsupportedExpression` avant
de construire un but du noyau. Les entrées formelles explicites
`VerificationGoal` restent une API distincte. Voir la
[frontière source-vers-but](../verification/knowledge-systems.md#source-to-goal-boundary)
pour le fragment accepté et les résultats de refus.

## Le calcul CoreTerm {#the-coreterm-calculus}

Deux langages de termes ont des rôles distincts :

- **`proof_checker::Term`** utilise des indices de de Bruijn, des expressions
  de niveaux d’univers, des fonctions et paires dépendantes, des types
  d’identité, la réflexivité et un éliminateur de transport indexé par les
  extrémités. Il porte aussi des déclarations complètes de types de données du
  premier ordre avec champs et indices dépendants, constructeurs propres,
  induction indexée et définitions locales vérifiées. Il ne comporte aucun
  constructeur arbitraire `Axiom`, SMT, de raffinement ou cubique.
- **`term::CoreTerm`** est la représentation plus large à lieurs nommés
  utilisée par l’infrastructure d’élaboration et de vérification. Elle
  représente aussi les raffinements, les opérations cubiques, les quotients,
  les inductifs, les modalités et les axiomes enregistrés. La présence d’un
  constructeur ne prouve pas que chaque usage du langage de surface s’abaisse
  vers le langage minimal de certificats.

Voir la [référence des règles de termes de preuve](../verification/trusted-kernel.md)
pour le fragment accepté. Les consommateurs doivent nommer le calcul utilisé
par un artefact stocké ; les deux ne sont pas interchangeables par simple
changement d’étiquette de format.

## Règles de typage {#typing-rules}

Le vérificateur minimal de certificats démarre dans un contexte vide. Il
valide le type revendiqué, infère le type du terme de preuve, puis vérifie la
conversion. Les niveaux d’univers et les substitutions dépendantes font partie
de ce contrôle. Un jugement accepté en contexte ouvert est conditionnel à ce
contexte ; il ne constitue pas un théorème clos tant que ses hypothèses ne sont
pas déchargées ou abstraites.

La fonction nommée `verify_full` reçoit un registre d’axiomes ;
`verify_with_inductives` reçoit également un registre d’inductifs. Leurs
frontières de confiance incluent les déclarations vérifiées et les hypothèses
explicites utilisées par ces voies. Un audit réussi du registre ne remplace
pas la vérification d’une preuve particulière vis-à-vis de son énoncé complet.

Pour `CoreTerm::Refine` nommé, la formation exige un type de base dans un
univers et un prédicat ouvert de type `Prop` dans le contexte étendu par le
lieur de raffinement. Le vérificateur normalise le type de prédicat inféré et
applique indépendamment la restriction de profondeur. Un booléen ordinaire, une
valeur de donnée, un type ou la preuve d’une autre proposition ne peut pas
remplacer la proposition elle-même. Un prédicat booléen source nécessite une
réflexion vérifiée vers une proposition avant cette frontière. La formation
établit que le raffinement est un type ; elle ne fournit aucun habitant et ne
prouve aucune instance de son prédicat. Cette règle n’étend pas le calcul
portable distinct de certificats avec un constructeur de raffinement.

## La fonction substitute {#the-substitute-function}

Le vérificateur minimal implémente l’évitement de capture par décalage et
substitution de de Bruijn. L’implémentation `CoreTerm` plus large utilise des
lieurs nommés et la génération de noms frais. Les algorithmes opèrent sur des
porteurs différents et sont testés séparément.

Un test de substitution peut détecter un défaut d’implémentation concret. Un
théorème métathéorique complet de préservation relierait en outre toutes les
entrées, tous les contextes et toutes les réductions admissibles. Ce sont des
formes de preuve différentes.

## Égalité définitionnelle {#definitional-equality}

La conversion dépend du vérificateur choisi et de l’environnement dont il
dispose. Le normaliseur élargi peut déplier des définitions transparentes du
registre lorsqu’on lui fournit ce registre ; un axiome opaque reste opaque.
Ainsi, ajouter un registre peut rendre possibles des égalités qu’un appel sans
registre ne peut pas établir. Le partage de code de normalisation ne rend pas
les points d’entrée interchangeables.

Un vérificateur borné peut échouer à achever une conversion. Les consommateurs
doivent conserver ce résultat de ressource plutôt que d’inférer que la
proposition est fausse. Le
[profil de système de connaissances](../verification/knowledge-systems.md)
spécifie comment préserver cette distinction dans les preuves de vérification
stockées.

## `AxiomRegistry` {#axiomregistry}

Le registre consigne des déclarations nommées, des types déclarés et une
attribution de cadre. Les définitions transparentes et les hypothèses opaques
ont des rôles différents : une définition possède un corps à vérifier ; un
postulat étend ce qui peut être supposé. Une référence bibliographique décrit
la provenance d’une hypothèse, pas un terme de preuve établissant cette
hypothèse.

La classification par profil de fondement peut révéler des incompatibilités
déclarées et des citations non résolues. Elle ne prouve pas la cohérence
relative ni ne construit d’interprétation fidèle entre des fondements
arbitraires.

## Le certificat SMT {#the-smt-certificate}

`SmtCertificate` transporte une version d’enveloppe, une identité de backend,
des octets de trace, un condensat d’obligation et des métadonnées de
diagnostic. Le noyau exécutable valide l’enveloppe avant de signaler
`UnsupportedSmtCertificate` : la sortie opaque d’un solveur ne dispose
d’aucune reconstruction vérifiée et ne peut produire ni témoin d’axiome ni
preuve. Les enveloppes malformées conservent leurs erreurs de validation
spécifiques.

`replay_smt_cert_with_obligation` compare en outre le condensat attendu fourni
avant de refuser les justificatifs non pris en charge. Cela permet de détecter
une enveloppe destinée à une autre obligation ; un condensat concordant ne
constitue ni une preuve ni une autorisation d’admettre le résultat du solveur.
Le condensat attendu doit provenir du but consommateur, et non du certificat
lui-même.

L’admission exige une reconstruction vérifiée règle par règle ou une procédure
de décision vérifiée appliquée à l’obligation exacte. Les diagnostics et traces
du solveur restent des éléments utiles pour l’investigation, mais ne sont pas
des dérivations `.vproof` minimales. L’inventaire abstrait des règles consigne
`K_Smt` comme `Unsupported` et l’exclut des règles d’inférence exportées et
des agrégats de théorèmes.

## Énumération de la TCB {#tcb-enumeration}

Pour un certificat minimal clos, la frontière d’exécution inclut le
vérificateur choisi, le décodeur de certificats, la chaîne d’outils/l’exécution
hôte et la machine. La frontière de signification inclut en outre la
correspondance entre `claimed_type` et l’énoncé voulu par l’utilisateur.

Les voies plus larges ajoutent leurs propres hypothèses : registres,
attestations de solveurs, hypothèses de preuves étrangères ou sémantique de
compilation. Conservez ces dépendances attachées au résultat. L’auto-hébergement
change le langage d’implémentation ; il ne supprime pas à lui seul la confiance
envers le compilateur et n’établit pas la cohérence.

`KernelV0Kernel` appelle le vérificateur direct de certificats avant
d’inspecter son manifeste d’amorçage et les exigences métathéoriques
déclarées. Il ajoute donc des contrôles de politique, plutôt qu’un troisième
algorithme indépendant de vérification de termes. Voir la
[vérification différentielle](../verification/two-kernel-architecture.md).

## Couverture de tests {#test-coverage}

Exécuter depuis une copie locale du dépôt du langage Verum :

```bash
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Les commandes d’audit utilisent le binaire `verum` trouvé dans le chemin
sélectionné. Consignez son identité et conservez les témoins positifs et de
rejet avec le rapport. Une suite réussie apporte une preuve pour les cas
exercés ; un manifeste propre ou une concordance entre vérificateurs ne prouve
pas la correction de l’ensemble de l’implémentation.

## Voir aussi {#see-also}

- [Profil de vérification pour systèmes de connaissances](../verification/knowledge-systems.md)
  — vérifications reproductibles et contrat d’intégration Noesis.
- [Vérificateur de termes de preuve de confiance](../verification/trusted-kernel.md)
  — règles, langage de certificats et limites.
- [Vérification par prouveur externe](./external-prover-verification.md)
  — ce qu’établit l’acceptation par un outil externe.
- [Pipeline de vérification](./verification-pipeline.md)
  — intégration côté compilateur.
