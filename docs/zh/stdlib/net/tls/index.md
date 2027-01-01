---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "纯 Verum 实现的 RFC 8446、RFC 8449 与 RFC 8879，具有类型化握手阶段、线性 HKDF 密钥编排以及纯 Verum X25519/Ed25519 原语。"
status: partial
status_detail: "码点子模块（alert、cipher_suite、named_group、sig_scheme、version）在解释器下已稳定（stable）；伞形 tls13、cert_compress、error、handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}、keyschedule.{derive_secret, hkdf_label, schedule}、record.{aead, content_type, fragment, plaintext} 与 session.state 测试套件具备解释器部分覆盖（partial）；原生 AOT 对等性需要单独验证。"
locale: "zh"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/zh/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` 是 Verum 的纯 Verum TLS 1.3 协议引擎（位于 `core/rings.toml` 的 **Ring 5 — domain**）。它无需外部 C TLS 库即可支撑高层的 [`core.net.tls`](/zh/docs/stdlib/net#tls-transport) 流门面（`TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor` 以及支持 `SSL_CERT_FILE` 和平台 CA 证书包加载的 `SystemCerts`）。

## 选择 TLS 1.3 层级 {#choosing-a-tls13-layer}

| 需求 | 模块 | 主要类型与入口点 |
| --- | --- | --- |
| 带系统根 CA 的高层 TLS 客户端/服务端套接字 | [`core.net.tls`](/zh/docs/stdlib/net#tls-transport) | `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`、`SystemCerts` |
| 类型化的无 I/O（sans-I/O）客户端/服务端会话（`Handshaking` → `Established` → `Closed`） | `core.net.tls13.session` | `TlsClient<Phase>`、`TlsServer<Phase>`、`Progress`、`ServerProgress` |
| 直接访问 RFC 8446 握手状态机、扩展与 SNI 路由 | `core.net.tls13.handshake` | `ClientSm`、`ServerSm`、`Tls13ClientConfig`、`ServerConfig`、`ExactMatchResolver` |
| 线性 HKDF 密钥编排与交互记录哈希 | `core.net.tls13.keyschedule` | `EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`、`TrafficKeys` |
| 记录保护、成帧与密码套件/命名组/签名协商 | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`、`TlsPlaintext`、`CipherSuite`、`NamedGroup`、`SignatureScheme` |
| 0-RTT 早期数据、会话票据与防重放保护 | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`、`ClientSession`、`ReplayCache`、`ReplayGuard` |

## 快速开始 {#quick-start}

无需打开网络套接字即可协商 TLS 1.3 密码套件并验证 Ed25519 签名能力：

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## 规范对齐 {#specification-alignment}

| 规范 | 标题 | 范围 |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | 记录层、握手状态机、HKDF 密钥编排、0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | 线协议级追踪对齐 |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `record_size_limit` 扩展 |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | 可扩展性 GREASE 辅助函数 |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | `compress_certificate` 扩展与压缩证书消息 |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | 密钥编排派生原语 |

Verum 中的 TLS 1.3 强调两项结构性特性：

1. **类型化会话与握手阶段** —— `TlsClient<Phase>` 与 `TlsServer<Phase>` 在类型级别携带其生命周期阶段（`Handshaking`、`Established`、`Closed`），而 `ClientSm` / `ServerSm` 将每个 RFC 8446 握手步骤编码为显式的状态变体。
2. **分阶段密钥编排与单调交互记录** —— `EarlySecret`、`HandshakeSecret`、`MasterSecret` 与 `TrafficSecret` 是各自消费 `Transcript` 快照的独立类型，从而防止跨阶段的密钥误用。

## 模块地图 {#module-map}

| 关注点 | 模块 | 核心类型与函数 |
| --- | --- | --- |
| 记录层 | `core.net.tls13.record` | `AeadState`、`ContentType`、`TlsPlaintext`、`Tls13RecordError`、`HandshakeReassembler`、`seal_all` |
| 密钥编排 | `core.net.tls13.keyschedule` | `SecretBytes`、`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`、`TrafficKeys` |
| 握手状态机 | `core.net.tls13.handshake` | `ClientSm`、`ServerSm`、`ClientConfig`（`client_sm.Tls13ClientConfig` 的别名）、`ServerConfig`、`Transcript`、`HandshakeMessage` |
| 类型化会话 | `core.net.tls13.session` | `TlsClient<Phase>`、`TlsServer<Phase>`、`Handshaking`、`Established`、`Closed`、`Progress`、`ServerProgress` |
| 密码套件 | `core.net.tls13.cipher_suite` | `CipherSuite`、`AeadKind`、`HashKind`、`select_server_suite` |
| 命名组 | `core.net.tls13.named_group` | `NamedGroup`（`X25519`、`Secp256r1`、`Secp384r1`、`Secp521r1`、`X448`、`Ffdhe2048`……） |
| 签名方案 | `core.net.tls13.sig_scheme` | `SignatureScheme`、`default_offer_list`、`is_valid_for_certificate_verify` |
| 扩展 | `core.net.tls13.handshake.extension` | `Extension`、`ExtensionContext`、SNI、ALPN、KeyShare、EarlyData、PostHandshakeAuthExt、QUIC TP |
| 告警与错误 | `core.net.tls13.{alert, error}` | `AlertRecord`、`AlertLevel`、`AlertDescription`、`TlsError` |
| 0-RTT 与会话恢复 | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`、`PskIdentity`、`OfferedPsks`、`ClientSession`、`ResumedSession`、`issue_post_handshake_ticket` |
| 防重放 | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`、`ReplayConfig`、`ReplayStats`、`ReplayGuard`、`NoReplayGuard` |
| SNI 路由 | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`、`ServerIdentity`、`ExactMatchResolver`、`SniResolveError` |
| 证书压缩 | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`、`CompressCertificate`、`CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` 与 RFC 8701 码点辅助函数 |

## 类型化会话流程 {#typed-session-flow}

使用应用的 `TrustStore`、用于 `ClientHello.random` 的新鲜 32 字节 CSPRNG 值以及提供的命名组、密码套件、签名方案和 ALPN 协议来构建客户端配置：

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` 启动握手并返回 `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>`，其中携带出站的 `ClientHello` 握手字节。将每条已解码的对端握手消息喂给 `progress(self, &inbound) -> Result<Progress, TlsError>`（消费当前句柄）。在 `Progress.Continue` 或 `Progress.Done` 内部返回的会话上调用 `take_pending()` 以一次性排空排队中的出站握手字节；客户端的最后一轮消息携带 `Finished`，记录层会在发送应用数据之前使用客户端握手流量密钥对其加以保护（[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)）。

