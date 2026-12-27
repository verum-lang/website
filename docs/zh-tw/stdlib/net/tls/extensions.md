---
sidebar_position: 3
title: "TLS 1.3 擴充功能 (RFC 8446 §4.2)"
description: "完整的 TLS 1.3 擴充功能目錄，包含線路佈局、承載規則、GREASE、PSK、早期資料與 QUIC 傳輸參數。"
status: unverified
status_detail: "擴充功能編解碼器與 GREASE 輔助函式實作於 core.net.tls13.handshake.{extension, grease, psk} 與 core.net.tls13.cert_compress；named_group、sig_scheme 與 version 代碼點套件為 stable，而擴充功能套件仍為 unverified。"
locale: "zh-tw"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/zh-tw/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 擴充功能 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` 公開了跨 TLS 1.3 交握訊息使用的 `Extension` 和型別與上下文感知編解碼器。`decode_extensions_block(reader, ctx)` 會根據 `ExtensionContext`（`ClientHelloCtx`、`ServerHelloCtx`、`HelloRetryRequestCtx`、`EncryptedExtensionsCtx`、`CertificateCtx`、`CertificateRequestCtx`、`NewSessionTicketCtx`）進行分派，使相依於上下文的擴充功能（`supported_versions`、`key_share`、`early_data`）得以解碼為確切的承載變體。

每個擴充功能都會將其主體包裝在 16 位元大端序型別 ID 與 16 位元位元組長度之中：

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## 快速開始 {#quick-start}

無須開啟通訊端，即可產生 RFC 8701 GREASE 擴充功能並驗證支援的 TLS 1.3 具名群組與簽章方案：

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

## 擴充功能目錄 {#extension-catalogue}

| ID | 名稱 | 承載體 | 編解碼器／表示法 |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | 保留為 `Extension.Unknown` |
| `27` | `compress_certificate`（RFC 8879） | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit`（RFC 8449） | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH（最末項）, SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters`（RFC 9001 §8.2） | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` 會將 `compress_certificate`（`27`）、`pre_shared_key`（`41`）與 `signed_certificate_timestamp`（`18`）保留為 `Extension.Unknown` 酬載，而 `core.net.tls13.cert_compress` 與 `core.net.tls13.handshake.psk` 中的專用編解碼器則直接編碼與解碼其 RFC 8879 與 RFC 8446 §4.2.11 主體。

`core.net.tls13.handshake.grease.grease_extension(entropy)` 會從其 `UInt64` 輸入的低四位元選出 16 個 RFC 8701 GREASE 識別碼之一（例如 `2` 會編碼為 `2a 2a 00 00`）。未知的擴充功能在解碼／重新編碼時會保留其識別碼與原始主體；截斷的主體則會回傳 `CodecError.Truncated`。

## 金鑰份額（§4.2.8）— 三種承載體 {#key-share-4-2-8-three-carriers}

`key_share` 依據承載訊息不同而有三種相異的線路佈局：

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // 每個提供的群組重複出現

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // 單一選定的份額

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // 無金鑰材料
```

對應的 `Extension` 變體（欄位具備 `public(in core.net.tls13.handshake)` 可見度）：

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`（`core.net.tls13.named_group`，RFC 8446 §4.2.7）定義了 `X25519`（`0x001D`）、`Secp256r1`（`0x0017`）、`Secp384r1`（`0x0018`）、`Secp521r1`（`0x0019`）、`X448`（`0x001E`）、`Ffdhe2048`（`0x0100`）、`Ffdhe3072`（`0x0101`）、`Ffdhe4096`（`0x0102`）與 `Unknown(UInt16)` 的代碼點。`NamedGroup.is_supported()` 對 `X25519`、`Secp256r1` 與 `Secp384r1` 回傳 `true`；`LocalDhePool` 與 `compute_dhe` 目前對 `X25519` 與 `Secp256r1` 執行金鑰交換（傳入 `Secp384r1` 會回傳 `TlsError.IllegalParameter`）。

