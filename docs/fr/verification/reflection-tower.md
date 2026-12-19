---
sidebar_position: 9
title: "Tour de réflexion — diagnostics structurels"
description: "Inspecter les empreintes d’univers déclarées et les échantillons finis de réflexion sans les confondre avec des preuves mathématiques vérifiées."
slug: "/fr/docs/verification/reflection-tower"
locale: "fr"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Tour de réflexion {#reflection-tower}

`verum audit --reflection-tower` inspecte les empreintes de règles déclarées et
les échantillons finis de réflexion. Il ne rejoue pas une preuve de cohérence,
de stabilisation de méta-classification, d’une borne cardinale ou d’une strate
absolue vide. Son statut de preuve est `structural_only`, même lorsque chaque
condition structurelle observée est satisfaite.

Cette distinction détermine comment utiliser le rapport. Il peut révéler des
dérives dans les métadonnées et les calculs échantillonnés. Il ne peut pas
établir un théorème universel à partir d’un ensemble fini d’indices, transformer
une citation en preuve ou contourner les théorèmes d’incomplétude de Gödel.

## Ce que décrivent les étapes {#what-the-stages-describe}

Le rapport retient quatre étapes nommées issues du modèle de réflexion :

| Constructeur | Données inspectées | Ce qui n’est pas établi |
|---|---|---|
| `Base` | Axiomes déclarés par règle et empreinte de cardinal inaccessible. | Que la règle soit dérivable à partir de ces hypothèses. |
| `StableUnderUniverseAscent` | Indicateurs de témoins échantillonnés à des indices d’univers sélectionnés. | La stabilisation à tout indice ou l’équivalence des théories sous-jacentes. |
| `BoundedByOneInaccessible` | Comparaison des indices cardinaux déclarés avec le plafond configuré. | Un théorème de cohérence relative pour toute une tour réflexive. |
| `AbsoluteBoundaryEmpty` | La condition aux limites enregistrée du modèle et sa citation. | L’inexistence d’un objet mathématique satisfaisant l’énoncé source. |

Des noms tels que `ConstructiveMetaStabilisationWitness` et les champs
historiques contenant `discharge` appartiennent à l’API du modèle. Leurs
valeurs booléennes sont des observations, et non des habitants des propositions
nommées par le modèle. Le statut de preuve faisant autorité les accompagne
explicitement.

## Exécuter le diagnostic {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

La commande écrit `target/audit-reports/reflection-tower.json`. Elle se
termine avec un code de sortie non nul car le rapport contient des obligations
de preuve non vérifiées. Une observation structurelle positive ne fait pas
passer cette porte de preuve.

Le rapport utilise `schema_version: 4` et sépare ces champs :

| Champ | Signification |
|---|---|
| `proof_status` | `structural_only` : aucune preuve mathématique n’a été rejouée par cet audit. |
| `load_bearing` | `false` : les diagnostics structurels ne déchargent pas les obligations énoncées. |
| `structurally_consistent` | Indique si les conditions structurelles inspectées concordent. |
| `structurally_positive_stage_count` | Nombre d’étapes présentant des diagnostics positifs. |
| `structurally_positive_sample_count` | Nombre d’indices échantillonnés présentant des diagnostics positifs. |
| `discharged_stage_count` | Zéro ; n’est pas un alias du nombre d’étapes positives. |
| `constructive_discharged_count` | Zéro ; n’est pas un alias du nombre d’échantillons positifs. |
| `base_footprint.declared_footprint_within_ceiling` | Indique si l’empreinte déclarée tient dans le plafond configuré. |

Chaque entrée de `stages` contient `diagnostic_holds`,
`proof_status: "structural_only"` et `discharges: false`. Les entrées du
tableau historique `constructive_discharges_at_sampled_indices` présentent la
même séparation. Les références bibliographiques et les chemins sources
identifient les mathématiques visées ; ils n’en certifient ni la traduction
ni la preuve.

## Frontière de confiance {#trust-boundary}

`VerificationVerdict::StructuralOnly` empêche l’agrégation de traiter un
diagnostic positif comme une preuve. Un certificat accepté pour un autre
énoncé ne peut pas décharger ces obligations restantes.

Pour établir l’une des affirmations mathématiques, fournissez son énoncé
formel exact, toutes les hypothèses et un terme de preuve vérifié par rapport
à cet énoncé. La voie de preuve native rejoue les jugements à l’aide des
vérificateurs par substitution et par normalisation dans `verum_proof`. La
certification au niveau source exige également une élaboration fidèle de la
déclaration source sélectionnée. Aucune des deux voies ne dérive un théorème
externe à partir des indicateurs du modèle de réflexion.

L’implémentation se trouve dans `crates/verum_kernel/src/reflection_tower.rs` ;
la sérialisation CLI et le comportement de sortie se trouvent dans
`crates/verum_cli/src/commands/audit.rs`.

## Documentation associée {#related-documentation}

- [Audit d’honnêteté des preuves](./proof-honesty.md) : forme des corps de preuve et inventaires d’indices.
- [Export de preuves](./proof-export.md) : correspondance avec la source et frontières des certificats.
- [Carte des modules du noyau](./kernel-module-map.md) : surfaces distinctes de vérification et d’audit.
- [Protocole d’audit](../architecture-types/audit-protocol.md) : interprétation des rapports par porte.
