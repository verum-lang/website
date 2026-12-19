---
id: "page:/fr/blog/architecture-as-types"
slug: "/fr/blog/architecture-as-types"
title: "L'architecture en tant que types : des contrats qui survivent aux modifications écrites par des agents"
description: "Un module peut rester bien typé tout en violant sa raison d'être. Une couche de persistance peut acquérir une dépendance réseau inattendue. Un gestionnaire de requêtes peut renvoyer un succès avant que sa transaction ne soit durable"
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "fr"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "4282245282e5d85f"
---

# L’architecture en tant que types : des contrats qui survivent aux modifications écrites par des agents {#architecture-as-types-contracts-that-survive-agent-written-changes}

*Publié le 2026-04-25 · Équipe Verum*

Un module peut rester bien typé tout en violant sa raison d’être. Une couche de persistance peut acquérir une dépendance réseau inattendue. Un gestionnaire de requêtes peut renvoyer un succès avant que sa transaction ne soit durable. Une refactorisation peut préserver la sortie d’aujourd’hui tout en modifiant ce qu’une action ultérieure observe.

Ce sont des exigences architecturales. Les conserver uniquement en prose les rend faciles à négliger, surtout lorsqu’un agent IA modifie une petite partie d’un grand système avec un contexte incomplet. Le système de types architecturaux de Verum, ATS-V, confère à ces exigences une surface structurée et la relie à l’analyse du compilateur et aux audits.

La distinction est essentielle : **une déclaration consigne une affirmation ; l’analyse et les éléments de preuve déterminent ce que cette affirmation mérite**. Une annotation ne peut pas rendre un module correct simplement en le qualifiant de théorème.

## Commencer par les questions auxquelles le système doit répondre {#start-with-questions-the-system-must-answer}

L’architecture devient exploitable par les outils lorsqu’elle s’exprime sous forme de contraintes concrètes. Quelles opérations un module peut-il effectuer ? Quelles ressources peuvent franchir sa frontière ? Que doit fournir un appelant ? Quels états d’échec sont permis ? De quelles hypothèses dépend une preuve ?

ATS-V regroupe ces informations dans un `Shape`. Son vocabulaire inclut les concepts suivants :

| Concept | Question d’ingénierie |
|---|---|
| `Capability` | Quelles opérations et ressources sont autorisées ? |
| `Boundary` | Que peut traverser le bord d’un module, et sous quelles conditions ? |
| `Composition` | Quels composants peuvent être connectés ? |
| `Lifecycle` | Quel type d’affirmation est formulé, et quel est le degré de maturité de ses preuves ? |
| `Foundation` | Quelles hypothèses logiques ou quel profil de cadre formel sont déclarés ? |
| `Tier` | Quel environnement d’exécution est visé ? |
| `Stratum` | Quelle classification formelle est déclarée ? |
| `Shape` | Comment ces déclarations sont-elles combinées pour l’analyse ? |

La [référence des primitives](/fr/docs/architecture-types/primitives) décrit les vecteurs de ces informations. Les [déclarations sources](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) définissent l’API réelle. Un vocabulaire structuré rend les exigences inspectables ; il ne rend pas toute propriété de ce vocabulaire décidable.

