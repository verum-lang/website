---
sidebar_position: 3
title: "TLS 1.3 扩展（RFC 8446 §4.2）"
description: "完整的 TLS 1.3 扩展目录，涵盖线协议布局、载体规则、GREASE、PSK、早期数据以及 QUIC 传输参数。"
status: unverified
status_detail: "扩展编解码器与 GREASE 辅助函数实现于 core.net.tls13.handshake.{extension, grease, psk} 与 core.net.tls13.cert_compress；named_group、sig_scheme 与 version 码点测试套件处于稳定（stable）状态，而扩展测试套件仍处于未验证（unverified）状态。"
locale: "zh"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/zh/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 扩展 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` 暴露了跨 TLS 1.3 握手消息使用的 `Extension` 和类型与上下文感知编解码器。`decode_extensions_block(reader, ctx)` 根据 `ExtensionContext`（`ClientHelloCtx`、`ServerHelloCtx`、`HelloRetryRequestCtx`、`EncryptedExtensionsCtx`、`CertificateCtx`、`CertificateRequestCtx`、`NewSessionTicketCtx`）进行分派，使上下文敏感扩展（`supported_versions`、`key_share`、`early_data`）能够精确解码为对应的载体变体。

每个扩展都在其主体之前包裹 16 位大端类型 ID 与 16 位字节长度：

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## 快速开始 {#quick-start}

无需打开套接字，直接生成 RFC 8701 GREASE 扩展并校验受支持的 TLS 1.3 命名组与签名方案：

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

## 扩展目录 {#extension-catalogue}

| ID | 名称 | 载体 | 编解码器 / 表示 |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH、EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH、CR、Cert、CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH、EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH、CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH、EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH、CR、Cert | 保留为 `Extension.Unknown` |
| `27` | `compress_certificate`（RFC 8879） | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit`（RFC 8449） | CH、EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH（最后一个）、SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH、EE、NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH、SH、HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH、HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH、CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH、SH、HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters`（RFC 9001 §8.2） | CH、EE | `Extension.QuicTransportParametersExt` |

`decode_extension` 将 `compress_certificate`（`27`）、`pre_shared_key`（`41`）和 `signed_certificate_timestamp`（`18`）保留为 `Extension.Unknown` 载荷，而 `core.net.tls13.cert_compress` 与 `core.net.tls13.handshake.psk` 中的专用编解码器则直接编解码它们的 RFC 8879 和 RFC 8446 §4.2.11 主体。

`core.net.tls13.handshake.grease.grease_extension(entropy)` 根据其 `UInt64` 输入的低 4 位选择 16 个 RFC 8701 GREASE 标识符之一（例如，`2` 编码为 `2a 2a 00 00`）。未知扩展在解码/重新编码过程中保留其标识符和原始主体；截断的主体则返回 `CodecError.Truncated`。

## 密钥共享（§4.2.8）— 三种载体 {#key-share-4-2-8-three-carriers}

`key_share` 依据载体消息的不同具有三种不同的线协议布局：

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // 按提供的每个组重复

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // 单个选定的共享

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // 无密钥材料
```

