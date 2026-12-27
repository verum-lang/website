---
title: HTTP/3 클라이언트
description: "core.net.http3.Http3Client로 QUIC 기반 HTTP/3 요청을 전송하고, core.net.h3로 저수준 HTTP/3 설정, 프레이밍 및 요청을 구성합니다."
locale: "ko"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/ko/docs/cookbook/h3-client"
---

# HTTP/3 클라이언트 {#http-3-client}

Verum은 두 계층에서 HTTP/3 클라이언트 도구를 제공합니다:

- **`core.net.http3.client.Http3Client`** — `QuicConnection` 위에서 동작하는 순수 Verum 종단 간 HTTP/3 클라이언트(RFC 9114 + RFC 9204 QPACK)로, 실제 QUIC 서버에 연결해 HTTP/3 요청과 응답을 주고받을 수 있습니다.
- **`core.net.h3`** — 표준 와이어 수준 HTTP/3 프레이밍(`core.net.h3.frame`), `SETTINGS`(`H3Settings`), `H3Request` / `H3Response`, `H3Connection`, 그리고 인메모리 퍼사드인 `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode`는 `core.net.h3.error.H3ErrorCode`의 직접
재내보내기이며, 프레임 및 `SETTINGS` 와이어 상수는 `core.net.h3.frame`에 있습니다.

## 빠른 시작 {#quick-start}

RFC 9114 `H3Settings`를 구성하고, `H3Request`를 생성하여 QPACK 헤더 필드로 인코딩한 뒤, `parse_request_from_fields`로 다시 파싱합니다:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## `Http3Client`를 사용한 종단 간 HTTP/3 요청 {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?`는 QUIC 연결을 수립하고(`config.alpn`이
비어 있으면 자동으로 ALPN `"h3"`을 추가함), RFC 9114 §6.2의 세 가지 단방향 스트림
(`SETTINGS`가 포함된 제어 스트림, QPACK 인코더, QPACK 디코더)을 연 뒤, 재사용
가능한 클라이언트 핸들을 반환합니다.

`client.request(method, &path, &headers, body_slice).await?`로 요청을 전송하고
`client.close().await?`로 깔끔하게 닫으십시오:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. GET 요청
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. JSON 페이로드를 담은 POST 요청
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

공개 필드를 통해 `Http3Response`를 직접 검사할 수 있습니다:

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `status` | `StatusCode` | 디코딩된 HTTP 상태 (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | 와이어 순서의 응답 헤더 (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | `DATA` 프레임에서 재조립된 전체 응답 페이로드. |
| `trailers` | `List<HeaderField>` | `DATA` 이후 전송된 트레일러 헤더(있는 경우). |

## `Http3Error` 및 와이어 오류 코드 처리 {#handling-http3error-and-wire-error-codes}

`Http3Client` 연산은 `Result<T, Http3Error>` (`core.net.http3.error`)를 반환합니다.
`Http3Error` 배리언트를 매칭하고 `Http3ErrorCode`를 RFC 9114 §8.1 및 RFC 9204 §6
상수와 비교하십시오:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

`Http3Error` 배리언트는 `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore`, 그리고 `Closed`입니다.

## 저수준 `core.net.h3` 설정, 요청 및 프레이밍 {#low-level-core-net-h3-settings-requests-and-framing}

커스텀 HTTP/3 상태 머신을 구축하거나, QPACK / 프레임 와이어 코덱을 테스트하거나,
자체 전송 계층 위에서 `H3Connection`을 구동할 때는 `core.net.h3`를 직접 사용하십시오.

### 필드 섹션 제한 구성하기 {#configure-a-field-section-limit}

피어가 전송하는 비압축 필드 섹션에 32 KiB 제한을 알립니다.
`H3Settings.defaults()`는 이 설정을 생략합니다(`field_section_limit()`이
`Maybe.None`을 반환함). `0_u64`를 전달하면 유한한 0바이트 제한을 알리며,
`QUIC_VARINT_MAX` (2⁶² − 1)보다 큰 값은 `H3Error.SettingOutOfRange`를 반환합니다.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

`core.net.h3.client` 옵션 구조체를 구성할 때 반환된 설정을
`ClientOptions.default().with_settings(settings)`에 전달하십시오.
`ClientOptions.default()`는 빈 신뢰 저장소(`TrustStore.empty()`), ALPN
`[b"h3"]`, 30초의 `idle_timeout`, 10초의 `connect_timeout`, 그리고
`verify_hostname: true`로 시작합니다. 시스템 신뢰 앵커를 사용할 수 있을 때
로드하려면 `ClientOptions.with_system_trust()`를 호출하십시오.

### `H3Request` 생성 및 `H3Response` 검사 {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)`는 HTTPS GET 요청을 생성합니다. 소유된
`List<Byte>` 본문에는 `H3Request.post(authority, path, body)`를 사용하고,
일반 헤더를 추가하려면 `with_header(name, value)`를 체이닝하십시오.
`to_field_list()`는 네 개의 요청 의사 헤더(`:method`, `:scheme`, `:authority`,
`:path`)를 먼저 방출하고, 그 뒤에 일반 헤더를 삽입 순서대로 방출합니다.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

`H3Response`에서 `status`는 `UInt16`, `body`는 `List<Byte>`, `headers` /
`trailers`는 `List<QpackHeaderField>`입니다. `H3Response.ok(body)` 또는
`H3Response.status(code)`에 `.with_header(name, value)`를 더해 응답을 구성하십시오.

### `H3Client` 인메모리 퍼사드 및 재개 검사 {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client 대 core.net.h3.client.H3Client"}

QUIC를 통한 실제 네트워크 요청에는 위 첫 번째 절의 `core.net.http3.client.Http3Client`를
사용하십시오. `core.net.h3.client.H3Client`는 피어 주소를 확인하고 인메모리
`H3Connection.new_client(opts.settings)`(`authority()`, `peer_addr()`,
`selected_alpn()` 노출)를 준비하지만, QUIC 송신/수신 전송 훅은 피어 바이트를
교환하도록 연결되어 있지 않습니다 — `send`, `get`, `post`를 호출하면
`opts.idle_timeout`까지 대기한 뒤 `H3ClientError.Timeout`을 반환합니다.

:::

`H3Client.connect(url_text, opts).await`는 `https` URL의 유효성을 검사하고
(다른 스킴에 대해서는 `H3ClientError.UnsupportedScheme` 반환)
`core.net.dns.resolve_async`를 통해 피어를 확인합니다(또는 대괄호로 묶인
IPv6 리터럴을 직접 파싱합니다).
`H3Client.connect_resumed(url_text, opts, session, early_data).await`는
`connect`에 위임하기 전에 먼저 `early_data.len()`을 `session.early_data_limit()`와
비교해 초과 시 `H3ClientError.EarlyDataTooLarge`를 반환합니다.

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

## 함께 보기 {#see-also}

- [HTTP/3 모듈 개요](/ko/docs/stdlib/net/http3/) — 오류 코드 및 연결 상태 머신.
- [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames) — 와이어 프레임 인코딩 및 `SETTINGS` 상수.
- [QPACK](/ko/docs/stdlib/net/http3/qpack) — 요청 및 응답 헤더가 압축되는 방식.
- [QUIC 클라이언트](/ko/docs/cookbook/quic-client) — 기반이 되는 `QuicConnection` 전송 계층.
- [HTTP/3 서버](/ko/docs/cookbook/h3-server) — 서버 측 대응 예제.
