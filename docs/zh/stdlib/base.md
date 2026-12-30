---
sidebar_position: 1
title: base
description: "Verum 预导入模块（prelude）—— Maybe、Result、Iterator、运算符协议、panic、env 与内部可变性单元。"
status: partial
status_detail: "解释器一致性测试套件已通过 core.base 各子模块（其中 INVENTORY.md 将 base/env 与 base/coercion 标记为 complete，核心类型标记为 partial）；原生 AOT 对等性以及剩余的 iterator/data/display 边界情况仍在各子模块中跟进。"
locale: "zh"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/zh/docs/stdlib/base"
---

# `core.base` — 基础类型与协议 {#core-base-foundational-types-and-protocols}

`core.base` 提供基础核心词汇、运算符与能力协议、迭代模型、内部可变性单元、智能指针、panic/断言辅助工具、环境变量访问、动态 JSON 数据、序列化契约、日志记录、版本控制、模式匹配、重试组合子以及字符串距离算法。

### 选择核心原语 {#choosing-a-core-primitive}

| 需求 | 类型 / 子模块 | 原因 |
|---|---|---|
| 可选值 | `Maybe<T>`（`core.prelude`） | 无需空指针即可显式表达存在（`Some(v)`）或缺失（`None`） |
| 可恢复错误 | `Result<T, E>`（`core.prelude`） | 使用 `?` 与 `try { ... } recover` 进行带类型的错误传播 |
| 单所有权堆装箱或共享句柄 | `Heap<T>`、`Shared<T>`、`Weak<T>`（`core.prelude`） | 确定性堆所有权或引用计数共享 |
| 单线程内部可变性 | `Cell<T>`、`RefCell<T>`、`OnceCell<T>`、`LazyCell<T>`（`core.prelude`） | 受控的可变操作或惰性单次初始化 |
| 动态 JSON 值树 | `Data`、`parse_json`、`to_json`（`core.base.data`） | 无模式（schema-free）JSON 解析、构建与路径遍历 |
| 重试、日志、语义化版本、通配符、模糊匹配 | `core.base.{retry, log, semver, glob, string_distance}` | 按需显式挂载的 Ring 2 实用工具 |

## 快速开始 {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe、Result、Ordering、List 与 assert 均在 core.prelude 中；
    // 更高环的子模块（如 core.base.semver）需显式 mount。
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### 多环分层与 `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` 在 `core/rings.toml` 中横跨四个依赖环：

| 环 | 层级 | `core.base` 成员 |
|---|---|---|
| **0** | `primitive` | `maybe`、`result`、`ordering`、`ops`、`protocols`、`iterator`、`cell`、`memory`、`panic`、`error`、`primitives`、`coercion` |
| **0.5** | `contract` | `base.serde`（无外部依赖的序列化协议） |
| **1** | `platform` | `base.env`（进程参数、环境变量、操作系统查询） |
| **2** | `data` | `base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive` |

:::info{title="core.prelude 自动导入的内容"}
`core.prelude`（内联定义于 `core/mod.vr`）遵循语言纳入定律（Language Inclusion Law）进行**严格精选**——它**不是**对 `core.base.*` 的目录通配导入。它仅自动将语法、类型检查器与 `@derive(...)` 所必需的项引入作用域：`maybe`、`result`、`ordering`、`protocols`、`ops`、`error`、核心 `iterator` 协议/区间/构造器（不包括全部适配器结构体名称）、`panic`、`memory`、`cell`、`primitives`、`coercion`，以及来自 Ring 0 定义模块的 `Text`、`List`、`Map` 和 `Set`。Ring 0 之外的子模块（`base.serde`、`base.env`、`base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive`）均须在使用点显式使用 `mount` 导入。
:::

### `Result` 与 `Maybe` 组合子速查表 {#result-maybe-cheat-sheet}

| 操作 | `Maybe<T>` | `Result<T, E>` | 用途 |
|---|---|---|---|
| 转换内部值 | `m.map(f)` | `r.map(f)` | 在 `Some`/`Ok` 上应用 `f`，保持 `None`/`Err` 不变 |
| 转换错误值 | — | `r.map_err(f)` | 将错误类型 `E` 转换为 `E2` |
| 链式连接可失败步骤 | `m.and_then(f)` | `r.and_then(f)` | 返回另一个 `Maybe`/`Result` 的 flat-map |
| 使用回退值恢复 | `m.or_else(f)` | `r.or_else(f)` | 在 `None`/`Err` 时计算替代的 `Maybe`/`Result` |
| 带默认值提取 | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | 在不触发 panic 的情况下产出 `T` |
| 在 `Maybe` ↔ `Result` 间桥接 | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | 在缺失值与类型化错误之间转换 |
| 早退错误传播 | `m?` | `r?` | 将 `None` 或 `Err(e)` 传播给外层函数 |
| 作用域恢复 | `match m { ... }` | `try { ... } recover \|e\| { ... }` | 跨代码块处理结构化错误 |

### 子模块索引 {#submodule-index}

