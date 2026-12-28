---
sidebar_position: 5
title: 검증된 HTTP/3 서비스 만들기
description: 순수 Verum Weft 및 HTTP/3 스택에서 TLS 1.3 인증서 설정, QUIC 서버 바인딩, 요청 처리, 스트리밍 및 관측 가능성까지 전 과정을 다룹니다.
locale: "ko"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/ko/docs/tutorials/h3-service"
---

# 검증된 HTTP/3 서비스 만들기 {#build-a-verified-http-3-service}

:::note{title="전송 계층 지원 범위"}
서버는 UDP 소켓에서 암호화된 QUIC 스트림을 수락합니다. 인증서를 신뢰하는 클라이언트는 `h3`를 협상하고 여러 요청을 전송하며 각 요청 스트림에서 응답을 수신할 수 있습니다.
:::

**소요 시간: 75분. 선수 지식: [Hello, World](/ko/docs/getting-started/hello-world),
[HTTP/3 서버 레시피](/ko/docs/cookbook/h3-server), [정제 패턴](/ko/docs/cookbook/refinements).**

상태 확인 및 Prometheus 메트릭 엔드포인트와 검증된 구독 엔드포인트를 갖춘
소형 HTTP/3 서비스 `tickr`를 구축해 보겠습니다. 구축 과정에서 다음을 수행합니다.

- 자체 서명 Ed25519 TLS 1.3 인증서를 생성하고 `ServerOptions`를 구성합니다.
- `H3Server`를 바인딩하고 `H3Request` 및 `H3Response` 위에서 `H3Handler`를
  구현합니다.
- 구독 토픽을 원시 문자열이 아닌 정제 타입으로 모델링합니다.
- `H3StreamingResponse`, `H3StreamWriter`, `H3DataSink`로 스트리밍 응답 본문을
  구현합니다.
- `WeftMetricsRegistry`와 `MetricsLayer`로 Prometheus 메트릭을 노출하고,
  `WeftH3Server`를 통해 Weft 애플리케이션을 HTTP/3에 연결합니다.

전체 스택은 순수 Verum으로 작성되어 외부 TLS 또는 QUIC 라이브러리를 사용하지
않습니다. 와이어 위의 모든 바이트는 V1–V10 검증 정리가 뒷받침하는
`core.net.tls13.handshake`, `core.net.quic.frame`, `core.net.h3.qpack`을 통과합니다.

## 빠른 시작 {#quick-start}

