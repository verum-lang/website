---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "型付きハンドシェイクフェーズ、線形 HKDF キースケジュール、および純粋 Verum 製 X25519/Ed25519 プリミティブを備えた、RFC 8446、RFC 8449、および RFC 8879 の純粋 Verum 実装。"
status: partial
status_detail: "コードポイントサブモジュール（alert、cipher_suite、named_group、sig_scheme、version）はインタープリタ環境で stable です。アンブレラの tls13、cert_compress、error、handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}、keyschedule.{derive_secret, hkdf_label, schedule}、record.{aead, content_type, fragment, plaintext}、および session.state スイートはインタープリタ環境で部分的なカバレッジを備えており、ネイティブ AOT パリティには別途検証が必要です。"
locale: "ja"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/ja/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` は Verum の純粋 Verum 製 TLS 1.3 プロトコルエンジンです（`core/rings.toml` の **Ring 5 — domain**）。外部 C 製 TLS ライブラリを必要とせず、高レベルの [`core.net.tls`](/ja/docs/stdlib/net#tls-transport) ストリームファサード（`TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`、および `SSL_CERT_FILE` とプラットフォームの CA バンドル読み込みを備えた `SystemCerts`）を支えています。

## TLS 1.3 層の選択 {#choosing-a-tls13-layer}

| 用途 | モジュール | 主な型とエントリポイント |
| --- | --- | --- |
| システムのルート CA を使用する高レベル TLS クライアント／サーバーソケット | [`core.net.tls`](/ja/docs/stdlib/net#tls-transport) | `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`、`SystemCerts` |
| 型付き sans-I/O クライアント／サーバーセッション（`Handshaking` → `Established` → `Closed`） | `core.net.tls13.session` | `TlsClient<Phase>`、`TlsServer<Phase>`、`Progress`、`ServerProgress` |
| 直接的な RFC 8446 ハンドシェイクステートマシン、拡張機能、および SNI ルーティング | `core.net.tls13.handshake` | `ClientSm`、`ServerSm`、`Tls13ClientConfig`、`ServerConfig`、`ExactMatchResolver` |
| 線形 HKDF キースケジュールおよびトランスクリプトハッシュ計算 | `core.net.tls13.keyschedule` | `EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`、`TrafficKeys` |
| レコード保護、フレーミング、および暗号スイート／グループ／署名のネゴシエーション | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`、`TlsPlaintext`、`CipherSuite`、`NamedGroup`、`SignatureScheme` |
| 0-RTT アーリーデータ、セッションチケット、およびリプレイ防止 | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`、`ClientSession`、`ReplayCache`、`ReplayGuard` |

## クイックスタート {#quick-start}

ネットワークソケットを開かずに、TLS 1.3 暗号スイートのネゴシエーションと Ed25519 署名機能の検証を行います：

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## 仕様準拠 {#specification-alignment}

| 仕様 | タイトル | 適用範囲 |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | レコード層、ハンドシェイクステートマシン、HKDF キースケジュール、0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | ワイヤレベルトレース整合性 |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `record_size_limit` 拡張 |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | 拡張性グリースヘルパー |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | `compress_certificate` 拡張および圧縮証明書メッセージ |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | キースケジュール導出プリミティブ |

Verum の TLS 1.3 は 2 つの構造的特性を重視しています。

1. **型付きセッションおよびハンドシェイクフェーズ** — `TlsClient<Phase>` と `TlsServer<Phase>` はライフサイクルフェーズ（`Handshaking`、`Established`、`Closed`）を型レベルで保持し、`ClientSm` / `ServerSm` は各 RFC 8446 ハンドシェイクステップを明示的な状態バリアントとしてエンコードします。
2. **段階的キースケジュールと単調トランスクリプト** — `EarlySecret`、`HandshakeSecret`、`MasterSecret`、および `TrafficSecret` は `Transcript` のスナップショットを消費する別個の型であり、段階を跨いだシークレットの誤用を防止します。

## モジュール構成 {#module-map}

| 関心事 | モジュール | 主な型と関数 |
| --- | --- | --- |
| レコード層 | `core.net.tls13.record` | `AeadState`、`ContentType`、`TlsPlaintext`、`Tls13RecordError`、`HandshakeReassembler`、`seal_all` |
| キースケジュール | `core.net.tls13.keyschedule` | `SecretBytes`、`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`、`TrafficKeys` |
| ハンドシェイクステートマシン | `core.net.tls13.handshake` | `ClientSm`、`ServerSm`、`ClientConfig`（`client_sm.Tls13ClientConfig` のエイリアス）、`ServerConfig`、`Transcript`、`HandshakeMessage` |
| 型付きセッション | `core.net.tls13.session` | `TlsClient<Phase>`、`TlsServer<Phase>`、`Handshaking`、`Established`、`Closed`、`Progress`、`ServerProgress` |
| 暗号スイート | `core.net.tls13.cipher_suite` | `CipherSuite`、`AeadKind`、`HashKind`、`select_server_suite` |
| 名前付きグループ | `core.net.tls13.named_group` | `NamedGroup`（`X25519`、`Secp256r1`、`Secp384r1`、`Secp521r1`、`X448`、`Ffdhe2048`…） |
| 署名スキーム | `core.net.tls13.sig_scheme` | `SignatureScheme`、`default_offer_list`、`is_valid_for_certificate_verify` |
| 拡張機能 | `core.net.tls13.handshake.extension` | `Extension`、`ExtensionContext`、SNI、ALPN、KeyShare、EarlyData、PostHandshakeAuthExt、QUIC TP |
| アラートとエラー | `core.net.tls13.{alert, error}` | `AlertRecord`、`AlertLevel`、`AlertDescription`、`TlsError` |
| 0-RTT とセッション再開 | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`、`PskIdentity`、`OfferedPsks`、`ClientSession`、`ResumedSession`、`issue_post_handshake_ticket` |
| リプレイ防止 | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`、`ReplayConfig`、`ReplayStats`、`ReplayGuard`、`NoReplayGuard` |
| SNI ルーティング | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`、`ServerIdentity`、`ExactMatchResolver`、`SniResolveError` |
| 証明書圧縮 | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`、`CompressCertificate`、`CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` および RFC 8701 コードポイントヘルパー |

## 型付きセッションフロー {#typed-session-flow}

アプリケーションの `TrustStore`、`ClientHello.random` 用の新しい 32 バイト CSPRNG 値、および提示する名前付きグループ、暗号スイート、署名スキーム、ALPN プロトコルを指定してクライアント設定を構築します。

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` はハンドシェイクを開始し、送信用の `ClientHello` ハンドシェイクバイト列を運ぶ `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` を返します。デコードされたピアの各ハンドシェイクメッセージを `progress(self, &inbound) -> Result<Progress, TlsError>` に渡してください（現在のハンドルを消費します）。`Progress.Continue` または `Progress.Done` の内部で返されたセッションに対して `take_pending()` を呼び出し、キューに積まれた送信用ハンドシェイクバイト列を 1 回取り出します。クライアントの最終フライトは `Finished` を運び、レコード層はアプリケーションデータを送信する前にクライアントハンドシェイクトラフィック鍵でこれを保護します（[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)）。

