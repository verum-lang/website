---
sidebar_position: 3
title: "Extensiones de TLS 1.3 (RFC 8446 §4.2)"
description: "Catálogo completo de extensiones con disposición en el cable, reglas de portador y KAT exactos por byte."
locale: "es"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b62e1da2cb13bf22"
slug: "/es/docs/stdlib/net/tls/extensions"
---

# Extensiones de TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expone un único tipo suma `Extension` que
cubre todas las extensiones que warp habla. El decodificador es consciente del
contexto: `decode_extensions_block(reader, ctx)` despacha según el mensaje
portador (`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` /
`EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` /
`NewSessionTicketCtx`) para que `supported_versions` se expanda correctamente
en `SupportedVersionsClient` frente a `SupportedVersionsServer`.

Cada extensión envuelve su cuerpo con un prefijo de longitud `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Catálogo de extensiones {#extension-catalogue}

| ID | Nombre | Portadores | KAT |
|---:|--------|------------|-----|
| 0 | `server_name` | CH, EE | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | indirecto mediante [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | — (CT v1.1) |
| 28 | `record_size_limit` | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |
| 27 | `compress_certificate` (RFC 8879) | CH | [`cert_compress_rfc8879`](#references) |
| 41 | `pre_shared_key` | CH (última), SH | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |

`core.net.tls13.handshake.grease.grease_extension(entropy)` selecciona uno de
los 16 identificadores GREASE utilizando los cuatro bits bajos de su entrada
`UInt64`. Por ejemplo, la entrada `2` se codifica como `2a 2a 00 00`, un
identificador seguido de un cuerpo de longitud cero. El decodificador de
extensiones preserva el identificador y el cuerpo de una extensión desconocida
al volver a codificarla. Un cuerpo truncado devuelve `CodecError.Truncated`.

## Key share (§4.2.8) — tres portadores {#key-share-4-2-8-three-carriers}

La extensión KeyShare tiene tres formas estructuralmente distintas en el cable
según el portador:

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

ADT:

```verum
public type Extension is
    // ...
    | KeyShareClient { shares: List<KeyShareEntry> }
    | KeyShareServer { share:  KeyShareEntry }
    | KeyShareHelloRetryRequest { selected_group: NamedGroup }
    // ...
```

Grupos nombrados soportados (RFC 8446 §4.2.7): X25519 (0x001D, obligatorio),
Secp256r1 (0x0017, obligatorio para WebPKI), Secp384r1, Secp521r1, X448,
ffdhe2048/3072/4096. Véase
[`named_group_codepoints`](#references).

## Signature algorithms frente a signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Dos extensiones con *disposición en el cable idéntica* pero ID diferentes:

- `signature_algorithms` (13) — lista de aceptación del par para la firma
  `CertificateVerify` del otro lado.
- `signature_algorithms_cert` (50) — lista de aceptación del par para las
  firmas de la propia *cadena de certificados*. Si está ausente, se aplica la
  lista de la otra extensión.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

Puntos de código `SignatureScheme` (§4.2.3 / §4.4.3): `rsa_pkcs1_sha256`,
`ecdsa_secp256r1_sha256`, `rsa_pss_rsae_sha256`, `ed25519`, etc. Un esquema
es válido para `CertificateVerify` si y solo si es posterior a TLS 1.2 (sin
SHA-1, sin PKCS#1 v1.5); `SignatureScheme.is_valid_for_certificate_verify()`
lo hace cumplir.

## Versiones soportadas (§4.2.1) — dos portadores {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 es `0x0304`; la versión heredada en el campo externo
`ClientHello.legacy_version` es siempre `0x0303` (centinela de TLS 1.2). La
versión *real* reside en esta extensión. Los centinelas de degradación (§4.1.3)
complementan la lógica: un cliente compatible con TLS 1.3 que reciba TLS 1.2
debe comprobar si aparece `DOWNGRD\x01` en los últimos 8 bytes de
`ServerHello.random` y abortar si está presente.

## Clave precompartida (§4.2.11) {#pre-shared-key-4-2-11}

El portador de reanudación: identifica las PSK ofrecidas por el cliente más
los vínculos HMAC (binders) que prueban su posesión:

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

`Truncate(CH1)` = todo hasta el bloque de binders, excluyendo el propio
bloque de binders. `ResumptionBinder` para tickets provenientes de
`NewSessionTicket`; `ExternalBinder` para PSK fuera de banda.

`obfuscated_ticket_age = (elapsed_ms + ticket_age_add) mod 2^32`
oculta la antigüedad en tiempo real a los observadores pasivos.

Véanse [`psk_extension_encode_kat`](#references),
[`binder_flavor_label`](#references).

## Datos tempranos (§4.2.10) — tres formas {#early-data-4-2-10-three-forms}

Mismo ID de extensión (42), tres formas según el portador:

- **ClientHello + EncryptedExtensions:** cuerpo vacío (0 bytes).
- **NewSessionTicket:** `max_early_data_size` de 4 bytes (u32 big-endian)
  — anuncia el presupuesto de 0-RTT para la siguiente reanudación.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Véanse [`nst_early_data_ext_kat`](#references),
[`early_data_budget`](#references).

## Parámetros de transporte de QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

El ID de extensión 57 envuelve una cadena de bytes opaca que transporta los
`transport_params` de QUIC emitidos en el cable por
`core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

La capa TLS no analiza el cuerpo; QUIC se encarga de ello una vez que se
completa el handshake. Véase [`quic_tp_record_size_ext_kat`](#references).

## Límite de tamaño de registro (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Anuncia el tamaño máximo de texto plano de registro que el emisor está
dispuesto a recibir. El límite máximo de texto plano interno de TLS 1.3 es
16384 (2¹⁴); `limit` DEBE ser ≥ 64 para evitar fragilidad con el tamaño de
las alertas. Véase [`quic_tp_record_size_ext_kat`](#references).

## Paso transparente de extensiones desconocidas {#unknown-extension-passthrough}

```verum
Extension.Unknown { ext_type: UInt16, data: List<Byte> }
```

Preserva cualquier tipo de extensión que warp no decodifique estructuralmente.
Es necesario para GREASE y para compatibilidad hacia adelante cuando un par
anuncia una extensión que la plataforma aún no comprende.

## Referencias {#references}

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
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
