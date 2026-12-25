---
title: HTTP 서버
description: 최소한의 타입 안전 HTTP 서버 — 라우팅, 컨텍스트 DI, 우아한 종료, 미들웨어, TLS.
locale: "ko"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/ko/docs/cookbook/http-server"
---

# HTTP 서버 {#http-server}

작지만 실제 동작하는 HTTP 서버입니다: 타입 지정 라우트, 컨텍스트로 주입되는 의존성, 우아한 종료(graceful shutdown), JSON 응답, 미들웨어 및 TLS용 훅을 갖추고 있습니다. [`stdlib/net`](/ko/docs/stdlib/net) 위에서 구축합니다.

:::caution{title="백엔드 지원 범위"}

공유 원자적 드레인(drain) 플래그는 인터프리터 및 네이티브 수신기 검사에서 다루어집니다. 이것이 서버 생명주기 전체를 보장하지는 않습니다. 요청 처리, 타임아웃, 취소 및 리소스 정리는 선택한 백엔드를 통해 확인해야 하며, 네이티브 가드 정리는 아직 완전하지 않습니다. [Listener](/ko/docs/stdlib/net/weft/listener) 및 [비동기 백엔드 지원 범위](/ko/docs/stdlib/async)를 참고하십시오.

:::


## 최소 동작 예제 {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // 500 생성자는 `internal_server_error`이며, 본문 빌더는
    // `.with_body(..)`가 아니라 `.body(..)`입니다.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

`nursery`가 accept 루프를 감싸므로, 스폰된 모든 핸들러가 완료된 후에 `serve`가 반환됩니다. [cookbook/nursery](/ko/docs/cookbook/nursery)를 참고하십시오.

## 라우팅 {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // 정적 라우트. 응답 빌더는 `Response`의 메서드가 아니라
        // `core/net/weft/response_ext.vr`의 자유 함수(FREE FUNCTIONS)입니다.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // 동적 라우트
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

단순한 라우팅을 넘어서는 요구사항에는 경로 매개변수, 미들웨어, 정규식 라우트를 지원하는 라우터 라이브러리(예: `http_router` cog)를 사용하십시오.

## 태그드 리터럴을 이용한 JSON 응답 {#json-responses-with-tagged-literals}

`find_user`는 직접 작성하는 헬퍼 함수입니다 — `Database` 컨텍스트는 의도적으로 좁게 유지되며(`query`, `execute`, `begin`, `commit`, `rollback`, `is_connected`), 도메인 쿼리는 그 위에 위치합니다:

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""`는 인젝션 안전한 스플라이싱으로 `${…}`를 보간합니다 — JSON 검증기가 키 위치와 값 위치를 구분합니다. [language/tagged-literals](/ko/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals)를 참고하십시오.

## 요청 파싱 {#request-parsing}

### 쿼리 매개변수 {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### JSON 본문 {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // 서버 요청은 본문을 필드(FIELD)로 보관합니다. `read_body()`나
    // `read_body_limited(n)`은 없으므로 길이를 직접 확인하십시오.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse`는 TEXT를 받으며, 바이트용 진입점은 `json.decode_bytes`입니다.
    // 둘 다 `JsonValue`를 반환합니다 — 응답 측에서 한 번에 타입 지정 인코딩을
    // 수행하는 호출이 없는 것과 마찬가지로 이 경로에서도 한 번에 타입 지정 디코딩을
    // 수행하는 호출은 없으므로, 해당 값에서 필요한 필드를 직접 읽으십시오.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // 직접 작성한 헬퍼
    let user = create_user(&payload)?;      // Database.execute 기반 직접 작성 헬퍼
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="이 페이지의 네 가지 이름은 실제와 달랐으며, 그중 JSON 관련 사항은 코드를 바꿉니다"}
`core/`를 기준으로 검증하여 다음과 같이 수정했습니다:

* **`Response.json(value)`는 존재하지 않으며, 레코드를 자동으로 직렬화해 주지 않습니다.** `resp_json(body: Text)`는 이미 생성된 JSON **텍스트**를 받아 콘텐츠 타입만 설정할 뿐입니다. `JsonValue`를 구성한 뒤 `json.stringify`로 변환하십시오(`core/encoding/json.vr`). 응답 경로에는 `@derive(Serialize)` 왕복 변환이 없습니다. 이 점이 작성할 코드에 가장 큰 영향을 줍니다.
* `Response.with_body(..)`는 메서드가 아닙니다. 빌더들은 자유 함수입니다: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()`는 어디에도 존재하지 않습니다. `Result.Ok(..)`를 작성하십시오.
* `req.read_body_limited(n)`은 존재하지 않습니다. 본문을 읽은 뒤 직접 길이를 확인하십시오.

예제들은 다음 API 표기를 사용합니다:

* **`req.uri`는 존재하지 않습니다.** 서버 핸들러는 `WeftRequest`를 받으며, 그 필드는 `method`, `path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`입니다. 따라서 `req.uri.path()`는 `req.path`이고, `req.uri.query_param(..)`은 요청 자체의 메서드인 `req.query_param(&..)`입니다.
* **`req.read_body()` 역시 존재하지 않습니다.** 본문은 필드이며, `req.body_bytes()`와 `req.body_text()`로 읽습니다.
* **`StatusCode.internal_error()`는 `internal_server_error()`입니다.** 이름 있는 생성자는 `ok`, `created`, `no_content`, `bad_request`, `unauthorized`, `forbidden`, `not_found`, `internal_server_error`입니다.
* **`Response` 빌더는 `.header(name, value)`와 `.body(bytes)`입니다** — `with_` 접두사는 응답을 첫 번째 인자로 받는 자유 함수 `resp_with_*`에 속합니다.

`StatusCode.ok()`, `Method.Get`, `json.parse` 및 `@derive(Deserialize)`는 실제로 존재하며 변경되지 않았습니다.
:::

:::danger{title="응답의 두 번째 헤더는 Tier 0에서 실패합니다"}
확인된 정확한 경계는 다음과 같으며, 첫 번째 헤더까지는 정상 동작합니다:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // 정상
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set`은 새 항목을 푸시하기 전에 `self.entries.retain(…)`으로 기존 항목을 제거하는데, 비어 있지 않은 리스트(NON-EMPTY list)에서의 `List.retain`이 해당 opcode에서 실패합니다 — 표준 라이브러리 타입 없이 `List` 필드를 가진 12줄짜리 사용자 레코드만으로도 동일한 문제가 재현됩니다. 빈 리스트에서는 루프 본문이 실행되지 않기 때문에 첫 번째 헤더는 정상 추가됩니다.

