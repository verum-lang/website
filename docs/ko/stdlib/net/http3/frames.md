---
sidebar_position: 2
title: "HTTP/3 프레임 (RFC 9114 §7)"
description: "모든 HTTP/3 프레임 타입의 와이어 레이아웃, 스트림 적법성 규칙, SETTINGS 식별자, 단방향 스트림 접두사 및 GOAWAY 의미론입니다."
status: partial
status_detail: "HTTP/3 프레임 코덱과 스트림 타입 헬퍼는 core.net.h3.{frame, settings}에 구현되어 있으며, core-tests/net/h3/frame, core-tests/net/h3/settings 및 core-tests/net/h3에서 부분적인 인터프리터 적합성 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/ko/docs/stdlib/net/http3/frames"
---

# HTTP/3 프레임 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

모든 HTTP/3 프레임은 RFC 9114 §7.1 와이어 포맷을 공유합니다:

```text
HTTP/3 Frame Format {
    Type (i),              // QUIC 가변 길이 정수
    Length (i),            // QUIC 가변 길이 정수: 페이로드 바이트 길이
    Frame Payload (..),
}
```

프레임은 세 가지 QUIC 스트림 범주 위에서 전송됩니다:

- **제어 스트림(Control stream)** — 스트림 타입 `0x00` 접두사가 붙은 단방향 스트림으로 피어당 한 번 열리며, `SETTINGS`, `CANCEL_PUSH`, `GOAWAY`, `MAX_PUSH_ID`를 전달합니다.
- **요청 / 응답 스트림(Request / response streams)** — 클라이언트가 시작하는 양방향 스트림(ID `4 * N`)으로 `DATA`, `HEADERS` 및 (서버에서 클라이언트로) `PUSH_PROMISE`를 전달합니다.
- **푸시 스트림(Push streams)** — 서버가 시작하는 단방향 스트림으로 스트림 타입 `0x01` 접두사 뒤에 `push_id`가 이어지며 `HEADERS`와 `DATA`를 전달합니다.

요청 또는 제어 스트림의 알 수 없는 프레임 타입은 `H3Frame.ReservedFrame`으로 보존되며 RFC 9114 §7.2.8에 따라 무시됩니다(GREASE 타입 `0x1F * N + 0x21` 포함).

## 빠른 시작 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // 제어 스트림 앞에 0x00 접두사를 붙이고 SETTINGS 프레임을 이어서 인코딩합니다.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // 단방향 스트림 접두사를 먼저 디코딩한 뒤 SETTINGS 프레임을 디코딩합니다.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## 프레임 카탈로그 {#frame-catalogue}

