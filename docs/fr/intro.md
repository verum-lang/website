---
sidebar_position: 1
title: Introduction
description: Explorez la plateforme du langage Verum — langage, exécution, bibliothèques, outils et vérification — et choisissez un point de départ.
slug: "/fr/docs/intro"
locale: "fr"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# La plateforme du langage Verum {#the-verum-language-platform}

**Verum réunit un langage système, un moteur d’exécution, une bibliothèque standard,
des outils de développement et une infrastructure de vérification au sein d’une même plateforme.** Sa
question de conception centrale est de faire coopérer les types, la mémoire, les dépendances,
les contrats et l’architecture tout au long de la vie d’un programme.

Vous pouvez commencer par des fonctions ordinaires, des enregistrements et du filtrage par motif.
Les raffinements expriment des contraintes sur les valeurs ; les contextes nomment les dépendances ;
les contrats et les preuves vous permettent d’énoncer et de vérifier des propriétés plus fortes. L’ambition
de la plateforme est de relier ces couches suffisamment étroitement pour qu’une
assertion sur un système puisse être tracée à la fois jusqu’à son implémentation et jusqu’à sa
validation.

## Verum en 30 secondes {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Enregistrez ce code sous le nom `order.vr` et exécutez `verum run --interp order.vr`
(`--interp` est un raccourci pour `--tier interpret`, ce qui affiche
`Order 1 paid: 42`) ou `verum verify order.vr` pour décharger statiquement les
raffinements `Positive`. Une forme unifiée `type ... is`
couvre les types de raffinement, les enregistrements et les types sommes ; `implement` attache
des méthodes ; `match` vérifie l’exhaustivité ; `print(f"...")` formate et
écrit la sortie sans syntaxe de macro.

## Choisir un point de départ {#choose-a-starting-point}

| Votre objectif | Commencer ici | Continuer avec |
|----------------|---------------|----------------|
| Venir de Rust, TypeScript, Go ou C++ | [Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model) | [Guides de migration](/fr/docs/migrating/from-rust) |
| Exécuter un programme | [Installation](/fr/docs/getting-started/installation) | [Votre première heure](/fr/docs/getting-started/first-hour) |
| Apprendre la syntaxe | [Tour d’horizon du langage](/fr/docs/getting-started/tour) | [Référence du langage](/fr/docs/language/overview) |
| Construire une application | [Structure d’un projet](/fr/docs/getting-started/project-structure) | [Bibliothèque standard](/fr/docs/stdlib/overview) |
| Ajouter des vérifications de correction | [Types de raffinement](/fr/docs/language/refinement-types) | [Contrats](/fr/docs/verification/contracts) |
| Comprendre l’exécution | [Niveaux d’exécution](/fr/docs/architecture/runtime-tiers) | [Pipeline de compilation](/fr/docs/architecture/compilation-pipeline) |
| Analyser un diagnostic | [Diagnostics](/fr/docs/reference/diagnostics) | [Référence CLI](/fr/docs/reference/cli-commands) |

## Comment les couches s’articulent {#how-the-layers-fit-together}

### Langage et données {#language-and-data}

Les enregistrements, les types sommes et le filtrage par motif exhaustif modélisent votre domaine. Les protocoles
et les génériques expriment des comportements réutilisables. `List`, `Map`, `Set` et `Text`
fournissent un vocabulaire commun de collections, tandis que `Result` et `Maybe`
représentent les opérations faillibles et les valeurs optionnelles.

Commencez par les [types](/fr/docs/language/types), puis explorez
les [protocoles](/fr/docs/language/protocols) et
les [génériques](/fr/docs/language/generics). Les noms de types qualifiés identifient le
module propriétaire d’une déclaration ; deux enregistrements aux champs identiques peuvent
toutefois être des types distincts.

### Exécution et mémoire {#execution-and-memory}

Le compilateur abaisse le code source en bytecode Verum. L’interpréteur exécute
directement ce bytecode, tandis que l’AOT LLVM le compile en un programme natif.
Utilisez des modes explicites pour comparer les comportements :

```bash
verum run --tier interpret events.vr   # raccourci : verum run --interp events.vr
verum run --tier aot events.vr         # raccourci : verum run --aot events.vr
```

`--interp` et `--aot` sont des raccourcis pour `--tier interpret` et
`--tier aot`. Les modes partagent un même langage et une même
représentation intermédiaire, mais leur couverture d’implémentation doit
être évaluée pour la charge de travail que vous utilisez. Le
[guide d’exécution](/fr/docs/architecture/runtime-tiers) explique la
sélection des modes et leurs limitations.

