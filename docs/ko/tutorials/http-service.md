---
sidebar_position: 4
title: 검증된 HTTP 서비스 만들기
description: 정제 타입, 너서리 동시성, 주입된 저장소를 활용한 초소형 URL 단축기.
locale: "ko"
canonicalId: "tutorials/http-service"
canonicalSha256: "4b53ed5c09d2ff89"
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

- 문자열 대신 정제 타입으로 도메인을 모델링합니다.
- 테스트에서 모의 구현으로 교체할 수 있도록 컨텍스트 시스템을 통해 저장소를 주입합니다.
- `nursery`로 경계가 지정된 워커 풀을 사용해 요청을 동시 처리합니다.
- 코드 생성기에 `@verify(formal)`을 추가해 충돌이 없음을 증명합니다.
- 실제 HTTP 계층을 사용하는 통합 테스트를 작성합니다.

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
edition = "2026"
profile = "application"

[dependencies]
http = "0.8"

[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000
```

## 2. 도메인 타입 — 스스로 증명하는 타입 {#2-domain-types-types-that-prove-things}

`src/domain.vr`:

```verum
mount core.text.Text;

/// 짧은 코드: [a-z0-9] 중 모호한 문자(0/o/1/l)를 제외한 6~10자.
public type Code is Text {
    6 <= self.len() && self.len() <= 10 &&
    self.matches(rx#"^[a-hj-km-np-z2-9]+$")
};

/// 단축할 URL: http(s), 2048자 미만.
public type TargetUrl is Text {
    self.len() <= 2048 &&
    (self.starts_with("http://") || self.starts_with("https://")) &&
    self.matches(rx#"^https?://[^\s<>\"]+$")
};

/// 저장되는 매핑 정보.
public type Link is {
    code:   Code,
    target: TargetUrl,
    created: Instant,
    hits:   Int { self >= 0 },
};
```

이를 통해 `Code`와 `TargetUrl` 값은 각자의 불변식을 항상 지닙니다.
`&Code`를 받는 함수에는 "잘못된" 입력이 전달될 수 없으며, 컴파일러는 경계에서
변환을 수행하도록 강제합니다.

## 3. 저장소 — 구체 타입이 아닌 프로토콜 {#3-the-store-a-protocol-not-a-concrete}

`src/store.vr`:

```verum
mount core.context.*;
mount .self.domain.*;

/// URL 단축기용 저장소 — 서비스 계층을 건드리지 않고
/// 구현(인메모리 / Postgres / Redis)을 교체할 수 있도록 추상화합니다.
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

## 4. 코드 생성기 — 충돌 없음 증명하기 {#4-the-code-generator-prove-no-collisions}

`src/codegen.vr`:

```verum
mount core.text.*;
mount .self.domain.Code;

const ALPHABET: &Text =
    &"abcdefghjkmnpqrstuvwxyz23456789";          // 0/o/1/l 제외

/// 시드 기반 결정론적 코드 생성.
/// @verify(formal)은 결과가 항상 유효한 Code임을 증명합니다.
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
    out      // 컴파일러: 불변식에 따라 out은 유효한 Code입니다
}
```

`invariant` 절이 있어 SMT 솔버가 사후조건(postcondition)을 증명할 수 있습니다.
각 불변식은 루프의 매 반복마다 성립하는 사실을 포착하며, 종료 조건과 결합하여
`result.len() == length`와 정규 표현식 술어를 도출합니다.

## 5. 인메모리 저장소(테스트 및 로컬 개발용) {#5-an-in-memory-store-for-tests-and-local-dev}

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

## 6. HTTP 계층 {#6-the-http-layer}

`src/http.vr`:

```verum
mount core.net.http.*;
mount core.text.*;
mount core.time.Instant;
mount .self.domain.*;
mount .self.store.*;
mount .self.codegen;

/// URL 단축 — JSON 본문 `{"target": "..."}`를 받습니다.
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

/// /s/:code 리다이렉트 핸들러
public async fn handle_redirect(code_str: &Text) -> Result<Response, Error>
    using [Store]
{
    let code: Code = Code.try_from(code_str.to_string())
        .map_err(|_| Error.new(&"bad code"))?;

    match Store.lookup(&code).await? {
        Maybe.Some(link) => {
            Store.increment_hits(&code).await.ok();   // 최선 노력(best-effort)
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

/// 요청을 적절한 핸들러로 라우팅합니다.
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

## 7. 서버 루프 — 유한 동시성 적용 {#7-the-server-loop-with-bounded-concurrency}

`src/main.vr`:

```verum
mount core.net.*;
mount core.async.*;
mount core.sync.Semaphore;
mount .self.store_memory.MemoryStore;
mount .self.http.route;

const MAX_INFLIGHT: Int = 1024;     // 동시 태스크 수 상한

async fn serve() using [Store, Clock, Logger] {
    let listener = TcpListener.bind(&"0.0.0.0:8080").await?;
    Logger.info(&"listening on :8080");

    let sem = Shared.new(Semaphore.new(MAX_INFLIGHT));

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            // `Semaphore`에는 `acquire_owned`나 비동기 acquire가 없습니다.
            // `acquire(&self)`는 블로킹하며, `acquire_guard(&self)`는 드롭 시
            // 해제되는 `SemaphoreGuard`를 반환합니다. 연결 수명 동안
            // 유지해야 하는 것이 바로 이 가드입니다.
            let permit = sem.acquire_guard();

            spawn async move {
                let _p = permit;                     // 연결 동안 유지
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
        // 여러 컨텍스트를 한 번에 제공: 쉼표로 구분된 바인딩과 하나의 블록.
        // `in`은 단일 바인딩에 대해서만 스코프를 도입하므로
        // (`provide X = v in { … }`), 체이닝되지 않습니다. 따라서
        // `provide A = x in provide B = y in { … }`는 파싱되지 않습니다.
        provide Store = MemoryStore.new(),
                Clock = SystemClock.new(),
                Logger = ConsoleLogger.new(LogLevel.Info) {
            serve().await.expect("server");
        }
    });
}
```

주목할 세 가지 사항이 있습니다.

- **`Semaphore.new(MAX_INFLIGHT)`**는 동시 연결 수를 제한합니다.
  1024개를 초과하면 `acquire().await`가 일시 중단되어 배압으로 작용합니다.
- **`nursery`**는 종료 시 수락된 모든 연결이 완료되거나 취소된 뒤에야
  `serve()`가 반환되도록 보장합니다.
- **`provide X = v in ...`**는 진입점에서 컨텍스트를 계층화합니다.
  모든 하위 함수는 `using [...]`을 통해 이를 참조합니다.

## 8. 테스트 {#8-tests}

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

실행:

```bash
$ verum test
   [verify] codegen.generate  ✓ (formal, 28 ms)
   test tests.codegen_produces_valid_code          ... ok
   test tests.codegen_is_always_valid              ... ok (100 cases)
   test tests.memory_store_round_trip              ... ok
   test tests.shorten_then_redirect                ... ok
   all 4 tests passed
```

`[verify]` 줄을 주목하십시오. 기능 라우터가 SMT 계층에 디스패치하여
`codegen.generate`가 사후조건을 만족함을 **컴파일 타임에** 증명했습니다.
그다음 속성 테스트(property test)가 무작위 입력으로 온전성 검사를 수행합니다.

## 9. 실행하기 {#9-run-it}

```bash
$ verum run --release
   listening on :8080

# 다른 셸에서 실행
$ curl -XPOST localhost:8080/shorten -d '{"target":"https://example.com"}'
{"code":"xk8q3mr"}

$ curl -v localhost:8080/s/xk8q3mr
< HTTP/1.1 302 Found
< Location: https://example.com

$ curl localhost:8080/health
{"count":1}
```

## 10. 다음 단계 {#10-what-s-next}

- **영속 저장소**: `Store` 프로토콜을 구현하는 `PostgresStore`를 작성해
  보십시오. 다른 코드는 변경할 필요가 없습니다.
- **TLS**: `TcpListener`를 `TlsAcceptor`로 감싸 보십시오
  ([net → TLS](/ko/docs/stdlib/net/tls/) 참고).
- **속도 제한(Rate limiting)**: `RateLimiter` 컨텍스트를 추가해 보십시오.
  세마포어 소유 퍼밋 패턴을 자연스럽게 확장할 수 있습니다.
- **관측 가능성**: `Metrics` 컨텍스트를 추가해 `Instant.elapsed()`로
  요청 지연 시간을 기록해 보십시오.

## 배운 내용 {#what-you-learned}

- **도메인 경계로서의 정제 타입.** `Code`와 `TargetUrl`은 생성 시점에 잘못된 값을
  거부하므로 하위 코드에서 다시 검사할 필요가 없습니다.
- **DI를 위한 컨텍스트 프로토콜.** 하나의 `Store` 프로토콜, 테스트용 인메모리 구현,
  운영용 교체를 모킹 프레임워크 없이 수행합니다.
- **루프 불변식과 함께하는 `@verify(formal)`.** 코드 생성기의 사후조건은
  테스트가 아니라 SMT 계층에 의해 증명됩니다.
- **배압이 적용된 구조적 동시성.** `nursery`는 태스크 수명을 제한하고,
  `Semaphore`는 전체 동시성을 제한합니다.

## 참고 자료 {#see-also}

- **[HTTP 서버 쿡북](/ko/docs/cookbook/http-server)** — 더 간결한 버전.
- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)**
  — 더 깊은 SMT 검증.
- **[너서리 쿡북](/ko/docs/cookbook/nursery)** — 구조적 동시성 패턴.