| 타입 | 이름 | 제어 | 요청 | 의미론 |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | 예 | 본문 바이트 스트림 |
| `0x01` | `HEADERS` | — | 예 | QPACK으로 인코딩된 필드 섹션 |
| `0x03` | `CANCEL_PUSH` | 예 | — | 서버 푸시 거부 (`push_id` varint) |
| `0x04` | `SETTINGS` | 예 | — | `(id, value)` varint 쌍의 매개변수 목록 |
| `0x05` | `PUSH_PROMISE` | — | 예 | 서버 푸시 예고 (`push_id` + 헤더) |
| `0x07` | `GOAWAY` | 예 | — | 우아한 종료 (`stream_id` 또는 `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | 예 | — | 서버 푸시 ID 상한 상향 |
| 기타 | `ReservedFrame` | 예 | 예 | 무시되는 확장 또는 GREASE 프레임 (RFC 9114 §7.2.8) |

`core.net.h3.frame`은 `H3Frame`(`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`)에 대해 `encode_frame(&H3Frame, &mut List<Byte>)`와 `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`를 제공합니다. 디코드 오류는 `H3FrameError`(`Truncated`, `VarintFailure`, 또는 `InvalidValue(Text)`)를 보고합니다.

## `SETTINGS` 프레임 (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

`core.net.h3.frame`에 등록된 식별자(처음 세 개는 `core.net.h3`에서 재내보내기됨):

| ID | 상수 | 기본값 | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | 지정 안 됨 | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (꺼짐) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (꺼짐) | RFC 9297 |

`H3Settings.defaults()`는 `0x06`을 생략합니다. 유한한 비압축 헤더 크기 제한(`0` 포함)을 알리려면 `with_field_section_limit(n)`을 호출하십시오. `2⁶² − 1`을 초과하는 값은 `H3Error.SettingOutOfRange`를 반환합니다. `field_section_limit()`은 생략 시 `Maybe.None`, 제공 시 `Maybe.Some(n)`을 반환합니다. 알 수 없는 식별자는 `H3Settings` 내부에 보존되며(`extras` 필드는 비공개임), `H3Settings.to_entries(&self)`를 통해 검사할 수 있습니다.

`qpack_max_table_capacity = 4`와 `max_field_section_size = 8`을 가진 `SETTINGS` 프레임 예제:

```text
[0x04]        // SETTINGS 타입
[0x04]        // 길이 = 4바이트
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## 스트림 적법성 (§7.2) {#stream-legality-7-2}

| 프레임 | 제어 스트림 | 요청 스트림 | 푸시 스트림 |
| --- | :---: | :---: | :---: |
| `DATA` | 아니오 | 예 | 예 |
| `HEADERS` | 아니오 | 예 | 예 |
| `CANCEL_PUSH` | 예 | 아니오 | 아니오 |
| `SETTINGS` | 첫 번째 프레임만 가능 | 아니오 | 아니오 |
| `PUSH_PROMISE` | 아니오 | 예 (서버 → 클라이언트) | 아니오 |
| `GOAWAY` | 예 | 아니오 | 아니오 |
| `MAX_PUSH_ID` | 예 | 아니오 | 아니오 |
| `ReservedFrame` | 예 | 예 | 예 |

`H3Frame`은 `is_control_stream_legal(&self) -> Bool`과 `is_request_stream_legal(&self) -> Bool`을 노출합니다. 잘못 배치된 프레임은 `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`를 생성하고, 중복 `SETTINGS` 프레임은 `H3Error.SettingsRepeat`를 생성하며, 둘 다 와이어 코드 `H3ErrorCode.H3_FRAME_UNEXPECTED`(`0x0105`)로 매핑됩니다.

## 단방향 스트림 접두사 (§6.2) {#unidirectional-stream-prefixes-6-2}

각 피어는 varint 접두사 `0x00`과 바로 뒤따르는 `SETTINGS`로 제어 스트림을 엽니다:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // SETTINGS 프레임
[후속 제어 프레임...]
```

`UniStreamType`(`core.net.h3.frame`의 `encode_stream_type` / `decode_stream_type`)이 다루는 스트림 타입:

- `0x00` — 제어 스트림 (`STREAM_TYPE_CONTROL`)
- `0x01` — 푸시 스트림 (`STREAM_TYPE_PUSH`, 뒤에 `push_id` varint가 이어짐)
- `0x02` — QPACK 인코더 스트림
- `0x03` — QPACK 디코더 스트림

## `GOAWAY` (`0x07`) {#goaway-0x07}

하나의 varint를 전달하는 제어 스트림 상의 우아한 종료 신호입니다:

- **서버 → 클라이언트**: 서버가 처리할 마지막 클라이언트 시작 요청 `stream_id`.
- **클라이언트 → 서버**: 클라이언트가 수락할 마지막 `push_id`.

해당 임계값을 넘어서는 스트림은 `H3ErrorCode.H3_REQUEST_CANCELLED`(`0x010C`)로 거부됩니다.

## 함께 보기 {#see-also}

- [`core.net.h3` 개요](/ko/docs/stdlib/net/http3/) — 모듈 맵 및 적합성 상태.
- [QPACK](/ko/docs/stdlib/net/http3/qpack) — `HEADERS` 및 `PUSH_PROMISE` 내부의 필드 섹션 인코딩.
- [서버 푸시](/ko/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` 및 `CANCEL_PUSH`.
