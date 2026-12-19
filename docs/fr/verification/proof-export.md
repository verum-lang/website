---
sidebar_position: 9
title: "Export de preuves"
description: "Documentation Verum : Export de preuves."
locale: "fr"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/fr/docs/verification/proof-export"
---

# Export de preuves {#proof-export}

`verum export` **refuse** actuellement les cibles de preuve Lean, Coq, Dedukti,
Metamath et Agda avant de créer des fichiers de sortie. L’exportateur du
projet ne transporte pas encore l’énoncé source typé exact jusqu’à ces moteurs
de rendu. Afficher `axiom name : Prop`, `sorry`, `Admitted` ou un corps de
preuve inconnu n’établirait pas cet énoncé. Une citation source ou un fichier
annexe de provenance ne peut pas réparer cette traduction manquante.

Ce refus préserve les sorties existantes sélectionnées par l’utilisateur et
émet un diagnostic explicite de non-prise en charge. Répéter la commande
n’écrase pas un ancien artefact et ne le remplace pas silencieusement par un
squelette. Les squelettes historiques restent des entrées de migration
inachevées là où ils étaient précédemment stockés.

## Artefacts distincts {#distinct-artifacts}

| Artefact | Signification |
|---|---|
| Jugement `verum-native/1` | Énoncé natif exact et certificat rejoué par le vérificateur portable |
| Jugement `verum-native-funext/1` | Rejeu natif sous extensionnalité des fonctions dépendantes explicitement sélectionnée |
| Porteur `verum-source-pi-id/1` | Source réelle plus déclaration sélectionnée, élaborée sous un profil logique explicite |
| Porteur `verum-source-finite/1` | Corps de fonction finie réelle et contrats, élaborés en un jugement natif pour toutes les entrées |
| `.vproof` | Certificat clos minimal accepté par `check-proof` selon son propre contrat d’entrée |
| `SmtCertificate` | Enveloppe du solveur dotée d’une frontière de confiance de rejeu distincte ; le rejeu structurel n’est pas une autorité de preuve |
| IR typée | Représentation de programme, pas une preuve de théorème externe |
| Sortie OWL 2 | Représentation d’ontologie, pas automatiquement une preuve des contrats sources |
| Fichier annexe de provenance historique | Attribution de source, pas un certificat de théorème |

Les moteurs de rendu externes conservés sont des composants d’implémentation,
et non des voies d’admission de preuves activées pour les projets. Les
applications prises en charge préservent chaque argument explicite. Un moteur
de rendu refuse les propositions intermédiaires, les liaisons à portée limitée
ou les instanciations génériques qu’il ne peut pas traduire fidèlement ; il ne
peut pas omettre ces étapes et ne prouver que la conclusion finale. Les tests
de formatage seuls n’établissent pas l’acceptation par le vérificateur cible.
Un contrôle Lean indépendant ciblé vérifie une véritable application rendue et
rejette la même application avec un argument incorrect. Cela n’établit pas
la correction générale de la traduction. Pour une vérification source/native
aujourd’hui, utilisez le [profil de système de connaissances](./knowledge-systems.md)
ou le [profil explicite des fonctions sources finies](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Conditions d’activation d’une cible de preuve {#conditions-for-enabling-a-proof-target}

Une traduction achevée doit préserver l’intégralité de l’énoncé source :
lieurs, univers, types dépendants, prémisses, définitions et axiomes admis. Un
terme de preuve doit habiter son énoncé traduit ; une proposition en elle-même
n’est pas sa propre preuve. Le vérificateur cible doit rejouer ce terme sans
hypothèse non déclarée ni trou admis. Les identités source/cible et les
résultats du vérificateur doivent être conservés.

La préservation des preuves est plus faible que la conservativité, la fidélité
ou l’équivalence des fondations. Ces propriétés nécessitent leurs propres
preuves. Une simple étiquette de cadre logique ne peut en établir aucune.

La porte d’admission du projet se trouve dans
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
L’élaborateur de source indépendant se trouve dans
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
