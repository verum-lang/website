---
id: "page:/fr/blog/architecture-as-types"
slug: "/fr/blog/architecture-as-types"
title: "Quand peut-on considérer une écriture comme terminée ?"
description: "Les types architecturaux de Verum peuvent signaler un appel réseau imprévu. Pour savoir si la version 42 résiste à une panne, il faut aussi tester la reprise."
publishedAt: "2026-04-25"
authors: ["Équipe Verum"]
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "fr"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "81df8504bd808143"
---

# Quand peut-on considérer une écriture comme terminée ? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog d’ingénierie de Verum](/fr/blog) · 2 / 3 · *Publié le 2026-04-25 · Équipe Verum*

Le client voit s’afficher « Version 42 enregistrée ». Il actualise la page et retrouve la version 42. Le serveur subit une coupure de courant. À la reprise, le même client lit la version 41.

Un agent d’IA a réduit le temps d’enregistrement. Le service annonce désormais le succès de l’opération avant que la base de données ait confirmé la persistance de la transaction. Le gestionnaire de requêtes et son test lisent dans le même cache. Le test aussi va plus vite.

## Quelle promesse le service a-t-il faite ? {#start-with-questions-the-system-must-answer}

Un seul client peut modifier le document. La version 41 est sur disque. Le client envoie le nouveau contenu avec la clé de requête `k`. Aucune autre modification ne suit. **Si le client reçoit la confirmation de la version 42, un nouveau lecteur doit retrouver après la reprise exactement les octets envoyés, sous le numéro 42.** On suppose que le stockage conserve les transactions validées en cas de coupure de courant.

Le délai d’attente peut aussi expirer. Le client ignore alors si la transaction a abouti. Dans notre service, si elle a abouti, renvoyer les mêmes octets avec la même clé `k` doit rendre le même numéro de version. Le service doit refuser cette clé si le contenu change.

## Ce que voit le compilateur {#what-the-compiler-actually-checks}

Les types architecturaux aident à distinguer le droit d’écrire des garanties offertes par le service. Le module de publication doit pouvoir écrire dans la base des versions. Voici le contenu du fichier `publisher.vr` pour un premier contrôle de la déclaration.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

Le système de types architecturaux de Verum (ATS-V) consigne cette exigence dans la description `Shape` du module. Le [guide de référence](/fr/docs/architecture-types/primitives) et les [déclarations de types](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) distinguent les capacités dont dépend le module de celles qu’il expose. Omettre `requires` laisse cette contrainte indéterminée. Écrire `requires = []` interdit explicitement toutes les capacités contrôlées au moyen de cette liste.

Supposons qu’une fonction auxiliaire commence à envoyer des notifications par HTTP. À la compilation, [l’analyse architecturale](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs) suit les opérations reconnues le long des appels locaux et exploite les résumés disponibles des fonctions importées. Si elle repère une requête HTTP sortante, la liste ci-dessus entraîne un avertissement `CapabilityEscalation`. Un appel à une bibliothèque externe peut lui échapper. Pour avancer l’envoi de la réponse, les capacités initiales suffisent.

## Trois contrôles du module de publication {#three-axes-three-different-obligations}

Introduisons trois changements séparément. À chacun correspond [un contrôle différent](/fr/docs/architecture-types/orthogonality).

| Modification | Où chercher l’erreur |
|---|---|
| Ajouter des requêtes HTTP sortantes au module d’écriture | ATS-V compare les capacités déduites à la liste explicite `requires`. |
| Lire des données sur disque dans la fonction `pure fn` qui calcule le numéro de version | Les propriétés de calcul de la fonction révèlent le conflit entre `IO` et la pureté. |
| Appeler une fonction qui déclare `using [Database]` sans fournir ni transmettre ce contexte | Le vérificateur de contextes cherche un fournisseur au point d’appel. |

Une doublure de test de `Database` peut accepter toutes les écritures et tout oublier à l’arrêt. Les trois contrôles peuvent réussir.

