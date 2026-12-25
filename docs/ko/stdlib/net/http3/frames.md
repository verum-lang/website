---
sidebar_position: 2
title: "HTTP/3 프레임 (RFC 9114 §7)"
description: "요청, 응답 및 제어 스트림에 있는 모든 HTTP/3 프레임 타입의 바이트 단위 와이어 레이아웃."
locale: "ko"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/ko/docs/stdlib/net/http3/frames"
---

# HTTP/3 프레임 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

모든 HTTP/3 프레임은 공통된 형태를 가집니다.

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: 페이로드 바이트 수
    Frame Payload (..),
}
```

프레임은 다음 스트림을 통해 전달됩니다.

- **제어 스트림(Control stream)** — 각 피어가 한 번 여는 스트림 타입 접두사 `0x00`의 단방향 스트림으로, `SETTINGS`, `CANCEL_PUSH`, `GOAWAY`, `MAX_PUSH_ID`를 전달합니다.
- **요청 / 응답 스트림(Request / response streams)** — 클라이언트가 시작하는 양방향 QUIC 스트림(스트림 ID `4 × N`, 최대 `2⁶² − 4`)으로, `DATA`, `HEADERS` 및 (서버 → 클라이언트) `PUSH_PROMISE`를 전달합니다.
- **푸시 스트림(Push stream)** — 서버가 시작하는 스트림 타입 접두사 `0x01`과 뒤따르는 `push_id` varint로 구성된 단방향 스트림으로, `HEADERS`와 `DATA`를 전달합니다.

Type과 Length는 모두 QUIC 가변 길이 정수(RFC 9000 §16)입니다. 요청 또는 제어 스트림의 알 수 없는 프레임 타입은 반드시 무시해야 합니다(RFC 9114 §7.2.8). RFC 8701의 GREASE 프레임 타입 `0x1F × N + 0x21`이 이 규칙을 검증하는 데 사용됩니다.

## 프레임 카탈로그 {#frame-catalogue}

| 타입 | 이름 | 제어 | 요청 | 의미론 |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | 본문 바이트 스트림 |
| 0x01 | `HEADERS` | — | ✓ | QPACK으로 인코딩된 필드 섹션 |
| 0x03 | `CANCEL_PUSH` | ✓ | — | 서버 푸시 거부 (`push_id` varint) |
| 0x04 | `SETTINGS` | ✓ | — | 매개변수 목록 `(id, value)` varint 쌍 |
| 0x05 | `PUSH_PROMISE` | — | ✓ | 서버 푸시 예고 (`push_id` + 헤더) |
| 0x07 | `GOAWAY` | ✓ | — | 정상 종료(Graceful shutdown) (`stream_id` 또는 `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | 푸시 허용량 상향 (`max_push_id`) |
| 임의 | `ReservedFrame` | 둘 다 | 둘 다 | 패스스루; RFC 9114 §7.2.8에 따라 무시됨 |

`core.net.h3.frame`에서 `encode_frame(&H3Frame, &mut List<Byte>)`와 `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`는 `H3Frame` 합 타입(`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`)을 직렬화하고 파싱합니다. 디코드 오류는 `H3FrameError`(`Truncated`, `VarintFailure` 또는 `InvalidValue(Text)`)로 반환됩니다.

## SETTINGS 프레임 본문 (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

등록된 식별자(`core.net.h3.frame` 및 `core.net.h3.settings`):

| ID | 이름 | 기본값 | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | 미지정 | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (끄기) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (끄기) | RFC 9297 |

`H3Settings.defaults()`는 식별자 `0x06`을 생략합니다. 유한한 최대 비압축 필드 섹션 크기를 알리려면 `with_field_section_limit(n)`을 호출하십시오. 0은 명시적으로 인코딩됩니다. `2⁶² − 1`(`QUIC_VARINT_MAX`)을 초과하는 값은 QUIC 가변 길이 정수에 들어갈 수 없으므로 `H3Error.SettingOutOfRange`를 반환합니다. `field_section_limit()`은 피어가 설정을 생략한 경우 `Maybe.None`을, 값을 제공한 경우 `Maybe.Some(n)`을 반환합니다. 알 수 없는 식별자는 `H3Settings.extras`에 보존됩니다. [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)를 참조하십시오.

`qpack_max_table_capacity=4`, `max_field_section_size=8`인 경우의 바이트 단위 `SETTINGS`:

```
[0x04]        ← SETTINGS 타입
[0x04]        ← 길이 = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

[`frame_encode_kat`](#references) 및 [`settings_codepoints`](#references)를 참조하십시오.

## 프레임 적법성 (§7.2) {#frame-legality-7-2}

| 프레임 | 제어 스트림 | 요청 스트림 | 푸시 스트림 |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | 첫 프레임만 | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (서버 → 클라이언트) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

`H3Frame` 타입은 두 가지 술어 메서드를 제공합니다.

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

잘못된 스트림에 나타난 불법 프레임은 `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`를 발생시키며(중복된 `SETTINGS` 프레임은 `H3Error.SettingsRepeat`를 발생시킴), 둘 다 와이어 애플리케이션 코드 `H3ErrorCode.H3_FRAME_UNEXPECTED`(`0x0105`)로 매핑됩니다.

## 연결 수립 {#connection-establishment}

각 피어는 스트림 타입 접두사(제어 스트림의 경우 varint `0x00`)를 기록한 뒤 즉시 `SETTINGS` 프레임을 기록하여 제어 스트림을 엽니다.

```
[0x00]                                ← 제어 스트림 타입 (varint)
[0x04] [len] [settings entries...]    ← SETTINGS 프레임
[further control frames...]
```

기타 단방향 스트림 타입(`UniStreamType`, `encode_stream_type` 및 `decode_stream_type`으로 인코딩/디코딩):

- **푸시 스트림** — 타입 `0x01` (뒤에 `push_id` varint가 따름, 서버 시작)
- **QPACK 인코더 스트림** — 타입 `0x02`
- **QPACK 디코더 스트림** — 타입 `0x03`

각 엔드포인트는 자체 제어, 인코더 및 디코더 단방향 스트림을 송출합니다. [QPACK](./qpack)을 참조하십시오.

## 서버 푸시 흐름 {#server-push-flow}

클라이언트는 `MAX_PUSH_ID`를 광고하여 푸시를 허용합니다. 서버는 푸시되는 리소스의 `push_id`를 참조하는 `PUSH_PROMISE`를 요청 스트림에 전송한 다음, 응답 헤더와 본문을 전달하는 푸시 단방향 스트림을 엽니다.

`PUSH_PROMISE` 와이어 레이아웃:

```
[0x05]                          ← 타입
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK 필드 섹션
```

흐름 제어:

- `CANCEL_PUSH(push_id)` — 양측 중 어느 쪽이든 진행 중인 푸시를 거부합니다.
- `MAX_PUSH_ID(id)` — 클라이언트가 서버의 푸시 허용량을 높입니다.

[서버 푸시](./server-push)를 참조하십시오.

## GOAWAY {#goaway}

제어 스트림 상의 정상 종료(Graceful-shutdown) 신호입니다. 페이로드는 단일 varint입니다.

- **서버에서 보낼 때:** 서버가 처리할 마지막 클라이언트 시작 요청 `stream_id`.
- **클라이언트에서 보낼 때:** 클라이언트가 수락할 마지막 `push_id`.

해당 식별자보다 큰 추가 스트림은 `H3ErrorCode.H3_REQUEST_CANCELLED`(`0x010C`)로 거부됩니다.

## 참고 자료 {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
