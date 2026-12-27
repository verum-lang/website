---
sidebar_position: 10
title: Vérification par prouveur externe
description: Portée, hypothèses et couverture des backends pour les schémas de règles du noyau exportés.
locale: "fr"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/fr/docs/architecture/external-prover-verification"
---

# Vérification par prouveur externe {#external-prover-verification}

Verum exporte un jugement de typage abstrait en vue d'un examen externe. Lean
et Coq peuvent vérifier que la conclusion d'une règle découle de ses prémisses
énoncées en appliquant le constructeur correspondant de ce jugement. Par exemple,
la règle d'application prend la preuve que la fonction possède un type de
fonction dépendante et que son argument possède le type du domaine. Elle conclut
que l'application a pour type le codomaine dans lequel l'argument est substitué
au lieur.

Ce résultat porte sur la définition du typage dans le fichier exporté.
Montrer que Rust vérifie ces prémisses exige une preuve de correspondance pour
le vérificateur exécutable. Relier le jugement au code source Verum exige
également une justification de l'analyse syntaxique et de l'élaboration.
[Pipeline de vérification](./verification-pipeline.md)

## Démarrage rapide {#quick-start}

Vérifiez localement une affirmation de monotonie valide via le pipeline SMT de Verum avant d'exécuter la batterie d'audit des prouveurs externes :

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Couverture des règles {#rule-coverage}

Le registre de règles Rust et l'inventaire Verum sous
`core/verify/kernel_soundness/` décrivent 38 identifiants de règles.

| Statut d'inventaire | Règles | Signification |
|---|---:|---|
| `Proved` | 21 | Les modèles Lean et Coq disposent d'une dérivation locale de la règle déclarée à partir de ses prémisses. |
| `UnverifiedFrameworkReference` | 7 | Une règle structurelle dispose d'une dérivation locale de schéma et d'une citation distincte. L'applicabilité du résultat cité reste non vérifiée. |
| `Unsupported` | 5 | Le noyau exécutable refuse l'opération ou ne dispose d'aucune règle autorisant l'inférence déclarée. L'export omet la règle d'inférence. |
| `ModelUnavailable` | 5 | La vérification native requiert des informations absentes du modèle. L'export omet la règle d'inférence. |
| `Admitted` | 0 | L'exportateur consigne le motif de l'obligation non résolue et omet son théorème. |

Les sept références accompagnent la formation de fonction dépendante,
l'introduction de lambda, l'application, la formation de type paire dépendante,
l'appariement et les deux projections. Les lemmes de règles Lean et Coq
associés utilisent des constructeurs locaux. Un vérificateur de preuves qui
liste les dépendances de ces lemmes voit les déclarations qu'ils utilisent. Les
identifiants de cadre théorique et les citations bibliographiques sont
disponibles dans le rapport de confiance.
[Axiomes du cadre théorique](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Les cinq entrées `Unsupported` couvrent des refus distincts.

| Règles | Raison de l'omission |
|---|---|
| `K_HComp`, `K_Glue` | Le vérificateur natif refuse la composition et le collage car leurs vérifications de frontière et de cohérence ne sont pas disponibles. |
| `K_Smt` | Une enveloppe de solveur opaque ne fournit aucune reconstruction vérifiée. Le noyau la refuse même lorsqu'il reconnaît l'étiquette du solveur. |
| `K_Eps_Mu`, `K_Round_Trip` | Aucune règle native n'autorise le transfert d'un type arbitraire d'une enactment vers une articulation ni l'attribution d'un type récupéré sur la seule foi d'une affirmation d'aller-retour. |

Pour `ModelUnavailable`, la distinction est visible au point d'entrée natif.
Une référence d'axiome obtient son type depuis le registre d'axiomes. La
formation inductive nécessite le registre de déclarations et les vérifications
de paramètres. La positivité nécessite une analyse des arguments des
constructeurs, et l'élimination vérifie les branches par rapport à la
déclaration enregistrée. La formation de raffinement oméga vérifie une borne
ordinale sur la profondeur modale. Le modèle ne dispose pas de ces jugements
pour `K_FwAx`, `K_Inductive`, `K_Pos`, `K_Elim` et `K_Refine_Omega`. L'omission
d'une règle d'inférence permet néanmoins à l'export de décrire la syntaxe des
termes pour cette opération.

## Ce que chaque backend vérifie {#what-each-backend-checks}

| Backend | Portée |
|---|---|
| Lean 4 | Encode les schémas pris en charge sous forme d'une relation inductive `Typing`. Les lemmes par règle appliquent ses constructeurs. |
| Coq / Rocq | Encode les schémas pris en charge sous forme d'une relation inductive `Typing` et vérifie les preuves par constructeurs des lemmes correspondants. |
| Isabelle/HOL | Vérifie les neuf règles structurelles pour les variables, les univers, les fonctions dépendantes et les paires dépendantes. Sa couverture de preuve s'arrête à ce fragment. |
| Cubical Agda | Représente l'inventaire des règles et consigne les citations et omissions. Il ne fournit aucune preuve de typage par règle. |

Pour l'introduction de raffinement, les prémisses déclarées incluent un témoin
du prédicat instancié à la valeur proposée. Pour l'élimination de quotient, elles
incluent la preuve que la fonction de cas respecte la relation. Pour la
conjonction modale, chaque composante possède une prémisse de typage et la
conclusion a pour sorte `Prop`. La correction de la substitution, la
correspondance de ces prémisses avec Rust et la cohérence du calcul complet sont
des obligations métathéoriques distinctes.

## Exécution des audits {#running-the-audits}

Dans une copie locale de Verum, exécutez ces commandes depuis le répertoire du
projet `core/` avec la CLI Verum dans votre `PATH`. La première commande
rapporte la couverture déclarée et génère les fichiers Lean et Coq sous
`target/audit-reports/kernel-soundness/`. Ses entrées JSON `backend_models`
comptabilisent les dérivations de schémas de typage sur l'ensemble des 38 règles
du catalogue. Lean et Coq en couvrent chacun 28, Isabelle en couvre neuf et
Agda zéro. Les champs d'autorité indiquent `external_replay: "not_run"` et
`implementation_correspondence: "not_established"`. La seconde commande liste les
classifications, citations et raisons d'omission.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` régénère les fichiers Lean (`KernelSoundness.lean`),
Coq (`kernel_soundness.v`) et Isabelle (`KernelSoundness.thy`) sous
`target/audit-reports/kernel-soundness/`, puis invoque Lean via `lake build`,
Coq via `coqc` et Isabelle via `isabelle build`. `--backend` accepte `lean`,
`coq`, `isabelle` ou `all`, et sélectionne par défaut les trois backends
rejouables. Avec `--format json`, le pilote écrit également
`target/audit-reports/kernel-soundness/external-prover-replay.json`.
Installez la version de Lean nommée dans
`verification/external/lean/lean-toolchain`. L'inventaire Agda dans
`verification/external/agda/KernelSoundness.agda` est en dehors de ce rejeu CLI.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| Verdict JSON du rejeu | Interprétation |
|---|---|
| `SchemaElaborated` | L'outil a accepté son schéma généré selon les définitions et hypothèses de la cible. |
| `IouOnly` | Le pilote de rejeu a signalé un marqueur d'admission explicite. |
| `HardError` | Le rejeu a échoué. Le rapport inclut la sortie de diagnostic. |
| `NotAvailable` | L'outil sélectionné ou son projet est introuvable. Avec `--strict`, cela fait échouer la commande. |

Le résumé JSON distingue `execution_passes` de `schema_elaboration_complete`.
Par exemple, un prouveur manquant peut n'être qu'un avertissement tout en
laissant l'élaboration incomplète. Lisez les champs de portée parallèlement au
résultat du processus. Le pilote rapporte `axiom_dependencies: "not_inspected"`
et `implementation_correspondence: "not_established"`.

Pour comparer les décisions exécutables sur un ensemble de certificats,
utilisez le vérificateur différentiel. Il compare l'acceptation ou le rejet par
Rust et Lean pour chaque entrée de la batterie. Son résultat s'applique aux
certificats exercés. [Vérificateur différentiel Lean](./differential-lean-checker.md)
