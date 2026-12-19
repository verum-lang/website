---
sidebar_position: 1
title: Introduction
description: Découvrez la plateforme du langage Verum — langage, exécution, bibliothèques, outils et vérification — et choisissez un point de départ.
slug: "/fr/docs/intro"
locale: "fr"
canonicalId: "intro"
canonicalSha256: "5381eb992a1f48c5"
---

# La plateforme du langage Verum {#the-verum-language-platform}

**Verum réunit au sein d’une même plateforme un langage système, un moteur
d’exécution, une bibliothèque standard, des outils de développement et une
infrastructure de vérification.** Sa question de conception centrale est de
faire coopérer les types, la mémoire, les dépendances, les contrats et
l’architecture tout au long de la vie d’un programme.

Vous pouvez commencer avec des fonctions ordinaires, des enregistrements et du
filtrage par motif. Les raffinements expriment des contraintes sur les valeurs ;
les contextes nomment les dépendances ; les contrats et les preuves vous
permettent d’énoncer et de vérifier des propriétés plus fortes. L’ambition de la
plateforme est de relier ces couches suffisamment étroitement pour qu’une
assertion sur un système puisse être reliée à la fois à son implémentation et à
sa validation.

## Choisir un point de départ {#choose-a-starting-point}

| Votre objectif | Commencez ici | Poursuivez avec |
|----------------|---------------|-----------------|
| Exécuter un programme | [Installation](/fr/docs/getting-started/installation) | [Votre première heure](/fr/docs/getting-started/first-hour) |
| Apprendre la syntaxe | [Tour d’horizon du langage](/fr/docs/getting-started/tour) | [Référence du langage](/fr/docs/language/overview) |
| Construire une application | [Structure d’un projet](/fr/docs/getting-started/project-structure) | [Bibliothèque standard](/fr/docs/stdlib/overview) |
| Ajouter des vérifications de correction | [Types de raffinement](/fr/docs/language/refinement-types) | [Contrats](/fr/docs/verification/contracts) |
| Comprendre l’exécution | [Niveaux d’exécution](/fr/docs/architecture/runtime-tiers) | [Pipeline de compilation](/fr/docs/architecture/compilation-pipeline) |
| Analyser un diagnostic | [Diagnostics](/fr/docs/reference/diagnostics) | [Référence CLI](/fr/docs/reference/cli-commands) |

## Comment les couches s’articulent {#how-the-layers-fit-together}

### Langage et données {#language-and-data}

Les enregistrements, les types somme et le filtrage exhaustif modélisent votre
domaine. Les protocoles et la généricité expriment des comportements
réutilisables. `List`, `Map`, `Set` et `Text` fournissent un vocabulaire commun de
collections, tandis que `Result` et `Maybe` représentent les opérations
faillibles et les valeurs optionnelles.

Commencez par les [types](/fr/docs/language/types), puis explorez les
[protocoles](/fr/docs/language/protocols) et la
[généricité](/fr/docs/language/generics). Les noms de types qualifiés identifient
le module propriétaire d’une déclaration ; deux enregistrements dotés de champs
identiques peuvent tout de même constituer des types différents.

### Exécution et mémoire {#execution-and-memory}

Le compilateur abaisse le code source vers du bytecode Verum. L’interpréteur
exécute ce bytecode directement, tandis que la compilation AOT via LLVM le
compile en un programme natif. Utilisez des modes explicites lorsque vous
comparez les comportements :

```bash
verum run --tier interpret events.vr
verum run --tier aot events.vr
```

Les modes partagent un même langage et une même représentation intermédiaire,
mais leur couverture d’implémentation doit être évaluée pour la charge de travail
que vous utilisez. Le [guide d’exécution](/fr/docs/architecture/runtime-tiers)
explique la sélection des modes et leurs limitations.

Les qualificateurs de référence décrivent la politique d’accès et de
vérification. Ils sont distincts du mode d’exécution ainsi que de la possession
ou de la libération des ressources. Lisez le
[guide des références](/fr/docs/language/references) avant de vous appuyer sur un
qualificateur de référence pour exprimer une garantie de durée de vie.

