---
sidebar_position: 3
title: "Extensiones de TLS 1.3 (RFC 8446 §4.2)"
description: "Catálogo completo de extensiones de TLS 1.3 con disposición en red, reglas de portador, GREASE, PSK, datos tempranos y parámetros de transporte QUIC."
status: unverified
status_detail: "Los códecs de extensiones y los auxiliares GREASE están implementados en core.net.tls13.handshake.{extension, grease, psk} y core.net.tls13.cert_compress; las suites de puntos de código de named_group, sig_scheme y version son estables mientras que las suites de extensiones permanecen sin verificar."
locale: "es"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/es/docs/stdlib/net/tls/extensions"
---

# Extensiones de TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expone el tipo suma `Extension` y el códec sensible al contexto utilizado en los mensajes de handshake de TLS 1.3. `decode_extensions_block(reader, ctx)` despacha según `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) para que las extensiones dependientes del contexto (`supported_versions`, `key_share`, `early_data`) se decodifiquen en su variante portadora exacta.

Cada extensión envuelve su cuerpo en un identificador de tipo big-endian de 16 bits y una longitud en bytes de 16 bits:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Inicio rápido {#quick-start}

Genere una extensión GREASE de RFC 8701 y valide los grupos con nombre y esquemas de firma compatibles de TLS 1.3 sin abrir un socket:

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

## Catálogo de extensiones {#extension-catalogue}

| ID | Nombre | Portadores | Códec / representación |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Preservada como `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (última), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` preserva `compress_certificate` (`27`), `pre_shared_key` (`41`) y `signed_certificate_timestamp` (`18`) como cargas útiles `Extension.Unknown`, mientras que los códecs dedicados en `core.net.tls13.cert_compress` y `core.net.tls13.handshake.psk` codifican y decodifican directamente sus cuerpos de RFC 8879 y RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` selecciona uno de los 16 identificadores GREASE de RFC 8701 a partir de los cuatro bits bajos de su entrada `UInt64` (por ejemplo, `2` se codifica como `2a 2a 00 00`). Las extensiones desconocidas conservan su identificador y su cuerpo sin procesar durante la decodificación y recodificación; los cuerpos truncados devuelven `CodecError.Truncated`.

## Intercambio de claves (§4.2.8) — tres portadores {#key-share-4-2-8-three-carriers}

`key_share` tiene tres disposiciones en red distintas según el mensaje portador:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // repetido por cada grupo ofrecido

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // una única parte seleccionada

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // sin material de clave
```

Las variantes correspondientes de `Extension` (los campos tienen visibilidad `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) define puntos de código para `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) y `Unknown(UInt16)`. `NamedGroup.is_supported()` devuelve `true` para `X25519`, `Secp256r1` y `Secp384r1`; `LocalDhePool` y `compute_dhe` realizan actualmente el intercambio de claves para `X25519` y `Secp256r1` (pasar `Secp384r1` devuelve `TlsError.IllegalParameter`).

## `signature_algorithms` frente a `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Ambas extensiones comparten la misma disposición en red bajo distintos IDs:

- `signature_algorithms` (`13`) — esquemas aceptados para la firma `CertificateVerify` del par.
- `signature_algorithms_cert` (`50`) — esquemas aceptados para las firmas de la propia cadena de certificados (toma por defecto `signature_algorithms` cuando está ausente).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) incluye `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` y esquemas exclusivos para certificados como `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` rechaza SHA-1, RSA PKCS#1 v1.5 y `Unknown`.

## `supported_versions` (§4.2.1) — dos portadores {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 es `0x0304` (`TLS_1_3`), mientras que `ClientHello.legacy_version` permanece en `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` también define `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) y `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) para la detección de degradación de RFC 8446 §4.1.3.

## Clave precompartida (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` expone `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` y `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // uno por identidad, salida de HMAC-Hash
    }
}
```

Derivación del vinculador (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" o "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` abarca todo hasta el bloque de vinculadores excluyendo este. Seleccione `BinderFlavor.ResumptionBinder` para tickets de sesión y `BinderFlavor.ExternalBinder` para PSKs aprovisionadas externamente. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` calcula `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Datos tempranos (§4.2.10) {#early-data-4-2-10}

La extensión ID `42` aparece en tres portadores con dos formas en red:

- **`ClientHello` y `EncryptedExtensions`**: cuerpo vacío (0 bytes), representado como `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`**: `max_early_data_size` big-endian de 4 bytes (`UInt32`), que anuncia el presupuesto máximo en bytes 0-RTT para reanudación.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Parámetros de transporte QUIC (RFC 9001 §8.2) y límite de tamaño de registro (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: envuelve la secuencia opaca de bytes producida por `core.net.quic.transport_params.encode` y la transfiere literalmente entre el handshake TLS 1.3 y QUIC.
- **`record_size_limit` (`28`)**: transporta un límite de 16 bits (`Extension.RecordSizeLimitExt { limit }`), acotado superiormente por `16384` (2¹⁴) y recomendado como al menos `64` para evitar la fragmentación de alertas.

## Paso transparente de extensiones desconocidas y GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserva extensiones no reconocidas para GREASE y compatibilidad futura. Sus campos son privados para `core.net.tls13.handshake.extension`; los llamadores construyen valores GREASE con `grease_extension` o pasan valores `Extension.Unknown` decodificados directamente a `encode_extension`:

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

## Véase también {#see-also}

- [Resumen de `core.net.tls13`](/es/docs/stdlib/net/tls/) — mapa de módulos y estado de conformidad.
- [Máquina de estados del handshake](/es/docs/stdlib/net/tls/handshake) — cómo impulsan las extensiones a `ClientSm` y `ServerSm`.
- [Parámetros de transporte QUIC](/es/docs/stdlib/net/quic/transport-params) — formato en red transportado dentro de la extensión `57`.
