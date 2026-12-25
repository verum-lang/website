---
sidebar_position: 3
title: TLS 1.3 擴充功能 (RFC 8446 §4.2)
description: 完整的擴充功能目錄，包含線路佈局、承載規則與位元組精確的 KAT。
locale: "zh-tw"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/zh-tw/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 擴充功能 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` 公開了 TLS 1.3 交握層所使用的 `Extension` 和型別與上下文感知編解碼器。`decode_extensions_block(reader, ctx)` 會根據承載的 `ExtensionContext`（`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` / `NewSessionTicketCtx`）進行分派，使相依於上下文的擴充功能（`supported_versions`、`key_share` 與 `early_data`）能夠解碼為確切的承載變體。

每個擴充功能都會將其主體包裝在一個 `u16` 長度前綴中：

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## 擴充功能目錄 {#extension-catalogue}

| ID | 名稱 | 承載體 | 編解碼器 | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | 間接經由 [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | 常數 + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH（最後）, SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` 會將 `compress_certificate` (27)、`pre_shared_key` (41) 與 `signed_certificate_timestamp` (18) 保留為 `Extension.Unknown` 承載內容，而 `core.net.tls13.cert_compress` 與 `core.net.tls13.handshake.psk` 中的專用編解碼器則會直接編碼與解碼 RFC 8879 與 RFC 8446 §4.2.11 主體。

`core.net.tls13.handshake.grease.grease_extension(entropy)` 會使用其 `UInt64` 輸入的最低四個位元，從 16 個 GREASE 識別碼中選取一個。例如，輸入 `2` 會編碼為 `2a 2a 00 00`，即識別碼後接零長度主體。擴充功能解碼器在重新編碼時會保留未知擴充功能的識別碼與主體。截斷的主體會回傳 `CodecError.Truncated`。

## 金鑰共用 (§4.2.8) — 三種承載體 {#key-share-4-2-8-three-carriers}

`key_share` 擴充功能依據承載體的不同，具有三種結構截然不同的線路形式：

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← 每個提供的群組重複一次

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← 單一選定的共用金鑰

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← 無金鑰材料
```

ADT 變體（欄位具有 `public(in core.net.tls13.handshake)` 可見度）：

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`（`core.net.tls13.named_group`，RFC 8446 §4.2.7）定義了 `X25519` (`0x001D`)、`Secp256r1` (`0x0017`)、`Secp384r1` (`0x0018`)、`Secp521r1` (`0x0019`)、`X448` (`0x001E`)、`Ffdhe2048` (`0x0100`)、`Ffdhe3072` (`0x0101`)、`Ffdhe4096` (`0x0102`) 與 `Unknown(UInt16)` 的碼點。`NamedGroup.is_supported()` 對積極協商的群組（`X25519`、`Secp256r1` 與 `Secp384r1`）會回傳 `true`。請參閱 [`named_group_codepoints`](#references)。

## 簽章演算法與 signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

兩個具有*相同線路佈局*但 ID 不同的擴充功能：

- `signature_algorithms` (13) — 對等端對另一方 `CertificateVerify` 簽章的接受清單。
- `signature_algorithms_cert` (50) — 對等端對*憑證鏈本身*上簽章的接受清單。若缺席，則套用另一個擴充功能的清單。

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme`（`core.net.tls13.sig_scheme`，§4.2.3 / §4.4.3）定義了包含 `EcdsaSecp256r1Sha256`、`EcdsaSecp384r1Sha384`、`RsaPssRsaeSha256`、`RsaPssPssSha256`、`Ed25519Scheme` 等變體，以及僅供憑證使用的變體如 `RsaPkcs1Sha256`。某方案若且唯若屬於 TLS 1.2 之後的方案（非 SHA-1、非 RSA PKCS#1 v1.5，且非 `Unknown`），才合法用於 `CertificateVerify`；`SignatureScheme.is_valid_for_certificate_verify()` 會強制執行此過濾條件。

## 支援版本 (§4.2.1) — 兩種承載體 {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 為 `0x0304` (`TLS_1_3`)；`ClientHello.legacy_version` 永遠為 `0x0303`（`LEGACY_VERSION_TLS_1_2` 哨兵值）。實際協商的版本位於此擴充功能中。`core.net.tls13.version` (§4.1.3) 中的降級哨兵值輔助此項檢查：`DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) 與 `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) 位於 `ServerHello.random` 的最後 8 個位元組，當 TLS 1.3 用戶端偵測到時會觸發中止。

## 預先共用金鑰 (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` 攜帶了恢復結構（`PskIdentity`、`OfferedPsks`、`encode_identities`、`encode_binders`、`encode_offered_psks`、`derive_binder_key`、`compute_binder`、`verify_binder`、`obfuscated_ticket_age`）：

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← 每個身分一個，為 HMAC-Hash 輸出
    }
}
```

繫結器 (Binder) 計算 (§4.2.11.2)：

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` 是截至並排除 binders 區塊本身之前的所有內容。對於來自 `NewSessionTicket` 的票證請使用 `BinderFlavor.ResumptionBinder`，而對於外部佈建的 PSK 則請使用 `BinderFlavor.ExternalBinder`。

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` 會計算 `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`，以向被動觀察者隱蔽真實時鐘的票證存活時間。

請參閱 [`psk_extension_encode_kat`](#references) 與 [`binder_flavor_label`](#references)。

## 早期資料 (§4.2.10) — 三種形式 {#early-data-4-2-10-three-forms}

單一擴充功能 ID (42) 出現在三種承載訊息中，並具有兩種線路形狀：

- **ClientHello + EncryptedExtensions：** 空主體（0 位元組），解碼為 `EarlyDataIndication.EarlyDataClient`。
- **NewSessionTicket：** 4 位元組的 `max_early_data_size`（大端序 `UInt32`），宣告下次工作階段恢復時的 0-RTT 位元組上限。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

請參閱 [`nst_early_data_ext_kat`](#references) 與 [`early_data_budget`](#references)。

## QUIC 傳輸參數 (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

擴充功能 ID 57（`EXT_QUIC_TRANSPORT_PARAMETERS`）包裝了一個不透明位元組字串，攜帶由 `core.net.quic.transport_params.encode` 產生的 QUIC 傳輸參數線路資料：

```
[0x00 0x39] [outer_len u16] [body bytes]
```

TLS 層會原封不動地透傳這些位元組；QUIC 則會在交握處理期間對其進行剖析與驗證。請參閱 [`quic_tp_record_size_ext_kat`](#references)。

## 記錄大小限制 (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

宣告傳送端願意接收的最大記錄明文大小（`Extension.RecordSizeLimitExt { limit }`）。TLS 1.3 內部明文上限為 16384 (2¹⁴)；`limit` 必須至少為 64，以避免警示訊息大小的脆弱性。請參閱 [`quic_tp_record_size_ext_kat`](#references)。

## 未知擴充功能透傳 {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` 會保留 `core.net.tls13.handshake.extension` 未進行結構化解碼的任何擴充功能型別，以支援 GREASE 值以及與無法識別之對等端擴充功能的前向相容性。其欄位對 `core.net.tls13.handshake.extension` 為私有；呼叫端可透過 `grease_extension` 建構 GREASE 透傳擴充功能，或從 `decode_extension` 接收 `Extension.Unknown` 值並將其傳遞給 `encode_extension`：

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## 參考資料 {#references}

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
