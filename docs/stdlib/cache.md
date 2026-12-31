---
sidebar_position: 7
title: cache
description: Backend-agnostic caching subsystem — CacheBackend protocol, CacheValue and CacheTtl models, typed async helpers, MemoryCache in-memory LRU/TTL adapter, and RedisCacheAdapter over core.redis.
status: partial
status_detail: "core-tests/cache/types covers CacheValue, CacheTtl, and CacheError, and core-tests/cache/memory exercises MemoryCache (all eight CacheBackend primitives, LRU eviction, monotonic TTL expiry, and typed async helpers) on the interpreter; RedisCacheAdapter live network round-trips require an external Redis server."
---

# `core.cache` — Abstract cache subsystem

`core.cache` defines a backend-agnostic caching interface split cleanly across two rings:

- **`core.cache` and `core.cache.types`** sit at **Ring 3 (runtime)** — providing the `CacheBackend` protocol, `CacheValue`, `CacheTtl`, `CacheError`, and generic async helpers with no dependency on any concrete network store.
- **`core.cache.adapters`** sits at **Ring 5 (domain)** — binding `CacheBackend` to concrete storage backends: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (thread-safe in-memory LRU + monotonic TTL cache, also re-exported from `core.cache`) and `RedisCacheAdapter` over [`core.redis`](/docs/stdlib/redis).

Application code programs against `C: CacheBackend`, choosing a concrete adapter at startup. Adapters never re-implement wire framing or connection pooling; they delegate directly to the underlying subsystem.

## Quick start {#quick-start}

### Pure value and TTL helpers (runnable without a server) {#pure-value-and-ttl-helpers}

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

### Generic cache-aside helper over `CacheBackend`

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

    // Compute or fetch from primary storage, then cache for 5 minutes.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### In-memory cache with `MemoryCache` (runnable without a server) {#in-memory-cache-quick-start}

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

