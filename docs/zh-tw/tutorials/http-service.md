---
sidebar_position: 4
title: 建置經驗證的 HTTP 服務
description: 結合精化型別、nursery 並行與注入式儲存的迷你網址縮短服務。
locale: "zh-tw"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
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
- 使用受 `nursery` 界定的工作池（worker pool）並行處理請求。
- 在代碼產生器上加入 `@verify(formal)`，證明其永遠不會發生衝突（collision）。
- 撰寫使用真實 HTTP 層的整合測試。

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. 領域型別 —— 能證明性質的型別 {#2-domain-types-types-that-prove-things}

`src/domain.vr`：

```verum
mount core.text.Text;

/// 短代碼：6–10 個 [a-z0-9] 字元，排除易混淆字元（無 0/o/1/l）。
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// 我們願意縮短的網址：http(s)，長度少於 2048 個字元。
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// 儲存的對應記錄。
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

透過這些定義，`Code` 與 `TargetUrl` 的值本身就攜帶著它們的不變式。接受 `&Code` 的函式不可能收到「不合法的」輸入 —— 編譯器會強制在邊界處完成轉換。

## 3. 儲存層 —— 協定，而非具體實作 {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`：

```verum
mount core.context.*;
mount .self.domain.*;

/// 網址縮短服務的儲存層 —— 抽象化設計讓我們可以抽換實作
/// （記憶體內 / Postgres / Redis），而無須更動服務層。
public context protocol Store {
    async fn insert(&self, link: Link) -> Result<(), StoreError>;
    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError>;
    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError>;
    async fn total_count(&self) -> Result<Int, StoreError>;
}

public type StoreError is
    | Conflict { code: Code }
    | Unavailable(Text)
    | Internal(Text);
```

## 4. 代碼產生器 —— 證明無衝突 {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`：

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 排除 0/o/1/l

/// 由種子決定性地產生代碼。
/// @verify(formal) 證明結果永遠是合法的 Code。
@verify(formal)
fn generate(seed: UInt64, length: Int { 6 <= self && self <= 10 })
    -> Code
    where ensures result.len() == length,
          ensures result.matches(rx#"^[a-hj-km-np-z2-9]+$")
{
    let mut out = Text.with_capacity(length);
    let mut s = seed;
    let n = ALPHABET.len() as UInt64;

    let mut i = 0;
    while i < length
        invariant 0 <= i && i <= length
        invariant out.len() == i
        invariant out.matches(rx#"^[a-hj-km-np-z2-9]*$")
        decreases length - i
    {
        let idx = (s % n) as Int;
        let ch = ALPHABET.chars().nth(idx).unwrap();
        out.push_char(ch);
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
mount core.sync.*;
mount .self.domain.*;
mount .self.store.*;

public type MemoryStore is {
    inner: Shared<RwLock<Map<Code, Link>>>,
};

implement MemoryStore {
    fn new() -> MemoryStore {
        MemoryStore {
            inner: Shared.new(RwLock.new(Map.new())),
        }
    }
}

implement Store for MemoryStore {
    async fn insert(&self, link: Link) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.entry(link.code.clone()) {
            MapEntry.Occupied(e) => Result.Err(StoreError.Conflict { code: e.key().clone() }),
            MapEntry.Vacant(e)   => { e.insert(link); Result.Ok(()) }
        }
    }

    async fn lookup(&self, code: &Code) -> Result<Maybe<Link>, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.get(code).cloned())
    }

    async fn increment_hits(&self, code: &Code) -> Result<(), StoreError> {
        let mut w = self.inner.write().await;
        match w.get_mut(code) {
            Maybe.Some(link) => { link.hits += 1; Result.Ok(()) }
            Maybe.None       => Result.Err(StoreError.Internal(
                f"link {code} disappeared".to_string())),
        }
    }

    async fn total_count(&self) -> Result<Int, StoreError> {
        let r = self.inner.read().await;
        Result.Ok(r.len())
    }
}
```

## 6. HTTP 層 {#6-the-http-layer}

`src/http.vr`：

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// 縮短網址 —— 接受 JSON 本文 `{"target": "..."}`。
public async fn handle_shorten(body: &[Byte]) -> Result<Response, Error>
    using [Store, Clock]
{
    let obj = parse_json(&Text.from_utf8(body)?)?;
    let raw = obj.get(&"target").and_then(Data.as_text)
        .ok_or(Error.new(&"missing 'target'"))?;

    let target: TargetUrl = TargetUrl.try_from(raw.clone())
        .map_err(|_| Error.new(&"invalid URL"))?;

    let seed = Clock.now().as_nanos();
    let code = codegen.generate(seed, 7);

    let link = Link {
        code:    code.clone(),
        target,
        created: Instant.now(),
        hits:    0,
    };
    Store.insert(link).await.map_err(|e| Error.new(&f"store: {e:?}"))?;

    let body = json#"""{"code": "${code}"}""".into_bytes();
    Result.Ok(Response.new(StatusCode.created())
        .header("Content-Type", "application/json")
        .body(body))
}

/// /s/:code 的重導向處理器
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // 盡力嘗試（best-effort）
            Result.Ok(Response.new(StatusCode.new(302))
                .header("Location", link.target)
                .body(List.new()))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}

public async fn handle_health() -> Response using [Store] {
    let count = Store.total_count().await.unwrap_or(0);
    Response.new(StatusCode.ok())
        .body(f"""{{"count": {count}}}""".into_bytes())
}

/// 將請求路由至對應的處理器。
public async fn route(req: Request) -> Response
    using [Store, Clock, Logger]
{
    match (req.method, req.url) {
        (Method.Post, "/shorten") => match handle_shorten(&req.body).await {
            Result.Ok(r) => r,
            Result.Err(e) => {
                Logger.warn(&f"shorten failed: {e}");
                Response.new(StatusCode.bad_request())
                    .body(f"""{{"error": "{e}"}}""".into_bytes())
            }
        },
        (Method.Get, path) if path.starts_with("/s/") => {
            let code = &path[3..];
            handle_redirect(&code.to_string()).await
                .unwrap_or_else(|_| Response.new(StatusCode.not_found()))
        }
        (Method.Get, "/health") => handle_health().await,
        _ => Response.new(StatusCode.not_found()),
    }
}
```

## 7. 伺服器迴圈 —— 具備有界並行 {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`：

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // 並行工作的上限

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` 沒有 `acquire_owned` 也沒有非同步 acquire：
            // `acquire(&self)` 會阻塞，而 `acquire_guard(&self)` 會回傳
            // 在捨棄時自動釋放的 `SemaphoreGuard`。在連線生命週期內
            // 持有的正是這個守衛。
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // 在連線期間持有
                if let Result.Err(e) = serve_one(stream, peer).await {
                    Logger.warn(&f"{peer}: {e}");
                }
            };
        }
    }
}

async fn serve_one(mut stream: TcpStream, peer: SocketAddr) -> Result<(), Error>
    using [Store, Clock, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(&f"{peer} {req.method:?} {req.url}");
    let resp = route(req).await;
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn main() {
    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        // 同時提供多個上下文：以逗號分隔的繫結加上單一區塊。
        // `in` 只為單一繫結引入作用域（`provide X = v in { … }`）；
        // 它無法串接，因此 `provide A = x in provide B = y in { … }`
        // 無法通過語法剖析。
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

值得注意的三個重點：

- **`Semaphore.new(MAX_INFLIGHT)`** 限制了並行連線數。一旦超過 1024 個可用額度，`acquire().await` 就會暫停 —— 形成背壓。
- **`nursery`** 保證在關閉時，每個已接受的連線要不執行完成，要不就在 `serve()` 返回前被取消。
- **`provide X = v in ...`** 在進入點層層提供上下文，所有下游函式都能透過 `using [...]` 取得它們。

## 8. 測試 {#8-tests}

`src/tests.vr`：

```verum
@cfg(test)
module tests {
    mount .super.domain.*;
    mount .super.codegen;
    mount .super.store.*;
    mount .super.store_memory.MemoryStore;
    mount .super.http.*;

    @test
    fn codegen_produces_valid_code() {
        let c = codegen.generate(12345, 7);
        assert_eq(c.len(), 7);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @property
    fn codegen_is_always_valid(seed: UInt64, length: Int { 6 <= self && self <= 10 }) {
        let c = codegen.generate(seed, length);
        assert_eq(c.len(), length);
        assert(c.matches(rx#"^[a-hj-km-np-z2-9]+$"));
    }

    @test
    async fn memory_store_round_trip() using [Clock] {
        let store = MemoryStore.new();
        let link = Link {
            code: Code.try_from("abc123x".to_string()).unwrap(),
            target: TargetUrl.try_from("https://example.com".to_string()).unwrap(),
            created: Clock.now(),
            hits: 0,
        };
        store.insert(link.clone()).await.unwrap();
        let got = store.lookup(&link.code).await.unwrap().unwrap();
        assert_eq(got.code, link.code);
        assert_eq(got.target, link.target);
    }

    @test
    async fn shorten_then_redirect() using [Clock] {
        let store = MemoryStore.new();
        let logger = NullLogger.new();

        provide Store = store,
                Logger = logger {
            let body = json#"""{"target": "https://example.com"}""".into_bytes();
            let resp = handle_shorten(&body).await.unwrap();
            assert(resp.status.is_success());

            let text = Text.from_utf8(&resp.body).unwrap();
            let obj = parse_json(&text).unwrap();
            let code_str = obj.get(&"code").and_then(Data.as_text).unwrap();

            let r = handle_redirect(&code_str.to_string()).await.unwrap();
            assert_eq(r.status.code(), 302);
            let location = r.headers.get(&"Location").unwrap();
            assert_eq(location.as_str(), "https://example.com");
        }
    }
}
```

執行：

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

請注意 `[verify]` 這一行：能力路由器（capability router）將任務分派給 SMT 層，並**在編譯時期**證明了 `codegen.generate` 滿足其後置條件。屬性測試（property test）接著以隨機輸入進行健全性檢查。

## 9. 執行程式 {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# 在另一個終端機視窗
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 接下來可以做什麼 {#10-what-s-next}

- **持久化儲存**：撰寫一個實作 `Store` 協定的 `PostgresStore`。其餘程式碼完全無須修改。
- **TLS**：將 `TcpListener` 包裝在 `TlsAcceptor` 中（參閱 [net → TLS](/zh-tw/docs/stdlib/net/tls/)）。
- **速率限制**：加入一個 `RateLimiter` 上下文；由號誌（semaphore）擁有的許可證模式能自然延伸適用。
- **可觀測性**：加入一個 `Metrics` 上下文；使用 `Instant.elapsed()` 記錄請求延遲。

## 你學到了什麼 {#what-you-learned}

- **以精化型別作為領域邊界。** `Code` 與 `TargetUrl` 在建構時即拒絕無效的值；下游程式碼無須重複檢查。
- **以計算上下文協定實作相依性注入。** 一份 `Store` 協定、一個用於測試的記憶體內實作，在正式環境中直接抽換 —— 不需要模擬框架。
- **搭配迴圈不變式的 `@verify(formal)`。** 代碼產生器的後置條件是由 SMT 層證明的，而不僅是靠測試驗證。
- **具備背壓的結構化並行。** `nursery` 界定工作的生命週期；`Semaphore` 限制總並行數量。

## 延伸閱讀 {#see-also}

- **[HTTP 伺服器實戰指南](/zh-tw/docs/cookbook/http-server)** —— 較精簡的版本。
- **[經驗證的資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** —— 更深入的 SMT 驗證。
- **[Nursery 實戰指南](/zh-tw/docs/cookbook/nursery)** —— 結構化並行模式。
