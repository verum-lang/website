---
sidebar_position: 1
title: core.net.quic — QUIC v1 传输
description: RFC 9000 / 9001 / 9002 的纯 Verum 实现，具备精化类型不变量与结构化并发泵架构。
locale: "zh"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "2724e2152351680b"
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

当自定义传输（例如非 UDP 数据报层或内存中的 `SimNetwork`）位于其下时，位于 `core.net.quic.connection_sm` 的类型化状态机是正确的入口点。状态机拥有加密级别、包编号空间以及丢包检测器；调用方通过 `on_inbound_datagram` 提供数据报，并通过 `drain_outbound` 排空出站帧。

:::caution{title="该循环无法编写，而且原因不止在于命名"}

`is_established`、`drain_outbound`、`on_inbound_datagram` 和 `on_tick` 在 `core/net/quic/connection_sm/` 中全部不存在——但仅仅重命名它们也无法挽救这种写法。**该状态机是类型状态（TYPE-STATE）设计。** 它的起始类型是 `QuicConnectionSm<Initial>`，而 `promote_to_handshake` / `promote_to_app` 会**消耗**它，并返回 `QuicConnectionSm<Handshake>` / `QuicConnectionSm<OneRtt>`——这些是不同的类型。在一个单一可变绑定上编写 `while !sm.is_established()` 循环无处安放这种类型转换；编译器跟踪握手进度而非依赖运行时谓词，这正是该设计的初衷，与先前示例展示的截然相反。

借用 `HandshakeDriver` 的事件循环可以通过 `driver.receive_crypto_chunk(chunk)` 传递收到的 TLS 字节。使用来自 `core.net.quic.connection_sm.dispatch` 的 `CryptoChunk.new(space, offset, bytes)` 构造片段。每个包编号空间都有各自独立的字节偏移量。驱动会缓冲尚未完整的 TLS 消息。完整的 Finished 消息属于 Handshake 空间。在驱动存活期间，使用 `driver.completion()` 借用已验证的结果。

以下列出实际存在的接口，以便读者找到衔接点：

| 循环想要实现的操作 | 应调用的接口 |
|---|---|
| 送入入站数据包 | `parse_long_packet` / `parse_short_packet` (`rx.vr`) |
| 排空出站数据 | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| “连接是否已建立” | `HandshakeDriver.handshake_complete() -> Bool`，以及 `promote_to_app` 之后的类型 |
| 时钟滴答 | `path_control.on_timer(pm, now) -> TimerOutcome` |

此处宁可不写一个完整的驱动示例，也不愿臆测编写：在文档示例中把阶段提升顺序写错，比直接说明原示例纯属虚构更糟糕。

:::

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

模块地图中的所有模块均已交付实现，但 L2 测试套件尚未在所有模块上全部通过。

一致性清单记录了各个模块的专项证据。`unverified` 行表示尚无断言的一致性结果，绝不能将其解读为通过或失败。请直接查看相关行：

```
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

一致性缺口**并非**源于协议实现。各模块均能独立通过类型检查；失败主要集中在影响跨 cog 符号解析的四个语言层问题上：

1. **从 `mod.vr` 风格的子模块执行 `mount X.{TEXT_CONST}` 时，未能在导入方作用域中绑定该常量。** 复现方式：凡是试图从父级 `mod.vr` 导出读取 `MAX_DATAGRAM_SIZE` 的 `core/net/quic/recovery/cc/cubic.vr` 风格使用方。影响约 52 个 QUIC 失败中的 40 个，以及 33 个 TLS13 失败中的 30 个。
2. **变体名称查找使用简单名称作为键。** 当两个 cog 声明了具有相同简单名称的变体时（例如 QUIC 中的 `AckFrame` 与 HTTP/3 中的 `AckFrame`），解析器可能会选错所属 cog。影响往返测试与 KAT 测试。
3. **测试文件中的陈旧类型名称。** 部分 L2 测试仍引用重命名前的 `Connection` / `Frame` / `AckFrame`，而实现已使用带域前缀的 `QuicConnection` / `QuicFrame` 等。测试只需一行 mount 修正；底层 API 本身保持稳定。
4. ~~**函数调用点处的显式类型实参**尚未在解析器中实现端到端传播。~~ **已验证：它们可以正常工作。** `pick<Text>("a", "b")` 能够通过类型检查并运行；具有区分度的探测测试——`pick<Text>(1, 2)`，其中显式实参与值相矛盾——会被拒绝并报错 `error<E400>: expected 'Text', found 'Int'`，因此该实参确实被真正采纳，而没有被解析为比较链。若此处某种按 T 单态化的模式仍然失败，那属于另一个缺陷，需要独立的探测测试来定位。

验证义务 V1–V10 在 L2 套件中各自拥有一个定理文件，通过 SMT 层消解。它们并非全部位于 `net/quic` 之下，在查找之前值得了解——经核查：

```
find vcs -name 'v*_theorem*.vr' | sort
# net/quic     v3 v4 v5 v6 v7 v9   — 六个
# net/tls13    v1 v2 v8            — 握手验证义务
# security/x509 v10                — 证书链验证
```

每一个文件都带有 `@test: verify-pass @expect: pass`。请将其解读为文件的**声明**而非一次实际运行：`@expect` 是测试语料库的意图声明，而该套件当前是否为绿色状态，则由上述各段作答。
CUBIC 与 BBR 符合 RFC 9438 和 draft-ietf-ccwg-bbr 参考轨迹。`SimNetwork` 为集成测试提供确定性回放；`core.net.quic.transport.batch_io` 在 Linux 上为生产构建公开了 `recvmmsg` 与 `sendmmsg`。

当上述四个阻塞问题解决后，同一测试语料库上的一致性通过率将跃升回约 100%——没有任何失败指向协议层缺陷。