## Que prouvent les éléments fournis ? {#lifecycle-labels-must-follow-evidence}

Exécutez `verum arch check publisher.vr --strict --format json`. Cherchez `example.publisher` dans `modules`. Vérifiez que `annotated` vaut `true` et que le nom de la base figure dans `shape.requires`. La commande contrôle la déclaration. Elle accepte cet exemple alors que le fichier ne contient aucune fonction d’écriture.

Remplacez uniquement `Lifecycle.Definition` par `Lifecycle.Theorem("1.0")` et relancez la commande. Elle échoue avec le diagnostic `CveIncomplete`. Il manque un témoin constructif, une stratégie de vérification et un artefact exécutable. Même une fois ces champs remplis, une question demeure. Quelle proposition a-t-on démontrée ?

Le contrat « en cas de succès, l’écriture a été mise en file d’attente » pourrait être respecté malgré le défaut. La [chaîne de vérification](/fr/docs/architecture/verification-pipeline) travaille sur la postcondition qu’on lui fournit. Pour notre service, le modèle doit relier la réponse à l’enregistrement persistant associé à `k`, numéro de version et octets compris.

## Provoquer une panne de part et d’autre du *commit* {#architectural-analysis-has-a-model-boundary}

Une seule transaction enregistre les octets, actualise la version courante et associe `k` à 42. Suspendons l’écriture à chacune des étapes suivantes et simulons la perte des données en mémoire volatile. Relisons le document avec une nouvelle connexion et un cache vide.

| Moment de la panne | Résultat attendu |
|---|---|
| Avant le *commit*, la version 42 étant encore en mémoire seulement | On retrouve la 41. Si le client a déjà reçu la confirmation de la 42, le service est en défaut. |
| Après la validation durable, avant réception de la réponse | On retrouve la 42. Une nouvelle requête avec `k` renvoie la 42 sans créer de version 43. |
| Après réception de la confirmation | On retrouve la version 42 et les octets d’origine sans renvoyer la requête. |

Pour le contrôle négatif, envoyez délibérément la confirmation dès la première étape. Le test doit échouer à cet endroit. Redémarrer le processus peut laisser intact le cache de pages du système d’exploitation. Simuler une coupure électrique exige de pouvoir écarter les écritures qui n’ont pas encore atteint le disque.

## Comment lire le rapport d’audit {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Lancez ces [commandes d’audit](/fr/docs/architecture-types/audit-protocol) séparément depuis le répertoire du projet.

```sh
verum audit --arch-corpus --format json
verum audit --bundle --format json
```

Dans `target/audit-reports/arch-corpus.json`, examinez `cogs` et les champs `annotated_mount_count` et `violations` de chaque entrée. L’analyse suit les liens qu’elle parvient à résoudre entre modules annotés. Elle peut omettre des fichiers ou des annotations en cas d’erreur d’analyse syntaxique. Avant de vous fier à un résultat de zéro infraction, cherchez le module de publication et ses dépendances attendues.

La commande avec `--bundle` peut échouer tout en produisant `target/audit-reports/bundle.json`. Même si `execution_status` vaut `completed`, consultez `checks_passed` et les erreurs de chaque contrôle dans `gates`. Le champ `proof_status` vaut `no_bound_proof_evidence`. Ce rapport ne prouve pas que le pilote de stockage déployé respecte la garantie de durabilité.

## Deux endroits à repérer dans le code {#the-direction-less-annotation-stronger-correspondence}

Demandez à l’agent de montrer l’opération à partir de laquelle la version 42 devient récupérable et la première ligne susceptible d’annoncer le succès au client. Demandez-lui ensuite de montrer comment le test échoue quand on inverse ces deux étapes.

[L’article sur les numéros de port](/fr/blog/verum-examined) transforme un cas limite en contrat. [L’exemple du prédicteur KT](/fr/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics) montre pourquoi le gain obtenu en fusionnant deux séquences particulières ne se généralise pas à toutes les paires de séquences.