已建立的 `TlsClient<Established>` 或 `TlsServer<Established>` 暴露 `write(&mut self, data: &[Byte])` 与 `recv(&mut self, wire: &[Byte])`。`TlsServer<Closed>.connected_summary()` 在已关闭服务器的生命周期内借用协商摘要。X25519 密钥交换与 Ed25519 签名/验证（`core.security.ecc.ed25519`）均以纯 Verum 运行，不依赖外部 C 密码学库。

## 密钥编排（RFC 8446 §7.1） {#key-schedule-rfc-8446-7-1}

密钥编排是一条线性 HKDF 链，每个阶段都有独立的类型，从而在编译期拒绝跨阶段的密钥混淆：

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`、`HandshakeSecret`、`MasterSecret` 与 `TrafficSecret` 位于 `core.net.tls13.keyschedule.schedule`，同时支持 `HashKind.Sha256` 与 `HashKind.Sha384`。

## 协议不变量 {#protocol-invariants}

模块架构在类型与编解码器中强制执行以下核心 RFC 8446 不变量：

| 不变量 | 强制执行位置 |
| --- | --- |
| 每个方向的 AEAD 序列计数器单调递增，并在 `UInt64` 溢出时失效关闭 | `core.net.tls13.record.aead`（`AeadState`） |
| 每条记录的 AEAD Nonce 等于静态 12 字节 IV 与大端 64 位序列计数器的异或（§5.3） | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` 互异且非空；`CertificateVerify` 拒绝 SHA-1 与 RSA PKCS#1 v1.5 | `core.net.tls13.sig_scheme` |
| 每个 `CipherSuite` 清晰映射到其 RFC 8446 `(AeadKind, HashKind)` 对 | `core.net.tls13.cipher_suite` |
| `Transcript` 单调扩展，并在遇到 HelloRetryRequest 时通过合成的 `message_hash` 重新播种（§4.4.1） | `core.net.tls13.handshake.transcript` |
| 降级哨兵（`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`）中止被降级的握手（§4.1.3） | `core.net.tls13.version` 与 `client_sm` |
| 轮转双桶布隆过滤器 `ReplayCache` 通过宽限重叠覆盖整个新鲜度窗口（§8.2） | `core.net.tls13.handshake.zero_rtt_antireplay` |
| 针对 `Finished` 与 PSK 绑定器（binder）的恒定时间 MAC 验证 | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="密钥缓冲区处理"}
`SecretBytes` 将 `List<Byte>` 包装为类型化的密钥载体；编译器尚未在 drop 时自动生成清零代码，因此有严格内存擦除要求的调用方应在丢弃前显式覆写敏感缓冲区。
:::

