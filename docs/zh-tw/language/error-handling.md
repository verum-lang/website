---
sidebar_position: 16
title: 錯誤處理
description: "Verum 文件：錯誤處理。"
locale: "zh-tw"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/zh-tw/docs/language/error-handling"
---

# 錯誤處理 {#error-handling}

Verum 具備五層錯誤防禦機制：

1. **以型別預防** —— 精化型別讓整類錯誤根本無法表示。
2. **靜態驗證** —— SMT 在執行時期之前便證明各項義務。
3. **明確處理** —— `Result<T, E>` 與 `Maybe<T>` 皆為一等值。
4. **容錯機制** —— 監督、重啟與斷路器。
5. **Panic 隔離** —— `panic` 作為最後手段，並予以隔離。

## `Result<T, E>` {#result}

標準的錯誤型別：

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### 使用 `?` 傳遞錯誤 {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // 若為 Err，提早回傳
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` 會解開 `Result.Ok` 或 `Maybe.Some`。在同一可呼叫物件的 `try` 區塊之外，失敗會從最內層包圍該運算式的函式或閉包提早回傳。其回傳型別決定要選用的 `FromResidual` 轉換。記錄欄位、函式引數或帶有型別標註的區域變數可為運算式提供預期型別，但不會改變該回傳邊界。

諸如 `F: fn(Int) -> Result<Int, E>` 的回呼約束會由所選呼叫提供閉包的錯誤型別 `E`。巢狀回呼會透過自身的結果型別傳遞 `?`。

具名泛型函式亦可提供復原操作。給定 `value: Result<T, ParseError>`，將 `recover<X>(ParseError) -> Result<X, FrameError>` 傳入 `value.or_else(recover)` 時，會推導出 `X = T` 並產生 `Result<T, FrameError>`。該具名函式的每一個型別參數都必須由該次呼叫決定。

當運算元與回傳型別使用不同的錯誤型別時，`Result<_, F>` 會透過帶有 `E: From<F>` 約束的 `E.from(error)` 傳遞至 `Result<_, E>`。將 `Maybe.None` 傳遞至 `Result` 時需要 `E: Default`，並回傳 `Result.Err(E.default())`。反之，將 `Result.Err` 傳遞至 `Maybe` 則會回傳 `Maybe.None` 並捨棄錯誤值。當缺值需要特定錯誤時，請在 `?` 之前先使用 `ok_or` 或 `ok_or_else`。

有關 `Try` 與 `FromResidual` 合約，請參閱[標準程式庫轉換表](/zh-tw/docs/stdlib/base#controlflow-and-try)。

### 收集與分割結果 {#collecting-and-partitioning-results}

`collect_results` 會依序回傳成功值，並在遇到第一個錯誤時立即停止。`partition_results` 則會消耗整個輸入，並在兩個輸出串列中各自保留原始順序。

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

自訂惰性來源可實作 `core.base.iterator.ConsumingIterator`。將其 `Item` 宣告為 `Result<T, E>`。每次呼叫 `into_next(self) -> Maybe<(Self.Item, Self)>` 皆會消耗目前的游標。若有項目則回傳 `Maybe.Some((item, next_cursor))`，結尾時則回傳 `Maybe.None`。這讓收集器得以在推進或捨棄其餘游標的同時保留每個項目。回傳的參考其所指向的物件生命期必須長於被消耗的游標。選用的 `remaining_lower_bound` 方法提供容量提示，預設值為零。

## `throws` {#throws}

部分函式會宣告具型別的錯誤邊界：

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // 可能拋出 ParseError
    resolve(text_addr)?                    // 可能拋出 DnsError
}
```

- `throws(E)` 宣告預期拋出的錯誤型別。在 `try/recover` 之外使用 `throw` 時，若缺少或不相容 `throws` 宣告，目前會產生警告。此標註並不保證每一個失敗都已被處理。
- `throw ErrorValue` 建構並傳遞錯誤。
- 多個錯誤型別寫作 `throws(A | B | C)` —— 編譯器會自動合成對應的和型別。

