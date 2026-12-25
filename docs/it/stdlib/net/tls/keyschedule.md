---
sidebar_position: 4
title: Key schedule TLS 1.3 (RFC 8446 §7)
description: HKDF-Expand-Label, Derive-Secret e la catena di segreti early → handshake → master → traffico.
locale: "it"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/it/docs/stdlib/net/tls/keyschedule"
---

# Key schedule TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` implementa la catena completa dei segreti early →
handshake → applicazione con fasi tipizzate. Il schedule attraversa quattro
tipi di segreto (`EarlySecret`, `HandshakeSecret`, `MasterSecret`,
`TrafficSecret`), memorizzando il materiale grezzo in `SecretBytes`:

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

Ogni transizione di fase è un metodo sul tipo della fase corrente: si deriva
il salt per `HandshakeSecret.derive(...)` tramite
`EarlySecret.to_handshake_input()` e il salt per `MasterSecret.derive(...)`
tramite `HandshakeSecret.to_master_input()`. `SecretBytes` avvolge `List<Byte>`
come trasportatore tipizzato di segreti; l'azzeramento automatico al rilascio
non viene ancora emesso, quindi i chiamanti rilasciano o sovrascrivono
esplicitamente i buffer sensibili quando richiesto.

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

Formato wire `HkdfLabel` esatto al byte secondo RFC 8446 §7.1 per
`"c hs traffic"`:

```
[0x00 0x20]                                    ← lunghezza = 32
[0x12]                                         ← lunghezza di "tls13 " ++ etichetta (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 byte
[0x20]                                         ← lunghezza del contesto = 32
[Hash(ClientHello || ServerHello)]             ← byte del contesto
```

Vedere [`hkdf_expand_label_kat`](#references) e
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Catalogo delle etichette (`core.net.tls13.keyschedule.derive_secret`):

| Etichetta | Scopo |
|-----------|-------|
| `"ext binder"` | Chiave binder PSK esterna |
| `"res binder"` | Chiave binder PSK di ripresa |
| `"c e traffic"` | Traffico iniziale del client (0-RTT) |
| `"e exp master"` | Master esportatore iniziale |
| `"c hs traffic"` | Traffico handshake del client |
| `"s hs traffic"` | Traffico handshake del server |
| `"c ap traffic"` | Traffico applicativo del client |
| `"s ap traffic"` | Traffico applicativo del server |
| `"exp master"` | Segreto master esportatore |
| `"res master"` | Segreto master di ripresa |
| `"derived"` | Etichetta di inoltro tra fasi |
| `"finished"` | Derivazione della chiave MAC Finished |
| `"key"` / `"iv"` | Chiave / IV AEAD per singolo record |
| `"traffic upd"` | Rotazione KeyUpdate |
| `"resumption"` | Derivazione NST → PSK |

Vedere [`derive_secret_label_distinct`](#references) (supporto V1).

## Segreto iniziale (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 zeri se assente)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` accetta il digest del
transcript fino al `ClientHello` completo, inclusi i binder PSK, e
restituisce `Result<SecretBytes, HkdfError>`. Il suo output è di 32 byte per
SHA-256 e 48 byte per SHA-384. L'helper per gli early data
(`core.net.tls13.handshake.early_data.derive`) chiama questo metodo e deriva
insieme `client_early_traffic`.

Scegliere una chiave binder PSK con `derive_binder_key(&early, flavor)` da
`core.net.tls13.handshake.psk`. Usare `BinderFlavor.ResumptionBinder` per un
ticket di sessione e `BinderFlavor.ExternalBinder` per una PSK fornita
esternamente. La scelta seleziona l'etichetta HKDF utilizzata dal key schedule
e separa i due MAC binder per la stessa PSK e lo stesso transcript.

`EarlySecret.derive_no_psk(hash)` produce la variante senza PSK in cui l'input
PSK è il vettore di tutti zeri; `EarlySecret.derive_with_psk(hash, psk)`
estrae da una PSK fornita. Vedere [`early_secret_paths`](#references) e
[`early_data_budget`](#references).

## Segreto di handshake (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Segreto master (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 zeri)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Segreto di traffico → chiavi AEAD {#traffic-secret-aead-keys}

La chiave e l'IV per singolo record sono derivati da
`TrafficSecret.derive_keys(key_len, 12)` tramite `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` fornisce 16 byte per AES-128-GCM / AES-128-CCM e 32
byte per AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()`
negozia attivamente `TlsAes128GcmSha256`, `TlsAes256GcmSha384` e
`TlsChaCha20Poly1305Sha256`.

## Rotazione KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` fa avanzare il segreto di traffico
applicativo:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Il teorema V2 ([`v2_key_update_theorem`](#references)) verifica:

- Monotonicità del contatore: `generation_{N+1} = generation_N + 1` per
  direzione.
- Limite di scarto tra peer: `|generation_tx - generation_rx| ≤ 1` in
  qualsiasi momento.
- Azzeramento della sequenza per record: `record_seq = 0` a ogni nuova
  generazione.

## Chiave MAC Finished {#finished-mac-key}

`TrafficSecret.finished_key()` deriva la chiave MAC per i messaggi `Finished`:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Esportatore (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` ed
`EarlySecret.early_exporter_master(&transcript_after_ch)` espongono i segreti
master esportatori della RFC 8446 §7.5. I chiamanti che implementano
esportatori RFC 5705 personalizzati li compongono con
`derive_secret_with_empty_transcript` e `hkdf_expand_label`.

QUIC **non** usa l'esportatore RFC 5705 per la protezione dei pacchetti: per la
RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` espande
direttamente il `TrafficSecret` TLS 1.3 con `HKDF-Expand-Label` utilizzando le
etichette `"quic key"`, `"quic iv"`, `"quic hp"` e `"quic ku"` (per gli
aggiornamenti delle chiavi).

## Teorema V1 {#v1-theorem}

`derive_secret` è iniettivo sulle etichette: etichette distinte producono
byte di output distinti sotto l'assunzione HMAC standard. V1
([`v1_derive_secret_theorem`](#references)) verifica staticamente la
distinzione del catalogo delle etichette e il contratto sulla lunghezza
dell'output tramite `verum verify`.

## Riferimenti {#references}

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
