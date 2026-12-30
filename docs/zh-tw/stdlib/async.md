---
sidebar_position: 1
title: "async（非同步）"
description: Future、任務、通道、串流、計時器、nursery、select 與平行輔助函式。
status: partial
status_detail: "一致性涵蓋率依 API 與後端而異。部分非同步程式可編譯並在原生環境執行，但這並不代表每個執行器、期限、取消或資源清理路徑皆已達到同等支援。本頁所列的 LocalExecutor 呼叫順序一旦有任務需要驅動便會觸發 panic，且 block_on 亦會失敗；使用 spawn 並對控制代碼執行 await 則可正常運作——詳見 LocalExecutor 一節。"
locale: "zh-tw"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/zh-tw/docs/stdlib/async"
---

# `core.async` — 非同步執行 {#core-async-asynchronous-execution}

**後端檢查：** 直譯器的 HTTP 檢查涵蓋二進位回應、標頭期限、讀取前取消，以及針對緩慢到達標頭的整體期限。這套完整的 HTTP 路徑目前缺乏原生 AOT 驗證。原生檢查涵蓋及早處理函式成功、具型別錯誤以及已捕捉的 panic；但它們並不保證一般取消或資源清理的正確性。請參閱[及早非同步求值](/zh-tw/docs/language/async-concurrency#async-functions)與[守衛生命週期](/zh-tw/docs/language/async-concurrency#mutex-rwlock)。

位於 **Ring 3（`runtime`）**的完整非同步工具組：`Future` 協定、執行器、通道、非同步串流、計時器與間隔（interval）、結構化並行（`nursery`）、競速（`select`）、非同步 I/O 協定、panic 邊界、診斷資訊、斷路器、重試策略與平行輔助函式。

## 選擇非同步原語 {#choosing-an-async-primitive}

請優先選用符合您協作模式的高階原語；僅在實作自訂 Future 或串流時，才需降階至下方的 `Poll<T>` 與 `Waker`。

| 需求 | 使用項目 | 模組 |
|---|---|---|
| 單一非同步操作 | `async fn` + `.await` | 語言內建 + `core.async.future` |
| 作用域限定的並行子任務 | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| 分離的背景任務 | `spawn` + `JoinHandle<T>` | `core.async.task`、`core.async.spawn_with` |
| 點對點訊息傳遞（MPSC／有界） | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| 一對多扇出（fan-out）事件 | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| 競速多個非同步分支 | `select { ... }` / `Either<A, B>` | `core.async.select` |
| 非同步值序列 | `Stream` / `AsyncIterator` | `core.async.stream`、`core.async.async_iterator` |
| 限制並行操作數量 | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| 休眠、逾時或週期性滴答（tick） | `sleep`、`timeout`、`Interval`、`Backoff` | `core.async.timer`、`core.async.interval`、`core.async.backoff` |
| 在明確 Future 內隔離 panic | `panic_safe(future)` | `core.async.panic_fence` |

## 快速入門 {#quick-start}

直接撰寫 `async fn` 與 `.await`，或在實作自訂 Future 時組合具型別的 `Poll<T>` 狀態機：

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## 模組狀態 {#module-status}

每個 `core.async.*` 模組都帶有明確的一致性狀態，用來說明該 API 介面的實測涵蓋率與後端適用範圍。此狀態是該模組 API 介面在 `verum test --interp`（Tier 0 VBC 直譯器）與 `verum test --aot`（Tier 1 LLVM AOT，`--test-threads 1`）下由 `core-tests/async/<module>/` 實際測試所得的真值表。

| 狀態 | 意義 |
|---|---|
| **complete** | 包含 **stable** 的所有要求，再加上一致性清單為最高等級所設定的涵蓋標準：由性質測試固定代數定律、完成跨標準程式庫整合驗證，並已落實或分派該模組的稽核結果。達成此等級亦須在直譯器與原生 AOT 後端兩者都通過端對端檢查；僅有 **stable** 並不足以代表達成此標準。 |
| **stable** | 所涵蓋的測試套件在直譯器下通過。原生涵蓋率必須另外說明；此狀態並不代表前後端具備同等能力。請參閱[共用狀態慣例](./status-convention.md#status-keywords)。 |
| **partial** | 僅有部分 API 具有實測涵蓋率。使用前請先查閱特定後端的限制；單憑某項測試通過或未被忽略，並不足以作為正式環境的安全性保證。 |
| **regression-only** | 模組受限於上游標準程式庫或語言層級缺陷。公開 API 測試無法通過；僅有標記為 `@ignore` 的迴歸測試用來固定已知的失敗模式。請勿於正式環境使用。 |
| **undocumented** | 本參考文件中的說明具有權威性，但該模組未納入 `core-tests/` 一致性測試套件；執行期細節請查閱原始碼宣告。 |
| **unverified** | 一致性測試套件尚未對該模組執行，因此此列不代表任何實測結果。與 **undocumented** 不同：該模組**已**納入 `core-tests/`，但一致性清單中尚未記錄任何結果。 |

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — 單元、性質、整合與作為防護欄的迴歸測試套件涵蓋此雙態代數。 |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` 會比較資料位址與兩個喚醒回呼。複製出的副本與其來源比較結果為相等。兩個獨立建構的 `noop_waker()` 值在直譯器中可能比較為不相等。 |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — 建構、`SelectResult` 變體與 `Maybe` 互通。自我驅動的 Future 可回傳擁有權值或為呼叫端持有的參考。泛型 join 與 select 則有額外的所有權限制。 |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — `BackoffStrategy` 變體、比對涵蓋率，以及由 `random_u64` 支撐的 `Backoff` 抖動延遲產生器（`exponential_no_jitter`、`exponential_full_jitter`、`exponential_decorrelated`、`fibonacci_full_jitter`）在 `--interp` 下通過測試。 |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — 任務身分識別與 join-error 代數已有重點測試涵蓋；完整的排程器執行仍受限於執行期整合。 |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — `TaskLifecycleState` 生命週期變體、分割、終止狀態分類與 `List` 直方圖。純資料型別模組——無執行期相依性。 |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — 處於待定狀態的觀察者可替換其 Waker 或在被丟棄時取消註冊。取消動作會在呼叫回呼前喚醒已註冊的觀察者並發布取消原因。 |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — `TrySendError` 與 `TryRecvError` 變體代數、酬載復原與重試訊號分類。 |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`、`TryRecvResult<T>`、`LagPolicy` 與 `Maybe` 互通。 |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`、`SelectError` 與競速結果記錄。 |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — `NurseryErrorBehavior` 策略與優先順序／嚴重性排序。 |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`、`IsolationLevel`、`Priority` 排序與重新啟動分類。 |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — `CircuitState` 斷路器生命週期（`Closed` → `Open` → `HalfOpen` → `Closed`）與嘗試次數分類。 |
| `executor.vr`      | **partial**（組態介面） | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — 組態介面在 `--interp` 下通過：`RuntimeBuilder` 建構、其設定器與完整建構鏈、`AsyncRuntimeConfig` 預設組（`default` / `cpu_bound` / `io_bound`）及其設定器介面、建構器的批次容器，以及預設組所遵守的代數定律。即時 `block_on(future)` 來回測試則缺乏原生執行期同等支援。 |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — 單元、性質、整合與迴歸測試套件在 `--interp` 下通過，涵蓋 `size_hint` 在 empty / once / repeat 邊界的定律、輪詢迴圈耗盡後的黏著性、透過 `stream_from_fn` 由產生器驅動的終止、透過手動輪詢驅動器排空 `List`，以及複製泛型元素。對鏈式配接器（彼此套用的 `map` / `filter` / `take`）的涵蓋率仍受限於受約束的 `implement` 分派而維持為部分涵蓋。 |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — 與執行期綁定；需要執行器測試平台涵蓋 |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — `Sleep`、`SleepUntil` 與 `Delay` 的建構介面、`TimerInterval` 的立即與首次滴答（tick）分割、防彈跳（debounce）與節流（throttle）狀態機來回測試、拒絕非單調遞增的時間點、跨代表性間隔的重設後取得，以及 `TimeoutError` 相等性。 |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — 阻塞式 `Interval.tick()` 的飄移補償、`AsyncInterval` 建構子、`reset()` 與負週期夾限（clamp）；即時 `AsyncInterval` 串流輪詢需要作用中的執行器。 |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`、`AsyncWrite`、`AsyncBufRead`，以及擁有權 `WriteFuture<W>` 在待定、部分進展、`WriteZero` 與 I/O 錯誤下的輪詢。 |
| `parallel.vr` | **partial**（直譯器） | 集合輔助函式會依序處理元素。直譯器支援具有所有權的捕捉，並拒絕在訪客函式中捕捉可變的堆疊變數。[集合測試](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial**（直譯器） | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — 使用 `panic_safe(future)` 包裝明確的 Future。待定狀態的輪詢可重試。就緒的輪詢會回傳 `Result.Ok(value)`，而內部輪詢期間發生的 panic 會回傳帶有訊息與選用位置的 `Result.Err(info)`。兩種結果都會結束該圍欄（fence）。再次輪詢將會觸發 panic。圍欄會保留其內部 Future 直到圍欄被丟棄，因此就緒的值可以借用該 Future。 |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — 佇列式取得、取消、許可歸還與關閉行為。 |
| `async_iterator.vr`| **complete**（協定介面） | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — 單元、性質、整合與迴歸測試套件在直譯器下通過。涵蓋掛載 `AsyncIterator` 與 `IntoAsyncIterator`、具協定約束的泛型（`A: AsyncIterator`、`B: IntoAsyncIterator + Clone`）、`IntoAsyncIterator` 自我轉換的全面實作（blanket impl）、函式邊界上的關聯型別投射 `B.IntoAsyncIter`，以及 `List<A: AsyncIterator>` 來回簽章。目前不提供 `Stream`→`AsyncIterator` 的全面實作；每個 `Stream` 形狀的型別皆在其所屬模組中各自提供直接的 `AsyncIterator` 實作。 |
| `intrinsics.vr`    | **partial**  | [輪詢測試](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) 涵蓋就緒酬載、待定中的 Future 與呼叫端提供的喚醒通知。`spawn` 與 `sleep` 操作需要已組態的執行器。 |

### 後端涵蓋範圍 {#backend-coverage}

一個基本的及早非同步程式可編譯為原生執行檔：

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` 會產生一個原生二進位檔，其記錄輸出為 `async=42`。這項對照驗證確立了基本的及早非同步執行能力，而非完整的執行器或資源清理正確性。

取得號誌許可會消耗一個名額。明確釋放與離開作用域兩者都會歸還該名額一次。等待者依佇列順序取得許可。若已受通知的等待者在取得許可前被丟棄，則會喚醒下一個存活的等待者。關閉號誌會以 `SemaphoreError.Closed` 喚醒所有待決的取得者。

## `Poll<T>` — 雙態代數 {#poll-the-two-state-algebra}

> **狀態：partial。**
> 在直譯器（`--interp`）與 AOT（`--aot --test-threads 1`）下由單元、性質、整合與作為防護欄的迴歸測試套件涵蓋。
> 涵蓋具代表性 `Int` 酬載領域上的 `Functor` 形狀定律（恆等律、合成律、`Pending` 作為吸收元素）、`Maybe` 同構來回轉換，以及 `Eq` / `Clone` / `Default` 協定。
> 一致性測試套件：
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll)。

基礎的輪詢狀態代數。標準程式庫中的每個非同步介面（`Future.poll`、`Stream.poll_next`、`AsyncIterator.poll_next`、取消檢查等）都回傳 `Poll<T>` 作為其熱路徑完成訊號。

```verum
public type Poll<T> is
    | Ready(T)      // 計算完成並帶有值
    | Pending;      // 尚未完成——呼叫端必須重新輪詢
```

### 述詞 {#predicates}

```verum
p.is_ready() -> Bool         // O(1)，內聯
p.is_pending() -> Bool       // O(1)，內聯；is_ready ⊕ is_pending = true ∀ p
```

### 函子映射 {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` 是吸收元素：對任何 `f` 而言 `Pending.map(f) == Pending`，且絕不會呼叫該閉包。`Ready(t).map(f)` 則會具體化為 `Ready(f(t))`。

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### 擷取 {#extraction}

```verum
p.unwrap(self)            -> T                  // 若為 Pending 則觸發 panic
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` 是通往 `Maybe<T>` 的標準橋樑：`Ready(t) ↔ Some(t)` 且 `Pending ↔ None`。反向轉換則是下方的 `From<Maybe<T>>` 實作；兩者在可觀察介面上共同構成 `Poll<T>` 與 `Maybe<T>` 之間的結構同構。

### 轉換 {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **建構 `Poll.Ready`。** 僅提供 `From<Maybe<T>> for Poll<T>`，如此從 `Maybe<U>` 的轉換便絕不會與泛型的 `From<T>` 全面實作重疊。要包裝具體值時請直接寫 `Poll.Ready(value)`；這既明確、無歧義，且會直接降階（lower）為變體建構子。

### `Poll<Result<T, E>>` — 非同步結果組合 {#poll-async-result-composition}

`map_ok` / `map_err` 定義於 `Poll<Result<T, E>>` 形狀上，讓 `Output` 為 `Result<T, E>` 的非同步函式無需中介解構即可組合。

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Ready(Ok(t)) 的簡寫
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Ready(Err(e)) 的簡寫

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` 在兩個分支上依然是吸收元素：`Pending.map_ok(f) == Pending` 且 `Pending.map_err(f) == Pending`。`Ready(Err(e)).map_ok(f) == Ready(Err(e))`（不會重新包裝）；`map_err` 亦對稱適用。

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### 協定實作 {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // 依據 Ready/Pending 的結構相等性
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### 代數定律 {#algebraic-laws}

全部由 `core-tests/async/poll/property_test.vr` 固定：

| 定律 | 敘述 |
|---|---|
| **函子恆等律** | `p.map(\|x\| x) == p` |
| **函子合成律** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending 吸收 map** | `Pending.map(f) == Pending` |
| **Maybe 來回轉換** | `Poll.from(p.ready()) == p` |
| **Result 分支保留** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`；`map_err` 對稱 |
| **Eq 自反性 / 對稱性 / 遞移性** | 雙變體載體上的標準相等性定律 |
| **Default 不變性** | 對每個酬載型別而言 `Poll.default() = Pending` |

### 模式比對 {#pattern-matching}

`Poll<T>` 在兩個分支上即可窮舉；針對常見的複合模式，可與 `Maybe` 或 `Result` 巢狀搭配：

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## `Future` 協定 {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` 會在輸入 Future 產生 `Ready` 時呼叫其回呼函式一次。例如，假設 `reading` 兩度產生 `Pending`，接著產生 `Ready(41)`。若 `adjust` 將整數加上 `32`，則 `reading.map(adjust).await` 會回傳 `73`。

`FutureExt.block()` 會消耗該 Future 並以無動作（no-op）的 Waker 進行輪詢。在收到 `Pending` 後，它會讓出目前執行緒並再次輪詢。請將它用於在連續輪詢中能自行推進進度的 Future；對於需要 I/O 事件、計時器或通道來喚醒的 Future，請使用非同步執行期。

Future 可以回傳由其呼叫端提供的參考。例如，持有 `source: &Int` 的 Future 可以在更新 `Bool` 欄位時回傳 `Pending`，接著回傳 `Poll.Ready(self.source)`。呼叫端必須在使用結果期間保持原本的整數存活。指向已被消耗之 Future 自身欄位或暫時輪詢上下文的參考，不能逃逸出 `block()`。

當具體的 Future 回傳由呼叫端提供的參考時，`.await` 會在 `Pending` 與 `Ready` 之間保留該參考的生命週期。如果 `poll` 回傳 `&self.value`，請將該 Future 保存在區域繫結中，並在再次輪詢或修改該 Future 之前使用該參考。

在直譯器中，對暫時的 Future 執行 `.await` 會在輪詢回傳 `Ready` 或拋出例外時丟棄它一次。呼叫端會收到原本拋出的值。對具名 Future 執行 `.await` 則會讓它保持存活，直到其擁有者丟棄它為止。

對型別為 `F: Future` 的參數執行 `.await` 時，會呼叫其選定的 `poll` 方法。泛型非同步函式可以轉送該 Future 並回傳 `F.Output`。若結果借用了呼叫端的值，請讓該值保持存活直到結果的最後一次使用為止。在原生程式碼中，對 `select` 分支所捕捉的參考進行解參考可以回傳其位址。

泛型函式可以公開它所等待的 Future。例如，`async fn finish<F: Future>(job: F) -> F.Output { job.await }` 可以被匯入並以一個回傳呼叫端所提供參考的 Future 來呼叫。呼叫端需要證據證明選定的 `poll` 會回傳該參考。指向被消耗 Future 或其暫時輪詢上下文的結果會收到 `E312`。只回傳另一個後備值的函式則可接受相同的 Future 而不去輪詢它。

若匯入的實作其封存檔（archive）僅提供 `poll` 的宣告，則包含 `Poll.Ready(self.source)` 所回傳者在內的參考結果可能會產生 `E312`。檢查器需要知道該參考的來源。

### 工廠函式 {#factories}

```verum
ready(value) -> ReadyFuture<T>             // 立即完成
pending<T>() -> PendingFuture<T>         // 永不完成
lazy(|| compute()) -> Lazy<F, T>           // 延遲執行的閉包
```

### 組合子（亦可用於 `FutureExt`） {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // 適用於回傳 Result<T, E> 的子任務
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // 遇 Err 立即失敗（fail-fast）
select(fut1, fut2)             -> Select2                 // 最先完成者勝出
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // 勝出者；落敗者被取消
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` 會依輸入順序輪詢各 Future，直到其中一個就緒為止。其 `value` 與從零開始的 `index` 用來識別勝出者。`remaining` 清單會依原始順序將其餘的 Future 轉移給呼叫端。空輸入會回傳 `SelectError.EmptyInput`。

`core.async.select.try_first` 會依輸入順序等待每個 Future，直到其中一個成功為止。它會回傳該值並釋放尚未輪詢的 Future。若每個 Future 都失敗，則回傳帶有最後一個錯誤的 `TryFirstError.LastError`。空輸入會回傳 `TryFirstError.EmptyInput`。

`try_join_all(futures).await` 會依輸入順序輪詢子任務。當某個子任務回傳錯誤時，該呼叫會立即回傳該錯誤並釋放其餘子任務。成功時，即使較後面的子任務先完成，結果值仍會依輸入順序排列。空輸入會成功並回傳空清單。

`join(left, right).await` 會保留兩個輸入的順序。若每個子任務各回傳一個由呼叫端提供的參考，該數對便持有這兩個參考。這兩個參考仍指向原本的整數。例如，針對指向 `41` 與 `32` 的輸入將結果解參考後相加，會得到 `73`。

待定中的輪詢會讓兩個子任務保持存活。當兩者在下一次輪詢都完成時，`join` 會回傳它們的輸出並各自釋放一次。使用 `select` 時，若左側子任務待定而右側子任務回傳 `73`，結果便為 `SelectResult.Right(73)`。當此次輪詢回傳時，兩個子任務皆已被釋放。

`core.async.future.select(left, right).await` 會優先輪詢左側子任務。若兩者皆已就緒，它會回傳 `SelectResult.Left` 並丟棄右側子任務。勝出的子任務可以回傳指向呼叫端所擁有值的參考。每個子任務必須將指向自身欄位與輪詢上下文的參考限制在其 `poll` 之內。若檢查器無法確立該生命週期，呼叫會收到 `E312`。

---

## 任務 {#tasks}

任務 API 宣告於 [`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)。可從 `Task.id()`、`JoinHandle.id()` 或 `TaskId.new()` 取得 `TaskId`（其 `public id: Int` 欄位可直接讀取或透過 `as_int()` 讀取），並透過 `PartialEq`、`Eq`、`Hash` 與 `Debug` 比較或雜湊識別碼。`JoinError` 實作了 `PartialEq`、`Eq`、`Debug` 與 `Display`；其變體為 `Cancelled` 與 `Panicked`。

