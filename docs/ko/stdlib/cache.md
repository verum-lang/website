---
sidebar_position: 7
title: "캐시 (cache)"
description: "백엔드에 비종속적인 캐싱 하위 시스템 — CacheBackend 프로토콜, CacheValue 및 CacheTtl 모델, 타입 지정 비동기 헬퍼, MemoryCache 인메모리 LRU/TTL 어댑터 및 core.redis 기반 RedisCacheAdapter를 다룹니다."
status: partial
status_detail: "core-tests/cache/types는 CacheValue, CacheTtl 및 CacheError를 다루며, core-tests/cache/memory는 인터프리터에서 MemoryCache(여덟 가지 CacheBackend 프리미티브 전체, LRU 축출, 단조 TTL 만료 및 타입 지정 비동기 헬퍼)를 검증합니다. RedisCacheAdapter의 라이브 네트워크 왕복 테스트에는 외부 Redis 서버가 필요합니다."
locale: "ko"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/ko/docs/stdlib/cache"
---

# `core.cache` — 추상 캐시 하위 시스템 {#core-cache-abstract-cache-subsystem}

`core.cache`는 두 개의 Ring 계층에 걸쳐 깔끔하게 분리된 백엔드 비종속적 캐싱
인터페이스를 정의합니다:

- **`core.cache`와 `core.cache.types`**는 **Ring 3(runtime)**에 위치하며, 구체 네트워크 저장소에 대한 의존성 없이 `CacheBackend` 프로토콜, `CacheValue`, `CacheTtl`, `CacheError` 및 제네릭 비동기 헬퍼를 제공합니다.
- **`core.cache.adapters`**는 **Ring 5(domain)**에 위치하며, `CacheBackend`를 구체 저장소 백엔드에 바인딩합니다: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory)(스레드 안전한 인메모리 LRU + 단조 TTL 캐시이며 `core.cache`에서도 재내보내기됨) 및 [`core.redis`](/ko/docs/stdlib/redis) 위의 `RedisCacheAdapter`.

애플리케이션 코드는 `C: CacheBackend`에 맞춰 작성하고 시작 시점에 구체
어댑터를 선택합니다. 어댑터는 와이어 프레이밍이나 커넥션 풀링을 재구현하지
않고 기반 하위 시스템에 직접 위임합니다.

## 빠른 시작 {#quick-start}

### 순수 값 및 TTL 헬퍼 (서버 없이 실행 가능) {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### `CacheBackend` 기반 제네릭 캐시 어사이드(cache-aside) 헬퍼 {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // 주 저장소에서 계산하거나 가져온 뒤 5분간 캐시합니다.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### `MemoryCache` 기반 인메모리 캐시 (서버 없이 실행 가능) {#in-memory-cache-quick-start}

```verum
mount core.cache.{
    CacheBackend, CacheTtl, CacheValue, MemoryCache,
    get_text, set_text,
};

async fn demo_memory_cache() {
    let cache = MemoryCache.with_capacity(256);
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await.unwrap();
    let state = get_text(&cache, &"session:42").await.unwrap();
    assert_eq(state, Maybe.Some("active"));

    let hits = cache.incr_by(&"session:42:hits", 1).await.unwrap();
    assert_eq(hits, 1);
    assert_eq(cache.len(), 2);
}
```

### `RedisCacheAdapter` 연결 및 `core.redis`로 내려가기 {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text는 UTF-8 바이트를 기록하고, get_text는 TextValue와 UTF-8 Bytes를 모두 디코딩합니다.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // CacheBackend를 통한 원자적 카운터 증가.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // SADD와 같은 Redis 전용 명령을 위해 기반 RedisClient를 차용합니다.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## 캐싱 패턴 선택하기 {#choosing-a-caching-pattern}

| 요구 사항 | API | 비고 |
|---|---|---|
| UTF-8 문자열 또는 JSON 페이로드 캐싱 | `CacheTtl`과 함께 `get_text` / `set_text` 사용 | 읽기 시 `TextValue`와 UTF-8 `Bytes`를 모두 허용합니다 |
| 원시 바이너리 블롭 캐싱 | `get_bytes` / `set_bytes` | UTF-8 검증 오버헤드를 피할 수 있습니다 |
| 원자적 속도 제한 또는 적중 카운터 | `cache.incr_by(&key, delta)` | 갱신된 부호 있는 `Int` 카운터를 반환합니다 |
| 단일 읽기 소비 후 제거 | `get_and_delete` | 일회용 토큰이나 논스(nonce) 캐시에 유용합니다 |
| 백엔드 전용 Redis 명령 (`SADD`, 스트림, pub/sub) | `cache.client()` + `core.redis.commands` | 커넥션 관리를 우회하지 않고 깔끔하게 하위 계층으로 내려갑니다 |

