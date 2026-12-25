---
sidebar_position: 5
title: "HTTP/3 서버 푸시 (RFC 9114 §4.6 + §7.2.5)"
description: "PUSH_PROMISE 생성, push_id 생명주기, MAX_PUSH_ID 예산 및 CANCEL_PUSH."
locale: "ko"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/ko/docs/stdlib/net/http3/server-push"
---

# HTTP/3 서버 푸시 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

서버 푸시(Server push)를 사용하면 오리진(origin)이 클라이언트가 요청하기 전에
클라이언트에게 필요할 응답을 선제적으로 전송할 수 있습니다. HTTP/3은 서버 푸시의
범위를 명시적으로 제한합니다. 클라이언트는 `MAX_PUSH_ID` 상한을 알려 푸시를
활성화(opt in)하며, 서버는 기존 요청 스트림에서 `PUSH_PROMISE`로 푸시를 알리고,
전용 단방향 푸시 스트림을 통해 푸시된 응답을 전달합니다.

## 생명주기 {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← 예산 상한 증가
                        ◄──── PUSH_PROMISE(id,H)   ← 요청 스트림에서 알림
                        ◄──── push stream (id)   ← 단방향 스트림 열기 (타입 0x01)
                              [push_id][HEADERS][DATA...]
[optionally]
CANCEL_PUSH(id) ───────►                          ← 미완료 푸시 거부
                        ◄──── CANCEL_PUSH(id)    ← 서버 철회
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push`(`core.net.h3.*`에서 재내보내기됨)는 `PushEmitter`,
`PushReservation`, `PushError` 및 `PUSH_STREAM_TYPE`을 제공합니다.

`PushEmitter.new()`는 클라이언트 허용 없이 시작합니다. 허용을 받기 전에
`reserve(headers)`를 호출하면 `PushError.BudgetExhausted { requested, limit }`가
반환됩니다. `grant(0)`은 푸시 ID `0`에 대한 단일 예약을 허용하며, 더 높은 한도는
통지된 ID를 포함합니다(inclusive). 허용을 반복하거나 더 낮은 값을 전달하면
이미 수신된 가장 높은 한도가 유지됩니다.

`reserve(encoded_headers)`가 성공하면 `PushReservation`을 반환합니다:

- `id(&self) -> UInt64`는 할당된 푸시 ID를 반환합니다.
- `into_frame(self) -> H3Frame`은 `reserve`에 전달된 푸시 ID와 QPACK으로
  인코딩된 요청 헤더를 보유한 `H3Frame.PushPromiseFrame`을 반환합니다.

원래 요청 스트림에서 `PUSH_PROMISE`를 직렬화하려면 결과 프레임을
`core.net.h3.frame.encode_frame(&frame, &mut out)`에 전달하십시오:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

클라이언트가 푸시 ID를 취소하면 `mark_cancelled(push_id)`로 기록하고, 푸시
스트림을 열거나 쓰기 전에 `is_cancelled(push_id)`로 확인하십시오.
`mark_client_goneaway(max_push_id)`는 클라이언트의 `GOAWAY` 임계값을 기록하여,
이후 `max_push_id` 이상에서의 예약이 `PushError.ClientGoneAway`로 실패하도록 합니다.
또한 `PushError`는 통합 계층에서 취소 검사를 강제하는 호출자를 위해
`AlreadyCancelled(UInt64)`를 정의합니다.

`PushEmitter`는 서버 측 푸시 ID 예산, 취소 집합 및 `GOAWAY` 상한을 로컬에서
관리합니다. `H3Connection`은 제어 스트림에서 `CANCEL_PUSH` 및 `MAX_PUSH_ID`
프레임을 수락하며, 푸시 단방향 스트림을 종단 간(end-to-end)으로 열고 쓰는 작업은
호출자 또는 서버 통합 계층에서 구동합니다.

## PUSH_PROMISE 프레임 (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK 필드 섹션
}
```

푸시 스트림이 아닌 *요청 스트림*에서 방출됩니다. `Push ID`는 어느 단방향 푸시
스트림이 응답을 전달하는지 식별합니다. `Encoded Field Section`은 서버가
시뮬레이션하는 *요청* 헤더에 대한 QPACK 필드 섹션입니다.

## 푸시 단방향 스트림 본문 (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← 스트림 타입 = Push Stream
[varint push_id]                ← PUSH_PROMISE와 일치
[HEADERS frame]                 ← 응답 상태 + 응답 헤더
[DATA frame × N]                ← 응답 본문
[optional TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE`은 스트림 타입 바이트 `0x01_u8`을 정의합니다.
`core.net.h3.frame`은 단방향 스트림 접두사의 프레이밍 및 파싱을 위해
`STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`, `encode_stream_type` 및
`decode_stream_type`도 제공합니다.

## MAX_PUSH_ID 프레임 (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

클라이언트는 제어 스트림에서 `H3Frame.MaxPushIdFrame(id)`를 전송하여 상한을
높입니다. 서버는 통지된 최댓값 이하(해당 값 포함)의 푸시 ID를 사용할 수 있습니다.

## CANCEL_PUSH 프레임 (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

양쪽 피어 모두 `H3Frame.CancelPushFrame(push_id)`를 보낼 수 있습니다.
클라이언트는 미완료 프로미스를 거부하기 위해, 서버는 푸시 스트림을 열기 전에
프로미스를 철회하기 위해 전송합니다. 서버가 이미 스트림을 열었다면
`H3ErrorCode.H3_REQUEST_CANCELLED`(`0x010C`)로 스트림을 재설정(reset)합니다.

## 설정 {#configuration}

클라이언트는 `MAX_PUSH_ID`를 생략하여 서버 푸시를 비활성화 상태로 둘 수 있습니다.
서버는 `PushError.BudgetExhausted` 또는 `PushError.ClientGoneAway` 예약 오류를
무시하고 푸시 없이 원래 요청을 계속 처리할 수 있습니다.

## 참고 자료 {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID`
  및 `UniStreamType` 인코더
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — `PUSH_PROMISE` +
  `CANCEL_PUSH` + `MAX_PUSH_ID` 바이트 단위 정확한 KAT