## `signature_algorithms` 與 `signature_algorithms_cert`（§4.2.3） {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

這兩個擴充功能在不同 ID 下共用相同的線路佈局：

- `signature_algorithms`（`13`）— 對端 `CertificateVerify` 簽章所接受的方案。
- `signature_algorithms_cert`（`50`）— 憑證鏈本身上簽章所接受的方案（缺省時預設為 `signature_algorithms`）。

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme`（`core.net.tls13.sig_scheme`）包含 `EcdsaSecp256r1Sha256`、`EcdsaSecp384r1Sha384`、`RsaPssRsaeSha256`、`RsaPssPssSha256`、`Ed25519Scheme`，以及僅供憑證使用的方案（如 `RsaPkcs1Sha256`）。`SignatureScheme.is_valid_for_certificate_verify()` 會拒絕 SHA-1、RSA PKCS#1 v1.5 與 `Unknown`。

## `supported_versions`（§4.2.1）— 兩種承載體 {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 為 `0x0304`（`TLS_1_3`），而 `ClientHello.legacy_version` 仍維持為 `0x0303`（`LEGACY_VERSION_TLS_1_2`）。`core.net.tls13.version` 亦定義了 `DOWNGRADE_SENTINEL_TLS12`（`"DOWNGRD\x01"`）與 `DOWNGRADE_SENTINEL_TLS11`（`"DOWNGRD\x00"`），用於 RFC 8446 §4.1.3 降級偵測。

## 預共享金鑰（§4.2.11） {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` 公開了 `PskIdentity`、`OfferedPsks`、`BinderFlavor`、`encode_identities`、`encode_binders`、`encode_offered_psks`、`derive_binder_key`、`compute_binder`、`verify_binder` 與 `obfuscated_ticket_age`：

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // 每個身分一個，HMAC-Hash 輸出
    }
}
```

繫結器衍生（§4.2.11.2）：

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` 涵蓋截至且不含 binders 區塊之前的所有內容。針對工作階段票證請選擇 `BinderFlavor.ResumptionBinder`，針對外部佈建的 PSK 請選擇 `BinderFlavor.ExternalBinder`。`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` 會計算 `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`。

## 早期資料（§4.2.10） {#early-data-4-2-10}

擴充功能 ID `42` 出現於三種承載體中，具備兩種線路形狀：

- **`ClientHello` 與 `EncryptedExtensions`**：空主體（0 位元組），表示為 `EarlyDataIndication.EarlyDataClient`。
- **`NewSessionTicket`**：4 位元組大端序 `max_early_data_size`（`UInt32`），宣告用於恢復的最大 0-RTT 位元組預算。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## QUIC 傳輸參數（RFC 9001 §8.2）與記錄大小限制（RFC 8449） {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters`（`57`）**：包裝由 `core.net.quic.transport_params.encode` 產生的不透明位元組序列，並在 TLS 1.3 交握與 QUIC 之間原封不動傳遞。
- **`record_size_limit`（`28`）**：攜帶一個 16 位元限制（`Extension.RecordSizeLimitExt { limit }`），上限為 `16384`（2¹⁴），且建議至少為 `64` 以避免警示碎裂。

## 未知與 GREASE 擴充功能透傳 {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` 會保留無法辨識的擴充功能，以支援 GREASE 與向前相容性。其欄位對 `core.net.tls13.handshake.extension` 以外為私有；呼叫端可使用 `grease_extension` 建構 GREASE 值，或直接將解碼後的 `Extension.Unknown` 值傳遞給 `encode_extension`：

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

## 另請參閱 {#see-also}

- [`core.net.tls13` 概觀](/zh-tw/docs/stdlib/net/tls/) — 模組對照表與一致性狀態。
- [交握狀態機](/zh-tw/docs/stdlib/net/tls/handshake) — 擴充功能如何驅動 `ClientSm` 與 `ServerSm`。
- [QUIC 傳輸參數](/zh-tw/docs/stdlib/net/quic/transport-params) — 承載於擴充功能 `57` 內的線路格式。
