---
sidebar_position: 4
title: Calendrier de clés TLS 1.3 (RFC 8446 §7)
description: HKDF-Expand-Label, Derive-Secret et la chaîne des secrets early → handshake → master → trafic.
locale: "fr"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/fr/docs/stdlib/net/tls/keyschedule"
---

# Calendrier de clés TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implémente la chaîne complète de secrets
early → handshake → application à l'aide d'étapes typées. Le calendrier
traverse quatre types de secrets (`EarlySecret`, `HandshakeSecret`,
`MasterSecret`, `TrafficSecret`), stockant les octets bruts dans
`SecretBytes` :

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

Chaque transition d'étape est une méthode sur le type courant : vous dérivez
le sel de `HandshakeSecret.derive(...)` via `EarlySecret.to_handshake_input()`
et le sel de `MasterSecret.derive(...)` via `HandshakeSecret.to_master_input()`.
`SecretBytes` encapsule `List<Byte>` comme porteur typé de secret ; la remise
à zéro automatique à la destruction n'est pas encore émise, si bien que les
appelants libèrent ou écrasent explicitement les tampons sensibles lorsque
cela est requis.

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
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

Représentation fil exacte à l'octet de `HkdfLabel` selon RFC 8446 §7.1 pour
`"c hs traffic"` :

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
|-------|---------|
| `"ext binder"` | Clé binder de PSK externe |
| `"res binder"` | Clé binder de PSK de reprise |
| `"c e traffic"` | Trafic anticipé client (0-RTT) |
| `"e exp master"` | Secret maître d'exportation anticipée |
| `"c hs traffic"` | Trafic handshake client |
| `"s hs traffic"` | Trafic handshake serveur |
| `"c ap traffic"` | Trafic applicatif client |
| `"s ap traffic"` | Trafic applicatif serveur |
| `"exp master"` | Secret maître d'exportation |
| `"res master"` | Secret maître de reprise |
| `"derived"` | Étiquette de transition entre étapes |
| `"finished"` | Dérivation de la clé MAC Finished |
| `"key"` / `"iv"` | Clé / IV AEAD par enregistrement |
| `"traffic upd"` | Rotation KeyUpdate |
| `"resumption"` | Dérivation NST → PSK |

Voir [`derive_secret_label_distinct`](#references) (support V1).

## Secret initial (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 zéros sans PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` prend le condensat de
transcription couvrant le `ClientHello` complet, binders PSK inclus, et
renvoie `Result<SecretBytes, HkdfError>`. Sa sortie mesure 32 octets pour
SHA-256 et 48 octets pour SHA-384. L'assistant de données anticipées
(`core.net.tls13.handshake.early_data.derive`) appelle cette méthode et dérive
`client_early_traffic` en parallèle.

Choisissez une clé binder PSK avec `derive_binder_key(&early, flavor)` depuis
`core.net.tls13.handshake.psk`. Utilisez `BinderFlavor.ResumptionBinder` pour
un ticket de session et `BinderFlavor.ExternalBinder` pour une PSK
provisionnée en externe. Ce choix sélectionne l'étiquette HKDF employée par le
calendrier et sépare les deux MAC de binder pour une même PSK et une même
transcription.

`EarlySecret.derive_no_psk(hash)` produit la variante sans PSK où l'entrée PSK
est le vecteur nul ; `EarlySecret.derive_with_psk(hash, psk)` extrait à partir
d'une PSK fournie. Voir [`early_secret_paths`](#references) et
[`early_data_budget`](#references).

## Secret de poignée de main (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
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

La clé et l'IV par enregistrement sont dérivés par
`TrafficSecret.derive_keys(key_len, 12)` via `HKDF-Expand-Label` :

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` renvoie 16 octets pour AES-128-GCM / AES-128-CCM et 32
octets pour AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()`
négocie activement `TlsAes128GcmSha256`, `TlsAes256GcmSha384` et
`TlsChaCha20Poly1305Sha256`.

## Rotation KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` fait progresser le secret de trafic
applicatif :

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Le théorème V2 ([`v2_key_update_theorem`](#references)) vérifie :

- Monotonie du compteur : `generation_{N+1} = generation_N + 1` par direction.
- Écart maximal entre pairs : `|generation_tx - generation_rx| ≤ 1` à tout instant.
- Réinitialisation de séquence par enregistrement : `record_seq = 0` à chaque nouvelle génération.

## Clé MAC Finished {#finished-mac-key}

`TrafficSecret.finished_key()` dérive la clé MAC des messages `Finished` :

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

`MasterSecret.exporter_master(&transcript_after_server_fin)` et
`EarlySecret.early_exporter_master(&transcript_after_ch)` exposent les secrets
maîtres d'exportation RFC 8446 §7.5. Les appelants mettant en œuvre des
exportateurs RFC 5705 personnalisés les combinent avec
`derive_secret_with_empty_transcript` et `hkdf_expand_label`.

QUIC n'utilise **pas** l'exportateur RFC 5705 pour la protection des paquets :
conformément à RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys`
étend directement le `TrafficSecret` TLS 1.3 par `HKDF-Expand-Label` avec les
étiquettes `"quic key"`, `"quic iv"`, `"quic hp"` et `"quic ku"` (pour les
rotations de clés).

## Théorème V1 {#v1-theorem}

`derive_secret` est injectif vis-à-vis de l'étiquette : des étiquettes
distinctes produisent des octets de sortie distincts sous l'hypothèse HMAC
standard. V1 ([`v1_derive_secret_theorem`](#references)) vérifie statiquement
la distinction deux à deux du catalogue d'étiquettes et le contrat de longueur
de sortie via `verum verify`.

## Références {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/early_exporter_master_kat.vr`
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
