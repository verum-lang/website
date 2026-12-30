---
sidebar_position: 2
title: "TLS 1.3 握手（RFC 8446 §4）"
description: "类型化状态的客户端与服务端握手状态机、消息布局、交互记录（transcript）折叠以及会话票据验证。"
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} 与伞形 tls13 测试套件在解释器下通过；core-tests/net/tls13/handshake/client_sm 仍处于未验证（unverified）状态，原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/zh/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 握手 —— RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` 定义了 TLS 1.3 握手的消息、编解码器、交互记录哈希（transcript hash）以及客户端/服务端状态机。客户端通过 `ClientSm.on_handshake` 消费每条已解码的握手消息，并返回下一个状态与 `StepOutput`（或一个 `TlsError`）。

## 快速开始 {#quick-start}

构造并校验一个用于会话恢复的 TLS 1.3 预共享密钥（PSK）标识条目：

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## 类型化状态机 {#typed-state-machine}

`ClientSm` 的每个分支都精确持有下一条合法握手消息所需的状态：

```verum
// 每个分支都带有 `Sm` 后缀，避免和类型的变体分支
// 与底层状态记录类型发生命名冲突。
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` 从 `LocalDhePool` 获取临时密钥对。需要自定义密钥生成的应用可将 `&mut dyn DhePool` 传给 `start_with_key_pool`。`DheKeyPair.from_x25519_secret` 根据调用方提供的全新私钥派生对应的公钥部分。
- `ServerConfig.new` 接收叶子优先（leaf-first）的 DER 证书链、`Heap<dyn CertSigner>`、`Heap<dyn DhePool>`、接受的 `NamedGroup` 列表、ALPN 偏好列表以及 `CipherSuite` 列表。每次握手都会生成全新的 `ServerHello.random`，并向所配置的池请求各自的临时密钥对。
- `ServerSm` 消费 `ClientHello`，发射服务端飞行报文（`ServerHello`、`EncryptedExtensions`、`Certificate`、`CertificateVerify`、`Finished`），并在验证客户端的 `Finished` 后转换至已连接会话。

:::note{title="动态 CertSigner 句柄的解释器说明"}
解释器当前在释放指向动态实现的 `CertSigner` 的最后一个拥有所有权句柄时会报告错误。
:::

## 握手消息表 {#handshake-message-table}

| 类型码 | 消息 | 模块 | RFC 8446 章节 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash`（合成 HRR 摘要） | `handshake.transcript` | §4.4.1 |

每条握手消息都采用统一的 4 字节包装头：

```text
[msg_type u8] [length u24] [body ...]
```

长度前缀辅助函数（`handshake.codec` 中的 `vec_u8`、`vec_u16`、`vec_u24`）会在输出缓冲区中预留前缀空间，并在同步写入闭包返回后回填长度；若消息体超过前缀位宽则会返回 `CodecError.Overflow`，而失败的写入器会将已写入的字节留在缓冲区中。

### PSK 提议与 SNI 解析 {#psk-offers-and-sni-resolution}

- **PSK 提议（`handshake.psk`）**：通过 `PskIdentity.new(identity, age)`（1–65,535 字节）构造每个身份标识，并使用 `OfferedPsks.new(identities, binders)` 组装提议。`encode_binders` 为每个 32–255 字节的 binder 输出 1 字节长度前缀。空提议、短于 32 字节的 binder 或数量不匹配均会以 `CodecError.InvalidValue` 失败。
- **SNI 解析（`handshake.sni_resolver`）**：通过 `with_exact(host, identity)`、`with_wildcard(pattern, identity)`（模式必须以 `*.` 开头）与 `with_default(identity)` 配置 `ExactMatchResolver`，并通过 `ServerIdentity.new(chain, signer)` 将叶子优先证书链与签名器配对。精确主机名优先于单标签通配符，后者优先于默认配置；未匹配或缺失名称将返回 `SniResolveError.NoMatch` 或 `SniResolveError.NoSniProvided`。

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // 中间盒兼容性（TLS 1.2）
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

由 `ClientSm` 填充并在 `ServerHello` 上验证的中间盒兼容性要求（`encode_client_hello` 按所提供的内容原样写入字段）：

- `legacy_version` 始终为 `0x0303`；TLS 1.3（`0x0304`）在 `supported_versions` 扩展中协商。
- `legacy_compression_methods` 始终为 `[0x00]`。
- `legacy_session_id` 由服务端在 `legacy_session_id_echo` 中原样回显。

## `ServerHello`、`HelloRetryRequest` 与降级哨兵 {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` 与 `HelloRetryRequest` 共用同一线格式布局。服务端通过将 `ServerHello.random` 设置为 `"HelloRetryRequest"` 的固定 32 字节 SHA-256 摘要（RFC 8446 §4.1.3）来发出重试信号：

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

