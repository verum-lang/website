---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "基于纯 Verum 实现的 RFC 8446 + RFC 8449 + RFC 8879，具备类型化握手阶段、精化证明的交互记录以及经 SMT 检查的会话不变量。"
locale: "zh"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "fb7f6e44c9f61070"
slug: "/zh/docs/stdlib/net/tls"
---

# `core.net.tls13` —— TLS 1.3 {#core-net-tls13-tls-1-3}

基于纯 Verum 实现的 TLS 1.3，通过完全类型化、经过精化验证的流水线支撑高层的 [`core.net.tls`](/zh/docs/stdlib/net#tls-transport) 流门面（`TlsStream`、`TlsConfig` 以及支持 `SSL_CERT_FILE` 与平台 CA 证书包加载的 `SystemCerts`）。该模块遵循以下规范：

| 规范 | 标题 | 范围 |
|------|-------|-------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | 记录层、握手、密钥调度、0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | 字节级 KAT 覆盖 |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `max_fragment_length` 扩展 |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | 与 brotli / zstd 压缩的互操作 |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | 密钥调度原语 |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | 被 QUIC 0-RTT 交叉引用 |

Verum 中的 TLS 1.3 设计与单纯镜像线缆格式的实现相比，有两处刻意的设计取向：

1. **类型化握手阶段** —— 会话值将其握手状态作为类型参数携带。从 `Handshaking` 迁移到 `Established` 是一次类型转换，而非运行时检查。
2. **交互记录哈希作为依赖参数** —— 每条握手消息都按其必须追加到的前缀哈希进行索引，因此诸如 Lucky-13 一类的交互记录失配缺陷属于编译期错误，而非运行时协议中止。

## 模块地图 {#module-map}

| 关注点 | 模块 | 核心类型 |
|---------|--------|-----------|
| 记录层 | `core.net.tls13.record` | `RecordAead`、`ContentType`、`ProtectedRecord` |
| 密钥调度 | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`、`HandshakeSecret`、`MasterSecret` |
| 握手驱动 | `core.net.tls13.handshake` | `ClientSm`、`ServerSm`、`HandshakeDriver` |
| 类型化会话 | `core.net.tls13.session` | `TlsClient<Phase>`、`TlsServer<Phase>`、`Progress` |
| 密码套件 | `core.net.tls13.cipher_suite` | `CipherSuite`、`AeadKind`、`HashKind` |
| 命名组 | `core.net.tls13.named_group` | `NamedGroup`、`Curve25519`、`P256`、`P384`、`P521` |
| 签名方案 | `core.net.tls13.sig_scheme` | `SignatureScheme`、`default_offer_list` |
| 扩展 | `core.net.tls13.handshake.extension` | `Extension`、SNI、ALPN、KeyShare、EarlyData、… |
| 告警 | `core.net.tls13.alert` | `Alert`、`AlertLevel`、`AlertDescription` |
| 0-RTT / 会话恢复 | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`、`PskIdentity`、`ClientSession` |
| 握手后认证 | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`、CertificateRequest 触发器 |
| 防重放 | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`、布隆过滤器 + 打击寄存器（strike-register） |
| kTLS 卸载 | `core.net.tls13.record.ktls` | Linux 5.x 内核卸载记录层 |

## 类型化会话流程 {#typed-session-flow}

使用应用信任存储、用于 `ClientHello.random` 的新鲜 32 字节 CSPRNG 值，以及要提供的命名组、密码套件、签名方案和 ALPN 协议来构建客户端配置。

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` 启动握手，并返回处于握手阶段的会话以及其出站 ClientHello 字节。向 `progress` 传入一条已解码的握手消息。在 `Progress.Continue` 或 `Progress.Done` 返回的会话上调用 `take_pending()`。它会一次性转移排队的握手消息。最终的客户端报文群包含 Finished。在发送应用数据之前，记录层必须使用客户端握手流量密钥对该消息进行保护。[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

已建立的客户端或服务端会暴露 `write` 与 `recv`。`TlsServer<Closed>.connected_summary()` 在已关闭服务端的生命周期内借出协商摘要。X25519 密钥共享派生（`verum.x25519.scalar_mult`）与 Ed25519 签名/验签（`core.security.ecc.ed25519`）均无需外部 C 密码库即可执行。

## 密钥调度（RFC 8446 §7.1） {#key-schedule-rfc-8446-7-1}

密钥调度是一条线性 HKDF 链。每次派生都是一个独立函数，从而使错误标注密钥标签（例如从 `server_handshake_secret` 派生 `c hs traffic` 密钥）会在类型系统中被捕获：

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

三个入口点（`early_secret`、`handshake_secret`、`master_secret`）是彼此不同的类型；`derive_secret` 对哈希算法（`Sha256`、`Sha384`）是模块参数化的。

## 精化契约（V1–V9） {#refinement-contracts-v1-v9}

在类型级别编码并由 `verum verify` 解除（discharge）的不变量：

| # | 不变量 | 模块 |
|---|-----------|--------|
| V1 | 记录序列号单调递增（按方向分别统计） | `record` |
| V2 | AEAD nonce = 静态 IV 异或序列号计数器（§5.3） | `record` |
| V3 | `SignatureScheme.default_offer_list()` 元素互异且非空 | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` 与哈希类型匹配（TLS 1.3 元组不变量） | `cipher_suite` |
| V5 | 交互记录哈希单调扩展 | `handshake.transcript` |
| V6 | 允许在 0 个或多个位置出现握手后认证的 CertificateRequest | `handshake.post_handshake_auth` |
| V7 | 防重放 `(psk_id, ClientHello hash)` 窗口永不缩小 | `handshake.zero_rtt_antireplay` |
| V8 | 告警级别（`Warning`/`Fatal`）穷尽告警描述枚举 | `alert` |
| V9 | 密钥更新边界 ≥ 保密性上限 | 与 QUIC `key_update` 共享 |

每个不变量在 `vcs/specs/L2-standard/net/tls13/` 下都有对应的定理文件。这些证明依赖于将 HKDF 按照其 RFC 5869 规范进行公理化（可通过 `verum audit --framework-axioms` 查看）。

## 0-RTT / 会话恢复 {#0-rtt-resumption}

服务端在收到客户端的 Finished 后可以发送 NewSessionTicket。在已建立连接的客户端上，`recv` 会通过 `last_post_handshake()` 使最新的握手后事件可用。当该事件为 `NewSession(ticket)` 时，调用方拥有该票据。请在通过 `recv` 处理下一条握手后消息或关闭会话之前取走它。`close` 会清除此事件。[RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` 启动一次全新握手。呈递已保存的票据并发送早期应用数据需要一个恢复会话客户端构造函数，当前公开 API 未提供该函数。

服务端必须强制实施防重放保护。按照 RFC 8446 §8，`zero_rtt_antireplay` 提供两种策略 —— 一次性票据（首次使用即销毁）和基于 `(psk_id, ClientHello-hash)` 的布隆过滤器去重。

## 握手后认证（RFC 8446 §4.6.2） {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` 允许服务端在握手完成后的任意时刻生成 `CertificateRequest`。类型化会话携带一个幽灵类型参数（phantom parameter）`HasClientAuth`，一旦客户端发送其握手后 `Certificate` 消息，该参数便会翻转，从而使应用层能够在精化类型上下文中断言 `client.is_authenticated()`。

## kTLS 卸载 {#ktls-offload}

`core.net.tls13.record.ktls` 暴露了一个 Linux 5.x 内核卸载记录层：握手完成后，`TlsClient<Established>` 可以通过 `setsockopt(TLS_TX)` / `setsockopt(TLS_RX)` 将其流量密钥移交给内核。随后的 `write`/`read` 便直接走普通的 `TcpStream` I/O —— 由内核执行 AEAD 加解密。这在数据平面省去了一次拷贝，同时不会削弱 TLS 1.3 状态机保证（握手、密钥更新、告警和握手后认证仍全部保留在 Verum 中）。

## 测试 {#testing}

- 字节级 RFC 8448 轨迹：
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr`（§3、§4、§5、§6、§7）。
- 告警测试在两个告警级别下覆盖每一种告警描述。
- 防重放缓存单元测试模拟了 10⁶ 条目的布隆过滤器，并验证了误报率。

## 深入阅读页面 {#deep-dive-pages}

- [握手状态机（RFC 8446 §4）](/zh/docs/stdlib/net/tls/handshake) —— 类型化状态的客户端 / 服务端推进、全部 10 种握手消息、交互记录哈希折叠 + HRR 重播种、Finished MAC、CertificateVerify 上下文。
- [扩展（RFC 8446 §4.2）](/zh/docs/stdlib/net/tls/extensions) —— 附带线缆布局的完整目录：SNI、ALPN、key_share、supported_versions、PSK、early_data、signature_algorithms(_cert)、cookie、status_request、record_size_limit、quic_transport_parameters。
- [密钥调度（RFC 8446 §7）](/zh/docs/stdlib/net/tls/keyschedule) —— HKDF-Expand-Label、Derive-Secret、early → handshake → master 链，以及 V1/V2 定理。
- [记录层（RFC 8446 §5）](/zh/docs/stdlib/net/tls/record-layer) —— TLSPlaintext 外层头部、TLSInnerPlaintext、AEAD 密封/解封、nonce 构造，以及 V8 单调性。

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) —— QUIC 通过 CRYPTO 帧消费 `tls13.handshake`；复用了 `session` 接口。
- [`core.net.h3`](/zh/docs/stdlib/net/http3/) —— 基于 ALPN 协商的 HTTP/3 运行于其上。
- [`core.security`](/zh/docs/stdlib/security/overview) —— 证书链校验（`TrustStore.verify(...)`）以及密钥调度所消费的密码 / AEAD / KDF 原语。

## 状态 {#status}

完整的握手路径（1-RTT + 0-RTT）+ 会话恢复 + HRR 已就绪。服务端握手后认证已接入；防重放以两种独立策略（布隆过滤器 + 单调时钟）实现。

L2 一致性测试尚未在整个模块上全部通过。已测试的范围请查阅各模块审计与一致性清单；此处不作全模块通过率断言。

差距**不在** TLS 协议代码本身：各实现模块均可独立通过类型检查，V1 / V2 / V8 定理仍能通过 SMT 层解除，且 RFC 8448 参考向量（`rfc8448_simple_1rtt`、`rfc8448_hrr_appendix_c`、`rfc8448_resumed_appendix_b`）作为独立脚本运行时能计算出正确的中间密钥。

33 处失败集中归因于 QUIC 状态节中所述的相同四个跨 cog 符号解析问题：

1. 从 `mod.vr` 风格的子模块执行 `mount X.{TEXT_CONST}` 不会绑定该常量 —— 影响各握手阶段标签常量（`LABEL_CLIENT_IN`、`LABEL_QUIC_KEY`、`LABEL_FINISHED` 等）。
2. 变体名称的简单名称键控（Variant-name simple-name keying） —— 影响跨 `tls13.extension` 与 `tls13.handshake.messages` 同名的扩展标签构造函数。
3. 过时的类型名称 —— 少数 KAT 文件引用了重命名之前的类型。
4. 调用点处的显式类型实参 —— 影响接收 `T` 并需要调用 `T.from_bytes(...)` 的泛型辅助函数。

当这些编译器问题关闭后，TLS 测试套件在同一测试语料上即可回到 100 % 区间。

安全性审计（密钥比较的恒定时间纪律、密钥字节的 drop 时清零、降级防护、安全 RNG、0-RTT 重放保护、畸形输入健壮性、DoS 攻击面）已单独记录成文，且全部六个跟踪项均已关闭。
