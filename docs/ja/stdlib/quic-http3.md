---
sidebar_position: 38
title: "QUIC、HTTP/3、および TLS 1.3 スタック"
description: "純粋 Verum による QUIC v1 (RFC 9000/9001/9002)、TLS 1.3 (RFC 8446)、および HTTP/3 (RFC 9114) + QPACK (RFC 9204) トランスポートスタックの概要。"
status: partial
status_detail: "純粋 Verum による TLS 1.3（クライアント／サーバーハンドシェイクステートマシンおよび型状態 TlsClient/TlsServer セッションを含む）、QUIC v1、HTTP/3/QPACK ワイヤコーデック、および Weft の HTTP/3・TLS サーバーアダプタは core.net.{tls13, quic, h3, http3, weft} にわたって実装されています。適合性は stable なワイヤ定数／コーデックサブモジュールおよび partial なランタイムカバレッジにわたります。"
locale: "ja"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/ja/docs/stdlib/quic-http3"
---

# QUIC、HTTP/3、および TLS 1.3 スタック {#quic-http-3-tls-1-3-stack}

Verum は外部の C 製 TLS または QUIC ライブラリを使わず、Ring 1.5 の暗号プリミティブ（`core.security.{aead, cipher, ecc}`、`core.security.kdf.{hkdf, pbkdf2}`、`core.hash`、`core.mac`）および V-LLSI の UDP/TCP ソケット上に構築された完全な純粋 Verum 製モダントランスポートスタックを **Ring 5 — domain**（`core/rings.toml`）で提供しています。

## トランスポート層の選択 {#choosing-a-transport-layer}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| QPACK ヘッダ圧縮を備えた QUIC v1 上のアプリケーション向け HTTP/3 クライアントまたはサーバー | `Http3Client`, `Http3Server` | `core.net.http3` |
| UDP 上の生の多重化双方向／単方向 QUIC v1 ストリーム | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| TCP 上の暗号化 TLS 1.3 バイトストリーム | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| カスタムイベントループ、プロキシ、または DST 向けの決定論的 sans-I/O プロトコルステートマシン | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Sans-I/O ワイヤエンジン |
| TCP+TLS 上の HTTP/2、または完全な Weft HTTP/1.1–3 サーバールーティング | [`core.net.http2`](/ja/docs/stdlib/http2) または [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) | 兄弟 HTTP モジュール |

## プロトコル階層 {#protocol-layering}

```mermaid
flowchart TB
    APP["アプリケーション / Weft サーバー (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 ランタイムおよび core.net.h3 ワイヤエンジン)"]
    QUIC["QUIC v1 トランスポート (core.net.quic: ストリーム、パケット、リカバリ、CC)"]
    TLS["TLS 1.3 ハンドシェイクおよびキースケジュール (core.net.tls13)"]
    UDP["UDP トランスポート (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI プラットフォームシステムコール (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

バイトストリーム上に直接 TLS レコードをフレーミングする TCP+TLS とは異なり、QUIC は TLS 1.3 ハンドシェイクメッセージを `CRYPTO` フレーム内に運び、TLS 1.3 キースケジュール（`core.net.tls13.keyschedule`）を使用して QUIC パケット保護鍵およびヘッダ保護鍵（`core.net.quic.crypto`）を導出します。

## クイックスタート：HTTP/3 クライアントリクエスト {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` は QUIC v1 コネクションを開き（ALPN `"h3"` をネゴシエート）、HTTP/3 制御ストリームおよび QPACK 一方向ストリームを確立して、双方向 QUIC ストリーム上でリクエストを送信します。

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

HTTP/3 フレーミングなしの生多重化 QUIC ストリームには、`core.net.quic.QuicConnection.connect(&peer, config)` で接続し、`conn.open_bidi_stream().await` または `conn.open_uni_stream().await` でストリームを開いてください。

## 実行可能なクイックスタート {#quick-start}

ソケットを開くことなく、sans-I/O の QUIC 設定、コネクション ID 検証、および HTTP/3 設定プリミティブをローカルで実行できます：

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## リファレンスセクション {#reference-sections}

各プロトコル層には、`core.net.*` モジュールツリーを鏡映する専用の複数ページリファレンスがあります。

| 層 | モジュール | リファレンスセクション | サブページ |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13`（および `core.net.tls` ストリームラッパー） | [`core.net.tls13`](/ja/docs/stdlib/net/tls/) | [ハンドシェイク](/ja/docs/stdlib/net/tls/handshake)、[拡張機能](/ja/docs/stdlib/net/tls/extensions)、[キースケジュール](/ja/docs/stdlib/net/tls/keyschedule)、[レコード層](/ja/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/ja/docs/stdlib/net/quic/) | [フレーム](/ja/docs/stdlib/net/quic/frames)、[パケット](/ja/docs/stdlib/net/quic/packets)、[暗号](/ja/docs/stdlib/net/quic/crypto)、[トランスポートパラメータ](/ja/docs/stdlib/net/quic/transport-params)、[リカバリ](/ja/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` および `core.net.http3` | [`core.net.h3` / `core.net.http3`](/ja/docs/stdlib/net/http3/) | [フレーム](/ja/docs/stdlib/net/http3/frames)、[QPACK](/ja/docs/stdlib/net/http3/qpack)、[優先度制御](/ja/docs/stdlib/net/http3/priority)、[サーバープッシュ](/ja/docs/stdlib/net/http3/server-push) |

## 高レベルランタイムと sans-I/O プロトコルエンジン {#high-level-runtime-vs-sans-i-o-protocol-engines}

| 層 | 高レベル非同期ランタイム API | Sans-I/O ワイヤおよびステートマシンエンジン |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

ネットワークアプリケーションを記述する場合は高レベルランタイム API を選択してください。カスタムイベントループへの組み込み、決定論的シミュレーションテストの記述、またはプロキシやプロトコルアナライザの構築には、sans-I/O プロトコルエンジンを直接使用してください。

## クックブックの例 {#cookbook-examples}

- [`quic-client`](/ja/docs/cookbook/quic-client) — QUIC v1 コネクションを開き、双方向ストリームデータを交換する。
- [`quic-server`](/ja/docs/cookbook/quic-server) — `QuicListener` をバインドし、多重化ストリームを受け付ける。
- [`h3-client`](/ja/docs/cookbook/h3-client) — QUIC 上で HTTP/3 リクエストを発行する。
- [`h3-server`](/ja/docs/cookbook/h3-server) — `Http3Server` で HTTP/3 レスポンスを配信する。

## ステータス {#status}

| 層 / モジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — レコード、キースケジュール、`ClientSm` / `ServerSm` ハンドシェイク、および型状態 `TlsClient` / `TlsServer` セッション |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) および [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` および `TlsHttp1Runner` |

## 関連項目 {#see-also}

- [`core.net`](/ja/docs/stdlib/net) — ネットワーキング概要、TCP、UDP、DNS、HTTP/1.1、および TLS ストリームラッパー。
- [`core.net.http2`](/ja/docs/stdlib/http2) — TCP+TLS 上の HTTP/2 フレーミングおよび HPACK。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — HTTP/1.1、HTTP/2、および HTTP/3 統合を備えた HTTP サーバーフレームワーク。
