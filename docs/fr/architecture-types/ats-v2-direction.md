---
sidebar_position: 90
title: "ATS-V-2 — L’inférence d’abord (conception acceptée)"
description: "La conception successeure acceptée : Shapes calculées, intention figée, jugement bidirectionnel et application physique — dont les premiers éléments sont déjà livrés."
locale: "fr"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "8db0f3247bb46362"
slug: "/fr/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — L’inférence d’abord {#ats-v-2-inference-first}

ATS-V-1, documenté tout au long de cette section, est un système *déclaratif* :
l’auteur écrit `@arch_module(...)`, le compilateur audite l’affirmation.
Sa propre histoire montre le mode de défaillance qu’une telle direction favorise : une
couche d’annotations qui n’est pas appliquée en continu accumule des
contrevérités péremptoires (voir la note de mise à jour dans l’article de blog
[Architecture-as-Types](/fr/blog/architecture-as-types)).

ATS-V-2 est la conception successeure acceptée. Le sens de la vérité
s’inverse, et les premiers éléments sont **déjà livrés**.

## La loi à deux couches {#the-two-layer-law}

1. **Shape inférée.** Le compilateur collecte les faits de capacité pour les opérations reconnues et les propage à travers les appels résolus, y compris les fonctions auxiliaires mutuellement récursives. Une session de compilation peut fournir des résumés pour des modules compilés précédemment. Une requête sur un fichier unique liste les appelés montés qu’elle n’a pas pu résoudre. Un résumé d’ordre supérieur peut conserver une ligne ouverte pour un rappel tant que son appelant ne fournit pas d’argument.
2. **Shape figée.** Un module peut contraindre les capacités requises avec `requires`. La comparaison identifie les capacités inférées hors de cette contrainte. Lorsque toutes les arêtes suivies et les variables de ligne sont résolues, elle peut également identifier les droits déclarés absents des faits extraits. Un `requires` omis ne contraint pas cette surface ; `requires: []` n’autorise explicitement aucune capacité requise. `exposes` déclare indépendamment la surface offerte et n’accorde pas la permission d’exercer ces capacités dans le corps.

Chaque fait porte sa provenance. Un fait calculé provient de l’analyse. Un fait cité repose sur une borne déclarée. Une citation rencontrée n’importe où dans une chaîne d’appels récursive se propage aux appelants qui en dépendent. Un argument de rappel absent laisse sa ligne ouverte. Pour fermer un rappel comme pur, son argument effectif doit fournir une ligne vide.

## Frontières bornées {#bounded-seams}

* **Les protocoles déclarent `@max_shape(...)`** — la borne supérieure de leurs
  implémentations. Un appel via un paramètre typé par un protocole
  contribue la borne comme fait cité et maintient le résumé de l’appelant
  fermé. L’effacement ne blanchit pas les droits : le stockage dans un
  emplacement typé par un protocole est jugé selon la même borne.
* **Extern/FFI** n’est jamais inféré au-delà de l’horizon : il porte un
  figement obligatoire, cité, sous l’autorité de l’auteur.

## Application physique (conception, prochaine étape) {#physical-enforcement-design-landing-next}

Les surfaces déclarées se compilent en application effective : des filtres
d’appels système au niveau du processus dérivés de la Shape (Verum possède
l’intégralité de sa surface d’appels système, ce qui rend cela particulièrement
peu coûteux), avec une frontière honnêtement délimitée — les filtres ne font
que restreindre, de sorte qu’*élargir des droits correspond à une renaissance de
processus, jamais à la mutation d’un filtre actif*. Le flux de valeurs
inter-domaines est vérifié statiquement : une charge utile portant des droits
que le domaine de destination n’autorise pas produit un diagnostic à la
compilation (« ce droit meurt à la frontière »), et non un arrêt brutal
inattendu à l’exécution.

## Ce qui est livré aujourd’hui {#what-ships-today}

* `verum arch query --at FILE [--json]` — la surface inférée, le
  figement, la provenance par atome et les résumés par fonction. En JSON,
  `comparison` distingue `unpinned`, `partial`, `ground_match` et
  `ground_difference`. Un résultat partiel conserve les escalades connues et
  laisse `dead_rights` à `null`. `pinned` rapporte la contrainte `requires`
  rédigée par l’auteur ; `pinned_exposes` rapporte `exposes` séparément. Dans
  les deux champs, `null` signifie omis et `[]` signifie explicitement vide.
  Les métadonnées seules ne créent pas de contrainte vide. Les déclarations
  invalides font échouer la requête. Une correspondance exacte au sol
  (`ground_match`) compare les faits extraits avec la contrainte d’exigence ;
  elle n’établit pas d’équivalence comportementale ni ne vérifie la surface exposée.
* Inférence transitive inter-modules dans la phase du compilateur alimentant
  la même machinerie AP-001 que celle documentée dans cette section.
* Déclarations `@max_shape` sur les protocoles, analysées et appliquées aux frontières.

Le traitement formel complet (algèbre de lignes, règle de généralisation,
loi de flux inter-domaines, point fixe) réside dans les documents de conception
du dépôt du langage ; cette page suit ce qui est visible par l’utilisateur.
