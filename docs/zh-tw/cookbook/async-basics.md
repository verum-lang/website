---
title: "Async / await 基礎"
description: "即時求值的非同步呼叫、顯式 Future、產生的工作以及正確處理完成狀態。"
locale: "zh-tw"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/zh-tw/docs/cookbook/async-basics"
---

# Async / await 基礎 {#async-await-basics}

目前的實作針對 `async fn` 呼叫、實作 `Future` 的顯式值，以及透過 `spawn` 建立的工作（task）有著不同的完成路徑。在將它們組合使用時，以下的限制十分重要。如需完整語法說明，請參閱[非同步與並行](/zh-tw/docs/language/async-concurrency)。

## `async fn` {#an-async-fn}

**目前實作限制：** 呼叫 `async fn` 會即時求值並執行其函式主體，然後直接傳回結果。降階（lowering）過程不會建立等待 `.await` 才啟動的暫停狀態 Future。`async` 修飾詞允許在函式內部使用等待點（await point），但不會延遲呼叫本身的副作用（side effect）。

`spawn` 區塊會將操作放入子工作中執行。對該關鍵字傳回的工作控制代碼使用 `.await`，即可取得該工作的結果：

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

預期輸出：

```text
before call
double ran
after call
double ran
async-basics: ok
```

第一次 `double` 呼叫會在印出 `after call` 之前執行；第二次則在產生的（spawned）區塊內執行。對直接的非同步呼叫使用 `.await` 是在已即時計算出的值周圍建立一個讓出點（yield point）；對 `spawn` 關鍵字傳回的控制代碼使用 `.await` 則是等待子工作完成。請參閱[非同步呼叫語意](/zh-tw/docs/language/async-concurrency#async-functions)與[關鍵字 await 處理程式](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs)。

## 驅動顯式 Future {#driving-an-explicit-future}

顯式 Future 會實作 `core.async.future.Future`。當仍有工作待完成時，其 `poll` 方法會傳回 `Poll.Pending`，完成時則傳回 `Poll.Ready(output)`。`.await` 會產出關聯的 `Output` 型別，而該輸出本身也可以是一個 `Result`。

這與將即時求值非同步呼叫的結果指派給變數不同。加上 `Future` 協定標註並不會讓即時求值的 `async fn` 呼叫延後執行。

`block_on`（`core.async.executor.block_on`）是用於顯式 Future 的執行器 API。請勿將已計算完畢的非同步結果傳入其中，並期待執行器去執行它先前的副作用。選擇該路徑前，請先查閱[執行器限制](/zh-tw/docs/stdlib/async#localexecutor)；`block_on` 與顯式執行器 API 尚未具備與上述關鍵字範例同等的完整驗證涵蓋度。

## 工作結果與 Join 錯誤 {#task-results-and-join-errors}

目前的實作公開了兩種不同的完成路徑：

| 等待中的值 | 完成結果值 |
|---|---|
| 從 `spawn` 關鍵字推導出的控制代碼 | 在目前的關鍵字路徑上為工作主體的結果 `T`。若主體傳回 `Result<T, E>`，這便是你會收到的結果。 |
| 透過宣告的 `Future` 實作取得的程式庫 `core.async.task.JoinHandle<T>` | `Result<T, JoinError>`。若 `T` 本身已經是 `Result<Value, WorkError>`，完成結果會有兩層 `Result`。 |

程式庫函式 `core.async.task.spawn(future)` 會將傳入的 `Future + Send` 值排程至作用中的 `AsyncRuntime`（`current_runtime()`），並傳回 `JoinHandle<F.Output>`。在沒有作用中 `AsyncRuntime` 的情況下呼叫 `core.async.task.spawn` 會明確觸發 panic。相較之下，上述可執行範例使用的是 `spawn { ... }` 關鍵字，它執行於編譯器的關鍵字工作路徑並直接產出 `T`。

就程式庫 `JoinHandle<T>` 的合約而言，`Result.Ok(Result.Ok(value))` 代表應用程式成功，`Result.Ok(Result.Err(error))` 代表應用程式拒絕，而 `Result.Err(JoinError.Cancelled)` 或 `Result.Err(JoinError.Panicked)` 則代表 join 失敗。這兩個 `JoinError` 變體皆不帶有酬載（payload）。其取消方法為 `cancel()`。

**已知限制：** 關鍵字工作表示法與程式庫的 `JoinHandle<T>` 記錄型別**無法互換**。顯式型別標註、記錄欄位與匯入的泛型包裝器可能會選用不同的檢查或 await 路徑。請勿為了取得取消功能或額外的錯誤層，而替關鍵字工作加上程式庫控制代碼的型別標註。特別要注意的是，僅因為程式庫中宣告了 `JoinError` 變體，並不代表關鍵字工作失敗時一定會以 `JoinError` 的形式回報。這項差異可從[型別檢查器 await 規則](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs)、[await 降階實作](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)以及[程式庫工作實作](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)中看出。

關鍵字控制代碼可以收集在經型別推論的清單中，例如以 `let mut pending = List.new()` 初始化的清單。請保留推論出來的控制代碼型別，不要用無關的程式庫記錄型別去標註該集合。

收集工作結果時，每個控制代碼僅應消耗一次。如果你的操作必須等待所有子工作完成後才能提交資料，請在 join 其餘子工作的同時保留失敗記錄，最後再決定是否提交。在遇到第一個應用程式錯誤時就提前返回，並無法保證同級子工作已經結束。僅有成功路徑的範例無法證明 panic 或取消時的清理行為；請務必在你部署的執行模式下驗證那些路徑。

## 逾時與取消 {#timeouts-and-cancellation}

引數會在函式接收到它們之前就完成求值。將即時求值的非同步呼叫傳給 `timeout`、`join` 或其他 Future 組合子，並不會讓該呼叫變成惰性求值（lazy）。當邊界必須包圍整個操作時，請使用顯式 Future 或 API 文件中記載的延遲操作形式。即使是延遲執行的阻塞式呼叫，也需要中斷機制或協作式輪詢（cooperative polling），逾時才能真正停止其工作。

`.await` 並非通用的取消檢查點。取消與清理行為取決於具體的操作、執行器與後端。請將阻塞性工作移出臨界區（critical section），並避免在持有鎖（lock）的同時等待無關的 I/O。請參閱[取消 API](/zh-tw/docs/stdlib/async#cancellation)與[防衛器生命週期限制](/zh-tw/docs/language/async-concurrency#mutex-rwlock)。

## 捨棄的結果 {#discarded-results}

捨棄即時求值非同步呼叫的結果，仍會執行其函式主體。捨棄顯式 Future 則不會驅動其 `poll` 實作；而捨棄工作控制代碼亦無法保證其子工作已完成。請妥善處理應用程式結果，並保留相關的 Future 或工作控制代碼，直到滿足操作對完成狀態的要求為止。

## 延伸閱讀 {#see-also}

- [非同步與並行](/zh-tw/docs/language/async-concurrency) —— 語法與執行邊界。
- [`core.async`](/zh-tw/docs/stdlib/async) —— API 簽章與後端限制。
- [Nursery](/zh-tw/docs/cookbook/nursery) —— 工作作用域。
- [通道（Channels）](/zh-tw/docs/cookbook/channels) —— 工作之間的通訊。
- [產生器（Generators）](/zh-tw/docs/cookbook/generators) —— `fn*` 與 `async fn*`。
