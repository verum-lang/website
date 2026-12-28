---
sidebar_position: 4
title: 建置經驗證的 HTTP 服務
description: 結合精化型別、nursery 並行與注入式儲存的迷你網址縮短服務。
locale: "zh-tw"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/zh-tw/docs/tutorials/http-service"
---

# 建置經驗證的 HTTP 服務 {#build-a-verified-http-service}

**時間：60 分鐘。先備知識：[Hello, World](/zh-tw/docs/getting-started/hello-world)、[HTTP 伺服器配方](/zh-tw/docs/cookbook/http-server)、[精化型別模式](/zh-tw/docs/cookbook/refinements)。**

:::caution{title="後端覆蓋範圍"}

共享原子排空旗標在直譯器與原生接收端檢查中皆有覆蓋，但這並不代表已涵蓋整個伺服器生命週期。請求處理、逾時、取消與資源清理仍須透過所選用的後端進行檢查；原生守衛（guard）清理目前仍不完整。參閱 [Listener](/zh-tw/docs/stdlib/net/weft/listener) 與[非同步後端覆蓋範圍](/zh-tw/docs/stdlib/async)。

:::

我們將建置 `shortl` —— 一個網址縮短服務。它透過 POST 接收網址，將其儲存在短代碼下，並將 `/s/<code>` 的訪客重導向至原始網址。過程中我們將會：

- 使用精化型別為領域建模（而非單純字串）。
- 透過上下文系統注入儲存層，讓測試可以抽換為模擬實作。
- 以有界的連線並行度並行服務請求，並透過 `nursery` 管理優雅關機（graceful shutdown）。
- 在代碼產生器上加入 `@verify(formal)`，證明每個產生的代碼皆滿足其不變式。
- 在 `tests/` 底下撰寫測試，實際演練儲存層與 HTTP 處理器。

## 1. 建立專案骨架 {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml`：

```toml
[cog]
name    = "shortl"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# 本教學使用的所有模組皆內建於 `core`。

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. 領域型別 —— 能證明性質的型別 {#2-domain-types-types-that-prove-things}

`src/domain.vr`：

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// 短代碼：6–10 個 [a-z0-9] 字元，排除易混淆的 0/o/1/l。
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// 我們願意縮短的網址：http(s)，長度少於 2048 個位元組。
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// 儲存的對應記錄。
@derive(Clone)
public type Link is {
    public code:    Code,
    public target:  TargetUrl,
    public created: Instant,
    public hits:    Int { self >= 0 },
};

public fn parse_code(raw: Text) -> Result<Code, Text> {
    let re = Regex.new("^[a-hj-km-np-z2-9]+$").unwrap();
    if 6 <= raw.len() && raw.len() <= 10 && re.is_match(raw.clone()) {
        Result.Ok(raw)
    } else {
        Result.Err("invalid short code")
    }
}

public fn parse_target_url(raw: Text) -> Result<TargetUrl, Text> {
    let re = Regex.new("^https?://[^\\s<>\"]+$").unwrap();
    if raw.len() <= 2048
        && (raw.starts_with(&"http://") || raw.starts_with(&"https://"))
        && re.is_match(raw.clone())
    {
        Result.Ok(raw)
    } else {
        Result.Err("invalid target URL")
    }
}
```

透過這些精化型別，`Code` 與 `TargetUrl` 的值本身就攜帶著它們的不變式。由於 `Text.matches` 是純子字串疊代器，因此正規表示式檢查需使用 `Regex.is_match`（透過 `rx#"..."` 或 `Regex.new`）。接受 `&Code` 的函式不可能收到未經檢查的輸入 —— 驗證只在邊界處發生一次。

## 3. 儲存層 —— 協定，而非具體實作 {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`：

```verum
mount self.domain.{Code, Link};

/// 網址縮短服務的儲存層 —— 抽象化設計讓我們可以抽換實作
/// （記憶體內 / Postgres / Redis），而無須更動服務層。
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { public code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. 代碼產生器 —— 證明有效性 {#4-the-code-generator-prove-validity}

`src/codegen.vr`：

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 排除 0/o/1/l

/// 由種子決定性地產生代碼。
/// @verify(formal) 證明結果永遠是合法的 Code。
@verify(formal)
public fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures rx#"^[a-hj-km-np-z2-9]+$".is_match(result.clone())
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant rx#"^[a-hj-km-np-z2-9]*$".is_match(out.clone())
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.char_at(idx).unwrap();
        out.push(ch);
        s = s.wrapping_div(n);
        if s == 0 { s = seed.wrapping_add(i as UInt64 + 1); }
        i += 1;
    }
    out      // 編譯器：依據不變式，out 是合法的 Code
}
```

`invariant` 子句讓 SMT 求解器能夠證明後置條件（postcondition）。每個子句都捕捉了在每次迴圈疊代時都成立的事實；搭配迴圈結束條件，它們便能推導出 `result.len() == length` 與正規表示式述詞。

## 5. 記憶體內儲存（供測試與本地開發使用） {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`：

