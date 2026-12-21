---
sidebar_position: 7
title: cache
description: Abstract cache subsystem — CacheBackend protocol, value and error models, typed helpers, and the Redis adapter.
status: regression-only
---

# `core.cache` — Abstract cache subsystem

`core.cache` provides a backend-agnostic cache interface. Consumers
program against the `CacheBackend` protocol and choose a concrete
adapter (currently `RedisCacheAdapter` over `core.redis`) at construction time.

This separates *what* you cache (the protocol surface) from *where*
it lives (the backend implementation), allowing caller code to stay independent
of a specific store.

## Layout

| File | Contents |
|---|---|
| `mod.vr` | Public re-exports (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, typed helpers) |
| `types.vr` | `CacheBackend` protocol, value/TTL/error models, and generic helper functions |
| `adapters/mod.vr` | Adapter module umbrella |
| `adapters/redis.vr` | `RedisCacheAdapter` over `core.redis` |

Composition discipline: adapters do not re-implement protocol-level
concerns. They delegate to the underlying multi-purpose subsystem
(such as `core.redis` for Redis) and expose only the `CacheBackend`-shaped
surface. Additional backends belong under `core/cache/adapters/<name>.vr`
without requiring changes to callers.

## Value model

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // raw byte payload
    | TextValue(Text)                // UTF-8 string (typically JSON)
    | Counter(Int)                   // monotonic counter — INCR/DECR atomic
    | StringSet(List<Text>);         // set of strings (tagging / invalidation groups)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // no expiry
    | Seconds(Int { >= 1 })          // expire after N seconds
    | Millis(Int { >= 1 });          // sub-second precision

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` also exports three value/TTL inspection helpers:

- `cache_value_kind(&CacheValue) -> Text` — returns `"Bytes"`, `"TextValue"`,
  `"Counter"`, or `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — returns `Maybe.None` for
  `Persistent`, rounds `Millis` up to whole seconds via `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — returns `Maybe.None` for
  `Persistent` or millisecond duration otherwise.

Backend fidelity note: in `RedisCacheAdapter`, `set` encodes `Bytes`,
`TextValue` (UTF-8), and `Counter` (decimal text) into Redis string values, and
`get` / `mget` return stored values as `CacheValue.Bytes`. Passing
`CacheValue.StringSet` to `RedisCacheAdapter.set` or `set_if_absent` returns
`CacheError.Encoding`; use `core.redis.commands.sadd` directly for Redis sets.

## Error model

```verum
public type CacheError is
    | NotFound(Text)                                         // key absent or expired
    | Network(Text)                                          // backend reachability
    | Encoding(Text)                                         // serialisation / deserialisation
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // value exceeded backend limit
    | InvalidKey(Text)                                       // key violates backend constraints
    | Backend(Text);                                         // generic backend-specific failure
```

A backend reports the requested and stored types in the public `expected` and
`found` fields of `CacheError.TypeMismatch`. `RedisCacheAdapter` converts
`RedisError.TypeMismatch` with both fields preserved, maps `NotFound` and
`Network` directly, and wraps `Auth`, `InvalidReply`, `RedirectLoop`, and
`Backend` failures in `CacheError.Backend`.

`Display` and `Debug` format each variant for logging.

## CacheBackend protocol

Every concrete backend implements these eight `async` primitives:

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

| Primitive | Purpose |
|---|---|
| `get(&self, key)` | Fetch value by key; `Maybe.None` if absent or expired |
| `set(&self, key, value, ttl)` | Store value with TTL; replaces existing entry |
| `set_if_absent(&self, key, value, ttl)` | Store only if key is absent; returns `true` when stored |
| `delete(&self, key)` | Delete key; returns number of keys removed (`0` or `1`) |
| `mget(&self, keys)` | Fetch multiple keys; returns one entry per key in request order |
| `incr_by(&self, key, delta)` | Atomic counter increment; creates at `0` if absent |
| `expire(&self, key, ttl)` | Update TTL (`Persistent` removes expiry); `false` if key is absent |
| `ping(&self)` | Health-check round-trip |

Higher-level operations are provided as standalone generic `async` functions in
`core.cache` (rather than protocol default methods):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (performs `get` followed by `delete` when present)

Construct `RedisCacheAdapter` (`core.cache.adapters.redis`) with
`from_client(client: RedisClient)` or
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]`.
Note that `RedisCacheAdapter.set_if_absent` calls `set_nx` followed by `pexpire`
when a finite TTL is requested (two Redis commands rather than a single
`SET ... NX PX`).

## Status

| File | Status | Notes |
|---|---|---|
| `mod.vr` | **undocumented** | Re-exports only |
| `types.vr` | **regression-only** | Protocol, value/error model, and helpers — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | Delegates to `core.redis` |

## Adapter contract for new backends

To add a backend `XYZ`:

1. Add `core/cache/adapters/xyz.vr`.
2. Implement `CacheBackend` for `XyzAdapter`.
3. Delegate to `core.xyz` (the multi-purpose subsystem) for protocol-level
   concerns — connection pooling, retries, redaction.
4. Surface only the `CacheBackend`-shaped methods.
5. Add a regression test under `core-tests/cache/xyz/` that exercises
   the full primitive set against a backend stub.

The `CacheBackend` protocol is the boundary: callers remain decoupled from the
chosen adapter, and each adapter stays focused on translating `CacheBackend`
calls onto its underlying client.
