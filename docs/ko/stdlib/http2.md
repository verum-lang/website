---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "순수 Verum으로 구현된 HTTP/2 와이어 프로토콜(프레임 계층, SETTINGS, 스트림 FSM)과 HPACK 헤더 압축(정적/동적 테이블, 허프만, 리터럴 형식)입니다. 모든 HTTP/2 클라이언트, 서버, 프록시의 기반이 됩니다."
status: partial
locale: "ko"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/ko/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

HTTP/2(RFC 7540)와 그 동반 헤더 압축 형식인 HPACK(RFC 7541)의 순수 Verum 구현입니다. `core.net.http2`는 클라이언트, 서버 또는 투명 프록시를 구성하는 데 필요한 와이어 수준 기본 요소인 프레임 인코딩/디코딩, HPACK 인코더/디코더, 스트림 상태 머신을 제공합니다.

## 명세 준수 범위 {#spec-alignment}

| 명세 | 제목 | 지원 범위 |
|------|------|------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | 프레임 계층, SETTINGS, 스트림 FSM, GOAWAY, 오류 코드 |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 정적 테이블(§A), 동적 테이블, 허프만(§B), 정수 코덱(§5.1), 리터럴 형식(§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (7540 대체) | 모든 명확화 사항 반영; 스트림 우선순위 트리는 지원 중단되어 구현되지 않음 |

## 모듈 구조 {#module-layout}

| 하위 모듈 | 역할 |
|-----------|---------|
| `core.net.http2` (mod) | `PREFACE` (24바이트 매직 시퀀스), 아래 공개 API의 평탄한 재내보내기 |
| `core.net.http2.error` | 범위 태그가 지정된 `Http2Error` 배리언트, RFC §7의 14개 상수를 모두 포함하는 `ErrorCode` |
| `core.net.http2.frame` | `FrameHeader`, `Frame` 타입화 ADT, `FrameType`, `FrameFlags`, 인코딩 / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, RFC §6.5.2 기본값, 경계 검사를 수행하는 `apply` |
| `core.net.http2.huffman` | HPACK과 QPACK이 공유하는 테이블을 사용한 RFC 7541 부록 B 허프만 인코딩 및 경계 제한 디코딩 |
| `core.net.http2.static_table` | 61개 항목의 HPACK 정적 테이블 (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## 연결 프리페이스 {#connection-preface}

모든 HTTP/2 연결은 ALPN으로 협상된 TLS가 완료된 직후 클라이언트가 정확히 다음 24바이트(RFC 7540 §3.5)를 전송하면서 시작됩니다:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

프리페이스 이후 각 피어는 `SETTINGS` 프레임을 전송합니다. SETTINGS는 선택 사항이 아니며 다른 어떤 프레임 타입보다 먼저 나타나야 합니다.

## 프레임 파이프라인 {#frame-pipeline}

```mermaid
flowchart LR
    R["9바이트 헤더 읽기"] --> D["FrameHeader.decode"]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|아니오| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|예| P["페이로드 읽기"]
    P --> F["Frame.decode_payload"]
    F --> M["배리언트별 분기"]
```

최소 루프 예제입니다:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK 디코드 + 스트림 FSM 단계 진행 + 애플리케이션 디스패치
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // 흐름 제어 회계 처리 + 본문 조립
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM은 연결 드라이버에서 처리 */ }
        }
    }
}
```

## 프레임 타입 (RFC 7540 §6) {#frame-types-rfc-7540-6}

| 타입 | 16진수 | 목적 | 유효한 스트림 ID |
|------|-----|---------|-----------------|
| `DataFrame` | 0x0 | 애플리케이션 데이터; 흐름 제어 적용 | stream ≠ 0 |
| `HeadersFrame` | 0x1 | 요청 / 응답 헤더 블록 | stream ≠ 0 |
| `PriorityFrame` | 0x2 | 권고 우선순위 (9113에서 지원 중단) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | 단일 스트림 종료 | stream ≠ 0 |
| `SettingsFrame` | 0x4 | 연결 매개변수 / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | 서버 푸시 예약 | stream ≠ 0 |
| `PingFrame` | 0x6 | 연결 유지 / RTT 프로브 | stream = 0 |
| `GoAwayFrame` | 0x7 | 정상적인 연결 종료 | stream = 0 |
| `WindowUpdateFrame` | 0x8 | 흐름 제어 크레딧 | 0 또는 스트림 ID |
| `ContinuationFrame` | 0x9 | HEADERS / PUSH_PROMISE 후속 프레임 | stream ≠ 0 |

잘못된 스트림 ID로 수신된 프레임은 `ErrorCode.PROTOCOL_ERROR`를 가진 `Http2Error.ConnectionError`로 나타납니다 — `stream 0`은 연결 범위 프레임 전용으로 예약되어 있으며 요청/응답 데이터를 전달할 수 없습니다.

## `SettingId` 및 `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### 기본값과 경계 {#default-values-and-bounds}

