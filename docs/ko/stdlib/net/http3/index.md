---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "QUIC 위의 순수 Verum HTTP/3 (RFC 9114), QPACK (RFC 9204), 확장 가능 우선순위 (RFC 9218), 서버 푸시, 스트리밍 및 WebTransport입니다."
status: partial
status_detail: "모든 HTTP/3 및 QPACK 스위트에서 인터프리터 적합성 테스트가 통과합니다. core.net.h3.error와 core.net.http3.qpack은 stable 상태이며, 엄브렐러 net/h3 및 net/http3 스위트와 h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} 및 http3/{client, error, frame, server}는 partial 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/ko/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Verum의 순수 Verum HTTP/3 스택(`core/rings.toml`의 **Ring 5 — domain**)은 [`core.net.quic`](/ko/docs/stdlib/net/quic/) 위에서 HTTP/3, QPACK 헤더 압축, 확장 가능 우선순위, 서버 푸시, 스트리밍 응답 라이터 및 WebTransport를 구현합니다.

## HTTP/3 계층 선택하기 {#choosing-an-http3-layer}

| 필요한 기능 | 네임스페이스 | 주요 타입 및 진입점 |
| --- | --- | --- |
| QUIC/UDP 소켓 위의 라이브 HTTP/3 클라이언트 또는 서버 | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Sans-I/O RFC 9114 상태 머신, 사용자 정의 전송 계층 또는 결정론적 테스트 | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| 상태 비저장 또는 동적 QPACK 헤더 압축 (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| 확장 가능 HTTP 우선순위 (RFC 9218) 및 Weft 스케줄링 | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| 서버 푸시, 역압 지원 스트리밍 본문 또는 WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## 빠른 시작 {#quick-start}

UDP 소켓을 열지 않고 반복 헤더, 트레일러 및 명시적인 `H3Settings` 필드 섹션 제한을 갖춘 `H3Response`를 구성합니다:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## 명세 준수 {#specification-alignment}

| 명세 | 제목 | 범위 |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | 프레임 코덱, `SETTINGS`, 단방향 제어/푸시 스트림, 요청, 응답, 서버 푸시 |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99개 항목 정적 테이블, 동적 테이블, 접두사 정수, 인코더/디코더 스트림, 필드 섹션 |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` 헤더, `PRIORITY_UPDATE` 프레임, `H3Priority` 순서 지정 |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | HPACK 및 QPACK용 공유 정규 허프만 코덱 |

## `core.net.h3` vs `core.net.http3` {#core-net-h3-vs-core-net-http3}

HTTP/3 스택은 단일 와이어 상수 및 오류 코드 진실 공급원을 공유하며 협력하는 두 개의 네임스페이스로 나뉩니다:

- **`core.net.h3`** 는 **sans-I/O 프로토콜 엔진**입니다: RFC 9114 와이어 프레임(`H3Frame`), `H3Settings`, `H3Connection` 상태 머신, `H3Request`/`H3Response`, 전체 QPACK 코덱(`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), RFC 9218 우선순위(`H3Priority`), 서버 푸시(`PushEmitter`), 역압 지원 스트리밍(`H3DataSink`/`H3StreamingResponse`), WebTransport 세션 프리미티브(`WtSession`), 그리고 타입 지정 프로토콜 파사드(`H3Client`/`H3Server`).
- **`core.net.http3`** 는 `core.net.h3`와 `core.net.quic.{QuicConnection, QuicListener, QuicStream}` 바로 위에 구축된 **라이브 QUIC 런타임 계층**입니다: 엄브렐러 모듈은 `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame`, 그리고 HTTP/2 `HeaderField` 값을 수락하는 `QpackEncoder`/`QpackDecoder` 어댑터를 재내보내기합니다(`Http3Response`는 `core.net.http3.client`에, `Http3Request`/`Http3RequestHandle`은 `core.net.http3.server`에 위치합니다). 오류 코드 타입은 `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`로 직접 통합되며, `core.net.http3.frame`은 RFC 9114 프레임 타입(`FT_*`) 및 `SETTINGS`(`SETTING_*`) 상수를 `core.net.h3.frame`에서 직접 가져옵니다.

실제 QUIC 네트워크 연결을 열 때는 `core.net.http3.{Http3Client, Http3Server}`를 사용하십시오. 사용자 정의 전송 계층을 구동하거나, 결정론적으로 테스트하거나, `core.net.weft.h3`(`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`) 및 `core.net.weft.http3`(`WeftQuicConfig`, `Http3WeftServer<H>`) 같은 프록시 및 프레임워크 내부에 HTTP/3과 QPACK 코덱을 임베딩할 때는 `core.net.h3.*`를 직접 사용하십시오.

## 모듈 구성 {#module-map}

