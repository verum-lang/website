---
title: QUIC 客户端
description: 构建 QUIC 客户端通告并编码其传输参数。
locale: "zh"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/zh/docs/cookbook/quic-client"
---

# QUIC 客户端 {#quic-client}

`QuicClientOptions.default()` 构造客户端的 TLS 1.3 协商提案与 QUIC 传输参数。默认信任库为空（`TrustStore.empty()`）。使用 `QuicClientOptions.with_system_trust()` 请求系统信任锚点，使用 `with_alpn(protocols)`（`List<List<Byte>>`）设置要提供的字节编码应用协议列表。

## 编码客户端通告 {#encode-the-client-advertisement}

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

编码后的通告占用 53 字节。它向对端授予 1 MiB 的连接接收窗口以及每条流 256 KiB 的接收窗口，初始流配额为 100 条双向流与 100 条单向流，空闲超时为 30 秒，活动连接 ID 上限为 2。

## 建立连接 {#connecting}

`QuicClient.connect(authority, opts).await` 会拆分 `authority`（`"host:port"`，省略端口时默认 443）并通过 `core.net.dns.resolve_async` 解析。解析失败会返回 `QuicClientError.Resolve`。解析完成后，高层门面会返回 `QuicClientError.Handshake`，因为底层 UDP/TLS 客户端握手传输尚不可用。在建立协商连接并获得对端流控额度之前，打开流（`open_bidi_stream`、`open_uni_stream`）、发送数据报（`send_datagram`）与关闭连接（`close`）均返回 `QuicClientError.Closed`。

## 可观测性 {#observability}

将应用采集到的观测值记录在 `QuicStats` 快照中。计数器保存观察到的累计总数，仪表值保存诸如平滑 RTT（微秒）与拥塞窗口（字节）之类的单次测量值。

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

渲染出的指标样本携带连接标签 `conn="conn-1"`。

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) —— 模块参考与精化契约矩阵。
- [数据包](/zh/docs/stdlib/net/quic/packets) —— QUIC 线协议格式。
- [`core.net.h3.client`](/zh/docs/stdlib/net/http3/) —— 构建在其上的 HTTP/3 请求/响应 API。
