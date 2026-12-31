---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "순수 Verum으로 구현된 HTTP/2 와이어 프로토콜(프레임 계층, SETTINGS, 스트림 FSM)과 HPACK 헤더 압축(정적/동적 테이블, 허프만, 리터럴 형식)입니다. 모든 HTTP/2 클라이언트, 서버, 프록시의 기반이 됩니다."
status: partial
status_detail: "core-tests/net/http2의 8개 하위 모듈 전체에서 인터프리터 적합성 테스트가 통과합니다. error, hpack, static_table 및 stream은 stable 상태이며, 통합, frame, settings 및 huffman 스위트는 partial 커버리지를 보유합니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/ko/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

`core/rings.toml`의 **Ring 5 — domain**에 위치한 HTTP/2(RFC 7540 / RFC 9113)와
동반 헤더 압축 포맷 HPACK(RFC 7541)의 순수 Verum 구현입니다. `core.net.http2`는
HTTP/2 클라이언트, 서버 또는 투명 프록시를 조립하는 데 필요한 와이어 수준 프리미티브인
프레임 인코딩/디코딩, HPACK 인코더/디코더, SETTINGS 검증 및 스트림별 유한 상태 머신을
제공합니다.

## HTTP/2 컴포넌트 선택하기 {#choosing-an-http2-component}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 9바이트 헤더 및 타입 지정 프레임(`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) 파싱 또는 직렬화 | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| 연결 제한 협상 및 RFC §6.5.2 경계 검증 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| 정적/동적 테이블을 사용한 헤더 블록 압축 및 압축 해제 | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| RFC §5.1 스트림 수명 주기 전이 추적 및 스트림 ID 할당 | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| 공유 허프만 코덱 또는 61개 항목 정적 헤더 테이블(QPACK에서도 재사용) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| 상위 수준 네트워킹, QUIC/HTTP/3 전송 또는 서비스 메시 제어 평면 | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) 또는 [`core.mesh`](./mesh) | 형제 네트워킹 / 메시 모듈 |

## 명세 준수 범위 {#spec-alignment}

