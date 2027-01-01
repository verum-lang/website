---
sidebar_position: 5
title: "HTTP/3 서버 푸시 (RFC 9114 §4.6 + §7.2.5)"
description: "PushEmitter 예산 추적, PUSH_PROMISE 방출, 푸시 스트림 프레이밍, MAX_PUSH_ID 및 CANCEL_PUSH."
status: partial
status_detail: "core.net.h3.{push, frame}의 PushEmitter, PushReservation 및 푸시 프레임 코덱은 core-tests/net/h3/push 및 core-tests/net/h3/frame에서 부분적인 인터프리터 적합성 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/ko/docs/stdlib/net/http3/server-push"
---

# HTTP/3 서버 푸시 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

HTTP/3 서버 푸시는 엄격히 선택(opt-in) 기반입니다. 클라이언트가 `MAX_PUSH_ID`를
통해 푸시 예산을 알리면, 서버는 기존 요청 스트림에서 `PUSH_PROMISE`를 통해
푸시를 예약 및 공지하고, 전용 단방향 푸시 스트림(`0x01`)으로 푸시된 응답을
전달합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK 인덱스된 :method GET

    // 클라이언트의 MAX_PUSH_ID 허가 전에는 예약이 BudgetExhausted로 실패합니다.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // 포함 범위 푸시 ID 0..=1을 허가하고, ID 0을 예약한 뒤 PUSH_PROMISE 프레임을 인코딩합니다.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // CANCEL_PUSH와 클라이언트 GOAWAY 상한을 추적합니다.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## 생명주기 {#lifecycle}

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // 포함 상한(inclusive budget) 증가
                        <----- PUSH_PROMISE(id, H)  // 요청 스트림에서 공지
                        <----- push uni-stream (id) // 타입 0x01 + push_id + HEADERS + DATA
[선택적으로]
CANCEL_PUSH(id) -------->                           // 진행 중인 푸시 거부
                        <----- CANCEL_PUSH(id)      // 서버가 푸시 철회
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push`(`core.net.h3`에서 재내보내기)는 `PushEmitter`,
`PushReservation`, `PushError`, 및 `PUSH_STREAM_TYPE` (`0x01_u8`)을 제공합니다.

### API 요약 {#api-summary}

| 심볼 | 시그니처 / 역할 | 동작 |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | 단방향 푸시 스트림 접두사 바이트(RFC 9114 §6.2.2; `Byte`는 `UInt8`의 별칭입니다). |
| `PushEmitter.new()` | `() -> PushEmitter` | `grant(...)`가 호출될 때까지 푸시 예산이 없는 emitter를 생성합니다. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | 포함 `MAX_PUSH_ID` 상한을 올립니다(기존 허가를 낮추지는 않음). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | 예산 내에서 다음 푸시 ID를 할당하거나 `BudgetExhausted` / `ClientGoneAway`를 반환합니다. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | 푸시 스트림을 열기 전에 `CANCEL_PUSH` 프레임을 추적합니다. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | 향후 예약을 피어의 `GOAWAY` 푸시 ID 제한으로 제한합니다. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | 예약된 푸시 ID를 읽거나 `H3Frame.PushPromiseFrame`으로 변환합니다. |

- `PushEmitter.new()`는 클라이언트의 허가 없이 시작하며, 허가 전에 `reserve(headers)`를 호출하면 `PushError.BudgetExhausted { requested, limit }`을 반환합니다.
- `grant(max_id)`는 포함 상한(inclusive ceiling)을 설정합니다(`grant(0_u64)`는 푸시 ID `0`을 허용함). 더 낮거나 중복된 허가가 들어오면 수신된 최고 한도를 유지합니다.
- `reserve(encoded_headers)`는 `Result<PushReservation, PushError>`를 반환하며, `id(&self) -> UInt64`와 `into_frame(self) -> H3Frame`(`H3Frame.PushPromiseFrame` 생성, [빠른 시작](#quick-start) 참조)을 노출합니다.
- 푸시 스트림을 열기 전에 `mark_cancelled(push_id)`로 클라이언트 취소를 기록하고 `is_cancelled(push_id)`로 확인하십시오.
- `mark_client_goneaway(max_push_id)`로 클라이언트 `GOAWAY` 제한을 기록하면 `max_push_id` 이상의 후속 예약이 `PushError.ClientGoneAway`를 반환합니다. 통합 계층의 취소 강제를 위해 `PushError.AlreadyCancelled(UInt64)`도 제공됩니다.
- `PushEmitter`는 푸시 예산, 취소 및 `GOAWAY` 상한을 로컬에서 추적합니다. `H3Connection.on_control_frame`은 현재 푸시 상태를 갱신하지 않고 `MAX_PUSH_ID`와 `CANCEL_PUSH`를 no-op으로 수용하므로, `PushEmitter`를 연결하고 종단 간 푸시 단방향 스트림을 열고 쓰는 작업은 서버 통합 계층에서 처리합니다.

## 와이어 프레이밍 {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // QPACK으로 인코딩된 시뮬레이션 요청 헤더
}
```

### 푸시 단방향 스트림 (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // PUSH_PROMISE와 일치
[HEADERS frame]                   // 푸시된 응답 상태 + 헤더
[DATA frame * N]                  // 푸시된 응답 본문
[선택적 후행 HEADERS]
```

`core.net.h3.frame`은 `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`,
`encode_stream_type`, 및 `decode_stream_type`을 제공합니다.

### `MAX_PUSH_ID` (`0x0D`) 및 `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: 클라이언트가 제어 스트림을 통해 `id` 이하의 푸시 ID를 허용하기 위해 전송합니다. `MAX_PUSH_ID`를 생략하면 서버 푸시는 비활성화 상태로 남습니다.
- **`H3Frame.CancelPushFrame(push_id)`**: 양측 피어 중 어느 쪽이든 진행 중인 푸시를 취소하기 위해 전송합니다. 서버가 이미 푸시 스트림을 열었다면 `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`)로 해당 스트림을 리셋합니다.

## 함께 보기 {#see-also}

- [`core.net.h3` 개요](/ko/docs/stdlib/net/http3/) — 모듈 맵 및 적합성 상태.
- [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames) — 제어 스트림 및 단방향 스트림 타입.
- [QPACK](/ko/docs/stdlib/net/http3/qpack) — `PUSH_PROMISE`용 시뮬레이션 요청 헤더 인코딩.
