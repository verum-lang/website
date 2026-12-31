---
sidebar_position: 10
title: "id — 고유 식별자"
description: "UUID(v4 및 v7), ULID, NanoID 및 64비트 Snowflake 식별자 생성기, 파서 및 선택 가이드입니다."
status: partial
status_detail: "UUID, ULID, NanoID 및 Snowflake 파싱, 레이아웃, 프로토콜 구현(Eq/Ord/Clone/Display/Debug) 및 생성기 스위트는 core-tests/base/{uuid,ulid,nanoid,snowflake}와 모든 core-tests/id/{protocols,nanoid,snowflake,ulid,uuid} 스위트 전반에서 부분적인 인터프리터 커버리지를 갖추고 있으며, 네이티브 AOT 동등성은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/ko/docs/stdlib/id"
---

# `core.id` — 고유 식별자 {#core-id-unique-identifiers}

`core.id`는 **Ring 2 (data)**에서 네 가지 식별자 생성기를 제공합니다: RFC 9562 UUID(`uuid`), Crockford Base32 ULID(`ulid`), URL 안전 NanoID(`nanoid`), 그리고 64비트 Snowflake ID(`snowflake`)입니다.

`core.id`에는 **루트 재내보내기가 없습니다** — 항상 구체적인 하위 모듈(`core.id.uuid`, `core.id.ulid`, `core.id.nanoid`, 또는 `core.id.snowflake`)에서 마운트하십시오.

## 식별자 형식 선택하기 {#choosing-an-identifier-format}

| 모듈 | 크기 | 정식 텍스트 | 시간 순서 정렬 | 엔트로피 소스 | 조율(Coordination) | 적합한 용도 |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128비트 | 36자 (`8-4-4-4-12` 16진수) | 아니오 | OS CSPRNG (122비트) | 없음 | 생성 시각을 숨겨야 하는 시스템 간 상호운용성. |
| `core.id.uuid` (v7) | 128비트 | 36자 (`8-4-4-4-12` 16진수) | 예 (ms + 12비트 원자적 카운터) | OS CSPRNG (62비트) | 없음 | 관계형 데이터베이스 기본 키(B-트리 지역성) 및 RFC 9562 상호운용성. |
| `core.id.ulid` | 128비트 | 26자 (Crockford Base32) | 예 (48비트 ms) | OS CSPRNG (80비트) | 없음 | 콤팩트하고 URL에 안전하며 복사/붙여넣기에 친화적인 시간 정렬 키. |
| `core.id.nanoid` | 설정 가능 (기본 ~126비트) | 21자 (`A-Za-z0-9_-` 기본값) | 아니오 | OS CSPRNG (기각 샘플링) | 없음 | 짧은 URL 슬러그, 공개 리소스 토큰, 사용자 정의 알파벳. |
| `core.id.snowflake` | 64비트 | 부호 없는 64비트 정수 | 예 (41비트 ms + 12비트 시퀀스) | **없음** (시계 + 워커 + 시퀀스) | 노드별 고유 `worker_id` (`0..=1023`) | 샤딩된 플릿에서의 콤팩트한 8바이트 정수 기본 키 및 파티션 키. |

## 빠른 시작 {#quick-start}