| 관심사 | 모듈 | 주요 타입 및 함수 |
| --- | --- | --- |
| 프레임 코덱 | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| 설정 | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| 요청 / 응답 | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| 연결 상태 머신 | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| 우선순위 (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| 서버 푸시 (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| 스트리밍 본문 | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| QPACK 인코더 / 디코더 | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| QPACK 세션 | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| QPACK 테이블 | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| QPACK 와이어 프리미티브 | `core.net.h3.qpack.{instructions, integer, huffman}` | 인코더/디코더 스트림 명령, RFC 9204 §4.1.1 접두사 정수, RFC 7541 §B 허프만 |
| 프로토콜 파사드 | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| 오류 | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, QPACK 코드 `0x0200`–`0x0202`) |
| 라이브 QUIC 런타임 클라이언트 | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| 라이브 QUIC 런타임 서버 | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| 런타임 어댑터 | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (`core.net.h3.frame`에서 소싱), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (`core.net.h3.error.H3ErrorCode` 재내보내기) |

## 요청 및 응답 데이터 {#request-and-response-data}

`H3Request.get(authority, path)`와 `H3Request.post(authority, path, body)`는 요청을 생성하고, `.with_header(name, value)`는 삽입 순서대로 필드를 추가합니다. 각 `QpackHeaderField`는 공개 `name` 및 `value` 필드를 노출합니다. `H3Request.body_bytes()`는 페이로드를 대여하고, `into_parts()`는 요청을 소비하여 `(method, scheme, authority, target, headers, body)`를 반환합니다.

`H3Connection.send_response(stream_id, &response)`는 `:status`로 시작하는 `HEADERS` 프레임, 비어 있지 않은 페이로드용 `DATA` 프레임, 그리고 `FIN`이 설정된 비어 있지 않은 트레일러용 후행 `HEADERS` 프레임을 큐에 넣습니다. `drain_outbound()`와 `StreamWrite.into_parts()`를 호출하여 `(stream_id, bytes, fin)`을 추출하십시오. 피어는 바이트를 점진적으로 전달할 수 있으며, `take_request()`와 `take_response(stream_id)`는 `FIN` 이후 완료된 메시지를 한 번 반환합니다. 정보성 `1xx` 응답은 최종 응답을 위해 스트림을 열어 두는 반면, 초기 `HEADERS` 이전의 `DATA`나 프레임 도중의 `FIN`은 프로토콜 오류를 반환합니다.

Weft(`core.net.weft.h3_conversion`)로 브리징할 때, 대상은 첫 번째 `?`에서 분할되며(쿼리가 없는 `/cogs`와 빈 쿼리 `/cogs?`를 구별), authority는 `host`에 매핑되고, 반복 헤더는 순서를 유지하며, `TRACE`는 `Method.Trace`로 매핑되고, 인식되지 않는 메서드는 `WeftError.MethodNotAllowed`를 반환합니다.

:::note{title="macOS 네이티브 컴파일러 참고 사항"}
HTTP/3 응답 변환 및 QPACK 허프만 디코딩 경로는 인터프리터에서 실행됩니다. 네이티브 macOS AOT 컴파일은 현재 Weft 변환의 제어 흐름 전반에 걸친 허프만 디코더의 고정 크기 작업 배열 및 패킹 배열 읽기를 거부합니다.
:::

## 통합 오류 코드 및 와이어 상수 {#unified-error-codes-and-wire-constants}

`core.net.http3`는 와이어 테이블을 중복 정의하지 않고 `core.net.h3`의 프로토콜 정의를 직접 재사용합니다:

- **`core.net.http3.error`**: `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`를 통해 오류 코드를 통합하므로, `Http3ErrorCode`와 `H3ErrorCode`는 모든 RFC 9114 §8.1 (`0x0100`–`0x0110`) 및 RFC 9204 §6 (`0x0200`–`0x0202`) 상수와 `Display`, `Debug`, `PartialEq`, `Eq`를 갖춘 동일한 타입입니다.
- **`core.net.http3.frame`**: `H3FrameType.to_u64`를 위해 `core.net.h3.frame`에서 RFC 9114 프레임 타입 상수(`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`)를 마운트하고, `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE`, `H3_SETTINGS_QPACK_BLOCKED_STREAMS`를 `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`의 별칭으로 직접 연결합니다.

## 연결 설정 및 전송 파사드 {#connection-settings-and-transport-facades}

- `H3Settings.defaults()`는 `MAX_FIELD_SECTION_SIZE`(`0x06`)를 생략하므로, 명시적인 제한(`0` 포함)을 알리려면 `with_field_section_limit(max)`를 호출하십시오. 설정은 `ClientOptions.with_settings` 또는 `ServerOptions.with_settings`로 전달합니다.
- `core.net.h3`에서 `H3Server.bind`는 실제 UDP 엔드포인트를 열어(`port 0`은 임시 포트를 할당하며 `local_addr()`로 확인하고 `close().await`로 해제함) 완료된 각 요청을 클로저(`run`) 또는 `H3Handler.serve`(`run_with`)로 디스패치합니다. Weft 애플리케이션의 경우 `core.net.weft.h3`가 `WeftH3Config`(`server`, `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`), `WeftH3Server<H>`(`bind`, `shutdown_token`, `shutdown`, `serve`), 그리고 `WeftH3RequestHandler<H>`(`H3Handler` 구현)로 `H3Server`를 감쌉니다. 반면 `core.net.h3.client.H3Client`는 현재 스텁 전송 읽기/쓰기 쌍을 연결하므로, UDP 위에서의 라이브 QUIC 클라이언트 I/O에는 **`core.net.http3.Http3Client`**를 사용하십시오.
- `H3Client.connect`와 `H3Client.connect_resumed`(`core.net.h3.client`)는 호스트가 포함된 HTTPS URL을 검증하고(기본 포트 `443`, 대괄호 IPv6 리터럴 처리, `:authority`에서 사용자 정보 및 경로 제거), `connect_resumed`는 피어 해석 전에 세션 티켓 허용량을 초과하는 재개(resumed) 초기 데이터를 거부합니다. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)`는 해석된 `SocketAddr`에 직접 연결합니다.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/ko/docs/stdlib/net/http3/qpack)은 99개 항목의 정적 테이블, 리터럴/허프만 문자열, 그리고 전용 단방향 인코더 및 디코더 스트림을 통해 동기화되는 선택적 동적 테이블을 사용하여 헤더를 압축합니다.

- 상태 비저장 정적 전용 프레이밍에는 `encode_field_section` / `decode_field_section`(또는 `QpackSession.new(0, 0)`)을 사용하십시오.
- 동적 테이블 압축에는 `QpackSession.new(encoder_cap, decoder_cap)`(또는 `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`)를 생성하고 인코더 갱신과 디코더 확인 응답을 순서대로 교환하십시오. 디코딩이 `QpackProgress.Blocked`를 반환하면 헤더 블록을 보관한 뒤 추가 인코더 스트림 바이트를 적용한 후 재시도하십시오.

## 우선순위 (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority`는 RFC 9218 긴급도(`0..=7`, `0`이 가장 높음, 기본값 `3`)와 증분 전달(`Bool`, 기본값 `false`)을 모델링합니다. 필드는 비공개이므로 `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool`로 읽고 `beats(&self, other: &H3Priority) -> Bool`로 우선순위 순서를 비교하십시오:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority`는 권고용이며, 스케줄러와 Weft의 `core.net.weft.h3_priority.PrioritySlot`이 이를 명시적으로 사용합니다.

## 프로토콜 불변식 {#protocol-invariants}

| 불변식 | 모듈 |
| --- | --- |
| 동적 테이블 바이트 점유량은 협상된 용량을 절대 초과하지 않으며, 참조 중인 항목은 축출되지 않음 | `core.net.h3.qpack.dynamic_table` |
| 정규 RFC 7541 부록 B 허프만 디코더는 EOS 심볼 및 유효하지 않은 패딩을 거부함 | `core.net.h3.qpack.huffman` |
| 제어, 푸시 및 QPACK 단방향 스트림 타입은 프레임 디스패치 전에 검증됨 | `core.net.h3.{frame, connection}` |

## 심층 문서 {#deep-dive-pages}

- [프레임 (RFC 9114 §7)](/ko/docs/stdlib/net/http3/frames) — 모든 프레임 배리언트, 스트림 타입 접두사, 적법성 규칙, `SETTINGS` ID, `GOAWAY`.
- [QPACK (RFC 9204)](/ko/docs/stdlib/net/http3/qpack) — 접두사 정수, 정적/동적 테이블, 인코더/디코더 스트림 명령, 허프만 코덱, 세션 API.
- [우선순위 (RFC 9218)](/ko/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, 구조화 헤더 파싱 및 Weft `PrioritySlot`.
- [서버 푸시 (RFC 9114 §4.6)](/ko/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` 및 `CANCEL_PUSH`.

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.net.h3` (엄브렐러) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (엄브렐러) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## 함께 보기 {#see-also}

- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — HTTP/3 스트림을 전달하는 QUIC v1 전송 계층.
- [`core.net.tls13`](/ko/docs/stdlib/net/tls/) — ALPN `"h3"`을 협상하는 TLS 1.3 핸드셰이크.
- [`core.net.http2`](/ko/docs/stdlib/http2) — 허프만 코드북을 공유하는 HTTP/2 + HPACK.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — HTTP/3 핸들러와 우선순위를 통합하는 HTTP 서버 프레임워크.
