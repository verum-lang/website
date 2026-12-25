---
sidebar_position: 12
title: "確定性模擬測試"
description: "TigerBeetle 等級的品質工程。具備種子化時鐘、亂數產生器、可注入混沌的模擬網路，以及來自單一種子的逐位元重播。能捕捉單元測試無法發現的邏輯錯誤。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/zh-tw/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

確定性模擬測試（Deterministic Simulation Testing，簡稱 DST）是許多頂尖系統背後備受低估的品質保障機制：例如 TigerBeetle 以 1000 核心 VOPR 每日執行相當於 2,000 年的模擬時間、FoundationDB 近乎為零的客戶端漏網缺陷率，以及 Antithesis 的商業確定性虛擬機器管理程式。

對於像 Weft 這樣以「建構即驗證（verifiable-by-construction）」為目標的框架而言，SMT 負責捕捉實作缺陷，而 DST 則負責捕捉規格中的邏輯缺陷。

原始碼：`core/net/weft/dst.vr`。

## 為什麼需要 DST？ {#why-dst}

單元測試能證明實作在測試作者想得到的情況下符合規格，但它們往往會漏掉：

- 監督樹（supervisor tree）中的競爭條件（OneForAll 在同時發生失敗時以「錯誤」順序重啟子任務）。
- 在混沌延遲下，取消寬限期屆滿時發生的任務洩漏。
- 當上游極慢且請求抵達率極高時，背壓路徑中的記憶體不足（OOM）。
- 在同時發生逾時與關閉的情況下，連線池重複使用的一致性問題。

DST 將三種非確定性來源替換為種子化的替代實作：

1. **時間** — `TestClock` 回傳模擬時間，而非真實系統時鐘。
2. **隨機性** — `SeededRng` 為所有需要亂數的元件提供來源（負載平衡抖動、退避時間、子協定選擇、HPACK 決策）。
3. **網路** — `SimNetwork` 將 `TcpStream` 替換為具備延遲、封包遺失、亂序與網路分割注入旋鈕的模擬通道。

此外還有一個 `TaskSchedule`，強制每個輪詢／讓出（poll / yield）事件的順序都符合種子化的交錯排程 — 兩個相同的種子能逐位元重現完全一致的執行過程。

## `TestClock` — 種子化時間 {#testclock-seeded-time}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

在 DST 測試內部，每次呼叫 `Instant.now()` 都會回傳模擬時間。`TestClock.advance` 會推進模擬進度，並觸發期限落在該推進視窗內的所有計時器。

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — 確定性亂數 {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

可重現性保證：相同的種子在跨執行、跨建置與跨平台上都會產生相同的位元組串流。模擬器使用單一 RNG 執行個體並將其串接至每個消費者，因此亂數消耗的順序本身就是確定性排程的一部分。

## `NetworkEvent` — 混沌原語 {#networkevent-chaos-primitives}

```verum
// 一個事件代表「單一操作」會發生什麼事，而非附帶機率的規則 —
// 機率定義在 SimNetworkConfig 中，且事件串流已為該操作完成擲骰。
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // 丟棄此次傳送或接收
    | Reorder                         // 與下一個待處理操作交換順序
    | LatencySpike(Duration)          // 單次長延遲
    | PeerPartition { until_ms: Int } // 與對端完全網路隔離
    | PeerReset;                      // 強制對端送出 RST
```

`PacketLoss` 與 `Reorder` 不攜帶任何參數：當事件物件產生時，此操作的命運就已經決定。`PeerPartition` 會將對端隔離至指定期限，而非切分一組具名端點 — 模擬器僅模擬單一連線，因此沒有 `side_a`／`side_b` 清單。

網路事件會被串流送入模擬器。模擬器會依序且確定性地將它們套用至可用位元組上。

```verum
// 使用千分比整數（per-mille）而非浮點數機率：
// 接收種子的確定性模擬器不得透過比較浮點數來決定是否丟棄封包。
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // 安靜模式：100 us、無遺失
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0.5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0.1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opaque */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## 排程器 {#schedulers}

`TaskSchedule` 定義哪一個任務取得下一個 `poll` 時槽：

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

測試可以選擇排程器（輪詢制用於公平性，隨機排程用於混沌測試）搭配種子，以驅動整體的任務交錯執行。

## `WeftSimulator` — 進入點 {#weftsimulator-the-entry-point}

```verum
// 沒有 `scheduler` 欄位 — 確定性來自種子化的時鐘與 rng，
// 且沒有需要傳入的 TaskSchedule。
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // 安靜網路
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // 混沌網路
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // 在模擬器內執行使用者應用程式
    public fn advance(&self, by: Duration);              // 步進模擬
    public fn check<F>(&self, predicate: F);             // 記錄要檢查的屬性
    public fn invariants_ok(&self) -> Bool;              // 所有檢查是否全程成立
    public fn assert_invariant<F>(&self, predicate: F);  // 單次斷言
}
```

## 屬性測試模式 {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` 恰好有三個欄位 — clock、rng、network — 且
    // 由單一種子驅動三者，這正是讓執行得以重播的關鍵：
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...或使用 `SimConfig.chaos_from_seed(seed)` 取得遺失 + 延遲 +
    // 亂序 + 分割的預設組合。若要手動微調：
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // 這裡沒有 `run` 也沒有 `assert_invariant`。由「呼叫端」驅動：
    // `advance(by: Duration)` 會推進種子化時鐘並遞增 tick 計數器，
    // 而 `check` 會記錄違規而不中止執行。
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` 接收一個無參數（NULLARY）
    // 閉包 — 它不會傳入模擬器本身，因此述詞會自行捕獲所需狀態。
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` 只負責「記錄」；最後再詢問結果，並回報 tick 計數，
    // 以便將失敗的種子精確重播到發生錯誤的步數。
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