TLS와 UDP 소켓을 연결하기 전에 `tickr`의 순수 HTTP/3 라우트 핸들러와
정제된 `TopicName` 도메인 타입을 오프라인으로 먼저 테스트해 봅니다:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. 스캐폴딩 {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

`core` 표준 라이브러리는 도구 체인에 내장되어 있습니다(`verum new`는 매니페스트 버전 고정을 위해 기본적으로 `[dependencies]` 아래에 `stdlib = "0.1"`도 기록하지만, `core.*` 모듈은 별도의 의존성을 추가하지 않고도 자동으로 해석됩니다).

## 2. 자체 서명 인증서 {#2-self-signed-certificate}

Verum의 TLS 1.3 핸드셰이크(`core.net.tls13`)가 기본으로 선호하는 서명 알고리즘인
Ed25519로 서명된 TLS 1.3 인증서와 개인 키를 생성합니다.

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

이 명령은 `tls/cert.pem`(단일 인증서 체인)과 `tls/key.pem`(Ed25519 개인 키)을
생성합니다. `openssl x509 -in tls/cert.pem -noout -text`로 확인하면 서명
알고리즘이 `ED25519`로 표시되고 두 SAN이 모두 나열됩니다. 프로덕션 배포에서는
(예: 외부 ACME 클라이언트를 통해) CA 서명 인증서를 발급받고
`core.security.x509.credential.Certificate.from_pem_chain`으로 PEM 체인을
로드하십시오.

## 3. 도메인 타입 {#3-domain-types}

구독은 토픽 이름으로 구분됩니다. 토픽은 1~64바이트의 소문자 ASCII 슬러그여야
합니다. 이를 정제 타입으로 모델링하여 잘못된 문자열이 경계에서 거부되도록 합니다.

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

일단 `TopicName`이 생성되면 하위 핸들러는 이를 다시 검증할 필요가 없습니다 —
정제 조건이 타입과 함께 전달되기 때문입니다.

## 4. 서버 스캐폴딩 {#4-server-scaffold}

리프 우선(leaf-first) DER 인증서 체인(`Certificate.from_pem_chain`으로 로드한 뒤
`.der_bytes()`로 변환)과 TLS 1.3 핸드셰이크 트랜스크립트에 서명하는
`Heap<dyn CertSigner>`로 `ServerOptions`를 구성합니다. 이 옵션을 전달하면
`H3Server.bind`가 UDP 소켓을 엽니다.

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 5. 요청 처리 {#5-request-handling}

동기식 콜백 `fn(H3Request) -> H3Response`는 `server.run`에 전달할 수 있습니다.
비동기 핸들러의 경우 `H3Handler.serve`를 구현하고 `Heap<dyn H3Handler>`를
`server.run_with`에 전달하십시오.

`H3Request`는 필드를 비공개로 유지하며 `req.into_parts()`를 통해 소유권을
이전하거나 `req.body_bytes()`를 통해 페이로드를 빌려옵니다. `H3Response`는
`H3Response.ok(body: List<Byte>)`, `H3Response.status(code: UInt16)`, 그리고
체이닝 가능한 `.with_header(name: Text, value: Text)`를 제공합니다.

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. 스트리밍 응답 {#6-streaming-responses}

:::caution{title="버퍼링된 H3Handler.serve 대 스트리밍 H3StreamingResponse"}
`H3Handler.serve`는 전체 본문을 `List<Byte>`로 소유하는 버퍼링된 `H3Response`를
반환합니다. Server-Sent Events나 대용량 다운로드처럼 수명이 길거나 청크 단위로
전송되는 본문에는 `core.net.h3.streaming`의 `H3StreamingResponse`,
`H3StreamWriter`, `H3DataSink`를 사용하십시오. 이 모듈은 또한 `BytesWriter`(소유된
`List<Byte>` 래핑)와 `CallbackWriter`(`fn() -> Maybe<List<Byte>> + Send` 콜백에서
청크를 가져옴)를 제공합니다.
:::

흐름 제어 배압(backpressure)과 함께 `H3DataSink`로 SSE 이벤트를 방출하도록
`H3StreamWriter`를 구현하십시오.

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. 배압 제어 {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)`은 하나의 바이트 윈도우를 공유하는
라이터(`H3DataSink`)와 전송 핸들(`H3DataDrain`)을 반환합니다. 라이터는 `write`로
차용 슬라이스를, `write_text`로 UTF-8 텍스트를, `write_chunk`로 소유된 바이트
리스트를 받습니다. 입력이 사용 가능한 크레딧을 초과하면 라이터는 접두사(prefix)를
큐에 넣고 추가 크레딧을 대기(await)합니다.

전송 계층은 `take_pending()`을 호출하여 큐에 쌓인 바이트를 순서대로 배출(drain)합니다.
QUIC 스트림에 바이트를 기록한 뒤 `acknowledge(count)`로 크레딧을 반환합니다.
드레인이나 그 `CancellationToken`을 취소하면 대기 중인 라이터가
`Result.Err(H3Error.StreamCancelled)`를 반환합니다.

Weft HTTP/3 어댑터는 스트리밍 응답을 방출하는 동안 이 윈도우를 사용하고,
라이터가 `Result.Ok(())`를 반환하면 트레일러를 방출한 뒤 스트림을 닫습니다.

## 8. 관측 가능성 및 Weft 통합 {#8-observability-and-weft-integration}

메트릭은 `core.net.weft.metrics`를 통해 수집됩니다. `WeftMetricsRegistry`는
이름이 지정된 카운터(`counter`)와 밀리초 단위 지연 시간 히스토그램(`histogram`)을
추적하고, `render_prometheus()`로 Prometheus 텍스트 형식 노출을 렌더링하며,
`counter_snapshot()` 및 `histogram_snapshot()`으로 결정론적 스냅샷을 제공합니다.

HTTP/3를 통해 Weft `Handler` 또는 `Router`를 제공할 때는 `MetricsLayer`로
감싼 뒤 `WeftH3Server`(`core.net.weft.h3`)에 마운트하십시오.

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

와이어 수준 추적은 `core.tracing`을 통해 팬아웃(fan out)됩니다 — QUIC 패킷
처리, TLS 핸드셰이크 플라이트(flight), QPACK 테이블 갱신이 핸들러 코드 내부의
별도 계측 없이도 스팬(span)을 방출합니다.

## 9. 테스트하기 {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# 다른 터미널에서 — HTTP/3 지원 curl 사용.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

`--http3-only` 플래그는 QUIC + HTTP/3 경로를 강제합니다. 와이어 상의 모든
바이트는 표준 HTTP/3 클라이언트와의 상호운용성을 위해 RFC 9001 Appendix A 테스트
벡터를 준수하는 Verum의 순수 Verum TLS 1.3, QUIC 및 QPACK 모듈을 통과합니다.

## 10. 검증되는 항목과 그렇지 않은 항목 {#10-what-s-verified-what-isn-t}

정리(theorem) 커버리지로 뒷받침되는 프로토콜 불변식:

| 정리 | 증명하는 내용 |
|---|---|
| V1 | 서로 다른 레이블에 대해 `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` |
| V2 | KeyUpdate 세대 카운터가 단조 증가하며 피어 간격 ≤ 1 |
| V3 | `AckRanges.insert(pn)`이 비중첩 + 내림차순을 보존 |
| V4 | PN 공간 `next_pn > largest_acked`가 항상 성립 |
| V5 | NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` 불변식 |
| V6 | 활성 CID 수 ≤ `active_connection_id_limit` |
| V7 | 증폭 방지(Anti-amplification) 예산 ≤ 수신 바이트의 3× |
| V8 | 방향별 AEAD 레코드 `seq`의 엄격 단조 증가 |
| V9 | 전송 매개변수 범위 (RFC 9000 §18.2) |
| V10 | X.509 체인 검증: 비어 있지 않음 + 서명 에지(signature-edge) 완전성 |

애플리케이션 작성자가 여전히 책임지는 부분:

- 토픽 및 페이로드 스키마 유효성 검사(정제 타입이 도움을 주며, 술어는 직접
  정의합니다).
- 권한 부여(`core.context.standard`에서 `using [Auth]`를 주입하거나
  핸들러/미들웨어에서 접근 검사를 적용합니다).
- 구독 상태를 영구 저장하는 경우의 저장소 의미론.

## 함께 보기 {#see-also}

- [HTTP/3 서버 쿡북](/ko/docs/cookbook/h3-server) — 이 예제의 더 간결한
  버전입니다.
- [QUIC 패킷](/ko/docs/stdlib/net/quic/packets) — 방출되는 모든 바이트가
  준수하는 와이어 포맷입니다.
- [TLS 1.3 핸드셰이크](/ko/docs/stdlib/net/tls/handshake) — 첫 번째
  플라이트에서 실행되는 내용입니다.
- [검증 → 정제 리플렉션](/ko/docs/verification/refinement-reflection)
  — 위의 정리들이 검사되는 방식입니다.