```verum
mount core.collections.map.{Map, MapEntry};
mount core.sync.rwlock.RwLock;
mount self.domain.{Code, Link};
mount self.store.{Store, StoreError};

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    public fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        // `core.sync.rwlock.RwLock` 是同步鎖；請保持鎖定範圍簡短，
        // 切勿在持有鎖定守衛時跨越 `.await`。
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.get(code.clone()))
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.get().write().expect("store rwlock poisoned");
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared")),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.get().read().expect("store rwlock poisoned");
        Result.Ok(r.len())
    }
}
```

## 6. HTTP 層 {#6-the-http-layer}

`src/http.vr`：

```verum
mount core.base.result.Error;
mount core.context.standard.{Clock, Logger};
mount core.encoding.json.{JsonMap, JsonValue, decode_bytes, stringify};
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.WeftError;
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.text.Text;
mount core.time.Instant;
mount self.codegen;
mount self.domain.{Link, parse_code, parse_target_url};
mount self.store.Store;

fn extract_target(body: &[Byte]) -> Result<Text, Error> {
    let doc = decode_bytes(body)
        .map_err(|e| Error.new(f"invalid JSON: {e.message}"))?;
    match doc {
        JsonValue.JsonObject(fields) => match fields.get("target") {
            Maybe.Some(JsonValue.JsonString(raw)) => Result.Ok(raw),
            _ => Result.Err(Error.new("missing string field 'target'")),
        },
        _ => Result.Err(Error.new("request body must be a JSON object")),
    }
}

fn json_object_field(key: Text, value: JsonValue) -> List<Byte> {
    let mut fields: JsonMap = Map.new();
    fields.insert(key, value);
    stringify(&JsonValue.JsonObject(fields)).into_bytes()
}

/// 縮短網址 —— 接受 JSON 本文 `{"target": "..."}`。
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let raw = extract_target(body)?;
    let target = parse_target_url(raw)
        .map_err(|msg| Error.new(msg))?;

    let seed = Clock.now().as_nanos() as UInt64;
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await
        .map_err(|e| Error.new(f"store: {e:?}"))?;

    // 使用 `JsonValue` + `stringify` 建構動態 JSON（`json#` 標記字面值
    // 會輸出逐字範本，不會對 `${...}` 進行插值）。
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// /s/:code 的重導向處理器
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // 盡力嘗試（best-effort）
            Result.Ok(Response.new(StatusCode.new(302))
                .header("location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    let body = json_object_field("count", JsonValue.JsonInt(count));
    Response.new(StatusCode.ok())
        .header("content-type", "application/json")
        .body(body)
}

/// 將 Weft 請求路由至對應的處理器。
public async fn route(req: WeftRequest) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.path.as_str()) {
        (Method.Post, "/shorten") => match handle_shorten(req.body_bytes()).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(f"shorten failed: {e}");
                let body = json_object_field("error", JsonValue.JsonString(f"{e}"));
                Response.new(StatusCode.bad_request())
                    .header("content-type", "application/json")
                    .body(body)
            }
        },
        (Method.Get, path) if path.starts_with(&"/s/") => {
            let code = path.slice(3, path.len());
            handle_redirect(&code).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}

/// 委派給 `route` 的 Weft `Handler` 配接器。
public type ShortlHandler is {};

implement Handler for ShortlHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>
        using [Store, Clock, Logger]
    {
        Logger.info(f"{req.method} {req.path}");
        Result.Ok(route(req).await)
    }
}
```

## 7. 伺服器迴圈 —— 具備有界並行 {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`：

```verum
mount core.async.executor.RuntimeBuilder;
mount core.base.result.Error;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.net.weft.app.WeftApp;
mount core.signal.ctrl_c;
mount core.time.{Duration, Instant, SystemTime, Time};
mount self.http.ShortlHandler;
mount self.store.Store;
mount self.store_memory.MemoryStore;

const MAX_INFLIGHT: Int = 1024;     // 並行連線數上限

/// 由 `Instant`、`SystemTime` 與 `Time.sleep` 支援的正式環境 `Clock` 提供者。
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` 為同步方法；請使用 `Time.sleep`，而非惰性的
        // `core.async.timer.sleep` future。
        Time.sleep(duration);
    }
}

/// 針對 `core.context.standard.Logger` 的極簡標準輸出 `Logger` 提供者。
public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn serve() -> Result<(), Error> using [Store, Clock, Logger] {
    let server = WeftApp.new(ShortlHandler {})
        .with_max_connections(MAX_INFLIGHT)
        .bind("0.0.0.0:8080")
        .map_err(|msg| Error.new(msg))?;

    let drain_token = server.shutdown_token();
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        // 監聽 Ctrl+C 並觸發伺服器關機。
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // 執行 HTTP/1.1 接收與分派迴圈，直到被取消為止。
        server.serve().await.map_err(|msg| Error.new(msg))?;
    }

    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // 多上下文 `provide`：以逗號分隔的繫結共用同一個區塊。
        // （`in` 僅為單一繫結引入作用域。）
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

