---
sidebar_position: 4
title: 검증된 HTTP 서비스 만들기
description: 정제 타입, 너서리 동시성, 주입된 저장소를 활용한 초소형 URL 단축기.
locale: "ko"
canonicalId: "tutorials/http-service"
canonicalSha256: "7f1eee4ed1e92c98"
slug: "/ko/docs/tutorials/http-service"
---

# 검증된 HTTP 서비스 만들기 {#build-a-verified-http-service}

**소요 시간: 60분. 선수 지식: [Hello, World](/ko/docs/getting-started/hello-world),
[HTTP 서버 레시피](/ko/docs/cookbook/http-server), [정제 패턴](/ko/docs/cookbook/refinements).**

:::caution{title="백엔드 지원 범위"}

공유 원자적 드레인(drain) 플래그는 인터프리터 및 네이티브 수신자 검사로
다루어집니다. 그러나 이것이 전체 서버 수명 주기를 입증하는 것은 아닙니다. 요청 처리,
타임아웃, 취소, 리소스 정리는 선택한 백엔드에서 직접 확인해야 하며,
네이티브 가드(guard) 정리는 아직 완전하지 않습니다.
[Listener](/ko/docs/stdlib/net/weft/listener) 및
[비동기 백엔드 지원 범위](/ko/docs/stdlib/async)를 참고하십시오.

:::

URL 단축기 `shortl`을 만들어 보겠습니다. POST로 URL을 받아 짧은 코드로
저장하고, `/s/<code>` 방문자를 원본 URL로 리다이렉트합니다. 이 과정에서 다음을 수행합니다.

- 원시 문자열 대신 정제 타입(refinement types)으로 도메인을 모델링합니다.
- 테스트에서 목(mock)으로 교체할 수 있도록 컨텍스트 시스템을 통해 저장소를 주입합니다.
- 제한된 연결 동시성과 `nursery`로 관리되는 우아한 종료(graceful shutdown)를 사용해
  요청을 동시 처리합니다.
- 생성된 모든 코드가 불변식을 만족함을 증명하기 위해 코드 생성기에
  `@verify(formal)`을 추가합니다.
- `tests/` 아래에 저장소와 HTTP 핸들러를 검증하는 테스트를 작성합니다.

## 1. 스캐폴딩 {#1-scaffold}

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
# 여기서 사용하는 모든 모듈은 `core`에 내장되어 있습니다.

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. 도메인 타입 — 스스로 증명하는 타입 {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount core.time.Instant;

/// 짧은 코드: 혼동하기 쉬운 0/o/1/l을 제외한 [a-z0-9] 6~10자.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    rx#"^[a-hj-km-np-z2-9]+$".is_match(self.clone())
};

/// 단축을 허용할 URL: http(s)이며 2048바이트 이하.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with(&"http://") || self.starts_with(&"https://")) &&
    rx#"^https?://[^\s<>\"]+$".is_match(self.clone())
};

/// 저장되는 매핑 정보.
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

이러한 정제 타입을 사용하면 `Code`와 `TargetUrl` 값 자체가 불변식을
운반합니다. `Text.matches`는 단순 부분 문자열 이터레이터이므로 정규표현식
검사는 `Regex.is_match`(`rx#"..."` 또는 `Regex.new` 사용)를 통해 수행합니다.
`&Code`를 받는 함수는 검증되지 않은 입력을 받을 수 없으며, 유효성 검사는
경계에서 단 한 번만 수행됩니다.

## 3. 저장소 — 구체 타입이 아닌 프로토콜 {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount self.domain.{Code, Link};

/// URL 단축기용 저장소 — 서비스 계층을 건드리지 않고
/// 구현(인메모리 / Postgres / Redis)을 교체할 수 있도록 추상화합니다.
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

## 4. 코드 생성기 — 유효성 증명 {#4-the-code-generator-prove-validity}

`src/codegen.vr`:

```verum
mount core.text.Text;
mount core.text.regex.Regex;
mount self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 0/o/1/l 제외

/// 시드 기반 결정론적 코드 생성.
/// @verify(formal)은 결과가 항상 유효한 Code임을 증명합니다.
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
    out      // 컴파일러: out은 불변식에 따라 유효한 Code임
}
```

`invariant` 절이 있기 때문에 SMT 솔버가 사후 조건을 증명할 수 있습니다.
각 불변식은 모든 루프 반복에서 성립하는 사실을 포착하며, 종료 조건과 결합하여
`result.len() == length` 및 정규표현식 술어를 함의합니다.

## 5. 인메모리 저장소(테스트 및 로컬 개발용) {#5-an-in-memory-store-for-tests-and-local-dev}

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
        // `core.sync.rwlock.RwLock`은 동기식이므로 락 범위를 짧게 유지하고
        // `.await`를 가로질러 가드를 보유하지 마십시오.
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

## 6. HTTP 계층 {#6-the-http-layer}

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

/// URL 단축 — JSON 본문 `{"target": "..."}`을 수락합니다.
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

    // `JsonValue` + `stringify`로 동적 JSON을 생성합니다 (`json#` 태그 리터럴은
    // 원문 템플릿을 방출하므로 `${...}` 보간을 수행하지 않습니다).
    let resp_body = json_object_field("code", JsonValue.JsonString(code));
    Result.Ok(Response.new(StatusCode.created())
        .header("content-type", "application/json")
        .body(resp_body))
}

