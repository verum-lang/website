---
title: QUIC 客户端
description: 构建 QUIC 客户端通告并编码其传输参数。
locale: "zh"
canonicalId: "cookbook/quic-client"
canonicalSha256: "52bd37e85ba62aa4"
slug: "/zh/docs/cookbook/quic-client"
---

# QUIC 客户端 {#quic-client}

`QuicClientOptions.default()` 用于构造客户端的 TLS 提议与传输参数。默认的信任库为空。使用 `QuicClientOptions.with_system_trust()` 请求系统信任锚，并使用 `with_alpn(protocols)` 设置要提议的应用层协议。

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

编码后的通告占用 53 字节。它向对端授予 1 MiB 的连接接收窗口以及每条流 256 KiB 的接收窗口。初始流数量为 100 条双向流和 100 条单向流。空闲超时时间为 30 秒，活跃连接 ID 上限为 2。

## 建立连接 {#connecting}

`QuicClient.connect(authority, opts).await` 会解析目标权威名称（authority）。解析错误会产生 `QuicClientError.Resolve`。解析完成后，外观接口（facade）会报告 `QuicClientError.Handshake`，因为当前 UDP/TLS 连接驱动尚不可用。打开流和发送数据报需要已协商的连接以及对端的流控信用额度。

## 可观测性 {#observability}

将应用程序采集的指标记录到 `QuicStats` 快照中。计数器（counter）保存观测到的累计总值；仪表盘（gauge）保存单次测量值，例如以微秒为单位的平滑 RTT 和以字节为单位的拥塞窗口。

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

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) —— 模块参考 + V-定理消解矩阵。
- [数据包](/zh/docs/stdlib/net/quic/packets) —— QUIC 线缆格式。
- [`core.net.h3.client`](/zh/docs/stdlib/net/http3/) —— 构建在其之上的 H3 请求/响应 API。
