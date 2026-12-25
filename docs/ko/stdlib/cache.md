---
sidebar_position: 7
title: "캐시 (cache)"
description: "추상 캐시 하위 시스템 — CacheBackend 프로토콜, 값 및 오류 모델, 타입 지정 헬퍼, Redis 어댑터를 다룹니다."
status: regression-only
locale: "ko"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/ko/docs/stdlib/cache"
---

# `core.cache` — 추상 캐시 하위 시스템 {#core-cache-abstract-cache-subsystem}

`core.cache`는 백엔드에 비종속적인 캐시 인터페이스를 제공합니다. 소비자는 `CacheBackend` 프로토콜을 기준으로 프로그래밍하고 생성 시점에 구체 어댑터(현재는 `core.redis` 위의 `RedisCacheAdapter`)를 선택합니다.

이를 통해 캐시하는 *대상*(프로토콜 표면)과 데이터가 존재하는 *위치*(백엔드 구현)를 분리하여 호출자 코드가 특정 저장소로부터 독립적으로 유지될 수 있습니다.

## 구조 {#layout}

| 파일 | 내용 |
|---|---|
| `mod.vr` | 공개 재내보내기 (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, 타입 지정 헬퍼) |
| `types.vr` | `CacheBackend` 프로토콜, 값/TTL/오류 모델 및 제네릭 헬퍼 함수 |
| `adapters/mod.vr` | 어댑터 모듈 통합 |
| `adapters/redis.vr` | `core.redis` 기반의 `RedisCacheAdapter` |

합성 규율: 어댑터는 프로토콜 수준의 관심사를 재구현하지 않습니다. 어댑터는 기저의 범용 하위 시스템(예: Redis의 경우 `core.redis`)에 위임하고 `CacheBackend` 형태의 표면만 노출합니다. 추가 백엔드는 호출자 변경 없이 `core/cache/adapters/<name>.vr` 아래에 배치합니다.

## 값 모델 {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // 원시 바이트 페이로드
    | TextValue(Text)                // UTF-8 문자열 (일반적으로 JSON)
    | Counter(Int)                   // 단조 카운터 — INCR/DECR 원자적 연산
    | StringSet(List<Text>);         // 문자열 집합 (태깅 / 무효화 그룹)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // 만료 없음
    | Seconds(Int { >= 1 })          // N초 후 만료
    | Millis(Int { >= 1 });          // 밀리초 단위 정밀도

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache`는 세 가지 값/TTL 검사 헬퍼도 내보냅니다.

- `cache_value_kind(&CacheValue) -> Text` — `"Bytes"`, `"TextValue"`, `"Counter"` 또는 `"StringSet"`을 반환합니다.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — `Persistent`에 대해 `Maybe.None`을 반환하고, `Millis`는 `(ms + 999) / 1000`을 통해 정수 초 단위로 올림합니다.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — `Persistent`에 대해 `Maybe.None`을, 그 외에는 밀리초 기간을 반환합니다.

백엔드 충실도 참고 사항: `RedisCacheAdapter`에서 `set`은 `Bytes`, `TextValue`(UTF-8) 및 `Counter`(10진수 텍스트)를 Redis 문자열 값으로 인코딩하며, `get` / `mget`은 저장된 값을 `CacheValue.Bytes`로 반환합니다. `CacheValue.StringSet`을 `RedisCacheAdapter.set` 또는 `set_if_absent`에 전달하면 `CacheError.Encoding`을 반환하므로 Redis 집합에는 `core.redis.commands.sadd`를 직접 사용하십시오.

## 오류 모델 {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // 키가 없거나 만료됨
    | Network(Text)                                          // 백엔드 도달 가능성 문제
    | Encoding(Text)                                         // 직렬화 / 역직렬화
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // 값이 백엔드 제한을 초과함
    | InvalidKey(Text)                                       // 키가 백엔드 제약을 위반함
    | Backend(Text);                                         // 일반 백엔드별 실패
```

