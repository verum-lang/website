---
sidebar_position: 3
title: "TLS 1.3 拡張機能（RFC 8446 §4.2）"
description: "ワイヤレイアウト、キャリア規則、GREASE、PSK、アーリーデータ、および QUIC トランスポートパラメータを網羅した完全な TLS 1.3 拡張機能カタログ。"
status: unverified
status_detail: "拡張コーデックおよび GREASE ヘルパーは core.net.tls13.handshake.{extension, grease, psk} および core.net.tls13.cert_compress に実装されています。named_group、sig_scheme、および version のコードポイントスイートは stable である一方、拡張スイートは unverified のままです。"
locale: "ja"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/ja/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 拡張機能 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` は、TLS 1.3 ハンドシェイクメッセージ全体で使用される `Extension` 直和型およびコンテキスト対応コーデックを公開します。`decode_extensions_block(reader, ctx)` は `ExtensionContext`（`ClientHelloCtx`、`ServerHelloCtx`、`HelloRetryRequestCtx`、`EncryptedExtensionsCtx`、`CertificateCtx`、`CertificateRequestCtx`、`NewSessionTicketCtx`）に基づいてディスパッチするため、コンテキスト依存の拡張（`supported_versions`、`key_share`、`early_data`）を正確なキャリアバリアントへデコードします。

すべての拡張は本体を 16 ビットビッグエンディアンの型 ID と 16 ビットのバイト長で包みます。

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## クイックスタート {#quick-start}

ソケットを開かずに RFC 8701 GREASE 拡張を生成し、サポートされている TLS 1.3 名前付きグループと署名スキームを検証します：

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

## 拡張機能カタログ {#extension-catalogue}

| ID | 名称 | キャリア | コーデック / 表現 |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | `Extension.Unknown` として保持 |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (末尾), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` は `compress_certificate`（`27`）、`pre_shared_key`（`41`）、および `signed_certificate_timestamp`（`18`）を `Extension.Unknown` ペイロードとして保持する一方、`core.net.tls13.cert_compress` および `core.net.tls13.handshake.psk` の専用コーデックがそれぞれの RFC 8879 および RFC 8446 §4.2.11 本体を直接エンコード／デコードします。

`core.net.tls13.handshake.grease.grease_extension(entropy)` は、`UInt64` 入力の下位 4 ビットから 16 個の RFC 8701 GREASE 識別子の 1 つを選択します（たとえば、`2` は `2a 2a 00 00` としてエンコードされます）。未知の拡張はデコード／再エンコードを跨いで識別子と生本体を保持し、切り詰められた本体は `CodecError.Truncated` を返します。

## 鍵共有（§4.2.8）— 3 つのキャリア {#key-share-4-2-8-three-carriers}

`key_share` はキャリアメッセージに応じて 3 つの異なるワイヤレイアウトを持ちます。

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // 提示されたグループごとに繰り返し

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // 選択された単一の共有鍵

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // 鍵材料なし
```

対応する `Extension` バリアント（フィールドは `public(in core.net.tls13.handshake)` 可視性を持ちます）：

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup`（`core.net.tls13.named_group`、RFC 8446 §4.2.7）は `X25519`（`0x001D`）、`Secp256r1`（`0x0017`）、`Secp384r1`（`0x0018`）、`Secp521r1`（`0x0019`）、`X448`（`0x001E`）、`Ffdhe2048`（`0x0100`）、`Ffdhe3072`（`0x0101`）、`Ffdhe4096`（`0x0102`）、および `Unknown(UInt16)` のコードポイントを定義します。`NamedGroup.is_supported()` は `X25519`、`Secp256r1`、および `Secp384r1` に対して `true` を返します。`LocalDhePool` と `compute_dhe` は現在 `X25519` と `Secp256r1` の鍵交換を実行します（`Secp384r1` を渡すと `TlsError.IllegalParameter` が返されます）。

## `signature_algorithms` と `signature_algorithms_cert`（§4.2.3） {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

両拡張は異なる ID の下で同じワイヤレイアウトを共有します。