단조 증가하는 RFC 9562 UUIDv7 식별자를 생성하고 정식 텍스트 표현을 왕복 변환하는 한편, 결정론적 Crockford Base32 ULID를 함께 사용합니다:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — RFC 9562 UUID {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid`는 128비트 UUID를 생성, 포맷, 파싱 및 정렬합니다. `Uuid`는 두 개의 64비트 절반을 비공개로 저장하며 `Clone`, `PartialEq`, `Eq`, `Ord`(16개의 빅 엔디언 네트워크 순서 바이트에 걸친 사전순 정렬), `Display`(정식 소문자 `8-4-4-4-12` 16진수) 및 `Debug`를 구현합니다.

- **버전 4 (`Uuid.new_v4` / `v4`):** 122비트의 OS CSPRNG 엔트로피와 RFC 9562 버전(`0b0100`) 및 배리언트(`0b10`) 비트.
- **버전 7 (`Uuid.new_v7` / `v7`):** 48비트 Unix 밀리초 타임스탬프(`SystemTime.now()` 출처), 4비트 버전(`0b0111`), **12비트 프로세스 전역 원자적 단조 카운터**(`rand_a`, RFC 9562 §6.2 Method 1 준수), 2비트 배리언트(`0b10`), 그리고 62개의 CSPRNG 난수 비트(`rand_b`). 같은 밀리초 내에 발행된 ID는 발행 순서를 보존합니다. 시스템 시계가 과거로 되돌아가면 저장된 밀리초를 유지한 채 시계가 따라잡을 때까지 카운터를 증가시킵니다. 한 밀리초 내에 4,096개를 초과하는 v7 ID를 요청하면 `rand_b` 비트를 소모하지 않고 시계를 다시 읽어 다음 밀리초까지 대기합니다.

### UUID API 레퍼런스 {#uuid-api-reference}

| 항목 | 시그니처 | 설명 |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | `core.sys.common.random_bytes`를 사용해 무작위 v4 UUID를 생성합니다. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | 시간 순서로 정렬되며 밀리초 내에서도 단조 증가하는 v7 UUID를 생성합니다. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | 모두 0인 nil UUID(`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9)를 반환합니다. |
| `Uuid.max` / `max` | `fn max() -> Uuid` | 모두 1인 max UUID(`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10)를 반환합니다. |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | 128비트가 모두 0(`nil`)인지 또는 모두 1(`max`)인지 확인합니다. |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | 16개의 빅 엔디언 바이트로부터 생성합니다. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | 정식 36자 대시 포함 16진수(대/소문자 무관)를 파싱합니다. 바이트 오프셋 8, 13, 18, 23에 `-`가 있어야 합니다. |
| `Uuid.version` | `fn version(&self) -> Int` | 4비트 버전 니블(nibble)을 추출합니다(`0..=15`; v4는 `4`, v7은 `7`). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 16개의 빅 엔디언 바이트로 직렬화합니다. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | 대시가 포함된 정식 소문자 `8-4-4-4-12` 16진수로 포맷합니다. |
| `UuidError` | `{ position: Int, message: Text }` (비공개 필드) | `Display`, `Debug`, `PartialEq`, `Eq`를 구현하는 파싱 오류. |

### UUID 예제 {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // 사전순 바이트 정렬: 0x7f...는 0x80...보다 앞에 정렬됩니다
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — Crockford Base32 ULID {#core-id-ulid-crockford-base32-ulids}

ULID는 48비트 Unix 밀리초 타임스탬프 뒤에 80비트의 OS CSPRNG 난수를 128비트로 패킹하여 26자의 대문자 Crockford Base32 문자(`I`, `L`, `O`, `U`를 제외한 `0-9`, `A-Z`)로 렌더링합니다.

`Ulid.parse`와 `parse`는 대소문자를 구분하지 않는 Crockford Base32 입력을 받으며 별칭 `I`/`L`을 `1`로, `O`를 `0`으로 매핑합니다. 첫 번째 자리는 `0..=7`로 디코딩되어야 하며, `8..=31` 값은 128비트를 초과하므로 [ULID 명세](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)에 따라 `UlidError.Overflow`를 반환합니다.

### ULID API 레퍼런스 {#ulid-api-reference}

| 항목 | 시그니처 | 설명 |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | 정식 32바이트 Crockford Base32 알파벳. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | `SystemTime.now()`와 10바이트 OS CSPRNG 바이트로 새 ULID를 생성합니다. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | 26자 Crockford Base32 문자열을 디코딩합니다. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | 명시적 48비트 타임스탬프와 10바이트 난수 페이로드로 생성합니다. `timestamp_ms > 0xFFFFFFFFFFFF_u64`이면 패닉합니다. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | `rand_seed`의 8개 리틀 엔디언 바이트를 처음 8개 난수 바이트에 배치하는 결정론적 테스트 생성자(마지막 2바이트는 0). |
| `from_parts` *(자유 함수)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | `Ulid.from_parts_seeded`의 자유 함수 별칭(음수 입력을 `0_u64`로 고정). |
| `Ulid.nil` | `fn nil() -> Ulid` | 모두 0인 nil ULID(`00000000000000000000000000`)를 반환합니다. |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | 128비트가 모두 0인 경우에만 `true`를 반환합니다. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | 16개의 빅 엔디언 바이트(6바이트 타임스탬프 + 10바이트 난수)로부터 생성합니다. |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 16개의 빅 엔디언 바이트로 직렬화합니다. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | 48비트 Unix 밀리초 타임스탬프를 추출합니다. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | 26자의 대문자 Crockford Base32 문자로 포맷합니다(`Display`에서도 사용됨). |
| `UlidError` | `InvalidLength(Int)` 또는 `InvalidCharacter(Byte)` 또는 `Overflow` | `Display`, `Debug`, `PartialEq`, `Eq`를 구현하는 파싱 오류. |

`Ulid`는 `Clone`, `PartialEq`, `Eq`, `Ord`(Crockford Base32와 일치하는 128비트 빅 엔디언 사전순), `Display` 및 `Debug`를 구현합니다.

:::caution{title="Ulid.from_parts 대 자유 함수 from_parts"}
정적 메서드 `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])`는 명시적인 10바이트 난수 배열을 받는 반면, 자유 함수 `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)`는 `Ulid.from_parts_seeded`로 위임합니다.
:::

### ULID 예제 {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // 시드 자유 함수를 통한 결정론적 테스트 픽스처:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — 콤팩트 URL 안전 ID {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid`는 OS CSPRNG 바이트(`core.sys.common.random_bytes`)에 대한 편향 없는 2의 거듭제곱 비트마스크 기각 샘플링(rejection sampling)을 사용하여 짧은 난수 문자열을 생성합니다. 기본 21자 URL 안전 알파벳(`A-Z`, `a-z`, `0-9`, `_`, `-`)은 126비트의 엔트로피를 제공합니다.

