---
id: "page:/fr/blog/verum-examined"
slug: "/fr/blog/verum-examined"
title: "Que peut prouver Verum à propos d’un numéro de port ?"
description: "Écrivez un script en Verum, repérez une erreur d’un chiffre à la borne 65535 et découvrez la portée des tests, des contrats et du rejeu de preuves."
publishedAt: "2026-04-17"
authors: ["Équipe Verum"]
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "fr"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "64173d0d8e3501cc"
---

# Que peut prouver Verum à propos d’un numéro de port ? {#verum-examined-making-program-intent-checkable}

[Blog d’ingénierie de Verum](/fr/blog) · 1 / 3 · *Publié le 2026-04-17 · Équipe Verum*

Un collègue modifie la validation de la configuration. En développement, le serveur démarre toujours sur le port 443. Chez un client qui utilise le port 65535, impossible de déployer le même service. Chaque équipe a fait un essai avec son port habituel. Comment repérer cet écart avant la mise en production ?

Le service doit écouter sur **un port fixe compris entre 1 et 65535, bornes incluses**. Sur certains systèmes, passer zéro revient à demander au système d’exploitation de choisir un port libre. Nous écartons cette possibilité car les clients doivent connaître l’adresse à l’avance.

## Commencer par un script {#a-language-surface-that-exposes-intent}

Verum est aussi un langage de script. Enregistrez ce code dans `port.vr` en plaçant la ligne qui commence par `#!` tout en haut du fichier.

```verum
#!/usr/bin/env verum
fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }
assert(!valid_port(0));
assert(valid_port(1));
assert(valid_port(443));
assert(valid_port(65535));
assert(!valid_port(65536));
print("ports checked");
```

```bash
verum port.vr
```

Si tout se passe bien, le script affiche `ports checked` et se termine avec le code 0. Chaque `assert` interrompt le script si sa condition est fausse. Le `!` inverse la valeur logique. La première assertion exige donc que la fonction refuse zéro.

Verum reconnaît le script à la première ligne et exécute les instructions dans l’ordre. Vous pouvez vous passer du manifeste de projet et de la fonction `main`. Le [guide des scripts](/fr/docs/getting-started/script-mode) explique aussi comment fournir du code en ligne de commande ou sur l’entrée standard.

Les cinq exemples ont chacun un rôle. Le port 443 représente un cas courant. À chaque borne, on teste une valeur admise et sa voisine immédiate hors de l’intervalle. Remplacez `n < 65536` par `n < 65535`. La quatrième assertion détecte précisément l’erreur rencontrée par le client. Rétablissez la comparaison initiale.

## Traduire l’exigence en contrat {#types-and-contracts-make-requirements-inspectable}

Enregistrez la déclaration suivante dans un fichier distinct, `policy.vr`. Il ne contient que la fonction, ce qui permet de la vérifier indépendamment du script.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

Le type `Int` permet de soumettre à la fonction même les valeurs qu’elle doit refuser. Le type `Bool` indique comment lire la réponse. La [postcondition](/fr/docs/verification/contracts) qui suit `ensures` définit exactement quand cette réponse doit être vraie. L’égalité est essentielle. Si l’on exigeait seulement que tout port accepté appartienne à l’intervalle, une fonction qui refuserait tous les ports satisferait le contrat.

Le corps utilise une borne supérieure stricte. Le contrat inclut la limite indiquée dans le cahier des charges. Lors de la revue, on peut confronter le contrat à la demande initiale et confier au vérificateur le soin d’établir l’équivalence des expressions.

## S’assurer que l’erreur est détectée {#verification-results-have-different-meanings}

```bash
verum check policy.vr
verum verify policy.vr
```

`check` détecte les erreurs de syntaxe et de typage. `verify` cherche à établir la postcondition pour toutes les entrées couvertes par le modèle. Pour la version initiale de `valid_port`, le rapport doit indiquer une obligation prouvée. Si le solveur est indisponible, si le délai expire ou si aucune obligation n’a été examinée, la question reste ouverte.

Modifiez de nouveau le dernier chiffre, cette fois **uniquement dans le corps** de la fonction de `policy.vr`. Gardez `ensures` intact. L’expression reste de type `Bool`. Pour cette version, `verify` fournit un contre-exemple avec `n = 65535` et `result = false`. On peut le vérifier à la main. Le corps demande si 65535 est strictement inférieur à lui-même, alors que le contrat autorise l’égalité. Si le vérificateur accepte les deux versions, cherchez pourquoi. Rétablissez ensuite le corps initial.

