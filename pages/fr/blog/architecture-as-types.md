---
id: "page:/fr/blog/architecture-as-types"
slug: "/fr/blog/architecture-as-types"
title: "Le cache indique la version 42. Que reste-t-il après un redémarrage ?"
description: "Déplacez une ligne dans un test Verum pour confirmer une écriture trop tôt. Si seule la clé de la requête se perd, pourquoi un nouvel essai créerait-il la version 43 ?"
publishedAt: "2026-04-25"
authors: ["Équipe Verum"]
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "fr"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# Le cache indique la version 42. Que reste-t-il après un redémarrage ? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog d’ingénierie de Verum](/fr/blog) · 2 / 3 · *Publié le 2026-04-25 · Équipe Verum*

```text
queued cache=42 recovered=41 ack=true
```

Cette ligne provient d’un test Verum qui échoue. Le client a reçu une confirmation pour la version 42. Une lecture via le cache renverrait 42. Un lecteur qui n’aurait accès qu’à la ligne validée en base obtiendrait 41.

Il suffit de déplacer une ligne de code pour produire cet écart. Nous allons envoyer la confirmation avant la validation de la transaction, puis essayer une seconde modification qui préserve le document mais perd l’information nécessaire pour traiter une nouvelle tentative. L’expérience se déroule entièrement en mémoire. Nous décidons précisément de l’état qui subsiste après chaque interruption.

## Qu’a-t-on promis au client ? {#start-with-questions-the-system-must-answer}

Prenons un seul document et un seul processus d’écriture. La version 41 contient `"red"`. Une requête portant la clé 7 demande de remplacer ce contenu par `"blue"`. Aucune modification ne suit. Nous avons trois exigences.

- Dès que le client a reçu confirmation du succès de l’écriture, on doit pouvoir récupérer la version 42 avec le contenu `"blue"`.
- Si la transaction a été validée mais que la réponse n’est pas parvenue au client, renvoyer la requête avec la même clé et le même contenu doit réutiliser la version 42. La même clé avec un contenu différent doit provoquer un conflit.
- En l’absence d’interruption, le client doit effectivement recevoir une réponse. Garder le silence suffirait à satisfaire la première condition.

Dans notre modèle, une seule transaction enregistre de façon atomique la version, la clé et le contenu. Le cache contient la ligne à écrire. Du côté du processus d’écriture, seule la valeur de `saved` subsiste après une interruption simulée. Le client garde lui-même une trace de la confirmation reçue dans `ack`. Une panne du processus d’écriture ne peut donc pas effacer une promesse déjà faite au client.

## Interrompre l’écriture à trois moments différents {#architectural-analysis-has-a-model-boundary}

Dans un répertoire vide, créez le fichier `tests/recovery.vr`. Chaque appel à `probe` vérifie ce que verraient deux lecteurs si l’écriture s’arrêtait à cet instant. L’exécution se poursuit pour couvrir le point d’interruption suivant au cours du même essai. La fonction qui traite une nouvelle tentative reçoit uniquement la ligne conservée et la requête entrante. Elle renvoie la marche à suivre.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

L’interpréteur affiche trois lignes et se termine sans erreur.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Regardez les deux premières lignes. Le client qui attend une réponse voit la même chose dans les deux cas. Il en va de même pour le lecteur qui consulte le cache. Pourtant, si le client renvoie sa requête, l’opération à effectuer dépend du moment où l’écriture s’est arrêtée. Avant la validation, il faut ajouter la version 42. Après la validation, il faut réutiliser la version 42. Un test qui vérifierait seulement le numéro renvoyé pourrait passer à côté de cette différence. Les assertions vérifient donc à la fois la variante et la valeur qu’elle contient, `Append(42)` ou `Reuse(42)`.

## Quand la lecture du cache rassure à tort {#three-axes-three-different-obligations}

Déplacez `ack = true;` de la fin de `main` à la ligne qui précède immédiatement `probe("queued", cache, saved, ack);`. Conservez les deux appels de contrôle qui suivent et relancez les commandes.

Le code passe toujours le contrôle de `check`. L’interpréteur affiche la ligne qui ouvre cet article et se termine avec le code 1. L’assertion sur `warm` est satisfaite. La première assertion dans `if ack` échoue, car `cold` vaut encore 41. C’est précisément dans cet intervalle que le client pourrait conserver la confirmation d’une écriture dont les données ont disparu.