| 操作 | 結果／行為 |
| --- | --- |
| `spawn(future)` | 針對所提供 Future 的 `JoinHandle<F.Output>` |
| `spawn_blocking(f)` | 針對回傳 `T` 之阻塞函式的 `JoinHandle<T>` |
| `spawn_detached(future)` | 啟動沒有 JoinHandle 的任務 |
| `yield_now()` | `YieldNow`，一個協作式排程的 Future |
| `h.cancel()` | 請求取消 `JoinHandle` |
| `h.detach()` | 分離控制代碼，使任務繼續獨立執行 |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | 透過該控制代碼的 `Future` 實作取得 `Result<T, JoinError>` |

阻塞式回呼可以將具有所有權的值轉移給其工作執行緒。請傳入具名同步函式，或直接將 `move` 閉包傳給 `spawn_blocking`。所捕捉的值與結果都必須實作 `Send`。例如，若 `input` 擁有一個 `n` 等於 `74` 的 `Send` 記錄，則 `spawn_blocking(move || { input.n + 3 })` 會產生一個以 `Result.Ok(77)` 完成的控制代碼。捕捉指向呼叫端區域變數的參考將無法通過轉移檢查。

其 `Future` 實作會加上 join 結果：對於 `T` 為 `Result<Value, WorkError>` 的任務，其 `Output` 為 `Result<Result<Value, WorkError>, JoinError>`。應用程式錯誤與 join 錯誤位於不同層級；`Cancelled` 與 `Panicked` 不含酬載。