## 모듈 구조 {#module-layout}

| 모듈 | Ring | 내보내기 |
| --- | --- | --- |
| `core.cache` | 3 | `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`의 루트 재내보내기. |
| `core.cache.types` | 3 | 프로토콜, 값/TTL/오류 정의 및 제네릭 비동기 헬퍼 함수. |
| `core.cache.adapters` | 5 | `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url` 재내보내기. |
| `core.cache.adapters.memory` | 5 | 스레드 안전한 인메모리 LRU + 단조 TTL `CacheBackend` 구현체인 `MemoryCache`. |
| `core.cache.adapters.redis` | 5 | `core.redis.RedisClient` 위에서 `CacheBackend`를 구현하는 `RedisCacheAdapter`. |

## 값 및 TTL 모델 {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue`는 `Eq`, `Clone` 및 `Debug`를 파생합니다:

| 배리언트 | 페이로드 | 일반적 용도 |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | 원시 바이너리 페이로드 또는 바이트 지향 저장소가 반환하는 와이어 수준 바이트. |
| `TextValue` | `(Text)` | UTF-8 텍스트 (예: 직렬화된 JSON). |
| `Counter` | `(Int)` | 원자적 `incr_by`와 짝을 이루는 부호 있는 정수 카운터. |
| `StringSet` | `(List<Text>)` | 태깅 또는 무효화 그룹 멤버. |

`cache_value_kind(v: &CacheValue) -> Text`는 `"Bytes"`, `"TextValue"`,
`"Counter"` 또는 `"StringSet"`을 반환합니다.

### `CacheTtl` {#cachettl}

`CacheTtl`은 `Eq`와 `Debug`를 파생하고 `Clone`을 구현합니다. 정제된 정수
페이로드는 양수가 아닌 만료 기간을 거부합니다:

| 배리언트 | 페이로드 | 의미 |
| --- | --- | --- |
| `Persistent` | *(없음)* | 만료 없음; 덮어쓰거나 축출될 때까지 유지됩니다. |
| `Seconds` | `(Int { >= 1 })` | 최소 1초 후에 만료됩니다. |
| `Millis` | `(Int { >= 1 })` | 최소 1밀리초 후에 만료됩니다. |

| 헬퍼 | 시그니처 | 동작 |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Persistent`에 대해 `Maybe.None`; `Millis(ms)`는 `(ms + 999) / 1000`으로 올림합니다. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Persistent`에 대해 `Maybe.None`; `Seconds(s)`에 `1000`을 곱합니다. |

## 오류 분류 체계 {#error-taxonomy}

`CacheError`는 `Display`, `Debug`, `Clone`, `PartialEq`, 및 `Eq`(배리언트와 페이로드
전반의 구조적 동등성)를 구현합니다:

| 배리언트 | 필드 / 페이로드 | 의미 |
| --- | --- | --- |
| `NotFound` | `(Text)` | 키가 없거나 만료되었습니다. |
| `Network` | `(Text)` | 백엔드에 연결할 수 없거나 전송 실패가 발생했습니다. |
| `Encoding` | `(Text)` | 값을 백엔드용으로 인코딩할 수 없거나 캐시된 바이트가 유효한 UTF-8이 아닙니다. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | 저장된 값의 종류가 요청된 타입 지정 헬퍼 또는 Redis 키 타입과 일치하지 않습니다. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | 값이 백엔드 크기 상한을 초과했습니다. |
| `InvalidKey` | `(Text)` | 키가 백엔드 명명 제약을 위반했습니다. |
| `Backend` | `(Text)` | 일반 또는 매핑되지 않은 백엔드 오류 (인증 실패, 잘못된 형식의 응답, 리디렉션 루프). |

## `CacheBackend` 프로토콜 {#cachebackend-protocol}

모든 구체 백엔드는 여덟 가지 `async` 프리미티브를 구현합니다:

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