Pour conserver cet exemple comme [test du projet](/fr/docs/tooling/testing), ajoutez un fichier `Verum.toml` à côté du répertoire `tests`.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

Le lanceur détecte un seul test qui couvre tout le fichier. Avec la réponse prématurée, il signale un échec dans `probe`. Remettez la ligne à sa place et relancez le test. Le rapport devrait indiquer un test réussi. Sans manifeste, la recherche de tests s’arrête avant même l’exécution du programme.

## Quand seule la clé se perd {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Repartez de la version qui réussit le test, puis remplacez `saved = cache;` par `saved = Row { version: 42, key: 6, body: "blue" };`. Relancez l’interpréteur. Les deux premières lignes affichées sont identiques à celles de l’essai réussi. L’assertion qui attend `Reuse(42)` échoue désormais.

La ligne conservée porte la clé de la requête précédente. Quand la clé 7 arrive de nouveau, `retry` emprunte la première branche et propose `Append(43)`. Même un nouveau lecteur qui vérifierait la version et le contenu passerait à côté de la perte de la clé. Voilà une bonne raison d’enregistrer la trace de la requête et son résultat dans la même transaction.

Rétablissez l’affectation d’origine et supprimez cette fois entièrement la ligne `ack = true;`. Les trois appels à `probe` aboutissent. C’est l’ultime `assert(ack)` qui échoue. Cette assertion vérifie le cas précis où le programme est censé aller jusqu’au bout sans incident. Il faudrait un test distinct pour vérifier le délai maximal d’attente d’un véritable client.

## Que permet d’établir une déclaration d’architecture ? {#what-the-compiler-actually-checks}

Les deux modifications portent sur l’ordre des opérations et le contenu d’une ligne. On peut effectuer l’une comme l’autre en conservant exactement le même droit d’écriture. Pour voir ce que couvre un [type architectural](/fr/docs/architecture-types/primitives), enregistrez séparément la déclaration suivante dans `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

Dans le tableau `modules`, cherchez `example.publisher`. Son champ `annotated` vaut true et `shape.requires` indique un droit d’écriture sur la base de données `versions`. Ce fichier passe le contrôle alors qu’il ne contient aucune implémentation de l’écriture.

Remplacez `Lifecycle.Definition` par `Lifecycle.Theorem("1.0")` et relancez la commande. Le vérificateur signale `CveIncomplete`. Cette étape du cycle de vie exige un témoin constructif, une stratégie de vérification et un artefact exécutable. Changer l’étiquette ne fournit aucun de ces éléments. Il reste à préciser quelle propriété du processus d’écriture ces éléments doivent établir.

## Où interrompre un véritable processus d’écriture ? {#the-direction-less-annotation-stronger-correspondence}

Dans le modèle, une seule affectation suffit pour rendre toute la ligne récupérable. Pour tester un système de stockage réel, repérez l’opération dont le contrat offre cette garantie pour la panne qui vous intéresse. Suspendez le processus juste avant cette opération lors d’un essai, juste après lors d’un autre. Consignez toute réponse en dehors du processus, interrompez-le, puis ouvrez un nouveau lecteur et vérifiez la version, le contenu et la décision en cas de nouvelle tentative. Prévoyez aussi un essai où la réponse se perd après la validation de la transaction.

L’exemple n’appelle jamais `fsync` et n’écrit dans aucun fichier. Le redémarrage d’un processus peut laisser intactes les écritures en cache dans le système d’exploitation. Pour se prononcer sur le cas d’une coupure de courant, il faut un environnement de test capable de perdre les écritures qui n’ont pas encore atteint le support de stockage. Et dès que l’on autorise des modifications ultérieures, conserver uniquement la clé de la dernière requête ne suffit plus pour reconnaître les requêtes plus anciennes que le client renvoie.

[L’exemple des numéros de port](/fr/blog/verum-examined) montre comment une fonction inutile peut satisfaire un contrat apparemment raisonnable. [L’article suivant](/fr/blog/ai-agents-tests-and-proofs) examine ce qui peut échapper à une revue de code même quand on a vérifié toutes les valeurs de retour.