### Dépendances, concurrence et bibliothèques {#dependencies-concurrency-and-libraries}

La clause `using [...]` d’une fonction nomme les contextes dont elle a besoin.
Cela intègre des dépendances telles que la journalisation et les horloges
directement dans son interface. Voir le
[système de contextes](/fr/docs/language/context-system).

Les API asynchrones comportent également des contrats d’exécution. Dans
l’implémentation actuelle, l’appel d’une fonction asynchrone démarre l’exécution
de son corps de manière immédiate ; ne supposez pas que le passage d’un
résultat déjà calculé à un wrapper de délai d’expiration ou d’annulation rende
l’opération d’origine interruptible. Le
[guide asynchrone](/fr/docs/language/async-concurrency) explique les frontières
d’exécution des opérations.

La [bibliothèque standard](/fr/docs/stdlib/overview) couvre les collections
fondamentales, les entrées/sorties, la concurrence et les modules applicatifs.
Appuyez-vous sur la référence et le statut documenté de chaque module pour
évaluer son API et les chemins pris en charge.

### Contrats, preuves et architecture {#contracts-proofs-and-architecture}

Les raffinements associent des prédicats aux types. Les contrats expriment des
préconditions et des postconditions. Les paramètres de vérification déterminent
si une obligation est contrôlée pendant l’exécution, déchargée statiquement ou
accompagnée d’un certificat. Les vérifications à l’exécution ont un coût à
l’exécution ; les garanties issues des preuves dépendent de la propriété, des
constructions prises en charge et des hypothèses énoncées.

Lisez [contrats](/fr/docs/verification/contracts) pour les propriétés de niveau
applicatif, [preuves](/fr/docs/verification/proofs) pour le travail de preuve
explicite, et le [noyau de confiance](/fr/docs/architecture/trusted-kernel) pour
la frontière de vérification. La vérification d’une propriété ne certifie pas à
elle seule le compilateur, les bibliothèques ou l’environnement de déploiement.

[L’architecture comme types](/fr/docs/architecture-types) étend la même idée aux
capacités, aux dépendances et aux invariants de frontière. Les assertions
architecturales et leur statut de cycle de vie rendent la structure visée
inspectable.

### Outils et boucle de développement {#tools-and-the-development-loop}

La CLI réunit la compilation et l’exécution avec des commandes de formatage, de
test et d’analyse. L’intégration dans l’éditeur s’appuie sur le serveur de
langage. Commencez par les [outils CLI](/fr/docs/tooling/cli), la
[prise en charge des éditeurs](/fr/docs/tooling/lsp) ou la
[référence des commandes](/fr/docs/reference/cli-commands).

## Implémentation actuelle {#current-implementation}

**Limitations connues :** la couverture de l’interpréteur et celle de la
compilation AOT native ne sont pas interchangeables. La destruction native des
ressources ainsi que certaines combinaisons de types génériques et appelables
importés présentent encore des lacunes de correction ouvertes. La présence d’une
API, une vérification de types réussie ou une exécution réussie sous
l’interpréteur n’établit pas que le même programme est prêt pour un déploiement
natif. Consultez le [guide d’exécution](/fr/docs/architecture/runtime-tiers) et
les [références](/fr/docs/language/references) pour connaître les contrats
concernés.

Pour une évaluation concrète, consignez la version de la chaîne d’outils, la
cible, le mode d’exécution et les paramètres ; exercez les chemins de succès et
d’échec du programme dans cette configuration. Vérifiez la sortie observable et
le comportement des ressources en plus du code de sortie du processus. Conservez
ces vérifications avec l’application afin que les évolutions de la chaîne
d’outils puissent être évaluées par rapport aux mêmes exigences.

La fiabilité industrielle est l’objectif d’ingénierie de la plateforme. La
maturité opérationnelle est une propriété d’une configuration prise en charge et
d’une charge de travail validée, assortie de limites explicites et de preuves à
l’appui des garanties dont vous dépendez.
