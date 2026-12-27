---
sidebar_position: 15
title: 非同步與並行
description: "Verum 文件：非同步與並行。"
locale: "zh-tw"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/zh-tw/docs/language/async-concurrency"
---

# 非同步與並行 {#async-and-concurrency}

Verum 提供 `async` / `.await` 語法、明確的 future、衍生任務（spawned tasks）以及結構化並行。為了正確組合這些機制，必須區分「已經執行的操作」與「仍需要輪詢（polling）的值」。

## `async` 函式 {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

呼叫 `async fn` 會**積極（eagerly）**執行其主體並回傳其宣告的結果。這是該語言在直譯器與原生降階（native lowering）中的呼叫模型。`async` 標記不會將該結果包裝成 future，而且對直接呼叫加上 `.await` 並不會延後已經執行的工作。

`async { … }` 區塊遵循相同的積極規則：它會立即執行，並具有其主體結果的型別。它允許在區塊內使用 `.await`，而無需讓外層函式成為非同步上下文。區塊回傳的參考會保留其一般的借用與生命週期限制；`async` 不會延長區域值的生命週期。當工作必須屬於獨立任務時，請使用 `spawn { … }`。

明確的 future 與衍生任務具有各自獨立的完成機制。它們的排程、取消與跨分級限制如下所述；積極呼叫規則本身並不保證這些機制已完整具備。

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // 積極呼叫直接提供 Int。
    print(takes_int(answer()));
}
```

在將工作傳遞給逾時（timeout）、取消邊界或 panic 處理常式時，這一點非常重要：引數會在接收函式執行前就先求值。收到已經計算完成的 `Result` 的包裝函式，無法中斷或攔截產生該結果的工作。當邊界必須包覆操作本身時，請使用該 API 的延遲操作形式（閉包或明確的 future）。延遲呼叫只是設定逾時的第一項必要條件：會阻塞的閉包在回傳前仍可能持續佔用其執行緒。操作與逾時 API 必須支援協作式輪詢或其他明確的中斷機制。

## `.await` {#await}

共有三種截然不同的情況：

| 被 await 的運算式 | 驅動完成的機制 |
|---|---|
| 實作 `Future` 的明確值 | 其 `poll` 方法回傳 `Poll.Pending` 或 `Poll.Ready(value)`；`.await` 產出宣告的 `Output`。 |
| 由 `spawn` 關鍵字推導出的控制代碼（handle） | 衍生任務的完成，產出其主體的結果。 |
| 直接的 `async fn` 呼叫 | 其積極計算出的結果；該呼叫本身不會建立 future。 |

明確協定宣告於 `core.async.future`。其 `Output` 為關聯型別，因此 future 可以產出純量、記錄或 `Result<T, E>`。`Poll.Ready(Result.Err(error))` 表示該 future 已完成但帶有錯誤；它與 `Poll.Pending` 不同。

其 `Output` 透過泛型或重新命名的型別別名展開的具所有權封存 future（例如產出 `IoResult<Int>` 的 `WriteFuture<TcpStream>`），會在 `.await` 處直接解析其具所有權的輸出配置；而跨暫停點或回傳邊界攜帶借用參考的 future，則會被借用檢查（loan checking）拒絕（`E312`）。

**已知限制：** 任意巢狀的泛型 future 輸出，以及在已驗證的具所有權包裝器之外的自訂關聯型別組合，需在你的應用程式所使用的執行模式中進行驗證。

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` 會產生一個任務控制代碼。當操作本身必須在子任務內部執行時，請使用區塊：

```verum
let handle = spawn { fetch(url).await };
```

控制代碼完成與明確的 `Future.poll`，和直接呼叫 `async fn` 的積極降階屬於不同的機制。

