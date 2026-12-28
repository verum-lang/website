---
sidebar_position: 7
title: "cache（抽象缓存）"
description: "后端无关的缓存子系统 —— CacheBackend 协议、CacheValue 与 CacheTtl 模型、类型化异步辅助函数、MemoryCache 内存 LRU/TTL 适配器，以及基于 core.redis 的 RedisCacheAdapter。"
status: partial
status_detail: "core-tests/cache/types 覆盖 CacheValue、CacheTtl 与 CacheError，core-tests/cache/memory 在解释器上验证了 MemoryCache（全部八个 CacheBackend 原语、LRU 驱逐、单调 TTL 过期及类型化异步辅助函数）；RedisCacheAdapter 的实时网络往返仍需外部 Redis 服务器。"
locale: "zh"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/zh/docs/stdlib/cache"
---

# `core.cache` — 抽象缓存子系统 {#core-cache-abstract-cache-subsystem}

`core.cache` 定义了一套与具体后端无关的缓存接口，并清晰地划分为两个 Ring 层级：

- **`core.cache` 与 `core.cache.types`** 位于 **Ring 3（runtime）** —— 提供 `CacheBackend` 协议、`CacheValue`、`CacheTtl`、`CacheError` 与泛型异步辅助函数，不依赖任何具体的网络存储实现。
- **`core.cache.adapters`** 位于 **Ring 5（domain）** —— 将 `CacheBackend` 绑定到具体存储后端：[`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory)（线程安全的内存 LRU + 单调 TTL 缓存，同时在 `core.cache` 中重新导出）以及基于 [`core.redis`](/zh/docs/stdlib/redis) 的 `RedisCacheAdapter`。

应用程序代码针对 `C: CacheBackend` 编写，并在启动阶段选择具体适配器。适配器不会重新实现线协议成帧或连接池逻辑，而是直接委托给底层子系统。

## 快速开始 {#quick-start}

### 纯值与 TTL 辅助函数（无需服务器即可运行） {#pure-value-and-ttl-helpers}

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

### 基于 `CacheBackend` 的泛型旁路缓存（Cache-Aside）辅助函数 {#generic-cache-aside-helper-over-cachebackend}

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

    // 从主存储计算或获取，随后缓存 5 分钟。
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### 使用 `MemoryCache` 的内存缓存（无需服务器即可运行） {#in-memory-cache-quick-start}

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

### 连接 `RedisCacheAdapter` 并下探至 `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text 写入 UTF-8 字节；get_text 同时支持解码 TextValue 与 UTF-8 Bytes。
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // 通过 CacheBackend 执行原子计数器递增。
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // 借用底层的 RedisClient 以执行 SADD 等 Redis 专属命令。
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## 选择缓存模式 {#choosing-a-caching-pattern}

| 需求 | API | 说明 |
|---|---|---|
| 缓存 UTF-8 字符串或 JSON 载荷 | 搭配 `CacheTtl` 使用 `get_text` / `set_text` | 读取时同时支持 `TextValue` 与 UTF-8 `Bytes` |
| 缓存原始二进制数据块 | `get_bytes` / `set_bytes` | 避免 UTF-8 校验开销 |
| 原子限流计数器或命中计数器 | `cache.incr_by(&key, delta)` | 返回更新后的有符号 `Int` 计数器 |
| 单次读取即消费并淘汰 | `get_and_delete` | 适用于一次性令牌或 nonce 缓存 |
| 后端专属 Redis 命令（`SADD`、Stream、Pub/Sub） | `cache.client()` + `core.redis.commands` | 干净地向下探入底层，同时不绕过连接管理 |

## 模块布局 {#module-layout}

| 模块 | Ring | 导出内容 |
| --- | --- | --- |
| `core.cache` | 3 | 根重导出 `CacheBackend`、`CacheError`、`CacheValue`、`CacheTtl`、`MemoryCache`、`get_text`、`get_bytes`、`set_text`、`set_bytes`、`get_and_delete`、`cache_value_kind`、`ttl_to_seconds`、`ttl_to_millis`。 |
| `core.cache.types` | 3 | 协议、值/TTL/错误定义以及泛型异步辅助函数。 |
| `core.cache.adapters` | 5 | 重新导出 `MemoryCache`、`RedisCacheAdapter`、`from_client`、`connect_url`。 |
| `core.cache.adapters.memory` | 5 | `MemoryCache` 线程安全内存 LRU + 单调 TTL 的 `CacheBackend` 实现。 |
| `core.cache.adapters.redis` | 5 | 基于 `core.redis.RedisClient` 实现 `CacheBackend` 的 `RedisCacheAdapter`。 |

## 值与 TTL 模型 {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` 派生 `Eq`、`Clone` 与 `Debug`：

| 变体 | 载荷 | 典型用途 |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | 原始二进制载荷或面向字节的存储返回的线级字节。 |
| `TextValue` | `(Text)` | UTF-8 文本（例如序列化后的 JSON）。 |
| `Counter` | `(Int)` | 与原子 `incr_by` 配对的有符号整数计数器。 |
| `StringSet` | `(List<Text>)` | 标签或失效分组的成员集合。 |

`cache_value_kind(v: &CacheValue) -> Text` 返回 `"Bytes"`、`"TextValue"`、`"Counter"` 或 `"StringSet"`。

### `CacheTtl` {#cachettl}

`CacheTtl` 派生 `Eq` 与 `Debug` 并实现 `Clone`。精化整数载荷会拒绝非正数的过期时长：

| 变体 | 载荷 | 含义 |
| --- | --- | --- |
| `Persistent` | *（无）* | 永不过期；一直保留直至被覆盖或驱逐。 |
| `Seconds` | `(Int { >= 1 })` | 至少在 1 秒后过期。 |
| `Millis` | `(Int { >= 1 })` | 至少在 1 毫秒后过期。 |

| 辅助函数 | 签名 | 行为 |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | 对 `Persistent` 返回 `Maybe.None`；通过 `(ms + 999) / 1000` 将 `Millis(ms)` 向上取整。 |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | 对 `Persistent` 返回 `Maybe.None`；将 `Seconds(s)` 乘以 `1000`。 |

## 错误分类体系 {#error-taxonomy}

`CacheError` 实现了 `Display`、`Debug`、`Clone`、`PartialEq` 与 `Eq`（跨越变体与载荷的结构相等）：

| 变体 | 字段 / 载荷 | 含义 |
| --- | --- | --- |
| `NotFound` | `(Text)` | 键不存在或已过期。 |
| `Network` | `(Text)` | 后端不可达或传输失败。 |
| `Encoding` | `(Text)` | 值无法针对后端编码，或缓存字节不是有效 UTF-8。 |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | 存储的值类型与所请求的类型化辅助函数或 Redis 键类型不匹配。 |
| `TooLarge` | `{ public size: Int, public limit: Int }` | 值超出了后端大小上限。 |
| `InvalidKey` | `(Text)` | 键违反了后端命名约束。 |
| `Backend` | `(Text)` | 通用或未映射的后端错误（认证失败、畸形回复、重定向循环）。 |

## `CacheBackend` 协议 {#cachebackend-protocol}

每个具体后端都实现八个 `async` 原语：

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

| 原语 | 成功时返回 | 语义 |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | 当键不存在或已过期时返回 `Maybe.None`。 |
| `set` | `()` | 使用 `ttl` 存储或覆盖条目。 |
| `set_if_absent` | `Bool` | 仅当键不存在时才存储；仅当新写入成功时返回 `true`。 |
| `delete` | `Int` | 已删除的键数量（`0` 或 `1`）。 |
| `mget` | `List<Maybe<CacheValue>>` | 按输入顺序为每个请求的键返回一个条目。 |
| `incr_by` | `Int` | 原子地加上 `delta`（缺失键初始化为 `0`）；返回新的计数值。 |
| `expire` | `Bool` | 更新 TTL（`Persistent` 会移除过期时间）；若键不存在则返回 `false`。 |
| `ping` | `()` | 后端健康检查往返。 |

## 类型化异步辅助函数 {#typed-async-helper-functions}

`core.cache` 导出了五个基于 `CacheBackend` 构建的泛型独立 `async` 函数：

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | 同时接受 `CacheValue.TextValue` 与有效 UTF-8 的 `CacheValue.Bytes`（使通过 `RedisCacheAdapter` 存储的值能够直接往返）。遇到无效 UTF-8 时返回 `CacheError.Encoding`，遇到 `Counter` 或 `StringSet` 时返回 `CacheError.TypeMismatch`。 |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | 返回 `CacheValue.Bytes` 载荷，对于任何其他变体返回 `CacheError.TypeMismatch`。 |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | 将 `value` 包装在 `CacheValue.TextValue` 中并委托给 `c.set`。 |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | 将 `value` 包装在 `CacheValue.Bytes` 中并委托给 `c.set`。 |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | 先调用 `c.get(key).await?`，若存在则再调用 `c.delete(key).await?`（两次操作，而非服务端的原子 `GETDEL`）。 |

## 内存适配器（`core.cache.adapters.memory`） {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache`（亦直接由 `core.cache` 重新导出）提供一个无需网络、线程安全（`Send` + `Sync`）的 `CacheBackend`，底层由 `Mutex` 保护，支持基于单调时钟（`Instant`）的 TTL 过期以及可选的有界容量 LRU 驱逐。

| 项 | 签名 | 行为 |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | 创建一个无界内存缓存（`Default` 委托至此）。 |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | 将存活条目上限设为 `max_entries`（若 `< 1` 则 panic）；优先清除已过期条目，再驱逐最近最少访问的条目。 |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | 回收已过期条目并返回当前存活数量。 |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | 有界时返回 `Maybe.Some(cap)`，无界时返回 `Maybe.None`。 |
| `purge_expired` | `fn purge_expired(&self) -> Int` | 立即移除所有已过期条目并返回回收的条目数。 |
| `clear` | `fn clear(&self)` | 移除所有已存储的条目。 |

`MemoryCache` 保留精确的 `CacheValue` 变体（`Bytes`、`TextValue`、`Counter`、`StringSet`）。对非 `Counter` 的存活条目调用 `incr_by` 会返回 `CacheError.TypeMismatch { expected: "Counter", found }`，而对已过期的键调用 `set_if_absent` 会将其视为不存在并成功写入。

## Redis 适配器（`core.cache.adapters.redis`） {#redis-adapter-core-cache-adapters-redis}

| 项 | 签名 | 说明 |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *（私有字段 `inner: RedisClient`）* | 委托给 `core.redis.commands` 的 `CacheBackend` 实现。 |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | 包装一个已连接的 `RedisClient`。 |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | 通过 `core.redis.connect_url(url).await` 建立连接并包装为 `RedisCacheAdapter`。 |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | 借用底层的 `RedisClient`，用于执行 `CacheBackend` 之外的命令（集合、哈希表、有序集合、流、发布/订阅、Lua 脚本）。 |

### Redis 值保真度与注意事项 {#redis-value-fidelity-and-caveats}

- **值编码：** `set` 与 `set_if_absent` 将 `Bytes`、`TextValue`（UTF-8）与 `Counter`（十进制文本）存储为 Redis 字符串值。`get` 与 `mget` 始终返回 `CacheValue.Bytes`；请使用 `get_text` 透明地解码 UTF-8 字符串。
- **拒绝 `StringSet`：** 向 `RedisCacheAdapter.set` 或 `set_if_absent` 传入 `CacheValue.StringSet` 会返回 `CacheError.Encoding`。对于原生 Redis 集合，请通过 `adapter.client()` 使用 `core.redis.commands.sadd` / `smembers`。
- **`set_if_absent` 上的非原子 TTL：** 当 `ttl` 为有限值时，`RedisCacheAdapter.set_if_absent` 会依次发送 `SET ... NX` 与 `PEXPIRE`（两条 Redis 命令，而非单条原子的 `SET ... NX PX`）。如果连接在两条命令之间断开，键可能会在没有 TTL 的情况下持久化留存。
- **错误映射：** `RedisError.NotFound`、`Network` 与 `TypeMismatch { expected, found }` 一对一映射；`Auth`、`InvalidReply`、`RedirectLoop` 与 `Backend` 映射为 `CacheError.Backend`。

### 分布式租约获取与批量查找 {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` 与 `mget` 在任意 `CacheBackend` 上都支持简单的租约获取和批量读取：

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

## 并发与内存语义 {#concurrency-and-memory-semantics}

- **共享访问：** `RedisCacheAdapter` 委托给 `RedisClient`，后者通过 `RwLock` 保护其空闲 TCP 连接池，并使用 `Semaphore` 限制并发在途请求数。所有 `CacheBackend` 方法均接收 `&self`，支持跨异步任务并发共享使用。
- **借用输入：** 键（`&Text`）、值（`&CacheValue`）以及过期时间（`&CacheTtl`）均通过受 CBGR 检查的引用传递，从而避免失败调用或只读查找触发不必要的所有权转移。

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 仅根模块重导出。 |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — `CacheValue`、`CacheTtl`、`CacheError` 与 `Display` 覆盖。 |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — 针对全部八个 `CacheBackend` 方法、LRU 驱逐、TTL 过期、类型化异步辅助函数、`Send`/`Sync` 与 `CacheError: Clone` 的解释器覆盖。 |
| `adapters/redis.vr` | **undocumented** | 委托给 `core.redis` 的薄适配器。 |

## 新增后端的适配器契约 {#adapter-contract-for-new-backends}

1. 新增 `core/cache/adapters/<name>.vr` 并实现 `CacheBackend`。
2. 将线协议、连接池与重试逻辑委托给底层存储模块，切勿在适配器内部重复实现传输逻辑。
3. 将存储错误映射为 `CacheError`，不要丢失 `TypeMismatch` 字段名或静默吞掉失败。
4. 在 `core-tests/cache/<name>/` 下添加回归测试套件，针对后端桩测试全部八个协议方法。

## 另见 {#see-also}

- [`core.redis`](/zh/docs/stdlib/redis) — 完整的 Redis 客户端、类型化命令、流、事务与 Lua 脚本。
- [`core.storage`](/zh/docs/stdlib/storage) — 抽象对象存储协议。
- [`core.search`](/zh/docs/stdlib/search) — 抽象搜索索引协议。
- [`core.async`](/zh/docs/stdlib/async) — `CacheBackend` 所使用的异步执行模型。
