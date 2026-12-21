---
sidebar_position: 3
title: "TLS 1.3 扩展（RFC 8446 §4.2）"
description: "完整扩展目录，涵盖线缆格式、载体规则及精确到字节的已知答案测试（KAT）。"
locale: "zh"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/zh/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 扩展 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` 公开了 TLS 1.3 握手层使用的 `Extension` 和类型（sum type）与上下文感知编解码器。`decode_extensions_block(reader, ctx)` 会根据载体 `ExtensionContext`（`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` / `NewSessionTicketCtx`）进行分派，从而把上下文相关的扩展（`supported_versions`、`key_share` 和 `early_data`）精确解码为对应载体变体。

每个扩展都在主体前包裹一个 `u16` 长度前缀：

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## 扩展目录 {#extension-catalogue}

| ID | 名称 | 载体 | 编解码器 | KAT |
|---:|------|------|----------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | 通过 [`certificate_request_encode`](#references) 间接覆盖 |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | 常量 + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH（末尾）, SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` 将 `compress_certificate`（27）、`pre_shared_key`（41）和 `signed_certificate_timestamp`（18）保留为 `Extension.Unknown` 负载，而位于 `core.net.tls13.cert_compress` 和 `core.net.tls13.handshake.psk` 中的专用编解码器则直接编解码 RFC 8879 与 RFC 8446 §4.2.11 的扩展体。

`core.net.tls13.handshake.grease.grease_extension(entropy)` 使用其 `UInt64` 输入的低 4 位选择 16 个 GREASE 标识符之一。例如，输入 `2` 编码为 `2a 2a 00 00`，即一个标识符后跟零长度主体。扩展解码器会在重新编码时保留未知扩展的标识符和主体。截断的主体会返回 `CodecError.Truncated`。

## Key share (§4.2.8) — 三种载体 {#key-share-4-2-8-three-carriers}

`key_share` 扩展根据载体不同具有三种结构各异的线缆格式：

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← 对每个提供的组重复

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← 单个选定的共享项

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← 不含密钥材料
```

ADT 变体（字段可见性为 `public(in core.net.tls13.handshake)`）：

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`（`core.net.tls13.named_group`，RFC 8446 §4.2.7）定义了 `X25519`（`0x001D`）、`Secp256r1`（`0x0017`）、`Secp384r1`（`0x0018`）、`Secp521r1`（`0x0019`）、`X448`（`0x001E`）、`Ffdhe2048`（`0x0100`）、`Ffdhe3072`（`0x0101`）、`Ffdhe4096`（`0x0102`）以及 `Unknown(UInt16)` 的码点。`NamedGroup.is_supported()` 仅对实际参与协商的组返回 `true`：`X25519`、`Secp256r1` 与 `Secp384r1`。参见 [`named_group_codepoints`](#references)。

## signature_algorithms 与 signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

两个扩展具有*完全相同的线缆布局*，仅 ID 不同：

- `signature_algorithms`（13）— 对等方为另一侧的 `CertificateVerify` 签名接受的算法列表。
- `signature_algorithms_cert`（50）— 对等方为*证书链本身*上的签名接受的算法列表。若缺失，则沿用 `signature_algorithms` 的列表。

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme`（`core.net.tls13.sig_scheme`，§4.2.3 / §4.4.3）定义了包括 `EcdsaSecp256r1Sha256`、`EcdsaSecp384r1Sha384`、`RsaPssRsaeSha256`、`RsaPssPssSha256`、`Ed25519Scheme` 在内的变体，以及仅限证书使用的变体（例如 `RsaPkcs1Sha256`）。某种方案合法用于 `CertificateVerify` 当且仅当它属于 TLS 1.2 之后的方案（不含 SHA-1、不含 RSA PKCS#1 v1.5，且不为 `Unknown`）；`SignatureScheme.is_valid_for_certificate_verify()` 负责强制该过滤。

## Supported versions (§4.2.1) — 两种载体 {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 为 `0x0304`（`TLS_1_3`）；`ClientHello.legacy_version` 始终为 `0x0303`（`LEGACY_VERSION_TLS_1_2` 哨兵值）。真正协商的版本位于此扩展中。`core.net.tls13.version` 中的降级哨兵（§4.1.3）对检查形成补充：`DOWNGRADE_SENTINEL_TLS12`（`"DOWNGRD\x01"`）和 `DOWNGRADE_SENTINEL_TLS11`（`"DOWNGRD\x00"`）位于 `ServerHello.random` 的最后 8 字节，TLS 1.3 客户端一旦检测到就会中止握手。

## Pre-shared key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` 承载会话恢复结构（`PskIdentity`、`OfferedPsks`、`encode_identities`、`encode_binders`、`encode_offered_psks`、`derive_binder_key`、`compute_binder`、`verify_binder`、`obfuscated_ticket_age`）：

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← 每个标识一个，为 HMAC-Hash 输出
    }
}
```

绑定器（binder）计算（§4.2.11.2）：

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` 是截至但不包含 binders 块本身的全部内容。对来自 `NewSessionTicket` 的票据使用 `BinderFlavor.ResumptionBinder`，对外部配置的 PSK 使用 `BinderFlavor.ExternalBinder`。

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` 计算 `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`，以向被动观察者隐藏票据的真实时钟年龄。

参见 [`psk_extension_encode_kat`](#references) 与 [`binder_flavor_label`](#references)。

## Early data (§4.2.10) — 三种形态 {#early-data-4-2-10-three-forms}

同一个扩展 ID（42）出现在三种载体消息中，对应两种线缆形态：

- **ClientHello + EncryptedExtensions：** 空主体（0 字节），解码为 `EarlyDataIndication.EarlyDataClient`。
- **NewSessionTicket：** 4 字节大端 `max_early_data_size`（`UInt32`），宣告下次恢复时的 0-RTT 字节上限。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

参见 [`nst_early_data_ext_kat`](#references) 与 [`early_data_budget`](#references)。

## QUIC 传输参数 (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

扩展 ID 57（`EXT_QUIC_TRANSPORT_PARAMETERS`）包裹一段不透明字节串，承载由 `core.net.quic.transport_params.encode` 生成的 QUIC 传输参数线缆数据：

```
[0x00 0x39] [outer_len u16] [body bytes]
```

TLS 层原样透传这些字节；QUIC 在握手处理期间对其进行解析和校验。参见 [`quic_tp_record_size_ext_kat`](#references)。

## 记录大小限制 (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

宣告发送方愿意接收的最大记录明文长度（`Extension.RecordSizeLimitExt { limit }`）。TLS 1.3 内部明文上限为 16384（2¹⁴）；`limit` 必须至少为 64，以避免告警长度脆弱性。参见 [`quic_tp_record_size_ext_kat`](#references)。

## 未知扩展透传 {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` 保存 `core.net.tls13.handshake.extension` 未做结构化解码的任何扩展类型，从而支持 GREASE 值以及对未识别对等方扩展的向前兼容。其字段对 `core.net.tls13.handshake.extension` 私有；调用方可通过 `grease_extension` 构造 GREASE 透传扩展，或将 `decode_extension` 返回的 `Extension.Unknown` 值直接透传给 `encode_extension`：

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## 参考 {#references}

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
