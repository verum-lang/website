---
sidebar_position: 1
title: core.net.quic — QUIC v1 傳輸層
description: RFC 9000 / 9001 / 9002 的純 Verum 實作，具備精化型別不變量與結構化並行幫浦架構。
locale: "zh-tw"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/zh-tw/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC v1 傳輸層 {#core-net-quic-quic-v1-transport}

涵蓋傳輸、密碼學與復原規格的純 Verum QUIC 第 1 版實作：

| 規格 | 標題 | 範圍 |
|------|------|------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC：基於 UDP 的多工安全傳輸協定 | 封包訊框、串流、流量控制、路徑驗證、CID 輪替 |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | 使用 TLS 保護 QUIC | Initial / Handshake / 1-RTT 封包保護、金鑰更新 |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC 遺失偵測與壅塞控制 | 觸發 ACK 封包記帳、PTO、NewReno、CUBIC、BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | HTTP 的可擴充優先順序配置方案 | 由 `core.net.h3.priority` 使用 |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | QUIC 的版本無關特性 | `version.vr` 常數與 GREASE 處理 |

此堆疊完全自給自足：無 C 相依性，也沒有任何內建函式跳脫口（intrinsic escape hatch）。`core.net.quic.transport` 針對 UDP 通訊端提供抽象，而 `core.net.quic.connection_sm` 透過 `nursery` 作用域的動作者（actor）驅動每個連線的狀態機，使 TX、RX 與遺失偵測計時器無法比連線存活更久（Verum 的結構化並行規則，規格 §4.4）。

## 模組導覽 {#module-map}

此模組依 RFC 章節邊界組織。每個模組都設有[不變量預算](#refinement-contracts)：只要型別系統能夠表達安全性質，就會透過精化（refinement）來達成——下列欄位即為已編譯的 `verum verify` 履行指標。

| 關注點 | 模組 | 關鍵型別 |
|---------|--------|-----------|
| 版本控制 | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| 連線 ID | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| CID 池 | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, NEW/RETIRE 管線處理 |
| 封包層 | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| 訊框編解碼器 | `core.net.quic.frame` | `Frame`（27 個變體）, `decode_frame`, `encode_frame` |
| ACK 區段 | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — 不重疊、遞減 |
| 傳輸參數 | `core.net.quic.transport_params` | `TransportParams`（RFC §18）, `encode`, `decode` |
| 密碼學 | `core.net.quic.crypto` | Initial/Handshake/1-RTT AEAD、標頭保護、Retry 完整性標籤 |
| 路徑驗證 | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE、防放大 |
| 路徑排程 | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| 串流狀態機 | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| 連線狀態機 | `core.net.quic.connection_sm` | 具型別階段（`Initial → Handshake → OneRtt → Closing`） |
| 無狀態重設 | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| 遺失與復原 | `core.net.quic.recovery` | `LossDetector`, RTT 取樣、PTO 排程 |
| 壅塞控制 | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | `CongestionCtrl` 協定 + 三種具體演算法 |
| 金鑰更新（RFC 9001 §6） | `core.net.quic.key_update` | `KeyUpdateSm`, 機密性／完整性限制 |
| 步調控制器（RFC 9002 §7.7） | `core.net.quic.pacer` | 權杖桶 `Pacer`, `PacerDecision` |
| 閒置計時器（§10.1） | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| 位址權杖（§8.1.3） | `core.net.quic.address_token` | 不透明 `Token`, AES-GCM 封裝 |
| 傳輸／UDP 幫浦 | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| 高階外觀介面 | `core.net.quic.api` | `QuicClient`, `QuicServer`, 使用者端建構器 |
| 可觀測性 | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | 計數器、匯出格式 |

`WeightedScheduler.next_path(&paths)` 傳回 `Maybe<PathId>`。它會選擇先前被選取次數與權重比值最低的合格路徑。相同比值則依路徑順序決定。共用排程器會在下一次呼叫選擇路徑前先累計每次選取次數。已退役的路徑與權重為零的路徑會被跳過。若合格路徑集合為空，則傳回 `Maybe.None`。

## 架構 {#architecture}

對每條連線而言，QUIC 執行三個並行關注點。純 Verum 幫浦將它們模型化為單一 `nursery` 作用域內的協同動作者（cooperative actor）——沒有其他東西能合法地比連線存活更久，這正是結構化並行證明得以成立的原因。

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ 遺失偵測計時器        │◀─── PTO / OnAck 回呼            │
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    app 寫入 ───▶ ┌─────────────────┐   步調控制  ┌───────────────┐          │
│                   │  TX：幫浦        │──────────▶│ UdpTransport   │          │
│                   │  ┌─ 合併 ───────│            │ .send(dgram)   │          │
│                   │  ├─ 標頭保護     │            └───────────────┘          │
│                   │  ├─ AEAD 封裝   │                                       │
│                   │  └─ 建構封包     │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│    app 讀取 ◀── ──│  RX：幫浦        │◀─── 資料報 ───────┘                    │
│                   │  ┌─ 開啟標頭     │                                       │
│                   │  ├─ AEAD 開啟   │                                       │
│                   │  ├─ 訊框解碼     │                                       │
│                   │  └─ SM 分派     │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│          連線 SM（具型別）       ──▶ 串流 FC ──▶ {MAX_DATA, MAX_STREAM_DATA}│
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

三項設計承諾塑造了每一層：

1. **精化型別不變量**：凡是可由機器檢查之處（§4.6 ACK 區段、§8.1.3 防放大、§5.1.1 作用中 CID 上限、RFC 9002 §7.2 cwnd 下限）皆使用精化型別。違規情況會在建構函式處失敗，而非等到對端才發生。
2. **具型別階段轉移**（`Initial → Handshake → OneRtt → Closing`）被編碼為連線狀態機的型別參數——編譯器會禁止在交握完成前傳送 1-RTT 訊框。
3. **單一 `nursery` 之外無共用可變狀態**。TX 佇列、RX 分派器與遺失偵測計時器在連線的作用域中互為兄弟；取消連線會以原子方式同時取消這三者。

### 接收串流與輪替連線 ID {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` 傳回從下一個未讀位元組開始的連續前綴，以及一個指示是否已達最終大小的旗標。存在間隙時會將後續位元組保留在緩衝區中。重疊與重複的片段會確保每個位元組僅交付一次，包含當新片段連接起兩段已緩衝的資料流時亦然。

`CidPool.on_new_connection_id(...)` 會在計入擬議的退役項目後檢查作用中數量上限。成功納入會傳回需要退役的序號；遭拒絕的納入則會保留現有的作用中 ID 與退役基準線（retirement watermark）。

## 精化契約 {#refinement-contracts}

十項不變量（V1–V10）推動 QUIC 協定正確性的保證——版本互斥、連線 ID 長度邊界、ACK 區段單調性、封包編號單調性、NewReno 視窗下限、作用中 CID 上限、防放大比例、傳輸參數對端位址有效性與邊界，以及 X.509 憑證鏈驗證。每一項皆編碼於型別中並由 `verum verify` 履行證明：

| # | 不變量 | 模組 | 定理檔案 |
|---|-----------|--------|--------------|
| V1 | 版本常數互斥 | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` 不重疊、嚴格遞減、間隙 ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent`（PN 單調性） | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE`（RFC 9002 §7.2） | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | 路徑驗證前 `sent ≤ 3 · received` | `path` | `v7_anti_amp_theorem.vr` |
| V8 | 傳輸參數 peer_addr 有效（IPv4/IPv6） | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | 傳輸參數邊界（§18.2） | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | 閒置計時器單調性 | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

在遞移匯入 `core.net.quic` 的專案上執行 `verum audit --framework-axioms`，即可查看這些證明的完整可信邊界；每條定理的外部引用（RFC 編號、所諮詢的定理證明器）皆會在該稽核報告中呈現。

## 使用高階外觀介面 {#using-the-high-level-facade}

`core.net.quic.api` 匯出了端點選項建構器以及串流控制代碼型別 `QuicApiStream`、`QuicSendStream` 與 `QuicRecvStream`。`QuicApiStream.into_halves()` 會在兩個半部上保留相同的串流 ID。

兩個選項建構器皆公開 `transport_params()`，提供本機端點所宣告接收限制的唯讀檢視。用戶端宣告 1 MiB 連線視窗，伺服器則宣告 10 MiB。對端經認證的參數將確立傳送端的初始額度。

用戶端外觀介面在名稱解析成功後會回報 `QuicClientError.Handshake`。伺服器外觀介面則會回報 `QuicServerError.Bind`。關於編碼本機宣告的詳細說明，請參閱[QUIC 傳輸參數](/zh-tw/docs/stdlib/net/quic/transport-params)。

在 UDP 層，`RealUdpTransport.bind` 會繫結通訊端位址，而 `local_addr()` 會傳回所指派的連接埠（包含呼叫端要求連接埠 0 時的實際配置結果）。每次成功的 `recv()` 皆傳回一個完整的資料報。可在結果上使用 `bytes()`、`peer_address()` 與 `ecn()`。大於 `max_datagram_size()` 的資料報會產生 `TransportError.TooLarge`。呼叫 `close()` 會消耗該端點並釋放其連接埠。

`ServerListener.bind` 會在各條連線之間共用同一個已繫結的 UDP 端點。呼叫 `receive_one().await` 以處理單一資料報。當容量允許時，經認證的用戶端 Initial 會建立一條連線，其 ACK 來自監聽器已繫結的連接埠。在交握進行期間，來自同一對端的重傳 Initial 可定址至其原始目的地 ID 或伺服器 ID。`accept().await` 會等待 TLS 驗證 Finished 訊息。在 UDP 連接埠釋放之後，釋放最後一個工作階段可能會針對裝箱的（boxed）TLS 憑證回報解構錯誤。

## 降階至連線狀態機 {#dropping-down-to-the-connection-sm}

當 QUIC 之下承接的是自訂傳輸層（例如非 UDP 資料報層或記憶體內 `SimNetwork`）時，`core.net.quic.connection_sm` 中的具型別狀態機即為進入點。`QuicConnectionSm<S>` 在其型別參數中編碼了交握階段——從 `QuicConnectionSm<Initial>` 開始，並在透過 `promote_to_handshake`（`QuicConnectionSm<Handshake>`）、`promote_to_app`（`QuicConnectionSm<OneRtt>`）、`close`（`QuicConnectionSm<Closing>`）與 `recv_peer_close`（`QuicConnectionSm<Draining>`）進行狀態轉移時消耗先前的狀態。由於每次轉移都會傳回不同的型別，編譯器會以靜態方式強制執行交握推進順序，而非在迴圈中檢查可變的布林旗標。

借用 `HandshakeDriver` 的事件迴圈透過 `driver.receive_crypto_chunk(chunk)` 送入收到的 TLS 位元組，並透過來自 `core.net.quic.connection_sm.dispatch` 的 `CryptoChunk.new(space, offset, bytes)` 建構每個片段。每個封包編號空間維護獨立的位元組位移；驅動程式會緩衝不完整的 TLS 訊息，預期在 `Handshake` 空間中收到對端的 `Finished` 訊息，並在驅動程式存活期間透過 `driver.completion()` 公開已驗證的結果。

| 事件迴圈步驟 | 進入點 |
|---|---|
| 解析入站封包 | `parse_long_packet` / `parse_short_packet`（`core.net.quic.connection_sm.rx`） |
| 排空出站訊框 | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| 檢查交握是否完成 | `HandshakeDriver.handshake_complete() -> Bool`，接著呼叫 `promote_to_app` |
| 推進路徑計時器 | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` 提供具決定性的記憶體內封包遺失注入器，用於在任意遺失模式下對狀態機進行單元測試（`vcs/specs/L2-standard/net/quic/`——每個 RFC 合規要點皆有一個由 SimNetwork 驅動的情境）。

## 壅塞控制 {#congestion-control}

三種演算法皆實作了相同的 `CongestionCtrl` 協定：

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

- **NewReno**（`core.net.quic.recovery.cc.new_reno`）— RFC 9002 參考控制器，一致性測試的預設選擇。不變量 V5（`cwnd ≥ 2·MAX_DATAGRAM_SIZE`）會在每次視窗更新時接受機器檢查。
- **CUBIC**（`core.net.quic.recovery.cc.cubic`）— RFC 9438 實作，符合 BSD/Linux 部署的演算法。立方成長視窗函式經過精化處理，使切線僅使用定點算術進行求值。
- **BBR**（`core.net.quic.recovery.cc.bbr`）— BBRv1 階段（Startup、Drain、ProbeBw、ProbeRtt），搭配頻寬／最小 RTT 濾波器。

只要使用不同的 `CongestionCtrl` 實作來建構連線狀態機即可切換控制器——狀態機對該協定具有泛型性。

## 可觀測性 {#observability}

應用程式將其收集的量測值填入 `QuicStats`。累積總量請使用 `set_counter`，而平滑 RTT 等取樣值則請使用 `set_gauge`。兩項操作皆接受來自 `core.net.quic.stats` 的具型別指標名稱。新的快照起始值為零。

`EndpointStats.merge_connection` 會加總提供給它的快照計數器。對於每個量表（gauge），它會保留最近一次非零的讀數。因此，將同一份累積快照合併兩次會使總計被計算兩次。端點計數器與作用中連線量表會分開記錄。

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

端點樣本不附帶連線標籤。彙總的連線樣本則使用 `conn="aggregate"`。

## 測試鷹架 {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — 具決定性的記憶體內 UDP 替代方案，支援可組態的遺失率、重排視窗與延遲分佈。
- RFC 9001 §A.1–§A.5 已知答案測試（Initial 密鑰、Retry 完整性標籤、AES-128 與 ChaCha20 的標頭保護遮罩）全數位於 `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`。
- RFC 9000 §A.1 變長整數編碼往返測試 — 請參閱 `vcs/specs/L2-standard/encoding/run_quic_varint.vr`。

## 另請參閱 {#see-also}

- [`core.net.h3`](/zh-tw/docs/stdlib/net/http3/) — 建構於其上的 HTTP/3 + QPACK。
- [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) — `connection_sm` 透過 CRYPTO 訊框路徑使用的 TLS 1.3 交握驅動程式。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 建構於其上的連線池、健康檢查與斷路器（與傳輸層無關）。

## 深入頁面 {#deep-dive-pages}

上述導覽提供了介面概觀；以下專屬頁面涵蓋各個子系統的位元組精確線路佈局、精化契約與 KAT 檔案參考：

- [訊框（RFC 9000 §19）](/zh-tw/docs/stdlib/net/quic/frames) — 全部 20 種訊框型別 + DATAGRAM、變長整數大小分類、觸發 ACK 與探測分類。
- [封包（RFC 9000 §17）](/zh-tw/docs/stdlib/net/quic/packets) — 長標頭 Initial / Handshake / 0-RTT / Retry、短標頭 1-RTT、版本協商。
- [密碼學（RFC 9001）](/zh-tw/docs/stdlib/net/quic/crypto) — Initial 密鑰、標頭保護（AES-ECB + ChaCha20）、Retry 完整性標籤。
- [傳輸參數（RFC 9000 §18）](/zh-tw/docs/stdlib/net/quic/transport-params) — 19 個線路參數、V9 邊界定理、編碼／解碼規範。
- [復原（RFC 9002）](/zh-tw/docs/stdlib/net/quic/recovery) — 遺失偵測、RTT 估計器、PTO 退避、NewReno / CUBIC / BBR。

## 實作狀態 {#status}

導覽中列出的所有模組皆有純 Verum 實作，而一致性覆蓋率因子模組而異（在一致性清單中標記為 `stable`、`partial`、`regression-only` 或 `unverified`）。`unverified` 列代表尚無記錄在案的一致性結果，既非通過亦非失敗。請直接在 `core-tests/INVENTORY.md` 中查看模組列表：

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

驗證義務 V1–V10 的精化定理檔案分佈於 `vcs/specs/L2-standard/` 下的三個一致性目錄：

- `net/quic/` — `v3`、`v4`、`v5`、`v6`、`v7`、`v9`
- `net/tls13/` — `v1`、`v2`、`v8`
- `security/x509/` — `v10`

`SimNetwork` 為整合測試提供具決定性的重播，而 `core.net.quic.transport.batch_io` 在 Linux 上公開了 `recvmmsg` 與 `sendmmsg`。CUBIC 與 BBR 遵循 RFC 9438 與 draft-ietf-ccwg-bbr。
