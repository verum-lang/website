---
sidebar_position: 12
title: "Réseautage à types de raffinement — V1–V10"
description: "Comment la pile warp TLS 1.3 + QUIC + X.509 décharge dix obligations de vérification via la couche SMT."
locale: "fr"
canonicalId: "verification/networking"
canonicalSha256: "41becc62dcd2315f"
slug: "/fr/docs/verification/networking"
---

# Réseautage à types de raffinement — V1–V10 {#refinement-typed-networking-v1-v10}

La pile TLS 1.3 + QUIC + X.509 en pur Verum (nom de code **warp**) embarque
**dix** obligations de vérification que sa conception exige de satisfaire.
Chacune est portée par un type de raffinement au site d’appel, de sorte que la couche SMT
les décharge à la compilation — ce ne sont ni des assertions à l’exécution, ni des tests unitaires.

Les dix obligations proviennent du contrat de correction protocolaire que la
pile doit maintenir face au réseau environnant : bonne formation de la machine d’états
de la poignée de main TLS 1.3, monotonie des numéros de paquets QUIC,
bornes non dégénérées de fenêtre de contrôle de congestion, comptabilité anti-amplification,
monotonie stricte de séquence AEAD, bornes des paramètres de transport
et validation de chaîne X.509. La matrice ci-dessous nomme chacune d’elles
et lie sa preuve.

Cette page associe chaque obligation à son fichier de théorème, au type qui
porte le contrat et à la tactique de preuve utilisée par le solveur.

## Matrice de décharge {#discharge-matrix}

| Théorème | Sujet | Fichier | Temps de preuve |
|:--------:|-------|---------|:---------------:|
| V1 | Distinction d’étiquettes `derive_secret` TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2,4 s |
| V2 | Monotonie de génération KeyUpdate | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2,7 s |
| V3 | Préservation de l’invariant de `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3,1 s |
| V4 | Par espace de PN `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1,8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2,2 s |
| V6 | Nombre de CID actifs ≤ limite | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1,9 s |
| V7 | Amplification de chemin ≤ 3× octets reçus | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2,0 s |
| V8 | Monotonie stricte de `seq` AEAD | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1,6 s |
| V9 | Bornes des paramètres de transport | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2,5 s |
| V10 | Validation de chaîne X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3,4 s |

## Comment un théorème est déchargé {#how-a-theorem-is-discharged}

Prenons **V3** — l’invariant des plages ACK — comme modèle canonique.

Le type `AckRanges` porte son invariant dans un raffinement :

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // strictement décroissant, écart ≥ 2
```

:::note{title="`@forall` était la mauvaise orthographe ; `forall` existe bel et bien"}

Une révision antérieure de cette page écrivait `@forall … => …` et un avertissement
ici relevait que cela ne s’analyse pas — `error<E018>: expected identifier
or keyword after @`. Cela était exact, et cette orthographe n’est pas celle du
langage :

```
grep -rn '@forall' grammar/ core/ vcs/
# une seule occurrence, et c’est un COMMENTAIRE dans la spécification citée ci-dessous, indiquant
# que la forme quantifiée « needs @forall over a List » — un souhait, pas une règle de grammaire
```

Cette unique occurrence vaut la peine d’être lue plutôt que comptée. Une empreinte de
présence ne prouve rien à elle seule ; ici le mot apparaît précisément
parce qu’un commentaire le réclame.

Ce en quoi l’avertissement se trompait, c’est sa conclusion. La forme sans préfixe EST
syntaxique : `forall i in 0..n. p` s’analyse dans un
`requires`, dans un `ensures`, dans une clause `where` sur un type et à l’intérieur
de `@verify(...)`. Les huit occurrences sur cette page sont `forall … .` désormais
et les blocs compilent.

Une mise en garde subsiste, de l’autre côté. La spécification de la suite de conformité
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` énonce l’étape
par paires sur deux plages concrètes plutôt que la forme quantifiée,
car Z3 décharge l’étape `(i, i+1)` et non le quantificateur. L’analyser syntaxiquement
et le PROUVER sont deux questions différentes, et cette note ne porte que sur
la première.

:::

`AckRanges.insert(pn)` porte une postcondition :

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` déclare l’obligation :

```verum
@verify(smt-backend)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` est le même prédicat `forall` que porte le type. Le
vérificateur prend l’AST de `insert` (qui réside dans
`core/net/quic/ack_ranges.vr`), l’encode via `verum_smt::backend`
et émet la condition de vérification
sur `(ranges, pn)`. Le compilateur passe par la
stratégie `refinement_reflection` de
[`verification/smt-routing`](/fr/docs/verification/smt-routing) et
renvoie `unsat` (la négation de la postcondition est insatisfiable),
ce qui constitue la preuve de validité.

## V7 en détail — anti-amplification {#v7-in-detail-anti-amplification}

`Path` suit `bytes_sent` et `bytes_received` et filtre l’émission
sortante :

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 énonce : tant que le chemin n’est pas validé, aucun `can_send` ne peut renvoyer
`Ok(_)` s’il devait pousser `bytes_sent` au-dessus du plafond 3×. Le
solveur décharge cela en prouvant l’implication : `requested ≤
3*bytes_received - bytes_sent` (la seule branche qui renvoie Ok).

Compagnon à l’exécution : `path_anti_amp.vr` exerce la même propriété
à travers des dizaines de séquences d’insertion pour une défense en profondeur
par double lecture visuelle.

## V10 — chaîne X.509 {#v10-x-509-chain}

Le plus structurel des dix. `VerifiedChain` porte :

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Trois sous-conditions : non vide, chaque arête adjacente valide par signature,
ancre dans le magasin de confiance. `chain.validate(chain, &trust)` est la
fonction constructive dont le type de retour est le `VerifiedChain` raffiné
— de sorte que l’appeler et déballer le résultat constitue l’artefact de preuve.

## Dépendances {#dependencies}

Chaque appel de vérification passe par la couche SMT sur QF_AUFLIA modulo
l’encodage d’AST typé du langage. Contexte :

- [Pipeline de vérification](/fr/docs/architecture/verification-pipeline)
- [Routage SMT](/fr/docs/verification/smt-routing) — quand utiliser SMT vs
  réflexion de raffinement vs l’interpréteur abstrait de repli.
- [Contre-exemples](/fr/docs/verification/counterexamples) — comment
  lire un échec `unsat` lorsqu’un de ces théorèmes échoue à se
  décharger après une modification du code.

## Reproduire localement {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Si l’un des dix bascule vers `verify-fail` après une modification de son
module sous-jacent, la modification est rejetée à la compilation — même
discipline qu’une erreur de type. La porte CI exécute chaque obligation sur
le corpus réseau `warp` à chaque commit.

## Voir aussi {#see-also}

- [Référence QUIC](/fr/docs/stdlib/net/quic/) — structure des modules à laquelle
  chaque théorème s’applique.
- [Référence TLS 1.3](/fr/docs/stdlib/net/tls/) — côté poignée de main.
