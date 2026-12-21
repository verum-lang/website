---
sidebar_position: 1
title: core.net.quic — QUIC v1 传输
description: RFC 9000 / 9001 / 9002 的纯 Verum 实现，具备精化类型不变量与结构化并发泵架构。
locale: "zh"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/zh/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 传输 {#core-net-quic-quic-v1-transport}

QUIC 第 1 版的纯 Verum 实现，涵盖传输、密码学与恢复规范：

| 规范 | 标题 | 范围 |
|------|-------|-------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC：基于 UDP 的多路复用安全传输 | 数据包成帧、流、流量控制、路径验证、CID 轮换 |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | 使用 TLS 保护 QUIC | Initial / Handshake / 1-RTT 数据包保护、密钥更新 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC 丢包检测与拥塞控制 | 触发 ACK 数据包记账、PTO、NewReno、CUBIC、BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | HTTP 可扩展优先级方案 | 由 `core.net.h3.priority` 使用 |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | QUIC 的版本无关属性 | `version.vr` 常量与 GREASE 处理 |

该协议栈完全自包含：无 C 依赖，无内建逃生通道（intrinsic escape hatch）。`core.net.quic.transport` 对 UDP 套接字进行抽象，`core.net.quic.connection_sm` 则通过 `nursery` 作用域内的 Actor 驱动每条连接的状态机，确保 TX、RX 以及丢包检测定时器绝不会比连接本身存活得更久（Verum 的结构化并发规则，规范 §4.4）。

## 模块地图 {#module-map}

模块按 RFC 章节边界组织。每个模块都拥有一份[不变量预算](#refinement-contracts)：只要类型系统能够表达某项安全性属性，便通过精化类型来表达——以下各行对应已编译的 `verum verify` 消解指针。

| 关注点 | 模块 | 关键类型 |
|---------|--------|-----------|
| 版本控制 | `core.net.quic.version` | `VERSION_1`、`VERSION_2`、`is_supported`、`is_greased` |
| 连接 ID | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`、`CidError` |
| CID 池 | `core.net.quic.cid_pool` | `CidPool`、`CidIssuer`、NEW/RETIRE 管道 |
| 数据包层 | `core.net.quic.packet` | `LongHeader`、`LongBody`、`ShortHeader`、`parse_long`、`parse_short` |
| 帧编解码器 | `core.net.quic.frame` | `Frame`（27 个变体）、`decode_frame`、`encode_frame` |
| ACK 范围 | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — 不重叠、降序 |
| 传输参数 | `core.net.quic.transport_params` | `TransportParams` (RFC §18)、`encode`、`decode` |
| 密码学 | `core.net.quic.crypto` | Initial/Handshake/1-RTT AEAD、标头保护、Retry 完整性标签 |
| 路径验证 | `core.net.quic.path` | `PathManager`、PATH_CHALLENGE / PATH_RESPONSE、防放大 |
| 路径调度 | `core.net.quic.multipath` | `PathSet`、`PathId`、`WeightedScheduler` |
| 流状态机 | `core.net.quic.stream_sm` | `SendStream`、`RecvStream`、`ConnFlowControl` |
| 连接状态机 | `core.net.quic.connection_sm` | 类型化阶段（`Initial → Handshake → OneRtt → Closing`） |
| 无状态重置 | `core.net.quic.stateless_reset` | `StatelessResetKey`、`ResetTokenSet` |
| 丢包与恢复 | `core.net.quic.recovery` | `LossDetector`、RTT 采样、PTO 调度 |
| 拥塞控制 | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | `CongestionCtrl` 协议 + 三种具体算法 |
| 密钥更新 (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`、机密性/完整性限制 |
| 起搏器 (RFC 9002 §7.7) | `core.net.quic.pacer` | 令牌桶 `Pacer`、`PacerDecision` |
| 空闲定时器 (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| 地址令牌 (§8.1.3) | `core.net.quic.address_token` | 不透明 `Token`，AES-GCM 封装 |
| 传输 / UDP 泵 | `core.net.quic.transport` | `UdpTransport`、`SimNetwork`、`ConnectionPump` |
| 高层门面 | `core.net.quic.api` | `QuicClient`、`QuicServer`、面向用户的构建器 |
| 可观测性 | `core.net.quic.stats`、`core.net.quic.stats_prometheus` | 计数器、暴露格式 |

`WeightedScheduler.next_path(&paths)` 返回一个 `Maybe<PathId>`。它选择“先前被选中次数与权重之比”最低的合格路径。若存在并列，则按路径顺序选择。共享调度器会在下一次调用选择路径之前记录每次选中。已退役的路径以及权重为零的路径会被跳过。若合格路径集合为空，则返回 `Maybe.None`。

## 架构 {#architecture}

对于每条连接，QUIC 并发运行三个关注点。纯 Verum 实现的泵将它们建模为单个 `nursery` 作用域内的协作 Actor——其他任何事物在合法性上都无法比连接存活得更久，这正是结构化并发证明能够成立的原因。

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │   丢包检测定时器     │◀─── PTO / OnAck 回调            │
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    应用写入 ────▶ ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: pump        │──────────▶│ UdpTransport   │          │
│                   │  ┌─ 合并成帧 ────│            │ .send(dgram)   │          │
│                   │  ├─ 标头保护     │            └───────────────┘          │
│                   │  ├─ AEAD 封装    │                                       │
│                   │  └─ build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│    应用读取 ◀── ──│  RX: pump        │◀─── 数据报 ──────┘                    │
│                   │  ┌─ 解开标头保护 │                                       │
│                   │  ├─ AEAD 解封    │                                       │
│                   │  ├─ 帧解码       │                                       │
│                   │  └─ 状态机分发   │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│        连接状态机（类型化） ──▶ 流流量控制 ──▶ {MAX_DATA, MAX_STREAM_DATA}   │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

三项设计承诺塑造了每一层：

1. **精化类型不变量**：凡是可由机器检查的约束（§4.6 ACK 范围、§8.1.3 防放大、§5.1.1 活动 CID 上限、RFC 9002 §7.2 cwnd 下限）均以精化类型编码。违规会在构造函数处失败，而不是等到对端报错。
2. **类型化阶段转换**（`Initial → Handshake → OneRtt → Closing`）作为连接状态机的类型参数编码——编译器在握手完成前禁止发送 1-RTT 帧。
3. **单个 `nursery` 之外无共享可变状态**。TX 队列、RX 分发器与丢包检测定时器是连接作用域内的同级任务；取消连接会原子性地同时取消这三者。

### 接收流与轮换连接 ID {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` 返回从下一个未读字节开始的连续前缀，以及一个表示是否已到达最终大小的标志。存在空洞时，后续字节会继续留在缓冲区中。重叠及重复的片段仅会将每个字节交付一次，即使新片段将两段已缓冲的数据拼接在一起也是如此。

`CidPool.on_new_connection_id(...)` 会在考虑拟定的退役操作后检查活动数量上限。准入成功时返回需要退役的序列号。准入被拒绝时则保留现有的活动 ID 与退役水位线。

## 精化契约 {#refinement-contracts}

十项不变量 (V1–V10) 支撑了 QUIC 的协议正确性保证——版本互斥、连接 ID 长度界限、ACK 范围单调性、包编号单调性、NewReno 窗口下限、活动 CID 上限、防放大比例、传输参数对端地址有效性及界限，以及 X.509 链验证。每一项都编码在类型中，并由 `verum verify` 消解：

| # | 不变量 | 模块 | 定理文件 |
|---|-----------|--------|--------------|
| V1 | 版本常量互斥 | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` 不重叠、严格降序、间隔 ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent`（PN 单调性） | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | 路径验证前 `sent ≤ 3 · received` | `path` | `v7_anti_amp_theorem.vr` |
| V8 | 传输参数 `peer_addr` 有效 (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | 传输参数界限 (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | 空闲定时器单调 | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

对传递性导入 `core.net.quic` 的项目运行 `verum audit --framework-axioms`，即可查看这些证明的完整可信边界；每条定理的外部引用（RFC 编号、所咨询的定理证明器）都会在该审计中呈现。

## 使用高层门面 {#using-the-high-level-facade}

`core.net.quic.api` 导出了端点选项构建器以及流句柄类型 `QuicApiStream`、`QuicSendStream` 和 `QuicRecvStream`。`QuicApiStream.into_halves()` 会在两个半部上保留流 ID。

两个选项构建器都公开了 `transport_params()`，它是本地端点所通告接收限制的只读视图。客户端通告 1 MiB 的连接窗口，服务器通告 10 MiB。对端经过认证的参数决定了发送端的初始额度。

客户端门面在域名解析成功后会报告 `QuicClientError.Handshake`。服务器门面则会报告 `QuicServerError.Bind`。有关本地通告的编码，请参阅 [QUIC 传输参数](/zh/docs/stdlib/net/quic/transport-params)。

在 UDP 层，`RealUdpTransport.bind` 绑定套接字地址，`local_addr()` 返回已分配的端口（包括调用方请求端口为零的情况）。每次成功的 `recv()` 返回一个完整的数据报。可在结果上使用 `bytes()`、`peer_address()` 和 `ecn()`。超过 `max_datagram_size()` 的数据报会产生 `TransportError.TooLarge`。调用 `close()` 会消耗端点并释放其端口。

`ServerListener.bind` 在其多条连接之间共享同一个已绑定的 UDP 端点。调用 `receive_one().await` 以处理单个数据报。在容量允许时，经过认证的客户端 Initial 会创建一条连接。其 ACK 来自监听器的绑定端口。在握手进行期间，同一对端重传的 Initial 可以寻址其原始目标 ID 或服务器的 ID。`accept().await` 等待 TLS 验证 Finished。在 UDP 端口已释放之后释放最后一个会话时，可能会报告一个装箱 TLS 凭据的析构错误。

## 降级至连接状态机 {#dropping-down-to-the-connection-sm}

当 QUIC 下方使用自定义传输（例如非 UDP 数据报层或内存中的 `SimNetwork`）时，`core.net.quic.connection_sm` 中的类型化状态机即为入口点。`QuicConnectionSm<S>` 在类型参数中编码了握手阶段——从 `QuicConnectionSm<Initial>` 开始，并在状态转换时消费前一个状态，依次经过 `promote_to_handshake`（`QuicConnectionSm<Handshake>`）、`promote_to_app`（`QuicConnectionSm<OneRtt>`）、`close`（`QuicConnectionSm<Closing>`）以及 `recv_peer_close`（`QuicConnectionSm<Draining>`）。由于每次转换都会返回一个不同的类型，编译器能够静态强制握手推进顺序，而无需在循环中检查可变布尔标志。

借用 `HandshakeDriver` 的事件循环可通过 `driver.receive_crypto_chunk(chunk)` 喂入收到的 TLS 字节，每个片段均使用来自 `core.net.quic.connection_sm.dispatch` 的 `CryptoChunk.new(space, offset, bytes)` 构造。每个包编号空间维护各自独立的字节偏移量；驱动会缓冲尚未完整的 TLS 消息，在 `Handshake` 空间中期待对端的 `Finished` 消息，并在驱动存活期间通过 `driver.completion()` 暴露已验证的结果。

| 事件循环步骤 | 入口点 |
|---|---|
| 解析入站数据包 | `parse_long_packet` / `parse_short_packet`（`core.net.quic.connection_sm.rx`） |
| 排空出站帧 | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| 检查握手完成状态 | `HandshakeDriver.handshake_complete() -> Bool`，随后调用 `promote_to_app` |
| 推进路径定时器 | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` 提供了一个确定性的内存丢包注入器，用于在任意丢包模式下对状态机进行单元测试（`vcs/specs/L2-standard/net/quic/` —— 每个 RFC 合规点都有一个由 SimNetwork 驱动的场景）。


## 拥塞控制 {#congestion-control}

三种算法均基于同一 `CongestionCtrl` 协议提供实现：

```verum
type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — RFC 9002 参考控制器。一致性测试的默认选择。不变量 V5 (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) 在每次窗口更新时均由机器检查。
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 实现，与 BSD/Linux 部署算法一致。三次方增长窗口函数经过精化，仅以定点算术求值切线。
- **BBR** (`core.net.quic.recovery.cc.bbr`) — BBRv1 阶段（Startup、Drain、ProbeBw、ProbeRtt），配有带宽 / 最小 RTT 滤波器。

通过以不同的 `CongestionCtrl` 实现构造连接状态机，即可切换控制器——状态机对其保持泛型。

## 可观测性 {#observability}

应用将采集到的测量值填充到 `QuicStats` 中。累计总量使用 `set_counter`，而诸如平滑 RTT 之类的采样值使用 `set_gauge`。两个操作均接收来自 `core.net.quic.stats` 的类型化指标名称。新快照初始值为零。

`EndpointStats.merge_connection` 对提供给它的快照中的计数器求和。对于每个仪表盘指标（gauge），它保留最近一次的非零读数。因此，对同一个累计快照合并两次会将其总量计入两次。端点计数器与活动连接仪表盘单独记录。

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

端点采样不带连接标签。聚合连接采样使用 `conn="aggregate"`。

## 测试脚手架 {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — 确定性内存 UDP 替代品，支持可配置的丢包率、乱序窗口与延迟分布。
- RFC 9001 §A.1–§A.5 已知答案测试（Initial 密钥、Retry 完整性标签、AES-128 与 ChaCha20 的标头保护掩码）全部位于 `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`。
- RFC 9000 §A.1 变长整数编码往返测试 —— 参见 `vcs/specs/L2-standard/encoding/run_quic_varint.vr`。

## 另请参阅 {#see-also}

- [`core.net.h3`](/zh/docs/stdlib/net/http3/) — 构建于此之上的 HTTP/3 + QPACK。
- [`core.net.tls13`](/zh/docs/stdlib/net/tls/) — `connection_sm` 通过 CRYPTO 帧路径消费的 TLS 1.3 握手驱动。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) — 构建于此之上的连接池、健康检查与断路器（与传输无关）。

## 深入阅读 {#deep-dive-pages}

上面的模块地图给出了总体接口；以下专题页面则结合逐字节精确线格式布局、精化契约以及 KAT 文件引用，深入介绍各个子系统：

- [帧 (RFC 9000 §19)](/zh/docs/stdlib/net/quic/frames) — 全部 20 种帧类型 + DATAGRAM、变长整数大小分类、触发 ACK 与探测分类。
- [数据包 (RFC 9000 §17)](/zh/docs/stdlib/net/quic/packets) — 长标头 Initial / Handshake / 0-RTT / Retry、短标头 1-RTT、版本协商。
- [密码学 (RFC 9001)](/zh/docs/stdlib/net/quic/crypto) — Initial 密钥、标头保护（AES-ECB + ChaCha20）、Retry 完整性标签。
- [传输参数 (RFC 9000 §18)](/zh/docs/stdlib/net/quic/transport-params) — 19 个线格式参数、V9 界限定理、编解码规程。
- [恢复 (RFC 9002)](/zh/docs/stdlib/net/quic/recovery) — 丢包检测、RTT 估算器、PTO 退避、NewReno / CUBIC / BBR。

## 状态 {#status}

模块地图中列出的所有模块均具备纯 Verum 实现，但一致性覆盖度因具体子模块而异（在一致性清单中标记为 `stable`、`partial`、`regression-only` 或 `unverified`）。`unverified` 行表示尚未记录一致性结果，既不代表通过，也不代表失败。请直接在 `core-tests/INVENTORY.md` 中查看对应模块行：

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

验证义务 V1–V10 的精化定理文件分布在 `vcs/specs/L2-standard/` 下的三个一致性目录中：

- `net/quic/` —— `v3`、`v4`、`v5`、`v6`、`v7`、`v9`
- `net/tls13/` —— `v1`、`v2`、`v8`
- `security/x509/` —— `v10`

`SimNetwork` 为集成测试提供确定性回放，`core.net.quic.transport.batch_io` 在 Linux 上公开了 `recvmmsg` 与 `sendmmsg`。CUBIC 与 BBR 遵循 RFC 9438 和 draft-ietf-ccwg-bbr。