| 文件 | 环 | 包含内容 |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`、`MaybeIter<T>`、`collect_maybe`、`flatten_maybe`、`flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`、`ResultIter<T>`、`Error` |
| `ordering.vr` | 0 | `Ordering`（`Less`、`Equal`、`Greater`） |
| `ops.vr` | 0 | `ControlFlow<B, C>`、`Try`、`FromResidual`、`Never`、`Residual`、`Drop` |
| `protocols.vr` | 0 | 运算符、比较、格式化、数值、原子及能力协议（`Eq`、`Ord`、`Hash`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`Send`、`Sync`、`Add`..`Shr`、`From`/`Into`、`Deref`/`AsRef`、`Numeric`、`Atomic`、`Formatter` 等） |
| `iterator.vr` | 0 | `Iterator`、`DoubleEndedIterator`、`ExactSizeIterator`、`FusedIterator`、`IntoIterator`、`FromIterator`、`Extend`、惰性适配器、区间与转换器（`Transducer`、`StatefulTransducer`、`Reducer`、`ReduceResult`） |
| `cell.vr` | 0 | `Cell`、`RefCell`、`OnceCell`、`LazyCell`、`Ref`、`RefMut`、`BorrowError`、`BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`、`Shared<T>`、`Weak<T>`、`Cow<T>`、`Pin<T>`、`ManuallyDrop<T>`、`MaybeUninit<T>`、裸指针与分配辅助函数 |
| `panic.vr` | 0 | `panic`、`abort`、`exit`、`assert*`、`debug_assert*`、`unreachable`、`todo`、`catch_unwind`、`catch_unwind_async`、`PanicInfo`、`Location` |
| `error.vr` | 0 | `StackFrame`、`Backtrace`、`ErrorProtocol`、`ErrorChain`、`format_error_chain` |
| `primitives.vr` | 0 | `Int`、`Float`、`Bool`、`Char`、`Byte` 及定长整数/浮点原始类型的固有常量与方法 |
| `coercion.vr` | 0 | 合一器（unifier）强制转换标记协议（`IntCoercible`、`TensorLike`、`Indexable`、`RangeLike`、`BytewiseFfi`、`SizedNumeric`、`ArrayCoercible`） |
| `serde.vr` | 0.5 | `Serialize`、`Deserialize`、`Serializer`、`Deserializer`、`SerdeError`、`SerdeResult<T>` |
| `env.vr` | 1 | 进程参数、环境变量（`var`、`set_var`、`VarError`）、退出状态、平台查询及标准位置 |
| `data.vr` | 2 | `Data` 动态 JSON 风格值树、`DataBuilder`、`DataError`、`parse_json`、`to_json` |
| `log.vr` | 2 | `LogLevel`、`Logger` 上下文协议、`LogRecord`、`LogRecordBuilder`、`NullLogger`、`trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`、`RetryOptions<E>`、`retry_with_strategy`、`retry`、`retry_linear`、`retry_immediate`、`retry_jittered` |
| `semver.vr` | 2 | 语义化版本 2.0.0 `SemVer` 解析器与优先级比较器 |
| `semver_constraint.vr` | 2 | `SemVerConstraint`、`parse_cargo`、`parse_extended`、`parse`、感知预发布版本的范围匹配 |
| `glob.vr` | 2 | Shell 风格通配符模式匹配（`compile`、`compile_with`、`matches`、`GlobPattern`、`GlobError`） |
| `string_distance.vr` | 2 | `levenshtein`、`levenshtein_bounded`、`jaro`、`jaro_winkler`、`closest`、`closest_text`、`closest_n` |
| `coinductive.vr` | 2 | 共递归生产性与互模拟分析（`CorecursiveCall`、`check_productivity`、`ObservationTrace`、`bisimilar_up_to`） |
| *（标识符）* | 2 | 唯一标识符生成器（`Uuid`、`Ulid`、`NanoId`、`Snowflake`）位于 [`core.id`](/zh/docs/stdlib/id)。 |

## 模块状态 {#module-status}

每个 `core.base.*` 模块都带有明确的一致性状态标识，标明已验证覆盖与部分支持范围。该状态是模块公开 API 表面在 `verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）与 `verum test --aot`（Tier 1 LLVM AOT）下由 `core-tests/base/<module>/` 验证得到的真值表。同一份源文件必须同时通过两者——解释器与 AOT 之间的行为分歧本身即视为测试失败（发现契约详见 [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)）。

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单为其最高评级设定的覆盖标准：代数定律由基于属性的测试（property tests）锁定、跨标准库集成已验证、且模块的审计发现均已落地或完成分流。**stable** 模块在这些条件落地后方能晋升为 **complete**——二者并非同义词。 |
| **stable** | 每个公开方法均在 `--interp` 与 `--aot` 下完成一致性测试；代数定律由穷举或大域属性测试锁定；跨标准库集成已验证；可在生产环境中安全依赖。 |
| **partial** | 公开 API 的部分子集已通过一致性测试且稳定；其余部分在 `regression_test.vr` 中通过标记为 `@ignore` 的测试锁定阻碍覆盖的具体缺陷。未被忽略的 API 表面可安全使用，其余问题均在各模块的“已知缺陷”下记录。 |
| **regression-only** | 模块受限于上游标准库或语言级缺陷（如函数 ID 重映射、基于归档的默认方法分派、返回 `&Text` 上的 CBGR（基于能力与代际的引用）代际追踪等）。公开 API 测试未通过——仅存在 `@ignore` 回归测试以锁定缺陷形态。在升级状态前应避免在生产中使用。 |
| **undocumented** | 本参考文档具有权威性，但该模块未接入 `core-tests/` 一致性测试套件。该页面为基于源码的尽力快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此该行不代表任何实测结果。与 **undocumented** 不同之处在于：该模块**已经**接入 `core-tests/`，但自活跃性检查开始要求记录结果以来尚未产生过测试记录。 |

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) —— 单元、属性与集成测试套件在 `--interp` 下通过。`Maybe<T>` 实现了 `Deref`，且裸 `None` 会依据期望类型解析，而非依据最先注册的父类型。 |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) —— 单元、属性、集成、`try` 块与 `Try` 协议测试套件在 `--interp` 下通过。 |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) —— 分派器内联处理 `Int.cmp`、`Float.cmp`（`NaN` 比较结果为 `Equal`）、`Bool.cmp`（`false` &lt; `true`）与 `Text.cmp`。通过引用进行的比较（如 `xs[0].cmp(&xs[1])`、`a.cmp(&record.f)`）与对值进行的比较走同一路径。当存在用户定义的 `implement Display for T` 时，`f"{x}"` 会路由至该实现。 |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖 `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` 表面。 |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) —— 单元、属性、集成与协议无关测试套件在 `--interp` 下通过，覆盖 `Eq`、`Ord`、`Hash`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`From`、`Into` 以及 `Add` 至 `Shr`。 |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) —— 基础、属性、集成、协议无关与回归测试套件在 `--interp` 下通过；单元测试套件中保留一批已记录的延后用例。**转换器（Transducer）端到端可用：** `Transducer.map`、`.filter`、`.filter_map`、`.take_while`、`.identity`、`.inspect` 与 `.compose2` 可通过 `.transduce(…)` 驱动，`.take`、`.drop`、`.drop_while` 与 `.dedupe` 可通过 `.transduce_stateful(…)` 驱动。`Range.reduce_with` 可直接使用；**限制：** 在跨模块 `Iterator` 接收者（`xs.iter()`、`xs.into_iter()`、`Deque.iter()`、`"ab".chars()`）上调用 `reduce_with` 需要先插入中间适配器（如 `.map`、`.take`、`.rev` 或 `.filter`）。 |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) —— `Cell`、`RefCell`、`OnceCell` 与 `LazyCell` 在 `--interp` 下通过。解引用 `RefCell` 守卫（`*rc.borrow()`）与 `LazyCell`（`*cell`）可直接得到内部值；经由 `Ref` / `RefMut` 守卫调用内部值的方法需要显式 `*` 解引用。 |
| `memory.vr`          | **partial** | 解释器与原生后端均已验证 `Heap<T>` 构造、载荷借用与修改、裸指针所有权转移及销毁。[Heap 生命周期测试](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [内存一致性套件](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖 `panic`、`abort`、`exit`、`unreachable`、`todo`、`assert*` 家族、`Location`、`PanicInfo`、`catch_unwind`、`CatchResult` 与 `PanicHook`。 |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖进程参数（`args`、`arg`、`args_count`）、环境变量（`var`、`var_opt`、`set_var`、`remove_var`、`VarError`）、退出码辅助函数以及标准目录访问器（`home_dir`、`user`、`path`、`temp_dir`、`shell`、`locale`）。 |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖七变体 `Data` ADT（`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`）、`DataBuilder`、`parse_json`、`to_json` 与路径遍历。对链式 `.new().set(...).build()` 返回值直接解析方法仍处于部分支持状态；需要时请先将构建出的 `Data` 绑定到带类型的局部变量。 |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖 `SerdeError` 工厂方法、`SerdeResult<T>` 以及 `Serialize` / `Deserialize` / `Serializer` / `Deserializer` 协议。线格式往返测试位于 `core-tests/encoding/`。 |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) —— `StackFrame.new`、相等性比较与格式化已通过；变体载荷格式化与经由 `f"{...}"` 触发的 `Display`/`Debug` 格式化器分派仍处于部分支持状态。 |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖 `LogLevel`（`Trace`..`Error`）、`level_*()` 构造器、`LogRecord`、`LogRecordBuilder` 与 `NullLogger`。直接访问链式 `LogRecordBuilder.new()...build()` 返回值的字段仍处于部分支持状态；请先将构建出的记录绑定到带类型的局部变量。 |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖 `CorecursiveCall`、`ProductivityResult`、`Observation` 与 `ObservationTrace`。通过 `t.steps[i].payload` 直接访问嵌套字段需先将 `t.steps[i]` 绑定到带类型的局部变量。 |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) —— `Int.checked_add` / `checked_sub`、`wrapping_*` 与 `saturating_*` 家族及数值常量（`Int.MAX`、`Int.BITS`、`Float.BITS`、`Float.NAN`、`Float.INFINITY`、`Float.PI`、`Float.MAX`、`Float.MIN`、`Float.EPSILON`、`Float.NEG_INFINITY`）均已通过。在类型转换接收者上调用方法，如 `(n as Byte).count_ones()`，会保留转换后类型的语义。**限制：** 端序转换的 AOT 对等支持仍受限于[字节转换限制](/zh/docs/stdlib/intrinsics#byte-conversion-limitations)；定长整数经由 `saturating_add` 的位宽传播以及 `let` 绑定转换的折叠仍处于部分支持状态。 |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖 `compile`、`compile_with` 以及 `GlobPattern.matches_path` 对 `*`、`**`、`?`、字符类（`[abc]`、`[a-z]`、`[!abc]`）、转义和大小写敏感模式的处理。 |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) —— 单元、属性与集成测试套件在 `--interp` 下通过，覆盖 `IntCoercible`、`Indexable`、`RangeLike`、`TensorLike` 与 `BytewiseFfi` 标记协议以及数值/包装器强制转换格。 |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) —— 单元、属性、集成、预导入与回归测试套件在 `--interp` 下通过，覆盖预导入重导出（`Maybe`、`Result`、`Ordering`、`List`、`Map`、`Set`、`Heap`）、类型别名（`Byte`、`Bytes`、`TextResult`）、版本常量以及 `Eq`/`Ord`/`Clone` 可访问性。已知限制：闭区间 `(1..=10).sum()` 与 `take(&mut x)` 重置语义仍处于部分支持状态。 |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) —— 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖全量与有界 Levenshtein 距离、Jaro 与 Jaro-Winkler 相似度以及 `closest_text` / `closest_n`。通过 `List<(Text, Int)>[i].0` 直接访问元组分量需先通过带类型的局部变量解构。 |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [版本优先级](#semver-semantic-versioning-2-0-0)与版本各部分的只读访问。 |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — 发布时的[版本约束](#version-requirements)与扩展表达式。解析得到的 `SemVerConstraint.Comparator` 保留哪些版本分量被省略的信息。 |
| `retry.vr`           | **partial** | [重试一致性测试](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry)。重试辅助函数返回首次成功的结果，或返回中止该操作的尝试所产生的错误。错误类型无需实现 `Clone` 即可使用。 |

状态表反映当前运行时一致性覆盖情况，而各模块的源码元数据（`lifecycle: Lifecycle.Definition`）记录其在标准库中的声明生命周期。请以上表为准了解当前各后端的覆盖状态。

## 退避重试（`core.base.retry`） {#retry-behavior}

Ring 2（`data`）。使用 `mount core.base.retry.{...};` 显式导入。

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // 从 0 开始计数的尝试索引
}
```

| 变体 | 延迟计算公式（毫秒） |
|---|---|
| `None` / `Immediate` | `0`（两次尝试之间不等待） |
| `Linear { delay_ms }` | 恒定 `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | 带有 `0.5` 抖动因子的 `2.0^attempt` 指数退避，上限为 `max_ms` |

### `RetryOptions<E>` 与组合子 {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

`max_attempts` 参数包含首次调用，且必须至少为 1（在入口处断言）。当仍有后续重试机会时，`retry_with_strategy` 会以当前错误的引用调用 `should_retry`。若返回 `false`，则立即返回该错误且不休眠；若返回 `true`，则休眠 `delay_for_attempt(attempt)` 毫秒（尝试索引从 `0` 开始）并再次调用该操作。在最后一次失败的尝试上，该辅助函数会直接返回该次尝试的错误；`E` 无需实现 `Clone`。

当编译器在单态化（specialization）过程中丢失回调函数的调用约定（calling convention）时，重试操作的原生编译可能会失败。

## 观测轨迹 {#observation-traces}

`ObservationTrace.prefix(n)` 返回一个拥有所有权的轨迹，其中最多包含前 `n` 条观测记录。每条被选中的观测记录都拥有各自独立的标签与载荷文本。在所返回的 `prefix` 仍在使用期间，源轨迹可以继续被读取或离开作用域。长度为 0 的 `prefix` 不包含任何观测记录。

## 方法分派机制 {#method-dispatch-surface}

解释器的方法分派流程结合了多种机制——每种机制各自支撑一类用户代码所依赖的行为。了解特定调用点会触发哪种机制，有助于缩小运行时“method not found（找不到方法）”诊断信息的排查范围。

| 层级 | 分派内容 | 示例 |
|---|---|---|
| **已声明的数值方法体** | 带有源码方法体的精确解析数值方法，会先于原生位宽分派保留其声明契约。 | `USize` 与 `UInt64` 可以为同名方法声明不同的返回类型。 |
| **Tier-0 内联** | 当没有已选定的数值源码方法体优先匹配时，由解释器直接处理的内置原始方法（`Int.cmp`、`Bool.lt`、`Float.partial_cmp`、`Text.eq`、`List.len`、`Map.get` 等）。 | `42.cmp(&43) == Less` |
| **基于接收者类型的限定查找** | 在函数表中查找 `<TypeName>.<method>`；通过接收者堆头部（heap-header）的 `TypeId` 恢复类型名称。 | `MyError.message(&err)` |
| **内置 TypeId → 规范名称回退** | 当接收者携带硬编码的内置 `TypeId`（Range/List/Map/Set/Maybe/Result/...），但 `self.types` 中不存在对应的 `TypeDescriptor` 时，分派器将该 `TypeId` 映射为规范名称（例如 `TypeId(517)` 映射为 `Range`）并重试查找。 | `range.collect()`，其中 `range` 具有区间 `TypeId` |
| **接收者类型覆写（限定名不匹配）** | 当代码生成发出 `T.method`，但运行时接收者实际为另一类型（别名或类型推断漂移）时，分派器改用 `<actual>.<bare>` 重试。 | 在 `Result` 接收者上被代码生成为 `Text.is_err` 的 `r.is_err()` |
| **协议默认方法回退** | 遍历接收者的 `TypeDescriptor.protocols`；对每个实现，尝试调用协议的默认方法体（`<ProtocolName>.<method>`）。 | 在用户定义的 `MyError` 上调用 `err.message()`，其中 `MyError` 执行了 `implement ErrorProtocol` 但未覆写 `message` |
| **Deref 协议自动解引用** | 当堆接收者上的方法分派失败时，沿着 `Deref` 链（最大深度为 4）调用 `deref()` 解包内部值，随后按限定名重试分派。 | 在 `RefMut<List<T>>` 上调用 `refmut.push(item)` |
| **目标类型感知的 `.into()` 重写** | 在代码生成期，若函数表中存在 `T.from`，则将 `let x: T = expr.into()` 重写为 `T.from(expr)`。 | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **唯一裸后缀匹配** | 当裸方法名在整个函数表中唯一存在时（即仅有一个以 `.<name>` 结尾的函数）使用的最后兜底机制；若存在歧义则跳过。 | 未限定的 `it.next()` 解析到唯一的 `*.next` |

