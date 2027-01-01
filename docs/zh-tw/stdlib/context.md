---
sidebar_position: 1
title: "context（上下文系統）"
description: "作用域、提供者、層（Layer）、10 個標準上下文、非同步傳播 — using / provide 的執行時期面。"
status: partial
status_detail: "直譯器一致性測試涵蓋 core.context.{scope,error,provider,random,standard,mod}（其中精選的 provider 與 mod 案例已通過雙執行層驗證）；層（layer）的組合由編譯器降階並於語言一致性測試套件中測試。"
locale: "zh-tw"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/zh-tw/docs/stdlib/context"
---

# `core.context` — 相依性注入原語 {#core-context-dependency-injection-primitives}

語言層級上下文系統的執行時期面。使用者透過 `using [...]` 與 `provide ... = ... in { ... }` 進行互動；此處的型別即為編譯器將這些語法建構降階後的目標，外加一套用於建構提供者、層與作用域的具型別 API。

傘狀模組（`core.context`，Ring 3）會重新匯出作用域、提供者、上下文錯誤與標準上下文型別。層的組合則由編譯器負責處理。

### 環層級分層：Ring 0.5 與 Ring 3 {#ring-layering-ring-0-5-vs-ring-3}

標準程式庫將無相依性的 `Random` 合約與其餘標準上下文分離，使較低環層級的模組能夠宣告需要隨機性而不會產生向上相依：

| 模組 | 環層級 | 相依項目 | 內容 |
|---|---|---|---|
| `core.context.random` | **Ring 0.5 (`contract`)** | 僅基礎型別（`Int`、`Float`、`Bool`、`List<Byte>`） | `Random` 上下文合約。讓 Ring 2 模組（例如 `core.math`）能夠宣告 `using [Random]`。 |
| `core.context` / `core.context.standard` | **Ring 3 (`runtime`)** | `core.time`、`core.io`、`core.tracing`、`core.sys` | `Scope`、`ContextScope`、`ContextError`、`Provider<T>`、`LazyProvider<T>`、`ScopedProvider<T>`、9 個平台感知的標準上下文，以及重新匯出源自 `core.context.random` 的 `Random`。 |

使用者指南請參閱 **[語言 → 上下文系統](/zh-tw/docs/language/context-system)**。編譯時期的中繼上下文（meta contexts）請參閱 **[標準程式庫 → meta](/zh-tw/docs/stdlib/meta)**。

## 模組狀態 {#module-status}

上下文支援目前為部分實作。具作用域的回呼（scoped callback）以同步方式執行。若編譯器無法確立其函式主體內的每次呼叫與清理皆能在不暫停的情況下完成，便可能會拒絕該回呼；這也包含部分錯誤回報路徑。

若編譯器在寫入後無法確立所儲存參考的生命週期，亦可能拒絕提供者。請確保透過 `get_ref()` 進行的讀取皆保持在目前快取值的生命週期內。

## 快速入門 {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## 兩個層級的 DI {#two-levels-of-di}

| 層級 | 解析時機 | 開銷 | 使用情境 |
|---|---|---|---|
| **靜態**（`@injectable` / `inject`） | 編譯時期 | 0 ns | 單例（singleton）、已知的固定後端 |
| **動態**（`context Name` / `provide` / `using`） | 工作區域插槽（task-local slots） | ~2–30 ns | 請求作用域、晚期繫結、測試模擬（mock） |

### 選擇靜態或動態 DI {#choosing-di-mode}

- 每當測試需要替換假物件／模擬物件（mock）、狀態以請求或工作為作用域，或希望程式庫程式碼與具體實作保持解耦時，請選用**動態 `context` + `using [...]` + `provide`**。
- 對於行程層級的單例（例如連線池、組態快照、指標登錄表），若編譯時期解析與 0 ns 開銷比逐請求替換更重要，請選用**靜態 `@injectable` + `inject`**。
- 關於 `using [...]` 底層的執行緒區域／工作插槽運作機制，請參閱 [`core.runtime.ctx_bridge`](./runtime.md)。

### 靜態 — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — 於編譯時期解析
}
```

### 動態 — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## 作用域（`scope.vr`） {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // 每個程式一個執行個體
    | Request       // 每個工作樹一個執行個體
    | Transient;    // 每個注入點建立新執行個體
```