## Que se passe-t-il lors d’un changement de configuration ? {#memory-safety-has-an-explicit-cost-model}

La fonction reçoit un entier par valeur. Elle peut terminer son travail même si le service remplace sa configuration juste après l’appel. Imaginez que vous ayez conservé une référence à l’ancienne configuration pour la consulter après le rechargement.

Le [mécanisme CBGR de Verum](/fr/docs/language/cbgr) associe une référence à une génération d’allocation et à des droits d’accès. Réutiliser la même adresse pour un nouvel objet ne rend pas l’ancienne référence valide. Les références ordinaires `&T` peuvent nécessiter des contrôles à l’exécution. Avec `&checked T`, le compilateur doit établir la sûreté de l’accès par analyse statique. Avec `&unsafe T`, cette responsabilité vous incombe. En transmettant seulement le numéro de port, on rend la validation indépendante de la durée de vie de la configuration.

## Séparer la décision de l’opération {#dependencies-computation-and-architecture-answer-different-questions}

Un port autorisé peut déjà être occupé. Séparez la vérification de l’intervalle du code qui ouvre la socket. Ce dernier doit accéder au système d’exploitation et pouvoir signaler l’échec de la liaison au port. Une clause `using [...]` permet de déclarer les fournisseurs de contexte dont il dépend.

Cette séparation facilite la reproduction des erreurs. On peut tester 65535 sans ouvrir de socket. Pour savoir comment le service réagit si un autre processus occupe le port, lancez un test d’intégration sur le système cible.

## Exécuter le même script de deux façons {#one-compilation-architecture-separately-validated-executions}

```bash
verum run --interp port.vr
verum run --aot port.vr
```

Le [compilateur](/fr/docs/architecture/compilation-pipeline) produit le bytecode Verum (VBC). L’interpréteur exécute ces instructions. La compilation anticipée (AOT) les transforme en code natif via LLVM. Comparez le message et le code de sortie des deux exécutions. Si vous réintroduisez l’erreur, les deux devraient s’arrêter au même `assert`. Vous pouvez ainsi comparer le comportement des deux modes pour les opérations de ce script sur votre machine.

## Rejouer une preuve sur une partie du problème {#packages-and-foundations-need-an-auditable-trust-boundary}

Supposons que les deux comparaisons aient déjà eu lieu. Les deux résultats booléens donnent quatre couples possibles. Enregistrez ce modèle à part dans `decision.vr`.

```verum
fn accept(lower: Bool, upper: Bool) -> Bool
    ensures result == (lower && upper)
{
    if lower { upper } else { false }
}
```

Dans [Verum Studio](/fr/docs/tooling/studio), une fois le processus de vérification des preuves configuré, ouvrez **Execution options**. Choisissez **Finite function contract** sous **Proof scope**, saisissez `accept` sous **Proof declaration**, puis cliquez sur **Check a declaration**. Lors du [rejeu de la preuve](/fr/docs/tooling/native-proof-replay), le noyau vérifie la preuve sur la traduction formelle de la déclaration. Remplacer `else { false }` par `else { true }` viole le contrat chaque fois que `lower` est faux.

Le modèle couvre même le cas où les deux comparaisons échouent, ce qui est impossible ici pour un entier. Il ignore tout des bornes 1 et 65535. La preuve de `accept` peut donc être valide malgré une erreur de comparaison en amont.

## Examiner la modification avec un agent {#the-platform-we-are-building}

Créez un point de contrôle dans Studio avant de confier la modification à un agent d’IA. Donnez-lui les cas limites et demandez-lui d’abord un exemple qui reproduit l’erreur. Examinez les différences par rapport au point de contrôle. Si l’agent a modifié la comparaison et le résultat attendu, vérifiez si l’exigence devait elle aussi changer.

Imaginons que le service confirme l’enregistrement de la version 42 de la configuration. Quelle version chargera-t-il après une coupure de courant ? Le [deuxième article](/fr/blog/architecture-as-types) examine à quel moment de l’écriture en base on peut donner cette confirmation. Le [troisième](/fr/blog/ai-agents-tests-and-proofs) montre comment vérifier indépendamment les modifications d’un agent même si tous les tests renvoient les valeurs attendues.
