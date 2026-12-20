---
sidebar_position: 20
title: "Inspection de certificats SMT"
description: "Documentation Verum : inspection de certificats SMT."
locale: "fr"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/fr/docs/tooling/cert-replay"
---

# Inspection de certificats SMT {#smt-certificate-inspection}

`verum cert-replay` inspecte les formats de certificats SMT et recueille les résultats des adaptateurs. L’adaptateur `kernel_only` vérifie le hachage du corps, la théorie reconnue, la syntaxe et les noms de règles enregistrés. Il ne vérifie **pas** la validité logique de chaque inférence à partir de ses prémisses jusqu’à sa conclusion. Son résultat de succès est `StructuralOnly`, et non `Accepted`.

Un certificat peut contenir une conclusion fausse avec un hachage fraîchement calculé et parfaitement concordant. De même, reconnaître le nom `refl` n’établit pas que les deux termes de sa conclusion sont égaux. L’intégrité et la couverture des noms de règles sont des diagnostics utiles, mais ni l’un ni l’autre ne retire un solveur SMT de la base de confiance.

Pour les termes de preuve natifs, utilisez [le rejeu de jugements natifs](./native-proof-replay.md), qui vérifie un énoncé exact à l’aide des deux vérificateurs natifs de Verum.

## Commandes {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` et `cross-check` conservent toujours le résultat de l’inspection par le noyau. Tous deux retournent un code de sortie non nul lorsque seules des preuves structurelles sont disponibles, y compris `cross-check` sans `--require-consensus`. Les rapports restent disponibles en texte brut, JSON et Markdown en cas d’échec. L’absence des adaptateurs ou outils demandés empêche également le succès ; retirer `--require-consensus` ne contourne pas ces exigences.

Les adaptateurs de rejeu d’inférences externes ne sont pas implémentés. Sélectionner un adaptateur de rejeu de solveur externe produit une `Error` nommant l’adaptateur absent. L’installation d’un exécutable de solveur n’implémente pas l’adaptateur. Des doublures de test n’existent que dans les compilations de tests unitaires et ne peuvent pas être sélectionnées via la CLI. Lister un backend ou un format n’implique pas une prise en charge du rejeu sémantique.

## Autorité des résultats {#result-authority}

| Résultat | Signification |
| --- | --- |
| `StructuralOnly` | Intégrité et syntaxe inspectées ; validité de l’inférence non établie. |
| `Accepted` | L’adaptateur sélectionné rapporte un rejeu réussi. Son implémentation et sa frontière de confiance doivent être identifiées. |
| `Rejected` | L’inspection ou le rejeu a rejeté l’artefact ; inspecter l’étape de diagnostic. |
| `ToolMissing` | L’adaptateur demandé n’a pas pu s’exécuter. |
| `Error` | Le rejeu n’a pas produit de résultat exploitable. |

La certification native de théorèmes exige un énoncé bien formé, un terme de preuve vérifié par rapport à celui-ci, des hypothèses explicites et une élaboration fidèle depuis la source. La certification inter-formats exige en outre une traduction préservant l’énoncé et une vérification effective par le système de destination. Ni un nom de fichier de certificat ni une commande d’exportation réussie n’établit ces obligations.