| 매개변수 | RFC 기본값 | 경계 |
|-----------|-------------|--------|
| HEADER_TABLE_SIZE | 4096 | 부호 없는 32비트 정수, 명시적 상한 없음 |
| ENABLE_PUSH | 1 (true) | 0 또는 1 — 그 외 값은 `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | 무제한 | 0은 새 스트림 생성을 비활성화함 (합법) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; 오버플로는 `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; 범위 이탈은 `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | 무제한 | 권고치 — 피어가 초과 전송할 수 있음 |

`Settings.apply(id, value)`는 이러한 경계 검사를 수행하고 위반 시 `Http2Error.ConnectionError`를 반환하므로, 잘못 동작하는 피어가 연결 상태를 조용히 오염시키는 것을 방지합니다. 알 수 없는 `SettingId`는 무시됩니다(§6.5.2, MUST).

## HPACK {#hpack}

HPACK은 헤더 필드 시퀀스를 *표현(representation)*으로 인코딩합니다:

| 형식 | 접두사 | § | 용도 |
|------|--------|-----|-----|
| 인덱스된 헤더 필드 | `0b1xxxxxxx` | 6.1 | 정적/동적 테이블 항목 참조 |
| 증분 인덱싱 포함 리터럴 | `0b01xxxxxx` | 6.2.1 | 방출 + 동적 테이블에 삽입 |
| 인덱싱 없는 리터럴 | `0b0000xxxx` | 6.2.2 | 삽입 없이 방출 |
| 절대 인덱싱 불가 리터럴 | `0b0001xxxx` | 6.2.3 | 방출; 프록시는 절대 인덱싱 불가 형태로 전달해야 함 |
| 동적 테이블 크기 갱신 | `0b001xxxxx` | 6.3 | 디코더의 동적 테이블 축소 / 확장 |

### 인코더 / 디코더 쌍 {#encoder-decoder-pair}

연결의 각 방향마다 인코더와 디코더를 하나씩 유지합니다. 아래 예제에서 첫 번째 리터럴은 동적 테이블에 들어가고, 두 번째 리터럴은 절대 인덱싱 불가 표현을 사용합니다.

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

디코더는 와이어 순서대로 필드를 반환합니다. 각 필드의 `name()`과 `value()`는 해당 텍스트를 빌립니다. 잘못된 인덱스는 `HpackError.InvalidIndex`를 생성합니다.

### 동적 테이블 크기 조정 {#dynamic-table-sizing}

동적 테이블은 `DEFAULT_HEADER_TABLE_SIZE = 4096`바이트로 시작합니다. 피어의 SETTINGS가 다른 `HEADER_TABLE_SIZE`를 알리면 디코더는 즉시 크기를 조정합니다(§6.3). 인코더는 `schedule_resize(new_max)`를 통해 크기 조정을 예약할 수 있으며, 다음 `encode` 호출 시 헤더 블록 앞에 §6.3 갱신 표현을 방출합니다.

각 항목은 이름과 값의 바이트 길이에 32바이트를 더한 크기를 차지합니다. 최대 크기를 초과하는 삽입은 동적 테이블을 비우며, 크기를 초과한 필드는 여전히 디코딩된 헤더 목록에 포함됩니다.

## 정적 테이블 (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)`는 `Maybe<HpackStaticEntry>`를 반환합니다. 인덱스 1부터 61까지는 `:authority`부터 `www-authenticate`까지의 항목을 선택합니다. 그 외의 인덱스는 `Maybe.None`을 반환합니다. `name()`과 `value()` 모두 정적 텍스트를 빌립니다. `Http2DynamicTable.lookup`과 결합된 조회에서 인덱스 62는 가장 최신 동적 항목을 선택합니다.

## 스트림 상태 머신 (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // 클라이언트 스트림은 홀수
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

