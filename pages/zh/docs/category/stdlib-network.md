---
id: "page:/zh/docs/category/stdlib-network"
slug: "/zh/docs/category/stdlib-network"
title: "网络与服务网格"
description: "“网络与服务网格”分类下的 Verum 文档页面索引。"
locale: "zh"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# 网络与服务网格 {#network-service-mesh}

浏览**网络与服务网格**中的所有指南与参考页面：

- [net](/zh/docs/stdlib/net) — 通过 Verum 网络与平台运行时接口实现 TCP、UDP、HTTP、TLS 与 DNS。
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/zh/docs/stdlib/http2) — 纯 Verum 实现的 HTTP/2 线协议（帧层、SETTINGS、流状态机）与 HPACK 标头压缩（静态/动态表、Huffman 编码、字面量形式）。适用于任何 HTTP/2 客户端、服务端或代理的基础设施。
- [TLS 1.3](/zh/docs/stdlib/net/tls)
- [QUIC](/zh/docs/stdlib/net/quic)
- [HTTP/3](/zh/docs/stdlib/net/http3)
- [Weft（服务端框架）](/zh/docs/stdlib/net/weft/overview)
- [core.net.proxy — L7 反向代理工具集](/zh/docs/stdlib/proxy) — 上游连接池、主动健康检查、负载均衡器（轮询、随机、加权最少连接）、Hystrix 风格熔断器、带预算的重试层，以及令牌桶/漏桶/滑动窗口限流器。用于构建 API 网关与服务网格数据平面的基础组件。
- [mesh](/zh/docs/stdlib/mesh) — 服务网格集成（Envoy xDS、Kubernetes Gateway API）