**已知限制：** `spawn` 關鍵字亦有一條編譯器任務控制代碼路徑，會直接產生任務主體的結果。不應對每個關鍵字控制代碼都假設其具備程式庫記錄的方法與 `Future.Output`，也不應透過加上註解來嘗試取得它們。在將控制代碼存入集合或泛型包裝器之前，請參閱[任務完成合約](/zh-tw/docs/cookbook/async-basics#task-results-and-join-errors)。

### `JoinSet<T>` — 動態任務集合 {#joinset-dynamic-task-collection}

請明確從 `core.async.task` 掛載 `JoinSet`（`core.async` 根模組不會重新匯出它）：

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` 本身就是 Future——`implement<T> Future for JoinSet<T>`
// 其 `Output = Result<T, JoinError>`。對它執行 await 會產生「最先」
// 完成的任務並將該任務從集合中移除，因此迴圈條件為是否為空。
// 並沒有 `join_next` 方法。
// 亦公開了 `len()`、`cancel_all()` 與 `detach_all()`。
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // 無酬載
    }
}
```

---

## 通道 {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

每個端點皆具仿射（affine）特性。將傳送端移入記錄會將該傳送端的所有權轉移至該記錄。當需要兩個擁有者進行傳送時，請呼叫 `tx.clone()`。丟棄其中一個傳送端不會影響其同儕的連線狀態。在最後一個傳送端被丟棄後，接收端仍可排空佇列中剩餘的訊息，隨後 `try_recv()` 會回報 `TryRecvError.Disconnected`。丟棄接收端後，呼叫 `try_send(value)` 會透過 `TrySendError.Disconnected(value)` 將未送出的值退回。

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // 無界通道（`core.async`）
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // （`core.async.channel`）
unbounded_channel<T>()                                  // 位於 `core.async.channel` 中的別名
bounded_channel<T>(cap)                                 // 位於 `core.async.channel` 中的別名

// 同步 API
tx.send(value)  -> Result<(), SendError<T>>               // 若有界通道已滿則阻塞（futex）
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // 帶有期限

// 非同步 API — 可 await 且具備基於 Waker 的背壓機制
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>；於關閉時完成

// 檢視狀態
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// 接收端（亦實作 Future<Output = Maybe<T>> 與 AsyncIterator<Item = T>）
rx.recv() -> Maybe<T>                                     // 同步阻塞
rx.recv_fut() -> RecvFut<T>                               // 明確的非同步 Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // 在單次鎖定中批次排空至 buf
rx.recv_batch(max) -> List<T>                             // 批次排空並回傳 List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver 實作了 Stream<Item = T> — 可搭配 `for await msg in rx { ... }`
// 與所有 StreamExt 組合子（map、filter、take 等）使用。
```

### 非同步背壓 {#async-backpressure}

傳送端點可被複製。接收端點僅有單一擁有者且可被移動。當有界通道尚有空間時，`send_async(value)` 會立即接受該值。就緒的傳送動作不會複製其 Waker 即完成。當佇列已滿時，輪詢會註冊傳送端的 Waker。若在註冊期間空出空間或接收端關閉，傳送端會排程下一次輪詢。移除訊息會喚醒等待中的傳送端以進行重試。丟棄待定中的傳送動作會移除其註冊。

每次呼叫 `rx.recv_fut()` 都會建立一個帶有獨立喚醒註冊的 Future。多個接收 Future 可以同時在同一個端點上等待。丟棄其中一個會取消該次的等待，並保留其餘已註冊的讀取者。再次輪詢待定中的接收動作會替換其 Waker。已緩衝的訊息只會遞送一次，而已關閉且排空的通道則會回傳 `Maybe.None`。兩條就緒路徑都會略過複製 Waker。

關閉接收端會喚醒待定中的傳送動作。下一次輪詢會以原本未送出的值回傳 `Result.Err(SendError(value))`。儲存於訊息中的參考會維持其被參考對象的生命週期。已存在於佇列中的訊息對接收端仍然可用。同步的 `send(value)` 則使用作業系統等待字元（OS wait word）在相同的容量條件上等待。

### 取消整合 {#cancellation-integration}

兩種非同步變體皆透過 `*_cancellable` 接受一個 `&CancellationToken` 參數——當權杖觸發時，該 Future 會立即以 `Err(CancellationError)` 或 `Err(CancellableSendError.Cancelled(..))` 完成、取消註冊其 Waker 並交還控制權。常見模式如下：

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // 通道已關閉
        Err(_)      => return,   // 已觸發 shutdown
    },
    _ = idle_timeout.await => return,
}
```

### 單次通道 — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();

    let _ = sender.send(73);
    receiver.await
}
```

每個端點皆有單一擁有者。`oneshot<T>()` 會在單一狀態鎖下同步協調發布（`OneshotSender.send`）、傳送端丟棄關閉（`Drop for OneshotSender<T>`）、接收端輪詢（`Future for OneshotReceiver<T>`）與接收端丟棄（`Drop for OneshotReceiver<T>`），因此並行呼叫端在傳送端發布期間不會觀察到虛假的 `RecvError`，且已傳送的值最多只會被消耗一次。丟棄尚未傳送的傳送端會以 `Err(RecvError)` 喚醒等待中的接收端。若接收端已經被丟棄，則 `send(value)` 會在 `Err(value)` 中退回該未送出的值。丟棄 `OneshotReceiver` 會立即釋放任何待定中的 Waker 與任何尚未消耗的已傳送值，且所有 Waker 回呼以及酬載或 Waker 的丟棄動作皆在互斥鎖守衛（mutex guard）之外執行。

### 廣播通道（MPMC） — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// 傳送端
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // 回傳監聽者數量
tx.clone() -> BroadcastSender<T>                           // 多生產者
tx.subscribe() -> BroadcastReceiver<T>                     // 從目前位置開始的新接收端
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// 接收端 — 同時實作 Future 與 Stream
rx.recv() -> BroadcastRecv<T>                              // 可 await 的 Future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### 落後策略 — `LagPolicy` {#lag-policies-lagpolicy}

當環形緩衝區覆寫了尚未讀取的訊息後，接收端會在下次輪詢或呼叫 `try_recv()` 時套用其落後策略。

| 變體 | 語意 |
|---|---|
| `LagTolerant`（預設） | 回傳 `BroadcastRecvError.Lagged(n)`；並前進至最舊的可用訊息。 |
| `DropOldest` | 靜默前進；絕不回傳 `Lagged`。傳送端永不阻塞。 |
| `DropSlowReceiver` | 關閉該訂閱並將活躍接收端計數減一。後續的接收動作會回傳 `Closed`。 |

每個端點皆具仿射特性。將其指派給新繫結會轉移該控制代碼的所有權。需要第二個生產者時請呼叫 `tx.clone()`；需要具有獨立游標的接收端時請呼叫 `tx.subscribe()`。新的接收端會從目前的發布位置開始接收。

每次接收都會取得所發布值的具型別複本。`Text` 讀取者擁有其文字，而 `Shared<T>` 的複本會保留同一份配置。若要將仿射物件的存取權扇出（fan out）給多個接收者，請發布指向它的 `Shared<T>` 控制代碼。直接從廣播通道讀取未包裝的仿射值會無法通過所有權檢查。

`BroadcastReceiver<T>` 同時實作了 `Future<Output = Result<T, BroadcastRecvError>>`（可直接 `.await`）與 `Stream<Item = Result<T, BroadcastRecvError>>`（可用於 for-await 迴圈與組合子）。丟棄最後一個傳送端會關閉通道並喚醒待定中的接收端。每個接收端在觀察到 `Closed` 之前，仍可將其剩餘的值排空。Waker 會在通道釋放其發布鎖與註冊鎖之後執行。

---

## 串流 {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` 會為下一個元素建立 Future。在回傳待定輪詢後，丟棄該 Future 會釋放其對串流的借用。新的 Future 可以繼續輪詢同一個串流。

