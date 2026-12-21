---
sidebar_position: 3
title: "TLS 1.3 拡張機能（RFC 8446 §4.2）"
description: "ワイヤレイアウト、キャリア規則、およびバイト一致 KAT を網羅した拡張機能の完全カタログ。"
locale: "ja"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/ja/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 拡張機能 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` は TLS 1.3 ハンドシェイク層で使用される直和型 `Extension` とコンテキスト対応コーデックを公開します。`decode_extensions_block(reader, ctx)` はキャリアの `ExtensionContext`（`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` / `NewSessionTicketCtx`）に応じて分岐するため、コンテキスト依存の拡張（`supported_versions`、`key_share`、`early_data`）を正確なキャリアバリアントへデコードします。

すべての拡張は本体を `u16` の長さプレフィックスで包みます。

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## 拡張機能カタログ {#extension-catalogue}

| ID | 名称 | キャリア | コーデック | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | [`certificate_request_encode`](#references) 経由で間接検証 |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | 定数 + `Extension.Unknown` | — (CT v1.1) |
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

`decode_extension` は `compress_certificate` (27)、`pre_shared_key` (41)、`signed_certificate_timestamp` (18) を `Extension.Unknown` ペイロードとして保持し、RFC 8879 と RFC 8446 §4.2.11 の本体はそれぞれ専用コーデックである `core.net.tls13.cert_compress` と `core.net.tls13.handshake.psk` が直接エンコード・デコードします。

`core.net.tls13.handshake.grease.grease_extension(entropy)` は `UInt64` 入力の下位 4 ビットを用いて 16 種類の GREASE 識別子から 1 つを選びます。たとえば入力 `2` は識別子に長さ 0 の本体を続けた `2a 2a 00 00` としてエンコードされます。拡張デコーダは未知の拡張の識別子と本体を再エンコード時にも保持し、途中で切れた本体に対しては `CodecError.Truncated` を返します。

## Key Share (§4.2.8) — 3 種のキャリア {#key-share-4-2-8-three-carriers}

`key_share` 拡張はキャリアに応じて構造的に異なる 3 通りのワイヤ形式を持ちます。

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← 提示するグループごとに反復

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← 選択された単一のシェア

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← 鍵データなし
```

ADT バリアント（各フィールドの可視性は `public(in core.net.tls13.handshake)` です）。

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`（`core.net.tls13.named_group`、RFC 8446 §4.2.7）は `X25519` (`0x001D`)、`Secp256r1` (`0x0017`)、`Secp384r1` (`0x0018`)、`Secp521r1` (`0x0019`)、`X448` (`0x001E`)、`Ffdhe2048` (`0x0100`)、`Ffdhe3072` (`0x0101`)、`Ffdhe4096` (`0x0102`)、および `Unknown(UInt16)` のコードポイントを定義します。`NamedGroup.is_supported()` が `true` を返すのは実際にネゴシエート対象となる `X25519`、`Secp256r1`、`Secp384r1` です。[`named_group_codepoints`](#references) を参照してください。

## `signature_algorithms` と `signature_algorithms_cert` (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

ワイヤレイアウトは*完全に同一*ですが ID が異なる 2 つの拡張です。

- `signature_algorithms` (13) — 相手側の `CertificateVerify` 署名に対するピアの受入リスト。
- `signature_algorithms_cert` (50) — *証明書チェーン*自体の署名に対するピアの受入リスト。省略時はもう一方の拡張リストが適用されます。

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme`（`core.net.tls13.sig_scheme`、§4.2.3 / §4.4.3）は `EcdsaSecp256r1Sha256`、`EcdsaSecp384r1Sha384`、`RsaPssRsaeSha256`、`RsaPssPssSha256`、`Ed25519Scheme` や、証明書専用の `RsaPkcs1Sha256` などのバリアントを定義します。`CertificateVerify` で合法なのは TLS 1.2 より後のスキーム（SHA-1 不可、RSA PKCS#1 v1.5 不可、`Unknown` 不可）のみであり、`SignatureScheme.is_valid_for_certificate_verify()` がこの条件を強制します。