## 0-RTT 与会话恢复 {#0-rtt-and-session-resumption}

在收到客户端的 `Finished` 之后，服务端可以通过 `core.net.tls13.handshake.ticket_issuer` 签发一条或多条 `NewSessionTicket` 消息。在已建立的客户端上，`recv` 通过 `last_post_handshake()` 暴露最新的握手后事件。当它返回 `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))` 时，请在接收下一条握手后消息或调用 `close()`（它会转换到 `TlsClient<Closed>`，此时不再暴露 `last_post_handshake()`）之前接管该票据的所有权。

`TlsClient.new(config)` 总是启动一次全新的 1-RTT 握手；目前尚未在 `TlsClient` 上暴露用于出示已保存票据并发送早期应用数据的恢复客户端构造函数。服务端 PSK 验证（`core.net.tls13.handshake.resume_verify.verify_offered_psks`）与 0-RTT 防重放（`ReplayCache` 轮转布隆过滤器与单次使用票据追踪）作为 sans-I/O 组件可用。

## 握手后认证与 kTLS 卸载 {#post-handshake-authentication-ktls-offload}

- **握手后认证（RFC 8446 §4.6.2）**：`core.net.tls13.handshake.extension` 建模了 `Extension.PostHandshakeAuthExt` 线协议扩展（ID 49），而 `core.net.tls13.handshake.messages` 编解码 `CertificateRequest`（类型 13）。自动化的握手后客户端重新认证尚未接入 `TlsClient`/`TlsServer`。
- **内核 TLS（kTLS）卸载**：kTLS 暴露在流封装器 [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/zh/docs/stdlib/net#tls-transport) 上，而非 `core.net.tls13.record` 内部。一旦 Linux 套接字上的 TLS 1.3 握手完成，`enable_ktls` 会将协商好的流量密钥安装到内核套接字上，使后续读写将 AEAD 卸载给内核，同时在 Verum 中保留握手、密钥更新与告警逻辑。

## 深入阅读页面 {#deep-dive-pages}

- [握手状态机（RFC 8446 §4）](/zh/docs/stdlib/net/tls/handshake) — `ClientSm` / `ServerSm` 状态推进、握手消息、交互记录折叠、HRR 重新播种、`Finished` MAC、`CertificateVerify` 以及恢复票据验证。
- [扩展（RFC 8446 §4.2）](/zh/docs/stdlib/net/tls/extensions) — 包含线协议布局、载体上下文、GREASE、PSK、早期数据与 QUIC 传输参数的扩展目录。
- [密钥编排（RFC 8446 §7）](/zh/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`、`Derive-Secret`、早期/握手/主密钥派生、流量密钥以及 `KeyUpdate` 轮换。
- [记录层（RFC 8446 §5）](/zh/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`、内层明文填充、`AeadState` 封装/解封、Nonce 构造以及 `HandshakeReassembler`。

## 状态 {#status}

| 子模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `core.net.tls13`（伞形根模块） | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` 与 `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## 另见 {#see-also}

- [`core.net.tls`](/zh/docs/stdlib/net#tls-transport) — 高层 `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor` 与 `enable_ktls`。
- [`core.net.quic`](/zh/docs/stdlib/net/quic/) — QUIC 在 `CRYPTO` 帧中承载 `core.net.tls13.handshake`。
- [`core.net.h3`](/zh/docs/stdlib/net/http3/) — 基于 ALPN 协商并分层于 QUIC 之上的 HTTP/3。
- [`core.security`](/zh/docs/stdlib/security/overview) — X.509 `TrustStore.verify`、AEAD、椭圆曲线与 HKDF 原语。