### 工廠函式 {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // 需要 I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // 無窮串流（T: Clone）
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // 輕量級串流佔位型別；若需計時間隔請使用 core.async.interval.interval(Duration)
```

`once_future(fut)` 會在 `Pending` 之後持續輪詢同一個 Future。完成時它會產生一個元素。後續的輪詢則回傳串流結束。所提供的 Future 會保持存活直到串流被丟棄為止。

`stream_repeat_n(item, n)` 會為前 `n - 1` 個元素呼叫 `clone()`，並在最後一次輪詢時將儲存的值移出。非正數的計數會產生一個精確大小提示（size hint）為零的空串流。

`stream_unfold(initial, step)` 會以目前狀態呼叫 `step` 並輪詢其回傳的 Future。`Maybe.Some((item, next_state))` 會產生該元素並儲存下一個狀態。每個游標會在 `Pending` 之間保留其自身的步驟。丟棄游標也會一併丟棄其待定中的步驟。一旦某個步驟回傳 `Maybe.None`，後續的輪詢便會回報已耗盡，而不再呼叫工廠函式。

### 配接器（回傳新串流） {#adapters-return-new-streams}

`first.chain(second)` 接受兩個具有相同元素型別的串流型別。當第一個串流回傳 `Pending` 時，第二個串流會保持閒置。此時若丟棄配接器，兩個游標都會被釋放。一旦第一個串流回報耗盡，配接器會丟棄它並在同一次呼叫中輪詢第二個串流。

可窺視（peekable）的串流會保留就緒的元素，直到 `poll_next` 將其轉移給呼叫端為止。重複呼叫 `peek` 會借用同一個元素。丟棄游標會釋放已緩衝的元素。游標也會快取串流結束狀態。在 `Pending` 之後，下一次 `peek` 會再次輪詢來源串流。

`then(make)` 一次只輪詢一個映射後的 Future。若該 Future 回傳 `Pending`，下一次輪詢會先恢復它，再向來源請求下一個元素。丟棄配接器會釋放其待定中的 Future。

來源回傳待定會使略過計數保持不變。在輸入 `3`、`5`、`7`、`9` 上，`skip(2)` 會產生 `7` 與 `9`。測試元素是否小於 `6` 的 `skip_while` 述詞會檢查 `3`、`5` 與 `7`。它會產生 `7` 與 `9`，並在呼叫三次述詞後結束。

`intersperse(separator)` 會在相鄰元素之間產生分隔符的複本。對於一個依序產生 `2`、暫停、再產生 `3` 與 `5` 的來源，若以 `0` 作為分隔符，則會產生 `2, 0, 3, 0, 5`。在產生分隔符之後，配接器會暫存下一個元素，直到呼叫端再次輪詢或丟棄游標為止。

`fuse()` 會在首次遇到串流結束時丟棄其來源。後續的輪詢會立即回傳 `Poll.Ready(Maybe.None)`。在來源處於待定狀態時丟棄游標也會釋放該來源。

`filter`、`take_while`、`find`、`any` 與 `all` 會以共享參考將每個可用元素傳給述詞。來源處於待定狀態時不會觸動述詞。在串流 `41`、`6`、`8` 上，偶數述詞會讓 `filter` 依序產生 `6` 與 `8`。在相同輸入下，`find` 在檢查兩個元素後會回傳 `6`。`take_while` 會在 `41` 處停止，且後續輪詢不會再觸動述詞。

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` 會為每個外層元素呼叫一次 `into_stream()`。它會在 `Pending` 之間保留內層游標，並將其輪詢至完成後才推進外層串流。丟棄配接器也會一併丟棄其活躍的內層游標。`flat_map(f)` 會對每個外層元素套用 `f`、將其結果轉換為串流，並在 `Pending` 之間保留該游標。

