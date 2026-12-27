---
sidebar_position: 3
title: "Estensioni TLS 1.3 (RFC 8446 §4.2)"
description: "Catalogo completo delle estensioni TLS 1.3 con formato su filo, regole dei trasportatori, GREASE, PSK, early data e parametri di trasporto QUIC."
status: unverified
status_detail: "I codec delle estensioni e gli helper GREASE sono implementati in core.net.tls13.handshake.{extension, grease, psk} e core.net.tls13.cert_compress; le suite dei codepoint named_group, sig_scheme e version sono stable mentre le suite delle estensioni restano non verificate."
locale: "it"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/it/docs/stdlib/net/tls/extensions"
---

# Estensioni TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` espone il tipo somma `Extension` e il codec sensibile al contesto utilizzato nei messaggi di handshake TLS 1.3. `decode_extensions_block(reader, ctx)` effettua il dispatch su `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) in modo che le estensioni sensibili al contesto (`supported_versions`, `key_share`, `early_data`) vengano decodificate nella variante esatta del trasportatore.

Ogni estensione racchiude il proprio corpo in un ID di tipo big-endian a 16 bit e una lunghezza in byte a 16 bit:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Avvio rapido {#quick-start}

Genera un'estensione GREASE RFC 8701 e convalida i gruppi denominati e gli schemi di firma TLS 1.3 supportati senza aprire un socket:

```verum
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let ext = grease_extension(2_u64);
    assert(NamedGroup.X25519.is_supported());
    assert(NamedGroup.Secp256r1.is_supported());
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    assert(!SignatureScheme.RsaPkcs1Sha256.is_valid_for_certificate_verify());
    let _e = ext;
    print("tls13 extensions ok\n");
}
```

## Catalogo delle estensioni {#extension-catalogue}

| ID | Nome | Trasportatori | Codec / rappresentazione |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Preservata come `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (ultima), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` preserva `compress_certificate` (`27`), `pre_shared_key` (`41`) e `signed_certificate_timestamp` (`18`) come payload `Extension.Unknown`, mentre codec dedicati in `core.net.tls13.cert_compress` e `core.net.tls13.handshake.psk` codificano e decodificano direttamente i relativi corpi RFC 8879 e RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` seleziona uno dei 16 identificatori GREASE RFC 8701 dai quattro bit meno significativi del suo input `UInt64` (ad esempio, `2` viene codificato come `2a 2a 00 00`). Le estensioni sconosciute preservano il proprio identificatore e corpo grezzo attraverso decodifica/ricodifica; i corpi troncati restituiscono `CodecError.Truncated`.

## Key share (§4.2.8) — tre trasportatori {#key-share-4-2-8-three-carriers}

`key_share` possiede tre distinti formati su filo a seconda del messaggio trasportatore:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // ripetuto per ogni gruppo offerto

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // singola share selezionata

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // nessun materiale chiave
```

Le varianti `Extension` corrispondenti (i campi hanno visibilità `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) definisce codepoint per `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) e `Unknown(UInt16)`. `NamedGroup.is_supported()` restituisce `true` per `X25519`, `Secp256r1` e `Secp384r1`; `LocalDhePool` e `compute_dhe` eseguono attualmente lo scambio di chiavi per `X25519` e `Secp256r1` (passando `Secp384r1` viene restituito `TlsError.IllegalParameter`).

## `signature_algorithms` vs `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Entrambe le estensioni condividono lo stesso formato su filo sotto ID diversi:

- `signature_algorithms` (`13`) — schemi accettati per la firma `CertificateVerify` del peer.
- `signature_algorithms_cert` (`50`) — schemi accettati per le firme sulla catena di certificati stessa (predefinito uguale a `signature_algorithms` se assente).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) include `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` e schemi riservati ai soli certificati come `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` rifiuta SHA-1, RSA PKCS#1 v1.5 e `Unknown`.

## `supported_versions` (§4.2.1) — due trasportatori {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 è `0x0304` (`TLS_1_3`), mentre `ClientHello.legacy_version` rimane `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` definisce inoltre `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) e `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) per il rilevamento dei downgrade RFC 8446 §4.1.3.

## Chiave pre-condivisa (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` espone `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` e `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // uno per identità, output di HMAC-Hash
    }
}
```

Derivazione del binder (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` copre tutto fino al blocco dei binder escluso. Selezionare `BinderFlavor.ResumptionBinder` per i ticket di sessione e `BinderFlavor.ExternalBinder` per le PSK configurate esternamente. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` calcola `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Early data (§4.2.10) {#early-data-4-2-10}

L'estensione con ID `42` compare su tre trasportatori con due forme su filo:

- **`ClientHello` ed `EncryptedExtensions`:** corpo vuoto (0 byte), rappresentato come `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`:** `max_early_data_size` (`UInt32`) big-endian a 4 byte, che annuncia il budget massimo in byte 0-RTT per la ripresa.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Parametri di trasporto QUIC (RFC 9001 §8.2) e limite di dimensione dei record (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`):** avvolge la sequenza opaca di byte prodotta da `core.net.quic.transport_params.encode` e la trasmette invariata tra l'handshake TLS 1.3 e QUIC.
- **`record_size_limit` (`28`):** trasporta un limite a 16 bit (`Extension.RecordSizeLimitExt { limit }`), limitato superiormente da `16384` (2¹⁴) e raccomandato ad almeno `64` per evitare la frammentazione degli alert.

## Pass-through delle estensioni sconosciute e GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserva le estensioni non riconosciute per GREASE e la compatibilità futura. I suoi campi sono privati a `core.net.tls13.handshake.extension`; i chiamanti costruiscono valori GREASE con `grease_extension` o passano valori `Extension.Unknown` decodificati direttamente a `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.handshake.codec.{CodecError};

fn encode_grease() -> Result<List<Byte>, CodecError> {
    let ext = grease_extension(2_u64);
    let mut out: List<Byte> = [];
    encode_extension(&ext, &mut out)?;  // [0x2A, 0x2A, 0x00, 0x00]
    Result.Ok(out)
}
```

## Vedere anche {#see-also}

- [Panoramica di `core.net.tls13`](/it/docs/stdlib/net/tls/) — mappa dei moduli e stato di conformità.
- [Macchina a stati dell'handshake](/it/docs/stdlib/net/tls/handshake) — come le estensioni guidano `ClientSm` e `ServerSm`.
- [Parametri di trasporto QUIC](/it/docs/stdlib/net/quic/transport-params) — formato su filo trasportato all'interno dell'estensione `57`.
