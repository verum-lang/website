---
sidebar_position: 14
title: "capabilities — 权限门控与边界"
description: "通过 core.security.permission 进行的运行时权限门控、值级能力限制、编译器分类注解的限制以及与运行时标签的区分。"
status: partial
status_detail: "Ring 5 (domain)。core-tests/security/permission 在解释器下通过；值级能力限制与编译器分类注解作为相互独立的机制运行，原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/zh/docs/stdlib/security/capabilities"
---

# 能力、权限门控与分类边界 {#capabilities-permission-gating-and-classification-boundaries}

**Ring 5（`domain`）— `core.security.permission` 运行时门控与语言级能力边界**

Verum 将安全评审中常被混淆的四种机制清晰分离。了解每种机制实际强制执行什么，有助于避免对不受支持的注解产生错误依赖：

| 机制 | 模块 / 语法 | 实际作用 |
|---|---|---|
| **运行时权限路由器** | `core.security.permission` | 通过宿主/解释器的 `PermissionRouter` 路由显式的运行时权限检查 `(PermissionScope, target_id)`，带有缓存决策与遥测计数器 |
| **值级能力限制** | `T with [Read, Write]` | 在类型层收窄某个值上允许执行的操作（绝不授予新权限） |
| **运行时分类标签** | `core.security.labels` | 携带运行时的 `Label` 值以及显式的 `flows_to` / `join` 比较 |
| **编译器分类注解** | `@classification`、`@declassify` | 在升高的 `mls_level` 下执行静态声明与上下文边界检查；与运行时标签相互独立 |

:::warning{title="不存在 core.security.capabilities 模块或 @cap(...) 契约"}
`core.security.capabilities` **不是**标准库模块，`@cap(...)` 也**不是**内置的授权属性。未识别的属性可能会在产生警告的情况下通过编译，而不会强制执行任何策略。请参阅[属性注册表](/zh/docs/reference/attribute-registry)了解受识别的属性，并使用 `core.security.permission` 进行运行时权限检查。
:::

---

## `core.security.permission` — 运行时权限路由器 {#core-security-permission-runtime-permission-router}

`core.security.permission` 公开了通向运行时 `PermissionRouter` 的标准库桥梁。受门控的系统操作——原始系统调用、文件系统访问、网络绑定/连接、进程控制、原始内存操作、密码学宿主 RNG/HSM 调用以及特权时钟——在执行前都会将 `(scope, target_id)` 对路由通过该路由器。`Deny` 决策会将操作短路为结构化的 `PermissionDenied` 错误。

### 快速开始 — 对文件系统与网络操作进行门控 {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

将具体操作封装在返回 `Result` 的辅助函数中：

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

作用域用于划分目标标识符命名空间，使一个命名空间中的决策不会混淆或污染另一个命名空间（例如 `(PermissionScope.Syscall, 99)` 与 `(PermissionScope.FileSystem, 99)` 占用不同的缓存键）。

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| 变体 | 线协议标签 | 典型 `target_id` 约定 |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | 平台系统调用号 |
| `PermissionScope.FileSystem` | `1_u32` | 已解析路径的稳定哈希（`stable_path_id`） |
| `PermissionScope.Network` | `2_u32` | `"host:port"` 的稳定哈希（`stable_address_id`） |
| `PermissionScope.Process` | `3_u32` | 进程 / 信号操作种类 |
| `PermissionScope.Memory` | `4_u32` | 原始内存区域种类或尺寸等级 |
| `PermissionScope.Cryptography` | `5_u32` | 密码学算法或宿主 RNG / HSM 标签 |
| `PermissionScope.Time` | `6_u32` | 特权时钟标识符（例如 `clock_settime`） |

`PermissionScope` 上的方法：

- `name(self) -> Text` — 返回稳定的变体名称（`"Syscall"`、`"FileSystem"` 等）。
- `to_wire_tag(self) -> UInt32` — 将作用域映射为其 `0..=6` 的线协议标签。
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — 反向映射；对未识别的标签返回 `Maybe.None`。

### `PermissionDecision` 与 `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` 将其 `scope`、`target_id` 和 `policy` 字段保持为私有；调用方通过 `.message(self) -> Text` 格式化拒绝信息。

| 类型 | 方法 | 签名 | 行为 |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `Allow` 时为 `true`，`Deny` 时为 `false` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `Deny` 时为 `true`，`Allow` 时为 `false` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | 构造一个 `policy: Maybe.None` 的拒绝结果 |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | 构造一个归因于具名策略规则的拒绝结果 |
| `PermissionDenied` | `message` | `fn(self) -> Text` | 格式化为 `"permission denied: <Scope>(<target_id>)"`，若存在规则归因则附带规则名称 |

### 路由检查与目标 ID 辅助函数 {#routing-checks-and-target-id-helpers}