| 명세 | 제목 | 지원 범위 |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | 프레임 계층, SETTINGS, 스트림 FSM, GOAWAY, 오류 코드 |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 정적 테이블(§A), 동적 테이블, 허프만(§B), 정수 코덱(§5.1), 리터럴 형식(§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (7540 대체) | 명확화 사항 반영; 지원 중단된 스트림 우선순위 트리는 구현되지 않음 |

## 모듈 구조 {#module-layout}

| 하위 모듈 | 목적 |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (24바이트 매직 시퀀스) 및 핵심 프레이밍, SETTINGS, HPACK 인코더/디코더, 스트림 FSM, 오류 타입의 재내보내기 (`StreamEvent`, `PriorityData`, 설정 상수, `Http2DynamicTable`, `huffman`, `static_table`은 하위 모듈에서 직접 마운트) |
| `core.net.http2.error` | 범위 태그가 지정된 `Http2Error` 배리언트, RFC §7의 14개 상수를 모두 포함하는 `ErrorCode`, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, `Http2Frame` 타입화 ADT, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, RFC §6.5.2 기본값, 경계 검사 `apply` |
| `core.net.http2.huffman` | HPACK과 QPACK이 공유하는 RFC 7541 부록 B 허프만 인코딩 및 유계 디코딩 |
| `core.net.http2.static_table` | 61개 항목의 HPACK 정적 테이블 (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, 스트림 ID 할당기 |

## 빠른 시작 {#quick-start}

HTTP/2 HPACK 헤더 블록을 인코딩 및 디코딩하고, 클라이언트 스트림 상태 머신을 `Idle`에서 `Closed`로 전이합니다:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## 연결 프리페이스 {#connection-preface}

모든 HTTP/2 연결은 ALPN으로 협상된 TLS(`h2`)가 완료된 직후 클라이언트가 정확히
다음 24바이트(RFC 9113 §3.4)를 전송하면서 시작됩니다:

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// TcpStream에서는 write_all_bytes(&PREFACE).await를 사용합니다 (TlsStream은 async write_all 제공).
// 헬퍼 read_exact_24는 전송 계층에서 24바이트를 읽고 I/O 오류를 Http2Error.IoFailure로 매핑합니다.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

프리페이스 이후 각 피어는 `SETTINGS` 프레임을 전송합니다. `SETTINGS` 프레임은 필수이며
다른 어떤 프레임 타입보다 먼저 나타나야 합니다.

## 프레임 파이프라인 {#frame-pipeline}

```mermaid
flowchart LR
    R["9바이트 헤더 읽기"] --> D["FrameHeader.decode"]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|아니오| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|예| P["페이로드 읽기"]
    P --> F["Http2Frame.decode_payload"]
    F --> M["배리언트별 디스패치"]
```

최소 프레임 루프 예제 (`read_exact_9`, `read_exact_owned`, `send_settings_ack`는 I/O 오류를 `Http2Error.IoFailure`로 매핑하는 전송 계층 헬퍼):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK 디코딩 + StreamFsm 단계 + 애플리케이션 디스패치.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // 흐름 제어 정산 + 본문 조립.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## 프레임 타입 (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| `Http2Frame` 배리언트 | `FrameType` 와이어 바이트 | 목적 | 유효한 스트림 ID |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | 애플리케이션 페이로드; 흐름 제어 적용 | stream ≠ 0 |
| `HeadersFrame` | `0x1` | 요청 / 응답 헤더 블록 조각 | stream ≠ 0 |
| `PriorityFrame` | `0x2` | 권고성 우선순위(RFC 9113에서 지원 중단) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | 단일 스트림 종료 | stream ≠ 0 |
| `SettingsFrame` | `0x4` | 연결 매개변수 또는 ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | 서버 푸시 예약 | stream ≠ 0 |
| `PingFrame` | `0x6` | 연결 유지 / RTT 프로브 (불투명 8바이트) | stream = 0 |
| `GoAwayFrame` | `0x7` | 우아한 연결 종료 | stream = 0 |
| `WindowUpdateFrame` | `0x8` | 흐름 제어 크레딧 증가 | 0 또는 스트림 ID |
| `ContinuationFrame` | `0x9` | `HEADERS` / `PUSH_PROMISE` 연속 조각 | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | 원시 형태로 보존되는 미인식 확장 프레임 | 임의의 유효한 31비트 ID |

잘못된 스트림 ID로 도착한 프레임은 `ErrorCode.PROTOCOL_ERROR`를 가진 `Http2Error.ConnectionError`로
표면화됩니다. RFC 9113 §5.1에 따라 `stream 0`은 연결 범위 프레임용으로 예약되어 있으며
요청이나 응답 데이터를 운반할 수 없습니다. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>`는
`out`에 바이트를 추가하기 전에 스트림 ID, 페이로드 경계 및 우선순위 의존성을 검증합니다.

## `SettingId` 및 `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### 기본값 및 경계 {#default-values-and-bounds}

| 매개변수 | RFC 기본값 | `Settings.apply`가 강제하는 경계 |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | 부호 없는 32비트, 엄격한 상한 없음 |
| `ENABLE_PUSH` | `1` (`true`) | `0` 또는 `1` — 그 외 값은 `PROTOCOL_ERROR` 반환 |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (무제한) | `0`은 새 스트림을 비활성화함 (합법적) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); 오버플로는 `FLOW_CONTROL_ERROR` 반환 |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) ~ `16777215` (`2²⁴ − 1`); 범위 초과는 `PROTOCOL_ERROR` 반환 |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (무제한) | 권고치 — 피어가 더 큰 리스트를 보낼 수 있음 |

`Settings.apply(id, value)`는 이러한 경계 검사를 수행하고 위반 시 `Http2Error.ConnectionError`를
반환하여 오동작하는 피어가 연결 상태를 조용히 오염시키지 못하도록 합니다. 알 수 없는
`SettingId` 값은 RFC 9113 §6.5.2에 따라 무시됩니다.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK은 헤더 필드의 시퀀스를 와이어 표현으로 인코딩합니다:

| 형식 | 접두사 | RFC 7541 섹션 | 용도 |
| --- | --- | --- | --- |
| 인덱스된 헤더 필드 | `0b1xxxxxxx` | §6.1 | 정적 또는 동적 테이블 항목 참조 |
| 증분 인덱싱을 포함한 리터럴 | `0b01xxxxxx` | §6.2.1 | 방출 후 동적 테이블에 삽입 |
| 인덱싱 없는 리터럴 | `0b0000xxxx` | §6.2.2 | 삽입 없이 방출 |
| 절대 인덱싱하지 않는 리터럴 | `0b0001xxxx` | §6.2.3 | 방출; 프록시는 절대 인덱싱 불가 인코딩을 보존해야 함(비밀값용) |
| 동적 테이블 크기 갱신 | `0b001xxxxx` | §6.3 | 디코더의 동적 테이블 축소 또는 확장 |

### 인코더 / 디코더 쌍 {#encoder-decoder-pair}

연결의 방향마다 `HpackEncoder` 하나와 `HpackDecoder` 하나를 유지하십시오. 아래 예제에서는
첫 번째 헤더가 동적 테이블에 들어가고 두 번째 헤더는 절대 인덱싱하지 않는 표현을 사용합니다:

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

디코더는 와이어 순서대로 필드를 반환합니다. 각 필드의 `name()`과 `value()`는 해당 텍스트를
대여합니다. 유효하지 않은 인덱스는 `HpackError.InvalidIndex`를 생성합니다.

### 동적 테이블 크기 조정 {#dynamic-table-sizing}

동적 테이블은 `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096`바이트로 시작합니다.
`decoder.set_max_table_size(size)`를 호출하면 허용 상한이 갱신되며 `size`가 현재 테이블
제한보다 작을 때는 즉시 테이블을 축소합니다. 활성 테이블 크기의 확장은 피어가 헤더 블록에서
§6.3 동적 테이블 크기 갱신 명령을 내보낼 때 수행됩니다. 인코더는
`schedule_resize(new_max)`를 통해 크기 조정을 예약하며, 다음 인코딩되는 헤더 블록 앞에
§6.3 크기 갱신을 내보냅니다.

각 항목은 `name.len() + value.len() + 32`바이트를 차지합니다. 현재 최대 크기보다 큰
항목을 삽입하면 동적 테이블을 비우는 동시에 디코딩된 헤더 필드는 그대로 방출합니다.

### 허프만 코덱 (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman`은 RFC 7541 §5.2 / 부록 B 허프만 문자열 인코딩 및 유계 디코딩을 제공합니다(`core.net.h3` QPACK과 공유):

| 함수 / 타입 | 시그니처 / 배리언트 | 의미 |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | EOS로 패딩된 허프만 인코딩 문자열 하나를 `out`에 추가 |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | 후행 EOS 접두사 패딩을 포함한 정확한 인코딩 바이트 길이 |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | 최대 `max_output`개의 디코딩된 옥텟을 추가하고 추가된 바이트 수를 반환; 오류 시 `out`은 변경되지 않음 |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | 비-EOS 또는 `> 7`비트 패딩, 명시적 EOS 심볼 및 `max_output`을 초과하는 출력을 거부 (`Display`, `Debug`, `PartialEq`, `Eq`) |

## 정적 테이블 (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)`는 `Maybe<HpackStaticEntry>`를 반환합니다.
인덱스 `1`부터 `61`까지는 `:authority`부터 `www-authenticate`까지의 RFC 7541 부록 A
항목을 선택하며, 그 외 인덱스는 `Maybe.None`을 반환합니다. `name()`과 `value()` 모두
정적 텍스트를 대여합니다. `Http2DynamicTable.lookup`과의 결합 조회에서 인덱스 `62`는
가장 최신의 동적 항목을 선택합니다.

## 스트림 상태 머신 (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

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
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // 클라이언트 스트림은 홀수입니다
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

유효하지 않은 전이는 `StreamTransitionError.InvalidTransition { state, event }`로
표면화되며, 연결 드라이버는 심각도에 따라 이를 스트림 수준의 `PROTOCOL_ERROR`를 동반한
`RST_STREAM`이나 연결 수준의 `GOAWAY`로 변환합니다(RFC 9113 §5.4).

### 스트림 ID 할당 {#stream-id-allocation}

