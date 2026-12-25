---
sidebar_position: 3
title: Estensioni TLS 1.3 (RFC 8446 §4.2)
description: Catalogo completo delle estensioni con formato wire, regole di trasporto e KAT esatti al byte.
locale: "it"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/it/docs/stdlib/net/tls/extensions"
---

# Estensioni TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` espone il tipo somma `Extension` e il
codec sensibile al contesto usato dallo strato di handshake TLS 1.3.
`decode_extensions_block(reader, ctx)` effettua il dispatch in base al
trasportatore `ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`) in modo che le estensioni
dipendenti dal contesto (`supported_versions`, `key_share` ed `early_data`)
vengano decodificate nella variante esatta del trasportatore.

Ogni estensione racchiude il proprio corpo in un prefisso di lunghezza `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Catalogo delle estensioni {#extension-catalogue}

| ID | Nome | Trasportatori | Codec | KAT |
|---:|------|---------------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | indiretto via [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | costante + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (ultima), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` preserva `compress_certificate` (27), `pre_shared_key`
(41) e `signed_certificate_timestamp` (18) come payload `Extension.Unknown`,
mentre codec dedicati in `core.net.tls13.cert_compress` e
`core.net.tls13.handshake.psk` codificano e decodificano direttamente i corpi
RFC 8879 e RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` seleziona uno dei
16 identificatori GREASE utilizzando i quattro bit bassi del suo input
`UInt64`. Ad esempio, l'input `2` viene codificato come `2a 2a 00 00`, un
identificatore seguito da un corpo di lunghezza zero. Il decodificatore delle
estensioni preserva l'identificatore e il corpo di un'estensione sconosciuta
alla ricodifica. Un corpo troncato restituisce `CodecError.Truncated`.

## Key share (§4.2.8) — tre trasportatori {#key-share-4-2-8-three-carriers}

L'estensione `key_share` presenta tre forme wire strutturalmente distinte a
seconda del trasportatore:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← ripetuto per ciascun gruppo offerto

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← singola share selezionata

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← nessun materiale di chiave
```

Varianti ADT (i campi hanno visibilità `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) definisce i
codepoint per `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1`
(`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) e `Unknown(UInt16)`.
`NamedGroup.is_supported()` restituisce `true` per i gruppi negoziati
attivamente: `X25519`, `Secp256r1` e `Secp384r1`. Vedere
[`named_group_codepoints`](#references).

## Algoritmi di firma vs signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Due estensioni con *formato wire identico* ma ID diversi:

- `signature_algorithms` (13) — lista di accettazione del peer per la firma
  `CertificateVerify` dell'altra parte.
- `signature_algorithms_cert` (50) — lista di accettazione del peer per le
  firme sulla *catena di certificati* stessa. Se assente, si applica la lista
  dell'altra estensione.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) definisce
varianti tra cui `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, e varianti per i soli
certificati come `RsaPkcs1Sha256`. Uno schema è lecito per
`CertificateVerify` se e solo se è post-TLS-1.2 (niente SHA-1, niente RSA
PKCS#1 v1.5 e diverso da `Unknown`);
`SignatureScheme.is_valid_for_certificate_verify()` applica questo filtro.

## Versioni supportate (§4.2.1) — due trasportatori {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 è `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` è sempre
`0x0303` (sentinella `LEGACY_VERSION_TLS_1_2`). La versione negoziata risiede
in questa estensione. Le sentinelle di downgrade in `core.net.tls13.version`
(§4.1.3) completano il controllo: `DOWNGRADE_SENTINEL_TLS12`
(`"DOWNGRD\x01"`) e `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) si trovano
negli ultimi 8 byte di `ServerHello.random` e provocano un'interruzione
quando rilevate da un client TLS 1.3.

## Chiave pre-condivisa (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` trasporta le strutture di ripresa
(`PskIdentity`, `OfferedPsks`, `encode_identities`, `encode_binders`,
`encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`):

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← uno per identità, output HMAC-Hash
    }
}
```

Calcolo del binder (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` comprende tutto ciò che precede ed esclude il blocco dei
binder stesso. Usare `BinderFlavor.ResumptionBinder` per i ticket provenienti
da `NewSessionTicket`, e `BinderFlavor.ExternalBinder` per le PSK fornite
esternamente.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` calcola
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` per mascherare l'età
temporale effettiva del ticket agli osservatori passivi.

Vedere [`psk_extension_encode_kat`](#references) e
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — tre forme {#early-data-4-2-10-three-forms}

Un unico ID estensione (42) compare in tre messaggi trasportatori con due
forme wire:

- **ClientHello + EncryptedExtensions:** corpo vuoto (0 byte), decodificato
  come `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** `max_early_data_size` a 4 byte (`UInt32` big-endian)
  che annuncia il limite di byte 0-RTT per la ripresa successiva.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Vedere [`nst_early_data_ext_kat`](#references) e
[`early_data_budget`](#references).

## Parametri di trasporto QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

L'estensione ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) racchiude una stringa di
byte opaca che trasporta il formato wire dei parametri di trasporto QUIC
prodotto da `core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

Lo strato TLS inoltra i byte alla lettera; QUIC li analizza e li convalida
durante l'elaborazione dell'handshake. Vedere
[`quic_tp_record_size_ext_kat`](#references).

## Limite dimensione record (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Annuncia la dimensione massima del testo in chiaro di un record che il
mittente è disposto a ricevere (`Extension.RecordSizeLimitExt { limit }`). Il
tetto del testo in chiaro interno di TLS 1.3 è 16384 (2¹⁴); `limit` DEVE
essere almeno 64 per evitare fragilità nella dimensione degli alert. Vedere
[`quic_tp_record_size_ext_kat`](#references).

## Pass-through di estensioni sconosciute {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserva qualsiasi
tipo di estensione che `core.net.tls13.handshake.extension` non decodifica
strutturalmente, supportando i valori GREASE e la compatibilità in avanti con
estensioni sconosciute del peer. I suoi campi sono privati per
`core.net.tls13.handshake.extension`; i chiamanti costruiscono estensioni
pass-through GREASE tramite `grease_extension` oppure ricevono valori
`Extension.Unknown` da `decode_extension` e li passano a `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Riferimenti {#references}

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/signature_algorithms_cert_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/key_share_extension_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_cookie_status_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_ke_mode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/post_handshake_auth_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/quic_tp_record_size_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/cert_compress_rfc8879.vr`
- `vcs/specs/L2-standard/net/tls13/grease_rfc8701.vr`
- `vcs/specs/L2-standard/net/tls13/named_group_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/signature_scheme_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