`inspect` 會觀察每個就緒元素，然後原封不動地將其產生出來。在輸入 `2`、`3` 與 `5` 下，從 `10` 開始、將每個元素相加並回傳 `Maybe.Some(total)` 的 `scan` 回呼會產生 `12`、`15` 與 `20`。來源輪詢回傳待定時，兩個回呼皆保持閒置。

`buffered(capacity)` 會預先讀取最多 `capacity` 個元素，並依來源順序產生它們。容量必須為正數。若來源回傳 `Pending`，配接器仍可產生已緩衝的元素。它會在回報串流結束前排空緩衝區。

`StreamExt` 沒有 `buffer_unordered` 或 `timeout_each` 方法。若需要針對每個元素設定期限，請將每個 Future 包裝在 `timeout` 中。

### 消費者（終端操作） {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` 會回傳一個 `Output` 為 `Maybe<Self.Item>` 的 `StreamNext<Self>` Future（`StreamExt` 上沒有 `try_next` 方法；若要處理可失敗的串流，請對 `Maybe.Some` 內部回傳的 `Result<T, E>` 進行比對）。

`for_each_concurrent(limit, f)` 會回傳一個 Future，該 Future 為每個元素呼叫 `f` 並輪詢產生的 Future。每個產生的 Future 都必須回傳 `()`。使用帶有正整數 `n` 的 `Maybe.Some(n)` 可限制未完成 Future 的數量；`Maybe.None` 則不設上限。

若來源回傳 `Pending`，即使目前沒有正在執行的子 Future，該消費者仍會保持待定狀態。一旦來源結束且所有子任務皆已完成，它便會完成。搭配某些回呼時，編譯器可能會以 `E312` 拒絕重複呼叫 `StreamForEachConcurrent.poll`。輪詢邏輯位於 `core/async/stream.vr`。

### 範例 {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## 產生器 {#generators}

`core.async.generator` 中的建構子會依需求（on demand）產生元素。所有同步產生器型別（`Generator<T>`、`FnGenerator<T, F>`、`UnfoldGenerator<T, St, F>`、`RangeGenerator`、`RepeatGenerator<T>` 與 `SuccessorGenerator<T, F>`）皆同時實作了 `Iterator` 與 `IntoIterator`，因此可以直接在 `for` 迴圈中驅動。傳入 `Generator.from_fn` 或 `generator_from_fn` 的同步回呼會產生每個 `Maybe.Some(item)`。第一個 `Maybe.None` 會釋放該回呼與其捕捉的變數。`AsyncGenerator.from_fn` 接受簽章為 `fn(&mut Context) -> Poll<Maybe<T>>` 的輪詢回呼。它在每次輪詢時接收呼叫端的上下文。`Pending` 會保持回呼存活，而 `Ready(None)` 會結束串流。`close()` 會提早釋放活躍的回呼；後續輪詢則會回報已耗盡。

