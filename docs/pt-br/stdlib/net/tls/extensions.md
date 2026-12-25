---
sidebar_position: 3
title: "Extensões TLS 1.3 (RFC 8446 §4.2)"
description: "Catálogo completo de extensões com layout na rede, regras de portadores e KATs exatos em bytes."
locale: "pt-br"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/pt-br/docs/stdlib/net/tls/extensions"
---

# Extensões TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expõe o tipo soma `Extension` e
o codec sensível ao contexto usado pela camada de handshake do TLS 1.3.
`decode_extensions_block(reader, ctx)` despacha com base no portador
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`) para que extensões dependentes
de contexto (`supported_versions`, `key_share` e `early_data`) sejam decodificadas na
variante exata do portador.

Cada extensão envolve seu corpo em um prefixo de comprimento `u16`:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Catálogo de extensões {#extension-catalogue}

| ID | Nome | Portadores | Codec | KAT |
|---:|------|------------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | indireto via [`certificate_request_encode`](#references) |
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

`decode_extension` preserva `compress_certificate` (27), `pre_shared_key`
(41) e `signed_certificate_timestamp` (18) como payloads `Extension.Unknown`,
enquanto codecs dedicados em `core.net.tls13.cert_compress` e
`core.net.tls13.handshake.psk` codificam e decodificam diretamente os corpos
da RFC 8879 e da RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` seleciona um dos
16 identificadores GREASE usando os quatro bits inferiores de sua entrada `UInt64`.
Por exemplo, a entrada `2` é codificada como `2a 2a 00 00`, um identificador seguido por
um corpo de comprimento zero. O decodificador de extensões preserva o identificador e o corpo
de uma extensão desconhecida na recodificação. Um corpo truncado retorna
`CodecError.Truncated`.

## Key share (§4.2.8) — três portadores {#key-share-4-2-8-three-carriers}

A extensão `key_share` possui três formas estruturalmente distintas na rede, dependendo
do portador:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← repetido por grupo oferecido

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← único compartilhamento selecionado

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← sem material de chave
```

Variantes de ADT (os campos têm visibilidade `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) define
pontos de código para `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1`
(`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) e `Unknown(UInt16)`.
`NamedGroup.is_supported()` retorna `true` para os grupos negociados ativamente:
`X25519`, `Secp256r1` e `Secp384r1`. Veja
[`named_group_codepoints`](#references).

## Signature algorithms vs signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Duas extensões com *layout na rede idêntico*, mas IDs diferentes:

- `signature_algorithms` (13) — lista de aceitação do par para a assinatura
  `CertificateVerify` do outro lado.
- `signature_algorithms_cert` (50) — lista de aceitação do par para
  assinaturas na própria *cadeia de certificados*. Se ausente, aplica-se a lista
  da outra extensão.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) define
variantes incluindo `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, e variantes exclusivas
para certificados como `RsaPkcs1Sha256`. Um esquema é válido para `CertificateVerify`
se e somente se for pós-TLS 1.2 (sem SHA-1, sem RSA PKCS#1 v1.5 e não `Unknown`);
`SignatureScheme.is_valid_for_certificate_verify()` impõe esse filtro.

## Supported versions (§4.2.1) — dois portadores {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 é `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` é sempre
`0x0303` (sentinela `LEGACY_VERSION_TLS_1_2`). A versão negociada reside nesta
extensão. Sentinelas de downgrade em `core.net.tls13.version` (§4.1.3)
complementam a verificação: `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) e
`DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) ficam nos últimos 8 bytes de
`ServerHello.random` e disparam um aborto quando detectadas por um cliente TLS 1.3.

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` carrega as estruturas de retomada (`PskIdentity`,
`OfferedPsks`, `encode_identities`, `encode_binders`, `encode_offered_psks`,
`derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`):

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← um por identidade, saída de HMAC-Hash
    }
}
```

Cálculo do binder (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` é tudo até o bloco de binders, excluindo o próprio bloco.
Use `BinderFlavor.ResumptionBinder` para tíquetes de `NewSessionTicket` e
`BinderFlavor.ExternalBinder` para PSKs provisionadas externamente.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` calcula
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` para ocultar a idade em tempo
real do tíquete de observadores passivos.

Veja [`psk_extension_encode_kat`](#references) e
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — três formas {#early-data-4-2-10-three-forms}

Um mesmo ID de extensão (42) aparece em três mensagens portadoras com dois formatos
na rede:

- **ClientHello + EncryptedExtensions:** corpo vazio (0 bytes), decodificado como
  `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** `max_early_data_size` de 4 bytes (`UInt32` big-endian)
  anunciando o limite de bytes de 0-RTT para a próxima retomada.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Veja [`nst_early_data_ext_kat`](#references) e
[`early_data_budget`](#references).

## Parâmetros de transporte QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

A extensão de ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) envolve uma cadeia opaca de bytes
contendo a representação de rede dos parâmetros de transporte QUIC produzida por
`core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

A camada TLS repassa os bytes literalmente; o QUIC os analisa e valida
durante o processamento do handshake. Veja [`quic_tp_record_size_ext_kat`](#references).

## Limite de tamanho de registro (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Anuncia o tamanho máximo de texto plano de registro que o remetente está disposto a
receber (`Extension.RecordSizeLimitExt { limit }`). O teto de texto plano interno do TLS 1.3
é 16384 (2¹⁴); `limit` DEVE ser pelo menos 64 para evitar fragilidade com o tamanho
de alertas. Veja [`quic_tp_record_size_ext_kat`](#references).

## Repasse de extensão desconhecida {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserva qualquer
tipo de extensão que `core.net.tls13.handshake.extension` não decodifica
estruturalmente, dando suporte a valores GREASE e compatibilidade futura com extensões
não reconhecidas do par. Seus campos são privados a `core.net.tls13.handshake.extension`;
chamadores constroem extensões de repasse GREASE via `grease_extension` ou
recebem valores `Extension.Unknown` de `decode_extension` e os repassam
para `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Referências {#references}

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
