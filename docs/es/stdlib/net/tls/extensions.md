---
sidebar_position: 3
title: "Extensiones de TLS 1.3 (RFC 8446 §4.2)"
description: "Catálogo completo de extensiones con disposición en el cable, reglas de portador y KAT exactos por byte."
locale: "es"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/es/docs/stdlib/net/tls/extensions"
---

# Extensiones de TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expone el tipo suma `Extension` y el
códec sensible al contexto utilizado por la capa de negociación TLS 1.3.
`decode_extensions_block(reader, ctx)` despacha según el contexto portador
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`), de modo que las extensiones
dependientes del contexto (`supported_versions`, `key_share` y `early_data`)
se decodifican en la variante exacta del portador.

Cada extensión envuelve su cuerpo con un prefijo de longitud `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Catálogo de extensiones {#extension-catalogue}

| ID | Nombre | Portadores | Códec | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | indirecto vía [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | constante + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (última), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` conserva `compress_certificate` (27), `pre_shared_key` (41)
y `signed_certificate_timestamp` (18) como cargas útiles `Extension.Unknown`,
mientras que los códecs dedicados en `core.net.tls13.cert_compress` y
`core.net.tls13.handshake.psk` codifican y decodifican directamente los
cuerpos de RFC 8879 y RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` selecciona uno de
los 16 identificadores GREASE mediante los cuatro bits bajos de su entrada
`UInt64`. Por ejemplo, la entrada `2` se codifica como `2a 2a 00 00`, un
identificador seguido de un cuerpo de longitud cero. El decodificador de
extensiones preserva el identificador y el cuerpo de cualquier extensión
desconocida al volver a codificarla. Un cuerpo truncado devuelve
`CodecError.Truncated`.

## Key share (§4.2.8) — tres portadores {#key-share-4-2-8-three-carriers}

La extensión `key_share` tiene tres formatos de cable estructuralmente
distintos según el portador:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← repetido por cada grupo ofrecido

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← único intercambio seleccionado

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← sin material de clave
```

Variantes del ADT (los campos tienen visibilidad
`public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) define puntos de
código para `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1`
(`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) y `Unknown(UInt16)`.
`NamedGroup.is_supported()` devuelve `true` para los grupos negociados
activamente: `X25519`, `Secp256r1` y `Secp384r1`. Véase
[`named_group_codepoints`](#references).

## `signature_algorithms` frente a `signature_algorithms_cert` (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Dos extensiones con *disposición de cable idéntica* pero identificadores
distintos:

- `signature_algorithms` (13) — lista de aceptación del extremo para la firma
  `CertificateVerify` del otro lado.
- `signature_algorithms_cert` (50) — lista de aceptación del extremo para las
  firmas de la *cadena de certificados*. Si está ausente, se aplica la lista
  de la otra extensión.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) define
variantes como `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, así como variantes
exclusivas de certificado como `RsaPkcs1Sha256`. Un esquema es válido para
`CertificateVerify` si y solo si es posterior a TLS 1.2 (sin SHA-1, sin RSA
PKCS#1 v1.5 y distinto de `Unknown`);
`SignatureScheme.is_valid_for_certificate_verify()` aplica este filtro.

## `supported_versions` (§4.2.1) — dos portadores {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 es `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` es siempre
`0x0303` (centinela `LEGACY_VERSION_TLS_1_2`). La versión negociada reside en
esta extensión. Los centinelas de degradación en `core.net.tls13.version`
(§4.1.3) complementan la comprobación: `DOWNGRADE_SENTINEL_TLS12`
(`"DOWNGRD\x01"`) y `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) ocupan los
últimos 8 bytes de `ServerHello.random` y provocan el aborto si un cliente
TLS 1.3 los detecta.

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` contiene las estructuras de reanudación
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
        opaque binder<32..255>   ← uno por identidad, salida HMAC-Hash
    }
}
```

Cálculo del binder (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` comprende todo hasta el bloque de binders, sin incluirlo. Use
`BinderFlavor.ResumptionBinder` para tickets de `NewSessionTicket` y
`BinderFlavor.ExternalBinder` para PSK aprovisionadas externamente.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` calcula
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` para ocultar la edad de
reloj real del ticket a observadores pasivos.

Véanse [`psk_extension_encode_kat`](#references) y
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — tres formas {#early-data-4-2-10-three-forms}

Un mismo ID de extensión (42) aparece en tres mensajes portadores con dos
formas en el cable:

- **ClientHello + EncryptedExtensions:** cuerpo vacío (0 bytes), decodificado
  como `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** `max_early_data_size` de 4 bytes (`UInt32` big-endian)
  que anuncia el límite de bytes 0-RTT para la siguiente reanudación.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Véanse [`nst_early_data_ext_kat`](#references) y
[`early_data_budget`](#references).

## Parámetros de transporte QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

La extensión con ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) envuelve una cadena
opaca de bytes con la codificación de parámetros de transporte QUIC producida
por `core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

La capa TLS transmite los bytes intactos; QUIC los analiza y valida durante el
procesamiento del apretón de manos. Véase
[`quic_tp_record_size_ext_kat`](#references).

## Límite de tamaño de registro (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Anuncia el tamaño máximo de texto claro de registro que el remitente está
dispuesto a recibir (`Extension.RecordSizeLimitExt { limit }`). El tope de
texto claro interno de TLS 1.3 es 16384 (2¹⁴); `limit` DEBE ser al menos 64
para evitar fragilidad en el tamaño de las alertas. Véase
[`quic_tp_record_size_ext_kat`](#references).

## Paso directo de extensiones desconocidas {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserva cualquier
tipo de extensión que `core.net.tls13.handshake.extension` no decodifica
estructuralmente, habilitando valores GREASE y compatibilidad hacia adelante
con extensiones no reconocidas del extremo remoto. Sus campos son privados en
`core.net.tls13.handshake.extension`; el código externo construye extensiones
GREASE de paso directo con `grease_extension` o recibe valores
`Extension.Unknown` de `decode_extension` y los reenvía a `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Referencias {#references}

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