## `try` / `recover` / `finally` {#try-recover-finally}

結構化錯誤處理：

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` —— 可能拋出錯誤的區塊。
- `recover` —— 對錯誤進行模式比對。
- `finally` —— 必定會執行（無論成功、失敗或提早回傳）。

閉包風格的變體寫法：

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

每個復原處理常式（handler）各自擁有其模式繫結。這些繫結在該處理常式的守衛條件（guard）與主體中可用，但在兄弟處理常式或 `recover` 之後皆不可用。無論周圍運算式的型別是推導而得或明確標註，守衛條件的型別都必須是 `Bool`。處理常式可以遮蔽外層繫結，且不會在離開處理常式後取代外層繫結。

當例外離開作用域時，清理程序會在包圍的處理常式收到該例外前，先撤銷仍存活的擁有者。若同步的 `Drop.drop` 解構子在一般離開作用域期間引發明確的 `throw`——無論是純量值還是曾被擁有的記錄，包含 `Heap<T>` 的釋放與元組兄弟欄位的釋放——在原始碼與序列化的 VBC（Verum 位元組碼）映像檔上，所拋出的值都會跨 `try ... recover` 完整保留，並與 `panic(...)` 所引發的執行時期 `PanicInfo` 封包有所區別。轉移進 `throw` 的具名擁有區域變數，以及由 `recover` 擷取的擁有繫結，各自皆會乾淨地釋放一次。若某個 `Drop` 方法在先前例外已處於堆疊展開（unwinding）過程中再度拋出錯誤，執行時期會將此二次失敗回報至標準錯誤輸出，繼續完成清理，並將原始例外傳遞給 `recover`。

### 巢狀可呼叫物件與復原 {#nested-callables-and-recovery}

在 `try` 區塊內，`?` 會將失敗導向該可呼叫物件中的復原處理常式。巢狀函式或閉包擁有各自獨立的復原作用域：在外層 `try` 內宣告閉包，並不會讓外層 `recover` 去處理閉包內部的 `?`。若沒有區域 `try`，回傳 `Result` 的閉包會將錯誤回傳給其呼叫端，即使在周圍的 `try` 已結束之後才被呼叫亦同。

閉包內部的 `try` 會於區域內處理失敗。外層可呼叫物件則為後續運算式保留自己的處理常式。若呼叫端在自己的 `try` 中對閉包回傳的 `Result` 套用 `?`，該次獨立傳遞將使用呼叫端的復原處理常式。

## 以精化型別預防錯誤 {#preventing-errors-with-refinements}

精化型別讓整類錯誤變得無法發生：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

這裡不存在 `Err(DivByZero)` 情況，因為 `b` 不可能為零 —— 若以可能為零的 `b` 呼叫 `divide`，將會產生型別錯誤。

## 監督 {#supervision}

對於長時間執行的並行系統，`SupervisorHandle`（實作 `core.runtime.supervisor` 中的 `Supervisor` 協定）會依據 `SupervisionStrategy` 監督並重啟失敗的子任務：

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` 接受一個 future 工廠函式（`fn() -> F`），使監督者得以在每次重啟時建構全新的 future，並搭配設定了 `SupervisorRestartStrategy`（`Permanent`、`Transient` 或 `Temporary`）的 `ChildSpec`。呼叫 `sup.shutdown().await` 即可乾淨地停止監督者與所有受監督的子任務。

監督策略（`SupervisionStrategy`）：
- `OneForOne` —— 僅重啟失敗的子任務，其餘兄弟任務繼續執行。
- `OneForAll` —— 重啟失敗的子任務及其所有兄弟任務。
- `RestForOne` —— 重啟失敗的子任務及在它之後啟動的所有子任務。

## 斷路器 {#circuit-breakers}