이로 인해 `set`에 도달하는 자유 빌더들(`resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`)도 영향을 받으며, 본문 빌더들은 `content-length`도 기록하므로 자체적으로 두 번째 쓰기가 됩니다. (`push`만 수행하는) `Headers.append`와 `headers.get` / `get_all`을 통한 읽기는 정상 동작합니다.

`Response.header` 자체는 수정되었습니다: 과거에는 존재하지 않는 `Headers.insert`를 호출하여 맵 후보 목록과 함께 패닉이 발생하곤 했습니다.
:::

`name`의 정제 타입 조건은 역직렬화 시점에 검증되므로, 비어 있거나 너무 긴 이름을 가진 본문은 핸들러에 도달하기 전에 거부됩니다.

### 헤더 읽기 {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## 우아한 종료 {#graceful-shutdown}

Linux와 macOS에서는 accept 루프가 실행되는 동안 서버가 SIGINT 또는 SIGTERM을 대기할 수 있습니다. SIGHUP이 계속 “설정 다시 로드”를 의미하도록 하려면 이 두 시그널을 명시적으로 선택하십시오.

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

accept 루프와 함께 `server_stop_signal()`을 실행하십시오. `Ok(signal)`이 반환되면 서버의 `GracefulShutdown` 컨트롤러에서 `shutdown.initiate()`를 호출하고 새 연결 수락을 중지합니다. `Err(error)`는 시그널 모니터링 실패로 처리합니다. 각 연결의 `shutdown.track()` 가드를 핸들러가 종료될 때까지 유지한 다음, 반환하기 전에 `shutdown.wait_drained(timeout)`을 `await`하십시오. [시그널 구독 레퍼런스](../stdlib/signal.md)를 참고하십시오.

## 배압 {#backpressure}

`Semaphore`로 동시 연결 수를 제한하십시오:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // 가득 차면 블록됨
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

1000개의 슬롯이 가득 차면 1001번째 요청은 세마포어가 퍼밋(permit)을 해제할 때까지 TCP `SYN` 백로그에 대기합니다.

## 미들웨어 {#middleware}

간단한 미들웨어 체인 패턴입니다:

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

핵심 핸들러 주위로 미들웨어 리스트를 fold하여 합성합니다:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum은 Rust의 `Vec<T>`가 아니라 `List<T>`를 사용하며, `vec!` 매크로 대신 `List.from([...])` 또는 `[a, b, c]` 리터럴로 리스트를 생성합니다.

## TLS {#tls}

`TlsListener`와 `TlsConfig.new()`는 존재하지 않습니다. 서버 측에서는 설정에 `TlsConfig.server()`를, 소켓에 `TlsAcceptor`를 사용하며, 신원(identity) 정보는 경로가 아니라 파싱된 값으로 전달합니다:

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols`는 존재하지 않으며, 실제 이름은 `with_identity`와 `with_alpn`입니다. 또한 설정 객체에는 `with_min_version` / `with_max_version` / `with_verify_mode`도 제공됩니다.

루프의 나머지 부분은 동일합니다 — `acceptor.accept(stream)`은 동일한 읽기/쓰기 인터페이스를 구현하는 `TlsStream`을 반환합니다.

## 테스트 {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## 프로덕션 체크리스트 {#production-checklist}

| 고려 사항              | 대응 방법                                        |
|------------------------|--------------------------------------------------|
| **배압**               | `Semaphore.new(max_connections)`.                |
| **읽기 제한**          | 핸들러에서 `req.body_bytes().len()` 확인 — `read_body_limited`는 없음. |
| **타임아웃**           | IO 주변에 `timeout(30.secs(), req.parse())` 적용. |
| **우아한 종료**        | SIGINT → 수락 중지 → nursery 드레인.             |
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | `Access-Control-*` 헤더를 설정하는 미들웨어.      |
| **메트릭**             | 모든 핸들러를 감싸고 `Metrics.observe(...)` 방출. |
| **로깅**               | 구조화 로깅 — 요청 ID를 포함한 `Logger.info(f"...")`.|
| **인증**               | 미들웨어 — 라우팅 전에 검증.                     |
| **속도 제한**          | [cookbook/resilience](/ko/docs/cookbook/resilience)의 `RateLimiter`.|

## 참고 항목 {#see-also}

- **[`stdlib/net`](/ko/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/ko/docs/cookbook/nursery)** — 구조적 종료.
- **[복원력](/ko/docs/cookbook/resilience)** — 재시도, 서킷 브레이커, 속도 제한기.
- **[TCP](/ko/docs/cookbook/tcp)** — 기반 소켓 계층.
- **[태그드 리터럴](/ko/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[HTTP 클라이언트](/ko/docs/cookbook/http-client)** — 클라이언트 측 구현.
- **[tutorials/http-service](/ko/docs/tutorials/http-service)** — 실제 서비스를 단계별로 구축하는 튜토리얼.
