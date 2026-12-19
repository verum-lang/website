---
sidebar_position: 3
title: "TLS 1.3 扩展（RFC 8446 §4.2）"
description: "完整扩展目录，涵盖线缆格式、载体规则及精确到字节的已知答案测试（KAT）。"
locale: "zh"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b62e1da2cb13bf22"
slug: "/zh/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 扩展 —— RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` 暴露了一个单一的 `Extension` 和类型，覆盖 `warp` 所支持的每一种扩展。解码器具有上下文感知能力：`decode_extensions_block(reader, ctx)` 根据载体消息（`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` / `NewSessionTicketCtx`）进行分发，从而使 `supported_versions` 能够正确展开为 `SupportedVersionsClient` 或 `SupportedVersionsServer`。

每个扩展都将其主体封装在一个 `u16` 长度前缀中：

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## 扩展目录 {#extension-catalogue}

| ID | 名称 | 载体 | KAT |
|---:|------|------|-----|
| 0 | `server_name` | CH, EE | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | 通过 [`certificate_request_encode`](#references) 间接覆盖 |
| 16 | `application_layer_protocol_negotiation` | CH, EE | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | — (CT v1.1) |
| 28 | `record_size_limit` | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |
| 27 | `compress_certificate` (RFC 8879) | CH | [`cert_compress_rfc8879`](#references) |
| 41 | `pre_shared_key` | CH（最后一个）, SH | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | [`encrypted_extensions_encode`](#references)、[`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | [`psk_cookie_status_ext_kat`](#references)、[`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | [`psk_cookie_status_ext_kat`](#references)、[`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |

`core.net.tls13.handshake.grease.grease_extension(entropy)` 使用其 `UInt64` 输入的低 4 位从 16 个 GREASE 标识符中选择一个。例如，输入 `2` 会编码为 `2a 2a 00 00`，即一个标识符后跟零长度主体。扩展解码器会在重新编码时保留未知扩展的标识符和主体。截断的主体将返回 `CodecError.Truncated`。

## 密钥共享（§4.2.8）—— 三种载体 {#key-share-4-2-8-three-carriers}

根据载体的不同，KeyShare 扩展具有三种在结构上截然不同的线缆格式：

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← 按所提供组重复

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← 单个选定共享

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← 无密钥材料
```

代数数据类型（ADT）：

```verum
public type Extension is
    // ...
    | KeyShareClient { shares: List<KeyShareEntry> }
    | KeyShareServer { share:  KeyShareEntry }
    | KeyShareHelloRetryRequest { selected_group: NamedGroup }
    // ...
```

支持的命名组（RFC 8446 §4.2.7）：X25519（0x001D，强制要求）、Secp256r1（0x0017，WebPKI 强制要求）、Secp384r1、Secp521r1、X448、ffdhe2048/3072/4096。参见 [`named_group_codepoints`](#references)。

## `signature_algorithms` 与 `signature_algorithms_cert`（§4.2.3） {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

这两个扩展具有*完全相同的线缆布局*，但 ID 不同：

- `signature_algorithms` (13) —— 对端可接受的另一方 `CertificateVerify` 签名算法列表。
- `signature_algorithms_cert` (50) —— 对端可接受的*证书链自身*上的签名算法列表。如果缺失，则沿用另一个扩展的列表。

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` 码点（§4.2.3 / §4.4.3）：`rsa_pkcs1_sha256`、`ecdsa_secp256r1_sha256`、`rsa_pss_rsae_sha256`、`ed25519` 等。当且仅当某个方案为 TLS 1.2 之后的方案（不含 SHA-1，不含 PKCS#1 v1.5）时，才合法用于 `CertificateVerify`；`SignatureScheme.is_valid_for_certificate_verify()` 对此进行强制检查。

## 支持的版本（§4.2.1）—— 两种载体 {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 为 `0x0304`；外层 `ClientHello.legacy_version` 中的旧版本号始终为 `0x0303`（TLS 1.2 哨兵值）。*真实*版本号位于此扩展中。降级哨兵（§4.1.3）对此逻辑起到补充作用：支持 1.3 的客户端如果收到 TLS 1.2，必须检查 `ServerHello.random` 的最后 8 个字节是否包含 `DOWNGRD\x01`，如果存在则中止连接。

## 预共享密钥（§4.2.11） {#pre-shared-key-4-2-11}

会话恢复载体：标识客户端提供的 PSK 以及用于证明持有权的 HMAC 绑定器（binder）：

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← 每个 identity 对应一个，为 HMAC-Hash 输出
    }
}
```

绑定器计算（§4.2.11.2）：

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` = 除绑定器块本身外、截至绑定器块之前的所有内容。来自 `NewSessionTicket` 的票据使用 `ResumptionBinder`；带外（out-of-band）PSK 使用 `ExternalBinder`。

`obfuscated_ticket_age = (elapsed_ms + ticket_age_add) mod 2^32` 用于对被动观察者隐藏真实墙钟票据年龄。

参见 [`psk_extension_encode_kat`](#references)、[`binder_flavor_label`](#references)。

## 早期数据（§4.2.10）—— 三种形式 {#early-data-4-2-10-three-forms}

相同的扩展 ID (42)，根据载体呈现三种形态：

- **ClientHello + EncryptedExtensions：** 空主体（0 字节）。
- **NewSessionTicket：** 4 字节 `max_early_data_size`（大端序 u32）—— 通告下次会话恢复的 0-RTT 额度。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

参见 [`nst_early_data_ext_kat`](#references)、[`early_data_budget`](#references)。

## QUIC 传输参数（RFC 9001 §8.2） {#quic-transport-parameters-rfc-9001-8-2}

扩展 ID 57 封装了一个不透明字节串，携带由 `core.net.quic.transport_params.encode` 发出的 QUIC `transport_params` 线缆数据：

```
[0x00 0x39] [outer_len u16] [body bytes]
```

TLS 层不解析该主体；QUIC 在握手完成后对其进行处理。参见 [`quic_tp_record_size_ext_kat`](#references)。

## 记录大小限制（RFC 8449） {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

通告发送方愿意接收的最大记录明文大小。TLS 1.3 内部明文上限为 16384 (2¹⁴)；`limit` 必须 ≥ 64，以避免告警大小脆弱性。参见 [`quic_tp_record_size_ext_kat`](#references)。

## 未知扩展透传 {#unknown-extension-passthrough}

```verum
Extension.Unknown { ext_type: UInt16, data: List<Byte> }
```

保留 `warp` 未进行结构化解码的任何扩展类型。这对于 GREASE 以及在对端通告本平台尚不支持的扩展时保持前向兼容性十分必要。

## 参考 {#references}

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
