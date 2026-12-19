---
id: "page:/zh/docs/category/stdlib-network"
slug: "/zh/docs/category/stdlib-network"
title: "网络"
description: "网络分类下的 Verum 文档页面索引。"
locale: "zh"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "9b97c191596d51d9"
---

# 网络 {#network}

浏览 **网络** 中的所有指南与参考页面：

- [net](/zh/docs/stdlib/net) — 通过 Verum 网络与平台运行时接口使用 TCP、UDP、HTTP、TLS 与 DNS。
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/zh/docs/stdlib/http2) — 纯 Verum HTTP/2 线协议（帧层、SETTINGS、流有限状态机）与 HPACK 头部压缩（静态/动态表、Huffman、字面量形式）。适用于任何 HTTP/2 客户端、服务器或代理的基础层。
- [QUIC 与 HTTP/3 — 重定向](/zh/docs/stdlib/quic-http3) — 纯 Verum QUIC v1（RFC 所涵盖子集/9002）+ HTTP/3（RFC 9114）+ QPACK（RFC 9204）协议栈现已归入独立章节。
- [TLS 1.3](/zh/docs/stdlib/net/tls)
- [QUIC](/zh/docs/stdlib/net/quic)
- [HTTP/3](/zh/docs/stdlib/net/http3)
- [Weft（服务器框架）](/zh/docs/stdlib/net/weft/overview)
- [core.net.proxy — L7 反向代理工具包](/zh/docs/stdlib/proxy) — 上游连接池、主动健康检查、负载均衡器（轮询、随机、加权最少连接）、Hystrix 风格熔断器、带预算的重试层以及令牌桶/漏桶/滑动窗口限流器。API 网关与服务网格数据平面的构建模块。
- [core.protobuf — Protocol Buffers 线格式编解码器](/zh/docs/stdlib/protobuf) — 面向标准 Protocol Buffers 线格式（Google 的 google.protobuf）的底层编码器/解码器。支持标签/变长整数/定长/长度分隔编码，配有流式 Cursor 读取器与零拷贝视图辅助工具。
- [core.compress — 压缩编解码器](/zh/docs/stdlib/compress) — Gzip、原始 DEFLATE、zlib、LZ4、Brotli 与 Zstd 压缩、有界解码及编解码器选择。
- [encoding](/zh/docs/stdlib/encoding) — 数据编码与序列化（JSON、CBOR、MessagePack、Base64/所涵盖子集、hex、PEM、JCS、JSON Pointer、varint、DER）
- [signal](/zh/docs/stdlib/signal) — 在 Linux 与 macOS 上订阅进程信号
- [mesh](/zh/docs/stdlib/mesh) — 服务网格集成（Envoy xDS、Kubernetes Gateway API）