| 函数 | 签名 | 用途 |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | 兼容 `?` 运算符的惯用权限门控 |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | 无需构造 `PermissionDenied` 的类型化 `Allow` / `Deny` 结果 |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | 无需错误上下文时的布尔快速检查 |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | 底层 `@intrinsic("permission_check_wire")`，返回 `0_u32`（Allow）或 `1_u32`（Deny） |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | 路径字符串的确定性非密码学 FNV-1a 64 位哈希 |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | `"host:port"` 的零分配 FNV-1a 64 位哈希 |

### 路由器可观测性 — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` 无需内存分配即可从路由器读取五个运行时计数器，使测试与生产审计能够验证缓存行为并确认是否执行了宿主策略。

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 基点
    stats.observed_active_policy()
}
```

`PermissionStats` 将其五个计数器字段保持为私有；外部调用方通过 `cache_hits()`、`cache_hit_rate_bps()`、`observed_active_policy()` 或原始 `permission_stats_read_wire(0..=4)` 检查它们：

| 项 | 签名 | 说明 |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | 将五个路由器计数器（`total`、`last_entry_hits`、`map_hits`、`policy_invocations`、`denials`）快照到不透明的 `PermissionStats` 中 |
| `permission_clear_stats` | `fn()` | 将全部五个计数器重置为零，同时保留 `(scope, target_id)` 决策缓存 |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | 返回 `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | 以基点表示的缓存命中率（`0..=10000`；当 `total == 0` 时返回 `0`） |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | 当 `policy_invocations > 0` 或 `denials > 0` 时为 `true` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | 底层 `@intrinsic` 计数器选择器（`0..=4`；越界返回 `0`）与重置 |

### 语义与陷阱 {#semantics-and-pitfalls}

- **默认路由器为全允许（allow-all）。** 除非嵌入方或宿主运行时安装了显式策略，否则 `check_permission` 会返回 `Result.Ok(())`。切勿在未配置宿主策略的情况下假定 `check_permission` 会拒绝操作。
- **热路径缓存。** 对相同 `(scope, target_id)` 的重复检查会命中单条目快速缓存或底层映射。调用 `permission_clear_stats()` 仅重置计数器；已缓存的决策仍然生效。
- **非密码学目标哈希。** `stable_path_id` 与 `stable_address_id` 使用 64 位 FNV-1a 生成快速的确定性缓存键。请先规范化路径（解析 `.`、`..` 与符号链接）再进行哈希，以确保等价路径映射到同一 `target_id`。

---

## 值上的能力限制 {#capability-restrictions-on-values}

该语言提供了一种独立的能力受限类型形式 `T with [Read, Write]`，它描述的是对现有值的限制，而不是向函数授予权限。请参阅[能力衰减](/zh/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)与[能力受限类型](/zh/docs/language/types#capability-restricted-types)。

值级能力限制不进行用户身份认证，也不从运行时安全标签派生权限。应用程序代码必须在执行特权操作之前显式验证凭据并强制执行授权策略。

## 运行时标签与降密 {#runtime-labels-and-declassification}

[`core.security.labels`](/zh/docs/stdlib/security/labels) 提供运行时分类标签。`Labeled<T>` 持有的是运行时的 `Label` 字段，而非类型级标签参数，并且不导出 `declassify` 提取器或自动审计钩子。其 `combine` 回调接收原始值，且不受禁止记录或导出这些值的约束；请直接审查回调的副作用。

## 编译器分类注解 {#compiler-classification-annotations}

编译器对 `@classification` 与 `@declassify` 的处理独立于 `core.security.permission` 以及运行时的 `Labeled<T>` 标签。在分类下行流遍历器（classification down-flow walker）中，函数上的 `@declassify` 会使该函数的函数体被跳过；它不会解包 `Labeled<T>`、不要求运行时权限检查，也不证明释放数据是安全的。

常规编译流水线在升高的 `mls_level` 下强制执行声明检查和上下文边界检查。调用分类遍历器并未集成到该流水线中，其分类旁表（classification sidecar）也不提供词法或导入签名追踪。因此，通过声明检查并不能确立无干扰性（noninterference），也无法阻止所有跨过程信息泄露。

注解读取器与遍历器位于 [`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs) 与 [`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)。在安全评审期间，请将运行时权限路由（`core.security.permission`）、值级能力类型、运行时 `Label` 比较与编译器分类注解视为彼此独立的机制。

## 另请参阅 {#see-also}

- [`core.security.labels`](/zh/docs/stdlib/security/labels) — 运行时分类标签、`flows_to` 与 `join`
- [`core.security.regions`](/zh/docs/stdlib/security/regions) — Tofte-Talpin 区域演算模型
- [安全指南](/zh/docs/guides/security) — 应用程序安全实践
- [能力受限类型](/zh/docs/language/types#capability-restricted-types) — 值级 `T with [...]` 类型语法
- [属性注册表](/zh/docs/reference/attribute-registry) — 受识别的编译器属性
