---
sidebar_position: 7
title: "cache（抽象缓存）"
description: "抽象缓存子系统 — CacheBackend 协议、值与错误模型、类型化辅助函数以及 Redis 适配器。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/cache"
canonicalSha256: "e0dadf8c3aa8f95e"
slug: "/zh/docs/stdlib/cache"
---

# `core.cache` — 抽象缓存子系统 {#core-cache-abstract-cache-subsystem}

`core.cache` 提供了一套后端无关的缓存接口。使用方针对 `CacheBackend` 协议编程，并在构造阶段选择具体的适配器（当前为基于 `core.redis` 的 `RedisCacheAdapter`）。

这种设计将*缓存什么*（协议接口）与*缓存在哪里*（后端实现）解耦，使调用方代码无需绑定到特定存储后端。

## 目录结构 {#layout}

| 文件 | 内容 |
|---|---|
| `mod.vr` | 公开重新导出（`CacheBackend`、`CacheError`、`CacheValue`、`CacheTtl` 及类型化辅助函数） |
| `types.vr` | `CacheBackend` 协议、值/TTL/错误模型以及泛型辅助函数 |
| `adapters/mod.vr` | 适配器汇总模块 |
| `adapters/redis.vr` | 基于 `core.redis` 的 `RedisCacheAdapter` |

组合原则：适配器不重新实现协议层细节，而是直接委托给底层通用子系统（如 Redis 对应的 `core.redis`），并仅暴露符合 `CacheBackend` 形态的接口。新增后端应置于 `core/cache/adapters/<name>.vr` 下，且无需修改调用方代码。

## 值模型 {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // 原始字节载荷
    | TextValue(Text)                // UTF-8 字符串（通常为 JSON）
    | Counter(Int)                   // 单调计数器 — 原子 INCR/DECR
    | StringSet(List<Text>);         // 字符串集合（标签 / 失效分组）

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // 永不过期
    | Seconds(Int { >= 1 })          // N 秒后过期
    | Millis(Int { >= 1 });          // 亚秒级毫秒精度

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` 还导出了三个值与 TTL 检视辅助函数：

- `cache_value_kind(&CacheValue) -> Text` — 返回 `"Bytes"`、`"TextValue"`、`"Counter"` 或 `"StringSet"`。
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — 对 `Persistent` 返回 `Maybe.None`，对 `Millis` 通过 `(ms + 999) / 1000` 向上取整为整秒数。
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — 对 `Persistent` 返回 `Maybe.None`，其余情况返回毫秒时长。

后端保真度说明：在 `RedisCacheAdapter` 中，`set` 会将 `Bytes`、`TextValue`（UTF-8）与 `Counter`（十进制文本）编码为 Redis 字符串值，而 `get` / `mget` 会以 `CacheValue.Bytes` 返回已存储的值。若将 `CacheValue.StringSet` 传入 `RedisCacheAdapter.set` 或 `set_if_absent`，会返回 `CacheError.Encoding`；操作 Redis 集合请直接使用 `core.redis.commands.sadd`。

## 错误模型 {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // 键不存在或已过期
    | Network(Text)                                          // 后端网络可达性错误
    | Encoding(Text)                                         // 序列化 / 反序列化错误
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // 值超出后端大小限制
    | InvalidKey(Text)                                       // 键违反后端命名约束
    | Backend(Text);                                         // 通用后端特定故障
```

后端通过 `CacheError.TypeMismatch` 的公开字段 `expected` 和 `found` 报告期望类型与实际存储类型。`RedisCacheAdapter` 在转换 `RedisError.TypeMismatch` 时保留这两个字段，直接映射 `NotFound` 与 `Network`，并将 `Auth`、`InvalidReply`、`RedirectLoop` 与 `Backend` 错误封装为 `CacheError.Backend`。

`Display` 与 `Debug` 均为每个变体提供面向日志记录的格式化输出。

## CacheBackend 协议 {#cachebackend-protocol}

每个具体后端都必须实现以下八个 `async` 原语：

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

| 原语 | 用途 |
|---|---|
| `get(&self, key)` | 按键获取值；若键不存在或已过期则返回 `Maybe.None` |
| `set(&self, key, value, ttl)` | 写入带 TTL 的值；覆盖已有条目 |
| `set_if_absent(&self, key, value, ttl)` | 仅在键不存在时写入；写入成功返回 `true` |
| `delete(&self, key)` | 删除键；返回实际删除的键数量（`0` 或 `1`） |
| `mget(&self, keys)` | 批量获取多个键；按请求顺序返回与每个键对应的条目 |
| `incr_by(&self, key, delta)` | 原子递增计数器；键不存在时从 `0` 创建 |
| `expire(&self, key, ttl)` | 更新键的 TTL（`Persistent` 表示移除过期时间）；键不存在时返回 `false` |
| `ping(&self)` | 健康检查往返探测 |

更高层的操作在 `core.cache` 中以独立泛型 `async` 函数的形式提供（而非协议默认方法）：

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>`（先执行 `get`，若存在再执行 `delete`）

可通过 `from_client(client: RedisClient)` 或 `connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]` 构造 `RedisCacheAdapter`（位于 `core.cache.adapters.redis`）。需要注意，当请求有限 TTL 时，`RedisCacheAdapter.set_if_absent` 会依次调用 `set_nx` 与 `pexpire`（即两条 Redis 命令，而非单条 `SET ... NX PX`）。

## 实现状态 {#status}

| 文件 | 状态 | 说明 |
|---|---|---|
| `mod.vr` | **undocumented** | 仅重新导出 |
| `types.vr` | **regression-only** | 协议、值/错误模型及辅助函数 — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | 委托给 `core.redis` |

## 新后端适配器契约 {#adapter-contract-for-new-backends}

如需新增后端 `XYZ`：

1. 添加 `core/cache/adapters/xyz.vr`。
2. 为 `XyzAdapter` 实现 `CacheBackend`。
3. 将连接池、重试、脱敏等协议级关注点委托给底层通用子系统 `core.xyz`。
4. 仅暴露符合 `CacheBackend` 形态的方法。
5. 在 `core-tests/cache/xyz/` 下添加回归测试，针对后端桩（stub）覆盖全套原语。

`CacheBackend` 协议是清晰的能力边界：调用方与具体适配器解耦，而每个适配器只需专注于将 `CacheBackend` 调用翻译到底层客户端。