/// /s/:code 리다이렉트 핸들러
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code = parse_code(code_str.clone())
        .map_err(|msg| Error.new(msg))?;

    match Store.lookup(&code).await.map_err(|e| Error.new(f"store: {e:?}"))? {
        Maybe.Some(link) => {
            let _ = Store.increment_hits(&code).await;   // 최선 노력(best-effort)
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

/// Weft 요청을 일치하는 핸들러로 라우팅합니다.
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

/// `route`에 위임하는 Weft `Handler` 어댑터.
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

## 7. 서버 루프 — 제한된 동시성 적용 {#7-the-server-loop-with-bounded-concurrency}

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

const MAX_INFLIGHT: Int = 1024;     // 동시 연결 수 상한

/// `Instant`, `SystemTime`, `Time.sleep` 기반의 프로덕션 `Clock` 제공자.
public type WallClock is {};

implement WallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) {
        // `Clock.sleep`은 동기식이므로 지연 실행되는
        // `core.async.timer.sleep` future 대신 `Time.sleep`을 사용하십시오.
        Time.sleep(duration);
    }
}

/// `core.context.standard.Logger`용 최소 표준 출력 `Logger` 제공자.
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
        // Ctrl+C를 감시하고 서버 종료를 트리거합니다.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining connections…");
            drain_token.cancel();
        };

        // 취소될 때까지 HTTP/1.1 수락 및 디스패치 루프를 실행합니다.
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
        // 다중 컨텍스트 `provide`: 쉼표로 구분된 바인딩이 하나의 블록을 공유합니다.
        // (`in`은 단일 바인딩에 대해서만 스코프를 도입합니다.)
        provide Store = MemoryStore.new(),
                Clock = WallClock {},
                Logger = StdoutLogger.new(ContextLogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

주목할 세 가지 포인트가 있습니다.

- **`WeftApp.with_max_connections(MAX_INFLIGHT)`**는 Weft의 `ConnectionLimiter`를 통해
  동시 처리 중인 연결 수를 제한합니다(`TcpListener.bind` 기반의 커스텀 동기식 루프의
  경우에는 `core.sync.Semaphore.acquire_guard()`가 블로킹 RAII 허가권을 제공합니다).
- **`nursery`**는 시그널 감시 태스크와 서버 루프가 경계가 지정된 수명을 공유하도록
  보장하여, `serve()`가 반환되기 전에 종료 드레인이 깔끔하게 완료되게 합니다.
- **`provide A = x, B = y { ... }`**는 하나의 어휘 스코프에 여러 컨텍스트를
  바인딩합니다. 모든 하위 함수는 자신이 필요로 하는 대상을 `using [...]`으로 선언합니다.

## 8. 테스트 {#8-tests}

`verum test`는 `tests/` 아래 파일들의 최상위 `@test` 및 `@property` 함수를
탐색합니다. `tests/shortl_test.vr`에 테스트를 작성하십시오.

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

테스트와 형식 검증을 실행합니다:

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

`verum verify`는 `codegen.generate`를 SMT 솔버로 전달하여 **컴파일 타임에**
사후 조건을 증명합니다. 이어서 `verum test`가 단위 테스트와 속성 테스트(`@property`당
기본 256개 생성 케이스)를 실행합니다.

## 9. 실행하기 {#9-run-it}

```bash
$ verum run --release
[INFO] listening on :8080

# 다른 셸에서
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 다음 단계 {#10-what-s-next}

- **영구 저장소**: `Store` 프로토콜을 구현하는 `PostgresStore`를 작성하십시오.
  다른 코드는 수정할 필요가 없습니다.
- **TLS**: `TlsConfig.server()`를 `server.serve_tls(tls)`에 전달하십시오
  ([net → TLS](/ko/docs/stdlib/net/tls/) 참고).
- **속도 제한(Rate limiting)**: `RateLimiter` 컨텍스트를 추가하거나
  `ListenerConfig.with_per_ip_max`를 통해 IP별 상한을 설정하십시오.
- **관측 가능성**: `ShortlHandler`를 `core.net.weft.metrics`의 `MetricsLayer`로
  감싸 요청 수와 지연 시간 히스토그램을 기록하십시오.

## 배운 내용 {#what-you-learned}

- **도메인 경계로서의 정제 타입.** `Code`와 `TargetUrl`은 생성 시점에 유효하지
  않은 값을 거부하므로 하위 코드에서 다시 검사할 필요가 없습니다.
- **의존성 주입을 위한 컨텍스트 프로토콜.** 하나의 `Store` 프로토콜로 테스트용
  인메모리 구현을 사용하고 프로덕션용으로 교체할 수 있으며, 별도의 모킹
  프레임워크가 필요 없습니다.
- **루프 불변식을 동반한 `@verify(formal)`.** 코드 생성기의 사후 조건은
  단순히 테스트되는 것이 아니라 `verum verify`로 증명됩니다.
- **제한된 부하를 갖춘 구조화된 동시성.** `WeftApp`은 처리 중인 연결 수를
  제한하고 `nursery`는 우아한 종료의 범위를 지정합니다.

## 함께 보기 {#see-also}

- **[HTTP 서버 쿡북](/ko/docs/cookbook/http-server)** — 더 간단한 버전입니다.
- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)**
  — 더 심화된 SMT 검증을 다룹니다.
- **[Nursery 쿡북](/ko/docs/cookbook/nursery)** — 구조화된 동시성 패턴을 다룹니다.