| 프리미티브 | 성공 시 반환 | 의미론 |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | 키가 없거나 만료된 경우 `Maybe.None`. |
| `set` | `()` | `ttl`과 함께 엔트리를 저장하거나 덮어씁니다. |
| `set_if_absent` | `Bool` | 키가 없을 때만 저장합니다. 새로 저장되었을 때만 `true`. |
| `delete` | `Int` | 제거된 키의 개수 (`0` 또는 `1`). |
| `mget` | `List<Maybe<CacheValue>>` | 입력 순서대로 요청된 키당 하나의 엔트리. |
| `incr_by` | `Int` | 원자적으로 `delta`를 더합니다(없는 키는 `0`으로 초기화). 새 카운트를 반환합니다. |
| `expire` | `Bool` | TTL을 갱신합니다(`Persistent`는 만료를 제거). 키가 존재하지 않으면 `false`. |
| `ping` | `()` | 백엔드 상태 확인 왕복. |

## 타입 지정 비동기 헬퍼 함수 {#typed-async-helper-functions}

`core.cache`는 `CacheBackend` 위에 구축된 다섯 가지 제네릭 독립형 `async` 함수를
내보냅니다:

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | `CacheValue.TextValue`와 유효한 UTF-8 `CacheValue.Bytes`를 모두 허용하므로(`RedisCacheAdapter`를 통해 저장된 값이 직접 왕복됨), 유효하지 않은 UTF-8에서는 `CacheError.Encoding`, `Counter`나 `StringSet`에서는 `CacheError.TypeMismatch`를 반환합니다. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | `CacheValue.Bytes` 페이로드를 반환하거나 다른 배리언트에 대해 `CacheError.TypeMismatch`를 반환합니다. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | `value`를 `CacheValue.TextValue`로 감싸고 `c.set`에 위임합니다. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | `value`를 `CacheValue.Bytes`로 감싸고 `c.set`에 위임합니다. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | `c.get(key).await?`를 호출한 뒤 값이 존재하면 `c.delete(key).await?`를 이어서 호출합니다 (원자적 서버 측 `GETDEL`이 아닌 두 번의 연산입니다). |

## 인메모리 어댑터 (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache`(`core.cache`에서도 직접 재내보내기됨)는 단조 시계(`Instant`) TTL 만료 및 선택적 제한 용량 LRU 축출을 갖춘 `Mutex` 기반의 네트워크 없는 스레드 안전(`Send` + `Sync`) `CacheBackend`를 제공합니다.

| 항목 | 시그니처 | 동작 |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | 무제한 인메모리 캐시를 생성합니다(`Default`도 여기에 위임합니다). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | 활성 엔트리를 `max_entries`개로 제한합니다(`< 1`이면 패닉 발생). 만료된 엔트리를 먼저 정리한 뒤 가장 오래전에 접근된 엔트리를 축출합니다. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | 만료된 엔트리를 회수하고 현재 활성 개수를 반환합니다. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | 용량 제한이 있으면 `Maybe.Some(cap)`을, 무제한이면 `Maybe.None`을 반환합니다. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | 만료된 모든 엔트리를 즉시 제거하고 회수된 개수를 반환합니다. |
| `clear` | `fn clear(&self)` | 저장된 모든 엔트리를 제거합니다. |

`MemoryCache`는 정확한 `CacheValue` 배리언트(`Bytes`, `TextValue`, `Counter`, `StringSet`)를 보존합니다. 활성 상태인 비-`Counter` 엔트리에 대해 `incr_by`를 호출하면 `CacheError.TypeMismatch { expected: "Counter", found }`를 반환하며, 만료된 키에 대해 `set_if_absent`를 호출하면 해당 키를 없는 것으로 취급하여 성공합니다.

## Redis 어댑터 (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| 항목 | 시그니처 | 설명 |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(비공개 `inner: RedisClient`)* | `core.redis.commands`에 위임하는 `CacheBackend` 구현체. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | 이미 연결된 `RedisClient`를 감쌉니다. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | `core.redis.connect_url(url).await`로 연결하고 `RedisCacheAdapter`로 감쌉니다. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | `CacheBackend` 외부의 명령(set, hash, sorted set, stream, pub/sub, Lua 스크립트)을 위해 기반 `RedisClient`를 차용합니다. |

