---
sidebar_position: 10
title: "id — 고유 식별자"
description: "UUID, ULID, NanoID 및 Snowflake입니다. 언어의 기본 원시 타입이 아니며, 클록을 읽고 엔트로피를 추출합니다."
status: partial
locale: "ko"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/ko/docs/stdlib/id"
---

# `core.id` — 고유 식별자 {#core-id-unique-identifiers}

충돌하지 않아야 하는 식별자를 위한 생성기입니다.

이 모듈들은 표준 라이브러리의 링(ring) 법칙이 그 결과를 측정하기 전까지 `core/base/`에 있었습니다. `base`는 언어 자체의 어휘인 링 0이지만, 이 모듈들은 `core.time.system_time`(링 2)을 마운트합니다. `core.base.snowflake`는 마치 Snowflake ID가 `Maybe`나 `Result`와 나란히 놓이는 **언어의** 기본 원시 요소인 것처럼 주장하고 있었던 셈입니다. 실제로는 그렇지 않습니다 — 타임스탬프, 머신 ID, 시퀀스 번호의 조합일 뿐입니다.

| 모듈 | 형식 |
|---|---|
| `core.id.uuid` | RFC 9562 UUID |
| `core.id.ulid` | 사전순 정렬 가능, 타임스탬프 접두사 포함 (Crockford base32) |
| `core.id.nanoid` | 짧고 URL에 안전하며 엔트로피만 사용 — 21자, 126비트 |
| `core.id.snowflake` | 64비트: 타임스탬프 + 머신 + 시퀀스 |

## NanoID 알파벳 {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)`는 최대 256개의 심볼을 포함하는 UTF-8 바이트 슬라이스를 받습니다. 샘플링되는 각 심볼은 하나의 완전한 유니코드 스칼라입니다. 알파벳이 `é`이고 요청된 길이가 4이면 결과는 `éééé`가 됩니다. 잘못된 형식의 알파벳이나 크기를 초과한 알파벳은 생성기가 엔트로피를 요청하기 전에 패닉을 일으킵니다. 빈 알파벳이나 0 이하의 요청 길이는 빈 텍스트를 반환합니다.

## ULID 텍스트 형식 {#ulid-text-format}

`Ulid.parse`와 `parse`는 동일한 26자리 Crockford Base32 숫자를 읽습니다. 둘 다 소문자 입력과 1에 대한 별칭 I, L 그리고 0에 대한 별칭 O를 허용합니다. 첫 번째 자리는 반드시 0에서 7 사이로 디코딩되어야 합니다. 더 큰 값은 `UlidError.Overflow`를 반환합니다. 포매터는 타임스탬프 뒤에 10바이트의 모든 엔트로피 바이트를 네트워크 바이트 순서로 붙여 대문자 숫자로 출력합니다. [ULID 명세](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## UUID 순서 비교 {#uuid-ordering}

`Uuid`는 `Clone`, `Eq`, `Ord`를 구현합니다. 비교는 네트워크 바이트 순서의 16바이트를 사전순으로 검사합니다. 예를 들어 `7fffffff-ffff-ffff-ffff-ffffffffffff`는 `80000000-0000-0000-0000-000000000000`보다 앞에 정렬됩니다. UUID가 MySQL GTID 집합에서 소스를 식별할 때도 동일한 순서가 적용됩니다.

## Snowflake 디코딩 {#snowflake-decoding}

`parse(id, epoch_ms)`는 64비트 Snowflake 식별자를 필드가 비공개로 선언된 `SnowflakeParts` 값으로 디코딩합니다. 호출자는 공개 읽기 전용 접근자인 `parts.timestamp_ms()`, `parts.worker_id()`, `parts.sequence()`를 통해 디코딩된 구성 요소를 조회합니다. 직접 필드 읽기 또는 변경은 가시성 검사(`E202`)에 실패합니다. `SnowflakeParts`는 `PartialEq`, `Eq`, `Debug`를 구현합니다.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## 식별자는 비밀 값이 아닙니다 {#an-identifier-is-not-a-secret}

네 가지 모두 [`core.random.secure`](/ko/docs/stdlib/random)에서 값을 가져오므로 엔트로피는 견고합니다. 하지만 이는 형식의 속성이 아니라 **생성기**의 속성입니다. `ulid`와 `snowflake`는 설계상 타임스탬프를 내장하므로 이를 보유한 누구에게나 생성 시각을 드러냅니다. 관찰자가 연관성을 파악할 수 없는 값이 필요하다면 구조가 없는 `nanoid`를 사용하거나 바이트를 직접 생성하십시오.

이 중 어느 것도 해시가 아닙니다. 콘텐츠 주소 지정에는 [`core.hash.crypto`](/ko/docs/stdlib/hash)를, 키 기반 태그에는 [`core.mac`](/ko/docs/stdlib/mac)을 참조하십시오.

## 모듈별 상태 {#per-module-status}

| 파일 | 상태 | 세부 정보 |
|---|---|---|
| `uuid.vr`            | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse`와 `Uuid.from_bytes`가 안정적입니다. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` 및 `generate()`는 시스템 클록과 10바이트의 운영체제 엔트로피를 읽습니다. 엔트로피 실패 시 생성이 중단됩니다. 인터프리터는 생성, 포맷팅, 파싱 및 구성 요소로부터의 명시적 생성을 지원합니다. `Ulid.from_parts`의 고정 배열 인자를 네이티브로 컴파일하려면 해당 인자 저장소 지원이 필요합니다. [ULID 적합성 테스트](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID 테스트](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid)는 기본 URL 안전 알파벳과 길이를 다룹니다. 사용자 지정 생성기는 UTF-8 알파벳을 검사하고 출력 위치마다 한 문자를 샘플링합니다. |
| `snowflake.vr`       | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — 단위, 속성, 통합 및 회귀 스위트가 인터프리터와 네이티브 AOT 양쪽에서 통과합니다. 다루는 동작에는 `Snowflake.new` 검증, 레이아웃 상수, `SnowflakeError` 배리언트와 동등성, 파싱 후 재구성 항등성, `SnowflakeParts` 읽기 전용 접근자 및 동등성이 포함됩니다. |
