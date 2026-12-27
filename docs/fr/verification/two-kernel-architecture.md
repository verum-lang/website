---
sidebar_position: 8
title: "Vérification différentielle de noyaux"
description: "Vérification de preuves directe et par NbE, enveloppe de politique adossée à un manifeste et portée de la vérification inter-implémentations."
slug: "/fr/docs/verification/two-kernel-architecture"
locale: "fr"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Vérification différentielle de noyaux {#differential-kernel-verification}

Le registre de Verum exécute plusieurs mécanismes de vérification sur le même
certificat. Le vérificateur direct et le vérificateur NbE utilisent des algorithmes
différents. L’emplacement `kernel_v0` encapsule le vérificateur direct avec des
contrôles supplémentaires portant sur le manifeste et la politique métathéorique.
Cette distinction détermine quels types de défauts partagés une comparaison peut
mettre au jour.

## Démarrage rapide {#quick-start}

Vérifiez une identité arithmétique close que le vérificateur par substitution et le vérificateur NbE de Verum valident à l’identique :

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Pourquoi plusieurs noyaux ? {#1-why-multiple-kernels}

Des implémentations indépendantes peuvent diverger en raison d’un défaut de
substitution, de conversion, de typage ou de gestion des univers. Leur
comparaison sur des certificats valides et invalides rend ces désaccords
reproductibles. Un accord n’écarte ni une erreur de spécification partagée, ni
un bogue dans un utilitaire commun, ni un cas non exercé.

L’unité de comparaison est un certificat dans le fragment pris en charge, et non
l’ensemble des fonctionnalités représentées par la crate `verum_kernel` au sens
large. Un résultat doit identifier les implémentations participantes et indiquer
si leurs vérifications se sont achevées dans les limites sélectionnées.

## 2. Le noyau de la base de confiance — Algorithme A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` vérifie un langage `Term` à indices de de Bruijn
doté de fonctions dépendantes, de paires dépendantes, d’expressions de niveaux
d’univers et de types d’identité avec l’éliminateur de transport implémenté.
Il effectue explicitement le décalage, la substitution et la vérification de
conversion.

Un `Certificate` clos contient le terme et son type revendiqué.
`Certificate::verify` vérifie le type revendiqué et le terme dans le contexte
vide. Les nœuds arbitraires de SMT, de raffinement, cubiques et d’axiomes de
framework ne font pas partie de ce langage. Voir la
[référence des règles](./trusted-kernel.md).

## 3. Le noyau NbE — Algorithme B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` vérifie le même langage de termes par
normalisation par évaluation (*Normalisation by Evaluation*). Les termes
s’évaluent en valeurs et en fermetures ; la quotation reconstruit les formes
normales pour la comparaison.

Les algorithmes d’évaluation et de gestion des lieurs diffèrent de ceux du
vérificateur direct. Les implémentations partagent la syntaxe, les
représentations de niveaux et les types d’erreur, y compris les utilitaires de
niveaux. Par conséquent, un défaut dans la normalisation partagée des univers
peut affecter les deux. « Algorithme différent » est une propriété d’ingénierie
utile, non une affirmation d’indépendance complète des implémentations.

## 4. Le vérificateur de manifeste kernel_v0 — Algorithme C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` effectue les opérations suivantes :

1. Appelle `Certificate::verify`, le vérificateur direct.
2. Vérifie la politique de statut de décharge (*discharge-status*) du manifeste d’amorçage.
3. Vérifie les exigences métathéoriques déclarées par rapport à un plafond configuré.
4. Vérifie les résultats correspondants de répartition stricte d’intrinsèques.

Cette enveloppe peut détecter une dérive du manifeste ou de la politique. Elle ne
peut pas réfuter de manière indépendante un verdict de terme erroné déjà partagé
avec sa première étape. Elle ne compile ni n’exécute non plus le corpus
d’amorçage en langage Verum comme un vérificateur de preuves distinct.
L’étiquette « Algorithme C » désigne un emplacement du registre, et non une
troisième implémentation indépendante de la conversion.

L’autorité est visible dans
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs).

## 5. Le contrôle différentiel {#5-the-differential-gate}

Exécutez depuis un dépôt Verum extrait avec le binaire visé sélectionné :

```bash
verum audit --differential-kernel --format json
```

L’audit utilise la batterie canonique issue de `verum_kernel::canonical_battery`.
Le registre rapporte une acceptation unanime, un rejet unanime ou un désaccord
accompagné des diagnostics des vérificateurs participants. La batterie inclut
des cas de rejet attendus : accepter toutes les entrées constitue un défaut, et
non un audit réussi.

`verum check-proof file.vproof` utilise le vérificateur direct. Il n’exécute
pas implicitement l’ensemble du registre. Les consommateurs qui exigent
plusieurs vérifications doivent invoquer le profil de comparaison qu’ils ont
sélectionné et en conserver le résultat.

Une erreur provenant d’un vérificateur peut refléter une entrée non prise en
charge, une limite de ressources ou une restriction de politique. Analysez le
résultat concret avant d’affirmer qu’un autre vérificateur a accepté un théorème
invalide. Un certificat mal formé et une proposition mathématique fausse
constituent également des affirmations distinctes.

## 6. Couche de fuzzing par mutation {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

L’audit par mutation explore des modifications apportées à des certificats
germes et conserve les contre-exemples à l’accord. La couverture dépend du
corpus germe, des opérations de mutation et du budget. Un désaccord minimisé
constitue une preuve de régression utile ; l’absence de désaccord ne constitue
pas une vérification exhaustive du calcul ni de ses implémentations.

Pour la comparaison inter-langages :

```bash
verum audit --differential-lean-checker --format json
```

Cette commande exécute un vérificateur de référence Verum exécutable écrit en
Lean. Cela diffère d’une preuve de correction (*soundness*) du vérificateur en
Lean, et diffère encore de l’exportation de chaque preuve Verum sous forme de
dérivation dans la propre théorie des types de Lean. Voir
[le protocole de comparaison Lean](../architecture/differential-lean-checker.md).

## 7. Témoin de vivacité — le propre contrôle de l’audit {#7-liveness-pin-the-audit-s-own-check}

Un vérificateur délibérément conçu pour toujours accepter constitue une doublure
de test utile : il doit entrer en désaccord sur les témoins de rejet. Cela
vérifie que le harnais compare des résultats réels. Des témoins positifs
empêchent en outre une implémentation défaillante qui rejette tout d’apparaître
comme réussie.

Gardez ces témoins séparés de l’autorité de production. Une doublure de test
peut exercer l’audit ; elle ne doit jamais contribuer un vote qui autorise un
théorème.

## 8. Pourquoi cela compte en pratique {#8-why-this-matters-in-practice}

Pour un système de gestion des théories, un reçu de comparaison identifie un
artefact, les mécanismes qui l’ont vérifié, leurs résultats et tout désaccord.
Il permet d’établir des rapports de régression précis et de revérifier après une
mise à jour d’un vérificateur. Le [profil Noesis](./knowledge-systems.md)
conserve ces preuves séparées des hypothèses fondationnelles et des
affirmations de traduction.

Cette technique a des précédents. La propre documentation de Lean décrit des
implémentations indépendantes de vérificateurs ; la contribution de Verum doit
être jugée à sa couverture implémentée et à son intégration utile, plutôt qu’à
l’affirmation que d’autres systèmes manqueraient de vérification indépendante.
[Documentation du noyau de Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. La délégation de confiance {#9-the-trust-delegation}

Chaque certificat accepté reste conditionnel à la correction du vérificateur
sélectionné, du décodeur et de l’environnement d’exécution. La comparaison
d’algorithmes réduit l’exposition à certaines erreurs d’implémentation. Elle ne
supprime pas le code partagé ni les dépendances au compilateur ou au matériel,
et ne prouve pas la correspondance entre l’énoncé formel et l’affirmation
externe visée.

Les entrées de manifeste et les citations de framework documentent des
hypothèses supplémentaires ; elles ne peuvent pas se substituer à une dérivation
manquante. Gardez distincts la vérification de preuves, les inventaires
d’hypothèses et les preuves de préservation à la compilation.

## 10. Contrat d’auto-hébergement {#10-self-hosting-contract}

Un vérificateur auto-hébergé nécessiterait une implémentation exécutable en
Verum, un chemin d’amorçage et de compilation figé, ainsi que des tests de
comparaison sur le même langage de certificats. Sa propre compilation et sa
métathéorie exigeraient toujours un argument de confiance explicite. L’enveloppe
de manifeste existante n’établit pas ces propriétés en lisant des déclarations
écrites en Verum.

## 11. Références croisées {#11-cross-references}

- [Règles des termes de preuve](./trusted-kernel.md)
- [Frontières de confiance du noyau](../architecture/trusted-kernel.md)
- [Protocole différentiel en processus](../architecture/three-kernel-differential.md)
- [Rejeu par prouveur externe](../architecture/external-prover-verification.md)
- [Profil de vérification du système de connaissances](./knowledge-systems.md)
