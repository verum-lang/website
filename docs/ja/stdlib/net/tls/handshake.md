---
sidebar_position: 2
title: "TLS 1.3 ハンドシェイク（RFC 8446 §4）"
description: "型付き状態のクライアントおよびサーバーハンドシェイク状態マシン、メッセージレイアウト、およびトランスクリプトの畳み込み。"
locale: "ja"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/ja/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 ハンドシェイク — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` は、TLS 1.3 ハンドシェイクのメッセージと状態を定義します。クライアントはデコードされた各ハンドシェイクメッセージを `ClientSm.on_handshake` を通じて処理し、次の状態または TLS エラーを返します。

## 型付き状態マシン {#typed-state-machine}

クライアントの状態は、次のメッセージに必要なデータを保持します。

```verum
// すべてのバリアントは `Sm` 接尾辞を持ちます — 素の名前は状態レコード型であり、
// 直和型のアームがそれらと衝突しないようにするためです。
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

`ClientSm.start()` は `LocalDhePool` からエフェメラル鍵ペアを取得します。独自のエフェメラル鍵ソースを持つアプリケーションは、`start_with_key_pool` に `DhePool` を渡すことができます。`DheKeyPair.from_x25519_secret` は、呼び出し元が提供した新しい秘密鍵から公開鍵側を導出します。クライアントは各公開鍵共有を送信し、一致する秘密鍵側を ServerHello 用に保持します。X25519 が選択されている場合、QUIC クライアントは TLS ClientHello、その 32 バイトの乱数、および 32 バイトの X25519 公開鍵共有を含む Initial フライトを送出できます。このパスは、ソースおよびシリアライズされたバイトコードからインタプリタ上で実行されます。

`ServerConfig.new` は、リーフ先頭の DER 証明書チェーン、`Heap<dyn CertSigner>`、`Heap<dyn DhePool>`、受け入れるグループ、ALPN 優先設定、および暗号スイートを受け取ります。各サーバーハンドシェイクは新しい `ServerHello.random` を生成します。共有ポリシーを使用する接続は同じ署名者（signer）を使用し、構成されたプールに対してそれぞれ自身のエフェメラル鍵ペアを要求します。プールのロックはその要求の間だけ取得されます。

`ServerSm` は ClientHello を待機し、自身のフライトを生成し、接続済みセッションを報告する前にクライアントの Finished を検証します。

## ハンドシェイクメッセージ一覧 {#handshake-message-table}