对应的 `Extension` 变体（字段具有 `public(in core.net.tls13.handshake)` 可见性）：

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`（`core.net.tls13.named_group`，RFC 8446 §4.2.7）定义了 `X25519`（`0x001D`）、`Secp256r1`（`0x0017`）、`Secp384r1`（`0x0018`）、`Secp521r1`（`0x0019`）、`X448`（`0x001E`）、`Ffdhe2048`（`0x0100`）、`Ffdhe3072`（`0x0101`）、`Ffdhe4096`（`0x0102`）以及 `Unknown(UInt16)` 的码点。`NamedGroup.is_supported()` 对 `X25519`、`Secp256r1` 与 `Secp384r1` 返回 `true`；`LocalDhePool` 与 `compute_dhe` 目前为 `X25519` 和 `Secp256r1` 执行密钥交换（传入 `Secp384r1` 会返回 `TlsError.IllegalParameter`）。

## `signature_algorithms` 与 `signature_algorithms_cert`（§4.2.3） {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

这两个扩展在不同 ID 下共享相同的线协议布局：

- `signature_algorithms`（`13`）—— 对端 `CertificateVerify` 签名可接受的方案。
- `signature_algorithms_cert`（`50`）—— 证书链本身签名可接受的方案（缺省时回退为 `signature_algorithms`）。

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme`（`core.net.tls13.sig_scheme`）包括 `EcdsaSecp256r1Sha256`、`EcdsaSecp384r1Sha384`、`RsaPssRsaeSha256`、`RsaPssPssSha256`、`Ed25519Scheme`，以及仅用于证书的方案（如 `RsaPkcs1Sha256`）。`SignatureScheme.is_valid_for_certificate_verify()` 拒绝 SHA-1、RSA PKCS#1 v1.5 和 `Unknown`。

## `supported_versions`（§4.2.1）— 两种载体 {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 为 `0x0304`（`TLS_1_3`），而 `ClientHello.legacy_version` 仍为 `0x0303`（`LEGACY_VERSION_TLS_1_2`）。`core.net.tls13.version` 还定义了用于 RFC 8446 §4.1.3 降级检测的 `DOWNGRADE_SENTINEL_TLS12`（`"DOWNGRD\x01"`）与 `DOWNGRADE_SENTINEL_TLS11`（`"DOWNGRD\x00"`）。

## 预共享密钥（§4.2.11） {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` 暴露了 `PskIdentity`、`OfferedPsks`、`BinderFlavor`、`encode_identities`、`encode_binders`、`encode_offered_psks`、`derive_binder_key`、`compute_binder`、`verify_binder` 以及 `obfuscated_ticket_age`：

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // 每个身份一个，HMAC-Hash 输出
    }
}
```

绑定器（binder）派生（§4.2.11.2）：

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` 覆盖直至（但不包括）binders 块的所有内容。对于会话票据请选择 `BinderFlavor.ResumptionBinder`，对于外部配置的 PSK 请选择 `BinderFlavor.ExternalBinder`。`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` 计算 `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`。

## 早期数据（§4.2.10） {#early-data-4-2-10}

扩展 ID `42` 出现在三种载体上，具有两种线协议形态：

- **`ClientHello` 与 `EncryptedExtensions`**：空主体（0 字节），表示为 `EarlyDataIndication.EarlyDataClient`。
- **`NewSessionTicket`**：4 字节大端序 `max_early_data_size`（`UInt32`），通告用于会话恢复的最大 0-RTT 字节预算。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## QUIC 传输参数（RFC 9001 §8.2）与记录大小限制（RFC 8449） {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters`（`57`）**：包装由 `core.net.quic.transport_params.encode` 生成的不透明字节序列，并在 TLS 1.3 握手与 QUIC 之间原样传递。
- **`record_size_limit`（`28`）**：携带 16 位限制值（`Extension.RecordSizeLimitExt { limit }`），上限为 `16384`（$2^{14}$），建议至少为 `64` 以避免告警分片。

## 未知扩展与 GREASE 扩展透传 {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` 为 GREASE 与向前兼容性保留未识别的扩展。其字段对 `core.net.tls13.handshake.extension` 私有；调用方使用 `grease_extension` 构造 GREASE 值，或将解码后的 `Extension.Unknown` 值直接传给 `encode_extension`：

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

## 另见 {#see-also}

- [`core.net.tls13` 概览](/zh/docs/stdlib/net/tls/) — 模块地图与一致性状态。
- [握手状态机](/zh/docs/stdlib/net/tls/handshake) — 扩展如何驱动 `ClientSm` 与 `ServerSm`。
- [QUIC 传输参数](/zh/docs/stdlib/net/quic/transport-params) — 扩展 `57` 内部承载的线协议格式。