| 建構子 | 序列 |
| --- | --- |
| `generator_range(start, end)` | 從 `start` 到不含 `end` 的整數。空範圍或遞減範圍不會產生任何元素。 |
| `generator_repeat(value)` | 重複產生種子的複本，直到 `close()` 釋放它為止。 |
| `generator_successors(first, step)` | 先產生種子，接著依序產生 `step` 的結果。該元素實作 `Copy`，且回呼以傳值方式接收它。 |
| `generator_unfold(initial, step)` | 每次呼叫會取得狀態的所有權並回傳 `(item, next_state)`。此建構子支援仿射狀態。 |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` 會回傳 15。`for` 迴圈可以驅動帶有回呼的迭代器走過多個元素。在同一個帶有回呼的區域變數上使用兩個獨立的 `next()` 運算式，即使對沒有任何捕捉變數的具名函式而言，在生命週期檢查期間也可能會被拒絕。

對範圍產生器串接 `filter` 與 `map` 在方法查表時可能會失敗。將 `take` 配接器收集至清單中，在直譯器解析 `FromIterator` 時也可能會失敗。

### 產生器函式語法 {#generator-function-syntax}

使用 `fn*` 宣告的產生器函式會使用暫停的語言訊框（suspended language frame）。位元組碼直譯器可能會以 `incompatible owned parameter calling conventions` 拒絕諸如 `fn* numbers(seed: Int) -> Int { yield seed; }` 之類函式的第一次恢復執行（resume）。上述的回呼建構子則是透過普通的迭代器與串流方法執行。[產生器語法與範例](/zh-tw/docs/cookbook/generators)。

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — 同步產生器；回傳 `Iterator<Item=T>`。
- `async fn* name(...) -> T` — 非同步產生器；回傳 `AsyncIterator<Item=T>`（即 `Stream<T>`）。

在產生器內部：

```verum
yield value;                // 產出值
// 不帶值的 `return` 會結束產生器
```

非同步產生器支援 `.await`：

```verum
// `Http.get_streaming` 與 `body.next_chunk()` 並不存在——
// `Response` 將其主體保存為 `List<Byte>` 欄位，且當你取得回應時
// 它已經完整接收完畢。產生器所能使用的 `.await` 就是請求本身。
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — 結構化並行 {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // 欄位名稱與表層語法一致
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // 單一任務失敗
    | Multiple(List<Heap<Error>>)            // WaitAll 收集到的多個失敗
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// 建構器
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // new 的別名
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// 具有作用域的標準程式庫函式：
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` 會傳給回呼一個 `Shared<Nursery>`。請呼叫 `scope.get().try_spawn(future)` 來向活躍執行期提交子任務。該 Future 及其輸出皆必須滿足 `Send`。成功的呼叫會回傳一個 `TaskHandle<T>`，可用來等待結果或以 `abort()` 請求取消。丟棄該控制代碼仍會讓 nursery 繼續負責該子任務。

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

控制代碼的所有複本都會觀察到相同的准入狀態。在作用域正常完成後，`try_spawn` 會回傳 `NurseryError.Closed`。取消則會回傳 `NurseryError.Cancelled`。達到已組態的並行上限會回傳 `NurseryError.TaskLimitExceeded { limit, attempted }`。便利方法 `spawn` 在這些失敗時會直接觸發 panic。

### 詞法 nursery 上的期限 {#a-deadline-on-a-lexical-nursery}

在直譯器中，這個函式會回傳 504。睡眠中的任務會在下一個暫停點被中斷，且 nursery 會在回傳前等待它結束。預算使用整數毫秒。阻塞式操作可能會延長等待時間。

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### 保證 {#guarantees}

- 具作用域的函式會等到每個已准入的生產者完成、失敗或確認取消為止。直接丟棄擁有所有權的 `Nursery` 會對其剩餘的子任務請求取消。
- `spawned_count()` 計算准入次數。`pending_count()` 與 `completed_count()` 獨立於結果消費而反映生產者的退場狀態。
- `CancelAll` 會在觀察到第一個失敗時請求取消其同儕任務。`WaitAll` 會收集所有失敗。`FailFast` 會保留第一個觀察到的失敗，接著取消並排空其餘子任務後再回傳。
- 逾時會記錄待決與已完成的計數並啟動取消。具作用域的函式隨後會等待剩餘的生產者退場。
- 生成的任務會繼承上下文堆疊。

---

## 取消 {#cancellation}

協作式取消由 `core.async.cancellation` 實作。被取消的任務會持續執行，直到它遇到**取消點（cancel point）**——即對支援取消之 Future 的 `.await`、明確的 `throw_if_cancelled` 檢查，或離開 `CancelScope`。

### 核心型別 {#core-types}

```verum
// 取消旗標的來源。
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // 靜態建構子；從父來源傳播的子來源
  .token()     -> CancellationToken                  // 觀察者控制代碼（複製成本低）
  .cancel()                                          // 使用預設的 CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// 用於觀察或取消共享旗標的控制代碼。
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // 同步回呼；RAII 取消註冊
  .child_source() -> CancellationTokenSource          // 傳播樹
  .combine(&[t1, t2, ...]) -> CancellationToken       // 任一觸發即聚合（靜態函式）
  .with_timeout(Duration) -> CancellationToken        // 自動取消（靜態函式）
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // 哨兵值；永不觸發
```

`CancellationTokenSource.token()` 會回傳一個具有所有權的觀察者。你可以將它與其來源一同回傳，或在來源離開作用域後繼續保留它。由 `core.net.shutdown.GracefulShutdown.token()`（位於 [`core.net`](/zh-tw/docs/stdlib/net)，而非 `core.async.cancellation`）回傳的權杖同樣共享該旗標而不借用控制器。

### 共用狀態 — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` 是透過 `Shared<CancellationFlag>` 在同一取消群組中的每個 `CancellationToken`、`CancellationTokenSource` 與 `CancelScope` 之間共用的公開原子狀態記錄：

| 方法 | 簽章 | 行為 |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | 建立一個帶有空等待者、空回呼與空弱引用子登錄表的活躍（未取消）旗標。 |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | 對取消狀態字元執行無鎖的 `Acquire` 檢查。 |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | 回傳勝出之取消原因的複本；活躍時則回傳 `Maybe.None`。 |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | 從活躍狀態單次轉換為已取消，在鎖外排空等待者、同步回呼與弱引用子旗標，並僅對勝出的呼叫端回傳 `true`。 |

`CancellationToken` 實作了 `Clone`。原始權杖與其複本共享同一個取消旗標，即使當權杖被複製在 `Maybe<CancellationToken>` 之中時也是如此。對其中任何一個控制代碼呼叫 `cancel()`，都會使它們全部的 `is_cancelled()` 變為 true。另外建立的 `CancellationToken.new()` 則擁有其獨立的旗標。

### 結構化原因 {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` 實作了 `Clone`、`Display`、`Debug`、`PartialEq` 與 `Eq`，並公開了 `message(&self) -> Maybe<&Text>` 與 `is_timeout(&self) -> Bool`。
被取消父項的子項會看到 `ParentCancelled`——而非父項自身的原因。這讓結構化的可追蹤性變得明確。

### 可等待的整合 {#awaitable-integration}

`token.cancelled()` 會回傳一個 `CancelledFuture`，並以該權杖的 `CancelReason` 完成。可與 `select` 組合使用：

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

使用等價 Waker 重複進行待定輪詢會保留同一份註冊。當資料位址或喚醒回呼改變時，下一次輪詢會替換先前的 Waker。取消權杖會喚醒目前的 Waker 一次。丟棄待定中的 Future 會移除其註冊。

### 同步回呼橋樑 — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... 執行工作 ...
// 丟棄 `reg` 會在取消觸發前取消註冊。若取消已經發生，
// 回呼會在 `register()` 內部同步執行。
```

### 具作用域的取消 — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... 工作 ...
// 丟棄 `scope` 會取消 `token`（除非曾呼叫 `scope.dismiss()`）。
```

作用域變體：

```verum
CancelScope.new()                              // 丟棄時自動取消
CancelScope.linked_to(&parent_token)           // 子來源模式
CancelScope.with_timeout(Duration)             // 自動取消 + 逾時
scope.dismiss()                                // 選擇不執行丟棄時取消
scope.cancel()                                 // 明確取消
```

### 傳播規則（規範性） {#propagation-rules-normative}

1. **父 → 子**：`source.cancel()` 會傳播至每個透過 `child_source()` / `linked_to()` 連結的權杖。子權杖會以 `CancelReason.ParentCancelled` 觸發。
2. **合併**：來自 `CancellationToken.combine(&inputs)` 的權杖會在任一輸入觸發時隨之觸發。
3. **冪等性**：在取消之後對 `cancel_with()` 的後續呼叫皆為無動作；第一次呼叫的原因勝出。
4. **已註冊的回呼與 Waker** 會在鎖下排空，接著在不持有鎖的狀態下呼叫（避免重入）。
5. **被丟棄的註冊／Future** 會自動取消註冊。


## 非同步訊號訂閱 — `core.signal` {#async-signal-subscription-core-signal}

在 Linux 與 macOS 上，`ctrl_c()`、`terminate()` 與 `hup()` 分別會等待 SIGINT、SIGTERM 與 SIGHUP。三者皆回傳 `Result<(), SignalStreamError>`。需要處理多種關機訊號的服務，可依據回傳的訊號來決定要重新載入還是結束程式。

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

若要接收重複的通知，`signal_stream(&signals)?` 會建立一個元素型別為 `Result<Signal, SignalStreamError>` 的 `AsyncIterator`。每個訂閱者都能獨立觀察傳遞結果，且同一訊號的多次到達可能會合併（coalesce）。請參閱[訊號訂閱參考](./signal.md)。

## 計時器 {#timers}

單調遞增的非同步計時器位於 `core.async.timer`，週期性間隔型別則位於 `core.async.interval`（以及 `core.async.timer` 中的 `TimerInterval`）。

### Sleep、延遲與逾時（`core.async.timer`） {#sleep-delay-and-timeout-core-async-timer}

請注意，**`delay` 與 `timeout` 的第一個參數是 `duration`，第二個參數才是 `future`**：

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### `Debounce` 與 `Throttle` 狀態結構（`core.async.timer`） {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` 與 `Throttle` 是具備狀態的速率控制結構（而非包裝單一 Future 的自由函式）：

| 型別 | 建構子與方法 | 語意 |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`、`trigger(&mut self)`、`is_settled(&self) -> Bool`、`async fn settled(&self)`、`reset(&mut self)` | 每次 `trigger()` 都會將期限向後推延 `delay`；當經過 `delay` 時間且沒有更新的觸發時，`settled().await` 便會完成。 |
| `Throttle` | `Throttle.new(interval: Duration)`、`try_acquire(&mut self) -> Bool`、`async fn acquire(&mut self)`、`reset(&mut self)` | 每個 `interval` 最多允許一次操作；第一次呼叫會立即成功，後續呼叫則會等待至 `last_allowed + interval`。 |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // 第一次呼叫時立即執行
    limiter.acquire().await;   // 等待至前一次呼叫的 100 ms 之後
}
```

### 間隔型別比較 {#interval-types-comparison}

`core.async` 跨模組提供了四種間隔型別以對應不同的執行模型——請根據你需要的是阻塞式迴圈、非同步 `.tick().await` 或可組合的 `Stream` 來挑選：

| 型別／工廠函式 | 模組 | API 形狀 | 行為 |
|---|---|---|---|
| `Interval` | `core.async.interval` | 阻塞式 `tick(&mut self) -> Int` | 透過 `Time.sleep` 讓**呼叫端執行緒**睡眠；回傳已流逝的週期數（正常為 `1`，若有漏掉的滴答則 `> 1`）並進行無飄移追趕。 |
| `AsyncInterval`（`interval(period: Duration)`、`interval_ms(ms: Int)`） | `core.async.interval` | `Stream<Item = ()>` | 每隔 `period` 產出 `()` 的非阻塞串流（負週期會夾限為 `0`）；可與 `StreamExt` 組合子搭配使用。 |
| `TimerInterval` | `core.async.timer` | 非同步 `tick(&mut self).await -> Instant` | 使用 `sleep_until` 回傳每次滴答之預定單調 `Instant` 的非同步方法。建構子：`TimerInterval.new(period)` 與 `TimerInterval.immediate(period)`。 |
| `StreamInterval`（`interval(period_ms: Int)`） | `core.async.stream` | `Stream<Item = ()>` | 輕量級整數毫秒串流佔位型別，其 `poll_next` 目前會立即回傳 `Poll.Ready(Maybe.Some(()))`；若需實際定時節奏，請改用 `core.async.interval.interval(Duration)` 或 `TimerInterval`。 |

### 週期性間隔（`core.async.interval`） {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. 阻塞式執行緒計時器（回傳已流逝的滴答次數）
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. 非同步方法計時器（回傳預定的 Instant）
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. 串流式計時器（可與 StreamExt 組合）
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| 型別 | 建構子與方法 |
|---|---|
| `Interval` | `Interval.new(period: Duration)`、`Interval.immediate(period: Duration)`、`tick(&mut self) -> Int`、`period(&self) -> Duration`、`reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`、`interval(period: Duration) -> AsyncInterval`、`interval_ms(ms: Int) -> AsyncInterval`、`period(&self) -> Duration`、`reset(&mut self)`、`Stream<Item = ()>` |

---

## 執行期與執行器 {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor`（`core.async.select` 亦將 `SelectTimeoutError` 別名為 `TimeoutError`）
// ExecutionEnv 位於 `core.runtime.env`（`core.runtime`），而非 `core.async.executor`。

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // 不存在具期限的變體
```

在執行中的 `AsyncRuntime` 內，對 `Future` 執行 `.await` 會為它提供一個 Waker。當該 Future 處於待定狀態時，執行期會處理佇列中的任務與到期的計時器。任務在生成同儕任務後可立即對該同儕的 `JoinHandle` 執行 await。在已註冊的執行期之外，對獨立 Future 執行 await 會在協作式讓出後持續輪詢它。

### 全域輔助函式 {#global-helpers}

```verum
block_on(future) -> Output                 // 使用 noop_context() 的獨立輪詢迴圈；不會進入 AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

適用於 `!Send` Future 的單執行緒執行器：

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` 不接受任何 Future，並回傳
// 它所驅動的任務數量。請先生成所有任務，再進行驅動。
// 並沒有 `run_until` 方法。
let completed = exec.run_until_complete();
```

:::warning

**已知限制：** 一旦有任務需要驅動，上述呼叫順序便會觸發 panic。

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

每個呼叫單獨執行時都沒問題——`new()`、單獨呼叫 `spawn_local`，以及在空執行器上呼叫 `run_until_complete` 皆能正常回傳。此 panic 必須在有已生成的任務實際被驅動時才會觸發，因此若探測程式未推進到該步驟，便會誤報此 API 為正常。`block_on` 亦會失敗，只是錯誤訊息不同：`method 'poll' not found on receiver of runtime kind Int`。

**使用 `spawn` 與 `.await` 驅動 Future：**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` 會回傳一個控制代碼，而對該控制代碼執行 await 會將任務驅動至完成——在同步的 `fn main` 中也可執行 await。這才是受支援的非同步任務驅動進入點。

:::

---

## 生成組態 {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` 會將 Future 提交至活躍執行期並回傳其輸出的 `JoinHandle`。該 Future 與其輸出皆必須實作 `Send`。排程會使用活躍執行期的預設值。透過此函式傳入的優先順序（priority）、隔離層級（isolation）、復原（recovery）、重啟（restart）、逾時（timeout）與名稱（name）設定不會對排程產生任何效果。

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## 重試與斷路器 {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` 會呼叫一個回傳 `Result<T, Text>` 的同步操作。每次失敗後，它會等待基礎延遲乘以已失敗次數的時間。它會回傳第一個成功的結果或最後一個錯誤。空的嘗試預算會立即回傳錯誤。

`execute_with_retry_config(f, config)` 會套用指數退避。`RetryConfig.new` 接受總嘗試次數、以毫秒為單位的初始延遲、以毫秒為單位的最大延遲以及整數成長因子。最大值會套用於每一次延遲，包括第一次。預設允許三次嘗試，初始延遲為 100 ms、成長因子為 2，且上限為 5 s。

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### 斷路器 {#circuit-breaker}

`CircuitBreakerConfig.new` 接受會開啟斷路器的連續失敗次數、以毫秒為單位的冷卻時間，以及復原期間的最大試探呼叫次數。三個值皆必須為非負數。失敗門檻為零時會在第一次失敗就開啟斷路器。試探上限為零時則會讓已開啟的斷路器不允許任何復原呼叫。

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

冷卻時間過後，每次成功的 `is_call_allowed()` 檢查都會保留一個試探名額。一旦達到試探上限，後續檢查便會回傳 `false`。一次成功的試探會關閉斷路器；一次失敗的試探則會開啟另一輪冷卻。在斷路器已經開啟時回報成功，仍會維持開啟狀態。

---

## 平行輔助函式 {#parallel-helpers}

這些輔助函式會依輸入順序消費清單。`parallel_map` 為每個輸入回傳一個值、`parallel_filter_map` 保留每個 `Some` 酬載，而 `parallel_for_each` 則為每個元素呼叫一次其訪客函式。映射器可以回傳具有所有權的值，或是指向存活時間足夠長之外部引數的參考。直譯器支援以傳值方式捕捉 `Shared<AtomicInt>` 的訪客函式，但會拒絕修改所捕捉之堆疊變數的訪客函式。

`parallel_reduce` 會執行左摺疊（left fold），並在輸入為空清單時回傳 `Maybe.None`。這四個輔助函式在任何工作執行緒數量（包括零）下，皆會循序處理其輸入。

`parallel_scan_exclusive`（自 `core.async.parallel` 掛載）接受一個具結合律的操作與初始值。它的第一個輸出為初始值，而每個後續輸出都會包含先前的所有輸入。空清單會產生空清單。非空清單的長度必須為二的冪次；其他長度則會觸發 panic。

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## 底層內建函式（`intrinsics.vr`） {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // 自 core.intrinsics.runtime.async_ops 重新匯出
```

`ExecutorHandle.current()` 會透過 `core.sys.common.ctx_get(0_u8)` 讀取執行緒區域上下文插槽 `0`（`SLOT_RUNTIME = 0`），當該執行緒上有活躍的 `AsyncRuntime` 時回傳 `Maybe.Some(ExecutorHandle { handle: ptr as Int })`，否則回傳 `Maybe.None`。`ExecutorHandle.in_async_context()` 則回傳 `ExecutorHandle.current().is_some()`。

`future_poll_sync` 會對 `Future` 進行單次輪詢。完成時回傳 `Maybe.Some(output)`，待定時回傳 `Maybe.None`。該 Future 會從呼叫端的 `Context` 接收 Waker。若要使用手動輪詢迴圈，請保持 Waker 存活，並在每次輪詢時從它建立一個上下文。借用的輸出會跟隨其來源的生命週期。`yield_now()` 會回傳一個 `IntrinsicsYieldNow` Future，它在第一次輪詢時呼叫 `cx.waker().wake_by_ref()` 並回傳 `Poll.Pending`，接著在下一次輪詢時回傳 `Poll.Ready(())`。

---

## `Waker` 與 `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| 操作 | 簽章／行為 |
|---|---|
| `noop_waker()` | `-> Waker` — 建立空操作（no-op）Waker |
| `noop_context()` | `-> Context` — 建立由空操作 Waker 支撐的輪詢上下文 |
| `Context.from_waker(waker: &Waker)` | `-> Context` — 包裝借用的 Waker 以進行輪詢 |
| `cx.waker()` | `-> &Waker` — 從 `Context` 借用 Waker |
| `waker.wake()` | 消耗 Waker 並將任務排入佇列 |
| `waker.wake_by_ref()` | 不消耗 Waker 即將任務排入佇列 |
| `waker.will_wake(&other)` | `-> Bool` — 回報兩個 Waker 是否指向同一個任務 |
| `waker.clone()` | `-> Waker` — 複製通知控制代碼 |

複本擁有其通知控制代碼，且其存活時間可長於原始 Waker 或輪詢上下文。實作原始回呼的配接器會以 `unsafe { Waker.from_raw(raw) }` 建構 Waker。呼叫端需轉移一個存活的控制代碼，並保證每次複製都會保留有效的資料與回呼。`wake_by_ref` 會保留該控制代碼，而 `wake` 或 `drop` 兩者之一會消耗它。

---

## 跨 `.await` 與 `spawn` 的上下文繼承 {#context-inheritance-across-await-and-spawn}

- `.await` 會原封不動地保留目前的上下文堆疊。
- `spawn` 會在生成當下為父任務的上下文堆疊建立快照。
- `nursery { spawn ... }` — 任務會繼承該 nursery 的上下文。
- 通道**不會**傳播上下文（它們是純粹的資料管道）。

相關規則請參閱**[語言 → 上下文系統](/zh-tw/docs/language/context-system)**。

---

## `semaphore` — 協作式任務限制器 {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

使用 `try_acquire()` 可在不等待的情況下嘗試取得許可。將許可轉移給擁有該名額的操作，或呼叫 `permit.release()` 提早歸還。`add_permits(n)` 可增加可用容量。關閉號誌會拒絕新的取得請求並喚醒待決的等待者。

常見部署場景：

  - 有界限的對外扇出（同時進行 N 個 HTTP 擷取）
  - 資料庫連線池借出（checkout）
  - 對非同步 CPU 密集任務進行速率限制（N 個平行推論）
  - 不使用通道的生產者／消費者背壓

## `backoff` — 重試延遲策略 {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

四種業界標準策略：

| 策略 | 公式 | 備註 |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | 具決定性 |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS 預設策略 |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS 白皮書；最適合大型機群 |
| `FibonacciFullJitter` | 經抖動的 `base × F(n+1)` | 較平緩的爬升曲線 |

以微秒為單位且具備溢位防護的整數運算。一旦 `base × 2^attempt` 即將使 `UInt64` 溢位，原始值便會飽和於 `cap_us`——過大的 `max_attempts` 值會在已組態的上限處趨於平緩，而不會發生迴繞（wrap）。

---

---

## 非同步 I/O 協定（`core.async.io_protocols`） {#async-i-o-protocols-core-async-ioprotocols}

以輪詢為基礎的非同步 I/O 協定與具有所有權的單次 Future 配接器（從 `core.io.protocols` 重新匯出 `IoResult`、`IoErrorKind` 與 `StreamError`）：

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| 配接器／工廠函式 | 簽章 | 行為 |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`；輪詢 `reader.poll_read(cx, &mut self.buf)`。 |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`；跨部分寫入持續迴圈直到寫完所有位元組，若對非空輸入回傳零寫入則回報 `WriteZero`，若位元組計數超出範圍則回報 `InvalidData`。 |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`；輪詢 `writer.poll_flush(cx)`。 |

同步的 `Read`／`Write`／`Seek`／`BufRead` 協定與具體的檔案／串流包裝型別請參閱 [`core.io`](/zh-tw/docs/stdlib/io)。

---

## 非同步 panic 邊界（`core.async.panic_fence`） {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` 會包裝一個明確的 `Future`，使 `F.poll` 期間拋出的 panic 被捕捉並轉換為 `Result.Err(IntrinsicPanicInfo)`，而非靜默地展開（unwind）執行器任務：

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **待定時可重試：** `Poll.Pending` 會重設完成旗標，使後續的輪詢能正常驅動內部 Future。
- **單次完成：** `Poll.Ready(Result.Ok(value))` 與已捕捉到的 panic（`Poll.Ready(Result.Err(info))`）都會結束該圍欄；再次輪詢將會以 `"PanicFence polled after completion"` 觸發 panic。
- **原地所有權：** 圍欄會保留 `inner` 直到圍欄本身被丟棄，讓就緒的結果得以借用 `inner` 或呼叫端上下文。
- **明確的 `Future` 邊界：** 請傳入明確的 `Future` 值；一般的及早 `async fn` 呼叫會在叫用當下立即執行，因此需要呼叫端邊界。請將 `panic_safe` 保留給每個請求或每個連線的處理常式邊界，而非全面包裹執行器基礎設施。

---

## 執行期診斷（`core.async.diagnostics`） {#runtime-diagnostics-core-async-diagnostics}

非同步任務狀態的唯讀內省快照，不具備任何修改介面且不允許續體逃逸（與 `core.mem.diagnostics` 及 `core.diagnostics` 互為配套）：

### `TaskLifecycleState` {#tasklifecyclestate}

實作 `Display`（小寫 `"pending"`..`"failed"`）、`Debug`、`PartialEq` 與 `Eq`：

| 變體 | 是否為終止狀態？ | 意義 |
|---|---|---|
| `Pending` | 否 | 已生成但尚未輪詢。 |
| `Running` | 否 | 目前正在執行器上執行。 |
| `Parked` | 否 | 已回傳 `Poll.Pending`；正在等待 `Waker`。 |
| `Completed` | 是 | 已正常完成並產出值。 |
| `Cancelled` | 是 | 在產出值之前已明確取消。 |
| `Failed` | 是 | 執行期間發生 panic（訊息位於 `last_error`）。 |

### `TaskInfo` {#taskinfo}

實作 `Display`（單行日誌摘要）與 `Debug`（多行事後傾印）：

| 成員 | 簽章／型別 | 說明 |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | 建構任務快照。 |
| `id` | `fn id(&self) -> &TaskId` | 穩定的任務識別碼。 |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | 當狀態為 `Completed`、`Cancelled` 或 `Failed` 時為 `true`。 |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | 雙空格縮排的 panic 上下文區塊，包含 `id`、`state`、`name`、`poll_count` 與選用的 `last_error`。 |

---

## 另請參閱 {#see-also}

- **[sync](/zh-tw/docs/stdlib/sync)** — 非同步程式碼使用的原子操作、互斥鎖與條件變數。
- **[runtime](/zh-tw/docs/stdlib/runtime)** — `ExecutionEnv`、監督機制（supervision）。
- **[time](/zh-tw/docs/stdlib/time)** — `Duration`、`Instant` 與時間內建函式。
- **[語言 → 非同步與並行](/zh-tw/docs/language/async-concurrency)** — 表層語法（`async fn`、`.await`、`spawn`、`nursery`、`select`）。
- **[架構 → 執行期分層](/zh-tw/docs/architecture/runtime-tiers)** — 執行器內部機制。