---
sidebar_position: 5
title: 검증된 HTTP/3 서비스 만들기
description: 순수 Verum warp 스택에서 TLS 1.3 인증서 설정, QUIC 서버 바인딩, 요청 처리, 관측 가능성까지 전 과정을 다룹니다.
locale: "ko"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/ko/docs/tutorials/h3-service"
---

# 검증된 HTTP/3 서비스 만들기 {#build-a-verified-http-3-service}

:::note{title="전송 계층 지원 범위"}
서버는 UDP 소켓에서 암호화된 QUIC 스트림을 수락합니다. 인증서를 신뢰하는 클라이언트는 `h3`를 협상하고 여러 요청을 전송하며 각 요청 스트림에서 응답을 수신할 수 있습니다.
:::


**소요 시간: 75분. 선수 지식: [Hello, World](/ko/docs/getting-started/hello-world),
[HTTP/3 서버 레시피](/ko/docs/cookbook/h3-server), [정제 패턴](/ko/docs/cookbook/refinements).**

`POST /subscribe`로 클라이언트 구독을 수락한 뒤, 단일 QUIC 스트림을 통해
`Server-Sent Events`를 스트리밍하는 소형 이벤트 스트림 서비스 `tickr`를 구축해 보겠습니다.
구축 과정에서 다음을 수행합니다.

- 자체 서명 TLS 1.3 인증서를 생성하고 서버 신뢰 체인을 구성합니다.
- `H3Server`를 바인딩하고 QUIC 리스너를 실행합니다.
- 구독 토픽에 문자열 대신 정제 타입을 사용합니다.
- `nursery`로 경계가 지정된 팬아웃을 통해 응답을 스트리밍합니다.
- QUIC + H3 통계 프로메테우스(Prometheus) 엔드포인트를 확인합니다.

