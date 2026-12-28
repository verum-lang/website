---
title: "使用 nursery 進行結構化並行"
description: "將子任務分組、於區塊結束時會合，並復原具型別的失敗。"
locale: "zh-tw"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/zh-tw/docs/cookbook/nursery"
---

# 使用 `nursery` 進行結構化並行 {#structured-concurrency-with-nursery}

**nursery** 會將子任務分組。直譯器會在區塊主體的每一條離開路徑上會合（join）這些子任務，同時確保區塊內的區域值依然存活。子任務也能將具型別的失敗回報給外層的 `recover` 區塊。

Verum 的 nursery 語法如下：

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## 復原子任務失敗 {#recover-a-child-failure}

工作任務與其呼叫端共用 `NurseryError` 宣告。呼叫端會檢查實際的錯誤訊息並回傳 `37`。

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

## 排程選項 {#scheduling-options}

整數型態的 timeout 會以毫秒設定時間預算。當子任務讓出（yield）或等待（await）工作時，直譯器會檢查單調截止時間（monotonic deadline）。若時間到期，nursery 會中斷擱置中的工作並等待其退場。若有子任務自行處理了中斷訊號或阻塞其執行緒，可能會延長這段等待時間。直譯器也會記錄 `max_tasks` 與 `on_error`，其排程行為詳述於語言參考手冊：[Nursery 選項](/zh-tw/docs/language/async-concurrency#options)。

## 受限平行度 {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// 用法：
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore`（`core.async.semaphore`）負責提供非阻塞的並行數量限制；`Mutex.lock()`（`core.sync.mutex`）則是同步方法，且僅在 `.await` 完成後才取得鎖。在正常離開時，nursery 會會合所有子任務。

## 搭配監管機制的即發即忘任務 {#fire-and-forget-with-supervision}

對於需要重啟語意的長期執行背景任務 — 請改用 `Supervisor` 而非 `nursery`：

`Supervisor` 是一個在程式樹中沒有直接實作者的**協定**；`SupervisorHandle` 才是具體的實作型別。子任務的啟動函式是傳給 `supervise` 的參數，而非規格（spec）上的欄位 — `ChildSpec` 僅攜帶策略設定：`name`、`restart`、`shutdown_timeout_ms`、`max_restarts`、`restart_window_secs`、`priority`。

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 每 60 秒最多重啟 5 次
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

監管機制（Supervisor）在 nursery 語意之上擴展了重啟原則 — 請參閱 [`stdlib/runtime`](/zh-tw/docs/stdlib/runtime)。

## 處理常式 {#handlers}

使用 `recover |error| { ... }` 來處理子任務失敗。區塊主體與其復原運算式必須產生相同的型別。拋出的 `NurseryError` 會保留其變體與負載資料。當 nursery 沒有設定復原處理常式時，外層函式將會收到該失敗。

提早返回（early return）會在釋放區域值之前先等待子任務結束。透過 `on_cancel` 處理外部取消動作則需要排程器支援。

## 常見陷阱 {#pitfalls}

### 不要從 nursery 外部存取其管理的資源 {#don-t-reach-outside-the-nursery-for-resources-it-manages}

nursery 可能在中途取消某個任務；從外部存取其資源可能會洩漏建置到一半的狀態：

```verum
// 錯誤：`result` 在取消時可能包含不一致的部分狀態
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// （語法上即被拒絕：未經 Mutex 保護而以可變方式共享 `result`）

// 正確：將結果限定在 nursery 主體的作用域內，且僅在 `.await` 之後才加鎖
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### 需要重啟時請使用 `Supervisor` {#use-a-supervisor-for-restart}

`nursery` 中的任務在失敗時不會自動重啟。對於需要「若工作執行緒崩潰就啟動新的」的長期服務，請使用 `SupervisorHandle`。

### 在沒有 `nursery` 的情況下使用 `spawn` 仍然合法 {#a-spawn-without-a-nursery-is-still-legal}

未受 nursery 包圍的獨立 `spawn` 會回傳一個 `JoinHandle`，呼叫端必須自行 await。這對於臨時的雙任務會合（`let h = spawn work(); ...; h.await;`）是正確的做法 — 但它無法保證任務不會活得比呼叫端還久。

### 巢狀 nursery {#nesting-nurseries}

內層 nursery 會負責會合它自己的子任務。當某個子任務內部建立了自己的 nursery 時，外層作用域會將該子任務視為單一任務並等待其完成。

## 延伸閱讀 {#see-also}

- **[async → nursery](/zh-tw/docs/stdlib/async)** — 完整 API。
- **[runtime → supervision](/zh-tw/docs/stdlib/runtime)** — `Supervisor`。
- **[language/async-concurrency](/zh-tw/docs/language/async-concurrency)** — 語法與規範性參考。
- **[韌性設計](/zh-tw/docs/cookbook/resilience)** — 建立在 nursery 之上的重試、斷路器（circuit breakers）與艙壁隔離（bulkheads）。
- **[通道](/zh-tw/docs/cookbook/channels)** — 用於 nursery 內部的任務間通訊。
- **[非同步管線教學](/zh-tw/docs/tutorials/async-pipeline)** — 貼近正式環境規模的範例。