值得注意的三個重點：

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** 透過 Weft 的 `ConnectionLimiter` 限制同時處理中的連線上限（對於基於同步 `TcpListener.bind` 的自訂同步迴圈，`core.sync.Semaphore.acquire_guard()` 提供了阻塞式的 RAII 許可證）。
- **`nursery`** 確保訊號監聽任務與伺服器迴圈共享有界生命週期，使關機排空在 `serve()` 返回前妥善完成。
- **`provide A = x, B = y { ... }`** 為一個詞法作用域繫結多個上下文；每個下游函式皆透過 `using [...]` 宣告其所需依賴。

## 8. 測試 {#8-tests}

`verum test` 會自動探索 `tests/` 底下檔案中的頂層 `@test` 與 `@property` 函式。將測試放進 `tests/shortl_test.vr`：

```verum
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.encoding.json.{JsonValue, decode_bytes};
mount core.text.regex.Regex;
mount core.time.{Duration, Instant, SystemTime};
mount cog.codegen;
mount cog.domain.{Link, parse_code, parse_target_url};
mount cog.http.{handle_redirect, handle_shorten};
mount cog.main.WallClock;
mount cog.store.Store;
mount cog.store_memory.MemoryStore;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

@test
fn codegen_produces_valid_code() {
    let c = codegen.generate(12345, 7);
    assert_eq(c.len(), 7);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@property
fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= it && it <= 10 }) {
    let c = codegen.generate(seed, length);
    assert_eq(c.len(), length);
    assert(rx#"^[a-hj-km-np-z2-9]+$".is_match(c));
}

@test
async fn memory_store_round_trip() {
    provide Clock = WallClock {} {
        let store = MemoryStore.new();
        let link = Link {
            code:    parse_code("abc234x").unwrap(),
            target:  parse_target_url("https://example.com").unwrap(),
            created: Clock.now(),
            hits:    0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }
}

@test
async fn shorten_then_redirect() {
    provide Store = MemoryStore.new(),
            Clock = WallClock {},
            Logger = SilentLogger {} {
        let body = "{\"target\": \"https://example.com\"}".into_bytes();
        let resp = handle_shorten(body.as_slice()).await.unwrap();
        assert(resp.status_code().is_success());

        let doc = decode_bytes(resp.body_bytes()).unwrap();
        let code_str = match doc {
            JsonValue.JsonObject(fields) => match fields.get("code") {
                Maybe.Some(JsonValue.JsonString(s)) => s,
                _ => panic("missing 'code' field"),
            },
            _ => panic("expected JSON object"),
        };

        let r = handle_redirect(&code_str).await.unwrap();
        assert_eq(r.status_code().code(), 302);
        let location = r.headers().get(&"location").unwrap();
        assert_eq(location.as_str(), &"https://example.com");
    }
}
```

執行測試與形式化驗證：

```bash
$ verum verify
Verification Report:
============================================================
  ✓ codegen.generate: Proved in 28.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
   test shortl_test::codegen_produces_valid_code          ... ok
   test shortl_test::codegen_is_always_valid              ... ok (256 cases)
   test shortl_test::memory_store_round_trip              ... ok
   test shortl_test::shorten_then_redirect                ... ok
   all 4 tests passed
```

`verum verify` 會將 `codegen.generate` 分派給 SMT 求解器，並**在編譯時期**證明其後置條件。`verum test` 接著執行單元測試與屬性測試（每個 `@property` 預設產生 256 組測試案例）。

## 9. 執行程式 {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# 在另一個終端機視窗
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 接下來可以做什麼 {#10-what-s-next}

- **持久化儲存**：撰寫一個實作 `Store` 協定的 `PostgresStore`。其餘程式碼無須任何修改。
- **TLS**：將 `TlsConfig.server()` 傳遞給 `server.serve_tls(tls)`（參閱 [net → TLS](/zh-tw/docs/stdlib/net/tls/)）。
- **速率限制**：加入一個 `RateLimiter` 上下文，或透過 `ListenerConfig.with_per_ip_max` 設定每個 IP 的連線上限。
- **可觀測性**：使用 `core.net.weft.metrics` 的 `MetricsLayer` 包裝 `ShortlHandler`，以記錄請求次數與延遲直方圖。

## 你學到了什麼 {#what-you-learned}

- **以精化型別作為領域邊界。** `Code` 與 `TargetUrl` 在建構時即拒絕無效的值；下游程式碼無須重複檢查。
- **以計算上下文協定實作相依性注入。** 一份 `Store` 協定、一個用於測試的記憶體內實作，在正式環境中直接抽換 —— 不需要模擬框架。
- **搭配迴圈不變式的 `@verify(formal)`。** 代碼產生器的後置條件是由 `verum verify` 證明的，而不僅是靠測試驗證。
- **具備有界負載的結構化並行。** `WeftApp` 限制處理中的連線數，而 `nursery` 界定優雅關機的作用域。

## 延伸閱讀 {#see-also}

- **[HTTP 伺服器實戰指南](/zh-tw/docs/cookbook/http-server)** —— 較精簡的版本。
- **[經驗證的資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** —— 更深入的 SMT 驗證。
- **[Nursery 實戰指南](/zh-tw/docs/cookbook/nursery)** —— 結構化並行模式。
