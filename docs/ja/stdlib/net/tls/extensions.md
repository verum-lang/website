---
sidebar_position: 3
title: "TLS 1.3 拡張機能（RFC 8446 §4.2）"
description: "ワイヤレイアウト、キャリア規則、およびバイト一致 KAT を網羅した拡張機能の完全カタログ。"
locale: "ja"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b62e1da2cb13bf22"
slug: "/ja/docs/stdlib/net/tls/extensions"
---

# TLS 1.3 拡張機能 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` は、warp が扱うすべての拡張機能を網羅する単一の `Extension` 直和型を公開しています。デコーダはコンテキスト認識型であり、`decode_extensions_block(reader, ctx)` はキャリアメッセージ（`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` / `NewSessionTicketCtx`）に応じてディスパッチするため、`supported_versions` は `SupportedVersionsClient` と `SupportedVersionsServer` に正しく展開されます。

すべての拡張機能は、その本体を `u16` の長さプレフィックスでラップします。

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## 拡張機能カタログ {#extension-catalogue}

| ID | 名前 | キャリア | KAT |
|---:|------|----------|-----|
| 0 | `server_name` | CH, EE | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | [`certificate_request_encode`](#references) 経由で間接的に検証 |
| 16 | `application_layer_protocol_negotiation` | CH, EE | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | — (CT v1.1) |
| 28 | `record_size_limit` | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |
| 27 | `compress_certificate` (RFC 8879) | CH | [`cert_compress_rfc8879`](#references) |
| 41 | `pre_shared_key` | CH (末尾), SH | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |

`core.net.tls13.handshake.grease.grease_extension(entropy)` は、入力 `UInt64` の下位 4 ビットを使用して 16 個の GREASE 識別子のうちの 1 つを選択します。たとえば、入力 `2` は `2a 2a 00 00`（識別子の後に長さ 0 の本体が続く形式）としてエンコードされます。拡張機能デコーダは、未知の拡張機能の識別子と本体を再エンコード時も保持します。本体が途中で切り詰められている場合は `CodecError.Truncated` を返します。

## 鍵共有（§4.2.8）— 3 種類のキャリア {#key-share-4-2-8-three-carriers}

KeyShare 拡張機能には、キャリアに応じて構造的に異なる 3 つのワイヤ形式があります。

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← 提供されたグループごとに繰り返し

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← 選択された単一の共有鍵

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← 鍵マテリアルなし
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

サポートされている名前付きグループ（RFC 8446 §4.2.7）: X25519（0x001D、必須）、Secp256r1（0x0017、WebPKI で必須）、Secp384r1、Secp521r1、X448、ffdhe2048/3072/4096。[`named_group_codepoints`](#references) を参照してください。

## `signature_algorithms` と `signature_algorithms_cert`（§4.2.3） {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

*同一のワイヤレイアウト*を持ちながら ID が異なる 2 つの拡張機能です。

- `signature_algorithms` (13) — 相手側の `CertificateVerify` 署名に対するピアの受け入れリスト。
- `signature_algorithms_cert` (50) — *証明書チェーン自体*の署名に対するピアの受け入れリスト。存在しない場合は、もう一方の拡張機能のリストが適用されます。

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` コードポイント（§4.2.3 / §4.4.3）: `rsa_pkcs1_sha256`、`ecdsa_secp256r1_sha256`、`rsa_pss_rsae_sha256`、`ed25519` など。スキームが `CertificateVerify` に対して適法となるのは TLS 1.2 以降のもの（SHA-1 不可、PKCS#1 v1.5 不可）である場合のみであり、`SignatureScheme.is_valid_for_certificate_verify()` がこれを強制します。

## サポートバージョン（§4.2.1）— 2 種類のキャリア {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 は `0x0304` です。外側の `ClientHello.legacy_version` にあるレガシーバージョンは常に `0x0303`（TLS 1.2 センチネル）となります。*実際の*バージョンはこの拡張機能内に格納されます。ダウングレードセンチネル（§4.1.3）がこのロジックを補完します。TLS 1.3 対応クライアントは、TLS 1.2 を受信した際に `ServerHello.random` の末尾 8 バイトに `DOWNGRD\x01` が含まれていないか確認し、存在する場合は中止しなければなりません。

## 事前共有鍵（§4.2.11） {#pre-shared-key-4-2-11}

セッション再開のキャリアです。クライアントが提示する PSK と、その所有を証明する HMAC バインダーを識別します。

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← identity ごとに 1 つ、HMAC-Hash 出力
    }
}
```

バインダーの計算（§4.2.11.2）:

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` = バインダーブロック自体を除くそれより前のすべてを指します。`NewSessionTicket` からのチケットには `ResumptionBinder`、帯域外 PSK には `ExternalBinder` を使用します。

`obfuscated_ticket_age = (elapsed_ms + ticket_age_add) mod 2^32` により、受動的な盗聴者から実時間の経過時間を隠蔽します。

[`psk_extension_encode_kat`](#references) および [`binder_flavor_label`](#references) を参照してください。

## アーリーデータ（§4.2.10）— 3 つの形式 {#early-data-4-2-10-three-forms}

同じ拡張機能 ID（42）で、キャリアによって 3 つの形状を取ります。

- **ClientHello + EncryptedExtensions:** 空の本体（0 バイト）。
- **NewSessionTicket:** 4 バイトの `max_early_data_size`（u32 ビッグエンディアン）— 次回のセッション再開に向けた 0-RTT バジェットを通知します。

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

[`nst_early_data_ext_kat`](#references) および [`early_data_budget`](#references) を参照してください。

## QUIC トランスポートパラメータ（RFC 9001 §8.2） {#quic-transport-parameters-rfc-9001-8-2}

拡張機能 ID 57 は、`core.net.quic.transport_params.encode` によって出力された QUIC `transport_params` ワイヤを格納する不透明なバイト列をラップします。

```
[0x00 0x39] [outer_len u16] [body bytes]
```

TLS レイヤーは本体をパースしません。ハンドシェイク完了後に QUIC が処理します。[`quic_tp_record_size_ext_kat`](#references) を参照してください。

## レコードサイズ制限（RFC 8449） {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

送信側が受信を許容する最大レコード平文サイズを通知します。TLS 1.3 の内部平文の上限は 16384（2¹⁴）です。アラートサイズの脆弱性を避けるため、`limit` は 64 以上（≥ 64）でなければなりません（MUST）。[`quic_tp_record_size_ext_kat`](#references) を参照してください。

## 未知の拡張機能のパススルー {#unknown-extension-passthrough}

```verum
Extension.Unknown { ext_type: UInt16, data: List<Byte> }
```

warp が構造的にデコードしないあらゆる拡張機能タイプを保持します。これは GREASE や、プラットフォームがまだ理解していない拡張機能をピアが通知してきた際の前方互換性のために必要です。

## 参照 {#references}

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
