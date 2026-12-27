---
sidebar_position: 3
title: "Extensões TLS 1.3 (RFC 8446 §4.2)"
description: "Catálogo completo de extensões TLS 1.3 com layout de rede, regras de portadores, GREASE, PSK, early data e parâmetros de transporte QUIC."
status: unverified
status_detail: "Codecs de extensão e auxiliares GREASE estão implementados em core.net.tls13.handshake.{extension, grease, psk} e core.net.tls13.cert_compress; as suítes de codepoints named_group, sig_scheme e version são stable enquanto as suítes de extensões permanecem não verificadas."
locale: "pt-br"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/pt-br/docs/stdlib/net/tls/extensions"
---

# Extensões TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expõe o tipo soma `Extension` e o codec sensível ao contexto usado nas mensagens de handshake do TLS 1.3. `decode_extensions_block(reader, ctx)` despacha com base em `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) para que extensões sensíveis ao contexto (`supported_versions`, `key_share`, `early_data`) sejam decodificadas em sua variante exata de portador.

Cada extensão envolve seu corpo em um ID de tipo big-endian de 16 bits e comprimento em bytes de 16 bits:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Início rápido {#quick-start}

Gere uma extensão GREASE da RFC 8701 e valide os grupos nomeados e esquemas de assinatura suportados do TLS 1.3 sem abrir um socket:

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

## Catálogo de extensões {#extension-catalogue}

| ID | Nome | Portadores | Codec / representação |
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

`decode_extension` preserva `compress_certificate` (`27`), `pre_shared_key` (`41`) e `signed_certificate_timestamp` (`18`) como payloads `Extension.Unknown`, enquanto codecs dedicados em `core.net.tls13.cert_compress` e `core.net.tls13.handshake.psk` codificam e decodificam seus corpos da RFC 8879 e RFC 8446 §4.2.11 diretamente.

`core.net.tls13.handshake.grease.grease_extension(entropy)` seleciona um dos 16 identificadores GREASE da RFC 8701 a partir dos quatro bits menos significativos de sua entrada `UInt64` (por exemplo, `2` codifica-se como `2a 2a 00 00`). Extensões desconhecidas preservam seu identificador e corpo bruto através de decodificação/recodificação; corpos truncados retornam `CodecError.Truncated`.

## Compartilhamento de chave (§4.2.8) — três portadores {#key-share-4-2-8-three-carriers}

`key_share` possui três layouts de rede distintos dependendo da mensagem portadora:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // repetido por grupo oferecido

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // única parte selecionada

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // sem material de chave
```

As variantes `Extension` correspondentes (os campos têm visibilidade `public(in core.net.tls13.handshake)`):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) define codepoints para `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) e `Unknown(UInt16)`. `NamedGroup.is_supported()` retorna `true` para `X25519`, `Secp256r1` e `Secp384r1`; `LocalDhePool` e `compute_dhe` atualmente realizam troca de chaves para `X25519` e `Secp256r1` (passar `Secp384r1` retorna `TlsError.IllegalParameter`).

## `signature_algorithms` vs `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Ambas as extensões compartilham o mesmo layout de rede sob IDs diferentes:

- `signature_algorithms` (`13`) — esquemas aceitos para a assinatura `CertificateVerify` do par.
- `signature_algorithms_cert` (`50`) — esquemas aceitos para assinaturas na própria cadeia de certificados (assume `signature_algorithms` por padrão quando ausente).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) inclui `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` e esquemas exclusivos de certificado como `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` rejeita SHA-1, RSA PKCS#1 v1.5 e `Unknown`.

## `supported_versions` (§4.2.1) — dois portadores {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

O TLS 1.3 é `0x0304` (`TLS_1_3`), enquanto `ClientHello.legacy_version` permanece `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` também define `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) e `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) para detecção de downgrade conforme a RFC 8446 §4.1.3.

## Chave pré-compartilhada (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` expõe `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` e `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // um por identidade, saída HMAC-Hash
    }
}
```

Derivação do binder (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` cobre tudo até o bloco de binders, excluindo-o. Selecione `BinderFlavor.ResumptionBinder` para tickets de sessão e `BinderFlavor.ExternalBinder` para PSKs provisionadas externamente. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` computa `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Dados antecipados (§4.2.10) {#early-data-4-2-10}

A extensão de ID `42` aparece em três portadores com dois formatos de rede:

- **`ClientHello` e `EncryptedExtensions`**: corpo vazio (0 bytes), representado como `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`**: `max_early_data_size` (`UInt32`) big-endian de 4 bytes, anunciando o orçamento máximo de bytes 0-RTT para retomada.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Parâmetros de transporte QUIC (RFC 9001 §8.2) e limite de tamanho de registro (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`)**: envolve a sequência opaca de bytes produzida por `core.net.quic.transport_params.encode` e a repassa literalmente entre o handshake TLS 1.3 e o QUIC.
- **`record_size_limit` (`28`)**: carrega um limite de 16 bits (`Extension.RecordSizeLimitExt { limit }`), limitado superiormente por `16384` (2¹⁴) e recomendado com valor mínimo de `64` para evitar fragmentação de alertas.

## Repasse de extensões desconhecidas e GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserva extensões não reconhecidas para GREASE e compatibilidade futura. Seus campos são privados a `core.net.tls13.handshake.extension`; os chamadores constroem valores GREASE com `grease_extension` ou passam valores decodificados `Extension.Unknown` diretamente para `encode_extension`:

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

## Veja também {#see-also}

- [Visão geral de `core.net.tls13`](/pt-br/docs/stdlib/net/tls/) — mapa de módulos e status de conformidade.
- [Máquina de estados de handshake](/pt-br/docs/stdlib/net/tls/handshake) — como as extensões conduzem `ClientSm` e `ServerSm`.
- [Parâmetros de transporte QUIC](/pt-br/docs/stdlib/net/quic/transport-params) — formato de rede transportado dentro da extensão `57`.