数值类型的存储位宽并不决定其方法声明。例如，`USize.to_be_bytes` 声明返回 `List<Byte>`，而 `UInt64.to_be_bytes` 声明返回 `[Byte; 8]`。没有源码方法体的前向声明会保留既有的内置回退实现。这些声明规则保证了每个选定调用的返回契约。源码与解码字节码的 LLVM/JIT 控制同时覆盖可增长列表与紧凑定长数组；常规 AOT 支持仍受[字节转换限制](/zh/docs/stdlib/intrinsics#byte-conversion-limitations)约束。

上表概括了各类分派机制；实际顺序还取决于接收者以及编译器所选定的调用形式。协议默认方法与 `Deref` 转发负责处理未直接解析的调用。“method not found”诊断信息可能意味着所需模块尚未加载、缺少协议实现，或调用名称与归档中的声明不一致。

---

## `Maybe<T>` — 可选值 {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Verum 中对应 `Option` 的类型。用于任何值可能缺失的场景。

### 构造 {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // 或 "42".try_to_int()
```

### 检查 {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // 要求 T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### 解包 {#unwrapping}

```verum
m.unwrap()                 // 若为 None 则 panic
m.expect("must exist")     // 携带消息并 panic
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // 要求 T: Default
```

若 `Maybe<&T>` 中包含一个引用，则 `expect` 返回该引用，其生命周期源于所存储的值。`expect` 将消息参数标记为 `@noescape msg: &Text`，因此局部的 `Text` 错误消息可以在调用方使用返回引用之前离开作用域。

### 转换 {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | 单子绑定（同时提供别名 `flat_map`） |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`。任一层缺失均产生 `None`。 |

### 组合 {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // 互斥：Some/None 或 None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### 与 Result 互操作 {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### 可变操作 {#mutating}

```verum
m.take()                       // -> Maybe<T>，将 *self 置为 None
m.replace(value)               // -> Maybe<T>，将 *self 置为 Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

所存储的引用在经历 `take()` 后仍保留其原始被引用对象。如果将仿射资源（affine resource）放回该槽位，丢弃该 `Maybe` 时会恰好执行一次该资源的析构函数。

### 迭代 {#iteration}

```verum
for x in m.iter() { ... }       // 0 或 1 个元素
for x in m.iter_mut() { ... }
```

### 模块级辅助函数 {#module-level-helpers}

`collect_maybe` 消费一个 `ConsumingIterator<Item = Maybe<T>>`。遇到首个缺失项即返回 `None`；空游标则返回包含空列表的 `Some`。`flatten_maybe_iter` 将同类型的游标消费至耗尽，跳过缺失项并保留存在值的顺序。向任一辅助函数传入 `items.into_iter()` 即可转移列表。

`flatten_maybe(&items)` 借用 `List<Maybe<T>>`，并将每个存在的元素克隆到输出列表中。它要求 `T: Clone`。

### `?` 运算符 {#operator}

在局部 `try` 块之外，`?` 会从最近的返回 `Maybe` 的函数或闭包中向上传播 `None`：

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // 提前返回 None
    Maybe.Some(text.slice(0, space))
}
```

### 常见陷阱 — 意外吞掉缺失状态 {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` 会丢弃“值原本缺失”这一信息。当缺失可能意味着程序错误时，应优先使用 `expect`（并附上精确的说明消息），使 panic 携带诊断价值。

---

## `Result<T, E>` — 可失败值 {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

标准的错误处理类型。按照惯例，`E` 是一个专用的错误和类型（`type ParseError is …`），或在快速原型代码中使用 `Text`。

### 构造 {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### 检查 {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### 转换 {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### 解包 {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug；遇到 Err 时 panic |
| `r.unwrap_err()` | T: Debug；遇到 Ok 时 panic |
| `r.expect("must succeed")` | `@noescape msg: &Text`；不会将返回的借用绑定到 `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`；不会将返回的借用绑定到 `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### 变换 {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // 对 Ok 执行 flatmap（别名：r.flat_map(...)）
r.or_else(|e| recover(e))              // 对 Err 执行 flatmap
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

嵌套 `Result` 的内外两层必须使用相同的错误类型才能调用 `flatten()`。任一层的错误都会原样透传。

### 借用与检查 {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // 在 Ok 上执行副作用并透传
r.inspect_err(|e| log(e))  // 在 Err 上执行副作用并透传
```

### 迭代 {#iteration-1}

```verum
for v in r.iter() { ... }       // Err 时为 0 个元素，Ok 时为 1 个元素
for v in r.iter_mut() { ... }
```

### `Error`（轻量级通用错误） {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

实现了 `Debug + Display + Describable + Eq + Clone`。在引入带类型的错误体系之前非常实用。一旦失败模式趋于稳定，应替换为专用的错误和类型（如 `type MyError is | NotFound | Timeout(Duration)`）。

### `?` 运算符 {#operator-1}

在返回 `Result<_, E>` 的函数或闭包中，`?` 会解包 `Ok`，或在局部 `try` 块之外提前返回错误。当操作数的错误类型为 `F` 且需要转换时，要求 `E: From<F>`；返回的错误为 `E.from(error)`。记录字段及其他表达式类型提示不会改变外层可调用对象的返回类型。

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### 常见陷阱 — 在库代码中使用 `unwrap` {#pitfall-unwrap-in-libraries}

在测试和原型中可以使用 `unwrap`。在库代码中，请优先使用 `?` 并将决策权交给调用方。当你能够明确说明为何 panic 是唯一合理的响应时，使用 `expect("invariant: …")` 是可以接受的。

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

`cmp` 的返回结果，表示全序关系的原语。

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // 字典序链式比较
o.then_with(|| compute())   // 惰性链式比较
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // 从 -1/0/1 解析
```

字典序比较惯用法：

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` 与 `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

`?` 运算符背后的协议。你极少需要直接书写它，但它支撑着自定义的提前返回类型：

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` 将成功输出与失败残余（residual）分离。若要支持提前返回，最近外层函数或闭包的返回类型必须提供匹配的 `FromResidual` 转换；仅为操作数实现 `Try` 本身并不会提供该转换。

标准库在 [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) 与 [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr) 中声明了以下失败转换：

| 操作数 | 可调用对象返回类型 | 传播的失败值 | 所需约束 |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`；错误值被丢弃 | — |

同一个可调用对象内的 `try` 会提供一个局部恢复边界。嵌套闭包保留其自身的返回类型与处理器，不会继承外层可调用对象的恢复作用域。详见[嵌套可调用对象与恢复](/zh/docs/language/error-handling#nested-callables-and-recovery)。

`Never`（别名 `!`）是底类型（bottom type），它可以隐式转换为任意类型，由 `panic`、`exit`、无限循环等返回。

---

## 运算符协议 {#operator-protocols}

实现以下协议即可让你的类型支持相应的语法。定义于 `protocols.vr`：

| 协议 | 语法 | 方法 |
|---|---|---|
| `PartialEq` | `==`、`!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | （标记协议） | 继承自 `PartialEq` |
| `PartialOrd` | `<`、`<=`、`>`、`>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | （可排序） | `cmp(&self, other: &Self) -> Ordering`；`min`、`max`、`clamp` |
| `Hash` | 哈希计算 | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | 隐式按位复制 | 继承自 `Clone`；仅作标记 |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | 离开作用域 | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`、`Mul`、`Div`、`Rem`、`Neg` | 算术运算 | 同理 |
| `BitAnd`、`BitOr`、`BitXor`、`Not`、`Shl`、`Shr` | 位运算 | 同理 |
| `AddAssign`、`SubAssign`、`MulAssign`、`DivAssign`、`RemAssign`、`BitAndAssign`、`BitOrAssign`、`BitXorAssign`、`ShlAssign`、`ShrAssign` | `a += b`、`a -= b`、… | 原地复合赋值 |
| `Length` | `len(x)`、`is_empty(x)` | 容器长度协议 + UFCS 辅助函数 |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | 自动解引用 | `deref(&self) -> &Self.Target` |
| `DerefMut` | 可变自动解引用 | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | 可失败转换变体 | 带有 `Error` 关联类型 |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | 哈希键借用 | `borrow(&self) -> &B` |

诸如 `target = source.clone()` 的赋值语句会检查旧值是否可以被丢弃。若要保留旧值的所有权，请调用 `core.base.memory.replace(&mut target, replacement)` 并使用其返回值；直接调用 `@intrinsic("replace", slot, replacement)` 会强制执行相同的受检槽位写入来源、独占可变槽位、替换值类型检查、调用借用、仿射消耗以及旧载荷来源检查。对于已有的 `Text` 缓冲区，当容量充足时，`target.clone_from(&source)` 会复用其现有内存分配。

克隆 `TypeId` 会保留完整的 64 位标识符，同时也满足 `List<TypeId>` 对元素的 `Clone` 约束。二元组、三元组和四元组——`(A, B)`、`(A, B, C)` 与 `(A, B, C, D)`——只要所有成员类型都实现了 `PartialEq`、`Eq` 和 `Clone`，便同样实现这些协议。

### 数值协议 {#numeric-protocols}

| 协议 | 父协议 | 含义 |
|---|---|---|
| `Zero` | — | 加法单位元：`zero()` 与 `is_zero()` |
| `One` | — | 乘法单位元：`one()` 与 `is_one()` |
| `Numeric` | `Copy + Sized` | 原始整数与浮点数算术运算 |
| `SignedNumeric` | `Numeric` | 有符号算术运算 |
| `Integer` | `Numeric` | 整数算术运算（包括 128 位整数） |
| `SignedInteger` | `Integer` | 有符号整数算术运算 |
| `Atomic` | `Copy + Sized` | 原子操作所允许的底层表示 |

`Integer` 并不蕴含 `Atomic`。泛型原子算术与位运算需要同时具备两个约束：`T: Atomic + Integer`。目标平台支持情况仍需单独判断：请使用 `target_has_atomic<T>()` 查询当前选定的执行目标。

### 能力协议 {#capability-protocols}

| 协议 | 含义 |
|---|---|
| `Sized` | 显式固定内存布局能力 |
| `Send` | 可安全跨线程转移所有权 |
| `Sync` | 可安全跨线程共享 `&Self` |
| `Unpin` | 未被结构化固定（pin） |
| `Any` | 通过 `type_id(&self) -> TypeId` 获取运行时类型标识 |

`Send` 和 `Sync` 会自动派生；在泛型约束中可通过 `!Send` / `!Sync` 显式退出（`fn f<T: Send + !Sync>(x: T)`）。

`Sized` 实现随原始类型一同声明。记录类型并不会仅仅因为其字段具有已知大小而自动获得该协议。

### 错误协议 {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### 标准库提供的实现 {#implementations-the-stdlib-provides}

| 协议 | 适用类型 |
|---|---|
| `Numeric` | 所有原始整数类型 + 所有 `Float*` |
| `Integer` | 所有原始整数类型 |
| `SignedInteger` | `Int8..Int128`、`Int`、`ISize` |
| `Atomic` | 8、16、32 与 64 位原始整数及其别名，以及 `Bool`；不包含 128 位整数 |
| `Hasher` | `DefaultHasher`（基于 FxHash，核心为 `wrapping_mul`） |

自定义 `Hasher` 只需实现 `write_byte` 以更新内部状态，并实现 `finish` 以读取哈希值。默认的 `write` 按顺序处理字节切片；默认的 `write_int` 按小端序依次喂入全部八个字节。批量实现可以特化 `write`，同时保持与连续调用 `write_byte` 完全一致的结果。

### Display + Debug + Eq 三元组 — 错误类型契约 {#the-display-debug-eq-triple-error-type-contract}

标准库中每个名称以 `Error` 结尾的公开类型（以及所有跨模块边界传递的状态机 / 状态 / 结果类型）均同时实现 `Display`、`Debug` 和 `Eq` **这三项协议**。该契约在约 280 个标准库错误类型中得到强制执行，涵盖 async、base、collections、compress、database/{common,sqlite,mysql,postgres}、encoding、intrinsics、io、mem、mesh/{k8s,xds}、meta、net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}、runtime、security、sys/{common,linux,darwin,windows,signal}、text 与 time。

