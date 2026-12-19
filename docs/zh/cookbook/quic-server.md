---
title: QUIC 服务器
description: 编码 QUIC 服务器传输参数并检查监听器 API。
locale: "zh"
canonicalId: "cookbook/quic-server"
canonicalSha256: "1a34b14d0fe8715e"
slug: "/zh/docs/cookbook/quic-server"
---

# QUIC 服务器 {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` 接受一个叶证书在前的 DER 证书链和一个 `Heap<dyn CertSigner>`。实现来自 `core.net.tls13.handshake.server_sm` 的签名器协议，以选择 TLS 签名方案并对 CertificateVerify 输入进行签名。读取通告的传输参数不会使用签名密钥。当解释器释放装箱的协议签名器时，可能会报告析构错误。若要在不依赖凭据的情况下独立检查服务器通告，请使用 `TransportParams.server_defaults()`。

对于 PEM 证书链，`core.security.x509.credential` 中的 `Certificate.from_pem_chain` 会保留证书块的原始顺序。

## 服务器通告 {#server-advertisement}

`opts.transport_params()` 会借用这些参数以传递给 `core.net.quic.transport_params.encode`。服务器向其对端授予 10 MiB 的连接接收窗口以及每条流 1 MiB 的接收窗口。它通告每个方向各 128 条流、30 秒的空闲超时以及为 4 的活跃连接 ID 上限。使用 `opts.with_alpn(protocols)` 来设置服务器的 ALPN 偏好列表。

## 监听 {#listening}

`QuicServer.bind(addr, opts).await` 会解析监听地址。当地址解析失败或底层 UDP 监听传输不可用时，外观接口（facade）会返回 `QuicServerError.Bind`。成功的监听器与完成的 TLS 握手是接收连接及其流的前提条件。

## 可观测性 {#observability}

在负责汇总指标的组件中维护一个 `EndpointStats`。在每条连接关闭时合并一次其最终快照，并在活跃连接数变化时更新活跃连接仪表盘（gauge）。

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

将端点快照传给 `core.net.quic.stats_prometheus` 中的 `render_endpoint`，即可生成用于指标响应的文本。

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) —— 模块参考。
- [传输参数](/zh/docs/stdlib/net/quic/transport-params) ——
  在服务器的 EncryptedExtensions 中通告的内容。
- [TLS 1.3 握手](/zh/docs/stdlib/net/tls/handshake) —— 驱动每次握手的服务器类型状态机。
