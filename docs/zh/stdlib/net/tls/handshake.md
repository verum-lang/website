---
sidebar_position: 2
title: "TLS 1.3 握手（RFC 8446 §4）"
description: "类型化状态的客户端与服务端握手状态机、消息布局以及交互记录（transcript）折叠。"
locale: "zh"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/zh/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 握手 —— RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` 定义了 TLS 1.3 握手的消息与状态。客户端通过 `ClientSm.on_handshake` 消费每条已解码的握手消息，并返回下一个状态或一个 TLS 错误。

## 类型化状态机 {#typed-state-machine}

客户端状态携带下一条消息所需的数据。

```verum
// 每个分支都带有 `Sm` 后缀 —— 裸名称是状态记录类型，
// 和类型的变体分支不得与其冲突。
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

`ClientSm.start()` 从 `LocalDhePool` 获取临时密钥对。拥有自有临时密钥源的应用程序可以将一个 `DhePool` 传递给 `start_with_key_pool`。`DheKeyPair.from_x25519_secret` 从调用方提供的新鲜私钥派生出公钥部分。客户端发送每个公钥共享，并为 ServerHello 保留匹配的私钥部分。在选中 X25519 时，QUIC 客户端可以发出包含 TLS ClientHello、其 32 字节随机数以及 32 字节 X25519 公钥共享的 Initial 报文群（flight）。该路径在解释器中可从源码和序列化字节码运行。

`ServerConfig.new` 接收一个叶子优先（leaf-first）的 DER 证书链、一个 `Heap<dyn CertSigner>`、一个 `Heap<dyn DhePool>`、可接受的命名组、ALPN 偏好以及密码套件。每次服务端握手都会抽取一个新鲜的 `ServerHello.random`。使用共享策略的连接共用同一个签名器，并向配置好的密钥池请求各自独立的临时密钥对。密钥池上的锁仅覆盖该次请求。

`ServerSm` 等待 ClientHello，生成其响应报文群，并在报告已连接会话之前验证客户端的 Finished。

## 握手消息表 {#handshake-message-table}

