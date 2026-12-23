---
id: "page:/fr/blog/ai-agents-tests-and-proofs"
slug: "/fr/blog/ai-agents-tests-and-proofs"
title: "Comment relire un correctif proposé par une IA quand tous les tests d’entrée passent ?"
description: "Une condition change et les huit assertions restent vraies. Introduisez plutôt une erreur dans une assertion et la preuve tient toujours. Reproduisez les deux cas en Verum."
publishedAt: "2026-10-28"
authors: ["Équipe Verum"]
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "fr"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Comment relire un correctif proposé par une IA quand tous les tests d’entrée passent ? {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog d’ingénierie de Verum](/fr/blog) · 3 / 3 · *Publié le 2026-10-28 · Équipe Verum*

Essayez cet exercice de revue de code avec un agent de programmation. Demandez-lui si l’on peut sans risque simplifier `if ready && requested` en `if requested`. L’argument en faveur de la modification paraît évident. Une fonction auxiliaire vérifie déjà `ready` lorsqu’elle calcule le résultat et les tests couvrent toutes les combinaisons des trois entrées booléennes.

Dans l’exemple qui suit, le programme modifié satisfait effectivement les huit assertions. Le vérificateur repère un appel qui enfreint le contrat de la fonction auxiliaire pour deux de ces entrées. Nous allons reproduire les deux résultats, puis inverser l’expérience en introduisant une erreur dans une seule assertion.

## Le tableau complet des valeurs de retour {#the-feedback-loop-can-validate-its-own-misunderstanding}

Enregistrez cet [exemple en Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) dans `contracted_transition.vr`. Le point d’entrée du programme appelle `publish` une fois pour chaque combinaison possible. La décision de publier se résume ici à un booléen. Aucun message ne sort du processus.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Exécutez les trois commandes séparément pour qu’un échec ne masque pas le résultat de la commande suivante.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Le programme affiche `contracted-transition: all input cases passed`. Le [rapport de vérification](/fr/docs/architecture/verification-pipeline) indique que les contrats de trois fonctions sont prouvés et précise `main: no obligations`. Gardez cette dernière ligne en tête.

## Retirer une condition {#more-execution-is-not-necessarily-more-discrimination}

Apportez uniquement la modification suivante à `publish` et relancez les trois commandes.

```diff
-    if ready && requested {
+    if requested {
```

La commande `check` réussit. L’interpréteur affiche exactement le même message. Dans le rapport de vérification, `finish` et `checked_finish` passent toujours le contrôle. L’échec concerne `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Pourquoi `accepted` ne figure-t-il pas dans le contre-exemple alors que la fonction prend trois arguments ? Reprenons les deux valeurs fournies par le vérificateur.

| `accepted` | Chemin initial | Chemin modifié | Valeur renvoyée dans les deux cas |
|---|---|---|---|
| `false` | Aucun appel | `checked_finish(false, false)` | `false` |
| `true` | Aucun appel | `checked_finish(false, true)` | `false` |

Les deux appels enfreignent `requires ready` avant même que la valeur de `accepted` entre en jeu. Dans l’interpréteur, l’évaluation de `ready && accepted` dans `finish` donne toujours `false`. C’est précisément ce qu’attendent les troisième et quatrième assertions. Ajouter des lignes à ce tableau ne permettrait pas de distinguer les deux chemins par leurs résultats.

Et si l’agent supprimait `requires ready` des deux fonctions auxiliaires ? Il changerait ce que peuvent faire tous les appelants. Il créerait aussi une nouvelle obligation de preuve. Pour `finish(false, true)`, le corps renvoie `false` alors que `ensures result == accepted` exige `true`. Une modification de contrat mérite sa propre revue.

## Introduire l’erreur dans le test {#the-evaluator-itself-can-be-wrong}

Rétablissez la condition initiale. Modifiez uniquement la dernière assertion de `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Cette fois, l’interpréteur s’arrête sur l’assertion. Le vérificateur indique toujours que les contrats de trois fonctions sont prouvés et affiche `main: no obligations`. L’assertion attend une réponse erronée. Aucun des contrats des trois fonctions n’a changé.

Comparons les résultats. Pour chaque modification, on repart du fichier d’origine.

| Code source | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Version initiale | Succès | Huit assertions satisfaites | Trois contrats prouvés |
| Suppression de `ready &&` | Succès | Huit assertions satisfaites | Précondition violée lors de l’appel dans `publish` |
| Inversion de la dernière assertion | Succès | Échec de l’assertion dans `main` | Trois contrats prouvés |

Ces deux petites modifications mettent à l’épreuve la procédure de revue elle-même. Si vos contrôles automatiques laissent passer l’une d’elles, vous pouvez identifier l’observation qui a manqué.

## Examiner les preuves pour une seule déclaration {#the-verum-workflow-we-want-to-make-ordinary}

Il existe une seconde façon d’examiner l’appel. Elle nécessite `jq` et un [processus distinct de rejeu natif des preuves à partir du code source](/fr/docs/tooling/native-proof-replay). Pour conserver les trois rapports, exécutez les commandes suivantes dans un répertoire différent pour chaque version de `contracted_transition.vr`.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Pour le fichier d’origine, le résultat est `verified` et le champ `accepted` vaut `true`. La fonction choisie admet huit combinaisons d’entrées. Le rapport énumère cinq obligations de preuve. Trois sont de type `function_contract`. Les deux entrées `body_call` décrivent l’appel de `checked_finish` par `publish` et celui de `finish` par `checked_finish`. Il s’agit de deux points d’appel dans le code source. Les deux lignes de notre tableau, elles, correspondent à des entrées différentes qui atteignent le même point d’appel.

Avec la condition modifiée, le résultat est `rejected`, le champ `accepted` vaut `false` et le code du diagnostic est `type_mismatch`. Le message désigne l’obligation `BodyCall` dans `publish`. Le code source avait déjà passé le contrôle de `verum check`. C’est lors de l’examen d’une preuve que le vérificateur natif a relevé cette incompatibilité de types.

Le fichier où l’assertion est inversée donne toujours `verified`. Comparez `source.sha256` et `source.span.sha256` dans les rapports complets. L’empreinte du fichier a changé, celle de la déclaration choisie est restée identique. C’est `main` qui appelle `publish`. Vérifier `publish` et les fonctions auxiliaires accessibles depuis cette fonction ne vérifie pas les attentes de son appelant.

## Que demander à l’agent ? {#what-exists-and-what-remains-to-build}

Les trois processus de vérification se sont terminés avec le code 0, y compris celui qui a rejeté la preuve. Conservez la requête et la réponse intégrale avec le code source exact, l’identifiant de l’outil et le code de sortie. Vérifiez la déclaration retenue et le verdict. Si un test négatif doit révéler un appel incorrect, exigez le diagnostic qui porte sur cet appel. Une syntaxe non prise en charge ou une limite de ressources atteinte laisse la question ouverte.

Pour ce correctif, demandez à l’agent de montrer comment la condition garantit que `ready` est vrai au point d’appel. La condition initiale le garantit. La simplification proposée ne le permet plus. Chacune des deux lignes du tableau du contre-exemple suffit à expliquer pourquoi il faut refuser le correctif malgré des valeurs de retour toutes conformes aux attentes.

[L’exemple des numéros de port](/fr/blog/verum-examined) permet de vérifier si un contrat couvre toute l’exigence. [L’exemple de la reprise](/fr/blog/architecture-as-types) montre comment deux nouvelles tentatives peuvent donner le même numéro de version en effectuant des opérations différentes.
