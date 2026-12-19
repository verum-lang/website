---
id: "page:/fr/blog/verum-examined"
slug: "/fr/blog/verum-examined"
title: "Verum à l'examen : rendre l'intention d'un programme vérifiable"
description: "Les agents IA facilitent la production conjointe de code, de tests et d'explications. Ils facilitent également l'apparition d'un même malentendu dans les trois. Une explication convaincante et une suite de tests verte"
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "fr"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9026aa5a4b5bc8a"
---

# Verum à l’examen : rendre l’intention d’un programme vérifiable {#verum-examined-making-program-intent-checkable}

*Publié le 2026-04-17 · Équipe Verum*

Les agents IA facilitent la production conjointe de code, de tests et d’explications. Ils facilitent également l’apparition d’un même malentendu dans les trois. Une explication convaincante et une suite de tests verte peuvent s’accorder avec une implémentation tout en contredisant l’exigence initiale.

Verum est une plateforme de langage développée autour d’une réponse concrète : exprimer une plus grande part de l’intention d’un programme sous des formes vérifiables par des outils, et rendre explicite la portée de chaque résultat. La programmation système, les contrats, les déclarations de théorèmes, l’analyse architecturale et le rejeu de preuves s’inscrivent dans un flux de travail unifié.

Telle est l’orientation de la plateforme. Il ne s’agit pas d’affirmer que chaque programme Verum, chaque opération de la bibliothèque standard, chaque backend ou chaque corpus mathématique est déjà vérifié. Comprendre Verum suppose de comprendre à la fois ses mécanismes et les frontières qui les séparent.

## Une surface de langage qui expose l’intention {#a-language-surface-that-exposes-intent}

Verum repose sur des enregistrements, des variantes, des protocoles, des fonctions, des modules et des dépendances explicites. Un enregistrement s’introduit avec `type … is`, une implémentation de protocole avec `implement` et une dépendance de module avec `mount`. Les attributs de compilation utilisent `@` ; il n’existe aucun suffixe d’invocation de macro à la manière de Rust.

