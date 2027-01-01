---
sidebar_position: 4
title: "HTTP 우선순위 (RFC 9218)"
description: "타입이 지정된 H3Priority 값, 구조화 헤더(Structured-Header) Priority 파싱, PRIORITY_UPDATE 프레임 및 스케줄러 순서 지정입니다."
status: partial
status_detail: "core.net.h3.priority의 RFC 9218 우선순위 파싱, 인코딩 및 PRIORITY_UPDATE 타입은 core-tests/net/h3/priority에서 부분적인 인터프리터 적합성 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/ko/docs/stdlib/net/http3/priority"
---

# HTTP 우선순위 — RFC 9218 {#http-priority-rfc-9218}

RFC 9218은 더 이상 사용되지 않는 HTTP/2 의존성 트리를 대체하는 버전 간 공용 HTTP 우선순위 지정 체계를 정의합니다. `core.net.h3.priority`는 와이어 파서, 인코더, 타입 지정 `H3Priority` 모델 및 `PRIORITY_UPDATE` 프레임 자료구조를 제공합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // 구조화 필드 Priority 헤더를 파싱하고 RFC 기본값(u=3, i=false)과 비교합니다.
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // 정식 와이어 인코딩은 손실 없이 왕복 변환됩니다.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // 범위를 벗어난 긴급도는 MAX_URGENCY(7)로 고정되며, PRIORITY_UPDATE는 헤더 바이트를 내장합니다.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY`는 `3_u8`이고 `MAX_URGENCY`는 `7_u8`입니다.

- `H3Priority.default()`는 긴급도 `3_u8`, 증분 전달 `false`를 반환합니다.
- `H3Priority.new(urgency: UInt8, incremental: Bool)`은 `urgency > 7_u8`을 `7_u8`로 고정합니다(`0_u8`이 가장 높은 긴급도이고 `7_u8`이 백그라운드입니다).
- `p.urgency() -> UInt8`과 `p.is_incremental() -> Bool`은 비공개 필드를 읽습니다.
- `p.beats(&other) -> Bool`은 스케줄러 선호 순서를 정의합니다: 더 낮은 긴급도 숫자가 우선하며, 긴급도가 같을 때는 비증분(`false`)이 증분(`true`)보다 우선합니다.

### API 요약 {#api-summary}

| 심볼 | 시그니처 / 역할 | 동작 |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | RFC 9218 기본 긴급도 `3_u8`, `incremental = false`를 반환합니다. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | `7_u8`(`MAX_URGENCY`)을 초과하는 긴급도를 `7_u8`로 고정합니다. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | 비공개 우선순위 필드에 대한 읽기 전용 접근자입니다. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | 엄격한 스케줄러 선호 순서(`u`가 낮은 것이 먼저, 같으면 비증분이 우선). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | RFC 9218 구조화 필드 딕셔너리(`u=0..7`, `i`, `i=?0/?1`)를 파싱합니다. |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | 정식 `Priority` 헤더 값 바이트(`u=<d>`, 증분일 때 `, i` 추가)를 인코딩합니다. |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | 요청 스트림 또는 푸시 ID를 대상으로 하는 `PRIORITY_UPDATE` 페이로드를 생성합니다. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | 포함된 `field_value`를 다시 `H3Priority`로 디코딩합니다. |

## `Priority` 헤더 (§4) {#priority-header-4}

와이어 헤더는 구조화 필드(Structured Field) 딕셔너리입니다:

```text
priority: u=3, i
priority: u=0               // 최고 긴급도, 비증분
priority: u=6, i=?0         // 명시적 비증분
```

헤더 값을 왕복 변환하려면 `parse_header`와 `encode_header`를 사용하십시오([빠른 시작](#quick-start) 참조).

### 파싱 규칙 (`parse_header`) {#parsing-rules-parseheader}

- 생략된 `u` 또는 `i` 키는 기본값으로 `urgency = 3_u8`, `incremental = false`를 사용합니다.
- `0..=7` 범위를 벗어난 한 자리 긴급도 값(`u=8`, `u=9`)은 `PriorityParseError.UrgencyOutOfRange(Int)`를 반환합니다.
- 간결한 RFC 9218 부분집합(`u=<digit>`, `i`, `i=?1`, `i=?0`, 쉼표/공백 구분자)을 지원하며, 알 수 없는 키나 잘못된 형식의 토큰은 `PriorityParseError.Malformed`를 반환합니다.
- Weft의 `core.net.weft.h3_priority`는 `PrioritySlot.from_header_value(bytes)`와 함께 자유 함수 `extract(&req)`를 노출하며, 헤더가 없거나 파싱에 실패할 때마다 `PrioritySlot.default()`로 폴백하고 `is_explicit()`, `into_h3_priority()`, `before(&other)`를 제공합니다.

## `PRIORITY_UPDATE` 프레임 (§7) {#priorityupdate-frame-7}

클라이언트와 서버는 RFC 9218 확장 프레임 타입 `0xF0700`(요청 스트림)과 `0xF0701`(푸시 ID)을 통해 제어 스트림에서 활성 스트림이나 푸시의 우선순위를 재지정할 수 있습니다:

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3에는 RFC 7540 의존성 트리가 없으므로 `core.net.h3.frame`은 HTTP/2의 `SETTINGS_NO_RFC7540_PRIORITIES`(`0x09`)에 대한 전용 상수를 예약하지 않으며, 피어가 보낸 `0x09` 항목은 `H3Settings` 내부에 보존됩니다(`to_entries(&self)`로 관찰할 수 있으며, 기반 `extras` 필드는 비공개입니다).

## 스케줄러 통합 {#scheduler-integration}

`core.net.h3.priority`는 자체적으로 송신 큐 재정렬을 수행하지 않고 우선순위 신호를 모델링하고 파싱합니다. `core.net.h3.server`와 `core.net.h3.client`는 현재 완료 순서대로 응답을 방출하며, 스케줄러와 Weft 미들웨어는 `H3Priority.beats(&other)` 또는 `PrioritySlot.before(&other)`를 명시적으로 사용합니다:

1. 긴급도 숫자가 낮은 스트림을 먼저 전송합니다.
2. 같은 긴급도 내에서는 비증분 스트림을 증분 스트림보다 먼저 전송합니다.
3. 긴급도와 증분 플래그가 모두 같은 경우의 동률 처리는 호출자의 스케줄러 정책(예: 라운드 로빈)으로 결정합니다.

## 함께 보기 {#see-also}

- [`core.net.h3` 개요](/ko/docs/stdlib/net/http3/) — 모듈 구성 및 적합성 상태.
- [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames) — 제어 스트림 확장 프레임.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — `core.net.weft.h3_priority.PrioritySlot` 통합.