为什么必须同时具备这三者：

  * **`Display`** —— 面向用户的消息，路由至 `print(...)`、`panic(...)`、错误渲染器、日志行以及网络协议错误正文。应为小写/句首大写的自然语言消息，不包含内部符号名。例如 `"connection refused: 127.0.0.1:5432"`。

  * **`Debug`** —— 结构化日志载荷，路由至 `core.base.log.{trace,debug,info,warn,error}`、`f"{:?}"`、快照序列化器与类似 gdb 的调试转储。采用可往返还原为源码字面量构造器的符号形式表示。例如 `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`。

  * **`Eq`** —— 模式测试纪律：测试中的 `assert_eq(err, ExpectedKind)`、重试逻辑中的 `if err == NetworkError.Timeout { … }`、以及去重工作流中的 `Set<MyError>`。

按错误类型形态分类的实现配方（四种规范模式）：

```verum
// 模式 1 — 全单元变体。使用整数标签辅助函数，避免在单变体类型上
// 使用成对 match 时遇到的路径类型混淆问题。
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// 模式 2 — 单元变体与带载荷变体混合。直接成对匹配，
// 对载荷分支重命名绑定字段，并用通配分支兜底跨变体情况。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// 模式 3 — 单变体单元类型。平凡 Eq；刻意避开 `(SoleVariant, SoleVariant) => true`
// 写法，以免类型检查器将裸变体名当作路径类型查找。
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// 模式 4 — 多字段记录形式错误。逐字段比较，实现结构相等性。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

何时**不应**添加 `Eq`：

  * 错误类型包装了协议对象（`Heap<dyn Error>`、`List<Heap<dyn Error>>`）。`Error` 协议有意不继承 `Eq`——通过 `.message()` 文本比较两个协议对象会把伪装成结构相等性的预言机泄漏（oracle leak）引入系统。请延后实现 `Eq` 并附上行内理由注释。

  * 错误携带了 `Span` 类型的载荷（或任何 `Eq` 实现不稳定、依赖位置的类型），导致结构化的 span 比较在重新解析之间产生假阴性。应仅比较有意义的字段，并在注释中说明省略原因。

---

## `Iterator` 与适配器 {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60 余个默认方法
}
```

### 消费型方法（终端操作） {#consuming-methods-terminal}

默认的 `collect<C>()` 会消费游标并调用选定的 `C.from_iter` 实现。双端队列（deque）会保留游标产出元素的顺序。例如，将 `12`、`40` 和 `21` 收集到 `Deque<Int>` 中，会按该顺序得到这些值。只要原始被引用对象依然存活，引用的集合就可以比游标活得更久。保留元素的工厂不能返回指向已消费游标字段的引用；忽略游标的工厂则可以返回自身的空集合。

`last()` 会消费其游标。空游标返回 `Maybe.None`。对于诸如 `[8, 13]` 的列表，`list.iter().last()` 返回指向最后一个元素 `13` 的引用；在使用该引用期间，列表必须保持存活。自定义游标同样可以返回从调用方接收到的引用。指向被消费游标自身所拥有存储的引用不能逃逸该调用。泛型函数可以跨模块边界转发这一操作，调用方必须保证提供最后一个元素的存储继续存活。

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

默认的 `fold(initial, step)` 对空游标返回 `initial`。对于每个元素，它以当前累加器与该元素调用 `step`，并将返回值传递到下一次调用。因此，`fold` 可以返回来自初始累加器、某个元素或回调捕获值的引用；提供该引用的存储必须在结果使用期间保持存活。

对于产出调用方所提供引用的 `OneItem` 类型游标，下面的 `fold` 会选出最后一个元素：

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

默认的 `reduce(step)` 会调用一次 `next()`。若游标为空，结果为 `Maybe.None`；否则将第一个元素与 `step` 传给游标的 `fold`，并将结果包装在 `Maybe.Some` 中返回。自行实现了 `fold` 的游标将由其自身的 `fold` 控制剩余元素的合并方式。

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

默认的 `try_fold(initial, step)` 对空游标返回 `Result.Ok(initial)`。成功的步骤会提供下一个累加器；遇到首个 `Result.Err` 时，该方法立即返回该错误，不再请求下一个元素。只要被引用对象的生命周期长于返回结果，错误值中也可以携带来自元素的引用。

默认的 `partition(predicate)` 使用 `Default.default()` 创建两个累加器。第一个累加器接收满足谓词的元素，第二个接收其余元素。每个被接受的元素都通过 `extend_one` 添加。

默认的 `unzip()` 使用 `Default.default()` 启动两个累加器。对于每一对元素，它用第一个值对左累加器调用 `extend_one`，用第二个值对右累加器调用 `extend_one`。两个累加器均按游标顺序接收各自的元素。

自由函数 `unzip(cursor)` 返回两个列表。它直接轮询游标，并按输入顺序将每个分量移入对应列表；而调用 `cursor.unzip()` 则会使用为该游标选定的实现。对于遍历 `(Int, &Int)` 对的拥有所有权的列表游标，第一个列表包含整数，第二个包含原始引用，其被引用对象必须在这些引用使用期间保持存活。

默认的 `try_collect()` 对每个 `Result.Ok` 元素调用 `extend_one`，并在游标耗尽时将累加器包装在 `Result.Ok` 中返回。收集过程在遇到首个错误时停止，并在 `Result.Err` 中返回该错误值。

默认的 `sum()` 从 `Self.Item.zero()` 开始按顺序累加每个元素；默认的 `product()` 从 `Self.Item.one()` 开始按顺序累乘每个元素。空游标返回相应的单位元。两者都会直接调用 `next()`，即使在覆写了 `fold` 的游标上也是如此。

默认的 `sum_by(map)` 与 `product_by(map)` 会按游标顺序以每个元素的共享引用调用一次 `map`，并从结果类型的加法或乘法单位元开始计算。对于产出 `4, 3, 2, 1` 的游标，下面的映射器会得到和 `14` 与积 `120`；空整数游标分别返回 `0` 和 `1`。

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

映射器可以转发早已存储在元素中的引用（只要其被引用对象长于结果生命周期），但指向临时元素自身字段的引用不能逃逸该调用。携带共享引用的自定义累加器记录在 `sum_by` 期间在解释器中可能触发类型化的析构错误。

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> 任意 C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool（遇到 false 短路）
.any(|x| pred(x))        // -> Bool（遇到 true 短路）
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

传入 `try_find` 的谓词按输入顺序借用每个元素一次。返回 `true` 时产出 `Result.Ok(Maybe.Some(item))`；游标耗尽时返回 `Result.Ok(Maybe.None)`。首个错误会立即终止搜索。只要目标对象依然存活，错误中可以携带早已存储在元素中的引用；但若错误借用了临时元素的内联字段，即便调用方立即读取该错误，编译器也会拒绝。

单结果极值方法返回具有胜出值或键的首个元素。空游标返回 `Maybe.None`。单元素游标无需调用比较器或键函数即可直接返回其元素。对于之后的每个元素，`min_by` 和 `max_by` 会将候选元素作为第一参数、当前胜出元素作为第二参数传入；按键方法则分别为这两个元素计算键进行比较。

例如，考虑依次具有键 `2, 1, 4, 1, 4` 的五条记录。按常规顺序，`min()` 返回第二条记录，`max()` 返回第三条记录；若比较器按从大到小排序，则结果反转。比较器在这五条记录上共运行四次。

游标可以产出包含外部数据引用的记录。只要被引用对象生命周期长于结果，极值方法就能返回该记录；类型检查器会拒绝返回借用自被消费游标自身字段的元素。

`List<Int>.iter()` 产出 `&Int`，因此该游标的键函数接收 `&&Int`。需两次解引用以比较整数。在下面的列表中，`low` 为 `1`，`high` 为 `3`。

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

同一游标的比较器接收两个 `&&Int` 参数。例如，`l.iter().min_by(|a, b| (*(*a)).cmp(*b))` 比较底层整数并返回指向 `l` 的引用；列表的生命周期必须长于该引用。