確立された `TlsClient<Established>` または `TlsServer<Established>` は `write(&mut self, data: &[Byte])` および `recv(&mut self, wire: &[Byte])` を公開します。`TlsServer<Closed>.connected_summary()` はクローズされたサーバーのライフタイムの間、ネゴシエーションサマリーを借用します。X25519 鍵交換と Ed25519 署名／検証（`core.security.ecc.ed25519`）の双方が、外部 C 暗号ライブラリなしに純粋 Verum で実行されます。

## キースケジュール（RFC 8446 §7.1） {#key-schedule-rfc-8446-7-1}

キースケジュールは、段階を跨いだシークレットの混同がコンパイル時に拒否されるよう各段階に別個の型を持つ線形 HKDF チェーンです。

```text
zero_salt                        PSK (またはゼロ)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`、`HandshakeSecret`、`MasterSecret`、および `TrafficSecret` は `core.net.tls13.keyschedule.schedule` に配置されており、`HashKind.Sha256` と `HashKind.Sha384` の双方をサポートします。

## プロトコル不変条件 {#protocol-invariants}

モジュールアーキテクチャは、その型およびコーデック全体にわたりこれらの中核的な RFC 8446 不変条件を強制します。

| 不変条件 | 強制箇所 |
| --- | --- |
| 方向ごとの AEAD シーケンスカウンタが単調増加し、`UInt64` オーバーフロー時にフェイルクローズする | `core.net.tls13.record.aead`（`AeadState`） |
| レコードごとの AEAD ナンスが静的 12 バイト IV とビッグエンディアン 64 ビットシーケンスカウンタの XOR に等しい（§5.3） | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` が重複なく非空であり、SHA-1 および RSA PKCS#1 v1.5 が `CertificateVerify` で拒否される | `core.net.tls13.sig_scheme` |
| 各 `CipherSuite` が RFC 8446 の `(AeadKind, HashKind)` ペアへ明確に写像される | `core.net.tls13.cipher_suite` |
| `Transcript` が単調に拡張され、HelloRetryRequest 時に合成 `message_hash` によって再シードされる（§4.4.1） | `core.net.tls13.handshake.transcript` |
| ダウングレードセンチネル（`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`）がダウングレードされたハンドシェイクを中断する（§4.1.3） | `core.net.tls13.version` および `client_sm` |
| 2 バケットローテーションブルームフィルタ `ReplayCache` が猶予オーバーラップ付きで完全な鮮度ウィンドウをカバーする（§8.2） | `core.net.tls13.handshake.zero_rtt_antireplay` |
| `Finished` および PSK バインダーに対する定数時間 MAC 検証 | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="シークレットバッファの扱い"}
`SecretBytes` は型付きシークレット担体として `List<Byte>` をラップしています。コンパイラによるドロップ時の自動ゼロ化はまだ出力されないため、厳格なメモリ消去要件がある呼び出し元はドロップする前に機密バッファを明示的に上書きしてください。
:::

## 0-RTT とセッション再開 {#0-rtt-and-session-resumption}

クライアントの `Finished` を受信した後、サーバーは `core.net.tls13.handshake.ticket_issuer` を介して 1 つ以上の `NewSessionTicket` メッセージを発行できます。確立されたクライアント上では、`recv` が `last_post_handshake()` を通じて最新のポストハンドシェイクイベントを公開します。それが `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))` を返したときは、次のポストハンドシェイクメッセージを処理する前、または `close()`（`TlsClient<Closed>` に遷移し、そこでは `last_post_handshake()` は公開されなくなります）を呼び出す前に、そのチケットの所有権を取得してください。

`TlsClient.new(config)` は常に新しい 1-RTT ハンドシェイクを開始します。保存されたチケットを提示して初期アプリケーションデータを送信する公開の再開クライアントコンストラクタは、まだ `TlsClient` 上に公開されていません。サーバー側の PSK 検証（`core.net.tls13.handshake.resume_verify.verify_offered_psks`）および 0-RTT リプレイ防止（`ReplayCache` ローテーションブルームフィルタと単回使用チケット追跡）は sans-I/O コンポーネントとして利用可能です。

## ポストハンドシェイク認証と kTLS オフロード {#post-handshake-authentication-ktls-offload}

- **ポストハンドシェイク認証（RFC 8446 §4.6.2）:** `core.net.tls13.handshake.extension` は `Extension.PostHandshakeAuthExt` ワイヤ拡張（ID 49）をモデル化し、`core.net.tls13.handshake.messages` は `CertificateRequest`（タイプ 13）をエンコード／デコードします。自動のポストハンドシェイククライアント再認証は `TlsClient`/`TlsServer` にはまだ組み込まれていません。
- **Kernel TLS（kTLS）オフロード:** kTLS は `core.net.tls13.record` 内部ではなく、ストリームラッパー [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/ja/docs/stdlib/net#tls-transport) 上に公開されています。Linux ソケット上で TLS 1.3 ハンドシェイクが完了すると、`enable_ktls` はネゴシエートされたトラフィック鍵をカーネルソケットにインストールし、ハンドシェイク・鍵更新・アラートロジックを Verum に保ったまま、後続の読み書きの AEAD をカーネルへオフロードします。

## 詳細ページ {#deep-dive-pages}

- [ハンドシェイクステートマシン（RFC 8446 §4）](/ja/docs/stdlib/net/tls/handshake) — `ClientSm` / `ServerSm` の進行、ハンドシェイクメッセージ、トランスクリプト畳み込み、HRR 再シード、`Finished` MAC、`CertificateVerify`、および再開チケット検証。
- [拡張機能（RFC 8446 §4.2）](/ja/docs/stdlib/net/tls/extensions) — ワイヤレイアウト、キャリア規則、GREASE、PSK、アーリーデータ、および QUIC トランスポートパラメータを含む拡張カタログ。
- [キースケジュール（RFC 8446 §7）](/ja/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`、`Derive-Secret`、初期／ハンドシェイク／マスター導出、トラフィック鍵、および `KeyUpdate` ローテーション。
- [レコード層（RFC 8446 §5）](/ja/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`、内部平文パディング、`AeadState` シール／オープン、ナンス構築、および `HandshakeReassembler`。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.net.tls13`（アンブレラ） | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## 関連項目 {#see-also}

- [`core.net.tls`](/ja/docs/stdlib/net#tls-transport) — 高レベルの `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`、および `enable_ktls`。
- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — QUIC は `CRYPTO` フレーム内に `core.net.tls13.handshake` を運びます。
- [`core.net.h3`](/ja/docs/stdlib/net/http3/) — QUIC 上に階層化された ALPN ネゴシエーション済み HTTP/3。
- [`core.security`](/ja/docs/stdlib/security/overview) — X.509 `TrustStore.verify`、AEAD、楕円曲線、および HKDF プリミティブ。
