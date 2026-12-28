---
sidebar_position: 4
title: 构建一个经验证的 HTTP 服务
description: 使用精化类型、nursery 并发和注入式存储构建微型短链接服务。
locale: "zh"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/zh/docs/tutorials/http-service"
---

# 构建一个经验证的 HTTP 服务 {#build-a-verified-http-service}

**预计用时：60 分钟。前置要求：[Hello, World](/zh/docs/getting-started/hello-world)、
[HTTP 服务器配方](/zh/docs/cookbook/http-server)、[精化类型模式](/zh/docs/cookbook/refinements)。**

:::caution{title="后端覆盖范围"}

共享原子排空标志已由解释器和原生接收端检查覆盖。但这并不能证明整个服务器生命周期都已完备。请求处理、超时、取消以及资源清理仍需通过所选后端进行检查；原生守卫清理目前仍不完整。请参阅
[Listener](/zh/docs/stdlib/net/weft/listener) 与
[异步后端覆盖范围](/zh/docs/stdlib/async)。

:::

我们将构建 `shortl`——一个短链接服务。它通过 POST 接收 URL，将其保存在短码下，并将 `/s/<code>` 的访问者重定向到原始地址。在此过程中我们将：

- 使用精化类型对领域建模（而非普通字符串）。
- 通过上下文系统注入存储，使测试可以轻松替换为 mock。
- 使用有界连接并发度与由 `nursery` 管理的优雅关闭来并发处理请求。
- 为短码生成器添加 `@verify(formal)`，证明每个生成的短码都满足其不变量。
- 在 `tests/` 下编写覆盖存储层与 HTTP 处理器的测试。

## 1. 创建脚手架 {#1-scaffold}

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
# 此处使用的所有模块均内置于 `core` 中。

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. 领域类型——能够证明性质的类型 {#2-domain-types-types-that-prove-things}

`src/domain.vr`：

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// 短码：6–10 个 [a-z0-9] 字符，排除易混淆的 0/o/1/l。
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// 允许缩短的 URL：http(s)，不超过 2048 字节。
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// 存储的映射记录。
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

借助这些精化类型，`Code` 与 `TargetUrl` 的值便随身携带其不变量。`Text.matches` 是纯子串迭代器，因此正则检查使用 `Regex.is_match`（可通过 `rx#"..."` 或 `Regex.new` 调用）。接受 `&Code` 的函数不可能收到未经校验的输入——校验仅在边界处执行一次。

## 3. 存储层——协议而非具体实现 {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`：

```verum
mount self.domain.{Code, Link};

/// 短链接服务的存储抽象——使我们可以在不触碰服务层的情况下
/// 切换实现（内存 / Postgres / Redis）。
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

## 4. 短码生成器——证明有效性 {#4-the-code-generator-prove-validity}

`src/codegen.vr`：

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 排除 0/o/1/l

/// 基于种子的确定性短码生成。
/// @verify(formal) 证明结果始终是合法的 Code。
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
    out      // 编译器：根据不变量，out 是合法的 Code
}
```

正是这些 `invariant` 子句让 SMT 求解器能够证明后置条件。每一条都刻画了一个在每次循环迭代中都成立的事实；结合循环退出条件，它们共同蕴含了 `result.len() == length` 与正则谓词。

## 5. 内存存储（用于测试与本地开发） {#5-an-in-memory-store-for-tests-and-local-dev}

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
        // `core.sync.rwlock.RwLock` 是同步锁；保持锁作用域简短，
        // 切勿在持有守卫期间跨越 `.await`。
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

## 6. HTTP 层 {#6-the-http-layer}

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

/// 缩短一个 URL——接收 JSON 请求体 `{"target": "..."}`。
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

    // 使用 `JsonValue` + `stringify` 构造动态 JSON（`json#` 标签字面量
    // 输出原样模板，不会对 `${...}` 进行插值）。
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// /s/:code 的重定向处理器
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // 尽力而为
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

/// 将 Weft 请求路由到匹配的处理器。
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

/// 委托至 `route` 的 Weft `Handler` 适配器。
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

## 7. 服务器循环——带有限并发 {#7-the-server-loop-with-bounded-concurrency}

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

const MAX_INFLIGHT: Int = 1024;     // 并发连接数上限

/// 基于 `Instant`、`SystemTime` 和 `Time.sleep` 的生产级 `Clock` 提供者。
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` 是同步方法；请使用 `Time.sleep`，而非惰性的
        // `core.async.timer.sleep` future。
        Time.sleep(duration);
    }
}

/// 面向 `core.context.standard.Logger` 的最小标准输出 `Logger` 提供者。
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
        // 监听 Ctrl+C 并触发服务器关闭。
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // 运行 HTTP/1.1 接受与分发循环，直至被取消。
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
        // 多上下文 `provide`：逗号分隔的绑定共享同一个代码块。
        // （`in` 仅用于为单个绑定引入作用域。）
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

需要注意的三点：

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** 通过 Weft 的 `ConnectionLimiter` 限制并发在途连接数（对于基于 `TcpListener.bind`（它是同步的）的自定义同步循环，`core.sync.Semaphore.acquire_guard()` 提供了阻塞式的 RAII 许可）。
- **`nursery`** 确保信号监听任务与服务器循环共享有界生命周期，从而在 `serve()` 返回前干净地排空关闭。
- **`provide A = x, B = y { ... }`** 为单个词法作用域绑定多个上下文；所有下游函数均通过 `using [...]` 声明各自所需依赖。

## 8. 测试 {#8-tests}

`verum test` 会自动发现 `tests/` 目录下文件中的顶层 `@test` 与 `@property` 函数。将测试放入 `tests/shortl_test.vr`：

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

运行测试与形式化验证：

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

`verum verify` 将 `codegen.generate` 分发至 SMT 求解器，并**在编译期**证明其后置条件成立。随后 `verum test` 运行单元测试与属性测试（每个 `@property` 默认生成 256 组用例）。

## 9. 运行服务 {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# 在另一个终端中
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 下一步 {#10-what-s-next}

- **持久化存储**：编写一个实现 `Store` 协议的 `PostgresStore`。无需修改任何其他代码。
- **TLS**：将 `TlsConfig.server()` 传入 `server.serve_tls(tls)`（请参阅
  [net → TLS](/zh/docs/stdlib/net/tls/)）。
- **限流**：添加一个 `RateLimiter` 上下文，或通过 `ListenerConfig.with_per_ip_max` 设置单 IP 限制。
- **可观测性**：使用 `core.net.weft.metrics` 中的 `MetricsLayer` 包装 `ShortlHandler`，记录请求计数与延迟直方图。

## 你学到了什么 {#what-you-learned}

- **将精化类型作为领域边界。** `Code` 和 `TargetUrl` 在构造时即拒绝非法值；下游代码无需重复校验。
- **使用上下文协议实现依赖注入。** 一个 `Store` 协议，在测试中用内存实现，在生产环境中轻松替换——无需 mocking 框架。
- **结合循环不变量的 `@verify(formal)`。** 短码生成器的后置条件由 `verum verify` 直接证明，而非仅靠测试覆盖。
- **带有限负载的结构化并发。** `WeftApp` 限制在途连接数，而 `nursery` 负责限定优雅关闭的作用域。

## 另请参阅 {#see-also}

- **[HTTP 服务器实战手册](/zh/docs/cookbook/http-server)** — 更精简的版本。
- **[经验证的数据结构教程](/zh/docs/tutorials/verified-data-structure)**
  — 更深入的 SMT 验证。
- **[Nursery 实战手册](/zh/docs/cookbook/nursery)** — 结构化并发模式。