### 作用域階層規則 {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>生命週期最長 · 每個程式一個</i>"]
    R["<b>Request</b><br/><i>每個工作樹一個</i>"]
    T["<b>Transient</b><br/><i>每個注入點建立新執行個體</i>"]
    S --> R --> T
```

一個作用域只能相依於生命週期相等或更長的作用域：

| 相依方作用域 | 可相依於 |
|--------------|----------|
| `Singleton` | 僅限 `Singleton` |
| `Request` | `Singleton`、`Request` |
| `Transient` | 任意作用域 |

違反此規則會造成編譯時期錯誤。上方的 `ScopeViolation` 則是執行時期的 `ContextError` 變體，與編譯器診斷代碼各自獨立。

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// 用於 `provide ... in { ... }` 詞法巢狀結構的執行時期深度追蹤記錄。
// `root()` 為深度 0；`enter()` 回傳深度 + 1 的「新」作用域（不會突變接收者）。
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // 父層深度（用於 LIFO 清理）
}
```

---

## 錯誤型別（`error.vr`） {#error-type-error-vr}

這五個變體皆具有公開欄位。可呼叫 `message()` 取得錯誤描述。`ContextError` 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`。

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` 是**執行時期**錯誤型別（當無法解析或提供上下文時回傳／傳播）：

| 變體 | 發生時機 |
|---|---|
| `NotFound` | 目前環境中不存在該上下文 |
| `NotProvided` | 宣告了 `using [X]`，但沒有任何 `provide X` 抵達此次呼叫 |
| `TypeMismatch` | 所提供值的型別與宣告的上下文型別不符 |
| `CircularDependency` | 提供者之間的相依圖存在循環 |
| `ScopeViolation` | 生命週期較長的作用域相依於生命週期較短的作用域 |

這些與型別檢查器為靜態 `@injectable` / `using` 分析（位於 `crates/verum_types`）所發出的**編譯時期**診斷代碼不同：**E611**（直接）與 **E609**（遞移）*負向上下文* `!Ctx` 違規、**E608**（使用了遭排除的上下文），以及 **E808**（在同一作用域內為相同上下文重複 `provide`）。這些代碼以 `crates/verum_error/src/registry.rs` 為準，該處為權威定義。執行時期的 `ContextError` 變體與這些編譯時期代碼之間並無一對一的對應關係——它們屬於不同的層級。

---

## 提供者（`provider.vr`） {#providers-provider-vr}

### `Provider<T>` — 具快取功能的惰性工廠 {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // 從工廠函式建立
    fn of(value: T) -> Self;              // 從預先計算的值建立
    fn get(@noescape &mut self) -> T;     // 解析（惰性；會快取結果）
    fn get_ref(&mut self) -> &T;          // 解析並借用而不複製
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // 函子 / 單子組合（急切求值：先解析 self，再套用 f）。
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — 相容性別名 {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` 是 `Provider<T>` 的公開型別別名，同時從 `core.context.provider` 與傘狀模組 `core.context` 重新匯出。它暴露與 `Provider<T>` 完全相同的工廠、快取與重設 API。

`reset()` 會將提供者標記為未解析。對於 `Provider.new(factory)`，它會釋放快取的值，下次讀取時會重新呼叫工廠函式。對於 `Provider.of(value)`，它會保留所提供的值，下次讀取時會再次將其標記為已解析。`get()` 會回傳一個擁有所有權的複本（clone）。透過 `get_ref()` 借用的值必須在提供者可被重設前使用完畢。

`map` / `flat_map` 採**急切（eager）**求值：它們會立即解析 `self`（執行其工廠函式）並套用 `f`，回傳一個已解析的 `Provider<U>`。將 `f` 延後至首次存取衍生提供者才執行的惰性變體需要可捕捉環境的閉包，目前尚未提供。

### `ScopedProvider<T>` — 在作用域內提供與清理 {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // 在 body 執行期間安裝該值
    // 可失敗的主體：在回傳 Result 之前即會彈出插槽，
    // 因此無論 Ok 或 Err 皆會執行清理（可安全搭配 `?` 傳播）。
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

使用 `ScopedProvider.new` 來建構繫結。巢狀執行會暫時遮蔽同一插槽中的外層值。當回呼回傳、產生錯誤或展開（unwind）時，父層值便會再度可見。插槽橋接層承載的是單一機器字組（machine word）。請使用整數酬載，並以提供該值時所用的相同型別取回每個值。透過此介面進行一般物件的所有權轉移目前不受支援。

### 執行時期存取子 {#runtime-accessors}

這些是編譯器為 `using [Logger]` 內的 `Logger.info(...)` 等呼叫所產生的底層原語：

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // O(1) 插槽讀取，約 2 ns
has_context(slot_id: Int) -> Bool
```

語言的上下文橋接層使用執行時期插槽。明確建構 `core.runtime.env.CapabilityContext` 的應用程式則擁有各自獨立的繫結表。

---

## `Layer` — 宣告式組裝（`layer.vr`） {#layer-declarative-wiring-layer-vr}

層（Layer）將多個 `provide` 繫結分組，以進行模組化的應用程式組裝。編譯器會解析層與層之間的相依關係，並產生最佳化的初始化順序。

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="層名稱屬於應用程式，上下文屬於程式庫"}
`core/context/standard.vr` 宣告了九個上下文——`Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`——而 `layer` 則是真實語法（`grammar/verum.ebnf` 中的 `layer_def`）。範例中繫結「進去」的項目則由您自行定義：`QueryExecutor`、`Migrations`、`PrometheusMetrics` 與 `ConsoleLogger` 都不在 `core/` 中，而層正是用來命名您自有型別的地方。

