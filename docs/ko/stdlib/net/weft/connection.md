---
sidebar_position: 8
title: "연결 — HTTP/1.1 파이프라인"
description: "청크 입력 디코딩, 단계별 마감 시한, 페이로드 크기 상한, 드레인 인식 연결 종료 협상 및 모든 읽기 시 취소 처리를 갖춘 연결별 HTTP/1.1 keep-alive 루프."
status: partial
status_detail: "core-tests/net/weft/connection이 인터프리터에서 통과하며 ConnectionConfig 기본값/복제 및 ConnError 변형을 포괄합니다. 종단 간 HTTP/1.1 서빙과 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/ko/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

연결별(per-connection) HTTP/1.1 파이프라인입니다. 스폰된 하나의 태스크가
단일 `WeftTransport` 스트림(일반 TCP, TLS 래핑된 TCP 또는 사용자 정의 전송)을
요청이 도착하는 동안 keep-alive 루프를 통해 구동하며, 클라이언트가 연결을 닫거나,
리스너가 드레인(drain)되거나, 마감 시한(deadline)이 경과하거나, 취소 토큰이 발동할 때 종료합니다.

소스 파일: `core/net/weft/connection.vr`.

## 빠른 시작 {#quick-start}

표준 제한과 단계별 마감 시한을 사용하여 연결별 HTTP/1.1 구성을 생성합니다:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## API 요약 {#api-summary}

| 심볼 | 역할 | 주요 동작 |
|---|---|---|
| `ConnectionConfig` | 연결별 제한 및 마감 시한 | `default()`는 1 MiB 최대 요청, 16 KiB 읽기 버퍼, keep-alive 활성화, 헤더 5초 / 본문 30초 / 유휴 60초 마감 시한을 설정합니다. `with_pool` 및 `with_arena_pool`로 풀링된 슬랩/아레나를 선택할 수 있습니다. |
| `serve_http1<T, S>(...)` | HTTP/1.1 keep-alive 파이프라인 루프 | 매 턴마다 `CancellationToken`과 리스너 `draining` 플래그를 확인하고, 단계별 마감 시한을 적용하며, `x-weft-submitted-at`을 기록하고, `Handler`를 호출합니다. |
| `ConnError` | 타입 지정 연결 실패 ADT | `Cancelled`, `ReadTimeout`(`408`), `TooLarge`(`413`), 잘못된 와이어 구문(`Parse`) 및 전송 I/O 오류를 구분하며, `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // 기본값 1 MiB
    public read_buffer_capacity: Int,       // 기본값 16 KiB
    public keep_alive: Bool,                // 기본값 true
    public header_deadline_ms: Int,         // 기본값 5_000 (0이면 비활성화)
    public body_deadline_ms: Int,           // 기본값 30_000 (0이면 비활성화)
    public idle_deadline_ms: Int,           // 기본값 60_000 (0이면 비활성화)
    pool: Maybe<Shared<BufferPool>>,        // 비공개(private); 기본값 Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // 비공개(private); 기본값 Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig`는 `Clone`을 구현합니다. 애플리케이션 수준의 재정의는
`WeftApp.with_connection_config(cfg)`를 통해 전달됩니다(`ListenerConfig.connection`은
비공개이며 `ListenerConfig.with_connection_config`는 `public(in core.net.weft)`입니다).
`with_pool`을 선택하면 메시지당 하나의 `BufferHandle` 슬롯을 임대하고 들어오는 읽기를
해당 슬랩(slab)에 미러링합니다. `with_arena_pool`을 선택하면 드롭 시 아레나가
초기화되는 요청별 `ArenaLease`를 임대합니다.

## `serve_http1` — 파이프라인 진입점 {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

러너(runner)는 연결이 유지되는 동안 핸들러를 소유합니다. HTTP/1.1 루프는
각 요청마다 해당 핸들러를 대여합니다.

동작 방식:

1. 매 루프 반복의 시작점에서 **토큰 확인**을 수행합니다. 취소된 경우
   `Result.Err(ConnError.Cancelled)`를 반환합니다.
