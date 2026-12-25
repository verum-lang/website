---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "순수 Verum HTTP/3 (RFC 9114) + QPACK (RFC 9204) + 확장 가능 우선순위 (RFC 9218) — core.net.quic 전송 계층 위의 클라이언트 및 서버 퍼사드."
locale: "ko"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/ko/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

HTTP/3, QPACK 헤더 압축 및 확장 가능 우선순위 체계를 순수 Verum으로 구현한 모듈입니다.

| 명세 | 제목 | 범위 |
|------|-------|-------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | 프레임 계층, SETTINGS, 스트림, 요청, 응답 |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 정적 + 동적 테이블, 인코더 및 디코더 상태 |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` 헤더 / `PRIORITY_UPDATE` 프레임 |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | QPACK 문자열 인코딩에서 재사용 |

`core.net.h3`는 [`core.net.quic`](/ko/docs/stdlib/net/quic/) 위에서 RFC 9114 프레임 코덱, RFC 9204 QPACK 코덱, RFC 9218 우선순위 및 프로토콜 상태 머신을 제공합니다. 이와 함께 `core.net.http3`는 헤더 압축을 위해 `core.net.h3.qpack`을 재사용하면서 `core.net.quic.{QuicConnection, QuicListener, QuicStream}` 위에서 직접 동작하는 라이브 순수 Verum `Http3Client` 및 `Http3Server` 런타임을 내보냅니다. QUIC 계층이 스트림을 제공하면 그 내부로 HTTP/3 프레임이 흐르며, QPACK은 RFC가 규정한 대로 방향당 한 쌍의 예약된 단방향 스트림을 사용합니다.

## 모듈 맵 {#module-map}

| 영역 | 모듈 | 주요 타입 |
|---------|--------|-----------|
| 프레임 계층 (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| 설정 | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| 요청 / 응답 | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| 클라이언트 퍼사드 | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| 서버 퍼사드 | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| 연결 드라이버 | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| 우선순위 (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| QPACK 인코더 | `core.net.h3.qpack.encoder` | `encode_field_section` |
| QPACK 디코더 | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| QPACK 정적 테이블 (99개 항목) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| QPACK 동적 테이블 | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, 용량 + 축출(eviction) |
| 허프만 (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, 표준 테이블 |
| 오류 | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| 라이브 QUIC 런타임 클라이언트 | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| 라이브 QUIC 런타임 서버 | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| 런타임 HTTP/3 프레이밍 및 QPACK | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## 요청 및 응답 데이터 {#request-and-response-data}

`H3Request.get(authority, path)`와 `H3Request.post(authority, path, body)`는 요청을 생성합니다. 필드를 추가하려면 `with_header(name, value)`를 호출하십시오. 반환된 `H3Response`는 상태 코드, 순서가 유지된 헤더, 본문 바이트 및 트레일러(trailers)를 노출합니다. 각 `QpackHeaderField`는 공개 필드인 `name`과 `value`를 가집니다. 중복된 이름은 삽입 순서를 유지합니다.

`H3Request.body_bytes()`는 페이로드를 빌립니다. `into_parts()`로 요청을 소비하면 메서드, 스킴, authority, 요청 대상(request target), 일반 필드 및 본문을 그 순서대로 반환합니다. Weft는 첫 번째 `?` 위치에서 요청 대상을 분할합니다. `/cogs`와 `/cogs?` 대상은 각각 쿼리 부재와 빈 쿼리를 생성합니다. HTTP/3 authority는 `host` 값을 제공합니다. 다른 중복 헤더 필드들은 순서를 유지합니다. 확장 메서드 `TRACE`는 `Method.Trace`로 매핑되며, 지원되지 않는 메서드는 `WeftError.MethodNotAllowed`를 반환합니다.

응답에 중복 필드를 제공하려면 `Headers`에 각 값을 추가한 뒤 `Response.with_headers(headers)`에 전달하십시오. Weft 변환은 상태 코드, 순서가 유지된 필드 및 본문을 보존합니다. macOS에서는 네이티브 컴파일러가 제어 흐름을 가로질러 패킹된 배열을 읽는 변환을 거부하지만, 인터프리터는 동일한 변환을 실행합니다.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)`는 `:status`가 맨 앞에 오는 HEADERS 프레임, 비어 있지 않은 본문에 대한 DATA 프레임, 그리고 비어 있지 않은 트레일러에 대한 두 번째 HEADERS 프레임을 큐에 넣습니다. 큐에 추가된 쓰기 작업에는 FIN이 포함됩니다. 인코딩된 스트림 바이트를 가져오려면 `drain_outbound()`를 호출하십시오.