```verum
// 由應用程式宣告，而非由 core 宣告。
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

使用 `+` 進行組合（由左至右；編譯器會在編譯時期解析相依順序並偵測循環）：

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // 依相依順序展開每一個 `provide`
    run_server();
}
```

:::note{title="僅文件模組"}
`core/context/layer.vr` 並未提供**任何 Verum 型別**——`layer { … }` 與 `layer A = B + C;` 皆為*編譯器*建構（文法中的 `layer_def` / `layer_expr`），於 `crates/verum_compiler` 進行降階。標準程式庫中並不存在執行時期的 `Layer.new().with_singleton(...).run(...)` 建構器型別；目前尚未提供值層級的 `Layer` 建構器（參閱 [`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)）。
:::

---

## 10 個標準上下文 {#the-10-standard-contexts}

這十個皆宣告為純粹的可注入上下文（`public context Name { ... }`，不具 `self` 參數——有別於雙重種類的 `context protocol` 宣告）。每個上下文都遵循相同模式：以 `using [Name]` 宣告需求，並以 `provide Name = impl` 提供實作。

其中九個宣告於 `core/context/standard.vr`；`Random` 則位於 `core/context/random.vr`。

### `Logger` — 結構化記錄（9 個方法） {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` 是上下文系統的記錄嚴重等級（`Trace | Debug | Info | Warn | Error | Fatal`，實作 `PartialEq`、`Eq`、`Ord`、`Clone`、`Copy`、`Debug` 與 `Display`）——與 `core.base.log.LogLevel` 不同（後者沒有 `Fatal`）。這項重複設計是刻意的：兩者面向不同對象，具有不同的變體集合。

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // severity() 的反函式
}
```

`from_severity` 在 `0..=5` 範圍內可與 `severity()` 往返轉換（`from_severity(l.severity()) == Some(l)`），超出範圍的序數則會回傳 `Maybe.None`——在將等級序列化為序數時（例如作為 Prometheus 標籤）相當實用。

`ContextLogRecord` 攜帶供 `Logger.log_record` 使用的結構化中繼資料，並實作 `Debug` 與 `Display`：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `level` | `public level: ContextLogLevel` | 嚴重等級（`Trace`..`Fatal`）。 |
| `message` | `public message: Text` | 人類可讀的日誌訊息。 |
| `target` | `public target: Text` | 子系統或模組目標標籤。 |
| `timestamp` | `public timestamp: SystemTime` | 記錄的掛鐘時間戳記。 |
| `fields` | `public fields: List<(Text, Text)>` | 附加至日誌項目的有序鍵值對。 |

### `Database` — 關聯式存取（6 個方法） {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` 與 `QueryResult` 承載表格式查詢結果（兩者皆實作 `Debug` 與 `Display`）：

| 型別 | 成員 | 簽章／型別 | 說明 |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | 依結果順序排列的欄位名稱。 |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | 儲存格值（`Maybe.None` 代表 SQL `NULL`）。 |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | 借用第一個符合 `column` 的欄位值，若缺少欄位或為 `NULL` 則回傳 `Maybe.None`。 |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | 借用 `index` 處的值，若超出邊界或為 `NULL` 則回傳 `Maybe.None`。 |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | 由 `Database.query` 具體化傳回的資料列。 |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | 受陳述式修改的資料列數量。 |