Une petite déclaration peut débuter modestement :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition("1.0"),
)
module example.policy;
```

Cela déclare un profil de fondement, une strate et un cycle de vie. Cela ne fournit ni une preuve mathématique d’un fondement ni ne certifie un protocole de paiement. `Definition` est délibéré : attacher `Lifecycle.Theorem(...)` sans la preuve correspondante formulerait une affirmation plus forte, sans créer cette preuve.

## Ce que le compilateur vérifie réellement {#what-the-compiler-actually-checks}

La [phase architecturale](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs) traite les annotations `@arch_module` et émet des diagnostics depuis le vérificateur architectural. Elle extrait également des faits de capacité reconnus à partir des corps de fonctions et les propage via des résumés d’appels. Les graphes d’appels locaux et les résumés importés disponibles apportent donc des informations au-delà du texte de l’annotation.

C’est une orientation importante : les déclarations doivent contraindre le comportement inféré, plutôt qu’inventer des faits à son sujet. Leur couverture dépend toutefois de ce que l’extracteur reconnaît, des résumés disponibles et de la manière dont les appels et les frontières sont représentés. Une liste de capacités n’est pas un bac à sable du système d’exploitation, et l’inférence statique ne prouve pas qu’une fonction étrangère arbitraire respecte cette liste.

La sévérité des diagnostics compte également. Le compilateur traite une affirmation architecturale fausse comme une erreur lorsque le vérificateur peut démontrer la contradiction. Certaines **obligations non satisfaites sont des avertissements**, le jugement strict étant délégué à l’audit architectural et à sa politique CI. Les modules non annotés ne sont pas automatiquement soumis aux mêmes contrôles de déclaration. Par conséquent, une compilation ordinaire réussie ne saurait être interprétée comme une certification architecturale complète.

Cette séparation facilite une adoption graduelle sans faire disparaître les preuves manquantes. Une équipe doit décider quelles obligations bloquent la mise en production et exiger les vérifications correspondantes. Un avertissement que personne ne traite reste une obligation ouverte, même lorsque l’application compile.

## Trois axes, trois obligations différentes {#three-axes-three-different-obligations}

Les capacités, les propriétés de fonction et les fournisseurs de contexte sont faciles à confondre parce que tous peuvent apparaître près d’une déclaration de fonction. Ils répondent à des questions distinctes :

| Axe | Question | Exemple de garantie manquante |
|---|---|---|
| Capacité architecturale | Cette opération est-elle autorisée ici ? | La permission d’écrire n’établit pas l’atomicité |
| Propriété de fonction | Quel type de calcul le corps effectue-t-il ? | Être pure n’établit pas qu’une formule est correcte |
| Dépendance de contexte | Quel fournisseur doit être fourni ? | Recevoir un fournisseur de base de données n’établit pas l’autorisation |

La [référence sur l’orthogonalité](/fr/docs/architecture-types/orthogonality) explique cette distinction. Une conception robuste emploie ces axes ensemble et y ajoute les contrats qu’ils n’expriment pas.

Prenons la publication durable. Déclarer l’accès à une base de données et à un stockage d’objets ne montre pas qu’une version publiée reste lisible après un crash. La conception exige des états pour la préparation, l’installation durable, la validation et la visibilité en lecture. Elle doit spécifier qui possède les données provisoires, quelles transitions peuvent être retentées et ce qu’il advient si une annulation survient entre deux étapes.

Cette machine à états fournit des obligations qu’une déclaration de capacité seule ne peut exprimer. Des tests peuvent provoquer des crashs à des frontières choisies ; une preuve de transition peut établir un invariant sur toutes les transitions modélisées ; une vérification de correspondance native peut établir quelles opérations implémentées les réalisent. Chacun répond à une part différente de l’exigence de publication.

## Les étiquettes de cycle de vie doivent suivre les preuves {#lifecycle-labels-must-follow-evidence}

Le vocabulaire de cycle de vie d’ATS-V distingue les définitions, hypothèses, résultats conditionnels, postulats, interprétations, théorèmes et affirmations rétractées. La classification associée Constructif / Vérifiable / Exécutable aide à organiser les preuves attendues aux différents niveaux.

Ces étiquettes ne sont utiles que lorsque leur interprétation est explicite. Un postulat étend la frontière d’hypothèses. Un théorème conditionnel conserve ses hypothèses. Une définition introduit un objet. Un témoin exécutable démontre un cas. Aucun ne devient un théorème mathématique universel par un simple changement de métadonnées.

Un mode d’échec concret consiste en un enregistrement de drapeaux booléens tels que « lemme de capital vérifié » et « seuil vérifié ». Prouver que la conjonction de ces drapeaux implique l’un des drapeaux est logiquement valide. Cela ne dit rien sur la véracité du lemme de capital ou du seuil nommés. La preuve a certifié la structure booléenne de l’enregistrement, tandis qu’un lecteur risque d’accorder à tort ce crédit aux mathématiques sous-jacentes.

Le remède consiste à relier les objets mathématiques et propositions réels aux éléments de preuve. L’[exemple fini de KT](/fr/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics) montre pourquoi cela importe dans un corpus développé par des agents. Les métadonnées de cycle de vie doivent exposer cette distinction, et non l’obscurcir.

## L’analyse architecturale possède une frontière de modèle {#architectural-analysis-has-a-model-boundary}

ATS-V inclut des analyses de défauts architecturaux ainsi que des mécanismes supplémentaires pour les relations temporelles, contrefactuelles et de refactorisation. Ce sont des moyens utiles de poser des questions précises sur un modèle déclaré.

Un enregistrement temporel peut représenter un observateur, un événement ou un ordonnancement. Il n’établit pas qu’un événement en production s’est produit à l’instant physique enregistré. Un évaluateur contrefactuel peut comparer des alternatives modélisées. Il n’exécute pas chaque déploiement alternatif. Un analyseur peut reconnaître un motif de refactorisation et ses obligations de préservation déclarées. Reconnaître le motif ne prouve pas qu’un code source arbitraire préserve tout comportement observable.

Cette frontière est particulièrement importante pour les agents IA. Un agent peut produire des métadonnées plausibles pour tous ces concepts. Le résultat qui compte est la preuve obtenue à partir du modèle vérifié et son lien avec l’implémentation, et non le volume d’annotations générées.

Pour les systèmes à états, la préservation revêt souvent une forme temporelle : des états équivalents doivent rester équivalents après toute action permise. Une sortie égale à l’instant présent est plus faible. De telles exigences appartiennent à la sémantique de transition et aux obligations de preuve, aux côtés des déclarations architecturales qui les rendent découvrables.

## Les rapports d’audit sont des preuves structurées, pas un verdict global {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Des commandes telles que `verum audit --bundle` rassemblent les résultats des portails de contrôle configurés. Un consommateur doit examiner quels portails ont tourné, ce qu’ils ont vérifié, quels artefacts ils ont utilisés et quels résultats étaient manquants, indisponibles ou conditionnels. Un résumé booléen ne peut pas élargir la portée des vérifications sous-jacentes.

Un dossier d’audit utile relie :

1. L’exigence déclarée et son énoncé formel.
2. Les hypothèses, la sémantique prise en charge et les obligations non résolues.
3. Les identités des sources, des dépendances, de la configuration et des artefacts.
4. Le vérificateur, son résultat et toute preuve rejouable.
5. La correspondance d’implémentation et les preuves d’exécution lorsque nécessaire.

Il s’agit d’une discipline de revue, et non d’une promesse que tout export d’audit actuel fournit déjà l’intégralité de cette chaîne. Le [protocole d’audit](/fr/docs/architecture-types/audit-protocol) et le [pipeline de vérification](/fr/docs/architecture/verification-pipeline) décrivent les mécanismes individuels. La politique de mise en production doit s’appuyer sur leur portée réelle.

Une signature peut préserver la provenance d’un rapport sans rendre ses affirmations vraies. Répéter le même contrôle peut confirmer la reproductibilité sans ajouter de spécification indépendante. Faire intervenir plusieurs agents peut améliorer la revue tout en laissant une hypothèse partagée intacte. L’indépendance provient des preuves et de la méthode, non du simple nombre de participants.

## La direction : moins d’annotations, une correspondance plus forte {#the-direction-less-annotation-stronger-correspondence}

L’expérience visée pour le développeur est d’énoncer l’intention architecturale à une frontière pertinente et de laisser la plateforme dériver les obligations courantes. Les résumés de graphes d’appels devraient se composer ; les contrats réutilisables devraient éviter le code répétitif ; les changements ne devraient invalider que les preuves qu’ils affectent ; les diagnostics devraient montrer un contre-exemple ou la prémisse exacte manquante.

Pour une modification écrite par un agent, la revue devrait permettre de voir aisément si l’agent a modifié l’implémentation, affaibli l’exigence, ajouté une hypothèse ou contourné un contrôle. Ce sont des opérations différentes et elles doivent rester discernables même lorsque toutes produisent du code syntaxiquement valide.

Verum dispose déjà d’éléments de ce flux de travail : déclarations architecturales structurées, analyse des corps, vérification de contrats et de théorèmes, métadonnées de preuve explicites et rejeu externe ciblé. Une inférence complète à travers des frontières arbitraires de langage et de code étranger, une correspondance temporelle exhaustive et une chaîne de preuves automatiquement liée à l’artefact demeurent des objectifs plus larges.

L’architecture en tant que types réussit lorsqu’une exigence reste opposable à travers une refactorisation ordinaire, un correctif généré, une transformation du compilateur et une mise en production. Les diagrammes, les discussions de conception, les tests et le jugement opérationnel gardent toute leur importance. L’apport du langage est de rendre un plus grand nombre de leurs conclusions précises, réutilisables et difficiles à écarter silencieusement.