模擬器設定使用以下型別與方法：

* 網路欄位接收的是 **`SimNetworkConfig`**，而非 `SimNetwork`。`SimNetwork` 是另一個子系統（`core/net/quic/transport/abstraction.vr`，QUIC 資料報模擬器）中的不同型別，且沒有 `with_events`。Weft DST 的控制旋鈕是 `SimNetworkConfig`，具備 `default()` / `chaos()` 預設組合與各維度建構器；
* `SimConfig` **沒有 `scheduler` 欄位**。排程策略是一個獨立物件 — `RoundRobinSchedule.new()` 或 `RandomSchedule.new(rng)` — 產生的 `TaskSchedule` 會傳遞給執行過程，而非設定物件。

每次迭代流程：

1. 產生一個新的種子。
2. 從該種子產生事件清單與排程。
3. 在模擬器內啟動使用者的伺服器應用程式。
4. 驅動模擬直到完成（佇列清空、無待處理計時器、所有產生的任務皆已完成）。
5. 評估不變量。若失敗則傾印種子以供重播。

## 屬性目錄 {#property-catalogue}

DST 模組會依符號名稱預先註冊框架的規範性屬性，以便 CI 叢集彙總失敗率：

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

新的不變量只要加入此處即可納入目錄 — 這就是「註冊」步驟。

## 從種子重播 {#replay-from-seed}

當屬性失敗時，模擬器會傾印：

- 種子，
- 排程追蹤記錄，
- 網路事件串流，
- 最終狀態快照。

使用相同種子進行第二次呼叫即可逐位元重現該失敗。模擬器包含一個縮減階段（shrinking pass），能在保留屬性違規的前提下，確定性地將事件清單縮減至最小。

## CI 規模目標 {#ci-scale-targets}

預期的執行頻率：

| 管線 | 迭代次數 | 實際耗時 | 頻率 |
|---|---|---|---|
| 每次 PR | 每個屬性 1,000 個獨立種子 | 約 10 分鐘 | 每個 PR |
| 每日夜間 | 每個屬性 1,000,000 個種子 | 在 64 核心叢集上約 6 小時 | 每日夜間 |
| 持續執行 | 無上限，分散於 1000 核心叢集 | 24/7 背景執行 | 永久啟用 |

反例會提交至迴歸測試語料庫，讓未來的建置優先重新執行容易失敗的種子。

## 與混沌工程的差異 {#differences-from-chaos-engineering}

| 面向 | 真實混沌測試（如 Jepsen） | DST |
|---|---|---|
| 速度 | 真實掛鐘時間 | 快 1000 倍（無 I/O） |
| 確定性 | 非確定性，難以重播 | 逐位元精確重播 |
| 資源成本 | 多節點叢集 | 單一程序 |
| 範疇 | 分散式系統層級 | 單一程序正確性 |
| 最適合 | 維運行為、真實世界延遲 | 邏輯不變量、競爭條件 |

兩者皆有價值。DST 位於上游 — 它能在任何真實混沌測試浪費時間之前，先捕捉單元測試遺漏的錯誤。

## 狀態 {#status}

- **實作**：模擬器原語（`TestClock`、`SeededRng`、`SimNetworkConfig`、`TaskSchedule`、`WeftSimulator`）皆已實作；分散式多節點 CI 執行、各屬性語料庫自動策展與反例縮減尚未實作。
- **一致性**：`dst_basic` 測試通過。

## 相關文件 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [監聽器](./listener)
- [背壓](./backpressure)