각 아웃바운드 `StreamWrite`에서 `into_parts()`를 호출하여 스트림 ID, 바이트 및 FIN 플래그를 꺼내십시오. 피어는 프레임을 한 바이트씩 수신할 수 있습니다. `take_request()`와 `take_response(stream_id)`는 FIN 이후 완료된 메시지를 한 번 전달합니다. 정보성 응답(Informational responses)은 최종 응답을 위해 스트림을 열어 둡니다. 응답의 트레일러 필드는 초기 헤더와 분리되어 유지됩니다. 초기 헤더 이전의 DATA와 부분 프레임 내부에서의 FIN은 오류입니다. 이러한 송수신 경로는 인터프리터에서 실행되며, macOS에서는 네이티브 컴파일이 허프만 디코더의 고정 크기 작업 배열에서 중단됩니다.

## 연결 설정 및 전송 계층 {#connection-settings-and-transport}

`H3Settings.defaults()`는 필드 섹션 크기 제한을 미지정 상태로 둡니다. 0을 포함한 유한한 제한을 알리려면 `with_field_section_limit(maximum)`을 사용하십시오. 결과 설정을 `ClientOptions.with_settings` 또는 `ServerOptions.with_settings`에 전달하십시오. 연결은 첫 번째 제어 스트림 프레임에 해당 설정을 기록합니다. [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames)을 참조하십시오.

HTTP/3 연결 드라이버는 QUIC 스트림 바이트를 수락하고 아웃바운드 쓰기를 큐에 넣습니다. 고수준 클라이언트는 피어를 해석하고 HTTP/3 상태를 구축합니다. 해당 전송 계층 읽기는 빈 배치를 반환하고 쓰기는 배치를 폐기하므로, 이 퍼사드를 통한 요청은 네트워크 응답을 받지 못합니다. `H3Server.bind`는 UDP 엔드포인트를 열며 잘못된 주소나 이미 사용 중인 포트에 대해서는 바인드 오류를 반환합니다. 사용 가능한 포트를 요청하려면 포트 0을 전달하고, `local_addr()`로 바인딩된 주소를 읽고, `close().await`로 해제하십시오. 완료된 각 요청은 한 번의 핸들러 호출을 받습니다. 서버는 인증된 QUIC 스트림에서 본문을 읽고 동일한 스트림으로 응답 헤더와 본문을 전송합니다. 리스너는 소유 태스크가 취소되면 소켓을 해제합니다.

두 클라이언트 생성자 모두 호스트가 포함된 HTTPS URL을 요구합니다. authority에 포트가 생략되어 있으면 포트 443을 사용하고, HTTP authority에 명시된 포트는 그대로 보존합니다. 대괄호로 묶인 IPv6 리터럴은 로컬에서 파싱됩니다. 사용자 정보(userinfo)와 요청 경로는 authority에서 제외됩니다. 재개(resumed) 생성자는 피어를 해석하기 전에 티켓 허용량을 초과하는 초기 데이터(early data)를 거부합니다.

고수준 클라이언트는 `get(path)`, `post(path, content_type, body)` 및 `send(&request)`를 제공합니다. 서버는 `run(handler)`로 클로저를 받거나 `run_with(handler)`로 `H3Handler.serve(&self, req)` 구현체를 받습니다.

## QPACK {#qpack}

[QPACK](./qpack.md)은 99개 항목의 정적 테이블, 리터럴 문자열 및 선택적 동적 테이블을 사용하여 HTTP 헤더 필드를 인코딩합니다. 인코더는 테이블 변경 사항을 별도의 스트림으로 전송합니다. 필드 섹션은 자신이 필요로 하는 항목보다 먼저 도착할 수 있습니다.

### 단일 세션, 양방향 처리 {#one-session-both-directions}

두 제어 스트림을 모두 관리할 때는 `core.net.h3.qpack.QpackSession`을 사용하십시오. `new`의 첫 번째 인자는 인코더 테이블을, 두 번째 인자는 디코더 테이블을 제한합니다. 두 용량을 모두 0으로 설정하면 제어 스트림 트래픽 없이도 `encode_field_section`과 `decode_field_section`이 동작합니다.

동적 참조를 사용하려면 인코더 용량을 설정하고 스트림 ID와 차단된 스트림 한도를 지정하여 `encode_stream` 및 `decode_stream`을 호출하십시오. 인코더 업데이트와 디코더 피드백을 순서대로 교환하십시오. 디코딩이 `QpackProgress.Blocked`를 반환하면 원본 블록을 유지했다가 인코더 업데이트를 처리한 후 다시 시도하십시오. 재시도와 취소 스케줄링은 호출자가 담당합니다.

### 기지답 테스트 커버리지 {#known-answer-test-coverage}