2. **드레인 확인** — 리스너 수준의 `draining` 플래그가 설정되어 있으면
   다음 메시지에 대해 keep-alive가 비활성화되어 응답에 `Connection: close`가
   기록되고, 이를 쓴 후 루프가 종료됩니다.
3. **요청 읽기** — 활성 단계 마감 시한(첫 번째 요청에서는 `header_deadline_ms`;
   후속 keep-alive 요청에서는 첫 바이트 전까지 `idle_deadline_ms`를 적용하다가 첫 바이트가 오면
   `header_deadline_ms`로 전환)과 함께 `read_until`을 통해 바이트를 누적하고 `HttpParser`에 전달하여
   `ParseProgress.Done { consumed, body_len, body_start }` 또는 `ParseProgress.Error`를 얻습니다
   (헤더 파싱 오류는 `400` 응답을 쓰지 않고 `ConnError.Parse(e)`를 직접 반환합니다).
   `max_request_size`를 초과하면 `413`(`ConnError.TooLarge`)을 반환하고, 마감 시한이
   만료되면 `408`(`ConnError.ReadTimeout`)을 반환합니다.
4. **체류 시간 스탬프** — 다운스트림의 CoDel 수락 제어 계층이 큐 대기 시간을 계산할 수 있도록
   `x-weft-submitted-at` (ms)를 기록합니다. 주입 시도를 탐지하기 위해
   클라이언트가 제공한 값은 `x-weft-submitted-at-client`로 보존됩니다.
5. **본문 읽기** — `body_deadline_ms` 하에서 content-length 또는 chunked 방식으로 읽습니다.
   엄격한 상한(hard cap)은 `max_request_size`입니다. 크기를 초과한 본문은 `413`(`ConnError.TooLarge`),
   형식이 잘못된 청크는 `400`(`ConnError.Parse`), 본문 시간 초과는 `408`(`ConnError.ReadTimeout`)을 반환합니다.
6. `try ... recover` 패닉 펜스(panic fence) 내부에서 `app.handle(request)`로 **전달**합니다.
   핸들러 오류는 `IntoResponse`를 통해 렌더링됩니다. 핸들러 패닉은 패닉 페이로드를
   노출하지 않고 `Connection: close`가 포함된 일반적인 `500 Internal Server Error`를 생성합니다.
7. HTTP 버전, 요청의 `Connection` 헤더, 서버 설정, 패닉 복구 및 드레인 상태에 따라
   응답에 `Connection: keep-alive` 또는 `Connection: close`를 **기록**합니다.
8. **응답 쓰기** — 응답 프레임을 `List<Byte>`로 직렬화하고 `stream.write_frame(out).await`를 통해
   전송합니다. I/O 오류는 `Result.Err(ConnError.IoFailed(e))`를 반환합니다.
9. **루프 또는 반환** — 내부 keep-alive 결정에 따라 다음 요청으로 계속 진행하거나
   `Result.Ok(())`로 깔끔하게 종료합니다.

## `ConnError` — 타입이 지정된 연결 루프 오류 {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // Text가 아닌 타입이 지정된 오류
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // slowloris 방어
    | HandlerError(WeftError);
```

`ConnError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다. 이 배리언트들은
와이어 바이트로서 클라이언트에 절대 도달하지 않으며, 로깅 및 메트릭을 위한
내부 분류입니다. 오류가 표면화될 때쯤에는 와이어 응답이 이미 작성되었거나(또는 작성될 수 없었던) 상태입니다.

## 체류 시간 스탬핑 {#sojourn-time-stamping}

스탬프는 연결이 요청 읽기를 시작할 때 캡처된 밀리초 타임스탬프입니다. `CoDelLayer`(`core.net.weft.backpressure`)는 `x-weft-submitted-at`을 읽고 `now - stamp`를 요청의 체류 시간(sojourn time)으로 계산합니다. 슬라이딩 `interval_ms` 윈도우(기본값 `100` ms) 동안 관측된 최소 체류 시간이 `target_ms`(기본값 `5` ms)를 초과하면 CoDel이 드롭 모드로 전환하여 초과 요청을 `WeftError.Overloaded`로 거부합니다.

이 스탬프는 추적(tracing)에도 유용합니다. 수락(accept)부터 핸들러 시작까지의 기간을 통해 중간 계층을 계측(instrument)하지 않고도 큐 깊이를 알 수 있습니다.

