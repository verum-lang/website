---
title: "QUIC クライアント"
description: "QUIC クライアントのアドバタイズメントを構築し、そのトランスポートパラメータをエンコードします。"
locale: "ja"
canonicalId: "cookbook/quic-client"
canonicalSha256: "52bd37e85ba62aa4"
slug: "/ja/docs/cookbook/quic-client"
---

# QUIC クライアント {#quic-client}

`QuicClientOptions.default()` はクライアントの TLS オファーとトランスポートパラメータを構築します。デフォルトのトラストストアは空です。システムのトラストアンカーを要求するには `QuicClientOptions.with_system_trust()` を、提示するアプリケーションプロトコルを設定するには `with_alpn(protocols)` を使用してください。

## クライアントアドバタイズメントをエンコードする {#encode-the-client-advertisement}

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

エンコードされたアドバタイズメントは 53 バイトを占有します。ピアに対して 1 MiB の接続受信ウィンドウと、各ストリームあたり 256 KiB を許可します。初期ストリーム数は双方向 100 本、単方向 100 本です。アイドルタイムアウトは 30 秒、アクティブ接続 ID 上限は 2 です。

## 接続する {#connecting}

`QuicClient.connect(authority, opts).await` はオーソリティを名前解決します。名前解決エラーは `QuicClientError.Resolve` を生成します。解決後、UDP/TLS 接続ドライバが利用できないため、ファサードは `QuicClientError.Handshake` を報告します。ストリームを開いたりデータグラムを送信したりするには、ネゴシエート済みの接続とピアのフロー制御クレジットが必要です。

## 可観測性 {#observability}

アプリケーションによって収集された計測値を `QuicStats` スナップショットに記録します。カウンタは観測された累積合計を保持します。ゲージは、マイクロ秒単位の平滑化 RTT やバイト単位の輻輳ウィンドウなどの個別計測値を保持します。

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

レンダリングされたサンプルには接続ラベル `conn="conn-1"` が付与されます。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — モジュールリファレンス + V 定理の証明解消（discharge）マトリックス。
- [パケット](/ja/docs/stdlib/net/quic/packets) — QUIC ワイヤフォーマット。
- [`core.net.h3.client`](/ja/docs/stdlib/net/http3/) — その上に構築された H3 リクエスト／レスポンス API。
