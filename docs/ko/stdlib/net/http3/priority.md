---
sidebar_position: 4
title: "HTTP 우선순위 (RFC 9218)"
description: "구조화 헤더(Structured-header) Priority 값, PRIORITY_UPDATE 프레임 및 스케줄러 통합."
locale: "ko"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/ko/docs/stdlib/net/http3/priority"
---

# HTTP 우선순위 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218은 HTTP/2 스트림 의존성 트리를 대체하는 작고 버전 비의존적인 우선순위 체계를 정의합니다. 동일한 체계가 HTTP/2(RFC 9113 §5.3.2)와 HTTP/3(`core.net.h3.priority`)에 모두 적용됩니다.

## 타입이 지정된 우선순위 {#typed-priority}

`DEFAULT_URGENCY`는 `3_u8`이고 `MAX_URGENCY`는 `7_u8`입니다. `H3Priority.default()`는 긴급도 `3_u8`에 증분 전달이 비활성화(`false`)된 상태를 반환합니다. `H3Priority.new(urgency, incremental)`은 `7_u8`을 초과하는 긴급도를 `7_u8`로 제한(clamp)하며, `0_u8`이 가장 높은 우선순위이고 `7_u8`은 백그라운드 트래픽용입니다. 값을 읽으려면 `urgency()`와 `is_incremental()`을 사용하고, 두 우선순위를 비교하려면 `beats(&other)`를 사용하십시오(더 낮은 긴급도 값이 우선하며, 동률인 경우 비증분 트래픽이 우선합니다).

## Priority 헤더 (§4) {#priority-header-4}

와이어 형식은 요청 또는 응답 헤더에 송출되는 구조화 필드 딕셔너리(Structured Field dictionary)입니다.

```
priority: u=3, i
priority: u=0               ← 최고 긴급도, 비증분
priority: u=6, i=?0         ← 명시적 "증분 아님"
```

파서 및 인코더:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // 인코딩된 헤더 바이트
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

`core.net.h3.priority.parse_header`의 파싱 규칙:

- 누락된 `u` 또는 `i` 키는 RFC 9218 기본값(`urgency = 3_u8`, `incremental = false`)으로 대체됩니다.
- `0..=7` 범위를 벗어난 한 자리 긴급도 값(`u=8`, `u=9`)은 `PriorityParseError.UrgencyOutOfRange(Int)`를 반환합니다.
- 파서는 최소 RFC 9218 부분집합(`u=<digit>`, `i`, `i=?1`, `i=?0` 및 공백으로 구분된 쉼표)을 구현하며, 알 수 없는 딕셔너리 키나 잘못된 형식의 토큰은 `PriorityParseError.Malformed`를 반환합니다.
- Weft의 `core.net.weft.h3_priority.PrioritySlot`(`extract(&req)` / `PrioritySlot.from_header_value(bytes)`)은 헤더가 없거나 `parse_header`가 실패할 때마다 `PrioritySlot.default()`로 폴백합니다. 파싱된 헤더가 사용되었는지 확인하려면 `is_explicit()`를, `H3Priority`를 얻으려면 `into_h3_priority()`를, 슬롯을 비교하려면 `before(&other)`를 사용하십시오.

[`priority_rfc9218`](#references)를 참조하십시오.

## PRIORITY_UPDATE 프레임 (§7) {#priorityupdate-frame-7}

클라이언트와 서버는 제어 스트림 프레임을 통해 진행 중인 스트림이나 푸시의 우선순위를 언제든지 갱신할 수 있습니다.

```
PRIORITY_UPDATE (요청 스트림) — 프레임 타입 0xF0700
PRIORITY_UPDATE (푸시 ID)     — 프레임 타입 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id 또는 push_id
    Priority Field Value (..)       ← 구조화 헤더 바이트
}
```

프레임 타입은 지원하지 않는 피어가 무시할 수 있는 확장 프레임임을 알리는 4바이트 QUIC 가변 길이 정수입니다(RFC 9114 §7.2.8).

`core.net.h3.priority`의 타입 및 상수:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // 원시 Priority 필드 값 바이트
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## SETTINGS 상호작용 {#settings-interaction}

RFC 9218 §5.1은 HTTP/2 피어가 기존의 RFC 7540 스트림 의존성 트리가 RFC 9218을 위해 비활성화되었음을 알리기 위해 `SETTINGS_NO_RFC7540_PRIORITIES`(`0x09`, 값 `1`)를 정의합니다. HTTP/3에는 RFC 7540 스트림 의존성 트리가 없으므로 `core.net.h3.frame`은 `0x09`에 대한 전용 상수를 정의하지 않으며, 피어가 광고한 `0x09` 항목은 `H3Settings.extras`를 통해 그대로 전달됩니다.

## 스케줄러 통합 {#scheduler-integration}

`core.net.h3.priority`는 와이어 코덱이자 우선순위 모델이며, 자체적으로 송신 큐 스케줄링을 수행하지는 않습니다. 순서는 `H3Priority.beats(&other)`로 표현되며(Weft 핸들러용으로는 `PrioritySlot.before(&other)`로 래핑됨), 규칙은 다음과 같습니다.

```
1. 긴급도 값이 낮은 항목이 먼저 전송됩니다.
2. 같은 긴급도 내에서는 비증분 항목이 증분 항목보다 먼저 전송됩니다.
3. 긴급도와 증분 플래그가 모두 동일한 경우의 동률 처리는 스케줄러(예: 라운드 로빈)에 맡깁니다.
```

현재 `core.net.h3.server`와 `core.net.h3.client`는 완료 순서대로 응답을 송출하며 `H3Priority`에 따라 아웃바운드 스트림 순서를 자동으로 재정렬하지 않습니다. 스케줄러와 Weft 계층은 `H3Priority` / `PrioritySlot`을 명시적으로 사용합니다.

## 참고 자료 {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