## 청크 전송 인코딩 {#chunked-transfer-encoding}

입력 청크 디코딩은 `core.net.http_parser`의 `ChunkedDecoder`를 거칩니다.
디코더는 누적된 버퍼 슬라이스를 전달받아 `ChunkProgress` 배리언트를 방출합니다:

- 각 청크의 페이로드에 대해 `ChunkOutput { consumed, data_start, data_len }` (연결이 `data_len`바이트를 본문 출력 버퍼에 추가);
- 길이가 0인 청크와 트레일러(trailer) 종결자 이후 `ChunkEnd { consumed }`. 이 카운트에는 마지막 빈 줄이 포함됩니다.
- 더 많은 바이트가 필요할 때 `ChunkNeedMore` (연결이 스트림에서 더 읽어 다시 전달);
- 프로토콜 위반 시 `ChunkErr(error)` — 연결이 400 응답을 쓰고 `ConnError.Parse(error)`를 반환합니다.

디코딩된 전체 본문 크기의 엄격한 상한은 `max_request_size`입니다. 악의적이거나
버그가 있는 클라이언트가 청크를 무한정 스트리밍하여 메모리를 고갈시킬 수 없습니다.

서버 측 응답은 고정 content-length 프레이밍을 사용하며, 청크 응답 스트리밍은 사용할 수 없습니다.

## Keep-alive 결정 {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

규칙:

- 서버 설정이 keep-alive를 비활성화했거나 리스너가 드레인 중이면 `false`를 반환합니다.
- HTTP/1.1의 경우: 클라이언트가 `Connection: close`를 보내지 **않은 한** keep-alive를 유지합니다.
- HTTP/1.0의 경우: 클라이언트가 `Connection: keep-alive`를 보낸 **경우에만** keep-alive를 유지합니다.
- 기타 버전의 경우: keep-alive를 사용하지 않습니다(HTTP/2 / HTTP/3은 자체 다중화를 사용하므로 이 경로에 도달하지 않아야 합니다).

비교는 대여된 값에 대해 ASCII 빠른 경로인 `eq_ignore_case`로 수행되므로 요청당 새로운 `Text` 할당이 없습니다.

## 취소 전파 {#cancellation-propagation}

모든 헤더 및 본문 읽기는 연결의 `CancellationToken`과 활성 단계 마감 시한을 가지고
`read_until`을 사용합니다. 흐름은 다음과 같습니다:

1. `accept_loop`가 리스너 수준의 토큰을 스폰된 태스크로 복제합니다.
2. `serve_http1`은 매 루프 반복의 시작점에서 `token.is_cancelled()`를 확인합니다.
3. `read_until` 내부에서는 매 폴(poll)마다 `poll_transport_read`를 호출하기 전에
   `token.throw_if_cancelled()`와 단계 마감 시한을 확인합니다.
4. `provide CancellationToken = ...`을 통해 전파되면 핸들러의 `await` 지점에서도
   동일한 토큰을 관찰할 수 있습니다.

종료가 요청되면 모든 유휴 상태이거나 읽기 중인 연결은 다음 폴 또는
`idle_deadline_ms` / `header_deadline_ms` 이내에 취소를 관찰하며, 활성 상태의 `write_frame`은
전송이 실패하거나 절반 닫힘(half-closed) 상태가 되지 않는 한 응답 전송을 마칩니다.

## 알려진 제한 사항 {#known-limitations}

- 서버 측 응답은 고정 `Content-Length` 프레이밍을 사용하며, `serve_http1`에는 청크 응답 스트리밍이 구현되어 있지 않습니다.
- HTTP/1.1 요청 파이프라이닝(단일 TCP 스트림에서 동시에 여러 요청을 처리하는 기능)은 지원되지 않습니다.
- WebSocket과 같은 HTTP 프로토콜 업그레이드는 `serve_http1` 내부에서 제자리 업그레이드되는 대신 별도의 `WsServer`에서 처리됩니다.

## 관련 문서 {#related-documentation}

- [리스너](./listener)
- [전송 계층](./transport)
- [TLS](../tls/)
