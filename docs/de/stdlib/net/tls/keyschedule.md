---
sidebar_position: 4
title: "TLS 1.3-Schlüsselplan (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret und die Early- → Handshake- → Master- → Traffic-Secret-Kette."
locale: "de"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "61f112ef4db2be3b"
slug: "/de/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3-Schlüsselplan — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementiert die vollständige Early- → Handshake- →
Application-Secret-Kette mit typisierten Phasen. Der Schlüsselplan durchläuft
vier Arten von Secrets:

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

Jeder Übergang ist eine Methode auf dem Typ der aktuellen Phase; Sie können
`HandshakeSecret.client_traffic()` nicht aufrufen, ohne zuvor
`EarlySecret.to_handshake_input()` durchlaufen zu haben.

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

API:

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

Bytegenaues `HkdfLabel`-Wire-Format nach RFC 8446 §7.1 für `"c hs traffic"`:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← "tls13 " ++ Labellänge (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 Bytes
[0x20]                                         ← Kontextlänge = 32
[Hash(ClientHello || ServerHello)]             ← Kontextbytes
```

Siehe [`hkdf_expand_label_kat`](#references) und
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Label-Katalog (`core.net.tls13.keyschedule.derive_secret`):

| Label | Zweck |
|-------|-------|
| `"ext binder"` | Externer PSK-Binder-Schlüssel |
| `"res binder"` | Wiederaufnahme-PSK-Binder-Schlüssel |
| `"c e traffic"` | Client-Early-Traffic (0-RTT) |
| `"e exp master"` | Early Exporter Master |
| `"c hs traffic"` | Client-Handshake-Traffic |
| `"s hs traffic"` | Server-Handshake-Traffic |
| `"c ap traffic"` | Client-Application-Traffic |
| `"s ap traffic"` | Server-Application-Traffic |
| `"exp master"` | Exporter Master Secret |
| `"res master"` | Resumption Master Secret |
| `"derived"` | Weiterleitungs-Label zwischen Phasen |
| `"finished"` | Ableitung des Finished-MAC-Schlüssels |
| `"key"` / `"iv"` | AEAD-Schlüssel / IV je Record |
| `"traffic upd"` | KeyUpdate-Rotation |
| `"resumption"` | NST → PSK-Ableitung |

Siehe [`derive_secret_label_distinct`](#references) (V1-Unterstützung).

## Early Secret (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 Nullen falls kein PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` nimmt den Transkript-Digest
bis einschließlich des vollständigen ClientHello samt PSK-Bindern entgegen und gibt
`Result<SecretBytes, HkdfError>` zurück. Die Ausgabe umfasst 32 Bytes für SHA-256 und
48 Bytes für SHA-384. Der Early-Data-Handshake ruft diese Methode auf und leitet
das Client-Traffic-Secret getrennt ab.

Wählen Sie einen PSK-Binder-Schlüssel mit `derive_binder_key(&early, flavor)` aus
`core.net.tls13.handshake.psk`. Verwenden Sie `BinderFlavor.ResumptionBinder` für ein
Sitzungsticket und `BinderFlavor.ExternalBinder` für einen extern bereitgestellten
PSK. Die Wahl bestimmt das vom Schlüsselplan verwendete HKDF-Label und trennt
die beiden Binder-MACs für denselben PSK und dasselbe Transkript.

`EarlySecret.derive_no_psk(hash)` erzeugt die Variante ohne PSK, bei der die
PSK-Eingabe der Nullvektor ist. Siehe
[`early_secret_paths`](#references) und
[`early_data_budget`](#references).

## Handshake Secret (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Master Secret (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 Nullen)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Traffic Secret → AEAD-Schlüssel {#traffic-secret-aead-keys}

Schlüssel und IV je Record, abgeleitet durch HKDF-Expand-Label auf dem
Traffic-Secret der jeweiligen Phase:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`key_len` beträgt 16 für AES-128-GCM / AES-128-CCM und 32 für AES-256-GCM /
ChaCha20-Poly1305.

## KeyUpdate-Rotation (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Das V2-Theorem ([`v2_key_update_theorem`](#references)) beweist:

- Zählermonotonie: `generation_{N+1} = generation_N + 1` je
  Richtung.
- Begrenzung der Peer-Differenz: `|generation_tx - generation_rx| ≤ 1` zu jedem Zeitpunkt.
- Rücksetzen der Sequenz je Record: `record_seq = 0` bei jeder neuen Generation.

## Finished-MAC-Schlüssel {#finished-mac-key}

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(alles))
```

## Exporter (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

Wird von QUIC verwendet, um QUIC-Traffic-Secrets nach dem Handshake abzuleiten
(Labels `"quic key"`, `"quic iv"`, `"quic hp"`).

## V1-Theorem {#v1-theorem}

`derive_secret` ist label-injektiv: verschiedene Labels erzeugen unter der
üblichen HMAC-Annahme mit überwältigender Wahrscheinlichkeit verschiedene Ausgabebytes.
V1 ([`v1_derive_secret_theorem`](#references))
entlädt den Vertrag über die paarweise Verschiedenheit des Label-Katalogs + die Ausgabelänge
durch die SMT-Schicht.

## Referenzen {#references}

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