### `Auth` — 驗證與授權（4 個方法） {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` 描述通過驗證的主體（實作 `Debug` 與 `Display`）：

| 成員 | 簽章／型別 | 說明 |
|---|---|---|
| `id` | `public id: Text` | 穩定的主體識別碼。 |
| `name` | `public name: Text` | 已驗證使用者的顯示名稱。 |
| `roles` | `public roles: List<Text>` | 指派的授權角色。 |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | 若 `roles` 包含 `role` 則回傳 `true`。 |

### `Config` — 應用程式組態（5 個方法） {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — 鍵值快取（5 個方法） {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — 計數器、量表與直方圖（5 個方法） {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — 分散式追蹤（5 個方法） {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — 可測試的時間（3 個方法） {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

可進行模擬測試：在測試中可使用 `provide Clock = FakeClock.at(epoch())`。

### `Random` — 可測試的隨機性（5 個方法，Ring 0.5） {#random-testable-randomness-5-methods-ring-0-5}

定義於 `core.context.random`（Ring 0.5），使較低環層級的數值程式庫能夠相依於 `Random` 而無須引入 `core.time` 或 `core.io`；並由 `core.context.standard` 與 `core.context` 重新匯出。

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — 可測試的檔案操作（8 個方法） {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## 非同步傳播規則 {#async-propagation-rules}

當一個工作（task）生成（spawn）或暫停（suspend）時，其上下文堆疊會發生什麼變化？

| 事件 | 行為 |
|---|---|
| `spawn task` | 子工作會複製父工作的上下文堆疊 |
| `.await` | 在暫停期間保留上下文堆疊 |
| 產生器 `yield` / 恢復 | 於 yield 時拍攝堆疊快照，於恢復時還原 |
| 通道 `send` / `recv` | **不**傳播——通道僅為資料管線 |
| `nursery { spawn ... }` | 每個子工作皆繼承該 nursery 的堆疊 |
| `provide X = v in { ... }` | 在該區塊期間安裝 `v`，離開區塊時解除繫結 |

此機制透過 `env_ctx_get`、`env_ctx_set` 與 `env_ctx_end` 實作於 `runtime.ctx_bridge`。

---

## 負向與轉換上下文 {#negative-and-transformed-contexts}

`using [...]` 的進階形式：

```verum
// 負向 — 在此作用域明確禁止 IO
fn pure_compute() using [!IO] { ... }

// 轉換 — 縮減能力權限
fn audit() using [Database.readonly()] { ... }

// 條件式 — 僅在設定了 cfg 旗標時才要求
fn optionally_log() using [Logger if cfg.debug] { ... }

// 別名 — 同一型別的多個上下文
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

負向上下文於編譯時期強制執行：宣告 `using [!IO]` 的函式不得遞移呼叫任何 `using` 子句包含 `IO` 的函式。違規將產生 **E611**（直接）或 **E609**（遞移）錯誤。

---

## CapabilityContext 內部實作 {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` 擁有一個編號插槽表，以及第二個以 `TypeId` 為鍵的表。每個項目皆借用一個具型別的 `CapabilityLoan`。在所有讀取期間，持有者與其原始值都必須維持存活。

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 分岔（Fork）語意 {#fork-semantics}

`parent.fork()` 會複製兩張表。在子物件上呼叫 `provide(&loan)` 會回傳一個帶有新繫結的子物件。`get<T>()` 會讀取具型別的動態項目，而 `get_slot<T>(slot)` 則會讀取透過 `set_slot` 安裝的項目。請求的型別不符時會產生 `Maybe.None`。父物件則保留其原有的繫結。可參閱這個讀取父物件與子物件上兩個不同配額的[實作範例](/zh-tw/docs/stdlib/runtime#execution-environment-runtime-env)。

---

## 交叉參考 {#cross-references}

- **[語言 → 上下文系統](/zh-tw/docs/language/context-system)** — 使用者層級介面。
- **[語言 → 上下文系統 → 中繼上下文](/zh-tw/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — 編譯時期鏡像。
- **[標準程式庫 → meta](/zh-tw/docs/stdlib/meta)** — 14 個中繼能力上下文。
- **[標準程式庫 → runtime](/zh-tw/docs/stdlib/runtime)** — `ExecutionEnv`、`ctx_bridge`。
- **[架構 → 執行環境](/zh-tw/docs/architecture/execution-environment)** — 四大支柱如何組合。