### Connecting `RedisCacheAdapter` and dropping down to `core.redis`

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text writes UTF-8 bytes; get_text decodes both TextValue and UTF-8 Bytes.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Atomic counter increment via CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Borrow the underlying RedisClient for Redis-only commands such as SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Choosing a caching pattern {#choosing-a-caching-pattern}

| Need | API | Notes |
|---|---|---|
| Cache UTF-8 strings or JSON payloads | `get_text` / `set_text` with `CacheTtl` | Accepts both `TextValue` and UTF-8 `Bytes` on read |
| Cache raw binary blobs | `get_bytes` / `set_bytes` | Avoids UTF-8 validation overhead |
| Atomic rate-limit or hit counters | `cache.incr_by(&key, delta)` | Returns updated signed `Int` counter |
| Single-read consume-and-evict | `get_and_delete` | Useful for one-time tokens or nonce caches |
| Backend-specific Redis commands (`SADD`, streams, pub/sub) | `cache.client()` + `core.redis.commands` | Drop down cleanly without bypassing connection management |

## Module layout

| Module | Ring | Exports |
| --- | --- | --- |
| `core.cache` | 3 | Root re-exports of `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Protocol, value/TTL/error definitions, and generic async helper functions. |
| `core.cache.adapters` | 5 | Re-exports `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | `MemoryCache` thread-safe in-memory LRU + monotonic TTL `CacheBackend` implementation. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` implementing `CacheBackend` over `core.redis.RedisClient`. |

## Value and TTL model

### `CacheValue`

`CacheValue` derives `Eq`, `Clone`, and `Debug`:

| Variant | Payload | Typical use |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Raw binary payload or wire-level bytes returned by byte-oriented stores. |
| `TextValue` | `(Text)` | UTF-8 text (for example, serialized JSON). |
| `Counter` | `(Int)` | Signed integer counter paired with atomic `incr_by`. |
| `StringSet` | `(List<Text>)` | Tagging or invalidation group members. |

`cache_value_kind(v: &CacheValue) -> Text` returns `"Bytes"`, `"TextValue"`, `"Counter"`, or `"StringSet"`.

### `CacheTtl`

`CacheTtl` derives `Eq` and `Debug` and implements `Clone`. Refined integer payloads reject nonpositive expiry durations:

| Variant | Payload | Meaning |
| --- | --- | --- |
| `Persistent` | *(none)* | No expiration; persists until overwritten or evicted. |
| `Seconds` | `(Int { >= 1 })` | Expire after at least 1 second. |
| `Millis` | `(Int { >= 1 })` | Expire after at least 1 millisecond. |

| Helper | Signature | Behavior |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` for `Persistent`; rounds `Millis(ms)` up via `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` for `Persistent`; multiplies `Seconds(s)` by `1000`. |

## Error taxonomy

`CacheError` implements `Display`, `Debug`, `Clone`, `PartialEq`, and `Eq` (structural equality across variants and payloads):

| Variant | Fields / Payload | Meaning |
| --- | --- | --- |
| `NotFound` | `(Text)` | Key absent or expired. |
| `Network` | `(Text)` | Backend unreachable or transport failure. |
| `Encoding` | `(Text)` | Value cannot be encoded for the backend or cached bytes are not valid UTF-8. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Stored value kind does not match the requested typed helper or Redis key type. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Value exceeded backend size cap. |
| `InvalidKey` | `(Text)` | Key violated backend naming constraints. |
| `Backend` | `(Text)` | Generic or unmapped backend error (auth failure, malformed reply, redirect loop). |

## `CacheBackend` protocol

Every concrete backend implements eight `async` primitives:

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

| Primitive | Return on success | Semantics |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None` when key is absent or expired. |
| `set` | `()` | Store or overwrite entry with `ttl`. |
| `set_if_absent` | `Bool` | Store only if key is absent; `true` iff newly stored. |
| `delete` | `Int` | Number of keys removed (`0` or `1`). |
| `mget` | `List<Maybe<CacheValue>>` | One entry per requested key in input order. |
| `incr_by` | `Int` | Atomically add `delta` (initializing absent keys at `0`); returns the new count. |
| `expire` | `Bool` | Update TTL (`Persistent` removes expiration); `false` if key does not exist. |
| `ping` | `()` | Backend health-check round-trip. |

## Typed async helper functions

`core.cache` exports five generic standalone `async` functions built on `CacheBackend`:

| Function | Signature | Behavior |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Accepts both `CacheValue.TextValue` and valid UTF-8 `CacheValue.Bytes` (so values stored via `RedisCacheAdapter` round-trip directly). Returns `CacheError.Encoding` on invalid UTF-8 and `CacheError.TypeMismatch` on `Counter` or `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Returns `CacheValue.Bytes` payload or `CacheError.TypeMismatch` for any other variant. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Wraps `value` in `CacheValue.TextValue` and delegates to `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Wraps `value` in `CacheValue.Bytes` and delegates to `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Calls `c.get(key).await?` followed by `c.delete(key).await?` when present (two operations, not an atomic server-side `GETDEL`). |

## In-memory adapter (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (also re-exported directly from `core.cache`) provides a zero-network, thread-safe (`Send` + `Sync`) `CacheBackend` backed by a `Mutex` with monotonic-clock (`Instant`) TTL expiration and optional bounded-capacity LRU eviction.

| Item | Signature | Behavior |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Creates an unbounded in-memory cache (`Default` delegates here). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Bounds live entries to `max_entries` (panics if `< 1`); purges expired entries first, then evicts the least-recently-accessed entry. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Reclaims expired entries and returns the current live count. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Returns `Maybe.Some(cap)` when bounded or `Maybe.None` when unbounded. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Removes all expired entries immediately and returns how many were reclaimed. |
| `clear` | `fn clear(&self)` | Removes all stored entries. |

`MemoryCache` preserves exact `CacheValue` variants (`Bytes`, `TextValue`, `Counter`, `StringSet`). Calling `incr_by` on a live non-`Counter` entry returns `CacheError.TypeMismatch { expected: "Counter", found }`, while calling `set_if_absent` on an expired key treats it as absent and succeeds.

## Redis adapter (`core.cache.adapters.redis`)

| Item | Signature | Description |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(private `inner: RedisClient`)* | `CacheBackend` implementation delegating to `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Wrap an already-connected `RedisClient`. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Connect via `core.redis.connect_url(url).await` and wrap in `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Borrow the underlying `RedisClient` for commands outside `CacheBackend` (sets, hashes, sorted sets, streams, pub/sub, Lua scripts). |

### Redis value fidelity and caveats

- **Value encoding:** `set` and `set_if_absent` store `Bytes`, `TextValue` (UTF-8), and `Counter` (decimal text) as Redis string values. `get` and `mget` always return `CacheValue.Bytes`; use `get_text` to decode UTF-8 strings transparently.
- **`StringSet` rejection:** Passing `CacheValue.StringSet` to `RedisCacheAdapter.set` or `set_if_absent` returns `CacheError.Encoding`. Use `adapter.client()` with `core.redis.commands.sadd` / `smembers` for native Redis sets.
- **Non-atomic TTL on `set_if_absent`:** `RedisCacheAdapter.set_if_absent` issues `SET ... NX` followed by `PEXPIRE` when `ttl` is finite (two Redis commands rather than a single atomic `SET ... NX PX`). If the connection drops between commands, the key can persist without a TTL.
- **Error mapping:** `RedisError.NotFound`, `Network`, and `TypeMismatch { expected, found }` map 1-to-1; `Auth`, `InvalidReply`, `RedirectLoop`, and `Backend` map to `CacheError.Backend`.

### Distributed lease acquisition and batch lookups

`set_if_absent` and `mget` support simple lease acquisition and batched reads against any `CacheBackend`:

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

## Concurrency and memory semantics

- **Shared access:** `RedisCacheAdapter` delegates to `RedisClient`, which guards its idle TCP connection pool behind an `RwLock` and bounds concurrent in-flight requests with a `Semaphore`. All `CacheBackend` methods take `&self`, allowing shared concurrent use across async tasks.
- **Borrowed inputs:** Keys (`&Text`), values (`&CacheValue`), and expiries (`&CacheTtl`) are passed by CBGR-checked reference so failed calls or read-only lookups avoid unnecessary ownership transfers.

## Status

| File | Status | Notes |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Root re-exports only. |
| `types.vr` | **partial** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — `CacheValue`, `CacheTtl`, `CacheError`, and `Display` coverage. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — interpreter coverage of all eight `CacheBackend` methods, LRU eviction, TTL expiration, typed async helpers, `Send`/`Sync`, and `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Thin adapter delegating to `core.redis`. |

## Adapter contract for new backends

1. Add `core/cache/adapters/<name>.vr` and implement `CacheBackend`.
2. Delegate wire protocol, pooling, and retries to the underlying store module rather than duplicating transport logic inside the adapter.
3. Map store errors into `CacheError` without losing `TypeMismatch` field names or swallowing failures.
4. Add a regression suite under `core-tests/cache/<name>/` exercising all eight protocol methods against a backend stub.

## See also

- [`core.redis`](/docs/stdlib/redis) — full Redis client, typed commands, streams, transactions, and Lua scripting.
- [`core.storage`](/docs/stdlib/storage) — abstract object-storage protocol.
- [`core.search`](/docs/stdlib/search) — abstract search-index protocol.
- [`core.async`](/docs/stdlib/async) — async execution model used by `CacheBackend`.
