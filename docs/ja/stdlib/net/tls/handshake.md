---
sidebar_position: 2
title: "TLS 1.3 ハンドシェイク（RFC 8446 §4）"
description: "型付き状態のクライアントおよびサーバーハンドシェイク状態マシン、メッセージレイアウト、トランスクリプトの畳み込み、およびセッションチケット検証。"
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} およびアンブレラの tls13 スイートはインタープリタ環境で合格しています。core-tests/net/tls13/handshake/client_sm は未検証のままであり、ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/ja/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 ハンドシェイク — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` は、TLS 1.3 ハンドシェイクのメッセージ、コーデック、トランスクリプトハッシュ、およびクライアント／サーバー状態マシンを定義します。クライアントはデコードされた各ハンドシェイクメッセージを `ClientSm.on_handshake` を通じて消費し、次の状態と `StepOutput`（または `TlsError`）を返します。

## クイックスタート {#quick-start}

セッション再開用の TLS 1.3 事前共有鍵（PSK）アイデンティティエントリを構築および検証します：

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## 型付き状態マシン {#typed-state-machine}

`ClientSm` の各バリアントは、次に正当なハンドシェイクメッセージに必要となる厳密な状態を保持します：

```verum
// すべてのバリアントは `Sm` 接尾辞を持つため、直和型のバリアントが
// 基盤となる状態レコード型と衝突しません。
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

- `ClientSm.start()` は `LocalDhePool` からエフェメラル鍵ペアを取得します。カスタムの鍵生成を提供するアプリケーションは、`&mut dyn DhePool` を `start_with_key_pool` に渡します。`DheKeyPair.from_x25519_secret` は呼び出し側が供給した新しい秘密鍵から公開側を導出します。
- `ServerConfig.new` はリーフ先頭の DER 証明書チェーン、`Heap<dyn CertSigner>`、`Heap<dyn DhePool>`、受け入れる `NamedGroup` 値、ALPN 優先設定、および `CipherSuite` 値を受け付けます。各ハンドシェイクは新しい `ServerHello.random` を生成し、設定されたプールから自身のエフェメラル鍵ペアを要求します。
- `ServerSm` は `ClientHello` を消費し、サーバーフライト（`ServerHello`、`EncryptedExtensions`、`Certificate`、`CertificateVerify`、`Finished`）を送出し、接続済みセッションへ遷移する前にクライアントの `Finished` を検証します。

:::note{title="動的 CertSigner ハンドルに関するインタプリタ注記"}
動的に実装された `CertSigner` への最後の所有ハンドルを解放する際、インタプリタは現在エラーを報告します。
:::

## ハンドシェイクメッセージ一覧 {#handshake-message-table}

| 型コード | メッセージ | モジュール | RFC 8446 セクション |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash`（合成 HRR ダイジェスト） | `handshake.transcript` | §4.4.1 |

すべてのハンドシェイクメッセージは共通の 4 バイトのラッパーを使用します：

```text
[msg_type u8] [length u24] [body ...]
```

長さプレフィックスヘルパー（`handshake.codec` の `vec_u8`、`vec_u16`、`vec_u24`）は出力バッファ内にプレフィックス領域を予約し、同期ライタークロージャが戻った後に長さを埋め戻します。ボディがプレフィックス幅を超える場合は `CodecError.Overflow` を返し、失敗したライターはすでに書き込まれたバイト列をバッファに残します。

### PSK オファーと SNI 解決 {#psk-offers-and-sni-resolution}

- **PSK オファー（`handshake.psk`）**: `PskIdentity.new(identity, age)`（1〜65,535 バイト）で各アイデンティティを構築し、`OfferedPsks.new(identities, binders)` でオファーを組み立てます。`encode_binders` は 32〜255 バイトの各バインダに対して 1 バイト長を出力します。空のオファー、32 バイト未満のバインダ、または個数の不一致は `CodecError.InvalidValue` で失敗します。
- **SNI 解決（`handshake.sni_resolver`）**: `with_exact(host, identity)`、`with_wildcard(pattern, identity)`（パターンは `*.` で始まる必要があります）、および `with_default(identity)` で `ExactMatchResolver` を設定し、`ServerIdentity.new(chain, signer)` を介してリーフ先頭チェーンと署名者をペアにします。完全一致ホスト名は単一ラベルワイルドカードに優先し、ワイルドカードはデフォルトに優先します。一致しないか名前が欠落している場合は `SniResolveError.NoMatch` または `SniResolveError.NoSniProvided` を返します。

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // ミドルボックス互換性 (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

`ClientSm` によって設定され、`ServerHello` 上で検証されるミドルボックス互換性要件（`encode_client_hello` は渡されたフィールドをそのまま書き込みます）：

- `legacy_version` は常に `0x0303` であり、TLS 1.3（`0x0304`）は `supported_versions` 拡張でネゴシエートされます。
- `legacy_compression_methods` は常に `[0x00]` です。
- `legacy_session_id` はサーバーによって `legacy_session_id_echo` でエコーバックされます。

## `ServerHello`、`HelloRetryRequest`、およびダウングレードセンチネル {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` と `HelloRetryRequest` は同じワイヤレイアウトを共有しています。サーバーは `ServerHello.random` に `"HelloRetryRequest"` の固定 32 バイト SHA-256 ダイジェストを設定することでリトライを通知します（RFC 8446 §4.1.3）：

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