| 역할 | 패리티 | 헬퍼 |
| --- | --- | --- |
| 클라이언트 시작 | 홀수 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| 서버 푸시 | 짝수 | `next_server_stream_id(current) -> Maybe<UInt32>` |

둘 다 31비트 ID 공간(`0x7FFFFFFF`)이 고갈되면 `Maybe.None`을 반환하며, 이때 드라이버는
반드시 `GOAWAY`를 전송하고 연결을 닫아야 합니다(RFC 9113 §5.1.1).

## 오류 모델 (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### `ErrorCode` 상수 (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| 16진수 | 상수 | 의미 |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | 정상 종료 |
| `0x01` | `PROTOCOL_ERROR` | 일반 프로토콜 위반 |
| `0x02` | `INTERNAL_ERROR` | 피어 내부 오류 |
| `0x03` | `FLOW_CONTROL_ERROR` | 윈도우 정산 불일치 |
| `0x04` | `SETTINGS_TIMEOUT` | `SETTINGS` ACK 응답 지연 |
| `0x05` | `STREAM_CLOSED` | 닫힌 스트림에서 프레임 수신 |
| `0x06` | `FRAME_SIZE_ERROR` | 프레임이 `MAX_FRAME_SIZE`를 초과함 |
| `0x07` | `REFUSED_STREAM` | 서버가 스트림 처리를 거부함 — 재시도 안전 |
| `0x08` | `CANCEL` | 요청이 더 이상 필요하지 않음 |
| `0x09` | `COMPRESSION_ERROR` | HPACK 상태 손상 — 연결 치명적 오류 |
| `0x0A` | `CONNECT_ERROR` | `CONNECT` 터널 실패 |
| `0x0B` | `ENHANCE_YOUR_CALM` | 수락 제어 — 백오프 필요 (`ExcessiveRstStream`과도 쌍을 이룸) |
| `0x0C` | `INADEQUATE_SECURITY` | TLS 매개변수가 너무 취약함 |
| `0x0D` | `HTTP_1_1_REQUIRED` | 피어가 이 요청에서 HTTP/2를 사용할 수 없음 |

`connection_error(code, reason)`과 `stream_error(stream_id, code, reason)`은 원시 `UInt32`
코드를 `ErrorCode.new`로 감싸고 `reason`을 복제하여 `ConnectionError` 및 `StreamError` 값을
생성합니다.

## 흐름 제어 {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`)는 각 피어가 `WINDOW_UPDATE`를 받기 전에 전송할 수
있는 `DATA` 양을 제한합니다. 각 `DATA` 프레임은 스트림 수준 윈도우와 연결 수준 윈도우를
모두 차감하며, 음수 윈도우는 `FLOW_CONTROL_ERROR`입니다. 와이어 계층은 프레임 프리미티브를
추적하고 검증하며, BDP 기반 윈도우 자동 튜닝 및 스트림별 스케줄링은 연결 드라이버 계층
(`core.net.weft.http2` 등)에 속합니다.

## 알려진 제한 사항 {#known-limitations}

- RFC 7540 §5.3 우선순위 의존성 트리는 구현되지 않았습니다(확장 가능 우선순위를 위해 RFC 9113에서 지원 중단됨).
- 자동 BDP 윈도우 자동 튜닝 및 전체 연결 멀티플렉싱은 이 와이어 계층 모듈 상위에서 처리됩니다.
- ALPN 협상(`h2`)은 `core.net.tls`가 처리하여 HTTP/2 드라이버로 전달합니다.

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.net.http2` (통합) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## 함께 보기 {#see-also}

- [`core.net.http3` / `core.net.h3`](/ko/docs/stdlib/net/http3/) — 허프만 테이블과 정적 테이블 모델을 공유하는 HTTP/3 + QPACK.
- [`core.net.tls13`](/ko/docs/stdlib/net/tls/) — `h2` ALPN 식별자를 협상하는 TLS 1.3 핸드셰이크.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — HTTP/2 연결을 통합하는 HTTP 서버 프레임워크.
- [`core.compress`](/ko/docs/stdlib/compress) — 페이로드 압축은 HPACK 내부가 아니라 HTTP/2 프레이밍 상위에 위치합니다.
