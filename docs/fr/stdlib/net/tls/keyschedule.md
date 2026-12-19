---
sidebar_position: 4
title: Calendrier de clés TLS 1.3 (RFC 8446 §7)
description: HKDF-Expand-Label, Derive-Secret et la chaîne des secrets early → handshake → master → trafic.
locale: "fr"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "61f112ef4db2be3b"
slug: "/fr/docs/stdlib/net/tls/keyschedule"
---

# Calendrier de clés TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implémente l'intégralité de la chaîne des secrets
early → handshake → application avec des étapes typées. Le calendrier traverse
quatre sortes de secrets :

```
PSK?                           DHE?
  │                             │
  ▼                             ▼
EarlySecret ──────► HandshakeSecret ──────► MasterSecret
  │                             │                │
  │ binder_key                  │ c_hs_traffic   │ c_ap_traffic
  │ res/ext binder              │ s_hs_traffic   │ s_ap_traffic
  │ c_e_traffic                 │                │ exporter_master
  │ e_exp_master                │                │ resumption_master
```

Chaque transition est une méthode sur le type de l'étape courante ; vous ne
pouvez pas appeler `HandshakeSecret.client_traffic()` sans passer d'abord par
`EarlySecret.to_handshake_input()`.

## HKDF-Expand-Label (§7.1) {#hkdf-expand-label-7-1}

```
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

API :

```verum
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

Format fil exact à l'octet de `HkdfLabel` selon la RFC 8446 §7.1 pour `"c hs traffic"` :

```
[0x00 0x20]                                    ← longueur = 32
[0x12]                                         ← longueur de "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 octets
[0x20]                                         ← longueur du contexte = 32
[Hash(ClientHello || ServerHello)]             ← octets de contexte
```

Voir [`hkdf_expand_label_kat`](#references) et
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Catalogue des étiquettes (`core.net.tls13.keyschedule.derive_secret`) :

| Étiquette | Rôle |
|-----------|------|
| `"ext binder"` | Clé de lieur PSK externe |
| `"res binder"` | Clé de lieur PSK de reprise |
| `"c e traffic"` | Trafic précoce client (0-RTT) |
| `"e exp master"` | Secret maître d'exportation précoce |
| `"c hs traffic"` | Trafic de poignée de main client |
| `"s hs traffic"` | Trafic de poignée de main serveur |
| `"c ap traffic"` | Trafic applicatif client |
| `"s ap traffic"` | Trafic applicatif serveur |
| `"exp master"` | Secret maître d'exportation |
| `"res master"` | Secret maître de reprise |
| `"derived"` | Étiquette de transmission entre étapes |
| `"finished"` | Dérivation de la clé MAC Finished |
| `"key"` / `"iv"` | Clé / IV AEAD par enregistrement |
| `"traffic upd"` | Rotation KeyUpdate |
| `"resumption"` | Dérivation NST → PSK |

Voir [`derive_secret_label_distinct`](#references) (support V1).

## Secret précoce (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 zéros si aucune PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` prend le condensat de
transcription jusqu'au ClientHello complet, lieurs PSK compris, et renvoie
`Result<SecretBytes, HkdfError>`. Sa sortie fait 32 octets pour SHA-256 et
48 octets pour SHA-384. La poignée de main avec données précoces appelle cette
méthode et dérive séparément le secret de trafic client.

Choisissez une clé de lieur PSK avec `derive_binder_key(&early, flavor)` depuis
`core.net.tls13.handshake.psk`. Utilisez `BinderFlavor.ResumptionBinder` pour
un ticket de session et `BinderFlavor.ExternalBinder` pour une PSK fournie
en externe. Ce choix sélectionne l'étiquette HKDF utilisée par le calendrier de
clés et sépare les deux MAC de lieur pour une même PSK et une même transcription.

`EarlySecret.derive_no_psk(hash)` produit la variante sans PSK où l'entrée
PSK est le vecteur tout à zéro. Voir
[`early_secret_paths`](#references) et
[`early_data_budget`](#references).

## Secret de poignée de main (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE partagé)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Secret maître (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 zéros)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Secret de trafic → clés AEAD {#traffic-secret-aead-keys}

Clé / IV par enregistrement dérivés par HKDF-Expand-Label sur le secret de
trafic de l'étape :

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`key_len` vaut 16 pour AES-128-GCM / AES-128-CCM, 32 pour AES-256-GCM /
ChaCha20-Poly1305.

## Rotation KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Le théorème V2 ([`v2_key_update_theorem`](#references)) prouve :

- Monotonie du compteur : `generation_{N+1} = generation_N + 1` par direction.
- Plafond d'écart entre pairs : `|generation_tx - generation_rx| ≤ 1` à tout instant.
- Réinitialisation de séquence par enregistrement : `record_seq = 0` à chaque nouvelle génération.

## Clé MAC Finished {#finished-mac-key}

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Exportateur (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

Utilisé par QUIC pour dériver les secrets de trafic QUIC après la poignée de
main (étiquettes `"quic key"`, `"quic iv"`, `"quic hp"`).

## Théorème V1 {#v1-theorem}

`derive_secret` est injectif sur les étiquettes : des étiquettes distinctes
produisent des octets de sortie distincts avec une probabilité écrasante sous
l'hypothèse standard sur HMAC. V1 ([`v1_derive_secret_theorem`](#references))
décharge le contrat de distinction du catalogue d'étiquettes et de longueur de
sortie à travers la couche SMT.

## Références {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/keyschedule_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_directional_separation.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_phase_direction.vr`
- `vcs/specs/L2-standard/net/tls13/key_update_rotation_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/hash_kind_output_len.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