HRR と通常の `ServerHello` を区別するには `is_hello_retry_request(&server_hello)` を使用してください。

RFC 8446 §4.1.3 に従い、TLS 1.2 または 1.1 をネゴシエートする TLS 1.3 対応サーバーは `ServerHello.random` の末尾に 8 バイトのセンチネルを配置します：

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` はいずれのセンチネルも検出し、`TlsError.ProtocolVersion` で中断します。

## トランスクリプトハッシュ（§4.4.1） {#transcript-hash-4-4-1}

`Transcript` は `ClientHello1` 以降のすべてのハンドシェイクメッセージバイト列を蓄積します。`Transcript.snapshot()` は実行中のハッシャを変更することなく、`HashKind.Sha256` に対して 32 バイト、または `HashKind.Sha384` に対して 48 バイトの所有権付き `List<Byte>` を返します。`HelloRetryRequest` の際、`Transcript.reseed_for_hrr()` は実行中のハッシャを合成 `message_hash` フレーミングでシードされた新しいインスタンスに置き換えます：

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished` MAC（§4.4.4） {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` は送信側のハンドシェイクトラフィックシークレット（`client_handshake_traffic_secret` または `server_handshake_traffic_secret`）です。両方の状態マシンは厳密なダイジェスト長を検証し、定数時間で `verify_data` を比較します。クライアントの `Finished` を検証した後、`ServerSm` は状態マシンが解放された後もアプリケーショントラフィックシークレットを利用できるよう、ネゴシエートされたセッションを完了出力と共有します。

## `Certificate` と `CertificateVerify`（§4.4.2–§4.4.3） {#certificate-and-certificateverify-4-4-2-4-4-3}

サーバーの `Certificate` メッセージを処理した後、`WaitCertVerify.received_certificate()` はパース済みリーフ証明書を借用し、`received_chain_der()` はワイヤ順の生 DER エントリを借用します。`CertificateVerify`、信頼チェーン／ホスト名検証、および `Finished` が成功するまでピア認証は完了しません。ハンドシェイクが完了したかは `StepOutput.is_connected()` が報告します。

サーバーチェーンをエンコードするには、リーフ先頭の DER エントリを `CertificateMessage.server_chain` に渡します。これにより空のリクエストコンテキストと空のエントリごとの拡張が出力されます。

`CertificateVerify` は以下に対して署名します：

```text
64 * 0x20 (ASCII space)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

コンテキスト文字列は `"TLS 1.3, server CertificateVerify"`（サーバーからクライアント）および `"TLS 1.3, client CertificateVerify"`（クライアントからサーバー）です。RFC 8446 §4.4.3 に従い、`CertificateVerify` では SHA-1 および RSA PKCS#1 v1.5 は禁止されています。`SignatureScheme.is_valid_for_certificate_verify()` がこの規則を強制します。

## 完全な 1-RTT フライト {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [任意: ChangeCipherSpec ミドルボックス互換性]
-> Finished
-> (アプリケーションデータ)

<- NewSessionTicket * N
```

## ハンドシェイク後メッセージとチケット再開 {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate`（§4.6.3）**: `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)` を介してアプリケーショントラフィック鍵をローテーションします。
- **`NewSessionTicket`（§4.6.1）**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` は最後の引数として符号なし Unix タイムスタンプ（秒）を受け取り、新しい OS エントロピーを用いて暗号化チケット内部の有効期間、経過時間マスク、発行時刻、および early-data 上限を認証し（エントロピー取得失敗時はフェイルクローズ）、`lifetime_seconds > 604_800`（7 日間）を `IssueError.Ticket(TicketError.MalformedTicket)` で拒否します（有効期間 `0` は再開を無効化します）。
- **クライアント再開状態（`handshake.resumption`）**: `client_session_from_nst` はローカルの単調受信時刻を記録する `ClientSession` を構築し、`offer_identity(now)` は不透明アイデンティティと難読化チケット経過時間を計算します。
- **サーバー PSK 検証（`handshake.resume_verify`）**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` は `Result<ResumedSession, ResumeVerifyError>` を返し、`selected_identity()`（0 始まりインデックス）と `early_data_limit()` を公開します。10 秒を超える時刻ずれでは early-data 上限 0 での 1-RTT 再開が許可され、アイデンティティインデックス `0` のみが early data を受信でき、サーバーは依然としてリプレイ保護（`core.net.tls13.handshake.zero_rtt_antireplay`）を強制しなければなりません。バインダ不一致は `ResumeVerifyError.BinderMismatch` で失敗し、期限切れ、未来日付、またはレガシーの未認証チケットはスキップされます。

## 関連項目 {#see-also}

- [`core.net.tls13` 概要](/ja/docs/stdlib/net/tls/) — モジュールマップと適合性表。
- [拡張（RFC 8446 §4.2）](/ja/docs/stdlib/net/tls/extensions) — キャリアコンテキストとワイヤ形式。
- [鍵スケジュール（RFC 8446 §7）](/ja/docs/stdlib/net/tls/keyschedule) — シークレット導出チェーン。
- [レコードレイヤ（RFC 8446 §5）](/ja/docs/stdlib/net/tls/record-layer) — AEAD フレーミングと `HandshakeReassembler`。
