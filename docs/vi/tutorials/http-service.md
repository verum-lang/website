---
sidebar_position: 4
title: Xây dựng dịch vụ HTTP đã kiểm chứng
description: Trình rút gọn URL nhỏ gọn với kiểu tinh chỉnh, đồng thời hóa bằng nursery và lưu trữ được tiêm qua ngữ cảnh.
locale: "vi"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/vi/docs/tutorials/http-service"
---

# Xây dựng dịch vụ HTTP đã kiểm chứng {#build-a-verified-http-service}

**Thời lượng: 60 phút. Kiến thức nền: [Hello, World](/vi/docs/getting-started/hello-world),
[Công thức máy chủ HTTP](/vi/docs/cookbook/http-server), [Các mẫu kiểu tinh chỉnh](/vi/docs/cookbook/refinements).**

:::caution{title="Phạm vi hỗ trợ backend"}

Cờ rút cạn atomic dùng chung được bao phủ bởi các bài kiểm tra bên nhận ở cả trình thông dịch và native. Điều này chưa bảo chứng cho toàn bộ vòng đời máy chủ. Việc xử lý yêu cầu, quá thời gian chờ (timeout), hủy tác vụ và dọn dẹp tài nguyên cần được kiểm tra qua backend đã chọn; việc dọn dẹp guard phía native vẫn chưa hoàn thiện. Xem
[Listener](/vi/docs/stdlib/net/weft/listener) và
[phạm vi hỗ trợ backend bất đồng bộ](/vi/docs/stdlib/async).

:::

Chúng ta sẽ xây dựng `shortl` — một trình rút gọn URL. Dịch vụ tiếp nhận một URL qua
POST, lưu nó dưới một mã ngắn và chuyển hướng người truy cập `/s/<code>`
tới URL gốc. Xuyên suốt bài hướng dẫn, chúng ta sẽ:

- Mô hình hóa miền nghiệp vụ bằng kiểu tinh chỉnh (không dùng chuỗi thô).
- Tiêm kho lưu trữ thông qua hệ thống ngữ cảnh để các bài kiểm thử có thể hoán đổi bằng một bản giả lập.
- Phục vụ các yêu cầu đồng thời với số lượng kết nối đồng thời có giới hạn và
  tắt máy chủ êm đẹp được quản lý bởi `nursery`.
- Thêm `@verify(formal)` vào bộ sinh mã ngắn để chứng minh mọi mã
  được sinh ra đều thỏa mãn các bất biến của nó.
- Viết các bài kiểm thử dưới `tests/` để thực thi kho lưu trữ và các handler HTTP.

## 1. Khởi tạo dự án {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml`:

```toml
[cog]
name    = "shortl"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# Mọi mô-đun dùng ở đây đều có sẵn trong `core`.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. Kiểu miền — các kiểu dữ liệu tự chứng minh {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// Mã ngắn: 6–10 ký tự thuộc [a-z0-9], loại bỏ 0/o/1/l dễ gây nhầm lẫn.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// URL mục tiêu hợp lệ để rút gọn: http(s), dưới 2048 byte.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// Bản ánh xạ được lưu trữ.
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

Với các kiểu tinh chỉnh này, giá trị `Code` và `TargetUrl` mang theo sẵn
các bất biến của chúng. `Text.matches` là một bộ lặp chuỗi con thuần túy, vì vậy
việc kiểm tra biểu thức chính quy sử dụng `Regex.is_match` (qua `rx#"..."` hoặc `Regex.new`).
Một hàm nhận `&Code` không thể nhận đầu vào chưa qua kiểm tra — việc xác thực
chỉ diễn ra một lần tại ranh giới.

## 3. Kho lưu trữ — một giao thức, không phải cài đặt cụ thể {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// Kho lưu trữ cho trình rút gọn URL — trừu tượng hóa để có thể hoán đổi
/// cài đặt (trong bộ nhớ / Postgres / Redis) mà không cần chạm vào tầng dịch vụ.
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

## 4. Bộ sinh mã — chứng minh tính hợp lệ {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // loại bỏ 0/o/1/l

/// Sinh mã tất định từ seed.
/// @verify(formal) chứng minh kết quả luôn là một Code hợp lệ.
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
    out      // trình biên dịch: out là một Code hợp lệ theo các bất biến
}
```

Các mệnh đề `invariant` chính là cơ sở để bộ giải SMT chứng minh các
hậu điều kiện. Mỗi mệnh đề nắm bắt một sự kiện đúng tại mọi vòng lặp;
khi kết hợp với điều kiện thoát vòng lặp, chúng suy ra `result.len() == length`
và vị từ biểu thức chính quy.

## 5. Kho lưu trữ trong bộ nhớ (cho kiểm thử và phát triển cục bộ) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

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
        // `core.sync.rwlock.RwLock` là đồng bộ; giữ phạm vi khóa ngắn
        // và không bao giờ giữ guard qua một điểm `.await`.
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

## 6. Tầng HTTP {#6-the-http-layer}

`src/http.vr`:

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

/// Rút gọn URL — nhận thân JSON `{"target": "..."}`.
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

    // Tạo JSON động với `JsonValue` + `stringify` (hằng gắn thẻ `json#`
    // phát ra mẫu nguyên văn và không nội suy `${...}`).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// Handler chuyển hướng cho /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // nỗ lực tốt nhất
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