| タイプコード | メッセージ | モジュール | KAT |
|:---------:|---------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | 同上 | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | 同上 | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | 同上 | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | 同上 | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | 同上 | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | 同上 | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | 同上 | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | 同上 | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | 同上 | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (合成メッセージ, §4.4.1) | 同上 | [`derive_secret_label_bytes`](#references) |

すべてのメッセージは共通の 4 バイトのラッパーでエンコードされます。

```
[msg_type u8] [length u24] [body ...]
```

出力される 10 種類のバリアントすべてについて、[`handshake_roundtrip`](#references) でエンコード → デコードのラウンドトリップが検証されています。

エンコーダは出力内に長さ領域を予約し、本体の処理が成功した後にその値を埋めます。ライターが失敗した場合、すでに追記されたバイトは保持されます。本体がプレフィックスに対して大きすぎる場合は `CodecError.Overflow` を返します。公開関数 `vec_u8`、`vec_u16`、および `vec_u24` には同期ライターが必要です。

PSK オファーを作成するには、`PskIdentity.new(identity, age)` で各アイデンティティを構築し、アイデンティティのリストと対応するバインダーを `OfferedPsks.new` に渡します。どちらのコンストラクタも `Result<..., CodecError>` を返します。アイデンティティは 1〜65,535 バイトを含みます。`encode_binders` は、32〜255 バイトの各バインダーに対して 1 バイトの長さを書き込みます。空のオファー、32 バイト未満のバインダー、またはアイデンティティとバインダーの数が一致しない場合は `CodecError.InvalidValue` で拒否されます。

`core.net.tls13.handshake.sni_resolver` の `ExactMatchResolver` は、`with_exact(host, identity)`、`with_wildcard(pattern, identity)`、および `with_default(identity)` で構成します。各メソッドは構成済みのリゾルバを返します。ワイルドカードパターンは `*.` で始まる必要があり、そうでない場合 `with_wildcard` はリゾルバを変更せずに返します。`ServerIdentity.new(chain, signer)` は、リーフ先頭の証明書チェーンと署名バックエンドをひとまとめに保持します。完全一致のホストはワイルドカードよりも優先され、ワイルドカードは 1 つの空でないラベルに一致します。デフォルトは、一致しない名前または名前が欠落している場合をカバーします。一致するエントリもデフォルトも持たないリゾルバは、`SniResolveError.NoMatch` または `SniResolveError.NoSniProvided` を返します。

現在、インタプリタは動的に実装された `CertSigner` への最後の所有ハンドルを解放する際にエラーを報告します。

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← ミドルボックス互換 (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

エンコーダに組み込まれているミドルボックス通過のための注意点は以下の通りです。

- `legacy_version` は常に `0x0303` です。実際のバージョンは `supported_versions` 拡張機能に格納されます。
- `legacy_compression_methods` は常に `[0x00]` です。
- `legacy_session_id` はサーバーによって `legacy_session_id_echo` にそのままエコーバックされます。32 バイトの値が一般的です。

## ServerHello と HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello と HRR は同じワイヤ形状を共有します。サーバーは `random` フィールドに `"HelloRetryRequest"` の固定 32 バイト SHA-256 ハッシュを設定することで「リトライ要求」を通知します（RFC 8446 §4.1.3）。

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

クライアント側の検出: 受信した乱数を `HRR_RANDOM` とバイト単位で厳密に比較します。サーバーはこの厳密な値を送出しなければなりません（MUST）。[`hrr_random_sentinel`](#references) を参照してください。

## ダウングレードセンチネル（§4.1.3） {#downgrade-sentinel-4-1-3}

TLS 1.3 対応サーバーが 1.2 でのネゴシエーションを強制された場合、`ServerHello.random` の末尾 8 バイトにセンチネルを設定しなければなりません。

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

TLS 1.3 対応クライアントは、1.2 の ServerHello でいずれかのセンチネルを検出すると `TlsError.ProtocolVersion` で中止します。[`version_codepoints`](#references) を参照してください。

## トランスクリプトハッシュ（§4.4.1） {#transcript-hash-4-4-1}

単一のランニングハッシュが、`ClientHello1` から現在のポイントまでのすべてのハンドシェイクメッセージバイトを蓄積します。`Transcript.snapshot()` は、SHA-256 の場合は 32 バイト、SHA-384 の場合は 48 バイトの所有された `List<Byte>` を返します。暗号スイートの `HashKind` は `Clone` を実装しています。セレクタをクローンすることで、トランスクリプトおよびキースケジュールで使用するアルゴリズムが保持されます。呼び出し元は、トランスクリプトがさらにメッセージを受け入れている間もスナップショットを保持または変更できます。HelloRetryRequest は、合成 `message_hash` レコードでトランスクリプトを再シードします。

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` は、稼働中のハッシャーを新しいものに置き換え、4 バイトのプレフィックス + `Hash(CH1)` を投入します。[`transcript_surface`](#references) を参照してください。

## Finished MAC（§4.4.4） {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` は現在の段階における*送信側*のトラフィックシークレットです（クライアントの Finished には `client_handshake_traffic_secret`、サーバーの Finished には `server_handshake_traffic_secret`）。Finished ハンドシェイクメッセージの本体は、`verify_data` そのものであり、標準の 4 バイトのハンドシェイクラッパー以外のフレーミングはありません。

両方のハンドシェイク状態マシンは、MAC がネゴシエートされたハッシュ長を持つことを確認し、そのバイト列を定数時間で比較します。有効なクライアント Finished の後、サーバー状態マシンとその完了出力はネゴシエートされたセッションを共有します。出力は、状態マシンが解放された後もクライアントおよびサーバーのアプリケーショントラフィックシークレットを保持します。

[`finished_mac`](#references) および [`finished_encode_kat`](#references) を参照してください。

## CertificateVerify（§4.4.3） {#certificateverify-4-4-3}

サーバーの Certificate メッセージの後、`WaitCertVerify.received_certificate()` はパースされたリーフを借用し、`received_chain_der()` はワイヤ順の元の DER エントリを借用します。この段階ではピアがこれらのバイトを提示したに過ぎません。ピアを認証するには、引き続き CertificateVerify、信頼チェーンおよびホスト名のチェック、そして Finished の検証が必要です。`StepOutput.is_connected()` は、ステップが確立された接続を生成したかどうかを報告します。

サーバーの Certificate メッセージをエンコードするには、意図した順序で DER エントリを `CertificateMessage.server_chain` に渡します。エンコーダは空のリクエストコンテキストと空のエントリ別拡張リストを出力します。

署名は以下に対して計算されます。

```
64 × 0x20 (スペースパディング)
|| context_string
|| 0x00
|| Transcript-Hash(Certificate までを含む)
```

コンテキスト文字列:

- `"TLS 1.3, server CertificateVerify"`（サーバー → クライアント）
- `"TLS 1.3, client CertificateVerify"`（クライアント → サーバー、mTLS）

`CertificateVerify` メッセージは以下を運びます。

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 は CertificateVerify での SHA-1 および PKCS#1 v1.5 を禁止しています。RSA-PSS、ECDSA-SHA2、および Ed25519/Ed448 スキームのみが使用可能です。`SignatureScheme.is_valid_for_certificate_verify()` がこれを強制します。

## ClientHello → Finished ラウンドトリップ {#clienthello-finished-round-trip}

完全な 1-RTT フライト（HRR なし、セッション再開なし）:

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease extensions]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [others]
← Certificate
← CertificateVerify
← Finished

→ [任意の ChangeCipherSpec ミドルボックスダミー]
→ Finished
→ (アプリケーションデータ)

← NewSessionTicket × N   (サーバーはこれらを遅延させる場合がある)
```

RFC 8448 Appendix A は、このフローのバイト単位の厳密なトランスクリプトを定めています — [`rfc8448_simple_1rtt`](#references) を参照してください。Appendix B は再開 / 0-RTT バリアントを、Appendix C は HRR バリアントを扱っています。

## ポストハンドシェイク {#post-handshake}

- **KeyUpdate（§4.6.3）:** 鍵ローテーションを要求します。ピアは自身の KeyUpdate で応答すべきです（SHOULD）。双方は `HKDF-Expand-Label(current, "traffic upd", "", len)` を介して次世代のトラフィックシークレットを導出します。V2 定理が単調性義務を充足します（[`v2_key_update_theorem`](#references) を参照）。
- **NewSessionTicket（§4.6.1）:** サーバーはマスターシークレットに束縛された再開マテリアルを発行します。0-RTT 用の `max_early_data_size` を通知する `early_data` 拡張機能を含む場合があります。
- **CertificateRequest（§4.6.2）:** ポストハンドシェイク相互認証 — クライアントの `post_handshake_auth` 拡張機能が ClientHello 時にオプトインします。

`core.net.tls13.handshake.ticket_issuer` の関数 `issue_post_handshake_ticket` および `issue_post_handshake_tickets` は、最後の引数として符号なし Unix タイムスタンプ（秒単位）を受け取ります。サーバーはそのタイムスタンプを暗号化チケット内に保存します。各チケットは、経過時間難読化子（age obfuscator）とノンスに新しい OS 乱数を使用します。OS エントロピの取得に失敗した場合、チケットを返す前に発行を停止します。クライアントは、セッションの作成時に単調増加する `Instant` を用いてローカル受信時刻を記録します。

`client_session_from_nst` は、受信した `NewSessionTicket` からクライアントセッションを作成します。そのセッションで `offer_identity(now)` を呼び出すと、不透明なアイデンティティと現在のマスクされた経過時間が生成されます。発行者は、暗号化チケット内で有効期間、経過時間マスク、発行時刻、およびアーリーデータ上限を認証します。最大有効期間は 7 日間です。有効期間 0 はセッション再開を無効にします。

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` は `Result<ResumedSession, ResumeVerifyError>` を返し、`selected_identity()` が 0 始まりの選択済みアイデンティティのインデックスを、`early_data_limit()` がアーリーデータのバイト上限を返します。経過時間の差が 10 秒を超える場合、アーリーデータ上限 0 で 1-RTT 再開が許可されます。アーリーデータを受け取れるのは、最初に提示されたアイデンティティのみです。サーバーは、0-RTT を受け入れる前に、自身のデプロイメントにおけるリプレイ保護を依然として必要とします。選択されたチケットでバインダーが一致しない場合、ハンドシェイクは `ResumeVerifyError.BinderMismatch` で失敗します。検証器は、期限切れのチケット、未来の発行時刻、および認証された有効期間を持たない古いチケット形式をスキップします。

## 参照 {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
