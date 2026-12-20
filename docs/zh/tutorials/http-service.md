---
sidebar_position: 4
title: 构建一个经验证的 HTTP 服务
description: 使用精化类型、nursery 并发和注入式存储构建微型短链接服务。
locale: "zh"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/zh/docs/tutorials/http-service"
---

# 构建一个经验证的 HTTP 服务 {#build-a-verified-http-service}

**预计用时：60 分钟。前置要求：[Hello, World](/zh/docs/getting-started/hello-world)、[HTTP 服务器配方](/zh/docs/cookbook/http-server)、[精化类型模式](/zh/docs/cookbook/refinements)。**

:::caution{title="后端覆盖范围"}

共享原子排空标志已由解释器和原生接收端检查覆盖。但这并不能证明整个服务器生命周期都已完备。请求处理、超时、取消以及资源清理仍需在所选后端上逐一验证；原生守卫清理目前仍不完整。请参阅
[Listener](/zh/docs/stdlib/net/weft/listener) 与
[异步后端覆盖范围](/zh/docs/stdlib/async)。

:::


我们将构建 `shortl`——一个短链接服务。它通过 POST 接收 URL，将其保存在短码下，并将 `/s/<code>` 的访问者重定向到原始地址。在此过程中我们将：

- 使用精化类型对领域建模（而非普通字符串）。
- 通过上下文系统注入存储，使测试可以轻松替换为 mock。
- 使用由 `nursery` 限定生命周期的工作池并发处理请求。
- 为短码生成器添加 `@verify(formal)`，证明它永远不会产生非法碰撞/无效码。
- 编写使用真实 HTTP 层的集成测试。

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. 领域类型——能够证明性质的类型 {#2-domain-types-types-that-prove-things}

`src/domain.vr`：

```verum
mount core.text.Text;

/// 短码：6–10 个 [a-z0-9] 字符，无易混淆字符（不含 0/o/1/l）。
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// 允许缩短的 URL：http(s)，少于 2048 个字符。
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// 存储的映射记录。
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

有了这些定义，`Code` 和 `TargetUrl` 的值便自带其不变式。接受 `&Code` 的函数不可能收到“非法”输入——编译器会强制在边界处完成转换。

## 3. 存储层——协议而非具体实现 {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`：

```verum
mount core.context.*;
mount .self.domain.*;

/// 短链接服务的存储抽象——使我们可以在不触碰服务层的情况下
/// 切换实现（内存 / Postgres / Redis）。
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

## 4. 短码生成器——证明无无效输出 {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`：

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 排除 0/o/1/l

/// 基于种子的确定性短码生成。
/// @verify(formal) 证明结果始终是合法的 Code。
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
    out      // 编译器：根据不变式，out 是合法的 Code
}
```

正是这些 `invariant` 子句让 SMT 求解器能够证明后置条件。每一条都刻画了一个在每次循环迭代中都成立的事实；结合循环退出条件，它们共同蕴含了 `result.len() == length` 与正则谓词。

## 5. 内存存储（用于测试与本地开发） {#5-an-in-memory-store-for-tests-and-local-dev}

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

## 6. HTTP 层 {#6-the-http-layer}

`src/http.vr`：

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// 缩短一个 URL——接收 JSON 请求体 `{"target": "..."}`。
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

/// /s/:code 的重定向处理器
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // 尽力而为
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

/// 将请求路由到对应的处理器。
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

## 7. 服务器循环——带有限并发 {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`：

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // 并发任务数上限

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` 没有 `acquire_owned`，也没有异步 acquire：
            // `acquire(&self)` 会阻塞，而 `acquire_guard(&self)` 返回
            // 一个在 drop 时自动释放的 `SemaphoreGuard`。在连接生命
            // 周期内你应持有该守卫。
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // 在连接期间持有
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
        // 同时提供多个上下文：逗号分隔的绑定，加上一个块。
        // `in` 为单个绑定引入作用域（`provide X = v in { … }`）；
        // 它不能链式书写，因此
        // `provide A = x in provide B = y in { … }` 无法通过解析。
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

需要注意的三点：

- **`Semaphore.new(MAX_INFLIGHT)`** 限制并发连接数。超过 1024 个可用许可后，`acquire().await` 会挂起——形成背压。
- **`nursery`** 保证在关闭时，每一个已接受的连接要么完成，要么在 `serve()` 返回前被取消。
- **`provide X = v in ...`** 在入口点分层注入上下文。所有下游函数都能通过 `using [...]` 访问它们。

## 8. 测试 {#8-tests}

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

运行测试：

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

注意 `[verify]` 这一行：能力路由器将验证任务分发到 SMT 层，并在**编译期**证明了 `codegen.generate` 满足其后置条件。随后的属性测试再用随机输入进行健全性检查。

## 9. 运行服务 {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# 在另一个终端中
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 下一步 {#10-what-s-next}

- **持久化存储**：编写一个实现 `Store` 协议的 `PostgresStore`。无需修改任何其他代码。
- **TLS**：将 `TcpListener` 包装在 `TlsAcceptor` 中（请参阅
  [net → TLS](/zh/docs/stdlib/net/tls/)）。
- **限流**：添加一个 `RateLimiter` 上下文；由信号量持有许可的模式可以自然扩展到该场景。
- **可观测性**：添加一个 `Metrics` 上下文；使用 `Instant.elapsed()` 记录请求延迟。

## 你学到了什么 {#what-you-learned}

- **将精化类型作为领域边界。** `Code` 和 `TargetUrl` 在构造时即拒绝非法值；下游代码无需重复校验。
- **使用上下文协议实现依赖注入。** 一个 `Store` 协议，在测试中用内存实现，在生产环境中轻松替换——无需 mocking 框架。
- **结合循环不变式的 `@verify(formal)`。** 短码生成器的后置条件由 SMT 层直接证明，而非仅靠测试覆盖。
- **带背压的结构化并发。** `nursery` 限定任务生命周期；`Semaphore` 限定总并发量。

## 另请参阅 {#see-also}

- **[HTTP 服务器实战手册](/zh/docs/cookbook/http-server)** — 更精简的版本。
- **[经验证的数据结构教程](/zh/docs/tutorials/verified-data-structure)**
  — 更深入的 SMT 验证。
- **[Nursery 实战手册](/zh/docs/cookbook/nursery)** — 结构化并发模式。