在双端迭代器上，`items.rev().fold(initial, combine)` 会调用 `items.rfold(initial, combine)`；反向同理，`items.rev().rfold(initial, combine)` 会调用 `items.fold(initial, combine)`。反转迭代器将初始值与回调传递给选定的方法。对于产出数字 `1, 2, 3` 的默认折叠迭代器，使用初始值 `0` 和回调 `|acc, digit| acc * 10 + digit` 对反转迭代器执行折叠将得到 `321`。

默认的 `is_sorted()`、`is_sorted_by(compare)` 与 `is_sorted_by_key(key)` 会在遇到首对乱序元素时停止。空迭代器视为已排序。比较器先接收较早的元素。键函数会对每一对相邻元素的两个成员各运行一次，因此对于输入 `1, 3, 2`，它会依次见到 `1, 3, 3, 2`。默认的 `is_partitioned(predicate)` 会在遇到首个“紧跟在不匹配元素之后的匹配元素”时停止。

默认的 `min_max_by_key(f)` 通过 `Ord.cmp` 比较缓存的键。键相等时保留输入顺序中靠前的元素。对于非空游标，它对第一个元素调用两次 `f`，对之后每个元素调用一次；空游标完全不调用 `f`。缓存键中的任何引用都必须在游标推进期间保持有效。对于包含字段 `score: &Int` 和 `serial: Int` 的记录，包含 `reading.score` 的键保留原始引用；而包含 `&reading.serial` 的键会被搜索操作拒绝，因为它可能在元素被丢弃后仍持有该键。

默认的 `min_max()` 在一次遍历中同时找出两个极值。对于整数 `7, 2, 6, 9, 1, 4`，它返回 `Maybe.Some((1, 9))`。仅含 `7` 的游标返回 `Maybe.Some((7, 7))`，空游标返回 `Maybe.None`。

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### 适配器方法（惰性 — 返回新迭代器） {#adapter-methods-lazy-return-new-iterators}

构造循环迭代器（cycle）会调用游标的 `clone()`，并将原始游标与副本一同保存。游标可以复制指向外部数据的引用；若其 `clone` 获取了原始游标内联字段的地址，编译器将拒绝构造。泛型重启步骤在替换当前活动游标时无法通过严格类型检查。

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — 外层元素需实现 IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — 产出 (Int, Item)
.peekable()                   // PeekableIter — 增加 .peek()
.dedup()                      // DedupIter — 去除连续重复项
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — 附带副作用的透传
.fuse()                       // FuseIter — 遇到 None 后始终保持 None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — 最多 n 个元素的不重叠分组
.windows(n)                   // WindowsIter — 滑动窗口
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — 产出 (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — 遇到 None 即停止
.by_ref()                     // ByRef — 借用迭代而不消费原迭代器
```

`take_while` 会丢弃首个未通过谓词的元素并在该处结束；若其源游标返回 `Maybe.None`，它同样结束。`skip_while` 会产出首个未通过谓词的元素及其后的所有元素；跳过期间遇到的暂时性结束仍会使谓词保持激活状态。

`successors(first, f)` 从 `first` 开始依次产出元素。每一步以当前元素的共享引用调用一次 `f`，保存后继值并按值产出当前元素。空种子不产出任何元素。对已耗尽的游标执行后续轮询不会再调用回调。丢弃部分消费的游标会同时丢弃其待产出的元素。只要目标依然存活，后继元素可以携带早已存储在前驱元素中的引用。

`dedup()` 产出每段连续相等元素的第一个元素，保存一份克隆用于比较，并丢弃被跳过的元素。一旦产出一个元素，下界大小即降为 0，因为剩余所有元素都可能与已保存的元素相等。

`pairwise()` 在构造时轮询其源游标一次。每对结果包含保存的前一个元素以及来自源游标的下一个元素，随后游标会克隆该下一个元素供下一对使用。空源和单元素源不会产出任何元素对。

`map_while(f)` 在源游标或回调首次返回空结果时结束。之后的轮询将保持为空，且绝不会再调用源游标或回调。

当 `chain` 向前推进至第一个游标末尾时，它会丢弃第一个游标并继续消费第二个游标；从后端推进时则先轮询第二个游标。`fuse` 在任一端首次遇到空轮询时即丢弃内部游标，后续轮询始终保持为空。

`peekable().peek()` 借用下一个元素，而 `peek_mut()` 允许调用方修改它。重复窥视会复用同一个元素；下一次调用 `next()` 将取走缓存元素及其当前值。空轮询同样会被缓存；在 `next()` 交付该空结果后，后续轮询会恢复底层游标。丢弃适配器时会同时丢弃仍在其缓存中的元素。

`chunks(n)` 将连续元素移入最多包含 `n` 个元素的列表中，并在最后产出一次可能不足 `n` 个的收尾分组。当源游标首次返回 `Maybe.None` 后，游标保持耗尽状态。块大小 `n` 必须为正数。

若元素类型实现了 `Clone`，可使用 `windows(n)` 从游标读取包含 `n` 个元素的重叠分组。每个完整窗口会将其元素克隆到一个新列表中；首个窗口之后，每个新源元素使窗口向前滑动一个位置。短于窗口长度的源游标返回 `Maybe.None`。

`zip_longest(other)` 独立轮询两个游标。一旦某一方结束，其在后续每一对中的位置均填充为 `Maybe.None`；当双方都结束时，拉链游标结束。

`step_by(n)` 产出首个元素并丢弃两次产出之间跳过的元素。`inspect(f)` 按调用方读取的顺序将每个产出的元素借出给回调一次，回调返回后调用方收到同一元素。

`cloned()` 对从任一端产出的每个引用调用一次元素的 `Clone.clone`；空轮询跳过克隆。`cycle()` 会保存起始游标的一份克隆；当当前游标结束时，它丢弃该游标并对新克隆执行一次轮询，若该轮询为空则返回 `Maybe.None`。

`enumerate().next_back()` 在从后端轮询前会读取内部游标的精确长度（即使在空游标上也是如此）。反向读取保留与正向读取相同的从零开始的索引。

`scan(state, f)` 在内部游标产出元素时调用 `f`。回调可以修改保存的状态并返回 `Maybe.None`，后续轮询将继续使用更新后的状态。

`filter(predicate)` 持续测试元素直到找到满足条件的一项进行产出。谓词接收每个被访问元素的共享引用。在双端游标上，`next_back()` 按逆序测试元素。

当内部游标为双端且具有精确大小时，`take(n).next_back()` 会产出前 `n` 个元素中剩余的最后一个元素，并在返回前丢弃超出该前缀的任何元素。若 `skip(n)` 在跳过期间遇到 `Maybe.None`，该次轮询也会计入 `n`，后续调用会继续跳过剩余次数。

`flat_map(f)` 按顺序读取 `f` 返回的每个游标。每当到达一个外层元素时运行一次回调；当当前内层游标首次返回 `Maybe.None` 时，再读取下一个外层元素。若外层游标已 fused（耗尽后恒空），则生成的游标同样是 fused 的。

`flatten()` 对每个外层元素调用 `into_iter()` 并按顺序产出内层元素。内层游标首次返回 `Maybe.None` 即结束该内层游标。即使内层游标在 `Maybe.None` 后仍可恢复，已 fused 的外层游标也会使扁平化后的游标保持 fused。

`intersperse(separator)` 返回的游标会在每对相邻元素之间克隆一次所存储的分隔符；`intersperse_with(make_separator)` 则在相同位置调用所提供的工厂函数。空输入和单元素输入不使用分隔符。两个适配器均会在产出分隔符前读取下一个元素，并将其保留供下一次调用使用。

`interleave` 先从第一个游标读取，再从第二个游标读取，在两者均有元素产出时交替进行；当其中一个耗尽时，另一个提供剩余元素。两个元素类型相同的 fused 游标会产出一个 fused 游标。例如，将 `1, 2, 3` 与 `7` 交织将产出 `1, 7, 2, 3`。

### 惯用链式调用 {#idiomatic-chains}

```verum
// 0..100 中奇数的平方和
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// 大于 1000 的第一个质数
let p = count_from(1001).find(|n| is_prime(n));

// 对已排序列表去重并以逗号拼接
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// 按长度分组生成 Map<Int, List<Text>>
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### 转换器（`Transducer`、`StatefulTransducer`、`Reducer`、`ReduceResult`） {#transducers-transducer-statefultransducer-reducer-reduceresult}

转换器（Transducer）以独立于底层数据源或累加器的方式组合序列变换，并通过二阶多态（rank-2 polymorphic）步进函数（`fn<R>(...)`）在单趟遍历中执行。这四个类型——以及 `Continue` 和 `Reduced` 构造器——均由 `core.base` 重导出。

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// 方法：unwrap(self) -> R、is_reduced(&self) -> Bool、map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* 二阶多态步进变换 */ };
public type StatefulTransducer<A, B, S> is { /* 初始状态 + 有状态二阶变换 */ };
```

#### 无状态与有状态转换器工厂（`Transducer` 模块） {#stateless-and-stateful-transducer-factories-transducer-module}

| 工厂方法 | 结果类型 | 行为 |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | 包装自定义的二阶步进变换。 |
| `Transducer.identity()` | `Transducer<A, A>` | 原样透传所有元素。 |
| `Transducer.map(f)` | `Transducer<A, B>` | 对每个元素应用 `f: fn(A) -> B`。 |
| `Transducer.filter(pred)` | `Transducer<A, A>` | 保留 `pred(&item)` 为 `true` 的元素。 |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | 使用 `f: fn(A) -> Maybe<B>` 映射并丢弃 `Maybe.None`。 |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | 在 `pred(&item)` 成立期间传递元素，随后发出 `ReduceResult.Reduced` 信号。 |
| `Transducer.inspect(f)` | `Transducer<A, A>` | 调用 `f(&item)` 而不改变数据流。 |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | 先组合 `first: Transducer<A, B>` 再组合 `second: Transducer<B, C>`。 |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | 从左到右折叠 `List<Transducer<A, A>>`。 |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | 至多产出 `n` 个元素后提前停止。 |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | 跳过前 `n` 个元素。 |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | 跳过开头满足 `pred` 的元素。 |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | 丢弃连续重复元素（`A: Eq + Clone`）。 |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | 将每个元素与其从零开始的索引配对。 |

可使用 `StatefulTransducer.new(initial, transform)` 构建自定义有状态转换器，并使用 `into_parts()` 拆解。通过 `Iterator` 驱动转换器：

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R`（在遇到 `ReduceResult.Reduced` 时短路退出；注意当前跨模块 `Iterator` 接收者在调用 `reduce_with` 前需要先经过一个中间适配器）

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### 常见陷阱 — 重复使用已消费的迭代器 {#pitfall-re-using-a-consumed-iterator}

除非实现了 `Clone`，否则迭代器只能消费一次。若只想消费迭代器的一部分并在之后继续迭代，请使用 `.by_ref()`。

### 迭代器构造器与反向适配器 {#iterator-constructors-and-reverse-adapter}

`core.base` 从 `core.base.iterator` 重导出了独立的迭代器构造器与类型：`range`、`range_inclusive`、`empty`、`once`、`once_with`（`OnceWith`）、`repeat`、`repeat_n`、`repeat_with`（`RepeatWith`）、`count_from`、`from_fn`、`unfold`、`successors` 以及双端反向适配器 `Rev`。

---

## Cell（内部可变性） {#cells-interior-mutability}

### `Cell<T>` — 基于复制，`!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // 要求 T: Clone
c.replace(100);      // 返回旧值
c.take();            // 返回值并留下 Default（要求 T: Default）
c.update(|v| v + 1); // 原地应用函数
```

### `RefCell<T>` — 运行时借用检查，`!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // 若存在任何活跃借用则 panic
    w.push(1);
}
{
    let r = rc.borrow();           // 若存在活跃的可变借用则 panic
    print(f"{r.len()}");
}