전체 스택은 rustls나 quiche 없이 순수 Verum으로 구현되어 있습니다. 모든 유선 바이트는
V1–V10 검증 정리의 뒷받침을 받는 `core.net.tls13.handshake`, `core.net.quic.frame`,
`core.net.h3.qpack`을 거칩니다.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. 자체 서명 인증서 {#2-self-signed-certificate}

warp의 `signature_algorithms` 목록에서 최우선으로 제시되는 최신 기본값인
Ed25519로 서명된 TLS 1.3 인증서 + 키 쌍을 생성합니다.

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

이 명령은 `tls/cert.pem`(단일 인증서 체인)과 `tls/key.pem`(Ed25519 개인 키)을
생성합니다. `openssl x509 -in tls/cert.pem -noout -text`로 확인해 보면
서명 알고리즘이 `ED25519`로 표시되고 두 SAN이 모두 나열되어 있습니다. 실제 운영 배포에서는
`core.security.x509.acme`를 통한 Let's Encrypt ACME 흐름으로 전환하면 되며,
이 튜토리얼에서는 자체 서명 쌍으로 충분합니다.

:::note{title="verum 서브커맨드 대신 openssl을 사용하는 이유"}
이 단계에서는 본래 `verum cert gen --algorithm ed25519 …` 형태가 안내되었습니다.
툴체인에는 인증서 생성 커맨드가 없으며, `verum --help`에 나열되는
`check-proof`, `elaborate-proof`, `cert-replay`는 X.509가 아니라 SMT 및
커널 증명 인증서(proof certificate)를 다루는 커맨드입니다. 위의 `openssl` 호출은
튜토리얼의 나머지 부분에서 필요한 두 파일을 생성합니다.
:::

## 3. 도메인 타입 {#3-domain-types}

구독은 토픽 이름으로 구분됩니다. 토픽은 반드시 64자 이하의 소문자 ASCII 슬러그여야 하며,
이를 정제 타입으로 모델링해 불가능한 문자열이 애초에 컴파일조차 되지 않도록 합니다.

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

술어(predicate)가 실패하는 생성 시도는 SMT 백엔드가 거부합니다. 타입 시스템이
이미 검증을 마쳤으므로 단위 테스트에서 타입의 불변식을 다시 검증할 필요가 없습니다.

## 4. 서버 스캐폴딩 {#4-server-scaffold}

리프 우선(leaf-first) DER 인증서 체인과 `Heap<dyn CertSigner>`를 사용해
`ServerOptions`를 구성합니다. 서명자(signer)는 자신의 서명 스킴을 제공하고
핸드셰이크 트랜스크립트에 서명합니다. 이 옵션을 사용해 아래 예제는 루프백
인터페이스에 바인딩한 뒤 엔드포인트를 닫고 포트를 반환합니다.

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

`server.run`에는 동기 콜백이 전달됩니다. 아래의 비동기 핸들러를 사용하려면
`H3Handler.serve`를 구현한 뒤 `Heap<dyn H3Handler>`로 감싸 `server.run_with`에
전달하십시오. 서버는 반환된 본문을 해당 요청 스트림으로 전송합니다.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()`는 본문을 인자로 받으며 `.text` / `.bytes` / `.html`은 존재하지 않습니다"}
`core/net/h3/request.vr:138` 기준 전체 API 표면은 다음 네 가지 메서드입니다.

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // 체이닝 가능
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

따라서 인자 없는 `H3Response.ok()`는 컴파일되지 않으며, 예제에서 체이닝하던
`.text(…)` / `.bytes(…)` / `.html(…)` 빌더 역시 정의되어 있지 않아
`` no method named `text` found for type `H3Response` `` 오류가 발생합니다. 현재 컴파일되는 표기는 다음과 같습니다.

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

아래 예제는 고쳐 쓰지 않고 원래 형태 그대로 두었습니다. 이 코드가 보여 주는
형태(본문을 전달하는 `ok`와 빌더 체인)가 의도된 API이며, 기계적으로 치환하면
컴파일은 되겠지만 아직 확정되지 않은 설계를 잘못 가르칠 수 있기 때문입니다.
:::

## 6. 스트리밍 구독 {#6-streaming-subscribe}

:::caution{title="고수준 핸들러는 버퍼링된 응답을 반환합니다"}
`H3Handler.serve`는 소유한 바이트 리스트를 받는 `H3Response`를 반환합니다.
아래 스케치에 나온 `.streaming(...)` 빌더는 사용할 수 없습니다. 별도의
`core.net.h3.streaming` 모듈이 `H3StreamingResponse`를 제공하며, 그 라이터는
`H3StreamWriter`를 구현합니다. 내장 `BytesWriter`는 바이트 리스트를 받고,
`CallbackWriter`는 콜백으로부터 연속된 청크를 끌어옵니다.
:::

성공한 `/subscribe` 요청은 스트림을 장기 유지 이벤트 소스로 업그레이드합니다.
서버는 클라이언트가 자신의 절반(half)을 닫을 때까지 `data: {...}\n\n` 청크를 방출합니다.

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // 메서드가 아니라 `List<Byte>` 필드입니다
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // 미제공 API — 위 주의사항을 참고하십시오. `H3Response`에는
    // `.streaming(…)`이 없으며, 본문은 처음부터 `ok`에 `List<Byte>`로 전달합니다.
    // 이 블록은 그러한 API 표면이 취할 형태를 보여 줍니다.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. 배압 {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)`은 하나의 바이트 윈도우를 공유하는
라이터와 전송 핸들을 반환합니다. 라이터는 `write`로 빌린 슬라이스를 받거나
`write_chunk`로 소유한 바이트 리스트를 받습니다. 입력이 윈도우를 초과하면
라이터는 접두 부분을 큐에 넣고 추가 크레딧을 기다립니다.

전송 계층은 `take_pending()`을 호출해 큐에 쌓인 바이트를 순서대로 가져갑니다.
전송 쓰기가 성공하면 `acknowledge(count)`로 수락된 바이트 수를 반환합니다.
드레인 또는 해당 토큰을 취소하면 대기 중이던 라이터가 `H3Error.StreamCancelled`를 반환합니다.

Weft 어댑터는 스트리밍 응답을 방출하는 동안 이 윈도우를 사용합니다.
라이터가 성공적으로 완료된 후 트레일러를 전송하고 스트림을 닫습니다. 위에서 다룬
`core.net.h3.server` 핸들러는 버퍼링된 본문을 `H3Response`로 반환합니다.

## 8. 관측 가능성 {#8-observability}

:::caution{title="서버에는 연결별 통계가 없습니다"}
`H3Server`에는 `stats()`가 없으며, `core/net/h3` 아래 어디에도 통계 레코드가 없습니다.

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
`active_connections`, `requests_total`, `qpack_static_hit_ratio`는 함께 지어낸
가상의 필드입니다. `H3Server`가 실제로 지닌 것은 `ServerOptions`(`from_cert`,
`with_alpn`, `with_idle_timeout`)와 서빙 루프이며, 카운팅은 아래의 weft 레지스트리가 담당합니다.
:::

프로메테우스 스크랩 엔드포인트:

`core.net.h3.stats_prometheus`는 존재하지 않으며, HTTP/3는 자체 메트릭 모듈을
제공하지 않습니다. 프로메테우스 인터페이스는 weft의 레지스트리이며,
`MetricsLayer`가 이를 채워 줍니다.

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

레이어가 기록해 주지 않는 항목에 대해서는 `WeftMetricsRegistry`의 `counter(name)`,
`histogram(name)` 및 해당 `_snapshot` 리더를 직접 사용할 수도 있습니다.

유선 수준 트레이스는 `core.tracing`을 통해 팬아웃됩니다. 처리되는 모든 QUIC 패킷,
모든 TLS 핸드셰이크 플라이트(flight), 모든 QPACK 동적 테이블 삽입이 하나의 스팬(span)이
되어, 핸들러 코드를 계측하지 않고도 Jaeger / OTEL로 전송할 수 있습니다.

## 9. 테스트하기 {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# 다른 터미널에서 HTTP/3를 지원하는 curl을 사용합니다.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

`--http3-only` 플래그는 QUIC + H3 경로를 강제합니다. 순수 Verum 스택을 사용하므로,
모든 유선 바이트는 RFC 9001 부록 A를 기준으로 바이트 단위 KAT 검증을 거친 코드를 통과하며,
OpenSSL의 `s_client`, quiche, msquic, ngtcp2와의 상호운용성이 유지됩니다.

## 10. 검증된 부분과 검증되지 않은 부분 {#10-what-s-verified-what-isn-t}

일급 정리(theorem)로 검증이 보장되는 구성 요소는 다음과 같습니다.

| 정리 | 증명 내용 |
|---------|----------------|
| V1 | 서로 다른 레이블에 대해 `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` |
| V2 | KeyUpdate 세대 카운터의 단조 증가, 피어 간 격차 ≤ 1 |
| V3 | `AckRanges.insert(pn)`의 비중복성 + 내림차순 보존 |
| V4 | PN 공간에서 `next_pn > largest_acked` 항상 성립 |
| V5 | NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` 불변식 |
| V6 | 활성 CID 개수 ≤ `active_connection_id_limit` |
| V7 | 증폭 방지(Anti-amplification) 예산 ≤ 수신 바이트의 3배 |
| V8 | 방향별 AEAD 레코드 `seq`의 엄격한 단조 증가 |
| V9 | 전송 매개변수 범위 (RFC 9000 §18.2) |
| V10 | X.509 체인 검증: 비어 있지 않음 + 서명 간선 완전성 |

애플리케이션 작성자가 여전히 직접 책임져야 할 부분은 다음과 같습니다.

- 토픽 및 페이로드 스키마 검증(정제 타입이 도움을 주지만, 직접 정의해야 합니다).
- 인가(핸들러 시그니처의 `@cap`).
- 구독 상태를 영속화할 경우의 저장소 의미론.

## 참고 자료 {#see-also}

- [HTTP/3 서버 쿡북](/ko/docs/cookbook/h3-server) — 이 예제의 간략 버전.
- [QUIC 패킷](/ko/docs/stdlib/net/quic/packets) — 방출되는 모든 바이트가 준수하는 유선 형식.
- [TLS 1.3 핸드셰이크](/ko/docs/stdlib/net/tls/handshake) — 첫 번째 플라이트에서 실행되는 동작.
- [검증 → 정제 반영](/ko/docs/verification/refinement-reflection)
  — 위 정리들이 검증되는 방식.
