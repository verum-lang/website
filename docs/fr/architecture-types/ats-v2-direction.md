---
sidebar_position: 90
title: "ATS-V-2 — Architecture Inference-First"
description: "Typage architectural fondé sur l'inférence : lignes de capacités calculées, intention épinglée, jugement bidirectionnel, coutures de protocole bornées et contrat de verum arch query."
locale: "fr"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/fr/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Inference-First {#ats-v-2-inference-first}

ATS-V-1, documenté tout au long de cette section, est un système
*déclaratif* : l'auteur écrit `@arch_module(...)`, et le compilateur
audite l'affirmation déclarée. L'expérience des annotations déclaratives
révèle le mode de défaillance que cette direction favorise — une couche
d'annotations qui n'est pas comparée en continu au code réel accumule
des affirmations fausses en toute assurance (voir la note de mise à jour
dans le [billet de blog Architecture-as-Types](/fr/blog/architecture-as-types)).

ATS-V-2 inverse le sens de la vérité : le compilateur infère d'abord les
faits de capacité directement depuis le code, puis compare ces faits
inférés à toute épingle `@arch_module(...)` déclarée par l'auteur.

## La loi des deux couches {#the-two-layer-law}

1. **Shape inférée.** Le compilateur collecte les faits de capacité pour
   les opérations reconnues et les propage au travers des appels résolus,
   y compris les fonctions auxiliaires mutuellement récursives. Une
   session de compilation peut fournir les résumés de modules déjà
   compilés. Une requête sur fichier unique liste les cibles montées
   qu'elle n'a pas pu résoudre. Un résumé d'ordre supérieur peut
   conserver une ligne ouverte pour un rappel jusqu'à ce que l'appelant
   fournisse un argument.
2. **Shape épinglée.** Un module peut contraindre les capacités requises
   via `requires`. La comparaison identifie les capacités inférées hors
   de cette contrainte (`escalations`). Lorsque toutes les arêtes suivies
   et variables de ligne sont résolues, elle identifie aussi les droits
   déclarés absents des faits extraits (`dead_rights`). Omettre
   `requires` ne contraint pas cette surface ; `requires: []` n'autorise
   explicitement aucune capacité requise. `exposes` déclare séparément
   la surface offerte et n'accorde pas le droit d'exercer ces capacités
   dans le corps.

Chaque fait porte sa provenance. Un fait `computed` provient directement
de l'analyse du corps. Un fait `cited` s'appuie sur une borne déclarée
(par exemple un `@max_shape` de protocole ou une annotation FFI). Toute
citation rencontrée dans une chaîne d'appels récursive se propage aux
appelants qui en dépendent. Un argument de rappel absent laisse sa ligne
ouverte ; pour clore un rappel comme pur, son argument effectif doit
fournir une ligne vide.

## Coutures bornées {#bounded-seams}

- **Les protocoles déclarent `@max_shape(...)`** — la borne supérieure
  de leurs implémentations (par exemple
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Un appel via un paramètre typé par protocole contribue cette borne en
  tant que fait cité et maintient fermé le résumé de l'appelant.
  L'effacement ne blanchit aucune capacité : stocker dans un emplacement
  typé par protocole est jugé selon la même borne.
- **Extern / FFI** n'est jamais inféré au-delà de la frontière
  étrangère : il porte une épingle obligatoire, consignée comme `cited`
  sous la responsabilité de l'auteur.

## Frontière d'application au niveau processus {#process-level-enforcement-boundary}

Un objectif de conception complémentaire d'ATS-V-2 consiste à compiler
les Shapes de capacités déclarées vers une application au niveau du
système d'exploitation — des filtres d'appels système par processus
dérivés de la Shape, associés à une vérification statique des flux de
valeurs inter-domaines qui rejette à la compilation toute charge portant
des droits interdits dans le domaine destination. Comme les filtres
d'appels système ne font que restreindre, élargir des droits requiert
une nouvelle frontière de processus plutôt que la mutation d'un filtre
existant.

**Limitation actuelle :** l'émission de filtres d'appels système au
niveau processus et l'application des flux de capacités inter-domaines
relèvent de la spécification de conception et ne sont pas encore émises
par le compilateur. L'inférence statique, les coutures de protocole
`@max_shape` et la comparaison via `verum arch query` forment la surface
implémentée.

## Surface actuelle de requête et d'inférence {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — rapporte la surface de
  capacités inférée, l'épingle déclarée, la provenance par atome
  (`computed` ou `cited: <source>`), les résumés par fonction
  (`function`, `atoms`, `open_over`) et `unresolved_calls`. En sortie
  JSON :
  - `comparison` distingue `unpinned`, `partial`, `ground_match` et
    `ground_difference`.
  - Un résultat `partial` conserve les `escalations` connues et laisse
    `dead_rights` à `null` (des lignes ouvertes ou appels non résolus
    interdisent d'affirmer qu'un droit est mort).
  - `pinned` rapporte la contrainte `requires` écrite ; `pinned_exposes`
    rapporte `exposes` séparément. Dans les deux champs, `null` signifie
    omis et `[]` signifie explicitement vide. Des métadonnées seules ne
    créent pas de contrainte vide.
  - Les déclarations `@arch_module(...)` invalides font échouer la
    requête.
  - Un `ground_match` compare les faits de capacité extraits avec la
    contrainte `requires` ; il n'établit pas l'équivalence
    comportementale et ne vérifie pas la surface `exposes`.
- **Inférence transitive inter-modules** dans la phase ATS-V du
  compilateur (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`),
  alimentant les mêmes diagnostics `ATS-V-AP-001`
  (`CapabilityEscalation`) documentés dans cette section.
- **Déclarations `@max_shape` sur les protocoles**, collectées par
  module dans la session du compilateur et appliquées aux coutures
  d'appel typées par protocole.
