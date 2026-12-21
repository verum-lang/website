---
title: QUIC 服务器
description: 编码 QUIC 服务器传输参数并检查监听器 API。
locale: "zh"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/zh/docs/cookbook/quic-server"
---

# QUIC 服务器 {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` 接受叶子证书在前的 DER 证书链（`List<List<Byte>>`）与一个 `Heap<dyn CertSigner>`。实现 `core.net.tls13.handshake.server_sm` 中的 `CertSigner` 协议以选择 TLS 签名方案（`scheme(&self) -> SignatureScheme`）并对 `CertificateVerify` 输入签名（`sign(&self, scheme, signed_input)`）。读取通告的传输参数不会调用签名密钥。若想在不提供凭据的情况下检查服务器通告，可使用 `TransportParams.server_defaults()`。

对于 PEM 证书链，`core.security.x509.credential` 中的 `Certificate.from_pem_chain` 会保持证书块的顺序。

## 服务器通告 {#server-advertisement}

`opts.transport_params()` 借用传输参数并传给 `core.net.quic.transport_params.encode`。服务器向对端授予 10 MiB 连接接收窗口与每条流 1 MiB 接收窗口，通告双向与单向各 128 条流、30 秒空闲超时以及 4 个活动连接 ID 的上限。使用 `opts.with_alpn(protocols)`（`List<List<Byte>>`）设置服务器的 ALPN 偏好。

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

编码后的默认服务器通告占用 53 字节。

## 监听 {#listening}

`QuicServer.bind(addr, opts).await` 通过 `SocketAddr.from_text` 解析 `addr`。地址解析失败或 UDP 监听传输不可用时，高层门面会返回 `QuicServerError.Bind`。未绑定监听器时，`accept().await` 返回 `QuicServerError.Closed`，而 `accept_loop(handler)` 会持续调用 `accept()` 直至收到 `QuicServerError.Closed`。已绑定的监听传输和已完成的 TLS 握手是接受连接及其流的前提条件。

## 可观测性 {#observability}

在采集指标的组件中维护一个 `EndpointStats`。每条连接关闭时仅合并一次其最终快照，并在活动连接数变化时更新活动连接仪表。

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

将端点快照传给 `core.net.quic.stats_prometheus` 中的 `render_endpoint`，即可生成用于指标响应的 Prometheus 文本暴露输出。

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) —— 模块参考。
- [传输参数](/zh/docs/stdlib/net/quic/transport-params) —— 服务器在 `EncryptedExtensions` 中通告的内容。
- [TLS 1.3 握手](/zh/docs/stdlib/net/tls/handshake) —— 驱动每次握手的服务器类型状态机。
