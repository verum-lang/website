---
sidebar_position: 7
title: cache
description: 抽象缓存子系统 —— CacheBackend 协议 + 具体适配器（Redis，及未来的 LRU/Memcached）。
status: regression-only
locale: "zh"
canonicalId: "stdlib/cache"
canonicalSha256: "f38d7c00767db2f2"
slug: "/zh/docs/stdlib/cache"
---

# `core.cache` — 抽象缓存子系统 {#core-cache-abstract-cache-subsystem}

`core.cache` 提供了一个与后端无关的缓存接口。使用方只需面向 `CacheBackend` 协议（protocol）编程，并在构造时选择具体的适配器（目前已支持 Redis；随着各适配器落地，还将支持内存 LRU、Memcached 等）。

这种方式将缓存*什么*（协议接口表面）与数据存放在*哪里*（后端实现）分离。同一份调用方代码无需修改即可在不同后端之间切换运行。

## 模块布局 {#layout}

| 文件 | 内容说明 |
|---|---|
| `mod.vr` | 重导出 |
| `types.vr` | `CacheBackend` 协议 + 值/错误模型 |
| `adapters/redis.vr` | 基于 `core.redis` 的适配器 |

组合原则：适配器**绝不**重新实现协议层面的通用逻辑。它们委托给底层的通用子系统（例如针对 Redis 使用 `core.redis`），并仅暴露符合 `CacheBackend` 形态的接口表面。新后端只需放置在 `core/cache/adapters/<name>.vr`，无需修改上游代码。

## 值模型 {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // 原始字节载荷
    | TextValue(Text)                // UTF-8 字符串（通常为 JSON）
    | Counter(Int)                   // 单调计数器 —— 原子 INCR/DECR
    | StringSet(List<Text>);         // 字符串集合（标签 / 失效分组）

@derive(Eq, Clone, Debug)
public type CacheTtl is
    | Persistent                     // 永不过期
    | Seconds(Int { >= 1 })          // N 秒后过期
    | Millis(Int { >= 1 });          // 亚秒级精度
```

变体区分即是契约：存储 `Counter` 的后端暴露原子 INCR/DECR；存储 `StringSet` 的后端暴露集合成员操作；后端**必须**完整往返保留变体标签。

## 错误模型 {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // 键不存在或已过期
    | Network(Text)                                          // 后端可达性错误
    | Encoding(Text)                                         // 序列化 / 反序列化错误
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // 值超出后端限制
    | InvalidKey(Text)                                       // 键违反后端约束
    | Backend(Text);                                         // 通用后端特定失败
```

后端通过 `CacheError.TypeMismatch` 的公开字段 `expected` 和 `found` 报告请求的类型与实际存储的类型。Redis 缓存在转换 `RedisError.TypeMismatch` 时会保留这两个名称。

`Display` 和 `Debug` 会将每个变体格式化以便日志记录。

## CacheBackend 协议 {#cachebackend-protocol}

每个具体后端都需要实现以下原语。更高层次的辅助方法（带类型 get/set、JSON 往返、作用域命名空间）则作为基于这些原语组合而成的默认方法提供：

| 原语 | 用途 |
|---|---|
| `async get(&self, key)` | 按键获取值；若不存在或已过期则返回 `None` |
| `async set(&self, key, value, ttl)` | 存储带 TTL 的值；替换已有键 |
| `async set_if_absent(&self, key, value, ttl)` | 原子性的不存在才写入；成功存储返回 `true` |
| `async delete(&self, key)` | 删除键；返回被移除的键数量（0 或 1） |
| `async mget(&self, keys)` | 原子批量获取；按顺序为每个请求的键返回一个条目 |
| `async incr_by(&self, key, delta)` | 原子计数器递增；若不存在则从 0 创建 |
| `async expire(&self, key, ttl)` | 为已存在的键设置 TTL；若键不存在则返回 `false` |
| `async ping(&self)` | 健康检查往返 |

所有操作均为 `async fn` —— 后端分发是非阻塞的。错误通过 `Result<T, CacheError>` 返回，以便调用方按失败模式进行模式匹配。

## 状态 {#status}

| 文件 | 状态 | 备注 |
|---|---|---|
| `mod.vr` | **未文档化 (undocumented)** | 仅重导出 —— 尚无一致性测试套件 |
| `types.vr` | **仅回归测试 (regression-only)** | 协议 + 值/错误模型 —— [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **未文档化 (undocumented)** | 构建于 `core.redis` 之上；取决于该模块的稳定性 —— 尚无一致性测试套件 |

## 新后端的适配器契约 {#adapter-contract-for-new-backends}

要添加新后端 `XYZ`：

1. 添加 `core/cache/adapters/xyz.vr`。
2. 为 `XyzAdapter` 实现 `CacheBackend`。
3. 将连接池、重试、脱敏等协议级事务委托给通用子系统 `core.xyz`。
4. 仅暴露符合 `CacheBackend` 形态的方法。
5. 在 `core-tests/cache/xyz/` 下添加回归测试，针对后端桩（stub）测试完整的原语集合。

`CacheBackend` 协议就是隔离防火墙：调用方无需关心加载了哪个适配器，`XyzAdapter` 也无需关心哪些调用方在使用它。这是标准库子系统组合的规范模式。