程式庫 `core.async.task.JoinHandle<T>` 宣告的 `Future.Output` 為 `Result<T, JoinError>`。關鍵字的任務表示法與此程式庫記錄並不共用單一受檢查的完成路徑：推導出的關鍵字控制代碼可以直接產出 `T`。程式庫型別註記本身並不會確立取消支援，也不會插入 join-error 層。請參閱[任務結果邊界](/zh-tw/docs/cookbook/async-basics#task-results-and-join-errors)以了解其中差異，特別是在 `T` 本身就是 `Result` 的情況下。

**已知限制：** 同一個控制代碼被 await 兩次目前會被接受。請勿仰賴檢查器來強制執行單一消費者控制代碼紀律。在收集任務結果時，請以傳值方式消耗控制代碼。

### 上下文轉遞 {#context-forwarding}

預設情況下，衍生任務會**繼承父任務的上下文堆疊** — 該任務會看到父任務在呼叫 `spawn` 時所擁有的相同 `Database`、`Logger`、`Http` 及其他上下文。

明確轉遞（explicit forwarding）會指定哪些上下文能跨入子任務；其餘的則會被捨棄：

```verum
spawn using [Database, Logger] async { ... }
// ─ 子任務只看得到 Database 與 Logger，看不到 Http 或 Clock 等上下文
```

這同時是一項安全性功能（防止權能跨任務邊界外洩）也是一項稽核工具（每個 `spawn` 都明確列出子任務可使用哪些項目）。

## `select` {#select}

`select` 會輪詢明確的 `Future` 值或由 `spawn` 關鍵字產生的控制代碼。就緒的分支會將其結果提供給分支主體。尚未就緒的分支不會阻止其他分支接受輪詢。

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

此範例會印出 `7`：當第二個分支就緒時，第一個分支仍在等待中。每個運算元都必須使用 `.await`。直接的積極 `async fn` 結果無法參與，除非回傳的值本身實作了 `Future`。

守衛條件（guards）會在進入選擇時依原始碼順序執行一次。為假的守衛會阻止該分支 future 的建構。若完成的結果不符合其模式，該分支會在此選擇中永久停用；不會再次對其輪詢。若在一次掃描後沒有任何已啟用的分支產生匹配的就緒結果，則會執行 `else` 分支。若沒有 `else` 且耗盡所有合格分支，則會引發錯誤。

使用 `biased` 時，每次掃描都會從第一個分支開始。否則，選擇器會挑出一個隨機的起始分支並循環造訪各分支。隨機順序不提供決定性的公平性或延遲上限。

具名 future 以及透過欄位或參考存取的 future 屬於借用：`poll` 所做的變動（包括替換接收者）對其擁有者而言仍可見。暫時性 future 則屬於該選擇器。它們的清理會在選中的分支主體之前執行，而被捨棄的就緒結果會使用其宣告的輸出型別進行清理。不支援的所有權中繼資料會被拒絕；此清理路徑不支援遞迴的具所有權宣告圖。

**執行限制：** 驅動程式會在等待掃描之間進行協作式讓出（yield），而不會針對就緒通知進行停駐（park）。會阻塞的 `poll` 方法會阻塞驅動程式，而永久等待中的選擇會持續輪詢。一般可擴展的非同步執行需要完整的非同步狀態機降階與反應器（reactor）整合。

## `nursery` — 結構化並行 {#nursery-structured-concurrency}

`nursery` 會為其主體內衍生的任務劃定作用域。在直譯器中，每次離開都會等待子任務完成，然後才釋放主體的區域值。這包含提早 `return`、迴圈跳出與例外狀況。子任務內部的一般 spawn 也屬於該作用域。巢狀的 nursery 會追蹤自己的子任務，並繼承較早的截止時間（deadline）。

`recover` 參數的型別為 `core.async.nursery.NurseryError`。以下範例回傳 `37`。子任務會提供給父任務檢查的訊息。

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### 選項 {#options}

| 選項 | 接受的來源型別或值 | 直譯器行為 |
|---|---|---|
| `timeout` | `Duration` 或整數毫秒 | 整數會設定單調遞增時鐘（monotonic）的毫秒截止時間。到期會在協作式暫停點中斷等待中的子任務，並在它們結束後回報 `NurseryError.Timeout`。 |
| `max_tasks` | `Int` | 記錄所組態的上限。直譯器排程器仍可啟動更多任務。 |
| `on_error` | `cancel_all`、`wait_all`、`fail_fast` | 記錄原則。在主體結束時，直譯器會等待子任務完成，包含發生失敗後其餘的同層任務。預設值為 `cancel_all`。 |

### 完成與復原 {#completion-and-recovery}

成功的 nursery 會回傳其主體的值。當子任務失敗時，父任務會收到 `NurseryError`。`recover` 區塊可回傳與主體相同型別的替代值。沒有 `recover` 區塊的 nursery 會將失敗向外傳播。從子任務逸出的原始碼 `throw 37` 會以 `NurseryError.Panic` 的形式出現，訊息為 `unhandled exception: 37`。

逾時會記錄當排程器觀察到到期時，有多少直接子任務處於等待中以及有多少已成功完成。阻塞其執行緒或攔截中斷的任務，可能會延長等待時間。來自主體的原始例外狀況在清理後仍會保留。`on_cancel` 語法需要外部排程器的取消支援，而該支援在直譯器中不可用。

## 產生器：`fn*` 與 `async fn*` {#generators-fn-and-async-fn}

Verum 將產生器（generators）作為一等語言特性，與 async 彼此正交。**同步產生器** `fn*` 產生迭代器；**非同步產生器** `async fn*` 產生非同步迭代器。

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### 取用方式 {#consumption}

```verum
// 同步產生器 → 一般 for 迴圈：
for i in range(10) { print(i); }

// 非同步產生器 → `for await`：
for await page in fetch_pages(&base) {
    process(&page);
}
```

### 語法 {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` 僅在 `fn*` 或 `async fn*` 主體內有效。
- 產生器不可使用 `return expr`（僅能使用不帶值的 `return` 來停止）。
- 所有 `yield` 運算式都必須產生相容的型別。

### 產生器與 `cofix` 的比較 {#generators-vs-cofix}

產生器是*指令式*（imperative）的生產者形式；`cofix` 則是*觀察式*（observational）的生產者形式。請參閱[餘模式（copatterns）](/zh-tw/docs/language/copatterns)以了解何時選用哪一種較為合適。

## 取消 {#cancellation}

取消是協作式的。任務會被標記為已取消；下一個 `.await`（或取消檢查點）會觀察到該旗標並向上傳播。結構化並行契約包含清理與 `on_cancel` 處理常式。原生資源清理具有 [Mutex / RwLock](#mutex-rwlock) 中所述的限制；單靠取消語法並不能保證守衛（guard）已被釋放。

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`、`join3`、`join4`、`join5` 與 `join_all` 會等待所有 future 完成；`try_join`、`try_join3` 與 `try_join_all` 會在第一個 `Err` 時快速失敗（fail fast）。

## 通道 {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

通道種類依建構它們的建構函式區分：
- `bounded<T>(n)` / `channel<T>()` — MPSC：多生產者、單消費者。配對為 `(Sender<T>, Receiver<T>)`；`Sender` 可複製（cloneable），而 `Receiver` 刻意設計為不可複製。
- `broadcast_channel<T>(n)` — 多生產者、多消費者（每個接收者都會看到每一則訊息）。配對為 `(BroadcastSender<T>, BroadcastReceiver<T>)`，且 `tx.subscribe()` 會配發出更多接收者。
- `oneshot<T>()` — 單次傳送、單次接收：`(OneshotSender<T>, OneshotReceiver<T>)`。發佈、傳送端卸除（drop）、接收端輪詢與接收端卸除會在同一個狀態鎖下同步，使已傳送的值至多只會被取用一次而不致產生誤報的 `RecvError`；卸除任一端點都會立即清理等待中的 waker 與未取用的值，且所有 waker 回呼與卸除操作都會在互斥鎖守衛（mutex guard）之外執行。

`Channel<T>` 本身是底層單純的有界環狀緩衝區 — 當你需要單一物件而非傳送／接收配對時，可用 `Channel.new(capacity)` 建構。

當 `T: Send` 時，通道具有 `Send` 安全性。

## Send / Sync {#send-sync}

- `Send` — 此型別的值可跨越執行緒移動。
- `Sync` — `&T` 可跨越執行緒共享（等同於 `&T: Send`）。

兩者皆為自動衍生。使用 `!Send` / `!Sync` 可明確退出衍生。

## 原子操作 {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` 公開了標準原子型別以及明確的記憶體排序（`Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst`）。

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` 是**同步且會阻塞的**操作。它回傳 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`；在呼叫後方寫上 `.await` 並不會使其變成非同步操作。請避免在等待受爭用的鎖時阻塞協作式執行器執行緒。

守衛（guard）透過 `Deref` 提供對受保護值的存取。存取與資源生命週期是兩份獨立的契約：透過守衛成功讀取，並不代表卸除它時就會解鎖互斥鎖。

**已知限制：** 兩個後端對守衛生命週期的實作皆尚未完整。直譯器可能會在守衛仍於作用域內時回報互斥鎖已解鎖。原生清理則可能在離開作用域後仍保留鎖定狀態。在守衛使用期間與釋放時請務必驗證所有權；一般性的原生 RAII 與取消清理尚未確立。請參閱[參考與資源生命週期](/zh-tw/docs/language/references#resource-lifetime)。

## 工作竊取執行器 {#work-stealing-executor}

執行期包含一個工作竊取排程器（work-stealing scheduler）與平台 I/O 驅動程式。這些元件不會讓積極執行的函式主體變得可暫停。若要讓某個操作參與協作式輪詢，其 API 必須實際回傳一個 future，並透過該 future 回報就緒狀態。

直譯器與原生後端需要針對所選 API 分別驗證。請參閱[執行模式](/zh-tw/docs/architecture/runtime-tiers#axis-1-execution-mode)。

## 執行期組態 {#runtime-configurations}

排程器組態使用 `[runtime]` 區段：

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # 自動決定工作執行緒數量
```

執行模式是透過 `[codegen].tier` 或 CLI 旗標另外選擇的。擬議的執行期設定檔（runtime profiles）說明於[執行期設定檔](/zh-tw/docs/architecture/runtime-tiers#axis-3-runtime-profiles)；`[runtime] kind = "full"` 不是受支援的設定檔選擇器。

## 實戰模式 {#worked-patterns}

### 具界限並行的展開／匯聚 {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

更多細節請參閱 **[實戰手冊 → nursery](/zh-tw/docs/cookbook/nursery)**。

### 具背壓的生產者／消費者 {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // 若已滿則暫停
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

完整管線請見**[非同步管線教學](/zh-tw/docs/tutorials/async-pipeline)**。

### 逾時競速 {#racing-with-timeout}

請將逾時範圍包裹在延遲操作之外。若 `fetch(url)` 是一個積極的 `async fn`，將 `fetch(url)` 直接傳入逾時輔助函式，會在該輔助函式啟動之前就先執行擷取。只有在該輔助函式的 API 接受並驅動閉包或明確 future 時，傳入閉包或明確 future 才有意義。不會讓出執行權的阻塞閉包，並不會僅因為作為回呼傳入而變成可中斷的。

對於多步驟操作，請決定截止時間要涵蓋整個操作，還是僅涵蓋單次嘗試。舉例而言，若在每收到一個位元組後就重設逾時，將允許緩慢的對端無限期延長總請求時間。

請參閱[實戰手冊 → 彈性容錯](/zh-tw/docs/cookbook/resilience)以取得組合詞彙表，並確認各 API 的求值契約。

## 延伸閱讀 {#see-also}

- **[標準程式庫 → async](/zh-tw/docs/stdlib/async)** — future、執行器、計時器。
- **[標準程式庫 → sync](/zh-tw/docs/stdlib/sync)** — 原子操作、鎖、屏障（barriers）。
- **[上下文系統](/zh-tw/docs/language/context-system)** — 上下文傳播機制。
- **[執行期分級](/zh-tw/docs/architecture/runtime-tiers)** — 運作原理。
- **[架構 → 執行環境 (θ+)](/zh-tw/docs/architecture/execution-environment)** — 每個任務的上下文結構。
- **[實戰手冊 → 非同步基礎](/zh-tw/docs/cookbook/async-basics)**
- **[實戰手冊 → 通道](/zh-tw/docs/cookbook/channels)**
- **[實戰手冊 → 產生器](/zh-tw/docs/cookbook/generators)**
- **[實戰手冊 → nursery](/zh-tw/docs/cookbook/nursery)**
- **[實戰手冊 → 排程器](/zh-tw/docs/cookbook/scheduler)**
- **[非同步管線教學](/zh-tw/docs/tutorials/async-pipeline)**