### Redis 값 충실도 및 주의 사항 {#redis-value-fidelity-and-caveats}

- **값 인코딩:** `set`과 `set_if_absent`는 `Bytes`, `TextValue`(UTF-8) 및 `Counter`(10진수 텍스트)를 Redis 문자열 값으로 저장합니다. `get`과 `mget`은 항상 `CacheValue.Bytes`를 반환하므로, UTF-8 문자열을 투명하게 디코딩하려면 `get_text`를 사용하십시오.
- **`StringSet` 거부:** `RedisCacheAdapter.set` 또는 `set_if_absent`에 `CacheValue.StringSet`을 전달하면 `CacheError.Encoding`을 반환합니다. 네이티브 Redis set에는 `adapter.client()`와 함께 `core.redis.commands.sadd` / `smembers`를 사용하십시오.
- **`set_if_absent`의 비원자적 TTL:** `RedisCacheAdapter.set_if_absent`는 `ttl`이 유한할 때 단일 원자적 `SET ... NX PX` 대신 `SET ... NX` 다음에 `PEXPIRE`를 실행합니다(두 개의 Redis 명령). 명령 사이에 연결이 끊기면 키가 TTL 없이 남을 수 있습니다.
- **오류 매핑:** `RedisError.NotFound`, `Network` 및 `TypeMismatch { expected, found }`는 1대1로 매핑되며, `Auth`, `InvalidReply`, `RedirectLoop` 및 `Backend`는 `CacheError.Backend`로 매핑됩니다.

### 분산 리스(lease) 획득 및 일괄 조회 {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent`와 `mget`은 모든 `CacheBackend`에서 간단한 리스 획득과
일괄 읽기를 지원합니다:

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## 동시성 및 메모리 의미론 {#concurrency-and-memory-semantics}

- **공유 접근:** `RedisCacheAdapter`는 유휴 TCP 커넥션 풀을 `RwLock`으로 보호하고 동시 비행 중(in-flight) 요청을 `Semaphore`로 제한하는 `RedisClient`에 위임합니다. 모든 `CacheBackend` 메서드는 `&self`를 받으므로 비동기 태스크 전반에서 안전하게 공유해 사용할 수 있습니다.
- **차용된 입력:** 키(`&Text`), 값(`&CacheValue`) 및 만료 시간(`&CacheTtl`)은 CBGR로 검사된 참조로 전달되므로 실패한 호출이나 읽기 전용 조회에서 불필요한 소유권 이전을 피할 수 있습니다.

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 루트 재내보내기 전용. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — `CacheValue`, `CacheTtl`, `CacheError` 및 `Display` 커버리지. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — 여덟 가지 `CacheBackend` 메서드 전체, LRU 축출, TTL 만료, 타입 지정 비동기 헬퍼, `Send`/`Sync` 및 `CacheError: Clone`에 대한 인터프리터 커버리지. |
| `adapters/redis.vr` | **undocumented** | `core.redis`에 위임하는 얇은 어댑터. |

## 새 백엔드를 위한 어댑터 계약 {#adapter-contract-for-new-backends}

1. `core/cache/adapters/<name>.vr`을 추가하고 `CacheBackend`를 구현합니다.
2. 어댑터 내부에 전송 로직을 중복 구현하지 말고 와이어 프로토콜, 풀링 및 재시도를 기반 저장소 모듈에 위임합니다.
3. `TypeMismatch` 필드 이름을 잃거나 실패를 삼키지 않고 저장소 오류를 `CacheError`로 매핑합니다.
4. 백엔드 스텁에 대해 여덟 가지 프로토콜 메서드를 모두 검증하는 회귀 스위트를 `core-tests/cache/<name>/` 아래에 추가합니다.

## 참고 항목 {#see-also}

- [`core.redis`](/ko/docs/stdlib/redis) — 전체 Redis 클라이언트, 타입 지정 명령, 스트림, 트랜잭션 및 Lua 스크립팅.
- [`core.storage`](/ko/docs/stdlib/storage) — 추상 객체 스토리지 프로토콜.
- [`core.search`](/ko/docs/stdlib/search) — 추상 검색 인덱스 프로토콜.
- [`core.async`](/ko/docs/stdlib/async) — `CacheBackend`가 사용하는 비동기 실행 모델.