### NanoID API 레퍼런스 {#nanoid-api-reference}

| 항목 | 시그니처 | 설명 |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | 기본 길이 (64개 심볼에 대해 21자 = 126비트). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | 기본 URL 안전 알파벳 (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | `NANOID_ALPHABET`에 대한 참조 별칭. |
| `generate` | `fn generate() -> Text` | 21자 URL 안전 ID를 생성합니다. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | `n`자 URL 안전 ID를 생성합니다. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | 최대 256개 스칼라(원시 바이트 최대 1024바이트)의 UTF-8 `alphabet`에서 `n`개의 유니코드 스칼라를 균등하게 샘플링합니다. |

**알파벳 검증 규칙:**

- 빈 `alphabet` 또는 `n <= 0`이면 엔트로피를 요청하지 않고 빈 `Text`를 반환합니다.
- 잘못된 UTF-8, `1024`를 초과하는 원시 바이트 길이, 또는 `256`개를 초과하는 유니코드 스칼라는 엔트로피를 요청하기 전에 패닉을 일으킵니다.
- 샘플링되는 각 위치는 하나의 완전한 유니코드 스칼라를 방출합니다. 예를 들어 `generate_with_alphabet("é".as_bytes(), 4)`는 `"éééé"`를 반환합니다.

### NanoID 예제 {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — 64비트 시간 순서 ID {#core-id-snowflake-64-bit-time-ordered-ids}

Snowflake ID는 **무작위 엔트로피 없이** 세 개의 부호 없는 필드를 양의 64비트 정수에 패킹합니다:

```text
bit 63      : 0 (부호 있는 Int64로 읽을 때 항상 음이 아님)
bits 62..22 : 설정된 epoch_ms 이후 41비트 밀리초 오프셋 (~69.7년)
bits 21..12 : 10비트 worker_id (0..=1023)
bits 11..0  : 12비트 밀리초당 시퀀스 (0..=4095)
```

시스템 시계가 과거로 이동하면(`now_ms < last_ts_ms`), `next_id`는 비단조 ID를 방출하는 대신 `SnowflakeError.ClockRegressed(delta_ms)`를 반환합니다. 시스템 시계가 설정된 에포크보다 앞선 경우(`now_ms < epoch_ms`), `next_id`는 `SnowflakeError.ClockBeforeEpoch(delta_ms)`를 반환합니다. 한 밀리초 내의 4,096개 시퀀스 슬롯이 모두 소진되면 `next_id`는 다음 밀리초 틱까지 바쁜 대기(busy-spin)를 수행합니다.

### Snowflake API 레퍼런스 {#snowflake-api-reference}

| 항목 | 시그니처 / 값 | 설명 |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | 워커 ID 및 시퀀스 필드의 비트 너비. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | 워커 ID 및 밀리초당 시퀀스의 포함 상한. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | 64비트 ID 내 비트 시프트 오프셋. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | 기본 Twitter 에포크 (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | 사용자 지정 에포크로 생성기를 구성합니다. `worker_id > 1023`이면 거부합니다. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | `DEFAULT_EPOCH_MS`를 사용하여 생성합니다. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | 다음 엄격히 증가하는 64비트 ID를 방출합니다. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | 생성기에 바인딩된 워커 ID 또는 에포크를 읽습니다. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | 64비트 ID를 타임스탬프, 워커 ID 및 시퀀스로 분해합니다. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | 읽기 전용 디코딩 뷰(비공개 필드; `PartialEq`, `Eq`, `Debug` 구현). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` 또는 `ClockRegressed(UInt64)` 또는 `ClockBeforeEpoch(UInt64)` | `Display`, `Debug`, `PartialEq`, `Eq`를 구현하는 오류 타입. |

### Snowflake 예제 {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## 보안 경계: 식별자는 비밀이 아닙니다 {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="엔트로피 소스 및 정보 유출"}
- `uuid`, `ulid` 및 `nanoid`는 `core.sys.common.random_bytes`를 통해 OS CSPRNG에서 무작위 바이트를 직접 가져오며, 커널 엔트로피를 사용할 수 없는 경우 엔트로피가 0인 식별자를 방출하는 대신 **패닉**을 일으킵니다.
- `snowflake`는 **무작위 엔트로피를 전혀 사용하지 않습니다** — 출력은 전적으로 벽시계 시간, 워커 ID 및 시퀀스 번호에 의해 결정됩니다.
- `uuid` v7, `ulid` 및 `snowflake`는 설계상 생성 타임스탬프를 포함하므로 이를 보유한 누구나 발급 시각을 읽을 수 있습니다(`snowflake`의 경우 워커 토폴로지와 발급 속도까지 추론할 수 있음).
- 어떤 `core.id` 형식도 암호화 키, MAC 또는 비밀번호 재설정 비밀로 사용하지 마십시오. 비밀 자료에는 [`core.random.secure`](/ko/docs/stdlib/random)를, 내용 주소 지정에는 [`core.hash`](/ko/docs/stdlib/hash)를, 인증된 태그에는 [`core.mac`](/ko/docs/stdlib/mac)을 사용하십시오.
:::

## 모듈별 상태 {#per-module-status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) 및 [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, 정렬 및 v4/v7 생성이 인터프리터에서 다루어집니다. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) 및 [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — 인터프리터는 생성, 포맷, 파싱, `nil`/`from_bytes`/`to_bytes` 및 `Clone`/`Eq`/`Ord`/`Display`/`Debug`를 다루며, 고정 배열 인자에 대한 네이티브 AOT 동등성은 계속 추적 중입니다. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — 기본 URL 안전 알파벳, 사용자 정의 길이 및 UTF-8 알파벳 검증을 다룹니다. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — 단위, 속성, 통합 및 회귀 스위트가 `Snowflake.new` 검증, 레이아웃 상수, `SnowflakeError`, parse/build 항등성 및 `SnowflakeParts` 접근자를 다룹니다. |

## 함께 보기 {#see-also}

- [`core.random`](/ko/docs/stdlib/random) — OS CSPRNG 바이트(`secure`) 대 재현 가능한 PRNG(`deterministic`).
- [`core.hash`](/ko/docs/stdlib/hash) — 내용 주소 지정을 위한 암호화 해싱 및 고속 해싱.
- [`core.mac`](/ko/docs/stdlib/mac) — 키 기반 메시지 인증 코드.
- [`core.time`](/ko/docs/stdlib/time) — 벽시계 `SystemTime` 및 단조 `Instant`.