## `supported_versions` (§4.2.1) — 2 種のキャリア {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 は `0x0304`（`TLS_1_3`）であり、`ClientHello.legacy_version` は常に `0x0303`（`LEGACY_VERSION_TLS_1_2` センチネル）です。実際にネゴシエートされるバージョンはこの拡張に格納されます。`core.net.tls13.version` のダウングレードセンチネル（§4.1.3）として `DOWNGRADE_SENTINEL_TLS12`（`"DOWNGRD\x01"`）と `DOWNGRADE_SENTINEL_TLS11`（`"DOWNGRD\x00"`）が定義されており、`ServerHello.random` の末尾 8 バイトで検出されると TLS 1.3 クライアントは接続を中断します。

## Pre-Shared Key (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` はセッション再開用の構造体と関数（`PskIdentity`、`OfferedPsks`、`encode_identities`、`encode_binders`、`encode_offered_psks`、`derive_binder_key`、`compute_binder`、`verify_binder`、`obfuscated_ticket_age`）を提供します。

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← 各アイデンティティに 1 つ、HMAC-Hash 出力
    }
}
```

バインダー計算 (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` はバインダーブロック直前までのすべてです。`NewSessionTicket` 由来のチケットには `BinderFlavor.ResumptionBinder`、外部プロビジョニングされた PSK には `BinderFlavor.ExternalBinder` を使用します。

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` は `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` を計算し、受動的観測者からチケットの実経過時間を隠蔽します。

[`psk_extension_encode_kat`](#references) および [`binder_flavor_label`](#references) を参照してください。

## Early Data (§4.2.10) — 3 種の形式 {#early-data-4-2-10-three-forms}

単一の拡張 ID (42) が 3 種類のキャリアメッセージに 2 通りのワイヤ形状で現れます。

- **ClientHello + EncryptedExtensions:** 空の本体（0 バイト）。`EarlyDataIndication.EarlyDataClient` としてデコードされます。
- **NewSessionTicket:** 4 バイトの `max_early_data_size`（ビッグエンディアン `UInt32`）。次回再開時の 0-RTT バイト上限を通知します。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

[`nst_early_data_ext_kat`](#references) および [`early_data_budget`](#references) を参照してください。

## QUIC トランスポートパラメータ (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

拡張 ID 57（`EXT_QUIC_TRANSPORT_PARAMETERS`）は、`core.net.quic.transport_params.encode` が生成する QUIC トランスポートパラメータのワイヤ表現を不透明なバイト列として包みます。

```
[0x00 0x39] [outer_len u16] [body bytes]
```

TLS 層はこのバイト列をそのまま透過し、QUIC 側がハンドシェイク処理中にパースと検証を行います。[`quic_tp_record_size_ext_kat`](#references) を参照してください。

## レコードサイズ上限 (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

送信側が受信可能な最大レコード平文サイズ（`Extension.RecordSizeLimitExt { limit }`）を通知します。TLS 1.3 の内部平文上限は 16384 (2¹⁴) であり、アラートサイズの脆弱性を避けるため `limit` は 64 以上でなければなりません。[`quic_tp_record_size_ext_kat`](#references) を参照してください。

## 未知の拡張のパススルー {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` は、`core.net.tls13.handshake.extension` が構造デコードしない任意の拡張種別を保持し、GREASE 値や未対応のピア拡張に対する前方互換性を支えます。フィールドは `core.net.tls13.handshake.extension` に非公開であり、呼び出し元は `grease_extension` で GREASE パススルー拡張を生成するか、`decode_extension` から受け取った `Extension.Unknown` をそのまま `encode_extension` に渡します。

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## 参照 {#references}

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