- `signature_algorithms`（`13`）— ピアの `CertificateVerify` 署名に対して受け入れられるスキーム。
- `signature_algorithms_cert`（`50`）— 証明書チェーン自体の署名に対して受け入れられるスキーム（省略時は `signature_algorithms` にフォールバック）。

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme`（`core.net.tls13.sig_scheme`）には `EcdsaSecp256r1Sha256`、`EcdsaSecp384r1Sha384`、`RsaPssRsaeSha256`、`RsaPssPssSha256`、`Ed25519Scheme`、および `RsaPkcs1Sha256` などの証明書専用スキームが含まれます。`SignatureScheme.is_valid_for_certificate_verify()` は SHA-1、RSA PKCS#1 v1.5、および `Unknown` を拒否します。

## `supported_versions`（§4.2.1）— 2 つのキャリア {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 は `0x0304`（`TLS_1_3`）であり、`ClientHello.legacy_version` は引き続き `0x0303`（`LEGACY_VERSION_TLS_1_2`）です。`core.net.tls13.version` は RFC 8446 §4.1.3 ダウングレード検出のために `DOWNGRADE_SENTINEL_TLS12`（`"DOWNGRD\x01"`）および `DOWNGRADE_SENTINEL_TLS11`（`"DOWNGRD\x00"`）も定義しています。

## 事前共有鍵（§4.2.11） {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` は `PskIdentity`、`OfferedPsks`、`BinderFlavor`、`encode_identities`、`encode_binders`、`encode_offered_psks`、`derive_binder_key`、`compute_binder`、`verify_binder`、および `obfuscated_ticket_age` を公開します。

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // アイデンティティごとに 1 つ、HMAC-Hash 出力
    }
}
```

バインダー導出（§4.2.11.2）：

```text
binder_key    = Derive-Secret(early_secret, "res binder" または "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` はバインダーブロックの手前（バインダーブロック自体は除外）までのすべてをカバーします。セッションチケットには `BinderFlavor.ResumptionBinder` を、外部からプロビジョニングされた PSK には `BinderFlavor.ExternalBinder` を選択してください。`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` は `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` を計算します。

## アーリーデータ（§4.2.10） {#early-data-4-2-10}

拡張 ID `42` は 2 つのワイヤ形状で 3 つのキャリアにわたって出現します。

- **`ClientHello` および `EncryptedExtensions`**: 空本体（0 バイト）、`EarlyDataIndication.EarlyDataClient` として表現。
- **`NewSessionTicket`**: 4 バイトビッグエンディアン `max_early_data_size`（`UInt32`）、セッション再開における最大 0-RTT バイト予算を通知。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## QUIC トランスポートパラメータ（RFC 9001 §8.2）およびレコードサイズ上限（RFC 8449） {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters`（`57`）**: `core.net.quic.transport_params.encode` が生成した不透明なバイト列をラップし、TLS 1.3 ハンドシェイクと QUIC の間でそのまま受け渡します。
- **`record_size_limit`（`28`）**: 16 ビットの上限値（`Extension.RecordSizeLimitExt { limit }`）を運びます。上限は `16384`（2¹⁴）であり、アラートの断片化を避けるため最小 `64` 以上が推奨されます。

## 未知の拡張および GREASE 拡張のパススルー {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` は、GREASE および将来互換性のために未認識の拡張を保持します。そのフィールドは `core.net.tls13.handshake.extension` に非公開であり、呼び出し元は `grease_extension` で GREASE 値を構築するか、デコードされた `Extension.Unknown` 値を直接 `encode_extension` へ渡します。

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

## 関連項目 {#see-also}

- [`core.net.tls13` 概要](/ja/docs/stdlib/net/tls/) — モジュールマップと適合性ステータス。
- [ハンドシェイクステートマシン](/ja/docs/stdlib/net/tls/handshake) — 拡張機能が `ClientSm` と `ServerSm` をどのように駆動するか。
- [QUIC トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params) — 拡張 `57` の内部で運ばれるワイヤフォーマット。
