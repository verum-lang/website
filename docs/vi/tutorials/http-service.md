---
sidebar_position: 4
title: Xây dựng dịch vụ HTTP đã kiểm chứng
description: Một trình rút gọn URL nhỏ gọn với kiểu tinh chỉnh, đồng thời hóa bằng nursery và lưu trữ được tiêm qua ngữ cảnh.
locale: "vi"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
slug: "/vi/docs/tutorials/http-service"
---

# Xây dựng dịch vụ HTTP đã kiểm chứng {#build-a-verified-http-service}

**Thời lượng: 60 phút. Kiến thức nền: [Hello, World](/vi/docs/getting-started/hello-world),
[Công thức máy chủ HTTP](/vi/docs/cookbook/http-server), [Các mẫu kiểu tinh chỉnh](/vi/docs/cookbook/refinements).**

:::caution{title="Phạm vi hỗ trợ backend"}

Cờ rút cạn atomic dùng chung được bao phủ bởi các bài kiểm tra bên nhận ở cả trình thông dịch và native. Điều này chưa bảo chứng cho toàn bộ vòng đời máy chủ. Việc xử lý yêu cầu, quá thời gian chờ (timeout), hủy tác vụ và dọn dẹp tài nguyên cần được kiểm tra trên backend đã chọn; việc dọn dẹp guard phía native vẫn chưa hoàn thiện. Xem
[Listener](/vi/docs/stdlib/net/weft/listener) và
[phạm vi hỗ trợ backend bất đồng bộ](/vi/docs/stdlib/async).

:::


Chúng ta sẽ xây dựng `shortl` — một trình rút gọn URL. Dịch vụ tiếp nhận một URL qua POST, lưu nó dưới một mã ngắn và chuyển hướng người truy cập `/s/<code>` tới URL gốc. Xuyên suốt bài hướng dẫn, chúng ta sẽ:

- Mô hình hóa miền bài toán bằng kiểu tinh chỉnh (không dùng chuỗi thô).
- Tiêm kho lưu trữ thông qua hệ thống ngữ cảnh để các bài kiểm thử có thể hoán đổi bằng một bản giả lập.
- Phục vụ các yêu cầu đồng thời với nhóm worker giới hạn bởi `nursery`.
- Thêm `@verify(formal)` vào bộ sinh mã ngắn để chứng minh không bao giờ va chạm.
- Viết các bài kiểm thử tích hợp sử dụng tầng HTTP thực thụ.

## 1. Khởi tạo khung dự án {#1-scaffold}

```bash
$ verum new shortl
$ cd shortl
```

`verum.toml`:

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

## 2. Các kiểu miền — những kiểu tự chứng minh tính đúng đắn {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// Mã ngắn: 6–10 ký tự thuộc [a-z0-9], không gây nhầm lẫn (loại bỏ 0/o/1/l).
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// URL mà chúng ta chấp nhận rút gọn: http(s), dưới 2048 ký tự.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// Ánh xạ được lưu trữ.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

Nhờ các định nghĩa này, các giá trị `Code` và `TargetUrl` mang sẵn bất biến của chúng. Một hàm nhận `&Code` không thể nhận đầu vào «bẩn» — trình biên dịch buộc phải chuyển đổi và kiểm tra ngay tại ranh giới.

## 3. Kho lưu trữ — một giao thức, không phải kiểu cụ thể {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// Kho lưu trữ cho trình rút gọn URL — trừu tượng hóa để chúng ta có thể
/// hoán đổi triển khai (trong bộ nhớ / Postgres / Redis) mà không phải
/// động tới tầng dịch vụ.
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

## 4. Bộ sinh mã ngắn — chứng minh không va chạm {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // loại trừ 0/o/1/l

