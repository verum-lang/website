---
sidebar_position: 14
title: "capabilities — limites prises en charge"
description: "Restrictions de capacités au niveau des valeurs, contrôle d’autorisations à l’exécution, annotations d’autorisation non prises en charge et distinction avec les étiquettes de classification à l’exécution."
locale: "fr"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/fr/docs/stdlib/security/capabilities"
---

# Capacités et limites de classification {#capabilities-and-classification-boundaries}

`core.security.capabilities` n’est pas un module disponible dans la
bibliothèque standard, et `@cap(...)` n’est pas un contrat d’autorisation
intégré. Ne les utilisez pas pour déterminer qui peut invoquer une fonction
ou divulguer des données sensibles. Un attribut non reconnu peut être accepté
avec un avertissement ; une compilation réussie ne garantit pas que
l’annotation applique une politique.
Voir le [registre des attributs](/fr/docs/reference/attribute-registry).

Pour les contrôles explicites d’autorisations à l’exécution sur les appels
système et les portées de ressources, la bibliothèque standard fournit le module
distinct `core.security.permission` (`check_permission`, `PermissionScope`,
`PermissionDenied`), qui fonctionne indépendamment des types à capacités au niveau
des valeurs et des annotations de classification du compilateur.

## Restrictions de capacités sur les valeurs {#capability-restrictions-on-values}

Le langage dispose d’une forme distincte de type restreint par capacités,
`T with [Read, Write]`. Elle décrit des restrictions sur une valeur plutôt que
d’accorder une autorité à une fonction. Voir
[l’atténuation des capacités](/fr/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
pour la relation de typage prise en charge et ses limites.

Ces restrictions ne mettent pas en œuvre l’authentification des utilisateurs et
ne déduisent pas d’autorisations à partir d’une étiquette de sécurité à
l’exécution. Le code applicatif doit valider les justificatifs et appliquer sa
politique d’autorisation avant l’opération protégée.

## Étiquettes à l’exécution et déclassification {#runtime-labels-and-declassification}

[`core.security.labels`](/fr/docs/stdlib/security/labels) fournit des
étiquettes de classification à l’exécution. Un `Labeled<T>` possède un champ
`Label` à l’exécution, et non un paramètre de type d’étiquette. Son API ne
comporte aucune fonction `declassify(Labeled<T>)`, aucun extracteur contrôlé
par capacité ni aucun audit automatique des changements d’étiquette.

La fonction de rappel `combine` du module reçoit des valeurs brutes. Son
étiquette de sortie ne contraint pas ce que la fonction de rappel peut envoyer
vers les journaux ou d’autres sorties. Examinez directement ces opérations au
lieu de vous fier à une annotation `@cap` ou à un rapport de déclassification
inféré.

## Annotations de classification du compilateur {#compiler-classification-annotations}

Le traitement par le compilateur de `@classification` et `@declassify` est
distinct des étiquettes `Labeled<T>` à l’exécution. Dans l’analyseur de flux
descendant de classification, `@declassify` sur une fonction entraîne
l’ignorance du corps de cette fonction. Il n’extrait pas de `Labeled<T>`,
n’exige pas d’octroi `@cap` et ne prouve pas que la divulgation des données
est sûre.

La chaîne de compilation ordinaire applique les vérifications de déclaration et
de frontière de contexte sous un `mls_level` élevé. L’analyseur de
classification des appels n’est pas intégré à cette chaîne, et son fichier
annexe de classification n’assure pas de suivi lexical ni des signatures
importées. Le succès des vérifications de déclaration n’établit donc pas la
non-interférence et n’empêche pas toute divulgation interprocédurale.

Le lecteur d’annotations et l’analyseur sont définis dans
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
et
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Les étiquettes à l’exécution ne configurent pas automatiquement cette analyse.
Traitez la gestion des annotations, l’autorisation applicative et les
comparaisons d’étiquettes à l’exécution comme des préoccupations distinctes
lors de la revue d’un flux de données.

## Ressources connexes {#related-guidance}

- [Étiquettes](/fr/docs/stdlib/security/labels) — API exportée, ordre des
  étiquettes et limites des fonctions de rappel.
- [Guide de sécurité](/fr/docs/guides/security) — pratiques de sécurité
  applicative.
- [Types restreints par capacités](/fr/docs/language/types#capability-restricted-types)
  — la syntaxe des types au niveau des valeurs.