La [grammaire](https://github.com/verum-lang/verum/blob/main/grammar/verum.ebnf) constitue la référence syntaxique. Elle est plus précise que le slogan selon lequel Verum ne comporterait que trois mots-clés : `let`, `fn` et `is` forment le vocabulaire central, mais d’autres mots de contrôle de flux et mots réservés le sont également dans des positions précises. Une syntaxe familière issue d’un autre langage n’est pas automatiquement valide en Verum.

Le principe directeur est l’honnêteté sémantique. Un nom doit expliquer un concept ; une annotation doit créer une obligation traçable ; un diagnostic doit indiquer ce qui a échoué. C’est un standard à l’aune duquel l’implémentation doit être testée, et non une garantie obtenue du simple fait d’énoncer le principe.

## Les types et les contrats rendent les exigences inspectables {#types-and-contracts-make-requirements-inspectable}

Un raffinement ajoute un prédicat à un type. Par exemple, une valeur de port peut porter son intervalle autorisé :

```verum
type Port is Int { 1 <= self && self <= 65535 };

fn preserve_port(port: Port) -> Port {
    port
}
```

L’avancée utile consiste à déplacer cet intervalle depuis des commentaires épars vers une API. La décharge effective d’une obligation donnée dépend du mode de vérification, du fragment d’expression pris en charge et du chemin de preuve emprunté. Un prédicat arbitraire portant sur une collection, un appel étranger ou une fonction récursive ne devient pas décidable du simple fait d’apparaître entre accolades.

Verum propose également des contrats `requires` et `ensures`, des déclarations de théorèmes et des tactiques telles que `omega`, `simp` et `auto`. Celles-ci offrent différentes manières d’exprimer et de décharger des obligations. Les noms des tactiques décrivent une interface utilisateur ; ils n’impliquent ni des algorithmes identiques ni une complétude équivalente à celle de tactiques portant le même nom dans un autre assistant de preuves. Voir la [réflexion des raffinements](/fr/docs/verification/refinement-reflection) pour connaître le lien pris en charge entre corps de fonctions et expressions logiques.

Pour le code système, l’interprétation arithmétique est déterminante. Un théorème portant sur des entiers mathématiques n’établit pas automatiquement le comportement d’une opération machine à largeur fixe. Le dépassement de capacité, le signe, la troncature et le backend sélectionné doivent figurer dans la sémantique pertinente. De même, une assertion portant sur un tas requiert une sémantique de propriété et d’agencement mémoire, et pas seulement une adresse entière.

## Les résultats de vérification ont des significations distinctes {#verification-results-have-different-meanings}

Verum prend en charge des stratégies de vérification incluant `runtime`, `static`, `formal`, `thorough` et `certified`. Le [pipeline de vérification](/fr/docs/architecture/verification-pipeline) décrit leur implémentation et les chemins pris en charge. Le choix d’une stratégie exprime une demande de niveau de contrôle ; un nom plus ambitieux ne constitue pas une preuve que chaque obligation demandée a été traitée.

Trois distinctions importent en pratique :

| Résultat | Ce qu’il établit | Ce qui nécessite encore des preuves |
|---|---|---|
| Un fichier source est analysé et typé | Le programme accepté satisfait les contrôles exécutés | Le comportement attendu, les contrats omis et les chemins d’exécution |
| Une tactique décharge une proposition | Le but déclaré découle de ce chemin de recherche de preuve et de ses hypothèses | Un certificat rejouable et la correspondance avec l’exigence visée |
| Un noyau accepte un artefact de preuve | La proposition encodée découle de ce noyau et de sa frontière d’axiomes | Le fait que la proposition modélise l’implémentation et l’artefact déployé |

Le compilateur opère lui-même cette distinction : [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) représente des métadonnées de vérification, et non un certificat rejouable par un noyau. Sur le chemin de preuve activé avec SMT, une preuve de théorème écrite qui échoue provoque une erreur de compilation ; une preuve admise (`admitted`) émet un avertissement de preuve incomplète. Ces issues doivent rester distinctes dans une politique de mise en production.

Le rejeu externe fournit une autre frontière utile. Les modèles Lean de Verum couvrent des lois exactes de probabilité finie, des transitions d’état, des relations de propriété et des encodages injectifs. Certains disposent d’adaptateurs comparant des exports natifs figés au modèle. Il s’agit d’un travail de vérification concret, mais ni un format d’export ni un rejeu fini réussi ne prouve l’exactitude arbitraire de la chaîne source vers le code machine. Voir la [vérification différentielle à trois noyaux](/fr/docs/architecture/three-kernel-differential) pour une distinction connexe : des implémentations indépendantes peuvent révéler des désaccords, tandis que leur accord seul ne prouve pas qu’une spécification partagée soit juste.

## La sûreté mémoire dispose d’un modèle de coût explicite {#memory-safety-has-an-explicit-cost-model}

Le vocabulaire des références en Verum sépare trois choix :

| Forme de référence | Discipline visée |
|---|---|
| `&T`, `&mut T` | Références générationnelles à capacités (CBGR), avec validation à l’exécution lorsque nécessaire |
| `&checked T` | Référence dont les conditions de sûreté requises sont établies par l’analyse du compilateur |
| `&unsafe T` | Responsabilité explicite de la sûreté en dehors de ces garanties automatiques |

Les identités générationnelles aident à détecter les références obsolètes ; les capacités décrivent les opérations autorisées. L’analyse du compilateur peut éliminer les vérifications lorsque les conditions nécessaires sont établies. Il s’agit d’un compromis d’ingénierie entre raisonnement statique, contrôles à l’exécution et frontières explicites non sûres (`unsafe`).

Il n’est pas pertinent d’attribuer un coût universel en nanosecondes à une forme de référence. Le résultat dépend de la cible, de l’optimisation, du profil d’accès, de l’instrumentation et des vérifications qui subsistent réellement. La présence d’un type CBGR ne prouve pas non plus que chaque intrinsèque produisant un pointeur, chaque appel étranger ou chaque abaissement AOT en préserve la représentation. La [référence sur la sûreté mémoire](/fr/docs/language/cbgr) et les tests spécifiques aux backends constituent les lieux appropriés pour évaluer un usage concret.

## Dépendances, calcul et architecture répondent à des questions différentes {#dependencies-computation-and-architecture-answer-different-questions}

Une clause `using [...]` décrit les fournisseurs de contexte dont une fonction a besoin. Les propriétés de fonction décrivent des aspects de son calcul. Les capacités architecturales décrivent les opérations et les frontières autorisées. Ces dimensions sont liées, mais l’une ne saurait se substituer à une autre.

Par exemple, injecter un fournisseur de base de données indique où une opération obtient une dépendance. Cela n’établit ni l’autorisation, ni l’atomicité d’une transaction, ni la sûreté d’une annulation. Une déclaration architecturale peut rendre ces obligations visibles ; un contrat ou un modèle de transitions doit décrire le comportement pertinent ; l’implémentation et ses chemins d’échec doivent y satisfaire.

Le langage et la bibliothèque standard comportent des mécanismes de concurrence, d’annulation, de supervision et d’environnements d’exécution. Leur existence est utile, mais une déclaration ou une structure de données d’exécution n’est pas une preuve de tolérance aux pannes. Un service requiert toujours une validation de l’ordonnancement, de l’épuisement des ressources, des E/S partielles, de l’arrêt et de la reprise sur le chemin d’exécution choisi. Voir [l’architecture en tant que types](/fr/blog/architecture-as-types) sur la manière dont déclarations et preuves doivent interagir.

## Une seule architecture de compilation, des exécutions validées séparément {#one-compilation-architecture-separately-validated-executions}

Verum suit une approche VBC-first : le pipeline principal de compilation produit du Verum Bytecode (VBC), qui est interprété ou abaissé via le backend natif. Partager le frontend réduit la duplication de la machinerie du langage. Cela ne rend pas l’interpréteur et l’implémentation AOT équivalents par construction.

Chaque opération exige toujours une représentation, une distribution (`dispatch`), un comportement en cas d’échec et une interaction plateforme cohérents. Les tests différentiels, les contrôles de contrat d’intrinsèques et le refus explicite des opérations non prises en charge aident à détecter toute divergence. Un test réussi dans l’interpréteur constitue une preuve pour cette exécution ; une affirmation sur l’exécution native nécessite sa propre exécution ou un argument de correspondance justifié. Le [pipeline de compilation](/fr/docs/architecture/compilation-pipeline) explique cette séparation.

La bibliothèque standard est largement écrite en Verum et appelle des intrinsèques d’exécution et des interfaces système. L’exigence stricte **sans libc (`no-libc`) s’applique aux artefacts AOT générés**, sous réserve de l’exception documentée pour l’ABI système de macOS. La CLI hôte et l’interpréteur peuvent utiliser les bibliothèques de base du système d’exploitation et répondent à une exigence distincte de portabilité sur système propre. La [référence no-libc](/fr/docs/architecture/no-libc-architecture) recense les lacunes d’implémentation et les contrôles d’artefacts ; une politique au niveau du code source ne remplace pas l’inspection d’un binaire produit.

## Paquets et fondements exigent une frontière de confiance auditable {#packages-and-foundations-need-an-auditable-trust-boundary}

Un `cog` est l’unité de paquet de Verum. Empaqueter le code avec ses métadonnées de types, sa provenance, ses signatures et ses artefacts de preuve fait partie de l’orientation de la plateforme. Ces éléments établissent des propriétés différentes : une signature peut authentifier un artefact, tandis qu’une preuve porte sur une proposition. L’une n’établit pas l’autre.

De même, une annotation de cadre formel enregistre une dépendance logique ; elle ne démontre pas les mathématiques citées. Un corpus de preuves doit exposer ses hypothèses, les énoncés des théorèmes vérifiés, les obligations non résolues et les résultats de rejeu. La prise en charge de constructions dépendantes ou cubiques, de profils de fondements architecturaux ou d’une cible d’exportation étrangère ne certifie ni l’ensemble d’un cadre mathématique ni toute traduction entre fondements.

La question pertinente pour un consommateur est précise : quel énoncé a été vérifié, sous quels axiomes, par quel vérificateur et vis-à-vis de quel artefact ? Les recommandations de Verum sur les [corpus de preuves](/fr/docs/verification/proof-corpora) et la discussion sur le [noyau de confiance](/fr/docs/verification/trusted-kernel) doivent être lues avec cette question à l’esprit.

## La plateforme que nous construisons {#the-platform-we-are-building}

L’objectif est de permettre à un développeur d’énoncer un invariant une seule fois et de le réutiliser à travers l’implémentation, les tests, la preuve, l’optimisation et la distribution. Les agents IA peuvent alors proposer des candidats de code et de preuve tandis que des obligations vérifiées mécaniquement encadrent ce qui vaut achèvement.

Rendre cette approche productive exige davantage que l’ajout d’une syntaxe de théorème. Cela suppose des bibliothèques de contrats exploitables, des modèles exacts d’effets sur l’état du programme, des diagnostics fiables, une vérification incrémentale abordable et une correspondance entre les preuves et le code exécuté. Ce sont des responsabilités d’implémentation actives.

Verum doit gagner la confiance en rendant ses éléments de preuve inspectables et ses garanties manquantes visibles. La [visite guidée du langage](/fr/docs/getting-started/tour) en présente la surface ; [pourquoi un build vert ne suffit pas quand les agents écrivent les tests](/fr/blog/ai-agents-tests-and-proofs) explique le flux de vérification vers lequel tend cette plateforme.