백엔드는 `CacheError.TypeMismatch`의 공개 `expected` 및 `found` 필드에 요청된 타입과 저장된 타입을 보고합니다. `RedisCacheAdapter`는 두 필드를 모두 보존하여 `RedisError.TypeMismatch`를 변환하고, `NotFound` 및 `Network`를 직접 매핑하며, `Auth`, `InvalidReply`, `RedirectLoop` 및 `Backend` 실패를 `CacheError.Backend`로 감쌉니다.

`Display`와 `Debug`는 로깅을 위해 각 배리언트를 포매팅합니다.

## CacheBackend 프로토콜 {#cachebackend-protocol}

모든 구체 백엔드는 다음 여덟 가지 `async` 기본 연산을 구현합니다.

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| 기본 연산 | 용도 |
|---|---|
| `get(&self, key)` | 키로 값을 조회합니다. 없거나 만료된 경우 `Maybe.None`입니다. |
| `set(&self, key, value, ttl)` | TTL과 함께 값을 저장하며 기존 항목을 대체합니다. |
| `set_if_absent(&self, key, value, ttl)` | 키가 없을 때만 저장하며 저장된 경우 `true`를 반환합니다. |
| `delete(&self, key)` | 키를 삭제하고 제거된 키의 개수(`0` 또는 `1`)를 반환합니다. |
| `mget(&self, keys)` | 여러 키를 조회하고 요청 순서대로 키당 하나의 항목을 반환합니다. |
| `incr_by(&self, key, delta)` | 원자적 카운터 증가입니다. 키가 없으면 `0`에서 시작해 생성합니다. |
| `expire(&self, key, ttl)` | TTL을 갱신합니다(`Persistent`는 만료를 제거). 키가 없으면 `false`입니다. |
| `ping(&self)` | 상태 확인 왕복 검사입니다. |

고수준 연산은 프로토콜 기본 메서드가 아닌 `core.cache`의 독립형 제네릭 `async` 함수로 제공됩니다.

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (값이 존재할 때 `get` 수행 후 `delete` 실행)

`RedisCacheAdapter`(`core.cache.adapters.redis`)는 `from_client(client: RedisClient)` 또는 `connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>`로 생성합니다. 유한 TTL이 요청될 때 `RedisCacheAdapter.set_if_absent`는 단일 `SET ... NX PX` 명령 대신 `set_nx`에 이어 `pexpire`를 호출합니다(두 개의 Redis 명령).

## 상태 {#status}

| 파일 | 상태 | 비고 |
|---|---|---|
| `mod.vr` | **미문서화(undocumented)** | 재내보내기 전용 |
| `types.vr` | **회귀 테스트 전용(regression-only)** | 프로토콜, 값/오류 모델 및 헬퍼 — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **미문서화(undocumented)** | `core.redis`에 위임 |

## 새 백엔드를 위한 어댑터 계약 {#adapter-contract-for-new-backends}

새 백엔드 `XYZ`를 추가하려면 다음 절차를 따르십시오.

1. `core/cache/adapters/xyz.vr`을 추가합니다.
2. `XyzAdapter`에 대해 `CacheBackend`를 구현합니다.
3. 연결 풀링, 재시도, 마스킹(redaction) 등 프로토콜 수준의 관심사는 범용 하위 시스템인 `core.xyz`에 위임합니다.
4. `CacheBackend` 형태의 메서드만 외부에 노출합니다.
5. 백엔드 스텁(stub)을 대상으로 전체 기본 연산 집합을 검증하는 회귀 테스트를 `core-tests/cache/xyz/` 아래에 추가합니다.

`CacheBackend` 프로토콜이 경계 역할을 합니다. 호출자는 선택된 어댑터로부터 분리된 상태를 유지하며, 각 어댑터는 `CacheBackend` 호출을 기저 클라이언트로 변환하는 데 집중합니다.
