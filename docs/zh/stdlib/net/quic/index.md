---
sidebar_position: 1
title: core.net.quic — QUIC v1 传输
description: RFC 9000、RFC 9001 与 RFC 9002 的纯 Verum 实现，具备类型化连接阶段、可感知取消的 UDP 泵与可插拔拥塞控制。
status: partial
status_detail: "版本、连接 ID 与错误模块在解释器下已稳定；QUIC 伞形测试套件以及 ack_ranges、connection、frame、packet、stream、transport_params、recovery、recovery.{rtt, cc.{new_reno, cubic, bbr}}、stream_sm、stream_sm.flow_control、crypto.{labels, initial, header_protection, retry}、cid_pool、key_update、lb_cid、multipath、pacer、path、path_mtu、idle_timeout、address_token、stateless_reset、stats、stats_prometheus、transport.{abstraction, batch_io, listener, pump}、api.{client, server, stream} 与 connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} 具备部分覆盖，而 connection_sm.aead 仍未验证。"
locale: "zh"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/zh/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 传输 {#core-net-quic-quic-v1-transport}

`core.net.quic` 是 Verum 纯 Verum 实现的 QUIC 第 1 版传输协议栈（`core/rings.toml` 中的 **Ring 5 — domain**），构建时不依赖任何外部 C QUIC 库。它将高层异步运行时外观（`QuicConnection`、`QuicListener`、`QuicStream`、`QuicConfig`）与模块化的无 I/O（sans-I/O）协议引擎（`packet`、`frame`、`crypto`、`recovery`、`stream_sm`、`connection_sm`、`transport`）相结合。

## 选择 QUIC 层级 {#choosing-a-quic-layer}

| 需求 | 模块 | 主要类型与入口点 |
| --- | --- | --- |
| 高层异步 QUIC 客户端/服务端连接与流 | `core.net.quic`、`core.net.quic.api` | `QuicConfig`、`QuicConnection`、`QuicListener`、`QuicStream`、`QuicClient`、`QuicServer` |
| 无 I/O（sans-I/O）数据包解析、24 变体帧编解码器与传输参数 | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`、`QuicFrame`、`TransportParams`、`VERSION_1`、`ConnectionId` |
| 类型化连接状态机、流重组与 UDP 泵 | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`、`SendStream`、`RecvStream`、`ConnectionPump`、`SimNetwork` |
| 丢包检测、RTT 估计、调速与拥塞控制 | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`、`RttEstimator`、`NewReno`、`Cubic`、`Bbr`、`Pacer` |
| 数据包保护、头部保护、密钥更新与 Retry/地址令牌 | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`、`AddressTokenKey`、`StatelessResetKey` |
| 路径验证、DPLPMTUD、QUIC-LB CID 与多路径调度 | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`、`PmtuTracker`、`CidGenerator`、`WeightedScheduler` |

## 快速开始 {#quick-start}

无需打开 UDP 套接字即可验证 QUIC 版本协商常量并构造线缆安全的 `ConnectionId`：

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## 规范对齐 {#specification-alignment}

| 规范 | 标题 | 范围 |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC：基于 UDP 的多路复用安全传输 | 数据包成帧、流、流量控制、路径验证、CID 轮换、空闲超时 |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | 使用 TLS 保护 QUIC | Initial / Handshake / 1-RTT 数据包保护、头部保护、密钥更新 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC 丢包检测与拥塞控制 | 触发 ACK 数据包记账、RTT 估计器、PTO、NewReno、调速器（pacer） |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | QUIC 的不可靠数据报扩展 | `DATAGRAM` 帧（`0x30`/`0x31`）与 `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | 面向高速长距离网络的 CUBIC | `Cubic` 拥塞控制器 |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | 数据包化层路径 MTU 发现 | `PmtuTracker` DPLPMTUD 状态机 |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | 版本常量与 GREASE（以及 RFC 9369 `VERSION_2`、RFC 8701） | `version` 常量与 GREASE 处理 |

## 模块地图 {#module-map}

| 关注点 | 模块 | 核心类型与函数 |
| --- | --- | --- |
| 运行时句柄 | `core.net.quic` 与 `core.net.quic.{connection, stream}` | `QuicConfig`（根模块）、`QuicConnection`、`QuicListener`、`QuicStream`、`ConnectionEvent`、`StreamDirection` |
| 错误 | `core.net.quic.error` | `QuicError`、`TransportErrorCode`、`ApplicationErrorCode` |
| 版本管理 | `core.net.quic.version` | `VERSION_1`、`VERSION_2`、`VERSION_NEGOTIATION`、`is_supported`、`is_greased` |
| 连接 ID | `core.net.quic.connection_id` | `ConnectionId`、`MAX_CID_LEN`、`CidError` |
| CID 池 | `core.net.quic.cid_pool` | `CidPool`、`CidEntry`、`CidIssuer`、`CidPoolError` |
| 负载均衡器 CID | `core.net.quic.lb_cid` | `LbCidProfile`、`LbConfig`、`CidGenerator`、`CidDecoder`、`LbCidError`（QUIC-LB 路由） |
| 数据包层 | `core.net.quic.packet` | `Packet`、`LongHeader`、`LongBody`、`ShortHeader`、`parse_long`、`parse_short` |
| 帧编解码器 | `core.net.quic.frame` | `QuicFrame`（24 个变体）、`decode_frame`、`encode_frame`、`decode_all_frames` |
| ACK 区间 | `core.net.quic.ack_ranges` | `AckRanges`（不重叠、严格降序、间隔 ≥ 2） |
| 传输参数 | `core.net.quic.transport_params` | `TransportParams`、`PreferredAddress`、`encode`、`decode`、`bounds_ok` |
| 密码学 | `core.net.quic.crypto` 与 `core.net.quic.connection_sm.{keys, aead}` | Initial 密钥/秘密值、头部保护、Retry 标签（`crypto`）；Handshake/1-RTT 密钥派生与 `QuicSpaceKeys` AEAD（`connection_sm.{keys, aead}`） |
| 路径验证 | `core.net.quic.path` | `PathManager`、`PATH_CHALLENGE`/`PATH_RESPONSE`、抗放大攻击 |
| 路径 MTU 发现 | `core.net.quic.path_mtu` | `PmtuTracker`、`PmtuState`、`BASE_PLPMTU`、`ETHERNET_PLPMTU`、`MAX_PLPMTU` |
| 多路径调度 | `core.net.quic.multipath` | `PathSet`、`PathId`、`PerPathState`、`MultipathScheduler`、`WeightedScheduler`、`LowestRttScheduler` |
| 流状态机 | `core.net.quic.stream_sm` | `SendStream`、`RecvStream`、`ConnFlowControl` |
| 连接状态机 | `core.net.quic.connection_sm` | 类型化阶段（`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`）、`handshake_driver.HandshakeDriver`、`dispatch.CryptoChunk`、`tx`、`rx`、`coalesce`、`retry` |
| 无状态重置 | `core.net.quic.stateless_reset` | `StatelessResetKey`、`ResetTokenSet`、`build_stateless_reset`、`try_match_stateless_reset` |
| 丢包与恢复 | `core.net.quic.recovery` | `LossDetection`、`RttEstimator`、`PnSpace`、`PnSpaceKind` |
| 拥塞控制 | `core.net.quic.recovery.cc` | `CongestionCtrl` 协议 + 重导出的 `NewReno`、`Cubic`、`Bbr`（`cc.{new_reno, cubic, bbr}`） |
| 密钥更新（RFC 9001 §6） | `core.net.quic.key_update` | `KeyUpdateSm`、`KeyUpdateError`、`confidentiality_limit`、`integrity_limit` |
| 调速器（RFC 9002 §7.7） | `core.net.quic.pacer` | 令牌桶 `Pacer`、`PacerDecision` |
| 空闲定时器（RFC 9000 §10.1） | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`、`TickResult`、`IdleTimeoutError` |
| 地址令牌（RFC 9000 §8.1.3） | `core.net.quic.address_token` | `AddressTokenKey`、`QuicTokenKind`、`TokenPlaintext`、`issue`、`verify` |
| 传输 / UDP 泵 | `core.net.quic.transport` | `UdpTransport`、`RealUdpTransport`、`SimNetwork`、`ConnectionPump`、`ServerListener`、`batch_io` |
| 高层外观 | `core.net.quic.api` | `QuicClient`、`QuicServer`、`QuicClientOptions`、`QuicApiStream`、`QuicSendStream`、`QuicRecvStream` |
| 可观测性 | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`、`EndpointStats`、`render_connection`、`render_endpoint` |

`WeightedScheduler.next_path(&paths)` 返回 `Maybe<PathId>`，选择此前选中次数与权重之比最小的可用路径（平局时按路径顺序）。已退役的路径和零权重路径将被跳过；若不存在符合条件的路径则返回 `Maybe.None`。

## 架构 {#architecture}

每条连接在一个可感知取消的单个 `ConnectionPump.run` `loop` + `select`（对取消、`sleep_until` 与 `UdpRecvFuture` 进行多路复用）中驱动 TX 数据包装配与调速、RX 数据包解密与帧分发，以及丢包检测 / PTO 定时器，而非使用分离的任务：

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ 丢包检测定时器       │<─── PTO / OnAck 回调            │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    应用写入 ──>   ┌─────────────────┐    调速    ┌───────────────┐          │
│                   │  TX: 泵          │──────────> │ UdpTransport  │          │
│                   │  - 合并数据包    │            │ .send(dgram)  │          │
│                   │  - 头部保护      │            └───────────────┘          │
│                   │  - AEAD 封装     │                                       │
│                   │  - build_packet  │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    应用读取 <───   │  RX: 泵          │<─── 数据报 ───────┘                  │
│                    │  - 头部解保护    │                                      │
│                    │  - AEAD 解封     │                                      │
│                    │  - 帧解码        │                                      │
│                    │  - SM 分发       │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          连接 SM（类型化） ──> 流 FC ──> {MAX_DATA, MAX_STREAM_DATA}         │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

三项设计承诺贯穿每一层：

1. **受检的协议不变式** — 构造器与状态转换强制执行 ACK 区间不相交性（`AckRanges`）、抗放大限制（路径验证前 `sent <= 3 * received`）、活跃 CID 上限（`CidPool`）、NewReno 最小拥塞窗口（`2 * MAX_DATAGRAM_SIZE`）以及 RFC 9000 §18.2 传输参数边界。
2. **类型化阶段转换** — `QuicConnectionSm<S>` 通过消耗前一状态从 `Initial`、`Handshake`、`OneRtt`、`Closing` 推进至 `Draining`，从而使 1-RTT 帧绝不可能在握手完成前发出。
3. **单循环取消** — `ConnectionPump.run` 在一个由 `CancellationToken` 守卫的 `select` 循环中协作驱动 TX、RX 与恢复定时器，从而使关闭操作能够干脆利落地一并停止三者。

### 流重组与 CID 轮换 {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` 返回从下一个未读字节开始的连续前缀，并附带指示流是否已到达最终大小的标志。存在空洞时后续分块保持缓冲，而重叠或重复分片只会向调用方投递一次每个字节。
- `CidPool.on_new_connection_id(...)` 在计入提议的退役操作后校验活跃 CID 上限，准入时返回待退役的序号，拒绝时保持活跃 ID 与退役水位线不变。

## 协议不变式 {#protocol-invariants}

跨模块树强制执行的核心 RFC 9000 / 9001 / 9002 不变式：

| 不变式 | 强制执行位置 |
| --- | --- |
| `VERSION_1`、`VERSION_2` 与 `VERSION_NEGOTIATION` 两两互异；GREASE 版本符合 `0x?A?A?A?A` | `core.net.quic.version` |
| `ConnectionId` 长度严格位于 `0..=20` 字节内 | `core.net.quic.connection_id` |
| `AckRanges` 保持互不重叠、严格降序且间隔 ≥ 2 | `core.net.quic.ack_ranges` |
| 每个数据包编号空间的数据包编号分配严格单调（`next_pn > largest_acked_sent`） | `core.net.quic.recovery.pn_space` |
| NewReno 拥塞窗口始终不低于 `2 * MAX_DATAGRAM_SIZE`（RFC 9002 §7.2） | `core.net.quic.recovery.cc.new_reno` |
| 活跃的对端 CID 数量绝不超过 `active_connection_id_limit` | `core.net.quic.cid_pool` |
| 路径验证前服务端输出满足抗放大限制（`sent <= 3 * received`） | `core.net.quic.path` |
| 传输参数满足所有 RFC 9000 §18.2 边界（`TransportParams.bounds_ok()`） | `core.net.quic.transport_params` |
| 空闲超时截止时间按照 RFC 9000 §10.1 单调推进 | `core.net.quic.idle_timeout` |

## 高层客户端/服务端 API 与 UDP 传输 {#high-level-client-server-api-and-udp-transport}

面向应用程序代码，`core.net.quic` 导出了 `QuicConfig`、`QuicConnection`、`QuicListener` 与 `QuicStream`：

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` 还提供端点选项构建器（`QuicClientOptions`、`QuicServerOptions`）以及拆分后的流半部（`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)`，保留流 ID）。选项构建器公开了 `transport_params()`（客户端连接窗口为 1 MiB，服务端连接窗口为 10 MiB）；请注意，`core.net.quic.api` 中的 `QuicClient.connect` 与 `QuicServer.bind` 目前是未接线存根，会返回 `Result.Err(...)`（请改用 `core.net.quic.{QuicConnection, QuicListener}` 或 `connection_sm` + `RealUdpTransport` / `ServerListener`）。

在传输层：

- `RealUdpTransport.bind` 绑定一个 UDP 地址（绑定到端口 `0` 时，`local_addr()` 返回分配的临时端口），产生完整的数据报（`bytes()`、`peer_address()`、`ecn()`），对超出 `max_datagram_size()` 的数据报拒绝并返回 `TransportError.TooLarge`，并在 `close()` 时释放端口。`core.net.quic.transport.batch_io` 定义了批量 UDP 接口（`RealBatchUdp`、`BatchCapabilities`），但 Linux `recvmmsg`/`sendmmsg` 内核钩子目前尚未接线，会回退到单数据报 I/O。
- `ServerListener.bind` 通过 `receive_one().await` 与 `accept().await` 将单个 UDP 套接字多路复用到传入连接，将发往原始 DCID 或服务端选定 SCID 的重传客户端 Initial 数据包正确路由。
- `SimNetwork` 提供一个确定性内存数据报网络，支持用于模拟测试的可配置丢包（`with_reorder_rate_bp` 会存储在 `SimNetwork` 上，但乱序与延迟模拟尚未在 `SimUdpTransport` 中应用）。

:::note{title="动态 TLS 凭据的解释器说明"}
在 UDP 端口释放后，释放 `ServerListener` 上的最后一个服务端会话目前可能会在装箱 TLS 凭据上报告析构错误。
:::

## 下探到 `connection_sm` {#dropping-down-to-connectionsm}

当将 QUIC 与自定义数据报层或 `SimNetwork` 集成时，请使用 `core.net.quic.connection_sm`。`QuicConnectionSm<S>` 通过消耗性转换（`promote_to_handshake`、`promote_to_app`、`close`、`recv_peer_close`）推进状态。`core.net.quic.connection_sm.handshake_driver.HandshakeDriver` 通过 `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` 摄取 TLS 片段（`CryptoChunk` 位于 `core.net.quic.connection_sm.dispatch`），并通过 `completion()` 暴露经验证的完成结果。

| 事件循环步骤 | 入口点 |
| --- | --- |
| 解析入站数据包 | `parse_long_packet` / `parse_short_packet`（`core.net.quic.connection_sm.rx`） |
| 排空出站帧 | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| 检查握手完成 | `HandshakeDriver.handshake_complete() -> Bool`，随后调用 `promote_to_app` |
| 推进路径定时器 | `path_control.on_timer(pm, now) -> TimerOutcome` |

## 拥塞控制 {#congestion-control}

全部三个控制器均实现 `core.net.quic.recovery.cc.CongestionCtrl`：

```verum
public type CongestionCtrl is protocol {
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

- **`NewReno`**（`core.net.quic.recovery.cc.new_reno`）— RFC 9002 参考算法，`connection_sm` 中的默认控制器。
- **`Cubic`**（`core.net.quic.recovery.cc.cubic`）— RFC 9438 立方增长控制器。
- **`Bbr`**（`core.net.quic.recovery.cc.bbr`）— 带有窗口化带宽与最小 RTT 滤波器的 BBR 状态机（`Startup`、`Drain`、`ProbeBw`、`ProbeRtt`）。

## 可观测性 {#observability}

使用 `core.net.quic.stats` 中的类型化指标名称，通过 `set_counter`（累计总量）与 `set_gauge`（瞬时读数，例如平滑 RTT）填充 `QuicStats`。`EndpointStats.merge_connection` 跨快照累加计数器（避免重复合并同一个累计快照）并保留最新的非零仪表值。

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

端点样本不携带连接标签；聚合连接样本使用 `conn="aggregate"`。

## 专题深究 {#deep-dive-pages}

- [帧（RFC 9000 §19）](/zh/docs/stdlib/net/quic/frames) — 全部 24 个 `QuicFrame` 变体、变长整数编码、触发 ACK 与探测规则。
- [数据包（RFC 9000 §17）](/zh/docs/stdlib/net/quic/packets) — 长头部 Initial / Handshake / 0-RTT / Retry、短头部 1-RTT、版本协商、数据包合并。
- [密码学（RFC 9001）](/zh/docs/stdlib/net/quic/crypto) — Initial 密钥、AEAD 封装/解封、头部保护、Retry 完整性标签、密钥更新。
- [传输参数（RFC 9000 §18）](/zh/docs/stdlib/net/quic/transport-params) — 完整参数目录、边界校验、线缆布局。
- [恢复（RFC 9002）](/zh/docs/stdlib/net/quic/recovery) — 丢包检测、RTT 估计器、PTO 退避、NewReno / CUBIC / BBR、调速、PMTU 发现。

## 状态 {#status}

| 子模块 | 状态 | 一致性测试套件 |
| --- | --- | --- |
| `core.net.quic`（伞形入口） | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` 与 `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## 另请参阅 {#see-also}

- [`core.net.h3` / `core.net.http3`](/zh/docs/stdlib/net/http3/) — 构建于 QUIC 之上的 HTTP/3 与 QPACK。
- [`core.net.tls13`](/zh/docs/stdlib/net/tls/) — 承载于 QUIC `CRYPTO` 帧内的 TLS 1.3 握手。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) — 集成 QUIC/HTTP/3 端点的 HTTP 服务器框架。