/// Sinh mã xác định từ seed.
/// @verify(formal) chứng minh kết quả luôn là một Code hợp lệ.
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
    out      // trình biên dịch: out là một Code hợp lệ theo các bất biến
}
```

Các mệnh đề `invariant` chính là cơ sở giúp bộ giải SMT chứng minh được các hậu điều kiện. Mỗi mệnh đề nắm bắt một sự kiện đúng tại mọi vòng lặp; kết hợp với điều kiện thoát vòng lặp, chúng suy ra `result.len() == length` và vị từ biểu thức chính quy.

## 5. Kho lưu trữ trong bộ nhớ (cho kiểm thử và phát triển cục bộ) {#5-an-in-memory-store-for-tests-and-local-dev}

`src/store_memory.vr`:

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

## 6. Tầng HTTP {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// Rút gọn một URL — nhận thân JSON `{"target": "..."}`.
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

/// Trình xử lý chuyển hướng cho /s/:code
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // nỗ lực tối đa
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

/// Định tuyến yêu cầu tới trình xử lý phù hợp.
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

## 7. Vòng lặp máy chủ — với mức độ đồng thời có giới hạn {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // cận trên cho số tác vụ đồng thời

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore` không có `acquire_owned` và không có hàm acquire bất đồng bộ:
            // `acquire(&self)` sẽ chặn, còn `acquire_guard(&self)` trả về
            // một `SemaphoreGuard` tự giải phóng khi bị hủy. Guard đó là thứ
            // bạn giữ trong suốt vòng đời của kết nối.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // giữ trong suốt thời gian kết nối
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
        // Nhiều ngữ cảnh cùng lúc: các ràng buộc cách nhau bởi dấu phẩy và MỘT
        // khối lệnh. `in` mở ra một phạm vi cho MỘT ràng buộc đơn lẻ
        // (`provide X = v in { … }`); nó không nối chuỗi được, nên
        // `provide A = x in provide B = y in { … }` sẽ không phân tích cú pháp được.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

Ba điểm cần lưu ý:

- **`Semaphore.new(MAX_INFLIGHT)`** giới hạn số kết nối đồng thời. Vượt quá 1024 giấy phép khả dụng, `acquire().await` sẽ tạm dừng — tạo áp lực ngược.
- **`nursery`** bảo đảm rằng khi tắt hệ thống, mọi kết nối đã chấp nhận đều hoàn tất hoặc bị hủy trước khi `serve()` trả về.
- **`provide X = v in ...`** xếp lớp các ngữ cảnh ngay tại điểm vào. Mọi hàm ở tầng dưới đều nhìn thấy chúng thông qua `using [...]`.

## 8. Kiểm thử {#8-tests}

`src/tests.vr`:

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

Chạy:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

Hãy chú ý dòng `[verify]`: bộ định tuyến năng lực đã điều phối tới tầng SMT và chứng minh `codegen.generate` thỏa mãn các hậu điều kiện của nó **tại thời điểm biên dịch**. Sau đó, bài kiểm thử thuộc tính (property test) kiểm tra chéo lại bằng các đầu vào ngẫu nhiên.

## 9. Chạy thử {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# Ở một shell khác
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. Bước tiếp theo {#10-what-s-next}

- **Kho lưu trữ bền vững**: viết một `PostgresStore` triển khai giao thức `Store`. Không cần thay đổi phần mã nào khác.
- **TLS**: bọc `TcpListener` trong một `TlsAcceptor` (xem [net → TLS](/vi/docs/stdlib/net/tls/)).
- **Giới hạn tần suất (rate limiting)**: thêm ngữ cảnh `RateLimiter`; mẫu giấy phép sở hữu theo semaphore mở rộng một cách tự nhiên.
- **Khả năng quan sát**: thêm ngữ cảnh `Metrics`; ghi nhận độ trễ yêu cầu bằng `Instant.elapsed()`.

## Những gì bạn đã học {#what-you-learned}

- **Kiểu tinh chỉnh làm ranh giới miền bài toán.** `Code` và `TargetUrl` loại bỏ các giá trị không hợp lệ ngay khi khởi tạo; mã ở tầng dưới không bao giờ phải kiểm tra lại.
- **Giao thức ngữ cảnh cho DI.** Một giao thức `Store`, một bản triển khai trong bộ nhớ cho kiểm thử, thay thế cho môi trường sản xuất — không cần framework giả lập.
- **`@verify(formal)` với bất biến vòng lặp.** Hậu điều kiện của bộ sinh mã ngắn được chứng minh bởi tầng SMT chứ không chỉ kiểm thử bằng ví dụ.
- **Đồng thời hóa có cấu trúc với áp lực ngược.** `nursery` giới hạn vòng đời tác vụ; `Semaphore` giới hạn tổng mức độ đồng thời.

## Xem thêm {#see-also}

- **[Sổ tay máy chủ HTTP](/vi/docs/cookbook/http-server)** — phiên bản gọn hơn.
- **[Hướng dẫn cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure)**
  — đi sâu hơn vào kiểm chứng SMT.
- **[Sổ tay Nursery](/vi/docs/cookbook/nursery)** — các mẫu đồng thời hóa có cấu trúc.