유효하지 않은 전이는 `StreamTransitionError.InvalidTransition { state, event }`로 나타나며, 연결 드라이버는 심각도에 따라 이를 `PROTOCOL_ERROR`를 동반한 스트림 수준 `RST_STREAM` 또는 연결 수준 `GOAWAY`로 변환합니다(§5.4.1 vs §5.4.2).

### 스트림 ID 할당 {#stream-id-allocation}

| 역할 | 패리티 | 도우미 함수 |
|------|--------|--------|
| 클라이언트 시작 | 홀수 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| 서버 푸시 | 짝수 | `next_server_stream_id(current) -> Maybe<UInt32>` |

두 함수 모두 31비트 ID 공간(`0x7FFFFFFF`)이 소진되면 `None`을 반환합니다 — 이때 드라이버는 반드시 `GOAWAY`를 전송하고 연결을 닫아야 합니다(RFC 7540 §5.1.1).

## 오류 모델 {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### `ErrorCode` 상수 (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| 16진수 | 이름 | 의미 |
|-----|------|---------|
| 0x00 | `NO_ERROR` | 정상 종료 |
| 0x01 | `PROTOCOL_ERROR` | 일반 명세 위반 |
| 0x02 | `INTERNAL_ERROR` | 피어 내부 오류 |
| 0x03 | `FLOW_CONTROL_ERROR` | 윈도우 회계 불일치 |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK 대기 시간 초과 |
| 0x05 | `STREAM_CLOSED` | 닫힌 스트림에서 프레임 수신 |
| 0x06 | `FRAME_SIZE_ERROR` | 프레임이 MAX_FRAME_SIZE 초과 |
| 0x07 | `REFUSED_STREAM` | 서버가 스트림 처리를 거부함 — 재시도 가능 |
| 0x08 | `CANCEL` | 요청이 더 이상 필요하지 않음 |
| 0x09 | `COMPRESSION_ERROR` | HPACK 상태 손상 — 연결 치명적 오류 |
| 0x0A | `CONNECT_ERROR` | CONNECT 메서드 터널 실패 |
| 0x0B | `ENHANCE_YOUR_CALM` | 승인 제어 — 요청 속도 완화 필요 |
| 0x0C | `INADEQUATE_SECURITY` | TLS 매개변수 보안 수준 미달 |
| 0x0D | `HTTP_1_1_REQUIRED` | 피어가 이 요청에 대해 HTTP/2를 사용할 수 없음 |

`connection_error(code, reason)`과 `stream_error(stream_id, code, reason)`는 표준 생성자로서, 원시 u32 코드를 `ErrorCode.new`로 감싸고 사유 텍스트를 복제합니다.

## 흐름 제어 {#flow-control}

`INITIAL_WINDOW_SIZE`(기본값 65535)는 각 피어가 `WINDOW_UPDATE`를 받기 전에 전송할 수 있는 DATA 양을 제한합니다. 각 DATA 프레임은 스트림 수준 윈도우와 연결 수준 윈도우를 모두 차감하며, 윈도우가 음수가 되려고 하면 `FLOW_CONTROL_ERROR`가 발생합니다. 프레임 계층은 원시 크레딧 정수를 추적하며, 더 높은 수준의 오케스트레이션(BDP 기반 자동 튜닝, 스트림별 우선순위 지정)은 이 모듈 위에 위치하며 일반적으로 weft 미들웨어 계층에 구현됩니다.

## 연기된 항목 {#deferred}

- 전체 RFC 7540 §5.3 우선순위 트리 (HTTP/3에서 사용하는 확장 가능한 우선순위 체계를 위해 RFC 9113에서 지원 중단됨).
- 자동 BDP 기반 윈도우 자동 튜닝 (와이어 계층이 아닌 연결 드라이버에 위치).
- ALPN 협상 연결부 — `core.net.tls`가 선택된 ALPN을 노출합니다.

## 관련 문서 {#see-also}

- [`stdlib/net/http3`](/ko/docs/stdlib/net/http3/) — HTTP/3 + QPACK; 정적 테이블 레이아웃 철학을 공유합니다.
- [`stdlib/net/tls`](/ko/docs/stdlib/net/tls/) — `h2` ALPN 식별자를 전달하는 TLS 1.3 핸드셰이크입니다.
- [`stdlib/compress`](/ko/docs/stdlib/compress) — 선택적 `permessage-deflate` 스타일 본문은 HPACK 내부가 아니라 그 위에 위치합니다.
