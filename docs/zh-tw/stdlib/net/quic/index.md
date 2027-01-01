---
sidebar_position: 1
title: "core.net.quic — QUIC v1 傳輸層"
description: "純 Verum 實作的 RFC 9000、RFC 9001 與 RFC 9002，具備具型別連線階段、可感知取消的 UDP 幫浦與可插拔壅塞控制。"
status: partial
status_detail: "版本、連線 ID 與錯誤模組在直譯器下為穩定狀態；傘狀 QUIC 測試套件以及 ack_ranges、connection、frame、packet、stream、transport_params、recovery、recovery.{rtt, cc.{new_reno, cubic, bbr}}、stream_sm、stream_sm.flow_control、crypto.{labels, initial, header_protection, retry}、cid_pool、key_update、lb_cid、multipath、pacer、path、path_mtu、idle_timeout、address_token、stateless_reset、stats、stats_prometheus、transport.{abstraction, batch_io, listener, pump}、api.{client, server, stream} 與 connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} 具備部分涵蓋，而 connection_sm.aead 仍為未驗證狀態。"
locale: "zh-tw"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/zh-tw/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 傳輸層 {#core-net-quic-quic-v1-transport}

`core.net.quic` 是 Verum 的純 Verum QUIC 第 1 版傳輸堆疊（位於 `core/rings.toml` 的 **Ring 5 — domain**），建置時不依賴任何外部 C QUIC 程式庫。它將高階非同步執行期外觀介面（`QuicConnection`、`QuicListener`、`QuicStream`、`QuicConfig`）與模組化的 sans-I/O 協定引擎（`packet`、`frame`、`crypto`、`recovery`、`stream_sm`、`connection_sm`、`transport`）結合在一起。

## 選擇 QUIC 層級 {#choosing-a-quic-layer}

| 需求 | 模組 | 主要型別與進入點 |
| --- | --- | --- |
| 高階非同步 QUIC 用戶端／伺服器連線與串流 | `core.net.quic`、`core.net.quic.api` | `QuicConfig`、`QuicConnection`、`QuicListener`、`QuicStream`、`QuicClient`、`QuicServer` |
| sans-I/O 封包剖析、24 種變體訊框編解碼器與傳輸參數 | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`、`QuicFrame`、`TransportParams`、`VERSION_1`、`ConnectionId` |
| 具型別連線狀態機、串流組裝與 UDP 幫浦 | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`、`SendStream`、`RecvStream`、`ConnectionPump`、`SimNetwork` |
| 遺失偵測、RTT 估測、節奏控制與壅塞控制 | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`、`RttEstimator`、`NewReno`、`Cubic`、`Bbr`、`Pacer` |
| 封包保護、標頭保護、金鑰更新與 Retry／位址權杖 | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`、`AddressTokenKey`、`StatelessResetKey` |
| 路徑驗證、DPLPMTUD、QUIC-LB CID 與多路徑排程 | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`、`PmtuTracker`、`CidGenerator`、`WeightedScheduler` |

## 快速入門 {#quick-start}

無需開啟 UDP Socket，即可驗證 QUIC 版本協商常數並建構符合線路安全規範的 `ConnectionId`：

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

## 規格對齊 {#specification-alignment}

| 規格 | 標題 | 範圍 |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC：基於 UDP 的多工安全傳輸協定 | 封包分幀、串流、流量控制、路徑驗證、CID 輪替、閒置逾時 |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | 使用 TLS 保護 QUIC | Initial / Handshake / 1-RTT 封包保護、標頭保護、金鑰更新 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC 遺失偵測與壅塞控制 | 觸發 ACK 的封包記帳、RTT 估測器、PTO、NewReno、節奏器（pacer） |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | QUIC 的不可靠資料報擴充 | `DATAGRAM` 訊框（`0x30`/`0x31`）與 `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | 適用於高速長距離網路的 CUBIC | `Cubic` 壅塞控制器 |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | 封包化層路徑 MTU 探索 | `PmtuTracker` DPLPMTUD 狀態機 |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | 版本常數與 GREASE（另含 RFC 9369 `VERSION_2`、RFC 8701） | `version` 常數與 GREASE 處理 |

## 模組對照表 {#module-map}

| 關注點 | 模組 | 關鍵型別與函式 |
| --- | --- | --- |
| 執行期控制代碼 | `core.net.quic` 與 `core.net.quic.{connection, stream}` | `QuicConfig`（根模組）、`QuicConnection`、`QuicListener`、`QuicStream`、`ConnectionEvent`、`StreamDirection` |
| 錯誤 | `core.net.quic.error` | `QuicError`、`TransportErrorCode`、`ApplicationErrorCode` |
| 版本控制 | `core.net.quic.version` | `VERSION_1`、`VERSION_2`、`VERSION_NEGOTIATION`、`is_supported`、`is_greased` |
| 連線 ID | `core.net.quic.connection_id` | `ConnectionId`、`MAX_CID_LEN`、`CidError` |
| CID 池 | `core.net.quic.cid_pool` | `CidPool`、`CidEntry`、`CidIssuer`、`CidPoolError` |
| 負載平衡器 CID | `core.net.quic.lb_cid` | `LbCidProfile`、`LbConfig`、`CidGenerator`、`CidDecoder`、`LbCidError`（QUIC-LB 路由） |
| 封包層 | `core.net.quic.packet` | `Packet`、`LongHeader`、`LongBody`、`ShortHeader`、`parse_long`、`parse_short` |
| 訊框編解碼器 | `core.net.quic.frame` | `QuicFrame`（24 個變體）、`decode_frame`、`encode_frame`、`decode_all_frames` |
| ACK 範圍 | `core.net.quic.ack_ranges` | `AckRanges`（不重疊、嚴格遞減、間隔 ≥ 2） |
| 傳輸參數 | `core.net.quic.transport_params` | `TransportParams`、`PreferredAddress`、`encode`、`decode`、`bounds_ok` |
| 密碼學 | `core.net.quic.crypto` 與 `core.net.quic.connection_sm.{keys, aead}` | Initial 秘密值／金鑰、標頭保護、Retry 標籤（`crypto`）；Handshake/1-RTT 金鑰衍生與 `QuicSpaceKeys` AEAD（`connection_sm.{keys, aead}`） |
| 路徑驗證 | `core.net.quic.path` | `PathManager`、`PATH_CHALLENGE`/`PATH_RESPONSE`、反放大（anti-amplification） |
| 路徑 MTU 探索 | `core.net.quic.path_mtu` | `PmtuTracker`、`PmtuState`、`BASE_PLPMTU`、`ETHERNET_PLPMTU`、`MAX_PLPMTU` |
| 多路徑排程 | `core.net.quic.multipath` | `PathSet`、`PathId`、`PerPathState`、`MultipathScheduler`、`WeightedScheduler`、`LowestRttScheduler` |
| 串流狀態機 | `core.net.quic.stream_sm` | `SendStream`、`RecvStream`、`ConnFlowControl` |
| 連線狀態機 | `core.net.quic.connection_sm` | 具型別階段（`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`）、`handshake_driver.HandshakeDriver`、`dispatch.CryptoChunk`、`tx`、`rx`、`coalesce`、`retry` |
| 無狀態重設 | `core.net.quic.stateless_reset` | `StatelessResetKey`、`ResetTokenSet`、`build_stateless_reset`、`try_match_stateless_reset` |
| 遺失與復原 | `core.net.quic.recovery` | `LossDetection`、`RttEstimator`、`PnSpace`、`PnSpaceKind` |
| 壅塞控制 | `core.net.quic.recovery.cc` | `CongestionCtrl` 協定 + 重新匯出的 `NewReno`、`Cubic`、`Bbr`（`cc.{new_reno, cubic, bbr}`） |
| 金鑰更新（RFC 9001 §6） | `core.net.quic.key_update` | `KeyUpdateSm`、`KeyUpdateError`、`confidentiality_limit`、`integrity_limit` |
| 節奏器（RFC 9002 §7.7） | `core.net.quic.pacer` | 權杖桶 `Pacer`、`PacerDecision` |
| 閒置計時器（RFC 9000 §10.1） | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`、`TickResult`、`IdleTimeoutError` |
| 位址權杖（RFC 9000 §8.1.3） | `core.net.quic.address_token` | `AddressTokenKey`、`QuicTokenKind`、`TokenPlaintext`、`issue`、`verify` |
| 傳輸 / UDP 幫浦 | `core.net.quic.transport` | `UdpTransport`、`RealUdpTransport`、`SimNetwork`、`ConnectionPump`、`ServerListener`、`batch_io` |
| 高階外觀介面 | `core.net.quic.api` | `QuicClient`、`QuicServer`、`QuicClientOptions`、`QuicApiStream`、`QuicSendStream`、`QuicRecvStream` |
| 可觀測性 | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`、`EndpointStats`、`render_connection`、`render_endpoint` |

`WeightedScheduler.next_path(&paths)` 回傳 `Maybe<PathId>`，選取「先前選取次數與權重比值最低」的合格路徑（比值相同時依路徑順序）。已退役的路徑與權重為零的路徑會被略過；若合格集合為空則回傳 `Maybe.None`。

## 架構 {#architecture}

每個連線會在單一可感知取消的 `ConnectionPump.run` `loop` + `select` 迴圈中驅動 TX 封包組裝與節奏控制、RX 封包解密與訊框派送，以及遺失偵測／PTO 計時器（多工處理取消訊號、`sleep_until` 與 `UdpRecvFuture`），而非使用分離的任務：

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ 遺失偵測計時器       │<─── PTO / OnAck 回呼            │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│  應用程式寫入 ───> ┌─────────────────┐   節奏控制 ┌───────────────┐          │
│                   │  TX: 幫浦       │──────────> │ UdpTransport  │          │
│                   │  - 合併封包     │            │ .send(dgram)  │          │
│                   │  - 標頭保護     │            └───────────────┘          │
│                   │  - AEAD 封裝    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│  應用程式讀取 <---  │  RX: 幫浦       │<─── 資料報 ────────┘                  │
│                    │  - 標頭解保護   │                                      │
│                    │  - AEAD 解封   │                                      │
│                    │  - 訊框解碼     │                                      │
│                    │  - SM 派送     │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          連線狀態機（具型別） ──> 串流流控 ──> {MAX_DATA, MAX_STREAM_DATA}    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

三項設計承諾塑造了每一層架構：

1. **受檢的協定不變量** — 建構子與狀態轉換皆強制執行 ACK 範圍互斥性（`AckRanges`）、反放大限制（路徑驗證前 `sent <= 3 * received`）、啟用中 CID 上限（`CidPool`）、NewReno 最小壅塞視窗（`2 * MAX_DATAGRAM_SIZE`），以及 RFC 9000 §18.2 傳輸參數邊界。
2. **具型別的階段轉換** — `QuicConnectionSm<S>` 透過消耗先前狀態從 `Initial`、`Handshake`、`OneRtt`、`Closing` 推進至 `Draining`，使 1-RTT 訊框在交握完成前絕不可能被發出。
3. **單一迴圈取消機制** — `ConnectionPump.run` 在受 `CancellationToken` 保護的單一 `select` 迴圈中協同驅動 TX、RX 與復原計時器，使關閉時三者能一同乾淨地停止。

### 串流重組與 CID 輪替 {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` 回傳從下一個未讀取位元組開始的連續前綴，並附帶指出串流是否已達最終大小的旗標。出現缺口時會將較後的區塊暫存於緩衝區中，而重疊或重複的片段則確保每個位元組僅交付一次。
- `CidPool.on_new_connection_id(...)` 會在計入提議的退役項目後驗證啟用中 CID 上限；准許時回傳待退役序號，拒絕時則維持啟用中 ID 與退役高水位線不變。

## 協定不變量 {#protocol-invariants}

跨模組樹強制執行的關鍵 RFC 9000 / 9001 / 9002 不變量：

| 不變量 | 強制執行位置 |
| --- | --- |
| `VERSION_1`、`VERSION_2` 與 `VERSION_NEGOTIATION` 彼此互斥；GREASE 版本符合 `0x?A?A?A?A` | `core.net.quic.version` |
| `ConnectionId` 長度嚴格位於 `0..=20` 位元組內 | `core.net.quic.connection_id` |
| `AckRanges` 保持不重疊、嚴格遞減且間隔 ≥ 2 | `core.net.quic.ack_ranges` |
| 每個封包空間的封包編號配置嚴格單調遞增（`next_pn > largest_acked_sent`） | `core.net.quic.recovery.pn_space` |
| NewReno 壅塞視窗維持於 `2 * MAX_DATAGRAM_SIZE` 以上（RFC 9002 §7.2） | `core.net.quic.recovery.cc.new_reno` |
| 啟用中的對端 CID 數量絕不超過 `active_connection_id_limit` | `core.net.quic.cid_pool` |
| 驗證前的伺服器輸出滿足反放大限制（`sent <= 3 * received`） | `core.net.quic.path` |
| 傳輸參數滿足所有 RFC 9000 §18.2 邊界（`TransportParams.bounds_ok()`） | `core.net.quic.transport_params` |
| 閒置逾時期限依據 RFC 9000 §10.1 單調推進 | `core.net.quic.idle_timeout` |

## 高階用戶端／伺服器 API 與 UDP 傳輸 {#high-level-client-server-api-and-udp-transport}

針對應用程式碼，`core.net.quic` 匯出 `QuicConfig`、`QuicConnection`、`QuicListener` 與 `QuicStream`：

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

`core.net.quic.api` 另提供端點選項建構器（`QuicClientOptions`、`QuicServerOptions`）與分離串流半部（`QuicApiStream.into_halves()` -> 保留串流 ID 的 `(QuicSendStream, QuicRecvStream)`）。選項建構器公開 `transport_params()`（用戶端連線視窗 1 MiB、伺服器端連線視窗 10 MiB）；請注意，`core.net.quic.api` 中的 `QuicClient.connect` 與 `QuicServer.bind` 目前為未接線的虛設函式（stub），會回傳 `Result.Err(...)`（請改用 `core.net.quic.{QuicConnection, QuicListener}` 或 `connection_sm` + `RealUdpTransport` / `ServerListener`）。

在傳輸層：

- `RealUdpTransport.bind` 繫結一個 UDP 位址（繫結至連接埠 `0` 時，`local_addr()` 回傳系統指派的臨時連接埠）、產出完整資料報（`bytes()`、`peer_address()`、`ecn()`）、以 `TransportError.TooLarge` 拒絕超過 `max_datagram_size()` 的資料報，並在 `close()` 時釋放連接埠。`core.net.quic.transport.batch_io` 定義了批次 UDP 介面（`RealBatchUdp`、`BatchCapabilities`），但 Linux `recvmmsg`/`sendmmsg` 核心掛鉤目前尚未接線，會退回單一資料報 I/O。
- `ServerListener.bind` 透過 `receive_one().await` 與 `accept().await` 在單一 UDP socket 上多工處理連入連線，並將定址至原始 DCID 或伺服器所選 SCID 的重傳用戶端 Initial 封包正確路由。
- `SimNetwork` 提供具備可組態封包遺失的決定性記憶體內資料報網路，以供模擬測試使用（`with_reorder_rate_bp` 會儲存於 `SimNetwork` 上，但 `SimUdpTransport` 尚未套用亂序與延遲模擬）。

:::note{title="關於動態 TLS 憑證的直譯器說明"}
在 `ServerListener` 上釋放最後一個伺服器工作階段時，目前可能會在 UDP 連接埠釋放後於 boxed TLS 憑證上回報解構錯誤。
:::

## 降階使用 `connection_sm` {#dropping-down-to-connectionsm}

當將 QUIC 整合至自訂資料報層或 `SimNetwork` 時，請使用 `core.net.quic.connection_sm`。`QuicConnectionSm<S>` 透過消耗性轉換推進（`promote_to_handshake`、`promote_to_app`、`close`、`recv_peer_close`）。`core.net.quic.connection_sm.handshake_driver.HandshakeDriver` 透過 `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` 攝入 TLS 片段（`CryptoChunk` 位於 `core.net.quic.connection_sm.dispatch`），並透過 `completion()` 公開已驗證的完成結果。

| 事件迴圈步驟 | 進入點 |
| --- | --- |
| 剖析連入封包 | `parse_long_packet` / `parse_short_packet`（`core.net.quic.connection_sm.rx`） |
| 汲取外寄訊框 | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| 檢查交握是否完成 | `HandshakeDriver.handshake_complete() -> Bool`，接著呼叫 `promote_to_app` |
| 推進路徑計時器 | `path_control.on_timer(pm, now) -> TimerOutcome` |

## 壅塞控制 {#congestion-control}

三種控制器皆實作 `core.net.quic.recovery.cc.CongestionCtrl`：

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

- **`NewReno`**（`core.net.quic.recovery.cc.new_reno`）— RFC 9002 參考演算法，`connection_sm` 中的預設控制器。
- **`Cubic`**（`core.net.quic.recovery.cc.cubic`）— RFC 9438 三次方成長控制器。
- **`Bbr`**（`core.net.quic.recovery.cc.bbr`）— 具備視窗化頻寬與最小 RTT 濾波器的 BBR 狀態機（`Startup`、`Drain`、`ProbeBw`、`ProbeRtt`）。

## 可觀測性 {#observability}

使用來自 `core.net.quic.stats` 的具型別指標名稱，透過 `set_counter`（累計總量）與 `set_gauge`（例如平滑 RTT 等即時讀數）填入 `QuicStats`。`EndpointStats.merge_connection` 會跨快照加總計數器（避免重複合併相同的累計快照），並保留最新的非零量表（gauge）值。

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

端點樣本不攜帶連線標籤；彙總連線樣本則使用 `conn="aggregate"`。

## 深入解析頁面 {#deep-dive-pages}

- [訊框（RFC 9000 §19）](/zh-tw/docs/stdlib/net/quic/frames) — 全部 24 種 `QuicFrame` 變體、varint 編碼、觸發 ACK 與探測規則。
- [封包（RFC 9000 §17）](/zh-tw/docs/stdlib/net/quic/packets) — 長標頭 Initial / Handshake / 0-RTT / Retry、短標頭 1-RTT、版本協商、合併封包。
- [密碼學（RFC 9001）](/zh-tw/docs/stdlib/net/quic/crypto) — Initial 秘密值、AEAD 封裝／解封、標頭保護、Retry 完整性標籤、金鑰更新。
- [傳輸參數（RFC 9000 §18）](/zh-tw/docs/stdlib/net/quic/transport-params) — 完整參數目錄、邊界驗證、線路佈局。
- [復原機制（RFC 9002）](/zh-tw/docs/stdlib/net/quic/recovery) — 遺失偵測、RTT 估測器、PTO 退避、NewReno / CUBIC / BBR、節奏控制、PMTU 探索。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.net.quic`（傘狀模組） | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` 與 `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## 另請參閱 {#see-also}

- [`core.net.h3` / `core.net.http3`](/zh-tw/docs/stdlib/net/http3/) — 疊加於 QUIC 之上的 HTTP/3 與 QPACK。
- [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) — 承載於 QUIC `CRYPTO` 訊框內的 TLS 1.3 交握。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 整合 QUIC/HTTP/3 端點的 HTTP 伺服器框架。
