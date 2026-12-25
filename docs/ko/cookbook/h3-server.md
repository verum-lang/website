---
title: HTTP/3 서버
description: UDP 엔드포인트를 바인딩하고 콜백 또는 비동기 HTTP/3 핸들러로 요청을 처리합니다.
locale: "ko"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/ko/docs/cookbook/h3-server"
---

# HTTP/3 서버 {#http-3-server}

## UDP 엔드포인트 바인딩하기 {#bind-a-udp-endpoint}

`ServerOptions.from_cert`에 인증서 체인과 소유권을 가진 서명자(signer)를 전달하십시오. 바인딩하면 소켓이 열립니다. 다음 함수는 운영체제에 사용 가능한 로컬 포트를 요청하고 반환하기 전에 이를 해제합니다.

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

## 요청 처리하기 {#serve-a-request}

완전한 요청을 처리하려면 `run`에 콜백을 전달하십시오. 각 응답은 해당 요청 스트림으로 반환됩니다. 아래 콜백은 요청 본문을 상태 코드 `200` 응답으로 그대로 전달합니다.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

바인딩한 뒤 가변 서버에서 `server.run(echo).await`를 호출하십시오. `left`와 `right`를 담은 두 개의 동시 POST 요청은 각자의 스트림에서 동일한 바이트를 수신합니다.

비동기 작업의 경우 `H3Handler.serve(&self, request: H3Request)`를 구현하고 소유권을 가진 `Heap<dyn H3Handler>`를 `run_with`에 전달하십시오. 서버는 요청 태스크들 간에 핸들러를 공유합니다. 각 태스크는 자신의 요청을 소유하며, nursery는 응답이 전송 큐에 들어가기 전에 태스크들을 조인합니다.

## 라우터 패턴 {#router-pattern}

단순하지 않은 라우팅에는 `core.net.weft.router` 위에서 구성하십시오:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="미들웨어 계층 및 CORS / 속도 제한 모듈 없음"}

`Router`는 실제로 존재하며 풍부한 기능을 제공합니다 — `new` / `get` / `post` / `put` / `patch` / `delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request` / `handle`. 하지만 `middleware`는 없으며, 이를 받을 수 있는 `weft.cors`나 `weft.rate_limit` 모듈도 `core/net/weft`에 존재하지 않습니다. `permissive()`와 `token_bucket(...)` 역시 어디에도 존재하지 않습니다.

`router.handler()` 또한 존재하지 않습니다 — 진입점은 `dispatch`이며, 현재 합성은 `nest`와 `fallback`으로 표현합니다. 횡단 관심사는 직접 작성한 핸들러나 `nest`된 하위 라우터로 감싸십시오.

`H3Response`는 `ok` / `status` / `with_header` / `to_field_list`만 제공합니다. `.text(...)` 본문 빌더는 없으므로 핸들러가 직접 본문을 조립해야 합니다.

:::

## 스트리밍 응답 {#streaming-responses}

:::warning{title="아래의 모든 빌더는 존재하지 않는 네 가지 메서드 중 하나입니다"}

위의 **최소 동작 서버** 경고와 동일하게 다시 확인된 사항입니다:
`H3Response`에는 `ok(body)`, `status(code)`, `with_header(name, value)`, `to_field_list()`만 있습니다. 여기서부터 페이지 끝까지의 예제들은 `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)`, `.header(…)`를 체이닝하는데, 이 중 어느 것도 `H3Response`에 선언되어 있지 않습니다.

`.header`는 특히 혼동하기 쉽습니다: `core/net/http.vr`의 `Request`와 `Response`에는 실제로 존재하지만, 이 타입에는 없습니다. 어딘가에 존재하는 이름이라고 해서 이 타입에도 존재하는 것은 아니므로, 페이지 상단 경고가 여기까지 이어진다고 가정하지 않고 다시 안내합니다.

이 섹션들은 라이브러리가 아직 갖추지 못한 인터페이스를 설명합니다. 실제 사용 지침이 아니라 설계 의도로 읽으십시오.

:::

Server-Sent Events나 대용량 다운로드 같은 청크 본문에는 비동기 라이터 형식을 사용합니다:

```verum
// 지침이 아니라 설계 의도입니다 — `.header`와 `.streaming`은 `H3Response`에
// 선언되어 있지 않습니다. 위 경고를 참고하십시오. 현재 컴파일되는 것은
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`입니다.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // 미구현. `H3Response`에는 네 개의 메서드(`ok`, `status`,
        // `with_header`, `to_field_list`)만 있으며 `.streaming(…)`은 없습니다.
        // 응답 본문은 사전에 `ok`에 전달되는 `List<Byte>`이므로
        // 클로저에 전달할 라이터가 없습니다. 아래 블록은 스트리밍 표면이
        // 취할 형태를 보여줄 뿐, 컴파일되지 않습니다.
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## 서버 푸시 (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

`push_emitter`는 클라이언트의 `MAX_PUSH_ID` 예산을 관리하고 미해결 프로미스(promise)를 추적합니다:

```verum
// 지침이 아니라 설계 의도입니다 — 아래의 `req.try_push` / `req.emit_pushed`
// 쌍은 존재하지 않으며, `H3Response`의 `.header` / `.text` / `.html` /
// `.bytes` 역시 존재하지 않습니다. 실제 푸시 API 표면은 내부 주석을 참고하십시오.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // 클라이언트가 곧 가져올 가능성이 높은 관련 에셋을 프로미스합니다.
        // `req.try_push` / `req.emit_pushed`는 존재하지 않습니다. 서버 푸시는
        // `core.net.h3.push.PushEmitter`의 `reserve`, `grant`, `is_cancelled`,
        // `mark_cancelled`, `mark_client_goneaway`를 통해 이루어지며,
        // `reserve(encoded_headers)`는 `Result<PushReservation, PushError>`를
        // 반환합니다. 헤더는 인코딩된(ENCODED) 상태로 들어가므로 먼저 필드 리스트를 구성해야 합니다.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // 직접 제공합니다.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

클라이언트가 `MAX_PUSH_ID = 0`(푸시 비활성화)을 보냈다면 `try_push`는 `None`을 반환하고 서버는 푸시 없이 진행합니다.

## 리스너 중지하기 {#stop-the-listener}

태스크가 서버를 소유하고 `run` 또는 `run_with`를 `await`할 수 있습니다. 이를 감싼 nursery를 취소하면 태스크와 리스너가 드롭되어 다른 바인딩을 위해 UDP 포트가 해제됩니다. 유휴 상태의 소유된 서버는 `server.close().await`로 명시적으로 닫을 수 있습니다.

## 관측 가능성 {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

`core.net.h3.stats_prometheus.expose`를 통해 전체 Prometheus 노출을 지원하며, QUIC 전송 통계, H3 요청 카운터, QPACK 테이블 적중/누락률을 집계합니다.

## 참고 항목 {#see-also}

- [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames) — 서버가 방출하는 프레임.
- [서버 푸시](/ko/docs/stdlib/net/http3/server-push) — `push_id` 생명주기.
- [QUIC 서버](/ko/docs/cookbook/quic-server) — 하위의 전송 계층.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — 미들웨어 스택.