// 不会 panic 的变体：
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — 单次写入 {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — 惰性求值 {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // 首次调用时计算并缓存
```

### 协议实现 {#protocol-implementations}

| 类型 | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | —（内部可变性） | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | —（内部可变性） | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | 是 | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` 和 `RefCell` 刻意**省略了 `Hash`**——内部可变性会让包含的值（进而其哈希值）在插入与查找 `Map<Cell<T>, V>` 的间隙发生变化，从而破坏映射表的不变式。`OnceCell<T>` 是单次写入的：一旦 `set()` 成功，`Eq` 和 `Hash` 看到的将永远是同一个值，因此 `Hash–Eq` 不变式成立，`Map<OnceCell<T>, V>` 是健全的。

`Cell` / `OnceCell` 的 `Display` 会透明委托给内部值的 `Display`；这层包装对面向用户的渲染不可见。`RefCell` 的 `Display` 在没有活跃可变借用时行为相同，否则会回退到哨兵文本 `<borrowed>`（因为与可变借用并发地发出用于 `fmt` 的共享借用会违反动态借用检查；打印哨兵文本优于在格式化器机制内部直接 panic）。

线程安全的对应类型请参阅 [`core.sync`](/zh/docs/stdlib/sync)（`AtomicInt`、`Mutex`、`RwLock`、`OnceLock`）。

---

## Heap、Shared、Cow 与 Pin {#heap-shared-cow-pin}

| 类型 | 语义 |
|---|---|
| `Heap<T>` | 独占堆分配；受 CBGR 追踪 |
| `Shared<T>` | 原子引用计数；若 `T: Send + Sync` 则实现 `Send + Sync` |
| `Weak<T>` | 指向 `Shared<T>` 的非拥有型引用（用于打破引用环） |
| `Cow<T>` | 写时克隆（clone-on-write）—— 在调用 `.to_mut()` 前保持借用 `&T` |
| `Pin<T>` | 包装一个值并提供对其的共享访问 |
| `ManuallyDrop<T>` | 包装 `T` 以阻止自动调用析构函数（drop） |
| `MaybeUninit<T>` | 包装可能未初始化的内存；用于安全初始化 |

### `Heap<T>` {#heap}

一个 `Heap<T>` 拥有一处堆分配。按值传递该所有者会转移所有权。要借用其载荷，`as_ref()` 和 `as_mut()` 会将所有者中存储的代际（generation）和纪元（epoch）与分配头部进行比对，不匹配则会触发 panic。

**构造**

```verum
Heap.new(value: T) -> Heap<T>                          // 内存不足时 panic
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // 按全 0 位模式初始化
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // 不触发 panic
```

`Heap.new_default()` 与 `Heap<T>` 的 `Default` 实现会分配由 `T.default()` 返回的值。记录类型可以通过其 `Default` 实现提供各自的初始字段值。

**解引用（受 CBGR 检查）**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // 通过 Deref 协议隐式解引用 — 执行相同的 CBGR 检查
```

**取出或转移载荷**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` 将值移出并释放堆分配。`into_raw()` 使堆分配保持存活并将释放责任转移给调用方；要重新收回所有权，请在 `unsafe` 块中使用 `into_raw()` 返回的指针调用一次 `Heap.from_raw(p)`。`leak()` 消费所有者并返回一个可变引用；所有者离开作用域后，该分配依然保持存活。

**CBGR 自省**

使用以下方法检查所有者及其分配头部：

```verum
h.generation()         -> UInt32     // 构造时缓存的代际值
h.epoch()              -> UInt16     // 构造时缓存的纪元值
h.is_valid()           -> Bool       // gen 与 epoch 均与头部一致
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // 以原子语义（Acquire）重读头部
h.current_epoch()      -> UInt16     // 从头部重读纪元
h.header_epoch()       -> UInt32     // current_epoch 的别名（UInt32 形态）
h.capabilities()       -> UInt16     // 头部能力位
h.header_size()        -> Int        // CBGR 头部字节大小（32）
```

`generation()` 与 `epoch()` 读取所有者上存储的值；`header_generation()` 与 `current_epoch()` 则以 acquire 内存序从分配头部读取相应的值。

**协议实现**

| 协议 | 约束 | 行为 |
|---|---|---|
| `Deref` / `DerefMut` | 始终实现 | `*h` 调用 `as_ref` / `as_mut`（受 CBGR 检查） |
| `Drop` | 始终实现 | 当风险域未激活时走快速路径直接执行载荷析构与 `cbgr_dealloc`；否则委托给 `core.mem.hazard.retire_cbgr_with_drop`，立即撤销代数并在任意 `HazardGuard` / `ThinRefGuard<T>` 固定该块期间推迟载荷析构与物理释放。 |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` —— 独立的堆分配 |
| `Debug` | `T: Debug` | 包装渲染为 `Heap(<inner>)` |
| `Display` | `T: Display` | 透明转发 —— 委托给 `T.fmt`，包装层不可见 |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` 与 `Weak<T>` {#shared-and-weak}

```verum
// `new` 是此处唯一的关联函数；其余均为方法。
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

对弱引用句柄进行值复制与显式调用 `clone()` 都会各自增加一个弱引用观察者。将该句柄存入记录也会为该记录赋予独立的观察者。在最后一个强所有者被丢弃后，现有观察者仍可被复制，且它们的 `upgrade()` 调用会返回 `Maybe.None`。

`Weak<T>` 具备基于身份的 **`Eq`** 与 **`Hash`**——当且仅当两个 `Weak<T>` 源自同一个 `Shared<T>` 分配（匹配的 `pointer + generation + epoch`）时，它们才判定为相等。这是弱引用句柄唯一健全的相等性定义：若要比较内部值，就需要先升级再解引用，但在比较中途如果有另一线程丢弃了最后一个 `Shared`，升级就可能失败，从而破坏传递性。基于身份的相等性让 `Map<Weak<T>, V>` 能够正常工作（用于打破循环的缓存、弱键观察者注册表等）。`Weak<T>` 的 `Debug` 输出渲染为 `Weak { gen: N, epoch: M, alive }` 或 `… dropped }`，以便在事后转储中不泄漏裸指针。

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // 若处于 Borrowed 状态则克隆
```

### `Pin<T>` {#pin}

`Pin<T>`（`public type affine Pin<T> is { storage: Heap<T> }`）在 `Heap<T>` 堆分配中持有其载荷，即使包装器被移动，载荷的地址也保持稳定。对于任意 `T`，通过 `get_ref()` / `as_ref()` 进行共享访问均会将载荷保持在原位。

`pin.set(value)` 要求 `T: Unpin`。它写入新值并返回旧值。调用方接管旧值的所有权，且当 `T` 为线性类型时必须消费它。调用 `pin.into_inner()` 会提取载荷（同样要求 `T: Unpin`）。

### 裸指针与内存辅助函数 {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // 内存泄漏
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // 原地交换两个值
copy(dst, src, count)                          // 支持重叠内存的拷贝
copy_nonoverlapping(dst, src, count)           // 非重叠内存拷贝
memcmp(a, b, count)                            // 原始字节比较
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // 可失败分配
try_realloc(ptr, old_layout, new_size)
```

### 协议实现 — Display 透明转发，Debug 保留包装 {#protocol-implementations-display-is-transparent-debug-is-wrapped}

`core.base.memory` 中的智能指针类型在 **Display** 与 **Debug** 之间刻意保持如下不对称性：

| 类型 | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` —— 包装不可见 | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` —— 包装不可见 | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` —— 不可见 | `Borrowed(<inner>)` / `Owned(<inner>)` |

**设计理由**：

  * `Display` 面向**用户端渲染**——`print(x)`、`f"…{x}…"`、网络协议错误正文、日志行。盒式指针在这一层概念上应当不可见：`print(Heap.new(42))` 应当输出 `42`，而不是 `Heap(42)`。

  * `Debug` 面向**结构化日志载荷**——`core.base.log.{trace,debug,info,warn,error}`、`f"…{x:?}…"`、类似 gdb 的转储、快照序列化器。在此处包装层**本身就是信息**：区分 `Heap("hello")` 与裸 `"hello"` 能够在故障分析时分辨出该值究竟是“堆上拥有”还是栈上值。

这种划分与上文的 [Display + Debug + Eq 三元组契约](#the-display-debug-eq-triple-error-type-contract)保持一致——每个公开的标准库指针类型均提供 `Display + Debug + Eq + Hash + Clone + Default + Ord`（受内部类型的约束控制）。

完整的内存原语请参阅 [`mem`](/zh/docs/stdlib/mem)。

---

## `panic` 与断言 {#panic-and-assertions}

### 触发 Panic {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // 立即中止；不执行栈展开
exit(code) -> !
```

### 断言 {#assertions}

核心断言——始终启用，失败时触发 panic：

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

扩展断言（为高质量参考测试而引入——见 **[工具链 → 测试](/zh/docs/tooling/testing)**）：

```verum
// 带容差的浮点数比较 —— 请用它替代对 Float 类型值的 assert_eq；
// 在算术运算之后，直接的 IEEE-754 精确相等几乎从来不是你想要的。
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// 闭区间检查：若 v < lo 或 v > hi 则失败。
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// 对 &List<T> 进行升序排序检查。O(n)。
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// 成员包含检查。O(n) 线性扫描。
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// 期望闭包触发 panic。当且仅当它 panic 时成功；若闭包正常返回则断言失败。
// 基于 catch_unwind 实现。
assert_panics<T>(f: fn() -> T, msg: Text)
```

仅调试模式变体——在 release 构建中会被剥离：

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### 标记函数 {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### 捕获 Panic {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

当回调内部需要 `await` 异步工作时，请使用 `catch_unwind_async`。正常返回产出 `Result.Ok(value)`；若 panic 沿该回调栈展开，则会产出与同步操作相同的消息与源码位置。

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### 编译期辅助宏 {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

在启用栈展开的情况下，当回调触发 panic 时，`catch_unwind` 返回 `Result.Err(PanicInfo)`。对于由 `panic_at` 触发的 panic，`info.location()` 会以 `Maybe.Some` 返回记录的文件、行号与列号；对于 `panic(message)`，则返回 `Maybe.None`。`resume_unwind` 会保留原始消息与位置。

不安全函数 [`core.sys.init.set_panic_handler`](./sys.md#initialization) 用于注册一个在 panic 开始时运行一次的回调函数。它通过 `&SysInitPanicInfo` 接收消息、文件、行号与列号。编译器必须能够证明该调用以及对任何捕获值的清理均会在不挂起的情况下完成。默认处理器会将 panic 详情写入标准错误输出。

### `dbg` — 打印并透传 {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — 进程环境 {#env-process-environment}

### 命令行参数 {#cli-arguments}

`args()` 以 `List<Text>` 形式返回程序名称及其后的参数列表。在解释器中，索引 0 为输入文件路径；在原生可执行文件中，它是由操作系统提供的程序名。传入程序的空参数与字面量 `--` 各自占据一个位置。

`args_count()` 返回条目数量。`arg(i)` 以 `Maybe<Text>` 读取单个条目，索引越界时返回 `Maybe.None`。`args_os()` 返回一个以文本形式遍历相同条目的 `Args` 迭代器；在操作系统边界处，非法的 UTF-8 序列会使用标准替换字符解码。

### 环境变量 {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // 遍历 (Text, Text) 的迭代器
vars_list() -> List<(Text, Text)>
```

`VarError` 为 `NotPresent | NotUnicode(List<Byte>)`。

`vars()` 会对进程环境拍摄一次快照。每对元素包含变量名及其值，包括空值或值内部包含的任意 `=` 字符。在调用之后所做的修改将对新创建的迭代器可见。

### 标准目录与路径 {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME 或 USERPROFILE
user() -> Maybe<Text>           // USER 或 USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL 或 COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP 或 /tmp
```

### 平台信息 {#platform-info}

```verum
os_name() -> Text       // "macos"、"linux"、"windows"
arch() -> Text          // "aarch64"、"x86_64" 等
os_family() -> Text     // "unix" 或 "windows"
```

### 退出进程 {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### 路径工具 {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // 拆分 PATH 风格的字符串
```

---

## `Data` — 动态类型值 {#data-dynamic-typed-value}

当你确实无法预先得知数据结构（例如读取任意 JSON 配置）时，`Data` 就是类似 JSON 的动态类型值：

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### 构造与解析 {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### 类型谓词与访问器 {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### 对象与数组访问 {#object-and-array-access}

对象使用 `Text` 键，数组使用 `Int` 索引。方括号会选中存储的 `Data` 值，因此像 `root["items"][0]` 这样的表达式可以逐层追踪嵌套值。缺失的键、越界的索引或容器类型不匹配都会触发 panic。

在 macOS 上，原生代码在构造一个同时包含数组与第二个字段的 `Data` 对象时，可能在第一次查找之前就发生中止；而解释器能够正常构造并索引同一对象。

| 操作 | 结果 |
|---|---|
| `value.get(key)`、`value.at(index)` | 当槽位存在时，以 `Maybe.Some` 返回共享引用。 |
| `value.get_mut(key)`、`value.at_mut(index)` | 以 `Maybe.Some` 返回可变引用；通过它写入会更新容器。 |
| `value.keys()`、`value.values()` | 返回来自对象的可选键列表或值列表。 |

对于缺失的键、负数或越界索引，或非对应类型的容器，可选查找会返回 `Maybe.None`。包含 `Data.Null` 的槽位仍会返回 `Maybe.Some`。

### 合并与文本输出 {#merging-and-text-output}

`value.merge(&other)` 与 `value.deep_merge(&other)` 用于合并值。`value.to_json()` 渲染 JSON 文本，`value.to_json_pretty()` 则添加缩进。对象键和文本值会被加上引号并转义。`value.to_string()` 对文本值返回原始字符，对其他变体使用紧凑 JSON 形式。

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

对于具有固定模式的数据，请优先使用带有 `@derive(Serialize, Deserialize)` 的专用记录类型——见下文的 [`serde.vr`](#serialisation-serialize-deserialize)。

---

## 序列化 — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

具体格式由一对对偶协议 `Serializer` / `Deserializer` 的实现提供（每种格式各有一套：JSON、TOML、YAML 等）。大多数用户类型只需标注 `@derive(Serialize, Deserialize)`，再由 [`core.encoding`](/zh/docs/stdlib/encoding) 或 [`core.configuration`](/zh/docs/stdlib/configuration) 中的格式驱动器驱动序列化即可。

辅助构建器：

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | 格式驱动在开始写入一条记录时借用其活动的序列化器。 |
| `RecordSerializer.serialize_field(name, &value)` | 写入字段名，随后要求该值将自身序列化到同一格式中。 |
| `RecordSerializer.end()` | 消费写入器并返回该格式 `serialize_none()` 的输出。 |

名称写入错误会在格式收到字段值之前中止该字段的写入；值序列化错误则在字段名写入之后返回给调用方。仅保存标量计数器的格式可以在字段写入成功或处理完字段错误后，对同一写入器调用 `end()` 收尾。如果格式保留了指向某个字段值的引用，则该值必须在格式使用它的整个期间保持存活。

`SerdeError` 是通用错误类型：构造器包括 `unexpected_type(expected, found)`、`missing_field(name)` 与 `unknown_field(name)`。

---

## `error` — 回溯栈与错误链 {#error-backtraces-and-chains}

`StackFrame` 暴露了函数名、文件名、行号与列号。通过 `frames()` 可以按从最内层到最外层的顺序读取 `Backtrace` 中的栈帧。

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| 方法 | 结果 |
|---|---|
| `Backtrace.capture()` | 在解释器中捕获当前 VBC 调用栈；原生代码返回空回溯栈。 |
| `Backtrace.from_frames(frames)` | 按顺序保留所提供的栈帧。 |
| `bt.frames()` | 借用栈帧列表。 |
| `bt.is_empty()`、`bt.len()` | 分别报告列表是否为空以及包含多少个栈帧。 |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### 错误链渲染 {#chain-rendering}

`format_error_chain(&error)` 返回第一条描述信息，随后对每个错误源附加一行以 `caused by: ` 开头的文本。`ErrorChain.new(&error)` 同时实现了 `Iterator` 和 `IntoIterator`，并按相同顺序产出这些描述，因此既可以直接在 `for cause in ErrorChain.new(&error)` 循环中消费，也可以通过 `next()` 手动驱动。一旦迭代器返回 `Maybe.None`，后续调用将始终返回 `Maybe.None`。

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — 结构化日志协议 {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### 级别构造函数（自由函数） {#level-constructors-free-functions}

适用于更偏好自由函数风格而非 `LogLevel.Trace` 的 `mount` 导入场景：

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` 本身实现了 `Eq`、`Ord`、`Clone`、`Copy`、`Hash`、`Display`、`Debug` 与 `Default`（默认为 `Info`）；`severity()` → `0..4` 与 `name()` → `"TRACE".."ERROR"` 是最常用的访问器。

### `LogRecord` 构造 {#logrecord-construction}

*可链式调用的构建器方法（每次返回一个新记录）：*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | 规范的三参数形式 |
| `LogRecord.simple(level, message)` | 快捷形式，`fields = []` |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — 命令式构建器 {#logrecordbuilder-imperative-builder}

适用于需要跨控制流路径组装记录的场景（例如在最终定稿前按条件附加字段）：

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

默认值：`Info` / 空消息 / 无字段 / 无源码位置。

### 通过提供者记录日志 {#logging-with-a-provider}

`trace`、`debug`、`info`、`warn` 与 `error` 会将日志级别与消息转发给当前作用域中的日志记录器。在使用这些操作的函数上声明 `using [Logger]`，并通过 `provide` 提供后端实现。

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` 会丢弃所有消息。若要提供应用级后端，请为其类型实现 `Logger.log` 与 `Logger.is_enabled`。嵌套的 `provide Logger` 会在该块内选中内层后端，并在块结束时恢复外层后端。[上下文提供者](./context.md)

---

## `coinductive` — 生产性与互模拟分析 {#coinductive-productivity-bisimulation-analysis}

使用 `corec_call` 记录一次共递归调用及其守卫深度（guard depth）；`check_productivity` 会报告未受守卫保护的调用名称。若要表示可观测行为，请使用 `trace` 从带标签的观测值构建观测轨迹。

`bisimilar_up_to(left, right, depth)` 按顺序比较标签与载荷。`Distinct.divergence_at` 是首个出现差异的观测值的从零开始索引，包括仅在一侧存在的观测值。`Bisimilar.observed_depth` 统计在请求边界内达成一致的观测数量；边界为 0 时不会检查任何一条轨迹。

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## 强制转换标记协议（`core.base.coercion`） {#coercion-marker-protocols-core-base-coercion}

Ring 0（`primitive`，由 `core.prelude` 重导出）。`core.base.coercion` 用空标记协议取代了类型检查器中硬编码的类型名称列表，各类别通过 `implement` 块选择加入。

| 协议 | 合一器强制转换规则 | 典型实现者 |
|---|---|---|
| `IntCoercible` | 在算术、比较与索引上下文中允许双向 `Self ↔ Int` 强制转换（运行时转换仍取决于 `Cast` / `From<Int>`）。 | FFI 句柄、`FileDesc`、`Duration`、位标志 |
| `TensorLike` | 在数学表达式中允许双向 `Float ↔ Tensor<Float>` 强制转换。 | `DynTensor<T>`、`Vector<T>`、`Tangent<T>`、`Cotangent<T>` |
| `Indexable` | **仅作声明性标记** —— 合一器不读取它；仅用于向读者标明支持 `[i: Int]` 索引操作。 | `List<T>`、切片、`Range` |
| `RangeLike` | 在预期 `(Maybe<USize>, Maybe<USize>)` 切片区间形态的位置接受区间值。 | `Range`、`RangeInclusive`、`RangeFrom`、`RangeTo` |
| `BytewiseFfi` | 跨操作系统/ABI 边界的 `[Byte]` ↔ 紧凑 FFI 记录双向强制转换。 | `Sockaddr`、`SockaddrIn`、平台 `sockaddr` 记录 |
| `SizedNumeric` | 定长数值类型与标量包装器之间的交叉强制转换；**不同于 `Numeric`**（不要求算术方法）。 | `UInt8`..`Int128`、`Float32`/`Float64`、`Duration`、`Instant` |
| `ArrayCoercible` | 在预期有序单参数容器 `C<T>` 的位置允许传入定长数组字面量 `[T; N]`。 | `List<T>`（**切勿**为无序集合或映射实现） |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## 原始类型方法（`primitives.vr`） {#primitive-methods-primitives-vr}

内置数值、布尔与字符类型上的固有方法（`core/base/primitives.vr`）。此处列出精选要点——完整定长整数（`Int8`..`Int128`、`UInt8`..`UInt128`、`ISize`、`USize`、`Float32`）矩阵请参阅源码。

对于有符号与无符号整数接收者，`x.min(y)` 与 `x.max(y)` 使用接收者的整数序选出较小或较大的操作数。当 `lo <= hi` 时，`x.clamp(lo, hi)` 在低于区间时返回 `lo`、高于区间时返回 `hi`、在区间内时返回 `x`。这三个方法均保留完整的整数位宽，包括 `Int128` 与 `UInt128`。

数值的 `value.format_width(width, fill)` 渲染默认十进制文本并在左侧填充指定字符。负号计入宽度。例如，宽度为 4、填充字符为 `.` 时，`-7` 会渲染为 `..-7`；当宽度小于或等于数字文本长度时，会完整保留每一位数字。

数值方法 `to_ne_bytes` 与 `from_ne_bytes` 使用编译目标的字节序。每个值占用其完整的存储位宽。例如，`Int` 产出 8 元素的 `List<Byte>`，`UInt128` 产出 16 元素的 `List<Byte>`；这些列表拥有独立所有权且可变。`Int32`、`UInt32` 与浮点类型使用定长字节数组。`ISize` 与 `USize` 使用长度与目标指针字节宽度一致的 `List<Byte>`。传入 `from_ne_bytes` 的列表必须精确包含接收者类型所需的字节数。

### `Int`（64 位有符号整数） {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

当需要确保绝对值大小对每一个 `Int` 都能容纳时，请使用 `n.unsigned_abs()`。它的 `UInt64` 结果会将 `Int.MIN` 的绝对值精确表示为 `9223372036854775808_u64`。如需解析十进制文本，请使用 `text.parse_int()`（位于 `core.text`）或 `FromStr`。

### `Float`（64 位 IEEE 754） {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

如需将十进制文本解析为 `Float`，请使用 `text.parse_float()`（位于 `core.text`）或 `FromStr`。

`Float32` 采用 IEEE 754 binary32 精度。从 `Float` 进行的类型转换、`_f32` 字面量以及赋值给 `Float32` 绑定的字面量都会舍入到该精度。例如，`16777217.0 as Float32` 扩展回 `Float` 后为 `16777216.0`。`Float32.to_bits()` 返回 `UInt32`；`1.0_f32` 的编码为 `0x3f800000`，而 `1e-40` 在 binary32 中属于次正规数（subnormal）。

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 or 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` 实现了 `Display`、`Debug` 与 `ToString`（生成 `"true"` / `"false"`）。如需从文本解析布尔值，请调用 `text.parse_bool()`（位于 `core.text`）。

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

其余 Unicode 分类（`general_category`、`GeneralCategory`、`is_valid_unicode`、`encode_utf16`、`escape_unicode`、`escape_default`、ASCII 辅助函数及 `CharPattern`）位于 [`core.text`](/zh/docs/stdlib/text#char)。

### `Byte`（`UInt8` 的别名） {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

由于 `Byte` 是 `UInt8` 的类型别名，因此所有 `UInt8` 常量（`MIN = 0`、`MAX = 255`、`BITS = 8`）以及数值/位运算方法（`min`、`max`、`clamp`、`checked_*`、`wrapping_*`、`saturating_*`、`overflowing_*`、`count_ones`、`leading_zeros`、`to_hex`、`UInt8.from_str_radix` 等）也均可使用。从 `Int` 转换时请使用显式类型转换（`n as Byte`）或受检的 `TryFrom`。

---

## 版本控制、模式匹配与字符串距离 {#ids-and-versioning}

:::info{title="唯一标识符位于 core.id"}
UUID（RFC 9562 v4/v7）、ULID、NanoID 与 Snowflake ID 生成器均属于 Ring 2 的 [`core.id`](/zh/docs/stdlib/id)（`mount core.id.{uuid, ulid, nanoid, snowflake};`）。
:::

### `semver` — 语义化版本 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` 暴露了公开字段（`major: UInt64`、`minor: UInt64`、`patch: UInt64`、`pre_release: List<Text>`、`build_meta: List<Text>`），同时提供访问方法 `major()`、`minor()`、`patch()`（返回 `UInt64`）以及 `prerelease_identifiers()`（返回 `&List<Text>`，正式版的列表为空）。`SemVer.parse` 解析完整的版本字符串。`SemVer` 实现了 `Display`（包含构建元数据）、`Debug`（`SemVer(...)`）、`Eq`、`Ord`、`Clone` 和 `Hash`。

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` 依次比较主版本号、次版本号和修订号。三者都相同时，预发布版优先级低于正式版。逐个比较预发布标识符时，数字标识符排在字母数字标识符之前。若一个列表是另一个的前缀，较短的列表在前。构建元数据不影响优先级。

`compare_prerelease` 仅将预发布部分与已解析的列表 `&List<Text>` 比较，返回 `Ordering`，不校验标识符。预发布版本的数字标识符可以超出 `UInt64` 的范围。

### 版本约束 {#version-requirements}

请用 `core.base.semver_constraint.parse_cargo` 校验[发布的依赖项](/zh/docs/reference/verum-toml#version-requirements)。`parse_extended` 及其别名 `parse` 还支持用 `||` 分隔备选条件组，并用空格或制表符分隔比较条件。每组最多允许 32 个比较条件。不支持用连字符表示区间或用圆括号分组。

两个解析器均返回 `Result<SemVerConstraint, SemVerConstraintError>`。版本号的数字分量必须在 `UInt64` 范围内。这些分量和预发布版的数字标识符都不能有前导零。预发布和构建后缀要求完整的 `major.minor.patch` 版本号。

仅当某个满足条件的组显式包含主、次、修订版本号均相同的预发布版时，`matches_default` 才接受预发布版。`matches_allow_prerelease` 取消这一附加要求，仍会检查各个比较条件。构建元数据不影响匹配。

### `glob` — Shell 风格模式匹配 {#glob-shell-style-pattern-matching}

Ring 2（`data`）。通过 `mount core.base.glob;` 导入。

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * 不跨越 /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| 函数 / 类型 | 签名 / 变体 |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>`（区分大小写） |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool`（一次性编译并匹配；无效模式返回 `false`） |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape`（`Display`、`Debug`、`Eq`） |

| 形式 | 匹配规则 |
| ---- | ------- |
| `*` | 非分隔符字符序列 |
| `**` | 任意数量的路径段 |
| `?` | 单个非分隔符字符 |
| `[abc]` / `[a-z]` / `[!abc]` | 字符类 / 范围 / 取反字符类（也接受 `^`） |
| `\c` | 字面字符 `c` |

`**` 遵循 `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)`——即标准的 `.gitignore` / 工作区清单约定。匹配过程在单个布尔行上迭代运行，最坏情况时间复杂度为 `O(|pattern| * |path|)`，无递归回溯。

### `string_distance` — Levenshtein 与 Jaro-Winkler（`core.base.string_distance`） {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Ring 2（`data`）。字节级编辑距离与相似度辅助函数，用于拼写纠错提示、模糊搜索及记录链接。通过 `mount core.base.string_distance;` 导入。

| 函数 | 签名 | 说明 |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | 精确编辑距离（插入/删除/替换）；`O(m * n)` 时间复杂度，采用滚动行实现 `O(min(m, n))` 空间复杂度。 |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | 一旦某一行中所有单元均超过 `max`，立即中止并返回 `Maybe.None`。 |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | 位于 `[0.0, 1.0]` 区间的 Jaro 相似度。 |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | 在基础相似度不低于 `0.7` 时，对最多 4 字节的公共前缀施加增益（`0.1 * prefix * (1 - jaro)`）的 Jaro 相似度。 |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | 返回 `max_distance` 范围内的 `(best_index, distance)`。 |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | 对 `levenshtein` 的 `Text` 便捷包装。 |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | 对 `jaro` 的 `Text` 便捷包装。 |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | 对 `jaro_winkler` 的 `Text` 便捷包装。 |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | 返回 `max_distance` 范围内最接近候选项的克隆。 |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | 按距离升序排列的前 `n` 个 `(candidate, distance)` 对（距离相同时按输入顺序排列）。 |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## 根路径 Result 别名与版本常量 {#root-result-aliases-and-version-constants}

`core.base` 还导出了便捷结果别名 `TextResult<T>`（`Result<T, Text>`）与 `StdResult<T>`（`Result<T, Error>`），以及标准库版本常量 `VERSION`（`&Text`）、`VERSION_MAJOR` / `MAJOR_VERSION`、`VERSION_MINOR` / `MINOR_VERSION` 与 `VERSION_PATCH` / `PATCH_VERSION`。

---

## 另请参阅 {#see-also}

- **[collections](/zh/docs/stdlib/collections)** —— `List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet`。
- **[text](/zh/docs/stdlib/text)** —— `Text`（UTF-8 字符串）、`Char`、格式化器、正则表达式、带标签字面量。
- **[mem](/zh/docs/stdlib/mem)** —— CBGR 分配器及 `Heap` / `Shared` 的底层实现。
- **[sync](/zh/docs/stdlib/sync)** —— `Cell` 的线程安全对应类型、原子类型、`Mutex`、`RwLock`。
- **[语言 → 模式匹配](/zh/docs/language/patterns)** —— 与 `Maybe` / `Result` 配合使用的模式语法。
- **[语言 → 错误处理](/zh/docs/language/error-handling)** —— `Result`/`Maybe`/`?`/`throws`/`try`/`recover`。