| 类型码 | 消息 | 模块 | KAT |
|:---------:|---------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | 同上 | [`server_hello_encode`](#references)、[`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | 同上 | [`new_session_ticket_encode`](#references)、[`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | 同上 | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | 同上 | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | 同上 | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | 同上 | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | 同上 | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | 同上 | [`finished_encode_kat`](#references)、[`finished_mac`](#references) |
| 24 | `KeyUpdate` | 同上 | [`handshake_roundtrip`](#references) |
| 254 | `message_hash`（合成消息，§4.4.1） | 同上 | [`derive_secret_label_bytes`](#references) |

每条消息均采用统一的 4 字节包装进行编码：

```
[msg_type u8] [length u24] [body ...]
```

所有 10 种发出变体的编码 → 解码往返均在 [`handshake_roundtrip`](#references) 中进行了验证。

编码器在输出中预留长度字段，并在主体写入成功后填充它。写入失败的 writer 会保留其已追加的字节。若主体大小超出其前缀所能表示的范围，则返回 `CodecError.Overflow`。公开的 `vec_u8`、`vec_u16` 和 `vec_u24` 函数要求传入同步 writer。

对于 PSK 提供（offer），使用 `PskIdentity.new(identity, age)` 构造每个身份标识，然后将身份标识及其对应的绑定器传递给 `OfferedPsks.new`。这两个构造函数均返回 `Result<..., CodecError>`。一个身份标识包含 1–65,535 字节。`encode_binders` 为每个 32–255 字节的绑定器写入 1 字节的长度。空 offer、短于 32 字节的绑定器或身份标识与绑定器数量不一致的 offer 均会以 `CodecError.InvalidValue` 拒绝。

可通过 `with_exact(host, identity)`、`with_wildcard(pattern, identity)` 和 `with_default(identity)` 配置来自 `core.net.tls13.handshake.sni_resolver` 的 `ExactMatchResolver`。每个方法都返回配置后的解析器；通配符模式必须以 `*.` 开头，否则 `with_wildcard` 会保持解析器不变。`ServerIdentity.new(chain, signer)` 将叶子优先的证书链与签名后端保存在一起。精确主机名优先于通配符，而通配符匹配单个非空标签。默认项覆盖未匹配或缺失名称的情况。既无匹配项也无默认项的解析器会返回 `SniResolveError.NoMatch` 或 `SniResolveError.NoSniProvided`。

当前解释器在释放指向动态实现的 `CertSigner` 的最后一个所有权句柄时会报错。

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← 中间盒兼容（TLS 1.2）
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

编码器中内置了应对中间盒穿透的注意事项：

- `legacy_version` 始终为 `0x0303`；真实版本号放在 `supported_versions` 扩展中。
- `legacy_compression_methods` 始终为 `[0x00]`。
- `legacy_session_id` 会由服务端在其 `legacy_session_id_echo` 中回显；典型长度为 32 字节。

## ServerHello 与 HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello 与 HRR 共享相同的线缆形态。服务端通过将 `random` 字段设置为 `"HelloRetryRequest"` 的固定 32 字节 SHA-256 哈希值（RFC 8446 §4.1.3）来指示“请求重试”：

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

客户端检测方式：将收到的随机数与 `HRR_RANDOM` 进行逐字节精确比较。服务端必须发出这一精确值；参见 [`hrr_random_sentinel`](#references)。

## 降级哨兵（§4.1.3） {#downgrade-sentinel-4-1-3}

被迫协商 TLS 1.2 的 TLS 1.3 服务端必须将 `ServerHello.random` 的最后 8 个字节设置为哨兵值：

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

支持 1.3 的客户端若在 TLS 1.2 ServerHello 中检测到任一哨兵，即会以 `TlsError.ProtocolVersion` 中止。参见 [`version_codepoints`](#references)。

## 交互记录哈希（§4.4.1） {#transcript-hash-4-4-1}

单个持续运行的哈希器会累积从 `ClientHello1` 到当前点的所有握手消息字节。`Transcript.snapshot()` 返回一个拥有所有权的 `List<Byte>`（SHA-256 为 32 字节，SHA-384 为 48 字节）。密码套件的 `HashKind` 实现了 `Clone`。克隆选择器可以保留算法，以便在交互记录和密钥调度中使用。调用方可以在交互记录继续接收更多消息的同时保留或修改快照。HelloRetryRequest 会使用一条合成的 `message_hash` 记录重新播种交互记录。

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` 用一个全新哈希器替换当前运行中的哈希器，并馈入 4 字节前缀 + `Hash(CH1)`。参见 [`transcript_surface`](#references)。

## Finished MAC（§4.4.4） {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` 是*写入方*在当前阶段的流量密钥（客户端的 Finished 使用 `client_handshake_traffic_secret`，服务端的 Finished 使用 `server_handshake_traffic_secret`）。Finished 握手消息的主体恰好就是 `verify_data`，除标准的 4 字节握手包装外没有任何额外成帧。

双方握手状态机都会检查 MAC 是否具有协商后的哈希长度，并以恒定时间比较其字节。在收到有效的客户端 Finished 后，服务端状态机与其完成输出将共享协商后的会话。在状态机被释放后，该输出仍保留客户端和服务端的应用流量密钥。

参见 [`finished_mac`](#references) 和 [`finished_encode_kat`](#references)。

## CertificateVerify（§4.4.3） {#certificateverify-4-4-3}

收到服务端 Certificate 消息后，`WaitCertVerify.received_certificate()` 借用已解析的叶子证书，而 `received_chain_der()` 按线缆顺序借用原始 DER 条目。此时对端已经呈递了这些字节。要完成对端身份验证，仍需进行 CertificateVerify、信任链和主机名检查，以及 Finished 验证。`StepOutput.is_connected()` 报告某一步骤是否产生了已建立的连接。

要编码服务端 Certificate 消息，请按预期顺序将 DER 条目传递给 `CertificateMessage.server_chain`。编码器会发出空的请求上下文和空的每条目扩展列表。

签名基于以下内容计算：

```
64 × 0x20（空格填充）
|| context_string
|| 0x00
|| Transcript-Hash(截至并包含 Certificate)
```

上下文字符串：

- `"TLS 1.3, server CertificateVerify"`（服务端 → 客户端）
- `"TLS 1.3, client CertificateVerify"`（客户端 → 服务端，双向 TLS / mTLS）

`CertificateVerify` 消息携带：

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 禁止在 CertificateVerify 中使用 SHA-1 和 PKCS#1 v1.5；只有 RSA-PSS、ECDSA-SHA2 以及 Ed25519/Ed448 方案有资格使用。`SignatureScheme.is_valid_for_certificate_verify()` 对此进行强制约束。

## ClientHello → Finished 往返 {#clienthello-finished-round-trip}

完整的 1-RTT 报文往返（无 HRR，无会话恢复）：

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease extensions]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [others]
← Certificate
← CertificateVerify
← Finished

→ [可选 ChangeCipherSpec 中间盒虚拟记录]
→ Finished
→ (应用数据)

← NewSessionTicket × N   （服务端可延迟发送这些消息）
```

RFC 8448 附录 A 固定了该流程的逐字节精确交互记录 —— 参见 [`rfc8448_simple_1rtt`](#references)。附录 B 涵盖会话恢复 / 0-RTT 变体；附录 C 涵盖 HRR 变体。

## 握手后阶段 {#post-handshake}

- **KeyUpdate（§4.6.3）：** 请求密钥轮换；对端应当以自己的 KeyUpdate 作为响应。双方均通过 `HKDF-Expand-Label(current, "traffic upd", "", len)` 派生下一代流量密钥。V2 定理解除其单调性证明义务（参见 [`v2_key_update_theorem`](#references)）。
- **NewSessionTicket（§4.6.1）：** 服务端签发绑定到主密钥（master secret）的会话恢复材料；可携带 `early_data` 扩展以通告 0-RTT 的 `max_early_data_size`。
- **CertificateRequest（§4.6.2）：** 握手后双向认证 —— 客户端在 ClientHello 阶段通过 `post_handshake_auth` 扩展选择加入该能力。

`core.net.tls13.handshake.ticket_issuer` 中的 `issue_post_handshake_ticket` 和 `issue_post_handshake_tickets` 函数接受一个以秒为单位的无符号 Unix 时间戳作为最终参数。服务端将该时间戳存储在加密票据内部。每张票据都使用新鲜的操作系统随机数生成其年龄混淆器和 nonce。如果操作系统熵源失败，签发将在返回任何票据之前停止。客户端在创建会话时使用单调 `Instant` 记录其本地接收时间。

`client_session_from_nst` 从收到的 `NewSessionTicket` 创建客户端会话。在该会话上调用 `offer_identity(now)` 可生成其不透明身份标识和当前掩码年龄。签发方在加密票据中对生命周期、年龄掩码、签发时间和早期数据限制进行认证。最大生命周期为七天。零生命周期会禁用会话恢复。

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` 返回 `Result<ResumedSession, ResumeVerifyError>`，其中 `selected_identity()` 返回从 0 开始的选定身份标识索引，`early_data_limit()` 返回早期数据字节上限。若年龄差超过十秒，则允许进行早期数据上限为零的 1-RTT 会话恢复。只有第一个提供的身份标识可以接收早期数据。服务端在接收 0-RTT 之前仍需要其部署环境自身的重放保护。选定票据上的绑定器不匹配会导致握手以 `ResumeVerifyError.BinderMismatch` 失败。验证器会跳过过期票据、未来的签发时间以及未携带已认证生命周期的旧票据格式。

## 参考 {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