Les qualificateurs de référence décrivent la politique d’accès et de vérification. Ils sont
distincts du mode d’exécution ainsi que de la propriété ou de la libération des ressources.
Lisez le [guide des références](/fr/docs/language/references) avant de vous fier à un
qualificateur de référence pour exprimer une garantie de durée de vie.

### Dépendances, concurrence et bibliothèques {#dependencies-concurrency-and-libraries}

La clause `using [...]` d’une fonction nomme les contextes dont elle a besoin. Cela rend
des dépendances telles que la journalisation et les horloges partie intégrante de son interface. Voir le
[système de contextes](/fr/docs/language/context-system).

Les API asynchrones ont également des contrats d’exécution. Dans l’implémentation actuelle,
l’appel d’une fonction asynchrone démarre l’exécution de son corps de manière immédiate ; ne supposez pas que
passer un résultat déjà calculé à un enveloppeur de délai d’expiration ou d’annulation
rende l’opération d’origine interruptible. Le
[guide asynchrone](/fr/docs/language/async-concurrency) explique les frontières d’opération.

La [bibliothèque standard](/fr/docs/stdlib/overview) couvre les collections fondamentales,
les E/S, la concurrence et les modules applicatifs. Utilisez la référence et le statut documenté
de chaque module pour évaluer son API et les chemins pris en charge.

### Contrats, preuves et architecture {#contracts-proofs-and-architecture}

Les raffinements placent des prédicats sur les types. Les contrats expriment des exigences et
des postconditions. Les paramètres de vérification déterminent si une obligation est
vérifiée à l’exécution, déchargée statiquement ou accompagnée d’un
certificat. Les vérifications à l’exécution ont un coût à l’exécution ; les garanties de preuve dépendent
de la propriété, des constructions prises en charge et des hypothèses énoncées.

Lisez [contrats](/fr/docs/verification/contracts) pour les propriétés de niveau
applicatif, [preuves](/fr/docs/verification/proofs) pour le travail explicite sur les preuves,
et le [noyau de confiance](/fr/docs/architecture/trusted-kernel) pour la
frontière de vérification. La vérification d’une propriété ne certifie pas à elle seule
le compilateur, les bibliothèques ou l’environnement de déploiement.

[L’architecture comme types](/fr/docs/architecture-types) étend la même idée
aux capacités, aux dépendances et aux invariants de frontière. Les assertions architecturales
et leur statut de cycle de vie rendent la structure visée inspectable.

### Outils et boucle de développement {#tools-and-the-development-loop}

La CLI rassemble compilation et exécution avec des commandes de
formatage, de test et d’analyse. Pour disposer d’un espace de travail
local intégré réunissant un éditeur, une vue d’architecture des sources et
des résultats d’exécution liés aux sources, lancez **Verum Studio** avec
`verum studio .` (voir la [présentation de Studio](/fr/studio) et le
[manuel de Studio](/fr/docs/tooling/studio)). L’intégration dans l’éditeur
utilise le serveur de langage. Commencez par les [outils CLI](/fr/docs/tooling/cli),
le [support d’éditeur](/fr/docs/tooling/lsp), ou la
[référence des commandes](/fr/docs/reference/cli-commands).

## Implémentation actuelle {#current-implementation}

**Limitations connues :** la couverture de l’interpréteur et celle de l’AOT natif
ne sont pas interchangeables. La destruction native des ressources et certaines
combinaisons de types génériques et appelables importés présentent encore des
lacunes de correction ouvertes. La présence d’une API, une vérification de types réussie ou une exécution
réussie dans l’interpréteur n’établit pas que le même programme est prêt pour un
déploiement natif. Consultez le [guide d’exécution](/fr/docs/architecture/runtime-tiers)
et les [références](/fr/docs/language/references) pour les contrats concernés.

Pour une évaluation concrète, consignez la version de la chaîne d’outils, la cible,
le mode d’exécution et les paramètres ; exercez les chemins de succès et d’échec
du programme dans cette configuration. Vérifiez la sortie observable et le comportement
des ressources ainsi que le code de sortie du processus. Conservez ces vérifications avec
l’application afin que les évolutions de la chaîne d’outils puissent être évaluées au regard des
mêmes exigences.

La fiabilité industrielle est l’objectif d’ingénierie de la plateforme. La maturité de déploiement est
une propriété d’une configuration prise en charge et d’une charge de travail validée, assortie de
limites explicites et de preuves étayant les garanties dont vous dépendez.
