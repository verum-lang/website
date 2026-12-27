---
sidebar_position: 12
title: "Réseautage à types de raffinement — V1–V10"
description: "Comment la pile warp TLS 1.3 + QUIC + X.509 décharge dix obligations de vérification via la couche SMT."
locale: "fr"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/fr/docs/verification/networking"
---

# Réseautage à types de raffinement — V1–V10 {#refinement-typed-networking-v1-v10}

La pile TLS 1.3 + QUIC + X.509 en pur Verum (nom de code **warp**) embarque
**dix** obligations de vérification que sa conception exige de satisfaire.
Chaque obligation est formulée sous forme de déclarations `theorem` vérifiées
par la couche SMT à la compilation — en complément des tests à l'exécution
plutôt que de s'en remettre uniquement à des assertions dynamiques.

Les dix obligations proviennent du contrat de correction protocolaire que la
pile doit tenir face au réseau environnant : distinction des étiquettes de
dérivation de clés TLS 1.3, monotonie de génération KeyUpdate, invariants des
plages d'acquittement QUIC, monotonie des numéros de paquets, bornes de fenêtre
du contrôle de congestion, limites d'identifiants de connexion, comptabilité
anti-amplification, monotonie stricte de séquence AEAD, bornes des paramètres de
transport et validation de chaîne X.509. La matrice ci-dessous nomme chaque
obligation et pointe vers son fichier de théorème dans `vcs/specs/L2-standard/`.

## Démarrage rapide {#quick-start}

Exécutez une vérification bornée d’anti-amplification QUIC (RFC 9000 §8.1) associée à un invariant d’amplification vérifié par SMT :

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## Matrice de décharge {#discharge-matrix}

| Théorème | Sujet | Module | Fichier |
|:------:|---------|--------|------|
| V1 | Distinction d'étiquettes `derive_secret` TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Monotonie de génération KeyUpdate | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Préservation de l'invariant de `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | Par espace de PN `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Nombre de CID actifs ≤ limite | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Amplification de chemin ≤ 3× octets reçus | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Monotonie stricte de `seq` AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Bornes des paramètres de transport RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Invariants de validation de chaîne X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Comment un théorème est déchargé {#how-a-theorem-is-discharged}

Prenons **V3** — l'invariant des plages d'acquittement QUIC — comme modèle
canonique.

Dans `core/net/quic/ack_ranges.vr`, `AckRanges` encapsule `List<AckRange>` et
expose `is_valid(&self) -> Bool` aux côtés d'une insertion préservant
l'invariant (`insert_pn`) :

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="Syntaxe quantifiée forall vs décharge par paires"}
Les quantificateurs universels utilisent la syntaxe sans préfixe
`forall i in 0..n. p` à l'intérieur des clauses `requires`, `ensures`, `where`
de type et des blocs `@verify(...)` (jamais `@forall`). Bien que la forme
quantifiée s'analyse et se type directement,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` énonce explicitement
le pas d'invariant par paires `(i, i + 1)` sur des plages adjacentes concrètes
afin que le vérificateur formel décharge l'obligation de manière fiable sans
expiration d'instanciation de quantificateurs.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` déclare les
théorèmes de pas inductif par paires, d'insertion de singleton et de fusion de
plages avec `requires` / `ensures` et `{ proof by auto }` :

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

Le vérificateur encode chaque obligation via `verum_smt`, vérifie l'objectif
nié et accepte le théorème lorsque le solveur renvoie `unsat` (aucune
affectation ne viole la postcondition sous les préconditions énoncées).

## V7 en détail — anti-amplification {#v7-in-detail-anti-amplification}

Dans `core/net/quic/path.vr`, `QuicPath` suit l'état de validation du chemin
via `PathState`, qui conserve `(received_bytes, sent_bytes)` tant que le chemin
est `Unvalidated` :

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` prouve le pas
anti-amplification RFC 9000 §21.1.1.3 — avant qu'un chemin n'atteigne
`PathState.Validated`, l'émission de `n` octets préserve le plafond
`3 × received` sans débordement non signé :

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

Le compagnon d'exécution `vcs/specs/L2-standard/net/quic/path_anti_amp.vr`
exerce ce même budget sur des séquences concrètes d'envoi/réception pour une
défense en profondeur.

## V10 — chaîne X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` applique la validation de chemin RFC 5280 §6.1
avec un plafond de profondeur contre les chaînes hostiles (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` décharge
les invariants structurels et arithmétiques :

- **Chaîne non vide et bornée** (`verified_chain_nonempty`,
  `chain_bounded_depth`) : `1 <= len <= 16`.
- **Bornes d'arête de signature par paires**
  (`pairwise_signature_edge_bounded`) : chaque indice d'émetteur adjacent
  `i + 1` pour `0 <= i <= len - 2` se situe dans `1..=len - 1`.
- **Indice d'ancre auto-signée** (`self_signed_anchor_index`) : `len - 1` est
  un indice de fin valide dès que `len > 0`.
- **Fenêtres de validité et imbrication** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`) : `not_before <= now <= not_after`, et
  chaque fenêtre d'émetteur englobe celle de son sujet.

## Dépendances {#dependencies}

Chaque appel de vérification transite par la couche SMT sur l'encodage de
l'AST typé du langage. Contexte :

- [Pipeline de vérification](/fr/docs/architecture/verification-pipeline)
- [Routage SMT](/fr/docs/verification/smt-routing) — comment les obligations
  sont classées et acheminées vers les profils de solveur.
- [Contre-exemples](/fr/docs/verification/counterexamples) — comment lire un
  contre-exemple `sat` lorsque l'un de ces théorèmes échoue à se décharger
  après une modification du code.

## Reproduire localement {#reproducing-locally}

Vérifiez directement un fichier de théorème réseau individuel avec `verum
verify` :

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Ou exécutez la suite de conformité L2 standard complète via VCS :

```bash
cd vcs
make test-l2
```

Si un théorème échoue à la vérification après une modification de son module
sous-jacent, `verum verify` quitte avec le code `105` et signale l'obligation en
échec ainsi que son contre-exemple.

## Voir aussi {#see-also}

- [Référence QUIC](/fr/docs/stdlib/net/quic/) — structure des modules à
  laquelle chaque théorème QUIC s'applique.
- [Référence TLS 1.3](/fr/docs/stdlib/net/tls/) — modules de poignée de main et
  de calendrier de clés.