| 테스트 | 파일 |
|------|------|
| 정적 테이블 — 99개 항목 + 범위 초과 거부 | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| 허프만 왕복 테스트 (RFC 7541 §C.4 + 256바이트 스트레스) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| 인코더/디코더 왕복 테스트 (4가지 표현 배리언트) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## 우선순위 {#priorities}

`core.net.h3.priority`는 `priority` 헤더(RFC 9218 §4)와 `PRIORITY_UPDATE` 프레임(§6)을 파싱합니다. 우선순위는 두 가지 매개변수를 가집니다.

- `u` — **긴급도(urgency)**, 0–7 범위의 정수(0이 가장 높음), 기본값 3.
- `i` — **증분 전송(incremental)**, 불리언, 기본값 `false`. `true`이면 서버는 동일한 긴급도를 가진 여러 동시 요청의 DATA 청크를 인터리빙(interleave)할 수 있습니다.

```verum
// 타입 이름은 `H3Priority`이며, `urgency` / `incremental`은 접근자 메서드가 아니라 필드입니다.
// `Urgency` 타입은 별도로 존재하지 않습니다 — RFC 9218 §4.1에 따라 urgency는 0..7 범위의 `UInt8`입니다 (0 = 최고, 기본값 3).
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header`는 자유 함수이며 Text가 아닌 바이트 슬라이스로 된 원시 헤더 값을 받습니다 — `H3Priority.parse`는 없습니다.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

우선순위는 힌트일 뿐입니다 — 서버 측 스케줄러는 아웃바운드 DATA 프레임의 순서를 정할 때 이를 참조하지만 반드시 따라야 할 의무는 없습니다(§5 기준).

## 정제 계약(Refinement contracts) {#refinement-contracts}

H3 불변식(H3의 대부분은 바이트 수준 처리이지만 QPACK 동적 테이블에는 불변식이 있습니다):

| 불변식 | 모듈 |
|-----------|--------|
| 동적 테이블 크기 ≤ 협상된 용량 | `qpack.dynamic_table` |
| HEADERS 프레임 허프만 트리가 올바른 형식임 (RFC 7541 Appendix B) | `qpack.huffman` |
| 제어 스트림 ID < 4 (예약됨) | `connection` |

## 심화 문서 {#deep-dive-pages}

- [프레임 (RFC 9114 §7)](/ko/docs/stdlib/net/http3/frames) — 바이트 단위로 정확한 7가지 프레임 타입 전체, 제어 대 요청 스트림 적법성, SETTINGS 식별자.
- [QPACK (RFC 9204)](/ko/docs/stdlib/net/http3/qpack) — 정적 + 동적 테이블, 접두사 정수 코덱, 허프만, 인코더 / 디코더 스트림 명령어, 필드 섹션.
- [우선순위 (RFC 9218)](/ko/docs/stdlib/net/http3/priority) — H3Priority, PRIORITY_UPDATE 프레임, 구조화 헤더 파싱.
- [서버 푸시 (§4.6 + §7.2.5)](/ko/docs/stdlib/net/http3/server-push) — PushEmitter, push_id 생명주기, MAX_PUSH_ID / CANCEL_PUSH.

## 상태 {#status}

`core.net.h3`와 `core.net.http3`는 순수 Verum HTTP/3 프레임 코덱, 정적 및 동적 테이블 QPACK 프리미티브, RFC 9218 우선순위 파싱, 서버 푸시 이미터(emitter) 및 클라이언트/서버 퍼사드를 제공합니다. `net/h3` 및 `net/http3` 전반에 걸친 적합성 커버리지는 부분적이며, 프레임, QPACK, 우선순위 및 푸시 스위트에 대한 인터프리터 커버리지와 함께 표적 네이티브 AOT 검사(프레임 타입, varint, DATA, GOAWAY, SETTINGS 및 제어 스트림 접두사)가 포함되어 있습니다. 동적 테이블 QPACK 세션은 차단된 스트림에 대해 명시적인 호출자 스케줄링이 필요하며, macOS에서의 네이티브 컴파일은 위에서 언급한 패킹된 배열 및 허프만 작업 배열 로어링(lowering) 제한에 부딪힙니다. 하위 모듈별 적합성 현황은 `core-tests/INVENTORY.md`를 참조하십시오.

## 관련 항목 {#see-also}

- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — HTTP/3가 기반을 두는 전송 계층.
- [`core.net.tls13`](/ko/docs/stdlib/net/tls/) — QUIC이 사용하는 TLS 1.3 핸드셰이크.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — 서버 측에서 H3 위에 위치하는 미들웨어(서킷 브레이커, 재시도, 속도 제한기).
