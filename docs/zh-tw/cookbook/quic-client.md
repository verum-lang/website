---
title: "QUIC 用戶端"
description: "建構 QUIC 用戶端通告並編碼其傳輸參數。"
locale: "zh-tw"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/zh-tw/docs/cookbook/quic-client"
---

# QUIC 用戶端 {#quic-client}

`QuicClientOptions.default()` 會建構用戶端的 TLS 1.3 提議（offer）與 QUIC 傳輸參數。預設的信任存放區為空（`TrustStore.empty()`）。使用 `QuicClientOptions.with_system_trust()` 可請求系統信任錨點，而 `with_alpn(protocols)`（`List<List<Byte>>`）則用於設定要提供的線路編碼（wire-encoded）應用層協定。

## 編碼用戶端通告 {#encode-the-client-advertisement}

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

編碼後的通告佔用 53 個位元組。它會授與對端 1 MiB 的連線接收視窗，以及每條串流 256 KiB 的接收視窗。初始串流數限制為 100 條雙向串流與 100 條單向串流，閒置逾時為 30 秒，且啟用連線 ID 上限為 2 個。

## 建立連線 {#connecting}

`QuicClient.connect(authority, opts).await` 會拆解 `authority`（`"host:port"`，省略時預設為 443 埠），並透過 `core.net.dns.resolve_async` 進行解析。解析錯誤會產生 `QuicClientError.Resolve`。解析完成後，高階介面目前會回報 `QuicClientError.Handshake`，因為 UDP/TLS 用戶端交握傳輸層尚不可用。在建立協商後的連線並取得對端的流量控制額度之前，開啟串流（`open_bidi_stream`、`open_uni_stream`）、傳送資料報（`send_datagram`）與關閉連線（`close`）皆會回傳 `QuicClientError.Closed`。

## 可觀測性 {#observability}

將應用程式收集到的量測資料記錄於 `QuicStats` 快照中。計數器（counter）保存已觀測到的累積總量，而量表（gauge）則保存個別量測值，例如以微秒為單位的平滑 RTT（smoothed RTT）以及以位元組為單位的壅塞視窗（congestion window）。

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

轉譯出的樣本會帶有連線標籤 `conn="conn-1"`。

## 延伸閱讀 {#see-also}

- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — 模組參考手冊與精化契約矩陣。
- [封包格式](/zh-tw/docs/stdlib/net/quic/packets) — QUIC 線路格式。
- [`core.net.h3.client`](/zh-tw/docs/stdlib/net/http3/) — 建構於其上的 HTTP/3 請求／回應 API。
