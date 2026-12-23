---
id: "page:/fr/blog/verum-examined"
slug: "/fr/blog/verum-examined"
title: "Pourquoi Verum accepte le port zéro à un endroit et le refuse à un autre"
description: "Comparez deux appels à la bibliothèque standard, repérez une erreur à la borne 65535 et découvrez pourquoi le vérificateur accepte une fonction qui refuse tous les ports."
publishedAt: "2026-04-17"
authors: ["Équipe Verum"]
tags: ["scripting", "testing", "contracts", "verification"]
locale: "fr"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Pourquoi Verum accepte le port zéro à un endroit et le refuse à un autre {#verum-examined-making-program-intent-checkable}

[Blog d’ingénierie de Verum](/fr/blog) · 1 / 3 · *Publié le 2026-04-17 · Équipe Verum*

Avec la bibliothèque standard de Verum, on peut créer une adresse de socket IPv4 avec le port zéro et relire la valeur zéro. Passez le même entier à l’analyseur de la configuration du shell et vous obtiendrez une erreur. Sur lequel des deux faut-il prendre exemple pour valider un numéro de port ?

Dans notre configuration, le champ doit désigner un **port fixe**. La règle est donc précise. Il faut accepter tous les entiers de 1 à 65535 inclus et refuser tous les autres. Nous allons comparer une petite fonction à celle de la bibliothèque, introduire une erreur d’un chiffre, puis soumettre au vérificateur une version bien pire dont il pourra prouver la correction.

## Quel appel accepte zéro ? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) construit une adresse. Zéro fait partie des valeurs admises. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) prend un entier et renvoie un `Result`. Sa borne inférieure est 1. On peut appeler les deux fonctions sans ouvrir de socket.

Enregistrez ce code dans `ports.vr`. La première ligne active le [mode script](/fr/docs/getting-started/script-mode), qui permet de placer les appels à côté des déclarations de fonctions.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

L’assertion sur l’adresse est satisfaite. L’interpréteur affiche les lignes suivantes et se termine sans erreur.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

À quoi sert `expected` si l’on dispose déjà de deux implémentations à comparer ? Si toutes les deux acceptaient zéro, elles seraient d’accord tout en enfreignant la règle de configuration. Chaque assertion compare la réponse obtenue à la décision inscrite dans le cas de test.

## La dernière ligne avant l’échec de l’assertion {#verification-results-have-different-meanings}

Dans `valid_port` uniquement, remplacez `n < 65536` par `n < 65535`. Relancez les mêmes commandes. Les deux expressions sont de type `Bool`, donc `check` réussit toujours. Les deux dernières lignes qu’affiche l’interpréteur sont les suivantes.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

La deuxième assertion de `sample` échoue et le processus se termine avec le code 1. En lisant le rapport de test, notez l’absence de la ligne pour 65536. Le cas figure dans le fichier, mais cette exécution s’est arrêtée avant de l’atteindre. Rétablissez la comparaison initiale.

## Quelle entrée met la règle en défaut ? {#types-and-contracts-make-requirements-inspectable}

Placez le prédicat dans un fichier distinct, `policy.vr`. Dans la [postcondition](/fr/docs/verification/contracts), incluez les deux bornes comme le demande la règle. Dans le corps de la fonction, gardez l’inégalité stricte pour la borne supérieure.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

Le rapport de vérification indique `1 proved`. Pour mettre en évidence une violation, le vérificateur doit trouver un entier pour lequel le corps renvoie une valeur différente de celle qu’exige la postcondition. Le plus grand entier strictement inférieur à 65536 est 65535. À l’autre extrémité, le plus petit entier strictement positif est 1. Les deux expressions concordent sur tout l’intervalle et en dehors.

Modifiez de nouveau le dernier chiffre dans le corps de la fonction de `policy.vr`, sans toucher à `ensures`. Cette fois, `verify` échoue et fournit le contre-exemple suivant.

```text
n = 65535
result = false
```

Le vérificateur n’a reçu aucune liste de ports à essayer. On lui a donné une fonction et un énoncé portant sur sa valeur de retour. Si le délai expirait ou si le rapport ne contenait aucune obligation de preuve, la question resterait ouverte.

## Une fonction vérifiée qui refuse tous les ports {#packages-and-foundations-need-an-auditable-trust-boundary}

Lors d’une revue de code, on pourrait vous demander de « vérifier que tout port accepté appartient à l’intervalle autorisé ». Essayez précisément cette formulation dans `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

Le rapport indique de nouveau `1 proved`. Lisez `!result || …` de gauche à droite. Chaque fois que la fonction refuse un port, le premier terme est déjà vrai. Avec cette fonction, aucune entrée ne nécessite d’évaluer le second terme.

Remplacez uniquement `!result ||` par `result ==` et vérifiez de nouveau le fichier. Une fois rétablie la règle initiale, qui vaut dans les deux sens, nous avons obtenu `n = 1` et `result = false`. N’importe quel entier de l’intervalle autorisé révélerait le même défaut.

## Quels cas garder dans la suite de tests ? {#dependencies-computation-and-architecture-answer-different-questions}

Gardez le cas du port zéro avec les deux appels à la bibliothèque. Il indique quelle API convient à ce champ. Conservez aussi le cas 65535, qui permet de distinguer les deux bornes supérieures. Lors de la revue d’un nouveau contrat, essayez de remplacer le corps de la fonction par une constante. Si la preuve passe toujours, vérifiez dans quel sens vous avez formulé l’exigence.

La preuve de `policy.vr` porte sur le prédicat appliqué aux entiers. Le script teste l’analyseur sur sept entrées. Aucun des deux exercices n’analyse une chaîne de configuration ni ne tente de lier une socket à une adresse. Un test de déploiement doit encore tenter cette liaison et gérer le cas où le port est occupé.

[L’article suivant](/fr/blog/architecture-as-types) examine à quel moment un processus peut confirmer une écriture. [Le troisième](/fr/blog/ai-agents-tests-and-proofs) étudie une modification qui conserve toutes les valeurs de retour tout en violant la précondition d’un appel.
