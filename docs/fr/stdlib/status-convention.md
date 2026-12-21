---
sidebar_position: 0
title: Convention de statut
description: Étiquettes de conformité, couverture des API et des backends, et preuves requises pour mettre à jour le statut d’un module.
locale: "fr"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/fr/docs/stdlib/status-convention"
---

# Convention de statut des modules de la bibliothèque standard {#stdlib-module-status-convention}

Les pages des modules décrivent les API et les backends d’exécution couverts par les suites de conformité dans `core-tests/`. Un statut n’a de sens qu’avec ce périmètre et les limitations restantes.

L’audit par module consigne les preuves, `core-tests/INVENTORY.md` les résume, et le site web présente aux utilisateurs le comportement pris en charge. Une modification de documentation seule n’établit pas un nouveau résultat de conformité.

## Mots-clés de statut {#status-keywords}

Les lignes d’inventaire et le frontmatter des pages utilisent ces étiquettes :

| Statut | Signification |
|---|---|
| `complete` | Le comportement de l’API publique, les lois algébriques et l’intégration inter-modules sont couverts, avec les constats d’audit résolus ou explicitement pris en compte. L’achèvement requiert des vérifications de bout en bout à la fois sur le chemin de l’interpréteur et sur le chemin natif AOT. |
| `stable` | La suite couverte sur l’interpréteur passe. Une couverture plus large et la parité native nécessitent des preuves distinctes. |
| `partial` | Un sous-ensemble de l’API dispose d’une couverture de conformité. La page et l’audit identifient les chemins non testés ou en échec. |
| `regression-only` | Des défauts en amont bloquent la majeure partie de l’utilisation de l’API publique. Les tests de régression consignent les formes en échec ainsi que tout sous-ensemble fonctionnel. |
| `undocumented` | Aucune preuve de conformité n’a été documentée pour la surface d’API du module. La référence source seule n’établit pas le comportement à l’exécution. |
| `unverified` | L’inventaire ne consigne aucun résultat de conformité affirmé. Il s’agit d’une absence de preuve, et non d’un résultat positif ou négatif. |

Le panneau de statut affiche l’étiquette `undocumented` de l’inventaire sous le nom **`unaudited`** : aucune évaluation de conformité n’est publiée pour cette surface ; consultez la documentation du module et les tests. Cela n’affirme pas qu’aucun test n’existe. Les autres étiquettes conservent leur nom et leur signification d’inventaire.

Les pages agrégées ne doivent pas revendiquer une couverture plus forte que celle de leurs sous-modules. Une ligne `unverified` ne peut pas être traitée comme un résultat positif lors de l’évaluation d’un agrégat. Consultez la porte de comparaison du dépôt lors de la mise en cohérence des métadonnées de page avec l’inventaire :

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Lecture du panneau de statut {#reading-the-status-panel}

Le statut indique le niveau de couverture. Son détail précise les API, le backend d’exécution et les limites restantes. Lorsqu’un panneau répertorie des limitations connues, chaque ligne identifie la zone concernée et le comportement observable. Ces lignes restent partie intégrante du contrat du module même lorsque d’autres contrôles passent.

L’absence de panneau n’implique pas une couverture complète ou stable. Consultez les notes d’API du module et l’audit de conformité avant de vous appuyer sur un chemin particulier.

## Convention pour les pages agrégées {#aggregate-page-convention}

Les pages de famille telles que `base`, `collections` et `async` incluent un tableau de couverture des sous-modules. Chaque ligne pointe vers sa suite de conformité et précise le backend ainsi que les chemins ouverts couverts par cette preuve.

Un constructeur qui passe n’établit pas la correction du cycle de vie. Un résultat sur l’interpréteur n’établit pas la parité native. Un contrôle natif ciblé n’établit pas toutes les API d’un module.

## Procédure de mise à jour {#update-procedure}

Lorsque la couverture vérifiée change :

1. Consignez la commande, l’artefact testé ou le périmètre source, les résultats et les limitations restantes dans la suite de conformité du module sous `core-tests/`.
2. Mettez à jour la ligne correspondante dans `core-tests/INVENTORY.md` avec cette preuve.
3. Mettez à jour la déclaration de couverture de la page et les limitations d’API afin de refléter le comportement vérifié. Conservez les limitations non résolues tant qu’une preuve ne les clôt pas.
4. Maintenez la cohérence du panneau de statut et des tableaux de sous-modules avec cette preuve.
5. Committez la modification de documentation cohérente et vérifiez ses liens.

Les preuves de vérification précèdent l’inventaire et la référence publique. Changer un mot-clé de statut exige de mettre à jour ses consommateurs et de vérifier la référence rendue ; une étiquette ne remplace pas la validation.
