---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "型付きハンドシェイクフェーズ、篩型で証明されたトランスクリプト、および SMT で検証されたセッション不変条件を備えた、RFC 8446 + RFC 8449 + RFC 8879 の純粋 Verum 実装。"
locale: "ja"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "fb7f6e44c9f61070"
slug: "/ja/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

高レベルの [`core.net.tls`](/ja/docs/stdlib/net#tls-transport) ストリームファサード（`TlsStream`、`TlsConfig`、および `SSL_CERT_FILE` とプラットフォームの CA バンドル読み込みを備えた `SystemCerts`）を、完全に型付けされ篩型で検証されたパイプラインで支える純粋 Verum の TLS 1.3 実装です。このモジュールは以下の仕様に準拠しています。

| 仕様 | タイトル | 適用範囲 |
|------|-------|-------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | レコード層、ハンドシェイク、キースケジュール、0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | バイト単位の KAT カバレッジ |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `max_fragment_length` 拡張機能 |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | brotli / zstd 圧縮との相互運用 |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | キースケジュールのプリミティブ |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | QUIC 0-RTT による相互参照 |

Verum における TLS 1.3 の設計は、ワイヤ仕様をそのまま写し取る実装から意図的に 2 つの点で離れています。

1. **型付きハンドシェイクフェーズ** — セッション値がハンドシェイク状態を型パラメータとして保持します。`Handshaking` から `Established` への移行は実行時チェックではなく型遷移です。
2. **依存パラメータとしてのトランスクリプトハッシュ** — 各ハンドシェイクメッセージは、追記先のプレフィックスハッシュによってインデックス付けされるため、トランスクリプトの不一致バグ（例：Lucky-13 型）は実行時のプロトコル中断ではなくコンパイル時エラーとなります。

## モジュール構成 {#module-map}

| 役割 | モジュール | 主要な型 |
|---------|--------|-----------|
| レコード層 | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| キースケジュール | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| ハンドシェイクドライバ | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| 型付きセッション | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| 暗号スイート | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| 名前付きグループ | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| 署名スキーム | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| 拡張機能 | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| アラート | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / 再開 | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| ポストハンドシェイク認証 | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, CertificateRequest トリガー |
| アンチリプレイ | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, ブルームフィルタ + ストライクレジスタ |
| kTLS オフロード | `core.net.tls13.record.ktls` | Linux 5.x カーネルオフロードレコード層 |

## 型付きセッションフロー {#typed-session-flow}

アプリケーションのトラストストア、`ClientHello.random` 用の新しい 32 バイト CSPRNG 値、および提示するグループ、暗号スイート、署名スキーム、ALPN プロトコルを指定してクライアント設定を構築します。

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` はハンドシェイクを開始し、ハンドシェイク中のセッションと送信用 ClientHello バイト列を返します。デコード済みのハンドシェイクメッセージを 1 つずつ `progress` に渡します。`Progress.Continue` または `Progress.Done` のいずれかで返されたセッションに対して `take_pending()` を呼び出すと、キューに溜まったハンドシェイクメッセージが一度だけ転送されます。最終のクライアントフライトには Finished が含まれます。レコード層は、アプリケーションデータを送信する前に、そのメッセージをクライアントハンドシェイクトラフィック鍵で保護しなければなりません。[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

確立済みのクライアントまたはサーバーは `write` と `recv` を公開します。`TlsServer<Closed>.connected_summary()` は、クローズされたサーバーのライフタイムの間、ネゴシエーションサマリを貸与します。X25519 鍵共有の導出（`verum.x25519.scalar_mult`）と Ed25519 の署名・検証（`core.security.ecc.ed25519`）はいずれも外部 C 暗号ライブラリなしで実行されます。

## キースケジュール（RFC 8446 §7.1） {#key-schedule-rfc-8446-7-1}

キースケジュールは線形の HKDF チェーンです。各導出は個別の関数となっているため、シークレットのラベル付け誤り（例：`server_handshake_secret` から `c hs traffic` シークレットを導出するなど）は型システムによって捕捉されます。

```text
zero_salt                        PSK (またはゼロ)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

3 つのエントリポイント（`early_secret`、`handshake_secret`、`master_secret`）はそれぞれ異なる型です。`derive_secret` はハッシュ（`Sha256`、`Sha384`）に対してモジュールパラメータ化されています。

## 篩契約（V1–V9） {#refinement-contracts-v1-v9}

型レベルで符号化され、`verum verify` によって充足される不変条件は以下の通りです。

| # | 不変条件 | モジュール |
|---|-----------|--------|
| V1 | レコードシーケンスの単調性（方向ごと） | `record` |
| V2 | AEAD ノンス = 静的 IV xor シーケンスカウンタ（§5.3） | `record` |
| V3 | `SignatureScheme.default_offer_list()` の一意性と非空性 | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` がハッシュ種別と一致すること（TLS 1.3 タプル不変条件） | `cipher_suite` |
| V5 | トランスクリプトハッシュが単調に拡張されること | `handshake.transcript` |
| V6 | ポストハンドシェイク認証 CertificateRequest が 0 個以上の位置で許可されること | `handshake.post_handshake_auth` |
| V7 | アンチリプレイ `(psk_id, ClientHello hash)` ウィンドウが縮小しないこと | `handshake.zero_rtt_antireplay` |
| V8 | アラートレベル（`Warning`/`Fatal`）が説明列挙型を網羅すること | `alert` |
| V9 | 鍵更新境界 ≥ 機密性限界 | QUIC `key_update` と共有 |

すべての不変条件には `vcs/specs/L2-standard/net/tls13/` 配下に定理ファイルが存在します。これらの証明は、HKDF が RFC 5869 仕様に対して公理化されていることに依存しています（`verum audit --framework-axioms` で確認可能）。

## 0-RTT / 再開 {#0-rtt-resumption}

サーバーは、クライアントの Finished を受信した後に NewSessionTicket を送信できます。確立されたクライアントでは、`recv` によって最新のポストハンドシェイクイベントが `last_post_handshake()` を通じて利用可能になります。そのイベントが `NewSession(ticket)` の場合、呼び出し元がチケットを所有します。次のポストハンドシェイクメッセージを処理する前、またはセッションをクローズする前に取得してください。`close` はこのイベントをクリアします。[RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` は新しいハンドシェイクを開始します。保存されたチケットを提示して早期アプリケーションデータを送信するには再開済みクライアントコンストラクタが必要ですが、公開 API では提供されていません。

サーバーはアンチリプレイを強制しなければなりません。`zero_rtt_antireplay` は、RFC 8446 §8 に準拠した 2 つの戦略 — 使い捨てチケット（初回使用時に破棄）と `(psk_id, ClientHello-hash)` に対するブルームフィルタ重複排除 — を提供します。

## ポストハンドシェイク認証（RFC 8446 §4.6.2） {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` により、サーバーはハンドシェイク完了後の任意の時点で `CertificateRequest` を発行できます。型付きセッションは幽霊型パラメータ `HasClientAuth` を保持しており、クライアントがポストハンドシェイク `Certificate` メッセージを送信するとこれが反転するため、アプリケーション層は篩型付けされたコンテキスト内で `client.is_authenticated()` をアサートできます。

## kTLS オフロード {#ktls-offload}

`core.net.tls13.record.ktls` は Linux 5.x カーネルオフロードのレコード層を公開します。ハンドシェイクが完了すると、`TlsClient<Established>` は `setsockopt(TLS_TX)` / `setsockopt(TLS_RX)` を介してトラフィック鍵をカーネルに渡すことができます。以降の `write`/`read` は通常の `TcpStream` I/O を経由し、カーネルが AEAD を適用します。これにより、TLS 1.3 状態マシンの保証（ハンドシェイク、鍵更新、アラート、ポストハンドシェイク認証はすべて Verum 内に留まる）を弱めることなく、データプレーンでのコピーを 1 回削減できます。

## テスト {#testing}

- バイト単位の RFC 8448 トレース: `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr`（§3, §4, §5, §6, §7）。
- アラートテストは、両方のレベルですべてのアラート説明を網羅しています。
- アンチリプレイキャッシュの単体テストは、10⁶ エントリのブルームフィルタをシミュレートし、偽陽性率を検証します。

## 詳細ページ {#deep-dive-pages}

- [ハンドシェイク状態マシン（RFC 8446 §4）](/ja/docs/stdlib/net/tls/handshake) — 型付き状態のクライアント / サーバー進行、全 10 種類のハンドシェイクメッセージ、トランスクリプトハッシュの畳み込み + HRR 再シード、Finished MAC、CertificateVerify コンテキスト。
- [拡張機能（RFC 8446 §4.2）](/ja/docs/stdlib/net/tls/extensions) — ワイヤレイアウト付きの完全カタログ: SNI、ALPN、key_share、supported_versions、PSK、early_data、signature_algorithms(_cert)、cookie、status_request、record_size_limit、quic_transport_parameters。
- [キースケジュール（RFC 8446 §7）](/ja/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label、Derive-Secret、early → handshake → master チェーン、V1/V2 定理。
- [レコード層（RFC 8446 §5）](/ja/docs/stdlib/net/tls/record-layer) — TLSPlaintext 外側ヘッダ、TLSInnerPlaintext、AEAD seal/open、ノンス構築、V8 単調性。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — QUIC は CRYPTO フレーム経由で `tls13.handshake` を利用します。`session` インターフェースが再利用されます。
- [`core.net.h3`](/ja/docs/stdlib/net/http3/) — ALPN でネゴシエートされた HTTP/3 がこの上に載ります。
- [`core.security`](/ja/docs/stdlib/security/overview) — 証明書チェーン検証（`TrustStore.verify(...)`）およびキースケジュールが使用する暗号 / AEAD / KDF プリミティブ。

## ステータス {#status}

完全なハンドシェイクパス（1-RTT + 0-RTT）+ 再開 + HRR が実装済みです。サーバー側のポストハンドシェイク認証が接続されており、アンチリプレイは 2 つの独立した戦略（ブルームフィルタ + 単調クロック）として提供されています。

L2 適合性はモジュール全体では合格していません。テスト済みの範囲についてはモジュールごとの監査および適合性インベントリを参照してください。ここではモジュール全体の合格率は主張しません。

このギャップは TLS プロトコルコードにあるのでは**ありません**。実装モジュールはすべて単体で型チェックを通過し、V1 / V2 / V8 定理は依然として SMT レイヤーで充足されており、RFC 8448 参照ベクタ（`rfc8448_simple_1rtt`、`rfc8448_hrr_appendix_c`、`rfc8448_resumed_appendix_b`）はスタンドアロンスクリプトとして実行した際に正しい中間シークレットを計算します。

33 件の失敗は、QUIC ステータスセクションで説明されているのと同じ 4 つの cog 横断シンボル解決の問題に集中しています。

1. `mod.vr` スタイルのサブモジュールからの `mount X.{TEXT_CONST}` が定数を束縛しない — ハンドシェイク段階ごとのラベル定数（`LABEL_CLIENT_IN`、`LABEL_QUIC_KEY`、`LABEL_FINISHED` など）に影響します。
2. バリアント名の単純名キーイング — `tls13.extension` と `tls13.handshake.messages` の間で名前を共有する拡張機能タグコンストラクタに影響します。
3. 古い型名 — 一部の KAT ファイルがリネーム前の型を参照しています。
4. 呼び出し箇所での明示的な型引数 — `T` を受け取り `T.from_bytes(...)` を呼び出す必要があるジェネリックヘルパーに影響します。

これらのコンパイラの問題が解決されると、TLS スイートは同じテストコーパス上で 100% の水準に戻ります。

監査（シークレット比較における定数時間規律、シークレットバイトのドロップ時ゼロクリア、ダウングレード防止、安全な RNG、0-RTT リプレイ保護、不正入力に対する堅牢性、DoS 攻撃面）は別途文書化されており、追跡されている 6 項目すべてがクローズされています。
