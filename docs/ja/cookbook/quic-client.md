---
title: "QUIC クライアント"
description: "QUIC クライアントのアドバタイズメントを構築し、そのトランスポートパラメータをエンコードします。"
locale: "ja"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/ja/docs/cookbook/quic-client"
---

# QUIC クライアント {#quic-client}

`QuicClientOptions.default()` はクライアントの TLS 1.3 オファーと QUIC トランスポートパラメータを構築します。既定のトラストストアは空（`TrustStore.empty()`）です。システムのトラストアンカーを要求するには `QuicClientOptions.with_system_trust()` を、提示するワイヤーエンコード済みアプリケーションプロトコルを設定するには `with_alpn(protocols)`（`List<List<Byte>>`）を使用します。

## クライアントアドバタイズメントのエンコード {#encode-the-client-advertisement}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

エンコードされたアドバタイズメントは 53 バイトを占めます。ピアに対して 1 MiB の接続受信ウィンドウと、各ストリーム 256 KiB の受信ウィンドウを付与します。初期ストリーム数は双方向 100 本・単方向 100 本、アイドルタイムアウトは 30 秒、アクティブ接続 ID 上限は 2 です。

## 接続 {#connecting}

`QuicClient.connect(authority, opts).await` は `authority`（`"host:port"`、ポート省略時は既定で 443）を分割し、`core.net.dns.resolve_async` で名前解決を行います。解決エラーは `QuicClientError.Resolve` を返します。解決後、高レベルファサードは UDP/TLS クライアントハンドシェイクトランスポートが利用できないため `QuicClientError.Handshake` を返します。ストリームのオープン（`open_bidi_stream`、`open_uni_stream`）、データグラム送信（`send_datagram`）、クローズ（`close`）は、ネゴシエート済み接続とピアのフロー制御クレジットが確立されるまで `QuicClientError.Closed` を返します。

## オブザーバビリティ {#observability}

アプリケーションで収集した計測値は `QuicStats` スナップショットに記録します。カウンタは観測された累積合計を保持し、ゲージは平滑化 RTT（マイクロ秒）や輻輳ウィンドウ（バイト）などの個別計測値を保持します。

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

出力されるサンプルには接続ラベル `conn="conn-1"` が付与されます。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — モジュールリファレンスと篩契約マトリクス。
- [パケット](/ja/docs/stdlib/net/quic/packets) — QUIC ワイヤーフォーマット。
- [`core.net.h3.client`](/ja/docs/stdlib/net/http3/) — 上位に構築された HTTP/3 リクエスト／レスポンス API。