/// Định tuyến yêu cầu Weft tới handler tương ứng.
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

/// Bộ điều hợp Weft `Handler` ủy quyền cho `route`.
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

## 7. Vòng lặp máy chủ — với mức đồng thời có giới hạn {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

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

const MAX_INFLIGHT: Int = 1024;     // cận trên số kết nối đồng thời

/// Trình cung cấp `Clock` cho môi trường thực tế dựa trên `Instant`, `SystemTime` và `Time.sleep`.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep` là đồng bộ; hãy dùng `Time.sleep` thay vì future lười
        // `core.async.timer.sleep`.
        Time.sleep(duration);
    }
}

/// Trình cung cấp `Logger` ra stdout tối giản cho `core.context.standard.Logger`.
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
        // Theo dõi Ctrl+C và kích hoạt tắt máy chủ.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // Chạy vòng lặp chấp nhận và điều phối HTTP/1.1 cho tới khi bị hủy.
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
        // `provide` đa ngữ cảnh: các ràng buộc cách nhau bằng dấu phẩy dùng chung một khối.
        // (`in` chỉ mở ra một phạm vi cho một ràng buộc duy nhất.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Ba điểm đáng chú ý:

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`** giới hạn số kết nối đồng thời
  đang xử lý thông qua `ConnectionLimiter` của Weft (đối với các vòng lặp đồng bộ
  tùy biến trên `TcpListener.bind` — vốn là đồng bộ —
  `core.sync.Semaphore.acquire_guard()` cung cấp một giấy phép RAII có tính chất chặn).
- **`nursery`** bảo đảm tác vụ theo dõi tín hiệu và vòng lặp máy chủ chia sẻ một
  vòng đời có giới hạn để quá trình tắt máy rút cạn sạch sẽ trước khi `serve()` trả về.
- **`provide A = x, B = y { ... }`** gắn nhiều ngữ cảnh cho một
  phạm vi từ vựng; mọi hàm phía dưới đều khai báo thứ mình cần thông qua
  `using [...]`.

## 8. Kiểm thử {#8-tests}

`verum test` tự động tìm các hàm `@test` và `@property` cấp cao nhất trong
các tệp nằm dưới `tests/`. Đặt các bài kiểm thử trong `tests/shortl_test.vr`:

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

Chạy kiểm thử và kiểm chứng hình thức:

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

`verum verify` điều phối `codegen.generate` tới bộ giải SMT và
chứng minh các hậu điều kiện của nó **tại thời điểm biên dịch**. Sau đó `verum test`
chạy kiểm thử đơn vị và kiểm thử theo thuộc tính (mặc định 256 trường hợp được sinh cho mỗi `@property`).

## 9. Chạy dịch vụ {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# Trong một shell khác
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Bước tiếp theo {#10-what-s-next}

- **Kho lưu trữ bền vững**: viết một `PostgresStore` cài đặt giao thức
  `Store`. Không cần thay đổi mã nguồn nào khác.
- **TLS**: truyền một `TlsConfig.server()` vào `server.serve_tls(tls)` (xem
  [net → TLS](/vi/docs/stdlib/net/tls/)).
- **Giới hạn tần suất (Rate limiting)**: thêm một ngữ cảnh `RateLimiter` hoặc giới hạn theo IP qua
  `ListenerConfig.with_per_ip_max`.
- **Khả năng quan sát (Observability)**: bọc `ShortlHandler` trong `MetricsLayer` từ
  `core.net.weft.metrics` để ghi nhận số lượng yêu cầu và biểu đồ phân phối độ trễ.

## Những gì bạn đã học {#what-you-learned}

- **Kiểu tinh chỉnh làm ranh giới miền.** `Code` và `TargetUrl`
  từ chối các giá trị không hợp lệ ngay khi khởi tạo; mã nguồn phía sau không bao giờ
  phải kiểm tra lại.
- **Giao thức ngữ cảnh cho tiêm phụ thuộc (DI).** Một giao thức `Store`, một cài đặt trong
  bộ nhớ cho kiểm thử, hoán đổi cho môi trường thực tế — không cần framework giả lập.
- **`@verify(formal)` với bất biến vòng lặp.** Hậu điều kiện của bộ sinh mã
  được chứng minh bởi `verum verify`, không chỉ được kiểm thử.
- **Đồng thời có cấu trúc với tải có giới hạn.** `WeftApp` giới hạn các
  kết nối đang xử lý và `nursery` giới hạn phạm vi tắt máy êm đẹp.

## Xem thêm {#see-also}

- **[Sổ tay thực chiến máy chủ HTTP](/vi/docs/cookbook/http-server)** — phiên bản gọn hơn.
- **[Hướng dẫn cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure)**
  — đi sâu hơn vào kiểm chứng SMT.
- **[Sổ tay thực chiến Nursery](/vi/docs/cookbook/nursery)** — các mẫu đồng thời có cấu trúc.