用於應對不穩定的下游相依服務：

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// 斷路器不會直接包裝閉包 —— 請在呼叫前檢查就緒狀態。
// 它負責回答是否允許呼叫，並在呼叫結束後接收結果通知。
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` 的行為與上述設定值相同。連續失敗達 `failure_threshold` 次後斷路器便會開啟；在經過 `reset_timeout_ms` 之前 `is_call_allowed` 都會回傳 `false`，之後則會允許 `half_open_max_calls` 次探測呼叫，再決定是否重新閉合。

將決策與回報分離是刻意設計：斷路器永遠不擁有 future，因此對非同步呼叫、阻塞呼叫或自行計數的批次操作都能以相同方式運作。

## 重試 {#retries}

以可變參考傳入策略，並提供一個每次嘗試皆建立一個 future 的函式。該 future 會回傳該次嘗試的值或錯誤。

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` 與 `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` 在 `cond` 為假時會觸發 panic（或在帶有 `@cfg(release)` + `@verify(static)` 證明的發行組建中被移除）。
- `panic(msg)` 會展開目前的任務。在受監督的上下文中，由監督者決定如何回應；在監督者之外，`panic` 會中止整個處理程序。

`unreachable()` 與 `todo()` 是帶有慣用語意的 panic。

## 不要將 panic 用於控制流程 {#don-t-use-panic-for-control-flow}

Panic 適用於「這絕對不應該發生」的情況；「這有可能不會成功」的情況請使用 `Result` / `Maybe`。

## 錯誤與 `Drop` {#errors-and-drop}

在 API 設計中應將 `Drop.drop` 視為不會失敗的清理操作。雖然在一般同步釋放過程中明確引發的 `throw` 會傳遞至外層的 `recover` 處理常式（且堆疊展開期間發生的二次解構子失敗會在保留原始例外為主體的同時回報至標準錯誤輸出），但合理情況下可能失敗的清理作業應提供一個回傳 `Result` 的可失敗 `close()` 方法，讓呼叫端能明確處理錯誤。

## 實戰範例 —— 組合五層防禦 {#worked-example-composing-the-five-layers}

為不穩定的遠端服務打造具韌性的用戶端，依序運用每一層防禦機制：

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry 是接受組態的「獨立函式」，而非 `retry` 物件上的方法：
        // 位於 `core.async.spawn_with` 中的 `execute_with_retry_config(f, config)`。
        // 它會在達到 `max_retries` 後回傳，因此「次數耗盡即是 `Err`」——
        // 沒有 `retry.exhausted()` 述詞可查詢，重試邏輯都在函式內部完成。
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

逐層拆解：

1. **預防** —— `events: NonEmpty<Event>` 在呼叫邊界便消除了空批次的邊界情況。
2. **驗證** —— 重試預算包含於 `RetryConfig` 中，使編譯器得知該分支僅在重試預算耗盡後才可達。
3. **處理** —— 貫穿使用 `Result`，避免用 `?` 捷徑而掩蓋斷路器開啟的訊號。
4. **容錯** —— 結合 `CircuitBreaker` 與 `RetryConfig`；此函式上層的監督者會在發生 panic 時將其重啟。
5. **隔離** —— 全程未使用任何 `panic`；呼叫端必定只會收到具型別的 `Error`。

關於圍繞此函式的監督樹接線方式，請參閱 **[實戰指南 → 韌性架構](/zh-tw/docs/cookbook/resilience)**。

## 延伸閱讀 {#see-also}

- **[函式](/zh-tw/docs/language/functions)** —— `throws`、`ensures`、`requires`。
- **[標準程式庫 → base](/zh-tw/docs/stdlib/base)** —— `Result`、`Maybe` 與錯誤型別。
- **[驗證 → 合約](/zh-tw/docs/verification/contracts)** —— 合約如何將錯誤轉化為編譯時期義務。
- **[實戰指南 → 韌性架構](/zh-tw/docs/cookbook/resilience)** —— 在完整管線中結合重試、斷路器與監督機制。
- **[非同步與並行](/zh-tw/docs/language/async-concurrency)** —— 結構化並行與取消機制如何與錯誤流程互動。