使用 `is_hello_retry_request(&server_hello)` 来区分 HRR 与常规 `ServerHello`。

根据 RFC 8446 §4.1.3，支持 TLS 1.3 的服务端在协商 TLS 1.2 或 1.1 时会在 `ServerHello.random` 末尾放置一个 8 字节的哨兵：

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` 检测到任一哨兵即会以 `TlsError.ProtocolVersion` 中止握手。

## 交互记录哈希 (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` 从 `ClientHello1` 起累积每一个握手消息字节。`Transcript.snapshot()` 返回一个拥有所有权的 `List<Byte>`（`HashKind.Sha256` 为 32 字节，`HashKind.Sha384` 为 48 字节），且不会改变正在运行的哈希器状态。收到 `HelloRetryRequest` 时，`Transcript.reseed_for_hrr()` 会用合成的 `message_hash` 帧作为种子重新初始化哈希器：

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished` MAC (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` 是写入方的握手流量密钥（`client_handshake_traffic_secret` 或 `server_handshake_traffic_secret`）。两个状态机均会校验精确摘要长度，并以恒定时间比较 `verify_data`。验证客户端的 `Finished` 之后，`ServerSm` 会与完成输出共享已协商的会话，使得在状态机释放后应用流量密钥依然可用。

## `Certificate` 与 `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

处理服务端 `Certificate` 消息后，`WaitCertVerify.received_certificate()` 借用解析后的叶子证书，`received_chain_der()` 按线缆顺序借用原始 DER 条目。在 `CertificateVerify`、信任链/主机名校验以及 `Finished` 全部成功之前，对端身份认证尚未完成；`StepOutput.is_connected()` 用于报告握手是否已完成。

若要编码服务端证书链，请将叶子优先的 DER 条目传给 `CertificateMessage.server_chain`，它会发射空的请求上下文与空的逐条目扩展。

`CertificateVerify` 对以下内容签名：

```text
64 * 0x20 (ASCII 空格)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

上下文字符串分别为 `"TLS 1.3, server CertificateVerify"`（服务端至客户端）和 `"TLS 1.3, client CertificateVerify"`（客户端至服务端）。根据 RFC 8446 §4.4.3，`CertificateVerify` 禁止使用 SHA-1 和 RSA PKCS#1 v1.5；`SignatureScheme.is_valid_for_certificate_verify()` 强制执行该规则。

## 完整 1-RTT 交互流程 {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [可选 ChangeCipherSpec 中间盒兼容性消息]
-> Finished
-> (应用数据)

<- NewSessionTicket * N
```

## 握手后消息与票据恢复 {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**：通过 `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)` 轮换应用流量密钥。
- **`NewSessionTicket` (§4.6.1)**：`core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` 以无符号 Unix 时间戳（秒）作为最后一个参数，使用新鲜的操作系统熵在加密票据内部认证生命周期、年龄掩码、签发时间与早期数据上限（熵源失败时安全关闭），并以 `IssueError.Ticket(TicketError.MalformedTicket)` 拒绝 `lifetime_seconds > 604_800`（7 天）（生命周期 `0` 禁用恢复）。
- **客户端恢复状态（`handshake.resumption`）**：`client_session_from_nst` 构造记录本地单调接收时间的 `ClientSession`；`offer_identity(now)` 计算不透明身份与混淆后的票据年龄。
- **服务端 PSK 校验（`handshake.resume_verify`）**：`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` 返回 `Result<ResumedSession, ResumeVerifyError>`，暴露 `selected_identity()`（从 0 开始的索引）与 `early_data_limit()`。年龄偏差超过 10 秒时允许 1-RTT 恢复，但将早期数据上限设为零；仅索引为 `0` 的身份可接收早期数据，且服务端仍必须强制执行重放保护（`core.net.tls13.handshake.zero_rtt_antireplay`）。Binder 不匹配将以 `ResumeVerifyError.BinderMismatch` 失败，已过期、未来签发或旧式未认证的票据将被跳过。

## 另请参阅 {#see-also}

- [`core.net.tls13` 概览](/zh/docs/stdlib/net/tls/) — 模块总览与一致性表。
- [扩展（RFC 8446 §4.2）](/zh/docs/stdlib/net/tls/extensions) — 载体上下文与线格式。
- [密钥调度（RFC 8446 §7）](/zh/docs/stdlib/net/tls/keyschedule) — 密钥派生链。
- [记录层（RFC 8446 §5）](/zh/docs/stdlib/net/tls/record-layer) — AEAD 成帧与 `HandshakeReassembler`。
